// Pure core of the egress refresher (scripts/egress-refresh.mjs).
//
// WHY: the container's egress allowance is an ipset of RESOLVED IP LITERALS. The
// boot run (`/usr/local/bin/init-firewall.sh`, the IMAGE copy) writes one snapshot
// from its own, possibly outdated, domain list. Rotating addresses and names that
// only the repository's list carries cut the cross-vendor lane off twice. The
// refresher re-resolves the REPOSITORY's list at about half the shortest TTL, into
// a SEPARATE set whose entries time out, so rotation never accumulates, and it
// reports every failure loudly. Everything decidable without a network or a
// kernel lives here; the wrapper only resolves, runs `sudo -n` and writes files.

/** The boot set init-firewall.sh creates; static (published-CIDR) entries stay there. */
export const BOOT_SET = 'allowed-domains'
/** The refresher's own set: exact addresses of the dynamic names, each with a timeout. */
export const DYNAMIC_SET = 'egress-dynamic'

/** Calibratable schedule bounds. Half the shortest TTL, clamped into these. */
export const MIN_INTERVAL_MS = 30_000
export const MAX_INTERVAL_MS = 5 * 60_000
/** Interval used when no TTL came back at all (every name failed). */
export const FALLBACK_INTERVAL_MS = 60_000
/** ± fraction of jitter so refreshes do not phase-lock with anything else. */
export const JITTER = 0.2
/** A DNS failure keeps the last entries this long, reported as a failure throughout. */
export const DNS_GRACE_MS = 30 * 60_000
/** Kernel-side lifetime of a dynamic entry; every successful refresh renews it. */
export const ENTRY_TIMEOUT_S = 15 * 60
/** A status older than this means the refresher is not running. */
export const STATUS_STALE_MS = 3 * MAX_INTERVAL_MS
/** The hosts the cross-vendor (OpenAI) lane needs; probed after every refresh. */
export const LANE_HOSTS = ['api.openai.com', 'chatgpt.com']

/**
 * The domain list of the repository's `.devcontainer/init-firewall.sh`: every
 * quoted name in a `for domain in … ; do` header. Read from the checkout, so a
 * name added there takes effect at the next start without an image rebuild.
 */
export function parseBootDomains(scriptText) {
  const out = new Set()
  const re = /for\s+domain\s+in\s+([\s\S]*?);\s*do/g
  let m
  while ((m = re.exec(String(scriptText ?? '')))) {
    for (const q of m[1].matchAll(/"([^"]+)"/g)) out.add(q[1].toLowerCase())
  }
  return [...out]
}

/**
 * The next refresh delay: about half the shortest TTL, clamped, with jitter.
 * `random` is injectable so a test pins the schedule exactly.
 */
export function refreshIntervalMs(ttlsSeconds = [], { random = Math.random } = {}) {
  const ttls = ttlsSeconds.filter((t) => Number.isFinite(t) && t >= 0)
  const base = ttls.length ? (Math.min(...ttls) * 1000) / 2 : FALLBACK_INTERVAL_MS
  const jittered = base * (1 + JITTER * (2 * random() - 1))
  return Math.round(Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, jittered)))
}

/**
 * Fold one name's DNS answer into its remembered state.
 * `answer` is `{ok: true, addresses: [{address, ttl}]}` or `{ok: false, detail}`;
 * an ok answer with no address is a failure too. On failure the last entries are
 * KEPT while the grace lasts and DROPPED (left to time out) after — and either way
 * the result carries a failure, never a successful refresh.
 * @returns {{state: {entries: string[], lastOkAt: number|null}, entries: string[], ttls: number[], failure: object|null}}
 */
export function foldDnsAnswer(host, prev, answer, now, { graceMs = DNS_GRACE_MS } = {}) {
  const last = prev ?? { entries: [], lastOkAt: null }
  const addresses = answer?.ok ? (answer.addresses ?? []).filter((a) => a && a.address) : []
  if (addresses.length) {
    const entries = [...new Set(addresses.map((a) => a.address))]
    return { state: { entries, lastOkAt: now }, entries, ttls: addresses.map((a) => a.ttl), failure: null }
  }
  const detail = answer?.ok ? 'no IPv4 address' : answer?.detail || 'no answer'
  const inGrace = last.lastOkAt != null && now - last.lastOkAt <= graceMs && last.entries.length > 0
  if (inGrace) {
    const until = new Date(last.lastOkAt + graceMs).toISOString()
    return {
      state: last,
      entries: last.entries,
      ttls: [],
      failure: { kind: 'dns-empty', host, detail: `${detail}; keeping ${last.entries.length} last entr${last.entries.length === 1 ? 'y' : 'ies'} until ${until}` },
    }
  }
  const why = last.lastOkAt == null ? 'never resolved' : 'grace expired, entries left to time out'
  return { state: { entries: [], lastOkAt: last.lastOkAt }, entries: [], ttls: [], failure: { kind: 'dns-empty', host, detail: `${detail}; ${why}` } }
}

/** What a failed `sudo -n …` means: a refused sudo is its own failure kind. */
export function classifyCommandError(message) {
  const s = String(message ?? '')
  if (/a password is required|sudo: .*(not allowed|no tty|terminal is required)|may not run sudo/i.test(s)) return 'sudo-refused'
  if (/does not exist|The set with the given name does not exist/i.test(s)) return 'set-missing'
  return 'insert-failed'
}

function ipToInt(ip) {
  const p = String(ip).split('.').map(Number)
  if (p.length !== 4 || p.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]
}

/** Is `ip` covered by `member` (an address or a CIDR)? */
export function covers(member, ip) {
  const [base, bits] = String(member).split('/')
  const a = ipToInt(base)
  const b = ipToInt(ip)
  if (a == null || b == null) return false
  const n = bits == null ? 32 : Number(bits)
  if (!(n >= 0 && n <= 32)) return false
  const mask = n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0
  return (a & mask) === (b & mask)
}

/** Members of an `ipset save <set>` dump: `add <set> <member> [timeout N]`. */
export function parseSetMembers(saveText, set) {
  const out = []
  for (const line of String(saveText ?? '').split('\n')) {
    const m = line.trim().match(/^add\s+(\S+)\s+(\S+)/)
    if (m && (!set || m[1] === set)) out.push(m[2])
  }
  return out
}

/**
 * Repo-list names with no current address in the running sets. A name with no
 * address at all already failed as dns-empty, so it is not reported twice.
 */
export function namesAbsentFromRunningSet(entriesByHost, members) {
  const missing = []
  for (const [host, entries] of Object.entries(entriesByHost)) {
    if (!entries.length) continue
    if (!entries.some((ip) => members.some((m) => covers(m, ip)))) missing.push(host)
  }
  return missing
}

/**
 * Should the tick start a refresher? Only one may run; its pid is on record and is
 * confirmed against what that process IS (pid reuse). A record whose process is
 * gone means the refresher DIED, which is a loud failure, not a quiet restart.
 */
export function refresherDecision({ pidText = null, cmdlineOf = () => null } = {}) {
  const pid = Number(String(pidText ?? '').trim()) || 0
  if (pid > 0) {
    const cmdline = cmdlineOf(pid)
    if (cmdline && cmdline.includes('egress-refresh')) return { start: false, died: false, reason: `running (pid ${pid})`, pid }
    return { start: true, died: true, reason: `the refresher (pid ${pid}) is no longer running`, pid }
  }
  return { start: true, died: false, reason: 'no refresher on record', pid: 0 }
}

/** One loud line per failure, in the log and on stderr. */
export function failureLine(f) {
  const label = {
    'not-running': 'REFRESHER NOT RUNNING',
    died: 'REFRESHER DIED',
    'sudo-refused': 'SUDO -n REFUSED',
    'set-missing': 'SET MISSING',
    'dns-empty': 'DNS EMPTY',
    'insert-failed': 'INSERT FAILED',
    unreachable: 'STILL UNREACHABLE AFTER REFRESH',
    'absent-from-set': 'REPO-LIST NAME ABSENT FROM RUNNING SET',
  }[f.kind] ?? String(f.kind).toUpperCase()
  return `EGRESS FAILURE ${label}${f.host ? ` ${f.host}` : ''}: ${f.detail ?? ''}`.trim()
}

/**
 * The batch start-up check's lines. It REPORTS, never repairs. `status` is the
 * refresher's last status record (null when none); `probe` is a live probe result
 * for the lane hosts, used when the status is missing or stale.
 */
export function startupEgressLines({ status = null, now = Date.now(), probe = null } = {}) {
  const lines = []
  const fresh = status && Number.isFinite(status.at) && now - status.at <= STATUS_STALE_MS
  if (!fresh) {
    lines.push(
      status
        ? `EGRESS REFRESHER NOT RUNNING: its last status is ${Math.round((now - status.at) / 60000)} min old — rotated addresses are no longer renewed. It is armed by node scripts/batch-launcher.mjs --arm.`
        : 'EGRESS REFRESHER NOT RUNNING: no status on record — rotated addresses are not renewed. It is armed by node scripts/batch-launcher.mjs --arm.',
    )
  } else if (status.failures?.length) {
    lines.push(`Egress refresher reports ${status.failures.length} failure(s): ${status.failures.slice(0, 3).map(failureLine).join(' | ')}`)
  }
  const unreachable = fresh ? (status.lane ?? []).filter((p) => !p.ok) : (probe ?? []).filter((p) => !p.ok)
  if (unreachable.length) {
    lines.push(
      `OPENAI LANE UNREACHABLE (${unreachable.map((p) => `${p.host}: ${p.detail}`).join(', ')}). Repair: node scripts/firewall-allow.mjs. ` +
        'While it holds, cross-vendor review is unavailable and authoring cannot go to Sol — the CLAUDE.md §6 two-vendor split is SUSPENDED, not ignored. ' +
        'This check only reports; it changed nothing.',
    )
  }
  return lines
}
