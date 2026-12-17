// Is the machine QUIET enough for a timing verdict? — as pure functions (point 296).
//
// The other half of the triage. Point 294 reads a red AFTER the fact
// (baseline-classify-core.mjs: the same check twice is a candidate real failure,
// disjoint checks are the LOAD SIGNATURE). This module acts BEFORE the run, on
// the two things that made 27.07.2026 expensive:
//
//   1. A CONCURRENT LOAD makes a timing verdict worthless. `enrichments` was run
//      while a full unit run and two agents shared the machine: it reported two
//      failures, the retry reported a DIFFERENT one, and the harness concluded
//      "a real failure, not a flake". Every named check was unrelated to the
//      change under test, and the same suite was green on a quiet machine in
//      exactly those checks. Three invalid runs, one wrong conclusion.
//   2. THIS PROJECT'S OWN TOOLING LEAVES LEFTOVERS. A unit run on the same
//      machine produced four "Test timed out in 5000ms" failures in tests that
//      pass in 582 ms alone — the cause was a dev server from an earlier verify
//      run that nobody had shut down. Nothing in the harness looked for it.
//
// So: probe before the run, and either DEFER it or FLAG its result "under load —
// not authoritative" instead of emitting an ambiguous red. The vocabulary is
// point 294's on purpose ("load signature", "judge a red only on a QUIET
// machine") — the two halves describe the same phenomenon from opposite ends.
//
// Everything here is data-in / verdict-out so the Vitest layer can pin it
// (scripts/verify/machine-load.test.mjs). All process work — sampling the CPU,
// listing processes, reading the GPU utilisation — lives in the wrapper
// scripts/verify/machine-load.mjs.
//
// FAIL-OPEN throughout: a probe that cannot answer must never stop a run. An
// unknown machine proceeds, loudly labelled unknown; it never blocks and never
// claims quiet.

import { POLISH_THEME_SUITES } from './tiers.mjs'

/** The three levels a machine can be in, plus the honest fourth. */
export const LEVEL = { quiet: 'quiet', busy: 'busy', loaded: 'loaded', unknown: 'unknown' }

/**
 * The suites whose verdict is a TIMING verdict — the ones a busy machine can
 * turn red on its own. `settings`, `enrichments` and `polish` are the three the
 * point names (in-scene walk measures and audio fades; the RAF wildlife staging
 * that carries the rotating family flakes; the staged polish checks, which since point 1129 run as the five
 * `polish-*` theme suites). The other
 * three are here because their PASS CONDITION is a measured wall clock, which
 * load moves directly rather than incidentally: `startup` gates
 * `balance.startup.pictureFreezeBudgetMs`, `voice` gates the TTS cold-load
 * liveness stall, and `benchmark` reports frame timings as its result.
 */
export const TIMING_SENSITIVE_SUITES = ['settings', 'enrichments', ...POLISH_THEME_SUITES, 'startup', 'voice', 'benchmark']

/** Is this suite one whose red is a timing verdict? */
export const isTimingSensitive = (suite) => TIMING_SENSITIVE_SUITES.includes(String(suite))

/**
 * Thresholds, as fractions of total CPU capacity. They are deliberately coarse:
 * the question is "is anything else working on this machine", not a benchmark.
 * ELEVATED is roughly "a third of the machine is busy with someone else's
 * work"; HEAVY is "the machine has no headroom left", which is where a suite
 * that polls for a staged frame starts missing its window.
 */
export const ELEVATED_CPU = 0.35
export const HEAVY_CPU = 0.7
/** Same question via the POSIX run queue (Windows reports 0 and is skipped). */
const ELEVATED_LOADAVG = 0.7
const HEAVY_LOADAVG = 1.0

/**
 * The same question asked of the GPU (point 386). The CPU thresholds do not
 * transfer: the process table deliberately ignores a person's ordinary browser —
 * right for CPU work, wrong for the device these suites draw with. A video is
 * decoded and composited on the GPU while the CPU stays near idle, which is
 * exactly what the probe reported as "QUIET, CPU 4 %" on the evening it was
 * believed (user 27.07.2026).
 *
 * The bar sits LOWER than the CPU's on purpose. A GPU is a serialised device: a
 * steady fifth of it held by another client is queue time our frames wait behind,
 * and hardware video decode plus compositing reads well under a third of a modern
 * adapter while still moving every frame time we measure. The asymmetry of point
 * 296 makes an eager bar cheap — under the default `flag` mode this LABELS, it
 * never blocks (only an opt-in `--on-load=defer` skips the run), and a green
 * under GPU load still counts.
 */
export const ELEVATED_GPU = 0.2
export const HEAVY_GPU = 0.55

/** What to do when the machine is not quiet. Default `flag` never blocks a
 *  STRANGER's load; this project's own leftovers HALT unless `proceed` (point 567). */
export const ON_LOAD = { flag: 'flag', defer: 'defer', off: 'off', proceed: 'proceed' }

/**
 * The self-test hook (`VERIFY_LOAD_FORCE=loaded`): pretend the machine is in a
 * given state, so the defer/flag wiring can be proven on demand instead of only
 * when the machine happens to be busy — the same idea as
 * `VOICE_STALL_SELFTEST` / `STARTUP_STALL_SELFTEST`. Anything else reads as null
 * (no forcing), so a stray value can never quietly fake a quiet machine.
 */
export function forcedLevel(raw) {
  const v = String(raw ?? '').trim().toLowerCase()
  return Object.hasOwn(LEVEL, v) ? LEVEL[v] : null
}

/** Read the mode from a CLI flag (`--on-load=defer`) or VERIFY_ON_LOAD; junk reads as the default. */
export function onLoadMode({ flags = [], env = '' } = {}) {
  const fromFlag = (flags.find((f) => String(f).startsWith('--on-load=')) ?? '').split('=')[1]
  const raw = String(fromFlag || env || '').trim().toLowerCase()
  return Object.hasOwn(ON_LOAD, raw) ? ON_LOAD[raw] : ON_LOAD.flag
}

// ---------------------------------------------------------------------------
// Process listing → strays
// ---------------------------------------------------------------------------

/**
 * The kinds of leftover/competitor this recognises: all five are this project's
 * own tooling (the automation browser is a verify run's leftover) still holding
 * CPU after (or during) another run — the class that cost the four unit
 * timeouts.
 */
export const STRAY_KIND = {
  verifyRun: 'verify-run',
  unitRun: 'unit-run',
  build: 'build',
  devServer: 'dev-server',
  browser: 'automation-browser',
}

const KIND_LABEL = {
  [STRAY_KIND.verifyRun]: 'another verify/browser suite run',
  [STRAY_KIND.unitRun]: 'a vitest run',
  [STRAY_KIND.build]: 'a build/type-check/lint',
  [STRAY_KIND.devServer]: 'a vite dev/preview server',
  [STRAY_KIND.browser]: 'an automation browser (headless/Playwright)',
}

/** A stray kind's human label, for the report. */
const strayLabel = (kind) => KIND_LABEL[kind] ?? String(kind)

/**
 * An agent CLI session rather than anything it runs: the `claude` binary invoked
 * with a prompt (`-p` / `--print`). Its command line carries the whole prompt,
 * so any command the prompt mentions appears in it verbatim — which is why it
 * must be recognised before every pattern that reads a command line for a tool
 * name. Matched on a standalone `claude` token plus a `-p`/`--print` flag
 * anywhere in the whole command line, so a suite that merely mentions `claude`
 * inside a path or word is unaffected.
 */
function isAgentSession(cmd) {
  const text = String(cmd ?? '').toLowerCase()
  return /(^|\/|\s)claude(\s|$)/.test(text) && /\s(-p|--print)(\s|$)/.test(text)
}

/**
 * What ONE process is, or null for "not interesting". Order matters: `vite
 * build` is a build rather than a server, so the build pattern is tested before
 * the server pattern.
 *
 * A person's ordinary browser is deliberately NOT a stray — it is neither ours
 * to kill nor usually the cause. Only an AUTOMATION browser (headless, remote
 * debugging, a Playwright profile) counts, because that one is a leftover of a
 * verify run that died without cleaning up.
 *
 * AN AGENT SESSION IS NOT A SUITE, however much its command line looks like one
 * (measured 29.08.2026). The batch session is `claude -p <prompt>`, and the
 * prompt QUOTES the project's own commands — `node scripts/verify/run-wait.mjs
 * --await` among them — so the verify pattern below matched the session itself.
 * Every run that session started was then reported as racing another suite, the
 * machine was declared under load, and the run's timing verdicts were voided:
 * the check meant to protect the evidence was destroying it, silently and every
 * time. A prompt is text, not an invocation, so the session is recognised first
 * and classified as nothing.
 */
export function classifyProcess(proc) {
  const cmd = `${proc?.name ?? ''} ${proc?.cmd ?? ''}`.toLowerCase().replace(/\\/g, '/')
  if (!cmd.trim()) return null
  if (isAgentSession(cmd)) return null
  if (/scripts\/verify\/[a-z-]+\.mjs|playwright[^ ]*\/cli|run-all\.mjs/.test(cmd)) return STRAY_KIND.verifyRun
  if (/\bvitest\b/.test(cmd)) return STRAY_KIND.unitRun
  if (/\bvite\b[^\n]*\bbuild\b|\btsc\b|\boxlint\b|\btsgo\b/.test(cmd)) return STRAY_KIND.build
  if (/\bvite\b|\bnpm run dev\b|\bnpm run preview\b/.test(cmd)) return STRAY_KIND.devServer
  if (/(chrome|chromium|msedge|firefox|webkit)/.test(cmd) && /--headless|--remote-debugging|--enable-automation|playwright|ms-playwright/.test(cmd)) {
    return STRAY_KIND.browser
  }
  return null
}

/**
 * Our OWN process tree: this pid, everything it spawned, and its ancestor chain
 * (the npm wrapper, the shell, the session that started it). Excluded from the
 * stray list — a run must not report itself as the load.
 *
 * SIBLINGS ARE NOT EXCLUDED, and that is the point: the runs of a second agent
 * started by the same session are children of an ANCESTOR, not of us, and they
 * are exactly the load the probe exists to see (the agent session itself
 * classifies as nothing).
 */
export function ownTree({ processes = [], pid }) {
  const byPid = new Map(processes.map((p) => [Number(p.pid), p]))
  // Descendants FIRST, seeded with self alone. Seeding with the ancestors too
  // would sweep in every sibling subtree — the second agent's runs under the
  // same session would vanish from the stray list, which are the processes we
  // most need to see.
  const own = new Set([Number(pid)])
  for (let pass = 0; pass < processes.length + 1; pass++) {
    let grew = false
    for (const p of processes) {
      if (own.has(Number(p.pid))) continue
      if (own.has(Number(p.ppid))) {
        own.add(Number(p.pid))
        grew = true
      }
    }
    if (!grew) break
  }
  // Ancestors: the npm wrapper, the shell, the session that started us. Walk up,
  // guarding against a cycle in an odd table.
  let cur = byPid.get(Number(pid))
  const seen = new Set([Number(pid)])
  while (cur && cur.ppid !== undefined && !seen.has(Number(cur.ppid))) {
    seen.add(Number(cur.ppid))
    own.add(Number(cur.ppid))
    cur = byPid.get(Number(cur.ppid))
  }
  return own
}

/**
 * The interesting processes that are NOT ours, one entry per stray tree, in
 * process-table order.
 * `repoMarker` (a lowercased path fragment) decides `fromThisRepo`: a leftover
 * of THIS checkout is one we may shut down, a stranger's build is only load.
 */
export function strayProcesses({ processes = [], pid, repoMarker = '' } = {}) {
  const own = ownTree({ processes, pid })
  // EVERY CHECKOUT (point 567): the main tree plus every registered worktree. A
  // relative command line (`node scripts/verify/run-all.mjs`) names no path, so
  // the process's working directory (`cwd`, where the probe could read it) counts too.
  const markers = (Array.isArray(repoMarker) ? repoMarker : [repoMarker])
    .map((m) => String(m ?? '').toLowerCase().replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter(Boolean)
  const marker = markers[0] ?? ''
  const inCheckout = (cmd, cwd) =>
    markers.some((m) => cmd.includes(m) || (cwd !== '' && (cwd === m || cwd.startsWith(`${m}/`))))
  const found = []
  for (const p of processes) {
    if (own.has(Number(p.pid))) continue
    const kind = classifyProcess(p)
    if (!kind) continue
    const cmd = String(p.cmd ?? '').toLowerCase().replace(/\\/g, '/')
    found.push({
      pid: Number(p.pid),
      ppid: Number(p.ppid ?? 0),
      kind,
      name: String(p.name ?? ''),
      cmd: String(p.cmd ?? '').slice(0, 200),
      fromThisRepo: inCheckout(cmd, String(p.cwd ?? '').toLowerCase().replace(/\\/g, '/')),
    })
  }
  // One line per stray TREE, not per process. A browser is five processes, and a
  // Windows run is `cmd.exe /c node …` above the node — reported raw, a single
  // leftover run reads as eight, which turns the report into noise and the
  // counts into fiction. A child of the same kind is folded into its root, and
  // the root inherits "from this checkout" from any child, because the outer
  // `cmd.exe` wrapper carries no path while the node beneath it does.
  const strayByPid = new Map(found.map((s) => [s.pid, s]))
  const allByPid = new Map(processes.map((p) => [Number(p.pid), p]))
  /** The nearest ancestor that is a stray of the SAME kind, or null. The walk
   *  crosses uninteresting processes in between (`cmd.exe` → `npm` → `vite`),
   *  which is how one leftover dev server stopped being counted as two. */
  const sameKindAncestor = (s) => {
    let cur = allByPid.get(s.ppid)
    const seen = new Set([s.pid])
    for (let depth = 0; cur && depth < 16 && !seen.has(Number(cur.pid)); depth++) {
      seen.add(Number(cur.pid))
      const asStray = strayByPid.get(Number(cur.pid))
      if (asStray && asStray.kind === s.kind) return asStray
      cur = allByPid.get(Number(cur.ppid))
    }
    return null
  }
  const roots = []
  for (const s of found) {
    let root = s
    const seen = new Set([s.pid])
    for (let up = sameKindAncestor(root); up && !seen.has(up.pid); up = sameKindAncestor(root)) {
      seen.add(up.pid)
      root = up
    }
    if (root === s) roots.push(s)
    else if (s.fromThisRepo) {
      root.fromThisRepo = true
      if (marker && !markers.some((m) => root.cmd.toLowerCase().replace(/\\/g, '/').includes(m))) root.cmd = s.cmd
    }
  }
  return roots
}

/**
 * `Get-CimInstance Win32_Process | … | ConvertTo-Json` → the shared row shape.
 * PowerShell emits a BARE OBJECT when exactly one row matches, so the single-row
 * case is normalised rather than dropped. Junk in returns [] — never a throw:
 * this feeds a fail-open probe.
 */
export function parseWindowsProcessJson(text) {
  let data
  try {
    data = JSON.parse(String(text ?? '').trim() || 'null')
  } catch {
    return []
  }
  if (!data) return []
  const rows = Array.isArray(data) ? data : [data]
  return rows
    .map((r) => ({
      pid: Number(r?.ProcessId ?? r?.pid),
      ppid: Number(r?.ParentProcessId ?? r?.ppid ?? 0),
      name: String(r?.Name ?? ''),
      cmd: String(r?.CommandLine ?? ''),
    }))
    .filter((r) => Number.isFinite(r.pid))
}

/** `ps -axo pid=,ppid=,comm=,args=` → the shared row shape. */
export function parsePsOutput(text) {
  const out = []
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/.exec(line)
    if (!m) continue
    out.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3], cmd: m[4] })
  }
  return out
}

// ---------------------------------------------------------------------------
// CPU sampling → level
// ---------------------------------------------------------------------------

/**
 * The busy fraction between two `os.cpus()` snapshots, as a number in [0,1].
 * Deltas, never absolutes: the absolute counters carry the whole uptime, in
 * which a fresh spike drowns. Returns null when the two samples cannot be
 * compared (different core counts, no time passed) — null means "no reading",
 * never "quiet".
 */
export function cpuBusyFraction(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return null
  let idle = 0
  let total = 0
  for (let i = 0; i < a.length; i++) {
    const ta = a[i]?.times ?? {}
    const tb = b[i]?.times ?? {}
    for (const key of ['user', 'nice', 'sys', 'idle', 'irq']) {
      const d = Number(tb[key] ?? 0) - Number(ta[key] ?? 0)
      if (!Number.isFinite(d) || d < 0) continue
      total += d
      if (key === 'idle') idle += d
    }
  }
  if (total <= 0) return null
  return Math.min(1, Math.max(0, (total - idle) / total))
}

// ---------------------------------------------------------------------------
// GPU engine counters → utilisation (point 386)
// ---------------------------------------------------------------------------

/**
 * The probe's GPU payload → `{ samples, count, error }`. `count` is the number of
 * counter instances the machine offered BEFORE the zero rows were dropped, so an
 * adapter genuinely at 0 % is distinguishable from a counter that does not exist.
 * Junk in yields an error rather than a throw — this feeds a fail-open probe.
 */
export function parseGpuCounterJson(text) {
  let data
  try {
    data = JSON.parse(String(text ?? '').trim() || 'null')
  } catch {
    return { samples: [], count: 0, error: 'the GPU counter reply was not readable' }
  }
  if (!data || typeof data !== 'object') return { samples: [], count: 0, error: 'the GPU counter reply was empty' }
  if (data.error) return { samples: [], count: 0, error: String(data.error).replace(/\s+/g, ' ').trim().slice(0, 160) }
  const rows = Array.isArray(data.samples) ? data.samples : []
  return {
    samples: rows
      .map((r) => ({ instance: String(r?.i ?? r?.instance ?? ''), value: Number(r?.v ?? r?.value) }))
      .filter((r) => r.instance && Number.isFinite(r.value)),
    count: Number(data.count) || 0,
    error: null,
  }
}

/**
 * The busiest ENGINE on the busiest adapter, as a fraction in [0,1] — the number
 * the task manager's GPU graph shows, computed the same way. Each instance name
 * carries an adapter (`luid_…_phys_N`) and an engine type (`engtype_3d`,
 * `engtype_videodecode`, …); the per-process rows of one engine are SUMMED (that
 * engine's total occupancy), and the engines are then MAXed rather than summed,
 * because a copy engine running beside a 3-D engine costs no extra device time.
 *
 * The pid in the instance name is dropped on the way in and never leaves this
 * function. What is measured is the device's load, not what the person is doing.
 *
 * Returns null when there is no counter to read — never a comforting zero.
 */
export function gpuEngineUtilisation({ samples = [], count = 0 } = {}) {
  const perEngine = new Map()
  for (const s of samples) {
    const name = String(s?.instance ?? '').toLowerCase()
    const value = Number(s?.value)
    if (!Number.isFinite(value) || value <= 0) continue
    const engine = /engtype_([a-z0-9]+)/.exec(name)
    if (!engine) continue
    const adapter = /luid_([0-9a-fx]+_[0-9a-fx]+)_phys_(\d+)/.exec(name)
    const key = `${adapter ? `${adapter[1]}#${adapter[2]}` : 'adapter'}|${engine[1]}`
    perEngine.set(key, (perEngine.get(key) ?? 0) + value)
  }
  if (perEngine.size === 0) return count > 0 ? 0 : null
  return Math.min(1, Math.max(0, Math.max(...perEngine.values()) / 100))
}

/**
 * LINUX: the busiest device, as a fraction in [0,1], from percentage readings.
 * PURE (point 474).
 *
 * Feeds two probes that both hand back whole percentages, one number per device:
 * `/sys/class/drm/*​/device/gpu_busy_percent` (amdgpu and the drivers that copied
 * its sysfs shape) and `nvidia-smi --query-gpu=utilization.gpu`. The devices are
 * MAXed, not summed, for the same reason the Windows engines are: two adapters at
 * 50 % is not one device at 100 %.
 *
 * Returns null when NOTHING readable came back — never a comforting zero. A
 * present-but-idle device reads 0, which is a measurement; an empty list is not.
 */
export function parsePercentUtilisation(readings) {
  const values = []
  for (const raw of Array.isArray(readings) ? readings : []) {
    for (const line of String(raw ?? '').split(/[\r\n]+/)) {
      const m = /-?\d+(?:\.\d+)?/.exec(line)
      if (!m) continue
      const v = Number(m[0])
      if (!Number.isFinite(v) || v < 0) continue
      values.push(v)
    }
  }
  if (values.length === 0) return null
  return Math.min(1, Math.max(0, Math.max(...values) / 100))
}

/**
 * The verdict on the machine. `ok: false` (the probe threw, or read nothing at
 * all) yields `unknown` — reported, never silently treated as quiet.
 *
 * Any stray is enough for BUSY on its own even at low CPU (another verify or
 * unit run raises to LOADED), because the
 * leftover dev server that produced the four 5000 ms unit timeouts was idle by
 * every CPU measure: it holds ports, file watchers and a node heap, and the
 * damage it does is not visible as load.
 *
 * `gpuBusyFraction` (point 386) is the same judgement on the device the render
 * suites draw with; `gpuUnreadable` is the reason a machine that WAS asked could
 * not answer, and it costs the machine its quiet certificate rather than being
 * swallowed. Both absent means the GPU was not part of this reading at all, which
 * leaves the CPU/process verdict exactly as it was.
 */
export function classifyLoad({
  ok = true, cpuBusyFraction: cpu = null, loadAvgPerCore = null, cpuCount = null, strays = [],
  gpuBusyFraction: gpu = null, gpuUnreadable = null,
} = {}) {
  if (!ok) {
    return {
      level: LEVEL.unknown,
      reasons: ['the load probe could not read the machine — treat the quiet of this run as UNKNOWN, not as proven'],
      strays,
      cpuBusyFraction: null,
      gpuBusyFraction: null,
    }
  }
  const reasons = []
  let level = LEVEL.quiet
  const raise = (to) => {
    if (to === LEVEL.loaded || (to === LEVEL.busy && level === LEVEL.quiet)) level = to
  }
  const pct = (v) => `${Math.round(v * 100)} %`
  if (typeof cpu === 'number') {
    if (cpu >= HEAVY_CPU) {
      reasons.push(`CPU ${pct(cpu)} busy across ${cpuCount ?? '?'} cores — no headroom left`)
      raise(LEVEL.loaded)
    } else if (cpu >= ELEVATED_CPU) {
      reasons.push(`CPU ${pct(cpu)} busy across ${cpuCount ?? '?'} cores — something else is working`)
      raise(LEVEL.busy)
    }
  } else {
    reasons.push('no CPU reading available')
  }
  // The GPU, in the same two steps. The wording names a number and a generic
  // cause — never a specific application, and never a list of the person's
  // windows. One wording for both thresholds: the level above it already says
  // how bad it is.
  if (typeof gpu === 'number' && gpu >= ELEVATED_GPU) {
    reasons.push(`GPU ${pct(gpu)} — a video or another 3-D application is using the device`)
    raise(gpu >= HEAVY_GPU ? LEVEL.loaded : LEVEL.busy)
  }
  if (typeof loadAvgPerCore === 'number' && loadAvgPerCore > 0) {
    if (loadAvgPerCore >= HEAVY_LOADAVG) {
      reasons.push(`run queue ${loadAvgPerCore.toFixed(2)} per core`)
      raise(LEVEL.loaded)
    } else if (loadAvgPerCore >= ELEVATED_LOADAVG) {
      reasons.push(`run queue ${loadAvgPerCore.toFixed(2)} per core`)
      raise(LEVEL.busy)
    }
  }
  for (const kind of new Set(strays.map((s) => s.kind))) {
    const n = strays.filter((s) => s.kind === kind).length
    reasons.push(`${n}× ${strayLabel(kind)} already running`)
    // Another verify run or a competing vitest IS the 27.07. case; a leftover
    // server or browser is a strong warning but not proof the machine is pinned.
    raise(kind === STRAY_KIND.verifyRun || kind === STRAY_KIND.unitRun ? LEVEL.loaded : LEVEL.busy)
  }
  // A machine whose GPU could not be read is not a quiet machine — it is an
  // unmeasured one. Said, not swallowed: the whole point of 386 is that a
  // confident "QUIET, CPU 4 %" was believed while the device was busy. Where some
  // OTHER signal already found load, that finding is the more useful answer and
  // keeps its level; only an otherwise-clean reading loses its certificate.
  // `unmeasuredOnly` says WHICH missing counter alone cost a clean reading its
  // quiet (point 455): a consumer whose work never touches that device — the
  // doctor's unit/build/lint gate — may rest a quiet verdict on the rest.
  let unmeasuredOnly = null
  if (gpuUnreadable) {
    reasons.push(`GPU load NOT measured (${gpuUnreadable}) — the device the render suites draw with was not read`)
    if (level === LEVEL.quiet) {
      level = LEVEL.unknown
      if (typeof cpu === 'number') unmeasuredOnly = 'gpu'
    }
  }
  if (level === LEVEL.quiet) {
    reasons.push(
      `quiet: CPU ${typeof cpu === 'number' ? pct(cpu) : '?'}${typeof gpu === 'number' ? `, GPU ${pct(gpu)}` : ''}, no competing run or leftover found`,
    )
  }
  return { level, reasons, strays, cpuBusyFraction: cpu, gpuBusyFraction: typeof gpu === 'number' ? gpu : null, unmeasuredOnly }
}

// ---------------------------------------------------------------------------
// Decision + reports
// ---------------------------------------------------------------------------

/** Exit code of a DEFERRED run: distinct from 1 (a failure), because nothing failed. */
export const DEFERRED_EXIT = 3

/** Exit code of a run HALTED on this project's own leftovers (point 567). */
export const HALTED_EXIT = 4

/** What a verification leaves running — the leftovers that halt a run and that
 *  `batch-doctor --repair` may end. A build or a vitest run is absent: those are
 *  short-lived and a gate may legitimately be running one. */
export const LEFTOVER_KINDS = new Set([STRAY_KIND.verifyRun, STRAY_KIND.browser, STRAY_KIND.devServer])

/** This project's own leftovers among `strays`. */
export const ownLeftovers = (strays = []) => (strays ?? []).filter((s) => s.fromThisRepo && LEFTOVER_KINDS.has(s.kind))

/**
 * What this invocation should do. `suites` is the pick that is about to run.
 *
 *   proceed — quiet, or nothing timing-sensitive is in the pick, or the mode is
 *             off, or the level is unknown. The load is still REPORTED.
 *   flag    — run, but label the result: a red from these suites is not
 *             evidence (see annotateResult).
 *   defer   — do not run at all (opt-in `--on-load=defer` / VERIFY_ON_LOAD=defer):
 *             an unusable verdict costs more than the run it saves.
 */
export function decideRun({ suites = [], level = LEVEL.unknown, mode: requested = ON_LOAD.flag, strays = [] } = {}) {
  const mode = requested === ON_LOAD.proceed ? ON_LOAD.flag : requested
  const timing = (suites ?? []).filter(isTimingSensitive)
  const quiet = level === LEVEL.quiet
  if (mode === ON_LOAD.off) return { action: 'proceed', timing, why: 'the quiet-machine check is switched off (--on-load=off)' }
  // SELF-INFLICTED LOAD HALTS (point 567). A run started beside this project's own
  // leftover suite, dev server or automation browser produces evidence nobody may
  // use, so it stops before its first frame — whatever the suites, whatever the level.
  const pids = ownLeftovers(strays).map((s) => s.pid)
  if (pids.length && requested === ON_LOAD.proceed) {
    return {
      action: 'proceed', marked: true, timing, pids,
      why: `--on-load=proceed: running beside this project's own leftovers (pid ${pids.join(', ')}) — TAKEN UNDER KNOWN LOAD, its timing verdicts are not clean evidence`,
    }
  }
  if (pids.length) {
    return {
      action: 'halt', timing, pids, exitCode: HALTED_EXIT,
      why: `HALTED — this project's own leftovers are running (pid ${pids.join(', ')}); a run beside them is not evidence`,
    }
  }
  if (quiet) return { action: 'proceed', timing, why: 'the machine is quiet — a verdict from this run is evidence' }
  if (level === LEVEL.unknown) {
    return { action: 'proceed', timing, why: 'the machine could not be read — proceeding, but nothing here proves the run was quiet' }
  }
  if (timing.length === 0) {
    return {
      action: 'proceed',
      timing,
      why: `the machine is ${level}, but this pick runs no timing-sensitive suite — reported, not acted on`,
    }
  }
  if (mode === ON_LOAD.defer) {
    return {
      action: 'defer',
      timing,
      exitCode: DEFERRED_EXIT,
      why: `the machine is ${level} and this pick runs ${timing.join(', ')} — DEFERRED before spending the run`,
    }
  }
  return {
    action: 'flag',
    timing,
    why: `the machine is ${level} and this pick runs ${timing.join(', ')} — the run proceeds, its timing verdicts do NOT count as evidence`,
  }
}

/** How many leftovers the pre-run report names before it summarises the tail. */
export const MAX_LISTED_STRAYS = 6

/** The pre-run report: what the probe saw, and what follows from it. */
export function formatLoadReport({ load, decision, mode = ON_LOAD.flag }) {
  const head = {
    [LEVEL.quiet]: 'QUIET MACHINE — timing verdicts from this run are evidence',
    [LEVEL.busy]: 'MACHINE NOT QUIET (busy)',
    [LEVEL.loaded]: 'MACHINE UNDER LOAD',
    [LEVEL.unknown]: 'MACHINE STATE UNKNOWN',
  }[load.level]
  const lines = [`# quiet-machine check (point 296): ${head}`]
  for (const r of load.reasons ?? []) lines.push(`      ${r}`)
  // Ours first, then the rest, and capped: the report is read at a glance, and
  // the leftovers a reader can act on are the ones from this checkout.
  const all = [...(load.strays ?? [])].sort((a, b) => Number(b.fromThisRepo) - Number(a.fromThisRepo))
  for (const s of all.slice(0, MAX_LISTED_STRAYS)) {
    const cmd = s.cmd.length > 110 ? `${s.cmd.slice(0, 109)}…` : s.cmd
    lines.push(`      leftover pid ${s.pid}: ${strayLabel(s.kind)}${s.fromThisRepo ? ' — FROM THIS CHECKOUT' : ''}  ${cmd}`)
  }
  if (all.length > MAX_LISTED_STRAYS) lines.push(`      … and ${all.length - MAX_LISTED_STRAYS} more`)
  const ours = (load.strays ?? []).filter((s) => s.fromThisRepo)
  if (ours.length) {
    lines.push(
      '      these are leftovers of this project\'s own tooling; a forgotten dev server has already cost a whole unit run',
      `      (4× "Test timed out in 5000ms" on 27.07.2026). Shut them down: ${killAdvice(ours.map((s) => s.pid))}`,
    )
  }
  lines.push(`      → ${decision.why}`)
  if (decision.action === 'flag') {
    lines.push('      to skip a run like this instead of flagging it: --on-load=defer (or VERIFY_ON_LOAD=defer)')
  }
  if (decision.action === 'defer') {
    lines.push('      run it again on a quiet machine, or force it with --on-load=flag / --on-load=off')
  }
  if (decision.action === 'halt') {
    lines.push(
      `      clear them: ${killAdvice(decision.pids ?? [])}`,
      '      deliberate leftovers? run anyway with --on-load=proceed (the result is then marked TAKEN UNDER KNOWN LOAD)',
    )
  }
  if (mode === ON_LOAD.off) lines.push('      (the check is off — this is a report only)')
  return lines
}

/** The platform-appropriate kill line for a list of leftovers. */
export function killAdvice(pids, platform = process.platform) {
  const list = (pids ?? []).map(Number).filter(Number.isFinite)
  if (list.length === 0) return ''
  return platform === 'win32'
    ? `taskkill /F /T ${list.map((p) => `/PID ${p}`).join(' ')}`
    : `kill ${list.join(' ')}`
}

/**
 * The POST-run label — the half a reader actually acts on.
 *
 * The asymmetry is the whole content: load produces false REDS, not false
 * greens. A green taken under load still counts (the checks passed despite the
 * handicap); a red from a timing-sensitive suite under load is not evidence and
 * must be re-run alone before anyone believes it.
 */
export function annotateResult({ level = LEVEL.unknown, redSuites = [], green = false, strays = [], marked = false } = {}) {
  const lines = marked
    ? [`# TAKEN UNDER KNOWN LOAD (--on-load=proceed, point 567): own leftovers pid ${ownLeftovers(strays).map((s) => s.pid).join(', ')} ran beside it — its timing verdicts are NOT clean evidence.`]
    : []
  if (level === LEVEL.quiet) return lines
  const state = level === LEVEL.unknown ? 'a machine whose quiet could not be verified' : `a machine that was ${level}`
  if (green) {
    lines.push(
      `# NOTE: this run happened on ${state} — the GREEN still counts.`,
      '#       Load produces false REDS, not false greens: every check passed despite the handicap.',
    )
    return lines
  }
  const timing = redSuites.filter(isTimingSensitive)
  const other = redSuites.filter((s) => !isTimingSensitive(s))
  // A failure with no red SUITE here is a deterministic stage — a broken build,
  // a lint finding (a unit stage that dies earlier is labelled by
  // annotateStageFailure instead). Load does not cause those, and labelling them "not
  // authoritative" would teach the reader to skip the label where it matters.
  if (timing.length === 0 && other.length === 0) return lines
  lines.push(`# UNDER LOAD — NOT AUTHORITATIVE: this red was taken on ${state}.`)
  if (timing.length) {
    lines.push(
      `#       ${timing.join(', ')} ${timing.length === 1 ? 'is a timing verdict' : 'are timing verdicts'} — a busy machine turns them red on its own.`,
      '#       House rule (point 294): judge a red only on a QUIET machine. Re-run these alone before treating this as evidence:',
      `#         npm test -- ${timing.join(' ')}`,
    )
  }
  if (other.length) {
    lines.push(`#       ${other.join(', ')} ${other.length === 1 ? 'is' : 'are'} less timing-sensitive, but corroborate before acting on ${other.length === 1 ? 'it' : 'them'}.`)
  }
  const ours = strays.filter((s) => s.fromThisRepo)
  if (ours.length) lines.push(`#       Shut the leftovers down first: ${killAdvice(ours.map((s) => s.pid))}`)
  return lines
}

/**
 * The same label for a stage that dies BEFORE the browser suites — the vitest
 * layer above all. That is not a hypothetical: the 27.07. leftover dev server
 * produced four "Test timed out in 5000ms" failures in tests that pass in 582 ms
 * alone, and the runner exits fail-fast there without ever reaching
 * annotateResult.
 */
export function annotateStageFailure({ stage = 'unit', level = LEVEL.unknown, strays = [] } = {}) {
  if (level === LEVEL.quiet) return []
  const lines = [
    `# UNDER LOAD — the ${stage} stage failed on ${level === LEVEL.unknown ? 'a machine whose quiet could not be verified' : `a machine that was ${level}`}.`,
    '#       A timeout failure under load is not evidence of a broken test; re-run it on a quiet machine.',
  ]
  const ours = strays.filter((s) => s.fromThisRepo)
  if (ours.length) lines.push(`#       Leftovers seen before the run: ${killAdvice(ours.map((s) => s.pid))}`)
  return lines
}
