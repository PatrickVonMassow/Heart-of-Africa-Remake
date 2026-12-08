#!/usr/bin/env node
// THE SWITCH THAT MOVES WORK TOWARDS THE CROSS LANE (work-order point 654, A2; widened by 667).
//
//   node scripts/lane-routing.mjs --status     # what goes where right now
//   node scripts/lane-routing.mjs --more       # one step towards the cross lane
//   node scripts/lane-routing.mjs --less       # one step back towards the main chain
//   node scripts/lane-routing.mjs --set offload|prefer-cross|default|main-only
//   node scripts/lane-routing.mjs --json       # the same, machine-readable
//
// WHY IT EXISTS (user 11.08.2026): two vendors, two allowances that run out at different
// times. Rather than wait until the main chain's volume is nearly spent, the user wants to
// shift load to the cross lane EARLIER — first the work that needs no write access at all:
// diagnoses, audits, enumerations, explanations.
//
// AND SINCE POINT 667, AUTHORING TOO. At `prefer-cross` the `author` kind goes to the cross
// lane — since 18.08.2026 for the hard and critical points as well, which is the largest
// single item of the spend; the role swap it needs is built — the cross lane stands in the
// author allowlist and the `commit-msg` hook takes its trailer. The main chain reviews,
// judges the picture and lands. At offload the cross lane also runs feature-worktree suites.
//
// The setting lives in the MAIN checkout's `.claude/lane-routing.json` (git-ignored, this
// machine's state; the older file name in LEGACY.files.routing is read while the new file is
// absent and never rewritten), and every consumer — `scripts/ask-lane.mjs`, `scripts/cross-review.mjs`,
// the delegation brief and the board footer — READS it rather than keeping its own copy.
// The decisions are pure and Vitest-covered in scripts/lane-routing-core.mjs.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, sep as sep_ } from 'node:path'
import { writeJsonAtomic } from './atomic-write.mjs'
import { isMainModule } from './is-main.mjs'
import { REPO_ROOT } from './repo-paths.mjs'
import { CROSS } from './model-lanes.mjs'
import {
  KIND_NOTES,
  LEGACY_SETTING_FILE_NAME,
  NEVER_ROUTED,
  SAFE_SETTING,
  SETTINGS,
  SETTING_NOTES,
  afterLaneRun,
  effectiveRoute,
  fallbackLine,
  normaliseSetting,
  readSetting,
  routeLabel,
  routingTable,
  settingPathFrom,
  statusLine,
  step,
  writeState,
} from './lane-routing-core.mjs'

/**
 * The state file, resolved to the MAIN checkout even from a delegated agent's worktree.
 * `LANE_ROUTING_FILE` redirects it, which is how the CLI suite exercises the real command
 * without touching the developer's own setting.
 */
const SETTING_FILE =
  process.env.LANE_ROUTING_FILE ||
  settingPathFrom(
    spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      windowsHide: true,
    }).stdout ?? '',
    REPO_ROOT,
    { sep: sep_ },
  )

/** The older state file beside the given one: read while the new file is absent, never written. */
export function legacySettingFile(file = SETTING_FILE) {
  return join(dirname(file), LEGACY_SETTING_FILE_NAME)
}

/**
 * The setting in force, and what (if anything) was wrong with the file.
 *
 * A MISSING file is the default (nothing was ever set); a file that is there and unusable
 * is SAFE_SETTING with the problem named — never a throw. Every caller of this is on the
 * path of some other piece of work, and a switch that can break a diagnosis is worse than
 * no switch. While the file is absent, the older file beside it is read instead; the next
 * write goes to the new file only.
 */
export function currentSetting(file = SETTING_FILE) {
  let raw = null
  try {
    const legacy = legacySettingFile(file)
    const source = existsSync(file) ? file : existsSync(legacy) ? legacy : null
    raw = source ? readFileSync(source, 'utf8') : null
  } catch (e) {
    // A file that is there and unreadable is the anomaly SAFE_SETTING exists for.
    return { setting: SAFE_SETTING, changedAt: null, changedBy: '', problem: `the state file could not be read (${e.message})`, corrupt: true }
  }
  return readSetting(raw)
}

/**
 * The line a consumer prints when the state file is broken, or ''.
 *
 * It exists because a fallback nobody is told about is a setting nobody chose (cross-
 * vendor review, 12.08.2026): every consumer that reads the setting (cross-review,
 * ask-lane, author-delegate, board-publish, point-brief) must also say when it is not the
 * operator's.
 */
export function settingProblemLine(state, who = 'lane-routing') {
  return state?.problem ? `${who}: the share setting is UNUSABLE — ${state.problem}. Repair it: node scripts/lane-routing.mjs --set <setting>` : ''
}

// An operator change keeps a recorded outage: the fallback is measured, not chosen.
function save(setting, { by = '', file = SETTING_FILE } = {}) {
  mkdirSync(dirname(file), { recursive: true })
  const { fallback } = currentSetting(file)
  writeJsonAtomic(file, writeState(setting, { by, fallback }))
}

/**
 * Record what one routed run of the lane `role` says about its vendor (point 1194): an
 * outage signature writes or renews the fallback, a success lifts it. Returns
 * afterLaneRun's answer. Never throws — a failed write is printed, and the run's own
 * verdict stands.
 */
export function recordLaneRun({ role = 'cross', outcome, text = '', kind = '', who = 'lane-routing', file = SETTING_FILE } = {}) {
  const state = currentSetting(file)
  const next = afterLaneRun({ role, outcome, text, kind, previous: state.fallback })
  if (state.corrupt || JSON.stringify(next.fallback) === JSON.stringify(state.fallback ?? null)) return next
  try {
    mkdirSync(dirname(file), { recursive: true })
    const base = writeState(state.setting, { by: state.changedBy, fallback: next.fallback })
    writeJsonAtomic(file, { ...base, changedAt: state.changedAt ?? base.changedAt })
    if (next.fellBack) console.error(`${who}: ${fallbackLine({ ...state, fallback: next.fallback })}`)
    else if (!next.fallback && state.fallback) console.error(`${who}: ${CROSS.displayName} answered — the outage fallback is lifted.`)
  } catch (e) {
    console.error(`${who}: could not record the cross-lane outage fallback (${e.message})`)
  }
  return next
}

/** The full report `--status` prints: the one line, then the table under it. */
export function statusReport(state) {
  const lines = [statusLine(state)]
  if (state.problem) lines.push(`  NOTE: ${state.problem}`)
  const fallback = fallbackLine(state)
  if (fallback) lines.push(`  ${fallback}`)
  lines.push(`  ${SETTING_NOTES[state.setting]}`)
  for (const row of routingTable(state.setting)) {
    const to = effectiveRoute(row.kind, state).to
    lines.push(`  ${row.kind.padEnd(10)} → ${routeLabel(to).padEnd(14)}   ${KIND_NOTES[row.kind]}`)
  }
  lines.push('  NEVER routed, at any setting:')
  for (const n of NEVER_ROUTED) lines.push(`    · ${n}`)
  if (state.changedAt) lines.push(`  set ${new Date(state.changedAt).toISOString()}${state.changedBy ? ` by ${state.changedBy}` : ''}`)
  return lines.join('\n')
}

export const usage = () =>
  [
    'usage: node scripts/lane-routing.mjs --status | --more | --less | --set <setting> [--json]',
    '',
    `settings, from the least cross-lane work to the most: ${SETTINGS.join(' → ')}`,
    ...SETTINGS.map((s) => `  ${s.padEnd(12)} ${SETTING_NOTES[s]}`),
    '',
    'The board shows a non-default setting while it is on, and the delegation brief tells',
    'every agent which kinds to hand over. From prefer-cross the cross lane also AUTHORS every point',
    'the routing cut does not keep here, the hard and critical ones included; the main chain',
    'reviews them.',
    'What no setting routes is listed under',
    '"NEVER routed" by --status.',
  ].join('\n')

if (isMainModule(import.meta.url)) {
  const argv = process.argv.slice(2)
  const asJson = argv.includes('--json')
  const emit = (state, extra = {}) => {
    if (asJson) {
      console.log(JSON.stringify({ file: SETTING_FILE, ...state, fallbackActive: Boolean(fallbackLine(state)), routing: routingTable(state.setting).map((row) => ({ ...row, to: effectiveRoute(row.kind, state).to })), ...extra }, null, 2))
    } else {
      console.log(statusReport(state))
    }
  }
  try {
    if (argv.includes('--help') || argv.includes('-h')) {
      console.log(usage())
      process.exit(0)
    }
    const setIndex = argv.indexOf('--set')
    if (setIndex >= 0) {
      const wanted = normaliseSetting(argv[setIndex + 1])
      if (!wanted) {
        console.error(`lane-routing: not a setting: ${argv[setIndex + 1] ?? '(none)'}\n`)
        console.error(usage())
        process.exit(2)
      }
      save(wanted, { by: 'lane-routing --set' })
      emit(currentSetting(), { changed: true })
      process.exit(0)
    }
    const direction = argv.includes('--more') ? 'more' : argv.includes('--less') ? 'less' : ''
    if (direction) {
      const moved = step(currentSetting().setting, direction)
      if (!moved.changed) {
        // AT AN END IT SAYS SO rather than wrapping: a `--more` that quietly became
        // `main-only` would move the load to the very vendor the user was sparing.
        console.error(`lane-routing: already at \`${moved.from}\` — no setting further ${direction === 'more' ? 'towards the cross lane' : 'towards the main chain'}.`)
        emit(currentSetting(), { changed: false })
        process.exit(0)
      }
      save(moved.to, { by: `lane-routing --${direction}` })
      emit(currentSetting(), { changed: true, from: moved.from })
      process.exit(0)
    }
    emit(currentSetting(), { changed: false })
    process.exit(0)
  } catch (e) {
    console.error(`lane-routing failed: ${(e && e.message) || e}`)
    process.exit(1)
  }
}
