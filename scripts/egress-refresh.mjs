#!/usr/bin/env node
// Egress refresher: keeps the container's allowance current after a restart and
// through the hours after it. The decisions live in egress-refresh-core.mjs; this
// file only resolves, runs `sudo -n`, probes and writes its log/status.
//
//   node scripts/egress-refresh.mjs --daemon   refresh forever (armed by batch-launcher --arm and the tick)
//   node scripts/egress-refresh.mjs --check    READ-ONLY: resolve, compare with the running sets, probe the lane
//
// ADDITIVE ONLY. It never flushes, never destroys, never touches a policy. Its one
// structural change is idempotent: create its own set `egress-dynamic` (hash:ip
// with an entry timeout) and one OUTPUT ACCEPT rule matching it, if absent. The
// boot set `allowed-domains` and its static published-CIDR entries stay as they are.
import { execFileSync, spawn } from 'node:child_process'
import { promises as dns } from 'node:dns'
import { appendFileSync, closeSync, openSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isMainModule } from './is-main.mjs'
import { repoPath } from './repo-paths.mjs'
import { probeReachable } from './firewall-allow.mjs'
import {
  BOOT_SET,
  DYNAMIC_SET,
  ENTRY_TIMEOUT_S,
  LANE_HOSTS,
  classifyCommandError,
  failureLine,
  foldDnsAnswer,
  namesAbsentFromRunningSet,
  parseBootDomains,
  parseSetMembers,
  refreshIntervalMs,
  refresherDecision,
} from './egress-refresh-core.mjs'

export const STATUS_FILE = repoPath('.claude', 'egress-refresh.status.json')
const LOG_FILE = repoPath('.claude', 'egress-refresh.log')
const PID_FILE = repoPath('.claude', 'egress-refresh.pid')
const BOOT_SCRIPT = repoPath('.devcontainer', 'init-firewall.sh')
const COMMAND_TIMEOUT_MS = 10_000
const RESOLVE_TIMEOUT_MS = 10_000
const LOG_MAX_BYTES = 512 * 1024

function log(line, { loud = false } = {}) {
  const text = `${new Date().toISOString()} ${line}\n`
  try {
    if (statSync(LOG_FILE).size > LOG_MAX_BYTES) truncateSync(LOG_FILE, 0)
  } catch { /* no log yet */ }
  try { appendFileSync(LOG_FILE, text) } catch { /* the status file still carries it */ }
  if (loud) process.stderr.write(text)
}

function sudo(args, input) {
  return execFileSync('sudo', ['-n', ...args], {
    encoding: 'utf8',
    timeout: COMMAND_TIMEOUT_MS,
    input,
    stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true,
  })
}

const errText = (e) => String((e && (e.stderr || e.message)) || e).trim()

async function resolve(host) {
  try {
    const timer = new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), RESOLVE_TIMEOUT_MS).unref())
    return { ok: true, addresses: await Promise.race([dns.resolve4(host, { ttl: true }), timer]) }
  } catch (e) {
    return { ok: false, detail: (e && (e.code || e.message)) || 'no answer' }
  }
}

function setNames() {
  return sudo(['ipset', 'list', '-n']).split('\n').map((s) => s.trim())
}

/** Create the dynamic set and its ACCEPT rule if absent. Returns failures. */
function ensureDynamicSet(createdBefore) {
  const failures = []
  const names = setNames()
  if (!names.includes(BOOT_SET)) {
    failures.push({ kind: 'set-missing', host: BOOT_SET, detail: 'the boot set is gone — the firewall is not up; repair: node scripts/firewall-rebuild.mjs --run' })
    return { failures, usable: false }
  }
  if (!names.includes(DYNAMIC_SET)) {
    if (createdBefore) failures.push({ kind: 'set-missing', host: DYNAMIC_SET, detail: 'the dynamic set vanished under the refresher; re-created' })
    sudo(['ipset', 'create', DYNAMIC_SET, 'hash:ip', 'timeout', String(ENTRY_TIMEOUT_S), '-exist'])
  }
  const rule = ['OUTPUT', '-m', 'set', '--match-set', DYNAMIC_SET, 'dst', '-j', 'ACCEPT']
  try {
    sudo(['iptables', '-C', ...rule])
  } catch {
    sudo(['iptables', '-I', rule[0], '1', ...rule.slice(1)])
  }
  return { failures, usable: true }
}

/** One refresh. `write: false` is the read-only check. */
export async function refreshOnce(memory = {}, { write = true, now = Date.now() } = {}) {
  const failures = []
  let hosts = []
  try {
    hosts = parseBootDomains(readFileSync(BOOT_SCRIPT, 'utf8'))
  } catch (e) {
    failures.push({ kind: 'set-missing', host: BOOT_SCRIPT, detail: `cannot read the repository's boot list: ${errText(e)}` })
  }

  let usable = true
  if (write) {
    try {
      const r = ensureDynamicSet(memory.created)
      failures.push(...r.failures)
      usable = r.usable
      memory.created = memory.created || r.usable
    } catch (e) {
      failures.push({ kind: classifyCommandError(errText(e)), detail: errText(e) })
      usable = false
    }
  }

  const ttls = []
  const entriesByHost = {}
  memory.hosts ??= {}
  for (const host of hosts) {
    const r = foldDnsAnswer(host, memory.hosts[host], await resolve(host), now)
    memory.hosts[host] = r.state
    entriesByHost[host] = r.entries
    ttls.push(...r.ttls)
    if (r.failure) failures.push(r.failure)
  }

  if (write && usable) {
    const lines = [...new Set(Object.values(entriesByHost).flat())].map((ip) => `add ${DYNAMIC_SET} ${ip} timeout ${ENTRY_TIMEOUT_S}`)
    try {
      if (lines.length) sudo(['ipset', 'restore', '-exist'], `${lines.join('\n')}\n`)
    } catch (e) {
      failures.push({ kind: classifyCommandError(errText(e)), detail: `inserting ${lines.length} entries: ${errText(e)}` })
    }
  }

  try {
    const members = [BOOT_SET, DYNAMIC_SET].flatMap((set) => {
      try {
        return parseSetMembers(sudo(['ipset', 'save', set]), set)
      } catch (e) {
        // Before the first daemon run the dynamic set legitimately does not exist.
        if (set === DYNAMIC_SET && !write) return []
        throw e
      }
    })
    for (const host of namesAbsentFromRunningSet(entriesByHost, members)) {
      failures.push({ kind: 'absent-from-set', host, detail: 'in .devcontainer/init-firewall.sh but none of its addresses is in the running set' })
    }
  } catch (e) {
    failures.push({ kind: classifyCommandError(errText(e)), detail: `listing the running sets: ${errText(e)}` })
  }

  const lane = []
  for (const host of LANE_HOSTS) {
    const p = await probeReachable(host)
    lane.push({ host, ok: p.ok, detail: p.detail })
    if (!p.ok) failures.push({ kind: 'unreachable', host, detail: p.detail })
  }

  return { at: now, pid: process.pid, hosts: hosts.length, intervalMs: refreshIntervalMs(ttls), failures, lane }
}

async function daemon() {
  const memory = {}
  log(`refresher started (pid ${process.pid}), boot list from ${BOOT_SCRIPT}`)
  for (;;) {
    let status
    try {
      status = await refreshOnce(memory)
    } catch (e) {
      status = { at: Date.now(), pid: process.pid, intervalMs: 60_000, failures: [{ kind: 'insert-failed', detail: `refresh threw: ${errText(e)}` }], lane: [] }
    }
    try { writeFileSync(STATUS_FILE, JSON.stringify(status, null, 2)) } catch { /* the log still carries it */ }
    for (const f of status.failures) log(failureLine(f), { loud: true })
    log(`re-resolved ${status.hosts ?? 0} names, ${status.failures.length} failure(s); next in ${Math.round(status.intervalMs / 1000)} s`)
    await new Promise((r) => setTimeout(r, status.intervalMs))
  }
}

/**
 * Start the refresher unless ours already runs. Called by `batch-launcher --arm`
 * (the container's start path) and by every launcher tick, which resurrects a
 * dead one — loudly. Never throws.
 */
export function armEgressRefresher({ say = (line) => log(line, { loud: true }) } = {}) {
  try {
    let pidText = null
    try { pidText = readFileSync(PID_FILE, 'utf8') } catch { pidText = null }
    const cmdlineOf = (pid) => {
      try { return readFileSync(`/proc/${pid}/cmdline`, 'utf8') } catch { return null }
    }
    const d = refresherDecision({ pidText, cmdlineOf })
    if (!d.start) return { started: false, reason: d.reason }
    if (d.died) say(failureLine({ kind: 'died', detail: `${d.reason}; restarting it` }))
    const out = openSync(LOG_FILE, 'a')
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--daemon'], {
      cwd: repoPath(),
      detached: true,
      stdio: ['ignore', out, out],
      windowsHide: true,
    })
    closeSync(out) // the child holds its own copy
    child.on('error', (e) => say(failureLine({ kind: 'not-running', detail: `could not start: ${errText(e)}` })))
    if (!child.pid) {
      say(failureLine({ kind: 'not-running', detail: 'spawn returned no pid' }))
      return { started: false, reason: 'spawn returned no pid' }
    }
    try {
      writeFileSync(PID_FILE, String(child.pid))
    } catch (e) {
      try { process.kill(child.pid) } catch { /* gone */ }
      say(failureLine({ kind: 'not-running', detail: `its pid could not be recorded (${errText(e)}); stopped` }))
      return { started: false, reason: 'pid not recorded' }
    }
    child.unref()
    return { started: true, reason: d.reason, pid: child.pid }
  } catch (e) {
    say(failureLine({ kind: 'not-running', detail: errText(e) }))
    return { started: false, reason: errText(e) }
  }
}

/** Last status record, or null. Read by the session start-up check. */
export function readStatus() {
  try { return JSON.parse(readFileSync(STATUS_FILE, 'utf8')) } catch { return null }
}

if (isMainModule(import.meta.url)) {
  const arg = process.argv[2]
  if (arg === '--daemon') {
    daemon().catch((e) => {
      log(failureLine({ kind: 'died', detail: errText(e) }), { loud: true })
      process.exit(1)
    })
  } else if (arg === '--check') {
    const s = await refreshOnce({}, { write: false })
    for (const f of s.failures) console.log(failureLine(f))
    console.log(`checked ${s.hosts} names read-only; ${s.failures.length} failure(s); TTL-derived interval ${Math.round(s.intervalMs / 1000)} s`)
    process.exit(s.failures.length ? 4 : 0)
  } else {
    console.error('usage: node scripts/egress-refresh.mjs --daemon | --check')
    process.exit(1)
  }
}
