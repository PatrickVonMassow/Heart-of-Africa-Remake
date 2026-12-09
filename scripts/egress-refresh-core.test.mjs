import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DNS_GRACE_MS,
  MAX_INTERVAL_MS,
  MIN_INTERVAL_MS,
  STATUS_STALE_MS,
  classifyCommandError,
  covers,
  failureLine,
  foldDnsAnswer,
  namesAbsentFromRunningSet,
  parseBootDomains,
  parseSetMembers,
  refreshIntervalMs,
  refresherDecision,
  startupEgressLines,
} from './egress-refresh-core.mjs'

describe('the boot list comes from the repository', () => {
  it('reads every name of the checked-in init-firewall.sh, including the lane hosts', () => {
    const names = parseBootDomains(readFileSync(new URL('../.devcontainer/init-firewall.sh', import.meta.url), 'utf8'))
    for (const n of ['api.openai.com', 'chatgpt.com', 'auth.openai.com', 'api.anthropic.com', 'storage.googleapis.com']) {
      expect(names).toContain(n)
    }
    expect(new Set(names).size).toBe(names.length)
  })

  it('reads a name added to the list, with no other change', () => {
    const text = 'for domain in \\\n    "a.example.com" \\\n    "new.example.org"; do\n  echo\ndone'
    expect(parseBootDomains(text)).toEqual(['a.example.com', 'new.example.org'])
  })
})

describe('the schedule is TTL-aware with jitter', () => {
  const mid = () => 0.5 // no jitter
  it('refreshes at half the shortest TTL', () => {
    expect(refreshIntervalMs([300, 120, 600], { random: mid })).toBe(60_000)
  })
  it('jitters by at most ±20 %', () => {
    expect(refreshIntervalMs([240], { random: () => 0 })).toBe(96_000)
    expect(refreshIntervalMs([240], { random: () => 1 })).toBe(144_000)
  })
  it('stays within single-digit minutes and never hammers', () => {
    expect(refreshIntervalMs([86_400], { random: mid })).toBe(MAX_INTERVAL_MS)
    expect(refreshIntervalMs([0, 5], { random: mid })).toBe(MIN_INTERVAL_MS)
    expect(MAX_INTERVAL_MS).toBeLessThan(10 * 60_000)
  })
  it('falls back to a fixed minute when no TTL came back', () => {
    expect(refreshIntervalMs([], { random: mid })).toBe(60_000)
  })
})

describe('a DNS failure keeps the last entries for a bounded grace and is a failure', () => {
  const ok = { ok: true, addresses: [{ address: '1.2.3.4', ttl: 60 }, { address: '1.2.3.5', ttl: 30 }] }
  it('a good answer replaces the entries and reports no failure', () => {
    const r = foldDnsAnswer('h', null, ok, 1000)
    expect(r.entries).toEqual(['1.2.3.4', '1.2.3.5'])
    expect(r.ttls).toEqual([60, 30])
    expect(r.failure).toBeNull()
  })
  it('an empty answer inside the grace keeps the last entries and reports dns-empty', () => {
    const prev = foldDnsAnswer('h', null, ok, 0).state
    const r = foldDnsAnswer('h', prev, { ok: true, addresses: [] }, DNS_GRACE_MS)
    expect(r.entries).toEqual(['1.2.3.4', '1.2.3.5'])
    expect(r.failure).toMatchObject({ kind: 'dns-empty', host: 'h' })
    expect(r.failure.detail).toMatch(/keeping 2 last entries/)
  })
  it('after the grace the entries are dropped and left to time out', () => {
    const prev = foldDnsAnswer('h', null, ok, 0).state
    const r = foldDnsAnswer('h', prev, { ok: false, detail: 'ENOTFOUND' }, DNS_GRACE_MS + 1)
    expect(r.entries).toEqual([])
    expect(r.failure.detail).toMatch(/ENOTFOUND; grace expired/)
  })
  it('a name that never resolved is a failure with nothing to keep', () => {
    const r = foldDnsAnswer('h', null, { ok: false, detail: 'ETIMEOUT' }, 0)
    expect(r.entries).toEqual([])
    expect(r.failure.detail).toMatch(/never resolved/)
  })
})

describe('failure classification and reports', () => {
  it('tells a refused sudo from a missing set from a failed insert', () => {
    expect(classifyCommandError('sudo: a password is required')).toBe('sudo-refused')
    expect(classifyCommandError('ipset v7.17: The set with the given name does not exist')).toBe('set-missing')
    expect(classifyCommandError('ipset v7.17: Hash is full')).toBe('insert-failed')
  })
  it('every kind renders as one loud line', () => {
    for (const kind of ['not-running', 'died', 'sudo-refused', 'set-missing', 'dns-empty', 'insert-failed', 'unreachable', 'absent-from-set']) {
      expect(failureLine({ kind, host: 'x.example', detail: 'd' })).toMatch(/^EGRESS FAILURE [A-Za-z -]+ x\.example: d$/)
    }
  })
})

describe('the running set is checked against the repository list', () => {
  it('parses ipset save output and matches addresses and CIDRs', () => {
    const save = 'create egress-dynamic hash:ip family inet timeout 900\nadd egress-dynamic 1.2.3.4 timeout 880\nadd allowed-domains 140.82.112.0/20'
    expect(parseSetMembers(save)).toEqual(['1.2.3.4', '140.82.112.0/20'])
    expect(covers('140.82.112.0/20', '140.82.121.6')).toBe(true)
    expect(covers('1.2.3.4', '1.2.3.5')).toBe(false)
  })
  it('names a repo-list host none of whose addresses is in the running set', () => {
    const missing = namesAbsentFromRunningSet({ 'chatgpt.com': ['9.9.9.9'], 'api.github.com': ['140.82.121.6'], 'gone.example': [] }, ['140.82.112.0/20'])
    expect(missing).toEqual(['chatgpt.com'])
  })
})

describe('only one refresher runs, and a dead one is a loud failure', () => {
  it('starts on a fresh container', () => {
    expect(refresherDecision({ pidText: null })).toMatchObject({ start: true, died: false })
  })
  it('does not start a second while ours runs', () => {
    expect(refresherDecision({ pidText: '42\n', cmdlineOf: () => 'node scripts/egress-refresh.mjs --daemon' })).toMatchObject({ start: false })
    // /proc/<pid>/cmdline is NUL-separated
    expect(refresherDecision({ pidText: '42', cmdlineOf: () => 'node\0scripts/egress-refresh.mjs\0--daemon\0' })).toMatchObject({ start: false })
  })
  it('reports a recorded refresher that is gone (or a reused pid) as died', () => {
    expect(refresherDecision({ pidText: '42', cmdlineOf: () => '/usr/bin/vim' })).toMatchObject({ start: true, died: true })
    expect(refresherDecision({ pidText: '42', cmdlineOf: () => null })).toMatchObject({ start: true, died: true })
  })
})

describe('the start-up check reports the lane and never repairs', () => {
  const now = 10_000_000
  it('says nothing when the refresher is fresh and the lane reachable', () => {
    expect(startupEgressLines({ status: { at: now, failures: [], lane: [{ host: 'api.openai.com', ok: true }] }, now })).toEqual([])
  })
  it('names the repair and the §6 policy cost when the lane is unreachable', () => {
    const [line] = startupEgressLines({ status: { at: now, failures: [], lane: [{ host: 'lane.example', ok: false, detail: 'ECONNREFUSED' }] }, now })
    expect(line).toMatch(/CROSS-VENDOR LANE UNREACHABLE \(lane\.example: ECONNREFUSED\)/)
    expect(line).toMatch(/node scripts\/firewall-allow\.mjs/)
    expect(line).toMatch(/cross-vendor review is unavailable/)
    expect(line).toMatch(/§6 two-vendor split is SUSPENDED/)
    expect(line).toMatch(/only reports; it changed nothing/)
  })
  it('reports a stale or missing refresher and falls back to the live probe', () => {
    const lines = startupEgressLines({ status: { at: now - STATUS_STALE_MS - 60_000 }, now, probe: [{ host: 'chatgpt.com', ok: false, detail: 'timeout' }] })
    expect(lines[0]).toMatch(/EGRESS REFRESHER NOT RUNNING: its last status is \d+ min old/)
    expect(lines[1]).toMatch(/CROSS-VENDOR LANE UNREACHABLE \(chatgpt\.com: timeout\)/)
    expect(startupEgressLines({ status: null, now })[0]).toMatch(/no status on record/)
  })
  it('surfaces the refresher’s own failures', () => {
    const [line] = startupEgressLines({ status: { at: now, failures: [{ kind: 'sudo-refused', detail: 'a password is required' }], lane: [] }, now })
    expect(line).toMatch(/1 failure\(s\): EGRESS FAILURE SUDO -n REFUSED/)
  })
})
