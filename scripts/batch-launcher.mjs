// THE LINUX LAUNCHER (point 474, user 03.08.2026) — a self-scheduling daemon.
//
// On Windows the launcher is the Scheduled Task `HoA-Batch-Autostart`, which runs
// `scripts/batch-autostart.mjs` every 15 minutes and survives crashes and reboots.
// The Linux container the project moved to has NO OS scheduler at all — `cron`,
// `crond`, `systemctl` and `at` are absent and PID 1 is `sh` — so there is nothing
// to register the task as. Without a launcher the batch cannot hand over: the
// point boundary is refused while the launcher is not provably armed, which is
// correct (a stop with nothing to restart the batch ENDS it) and left an
// autonomous run on this host unable to end a session at all.
//
// So the trigger is rebuilt in the only place that is always available here: a
// detached node process that ticks on the same interval. ONLY THE TRIGGER. Each
// tick runs `scripts/batch-autostart.mjs` as a child, exactly as the task did, so
// the hard singleton, the claim reservation and the spawn decision are untouched
// — this file can never spawn a session past them, because it never spawns one.
//
// `--start`, `--arm` and `--daemon` refuse to run from a git WORKTREE, for the
// reason `chat-watcher.mjs` does:
// its record would land in a checkout nothing reads, and its tick would run the
// launcher with a throwaway tree as its working directory. On Windows it refuses
// outright and points at the Scheduled Task — a second launcher beside the task
// would be two triggers for one batch.
//
//   node scripts/batch-launcher.mjs --start    start it, detached
//   node scripts/batch-launcher.mjs --arm      automatic start; honour --stop
//   node scripts/batch-launcher.mjs --stop     stop it
//   node scripts/batch-launcher.mjs --status   what state it is in
//   node scripts/batch-launcher.mjs --daemon   INTERNAL: the loop itself
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { REPO_ROOT, repoPath } from './repo-paths.mjs'
import { writeJsonAtomic } from './atomic-write.mjs'
import { probePid, LAUNCHER_TICK_MS } from './batch-singleton.mjs'
import { isMainModule } from './is-main.mjs'
import { pauseState } from './batch-lock.mjs'
import { describePause } from './batch-pause-core.mjs'
import {
  LAUNCHER_DAEMON_NAME,
  LAUNCHER_RECORD_VERSION,
  LAUNCHER_TASK_NAME,
  WAKE_MIN_GAP_MS,
  WAKE_POLL_MS,
  classifyDaemonRecord,
  launcherRemedy,
  ownershipSignal,
  releaseSpawnDecision,
} from './batch-launcher-core.mjs'
import { initialStallState, judgeSleep, judgeTick, markAlertDelivered } from './launcher-stall-core.mjs'
import { resumeArmDecision } from './batch-launcher-core.mjs'
import { notify } from './notify.mjs'
import { spawnHousekeepingIfDue } from './housekeeping.mjs'
import { LOCK_PATH, assessOwner, bootTimeMs, readOwnerLock } from './batch-singleton.mjs'

const LAUNCHER_RECORD_PATH = repoPath('.claude/batch-launcher.json')
const LAUNCHER_LOG_PATH = repoPath('.claude/batch-launcher.log')
const SELF_PATH = fileURLToPath(import.meta.url)

/** How long a single tick may take before it is killed. One whole interval: the
 *  launcher's own work is seconds, and a tick still running when the next is due
 *  is wedged, not slow. */
const TICK_TIMEOUT_MS = LAUNCHER_TICK_MS

/** How long `--start` waits for the child to publish its record before reporting
 *  what it sees. Node's own startup, not the tick's. */
const START_SETTLE_MS = 8000

/** How long one stall alert send may take before the daemon moves on. The
 *  loop is what this alarm protects; it must never hang on its own voice. A
 *  send that settles later is harmless — its late result is dropped. */
const ALERT_SEND_TIMEOUT_MS = 30_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** `.git` is a DIRECTORY in the real checkout and a FILE inside a worktree.
 *  Three answers, because an UNREADABLE `.git` is neither (Sol review,
 *  finding 5): true, false, or null for "could not be verified". */
function worktreeVerdict(root = REPO_ROOT) {
  try {
    return !statSync(join(root, '.git')).isDirectory()
  } catch {
    return null
  }
}

/** The CLI's coarse form: an unverifiable checkout refuses like a worktree —
 *  a launcher must never be armed from a tree nobody could even read. */
export function inWorktree(root = REPO_ROOT) {
  return worktreeVerdict(root) !== false
}

export function readLauncherRecord(path = LAUNCHER_RECORD_PATH) {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/**
 * The daemon's state, read and judged: { state, record }. `state` is the raw
 * launcher vocabulary ('ready' | 'running' | 'disabled' | 'unknown') that
 * `classifyLauncherState` maps to armed/disabled/unknown — the same one the
 * Windows probe reads off the Scheduled Task.
 */
export function launcherState({
  recordPath = LAUNCHER_RECORD_PATH,
  now = Date.now(),
  tickMs = LAUNCHER_TICK_MS,
} = {}) {
  const record = readLauncherRecord(recordPath)
  const pid = Number(record?.pid)
  const probe = Number.isInteger(pid) && pid > 0 ? probePid(pid) : null
  return { state: classifyDaemonRecord({ record, probe, now, tickMs }), record }
}

function appendLog(logPath, line) {
  try {
    mkdirSync(dirname(logPath), { recursive: true })
    appendFileSync(logPath, `${new Date().toISOString()} ${line}\n`)
  } catch {
    /* a log that cannot be written must never take the launcher down */
  }
}

/**
 * ONE TICK: run `scripts/batch-autostart.mjs` exactly as the Scheduled Task did.
 * Its stdout/stderr go to the launcher log; its own decisions it records in
 * `.claude/autostart.log` as before. Resolves with the exit code (null when it
 * had to be killed); never rejects — a failed tick is a logged tick, not the end
 * of the launcher.
 */
export function runBatchTick({ logPath = LAUNCHER_LOG_PATH, timeoutMs = TICK_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let fd = 'ignore'
    try {
      mkdirSync(dirname(logPath), { recursive: true })
      fd = openSync(logPath, 'a')
    } catch {
      /* no log file — the tick still runs */
    }
    // The daemon runs for weeks and ticks ~96 times a day: a descriptor left open
    // per tick is a slow leak that would eventually take the launcher down, which
    // is the one process that must not die.
    const closeLog = () => {
      if (typeof fd !== 'number') return
      try {
        closeSync(fd)
      } catch {
        /* already closed */
      }
      fd = 'ignore'
    }
    let child
    try {
      child = spawn(process.execPath, [repoPath('scripts/batch-autostart.mjs')], {
        cwd: REPO_ROOT,
        stdio: ['ignore', fd, fd],
        windowsHide: true,
      })
    } catch (e) {
      closeLog()
      appendLog(logPath, `tick failed to start: ${(e && e.message) || e}`)
      resolve(null)
      return
    }
    const timer = setTimeout(() => {
      appendLog(logPath, `tick exceeded ${timeoutMs} ms — killed`)
      try {
        child.kill('SIGKILL')
      } catch {
        /* already gone */
      }
    }, timeoutMs)
    child.on('error', (e) => {
      clearTimeout(timer)
      closeLog()
      appendLog(logPath, `tick errored: ${(e && e.message) || e}`)
      resolve(null)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      closeLog()
      resolve(code)
    })
  })
}

/**
 * THE DAEMON LOOP. `tick` is injected so the loop can be exercised without
 * touching the batch — the same shape `lastWorkOrderTickSince` uses for `git`.
 *
 * IT RUNS ONCE, AND THE PUBLISH IS WHAT SAYS SO. The record used to be judged only
 * at the top: check, then publish — and two starts milliseconds apart both clear a
 * check nobody has published against yet. Node's own ~50–100 ms boot makes that
 * window trivial to hit, and six simultaneous starts left two to five daemons
 * ticking, every round. So the claim is made by the publish itself: ownership is
 * re-read immediately BEFORE every write, the record is one atomic rename, and
 * whoever wrote last owns it — every other daemon sees a live foreign pid at its
 * next publish and leaves WITHOUT writing. That converges to exactly one survivor,
 * because after the globally last write no other process writes again.
 *
 * The same read honours a STOP: a stop mark laid down after this daemon came up is
 * an order to it too, whichever pid the record names. Otherwise the loser of a race
 * outlives `--stop` and re-arms the record at its next tick, making the one promise
 * `--stop` exists to give — nothing will restart the batch — false.
 */
export async function runDaemon({
  tick = runBatchTick,
  recordPath = LAUNCHER_RECORD_PATH,
  logPath = LAUNCHER_LOG_PATH,
  tickMs = LAUNCHER_TICK_MS,
  // THE END OF OWNERSHIP WAKES IT (point 612). The daemon watches the batch lock
  // while it sleeps and brings its next tick forward the moment NOBODY owns the
  // batch any more — released, handed over, idle or lease-expired alike — instead
  // of discovering it up to a quarter of an hour later. The verdict is
  // `assessOwner`'s, the same one the tick itself uses, so there is one code path
  // deciding "ownership just ended". All of it is injected so the loop can be
  // exercised without a batch.
  //
  // The probe is two `/proc` reads on Linux, which is the only host this daemon
  // runs on (`--daemon` refuses win32, where the same call is a PowerShell round
  // trip) — cheap enough for a five-second poll.
  //
  // IT PASSES NO `work`, and the cost of that is bounded to ONE tick. Building it
  // means `assessOwnerWork`, which runs pid probes and git queries — far too heavy
  // for a five-second poll. Without it an expired lease reads as ended here even
  // where the owner's declared work is still producing (point 556's protection),
  // so the sleep is cut short once; the TICK then builds the real `work` and skips
  // correctly. It cannot repeat: the wake fires on a CHANGE of signal, and the
  // signal is stable across that skip. The lock-recorded `declaredWait` IS honoured
  // (`ownershipVerdict` reads it off the lock), so the sanctioned long wait costs
  // nothing at all; only a declaration living solely in `batch-in-flight.json` can
  // buy that single spurious tick — and declaring is itself a tool call, which
  // moves `claimedAt` and takes the owner out of the idle branch anyway.
  readLock = () => readOwnerLock(LOCK_PATH),
  assess = (lock) =>
    assessOwner(lock, { now: Date.now(), bootTime: bootTimeMs(), probe: probePid(lock?.pid ?? 0) }),
  isPaused = () => pauseState().state !== 'none',
  pollMs = WAKE_POLL_MS,
  wakeGapMs = WAKE_MIN_GAP_MS,
  // THE DAEMON'S OWN VOICE (point 859). A dead tick used to be a log line and
  // nothing else — but on 23.08.2026 the container sickened, every child spawn
  // timed out for 3.5 hours, and every alert path lived in exactly such a
  // child. This is the one alert that must not need a child process, so it is
  // sent from THIS process: notify() is an HTTPS POST, judged by the pure core
  // and throttled by the escalation ladder. Injected so a test alerts a fake.
  sendAlert = notify,
  // The send gets a BUDGET, not trust (Sol review, finding 1): notify bounds
  // its own fetch, but the ladder import and any injected channel do not, and
  // an unbounded await here would stall the very loop this alarm watches over.
  alertTimeoutMs = ALERT_SEND_TIMEOUT_MS,
  // HOUSEKEEPING (point 1509): after a tick, at most once per 24 h, SPAWN
  // scripts/housekeeping.mjs detached. Synchronous and never awaited: one small
  // JSON read and a spawn, no traversal here. Null (the default) does nothing,
  // so only the real `--daemon` entry wires it and no test daemon cleans a disk.
  housekeep = null,
} = {}) {
  const existing = launcherState({ recordPath, tickMs })
  if ((existing.state === 'ready' || existing.state === 'running') && Number(existing.record?.pid) !== process.pid) {
    throw new Error(
      `a launcher daemon is already running (pid ${existing.record?.pid}, ${existing.state}) — nothing started.`,
    )
  }

  const probe = probePid(process.pid)
  const pidStartedAt =
    probe && typeof probe.startedAt === 'number'
      ? probe.startedAt
      : Date.now() - Math.round(process.uptime() * 1000)
  const startedAt = Date.now()
  const base = { v: LAUNCHER_RECORD_VERSION, name: LAUNCHER_DAEMON_NAME, pid: process.pid, pidStartedAt, startedAt, tickMs }
  let lastTickAt = startedAt
  let leaving = null
  // The lock state as the last observation saw it, and when an early tick last
  // ran. Both live across the whole loop: the watcher reacts to a CHANGE (a lock
  // that has been free for hours is not an event), and the floor keeps a tick
  // that could not spawn from waking itself again five seconds later.
  let lastSignal = null
  let lastWakeAt = 0
  let housekeepingSpawnAt = 0
  /** Ownership as ONE comparable string, or null when the lock could not be read
   *  at all — a watcher that cannot read must never take the launcher down, so
   *  the failure is logged and the 15-minute tick carries on as the backstop. */
  const observeOwnership = () => {
    try {
      const seen = readLock()
      return ownershipSignal({ lock: seen, assessment: seen ? assess(seen) : null })
    } catch (e) {
      appendLog(logPath, `lock watch failed: ${(e && e.message) || e}`)
      return null
    }
  }
  /** Writes the record, unless somebody else's claim or a stop order says not to.
   *  Returns false when this daemon has just lost the singleton and must leave. */
  const publish = (patch = {}) => {
    const seen = launcherState({ recordPath, tickMs })
    if (seen.record?.stopped === true && Number(seen.record.stoppedAt) >= startedAt) {
      leaving = 'a stop was ordered'
      return false
    }
    if ((seen.state === 'ready' || seen.state === 'running') && Number(seen.record?.pid) !== process.pid) {
      leaving = `pid ${seen.record?.pid} holds the record (${seen.state})`
      return false
    }
    try {
      writeJsonAtomic(recordPath, { ...base, lastTickAt, ...patch })
    } catch (e) {
      appendLog(logPath, `record write failed: ${(e && e.message) || e}`)
    }
    return true
  }
  // Leaves the record exactly as it stands: the daemon that owns it is still
  // ticking, and a parting `stopped` mark from a loser would disarm a live
  // launcher — the same lie from the other side.
  const leave = () => {
    appendLog(logPath, `launcher leaving (pid ${process.pid}) — ${leaving}`)
    return 'yielded'
  }

  let stopping = false
  let wake = null
  const stop = (signal) => {
    stopping = true
    appendLog(logPath, `stopping on ${signal}`)
    if (wake) wake()
  }
  process.on('SIGTERM', () => stop('SIGTERM'))
  process.on('SIGINT', () => stop('SIGINT'))

  if (!publish()) return leave()
  appendLog(logPath, `launcher up (pid ${process.pid}, every ${Math.round(tickMs / 1000)} s)`)

  /** The stall watch's running state (point 859), threaded through the pure
   *  core. Speaks through `sendAlert`; a failed or refused send never takes
   *  the launcher down, and the core re-demands it on the next dead tick. */
  let stall = initialStallState()
  const speak = async (kind, { title, message, priority, key }) => {
    let ok = false
    try {
      // Race, not trust: a hung send loses to the budget and the loop moves on.
      // The losing promise may settle later; its result is dropped.
      ok = await Promise.race([
        Promise.resolve(sendAlert(title, message, priority, key ? { key } : { escalate: false })).then(
          (r) => r === true,
          () => false,
        ),
        sleep(alertTimeoutMs).then(() => false),
      ])
    } catch {
      /* a broken alert channel must never take the launcher down */
    }
    appendLog(
      logPath,
      `stall-watch: ${kind} ${ok ? 'sent' : 'not sent (no topic, held back by the ladder, send failed, or timed out)'}`,
    )
    return ok
  }

  while (!stopping) {
    // Checked again right here, before the tick rather than after it: a daemon
    // that lost the record must not spend an interval running the batch first.
    if (!publish({ tickInFlight: true, tickStartedAt: Date.now() })) return leave()
    // THE BASELINE FOR THE COMING SLEEP IS THE STATE THE TICK ACTED ON (point
    // 644, measured 11.08.2026). It used to be whatever the sleep's FIRST POLL
    // happened to see, and the first poll is armed only after the tick and its
    // record writes are done — so every ownership change that landed in that
    // window became the baseline instead of an event, and the daemon then slept
    // the whole interval out with nobody owning the batch. That is the exact
    // latency point 612 removed, reintroduced through the back door, and it is
    // what turned `main` red (CI run 31504918389): the same gap left the daemon
    // test's second tick waiting for a quarter of an hour, which vitest reports
    // as a TIMEOUT rather than a missed budget. Measured on the runner, the poll
    // follows the tick by 1 ms at the median and 14 ms at the worst of 400
    // samples, with the event loop's own lag never past 23 ms — so the window is
    // narrow, it is not empty, and nothing bounds it: one starved scheduling
    // moment is all it takes, and the wake is then lost for good rather than
    // late. Reading here closes it: anything that ends ownership from the tick's
    // start onward is a CHANGE.
    lastSignal = observeOwnership() ?? lastSignal
    let tickCode = null
    try {
      tickCode = await tick({ logPath })
      appendLog(logPath, `tick finished (exit ${tickCode === null ? 'killed' : tickCode})`)
    } catch (e) {
      appendLog(logPath, `tick threw: ${(e && e.message) || e}`)
    }
    // The stall watch (point 859): a NUMBER means a child ran to an exit — the
    // container can spawn, the ordinary machinery has its voice back. NULL is
    // the voiceless state: spawn failed, child errored, or hung and was killed.
    {
      const verdict = judgeTick({ state: stall, alive: tickCode !== null, now: Date.now() })
      stall = verdict.state
      if (verdict.log) appendLog(logPath, `stall-watch: ${verdict.log}`)
      // Only a CONFIRMED delivery arms the recovery notice — "alerted" means
      // the user actually got one, not that one was demanded.
      if (verdict.alert && (await speak('alert', verdict.alert))) stall = markAlertDelivered(stall)
      if (verdict.recovery) await speak('recovery notice', verdict.recovery)
    }
    lastTickAt = Date.now()
    if (housekeep) {
      try {
        const r = housekeep({ now: Date.now(), lastSpawnAt: housekeepingSpawnAt })
        if (r && r.spawned) {
          housekeepingSpawnAt = r.lastSpawnAt
          appendLog(logPath, `housekeeping spawned (${r.reason})`)
        }
      } catch (e) {
        appendLog(logPath, `housekeeping spawn failed: ${(e && e.message) || e}`)
      }
    }
    if (!publish({ tickInFlight: false })) return leave()
    if (stopping) break
    // Interruptible, and WATCHFUL: a stop signal must not have to wait out a whole
    // interval, and neither must a release. The poll only ever shortens this
    // sleep — the tick it brings forward is the same child as always, so the hard
    // singleton below it is untouched and no second owner can come of it.
    const sleepStartedAt = Date.now()
    await new Promise((resolve) => {
      const deadline = Date.now() + tickMs
      let timer = null
      let done = false
      const finish = () => {
        if (done) return
        done = true
        if (timer) clearTimeout(timer)
        timer = null
        resolve()
      }
      const poll = () => {
        timer = null
        if (stopping || Date.now() >= deadline) return finish()
        let decision = { wake: false, reason: '' }
        const signal = observeOwnership()
        try {
          if (signal !== null) {
            decision = releaseSpawnDecision({
              signal,
              previous: lastSignal,
              now: Date.now(),
              paused: isPaused(),
              lastWakeAt,
              minGapMs: wakeGapMs,
            })
            lastSignal = signal
          }
        } catch (e) {
          // A watcher that cannot decide must never take the launcher down
          // either: the 15-minute tick is the backstop and it is still running.
          appendLog(logPath, `lock watch failed: ${(e && e.message) || e}`)
        }
        if (decision.wake) {
          lastWakeAt = Date.now()
          appendLog(logPath, `early tick — ${decision.reason}`)
          return finish()
        }
        timer = setTimeout(poll, Math.max(1, Math.min(pollMs, deadline - Date.now())))
      }
      wake = finish
      timer = setTimeout(poll, Math.max(1, Math.min(pollMs, tickMs)))
    })
    wake = null
    // A sleep that overshot by a whole interval was slept THROUGH — the host
    // suspended or froze (point 859: the incident's timers fired hours late).
    // The mark only lowers the alert threshold; a healthy first tick clears it.
    {
      const verdict = judgeSleep({ state: stall, plannedMs: tickMs, actualMs: Date.now() - sleepStartedAt, tickMs })
      stall = verdict.state
      if (verdict.log) appendLog(logPath, `stall-watch: ${verdict.log}`)
    }
  }

  publish({ stopped: true, stoppedAt: Date.now() })
  appendLog(logPath, 'launcher down')
  return 'stopped'
}

/** Start the daemon detached, so it outlives the session that started it.
 *  `spawner` is injected so the asynchronous spawn-error path is TESTED with a
 *  child that really emits 'error', not with a pre-formed failure result. */
export async function startDaemon({ recordPath = LAUNCHER_RECORD_PATH, tickMs = LAUNCHER_TICK_MS, spawner = spawn } = {}) {
  const before = launcherState({ recordPath, tickMs })
  if (before.state === 'ready' || before.state === 'running') {
    return { started: false, ...before, reason: 'already running' }
  }
  const child = spawner(process.execPath, [SELF_PATH, '--daemon'], {
    cwd: REPO_ROOT,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  // An ASYNCHRONOUS spawn failure (EAGAIN under pressure — the incident's exact
  // weather) emits 'error' later; without a listener that is an uncaught event
  // that crashes the CALLER, which since point 859 includes the SessionStart
  // hook. Recorded here, reported below (Sol review, finding 2).
  let spawnError = null
  child.on('error', (e) => {
    spawnError = e
  })
  child.unref()
  const deadline = Date.now() + START_SETTLE_MS
  for (;;) {
    const now = launcherState({ recordPath, tickMs })
    if (spawnError) {
      return { started: false, ...now, reason: `the daemon could not be spawned: ${spawnError.message || spawnError}` }
    }
    if (now.state === 'ready' || now.state === 'running') return { started: true, ...now }
    if (Date.now() >= deadline) return { started: false, ...now, reason: 'the daemon published no record' }
    await sleep(200)
  }
}

/**
 * Automatic arming for SessionStart and container startup. Both call this seam;
 * a test drives it with fakes —
 * including a spawn that fails asynchronously — and proves it NEVER throws:
 * a hook that cannot arm must still orient its session.
 *
 * Returns { armed, attempted, reason, pid }:
 *   attempted=false — the decision refused (already armed, stopped, win32,
 *                     worktree/unverifiable checkout); nothing was spawned.
 *   attempted=true  — a start ran; `armed` says whether it took.
 */
export async function armLauncherAtSessionStart({
  platform = process.platform,
  worktree = worktreeVerdict(),
  readState = launcherState,
  start = startDaemon,
} = {}) {
  try {
    const decision = resumeArmDecision({ state: readState().state, platform, worktree })
    if (!decision.arm) return { armed: false, attempted: false, reason: decision.reason, pid: null }
    const r = await start()
    const armed = r.started === true || r.state === 'ready' || r.state === 'running'
    return {
      armed,
      attempted: true,
      reason: armed ? r.reason || decision.reason : r.reason || 'the daemon published no record',
      pid: r.record?.pid ?? null,
    }
  } catch (e) {
    return { armed: false, attempted: true, reason: `arming failed: ${(e && e.message) || e}`, pid: null }
  }
}

/**
 * Stop it, and RECORD that it was stopped — a disarmed launcher must be
 * distinguishable from an unreadable one, or the fix cannot be named.
 *
 * IT VERIFIES INSTEAD OF ASSUMING. Killing the recorded pid and then reporting the
 * mark it just wrote cannot tell "stopped" from "stopped one of them": anything
 * still alive republishes and the launcher is armed again, while `--stop` has
 * already promised that nothing will restart the batch. So the record is re-read
 * after the kill, and whatever still reads armed is stopped too — and the verdict
 * returned is the one the record actually gives, never the one that was written.
 */
export async function stopDaemon({
  recordPath = LAUNCHER_RECORD_PATH,
  tickMs = LAUNCHER_TICK_MS,
  rounds = 3,
} = {}) {
  const armed = (s) => s.state === 'ready' || s.state === 'running'
  let killed = false
  let state = launcherState({ recordPath, tickMs })
  for (let round = 0; round < rounds; round++) {
    const pid = Number(state.record?.pid)
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && probePid(pid).exists) {
      try {
        process.kill(pid, 'SIGTERM')
        killed = true
      } catch {
        /* gone between the probe and the signal */
      }
      const deadline = Date.now() + 5000
      while (probePid(pid).exists && Date.now() < deadline) await sleep(200)
      if (probePid(pid).exists) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          /* gone */
        }
        while (probePid(pid).exists && Date.now() < deadline + 2000) await sleep(100)
      }
    }
    // Written whatever happened: the daemon marks its own stop on SIGTERM, but a
    // killed or already-dead one cannot, and the state must still say "disabled"
    // rather than "unknown".
    try {
      writeJsonAtomic(recordPath, { ...(state.record ?? { v: LAUNCHER_RECORD_VERSION }), stopped: true, stoppedAt: Date.now() })
    } catch {
      /* reported through the state below */
    }
    // The moment a survivor would need to publish itself over that mark.
    await sleep(300)
    state = launcherState({ recordPath, tickMs })
    if (!armed(state)) break
  }
  return { killed, stopped: !armed(state), ...state }
}

// --- CLI ----------------------------------------------------------------------

if (isMainModule(import.meta.url)) {
  const arg = process.argv[2] ?? '--status'
  const remedy = launcherRemedy()

  const refuseOnWindows = () => {
    console.error(
      `on Windows the launcher is the Scheduled Task "${LAUNCHER_TASK_NAME}", not this daemon — two triggers for ` +
        `one batch is exactly the double-spawn the singleton exists to prevent. Arm it with \`${remedy.command}\` ` +
        'in an elevated PowerShell; read its state with `node scripts/batch-boundary.mjs --status`.',
    )
    process.exit(1)
  }
  const refuseWorktree = () => {
    console.error(
      'scripts/batch-launcher.mjs must not run from a git WORKTREE: its record would land in a checkout the ' +
        'guards never read, and its tick would run the launcher with a throwaway tree as its working directory. ' +
        'Run it from the main checkout.',
    )
    process.exit(1)
  }

  if (arg === '--status') {
    const s = launcherState()
    // The PARK is half the answer to "will anything happen?" (point 445): an armed
    // launcher whose every tick bails at a pause record is not a running batch, and
    // a clocked park says when it will be one again.
    const park = pauseState()
    console.log(JSON.stringify({ platform: process.platform, launcher: remedy.name, ...s, pause: park }, null, 2))
    if (process.platform === 'win32') {
      console.log(`\nOn Windows the launcher is the Scheduled Task "${LAUNCHER_TASK_NAME}" — this record is not it.`)
    } else if (s.state === 'ready' || s.state === 'running') {
      console.log(`\nThe launcher is ARMED (${s.state}).`)
    } else {
      console.log(`\nThe launcher is NOT armed (${s.state}). Start it: ${remedy.command}`)
    }
    if (park.state !== 'none') console.log(describePause(park))
  } else if (arg === '--arm') {
    if (process.platform === 'win32') refuseOnWindows()
    if (inWorktree()) refuseWorktree()
    // The container's start path (entrypoint and postStartCommand) runs this, so
    // the egress refresher is armed here too — before, and independent of, the
    // launcher decision: a deliberately stopped batch still needs its egress.
    try {
      const { armEgressRefresher } = await import('./egress-refresh.mjs')
      const egress = armEgressRefresher({ say: (line) => console.error(line) })
      console.log(`egress refresher: ${egress.started ? `started (pid ${egress.pid})` : egress.reason}`)
    } catch (e) {
      console.error(`EGRESS FAILURE REFRESHER NOT RUNNING: could not arm it (${e?.message ?? e})`)
    }
    const r = await armLauncherAtSessionStart()
    console.log(JSON.stringify(r, null, 2))
    // Already armed and deliberately stopped are successful automatic no-ops.
    process.exit(r.attempted && !r.armed ? 1 : 0)
  } else if (arg === '--start') {
    if (process.platform === 'win32') refuseOnWindows()
    if (inWorktree()) refuseWorktree()
    const r = await startDaemon()
    console.log(JSON.stringify(r, null, 2))
    console.log(
      r.started
        ? `\nLauncher started (pid ${r.record?.pid}). It ticks scripts/batch-autostart.mjs every ` +
            `${Math.round(LAUNCHER_TICK_MS / 60000)} min and survives this session.`
        : `\nNothing started: ${r.reason}.`,
    )
    process.exit(r.started || r.reason === 'already running' ? 0 : 1)
  } else if (arg === '--stop') {
    if (process.platform === 'win32') refuseOnWindows()
    const r = await stopDaemon()
    console.log(JSON.stringify(r, null, 2))
    console.log(
      r.stopped
        ? `\nThe launcher is now ${r.state}. Nothing will restart the batch until it is started again.`
        : `\nThe launcher is STILL ${r.state} (pid ${r.record?.pid}) — it was NOT stopped, and it will go on ` +
            'ticking. Run --stop again, and --status to read what it says.',
    )
    process.exit(r.stopped ? 0 : 1)
  } else if (arg === '--daemon') {
    if (process.platform === 'win32') refuseOnWindows()
    if (inWorktree()) refuseWorktree()
    try {
      await runDaemon({ housekeep: spawnHousekeepingIfDue })
    } catch (e) {
      console.error((e && e.message) || String(e))
      process.exit(1)
    }
  } else {
    console.error(`unknown argument "${arg}". Usage: --start | --arm | --stop | --status`)
    process.exit(1)
  }
}
