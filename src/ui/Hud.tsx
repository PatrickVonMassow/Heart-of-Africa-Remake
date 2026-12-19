// HUD composition: status bar, inventory bar, prompt, toast, journal, map,
// dialogs, touch controls, cursor hint, state dump, benchmark, start/victory/
// defeat overlays and the debug menu. All player-visible
// text comes from the language files (design.md §17 localization).

import { DIAGNOSIS_RESTART } from '../systems/diagnosisCheckpoint'
import { requestDiagnosisStartupAbort } from '../systems/diagnosisStartup'

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { healthState, listCheckpoints, canCampHere, useGame, type EquipmentId } from '../state/store'
import { TREASURE_IDS } from '../systems/economy'
import type { FindId } from '../world/finds'
import { placeById, worldToLatLon } from '../world/geo'
import { sampleTerrain } from '../world/terrain'
import { START_YEAR } from '../config/balance'
import { enterHintTopFraction } from './enterHintPlacement'
import { MONTH_KEYS } from '../systems/season'

import { useUi } from '../state/ui'
import { StatusBar } from './StatusBar'
import { ClayImpression } from './ClayImpression'
import { JournalPanel } from './JournalPanel'
import { Dialogs } from './Dialogs'
import { DrumMessageWatcher } from './DrumMessage'
import { DebugMenu } from './DebugMenu'
import { MapOverlay } from './MapOverlay'
import { StateDump } from './StateDump'
import { BenchmarkOverlay } from './BenchmarkOverlay'
import { TouchControls } from './TouchControls'
import { dispatchSyntheticKey, keyPressSource, onKeyPress, onTouchEngage } from '../systems/input'
import { benchmarkFromUrl, openDiagnosisCheckpoint, resumeBenchmarkDiagnosis, startBenchmarkSafely } from '../systems/startBenchmark'
import { getStrings, useStrings } from '../i18n'
import { UNSTUCK_KEY_CODE, UNSTUCK_KEY_LABEL } from '../systems/unstuck'
import { planCursorHint, type HintPlacement } from './cursorHintPlacement'

function InventoryBar() {
  const t = useStrings()
  const equipment = useGame((s) => s.equipment)
  const treasures = useGame((s) => s.treasures)
  const carriedForms = useGame((s) => s.carriedForms)
  const rockArtefact = useGame((s) => s.rockArtefact)
  const canteenFill = useGame((s) => s.canteenFill)
  const mode = useGame((s) => s.mode)
  const pos = useGame((s) => s.pos)
  const seed = useGame((s) => s.seed)
  const afflictions = useGame((s) => s.afflictions)
  // Alphabetical by the LOCALIZED display name (point 104): the bar re-sorts
  // on a language switch. Slot order: gear, carried forms, quest finds,
  // treasures (each group sorted).
  const owned = (Object.keys(equipment) as EquipmentId[])
    .filter((e) => (equipment[e] ?? 0) > 0)
    .sort((a, b) => t.equipment[a].localeCompare(t.equipment[b], t.lang))
  const ownedTreasures = TREASURE_IDS.filter((id) => treasures[id] > 0).sort((a, b) =>
    t.treasures[a].localeCompare(t.treasures[b], t.lang),
  )
  // Carried FORMS: the bar is where the thing's NAME stands (the rock relief
  // also shows its clay impression) — and the name is half of what the player
  // has to put together with the direction he was given.
  const ownedForms = [...carriedForms].sort((a, b) => t.forms[a].localeCompare(t.forms[b], t.lang))
  // Quest FINDS (design.md §6): a thing dug up on an errand rides in the bar
  // from the moment it is recovered until it is given, outside the pack
  // capacity and never trade stock. Giving it IS using it here, before the man
  // it is meant for — the store refuses and says why anywhere else.
  const ownedFinds: FindId[] = rockArtefact === 'carried' ? ['rockArtefact'] : []

  // Publish the live inventory-bar height as --inv-bar-height so the map overlay
  // (and its town-plan variant) can anchor its bottom edge above the bar however
  // many rows it wraps to (point 163: a two-row loadout used to cover the second
  // row). Hooks stay above the early return. Cleared when the bar is absent, so
  // the CSS falls back to the single-row default.
  const barRef = useRef<HTMLDivElement>(null)
  // Every kind the bar shows counts, forms included: the impression can arrive
  // while the bar is absent, and the observer must attach the moment it appears.
  const itemCount = owned.length + ownedTreasures.length + ownedForms.length + ownedFinds.length
  useEffect(() => {
    const root = document.documentElement
    const el = barRef.current
    if (!el) {
      root.style.removeProperty('--inv-bar-height')
      return
    }
    const publish = () => root.style.setProperty('--inv-bar-height', `${el.offsetHeight}px`)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--inv-bar-height')
    }
  }, [itemCount])

  // The bird's-eye world is the open; any place is a settlement. Out in the
  // open the terrain under the traveller decides what his gear is doing.
  const here = worldToLatLon(pos.x, pos.z)
  const terrain = mode === 'travel' ? sampleTerrain(here.lat, here.lon, seed).type : null

  // An item "in use" glows in the inventory: a carried relief item currently
  // countering the terrain (canoe on water, machete in jungle, rope on a
  // mountain), and medicine while there is a curable affliction (fever/wounds).
  const active = new Set<EquipmentId>()
  if ((terrain === 'water' || terrain === 'ocean') && (equipment.canoe ?? 0) > 0) active.add('canoe')
  if (terrain === 'jungle' && (equipment.machete ?? 0) > 0) active.add('machete')
  if (terrain === 'mountain' && (equipment.rope ?? 0) > 0) active.add('rope')
  if ((equipment.medicine ?? 0) > 0 && (afflictions.fever || afflictions.wounds > 0)) active.add('medicine')

  // Medicine and the shovel act on the spot (design.md §17). The rest work by
  // mere possession (rifle/rope/machete/canoe) or refill themselves (canteen),
  // so a press answers in the traveller's voice instead of doing nothing: what
  // the thing does by itself, that it is doing it right now, or why it has no
  // place among people.
  const passiveAnswer = (e: EquipmentId): string => {
    const settlement = mode !== 'travel'
    switch (e) {
      case 'rifle':
        return settlement ? t.toasts.rifleInSettlement : t.toasts.rifleReady
      case 'rope':
        return settlement ? t.toasts.ropeInSettlement
          : terrain === 'mountain' ? t.toasts.ropeInUse : t.toasts.ropeReady
      case 'machete':
        return settlement ? t.toasts.macheteInSettlement
          : terrain === 'jungle' ? t.toasts.macheteInUse : t.toasts.macheteReady
      case 'canoe':
        return settlement ? t.toasts.canoeInSettlement
          : terrain === 'water' || terrain === 'ocean' ? t.toasts.canoeInUse : t.toasts.canoeReady
      default: // the canteen; medicine and the shovel act instead
        return t.toasts.canteenReady
    }
  }
  const activateItem = (e: EquipmentId) => {
    const g = useGame.getState()
    if (e === 'medicine') g.useMedicine()
    else if (e === 'shovel') g.dig()
    else g.setToast(passiveAnswer(e))
  }
  // Only these two DO something; the tooltip keeps saying so (point 1170 gives
  // the others an answer, not an action).
  const clickable = (e: EquipmentId) => e === 'medicine' || e === 'shovel'

  const canteenPct = Math.round(canteenFill * 100)
  // Low-fill cue (design.md §6.1): yellow and BLINKING below a third, red
  // below 5 %, still blinking when empty.
  const canteenGlow =
    canteenFill <= 0 ? ' canteen-empty' : canteenFill < 0.05 ? ' canteen-crit' : canteenFill < 1 / 3 ? ' canteen-low' : ''
  const canteenBlink = canteenFill < 1 / 3 ? ' canteen-blink' : ''

  // One list defines display order and actions for both clicks and number keys.
  // EVERY slot carries an `activate`: an item that cannot act here answers.
  const slots: {
    id: string
    label: string
    title: string
    className?: string
    equipment?: EquipmentId
    form?: string
    find?: FindId
    activate: () => void
  }[] = [
    ...owned.map((e) => ({
      id: e,
      equipment: e,
      label: e === 'canteen' ? `${t.equipment.canteen} ${canteenPct}%`
        : e === 'medicine' ? `${t.equipment.medicine} (${equipment.medicine})` : t.equipment[e],
      title: e === 'canteen' ? t.hud.canteenTooltip : clickable(e) ? t.hud.useTooltip : t.hud.passiveTooltip,
      className: e === 'canteen' ? `canteen${canteenGlow}${canteenBlink}` : active.has(e) ? 'inv-active' : '',
      activate: () => activateItem(e),
    })),
    ...ownedForms.map((id) => ({
      id, form: id, label: t.forms[id],
      title: mode === 'travel' ? t.hud.useTooltip : t.hud.passiveTooltip,
      activate: () => useGame.getState().useCarriedForm(),
    })),
    ...ownedFinds.map((id) => ({
      id, find: id, label: t.finds[id], title: t.hud.findTooltip,
      activate: () => useGame.getState().handArtefactToChief(),
    })),
    ...ownedTreasures.map((id) => ({
      id, label: `${t.treasures[id]} (${treasures[id]})`, title: t.hud.presentTooltip,
      activate: () => useGame.getState().presentValuable(id),
    })),
  ]
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const inventoryBlocked = () => useUi.getState().dialog !== null || document.querySelector('.overlay') !== null
  const activateSlot = useEffectEvent((index: number, e: KeyboardEvent) => {
    if (e.repeat || inventoryBlocked()) return
    slots[index]?.activate()
  })
  const selectSlot = useEffectEvent((direction: number, e: KeyboardEvent) => {
    if (keyPressSource(e) !== 'gamepad' || inventoryBlocked() || slots.length === 0) return
    setSelectedId((id) => {
      const index = slots.findIndex((slot) => slot.id === id)
      const next = index < 0 ? (direction > 0 ? 0 : slots.length - 1)
        : (index + direction + slots.length) % slots.length
      return slots[next].id
    })
  })
  useEffect(() => {
    // Effect events read the current localized slots without rebinding on movement.
    const offDigits = Array.from({ length: 9 }, (_, i) => onKeyPress(`Digit${i + 1}`, (e) => {
      activateSlot(i, e)
    }, { exactModifiers: {} }))
    const offLeft = onKeyPress('ArrowLeft', (e) => selectSlot(-1, e))
    const offRight = onKeyPress('ArrowRight', (e) => selectSlot(1, e))
    return () => {
      offDigits.forEach((off) => off())
      offLeft()
      offRight()
    }
  }, [])

  if (itemCount === 0) return null
  return (
    <div className="inventory-bar" ref={barRef}>
      {slots.map((slot, i) => (
        <button
          key={slot.id}
          data-eq={slot.equipment}
          data-form={slot.form}
          data-find={slot.find}
          className={`${slot.className ?? ''}${slot.id === selectedId ? ' inv-selected' : ''}`.trim()}
          title={slot.title}
          onClick={slot.activate}
        >
          {i < 9 && <span className="inv-digit" aria-hidden="true">{i + 1}</span>}
          {slot.form === 'rock-relief' && <ClayImpression />}
          {slot.label}
        </button>
      ))}
    </div>
  )
}

function CursorModeHint() {
  const t = useStrings()
  const mode = useGame((s) => s.mode)
  const touchActive = useUi((s) => s.touchActive)
  const [locked, setLocked] = useState(() => document.pointerLockElement != null)
  // Where in the band it stands (point 1160): centred, or yielded beside the bar
  // where a wide inventory and the buttons leave the centre no room. The
  // decision reads the rendered rectangles; `cursorHintPlacement.ts` owns it.
  const hintRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<HintPlacement>({ mode: 'centre' })
  useEffect(() => {
    const sync = () => setLocked(document.pointerLockElement != null)
    document.addEventListener('pointerlockchange', sync)
    sync()
    return () => document.removeEventListener('pointerlockchange', sync)
  }, [])
  // Match the settlement's deliberate skip of the OS lock under automation, and
  // stay silent on touch, where there is no cursor to take and "click the view"
  // names nothing the player has (§17.5 drives the settlement by the overlay).
  // Read BEFORE the placement effect, which has to re-attach the moment the hint
  // appears: an effect watching the strings alone kept the early return of the
  // render in which there was no element yet, and then never measured at all.
  const shown = mode === 'place' && !navigator.webdriver && !touchActive
  useLayoutEffect(() => {
    const el = hintRef.current
    const row = el?.parentElement
    if (!el || !row) return
    const measure = () => {
      const r = row.getBoundingClientRect()
      const bar = row.querySelector('.inventory-bar')?.getBoundingClientRect()
      const right = row.querySelector('.hud-bottom-right')?.getBoundingClientRect()
      setPlacement(planCursorHint({
        row: { left: r.left, right: r.right },
        leftEnd: bar ? bar.right : r.left,
        rightStart: right ? right.left : r.right,
        // Out of flow and never wrapped, so this width is the text's own
        // whatever placement it currently has.
        width: el.getBoundingClientRect().width,
      }))
    }
    measure()
    // The row keeps its size while the bar inside it grows, so the GROUPS are
    // what has to be watched, not the row alone. The hint itself is watched for
    // the language switch, which changes the text and nothing else.
    const ro = new ResizeObserver(measure)
    for (const box of [row, row.querySelector('.hud-bottom-left'), row.querySelector('.hud-bottom-right'), el]) {
      if (box) ro.observe(box)
    }
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [t, shown, locked])
  // OPEN: hiding it under automation — which design.md §21/the point both ask
  // for, since the lock never engages there and every settlement frame would
  // otherwise gain a permanent "click the view" pill — leaves this hint with no
  // picture evidence on either backend. Its placement is judged by CSS reading.
  if (!shown) return null
  const classes = ['cursor-mode-hint', `cursor-mode-${placement.mode}`]
  if (locked) classes.push('cursor-mode-locked')
  return <div
    ref={hintRef}
    className={classes.join(' ')}
    style={placement.mode === 'beside' ? { left: `${placement.left}px` } : undefined}
  >
    {locked ? t.hud.cursorModeLocked : t.hud.cursorModeUnlocked}
  </div>
}

function Toast() {
  const toast = useGame((s) => s.toast)
  const setToast = useGame((s) => s.setToast)
  const touchActive = useUi((s) => s.touchActive)
  const strings = useStrings()
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast, setToast])
  if (!toast) return null
  // The stuck hint is the only route to the escape for a player with no keyboard
  // (work-order 610), so on touch it is an ACTION, not a notice: a tap dispatches
  // the very key it names, exactly as the interaction prompt does — one input
  // path. It is recognised by its own text, the way the scenes that raise it
  // clear it again. Every other toast stays a plain label.
  if (touchActive && toast === strings.toasts.stuckHint(UNSTUCK_KEY_LABEL)) {
    return (
      <button className="toast toast-tappable" onClick={() => dispatchSyntheticKey(UNSTUCK_KEY_CODE)}>
        {toast}
      </button>
    )
  }
  return <div className="toast">{toast}</div>
}

/** Frame counter (FPS), top right; toggled in the debug menu (design.md §21). */
function FpsCounter() {
  const t = useStrings()
  const visible = useUi((s) => s.fpsVisible)
  // Set by gpuHealth.recordDeviceLost: three's render() returns early from then
  // on, so the rAF rate would label a dead picture as smooth.
  const lost = useUi((s) => s.deviceLost)
  const [fps, setFps] = useState(0)
  useEffect(() => {
    if (!visible || lost) return
    let frames = 0
    let last = performance.now()
    let raf = requestAnimationFrame(function loop(now) {
      frames++
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)))
        frames = 0
        last = now
      }
      raf = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(raf)
  }, [visible, lost])
  if (!visible) return null
  if (lost) return <div className="fps-counter fps-counter-stopped">{t.hud.fpsStopped}</div>
  return <div className="fps-counter">{t.hud.fps(fps)}</div>
}


/** Dismissible notice when the renderer fell back to WebGL 2 (CLAUDE.md §3). */
function RendererWarning() {
  const t = useStrings()
  const fallback = useUi((s) => s.webglFallback)
  const dismissed = useUi((s) => s.webglWarningDismissed)
  // A lost device supersedes the fallback notice (same anchor, same slot).
  const lost = useUi((s) => s.deviceLost && !s.deviceLostDismissed)
  if (!fallback || dismissed || lost) return null
  return (
    <div className="renderer-warning">
      <span>{t.hud.webglFallback}</span>
      <button onClick={() => useUi.getState().dismissWebglWarning()}>
        {t.hud.webglFallbackDismiss}
      </button>
    </div>
  )
}

/** Dismissible notice when the device can draw on no backend at all
 *  (src/render/renderSupport.ts) — shown instead of a crashed start. */
function RendererUnavailableNotice() {
  const t = useStrings()
  const unavailable = useUi((s) => s.rendererUnavailable)
  const dismissed = useUi((s) => s.rendererUnavailableDismissed)
  if (!unavailable || dismissed) return null
  return (
    <div className="renderer-warning renderer-unavailable" role="alert">
      <span>{t.hud.rendererUnavailable}</span>
      <button onClick={() => useUi.getState().dismissRendererUnavailable()}>
        {t.hud.webglFallbackDismiss}
      </button>
    </div>
  )
}

/** Dismissible notice when the GPU device was lost mid-session
 *  (src/render/gpuHealth.ts): the picture stopped — never a silent black
 *  canvas behind a live HUD. */
function DeviceLostNotice() {
  const t = useStrings()
  const lost = useUi((s) => s.deviceLost)
  const dismissed = useUi((s) => s.deviceLostDismissed)
  if (!lost || dismissed) return null
  return (
    <div className="renderer-warning renderer-device-lost" role="alert">
      <span>{t.hud.deviceLost}</span>
      <button onClick={() => useUi.getState().dismissDeviceLost()}>
        {t.hud.webglFallbackDismiss}
      </button>
    </div>
  )
}

function Prompt() {
  const prompt = useUi((s) => s.prompt)
  const dialog = useUi((s) => s.dialog)
  const touchActive = useUi((s) => s.touchActive)
  // The settlement enter hint gets its own anchor (a little below the
  // traveller's figure, `enterHintTopFraction`; .prompt-enter in index.css
  // carries the rest). ui.enterPlaceId is set ONLY by the
  // bird's-eye scene while the traveller stands in an enter radius, and cleared
  // when that scene unmounts — so it is exactly the "Space to enter <name>"
  // case, and never a camp, door or elder prompt.
  const enterHint = useUi((s) => s.enterPlaceId !== null)
  if (!prompt || dialog) return null
  const cls = enterHint ? 'prompt prompt-enter' : 'prompt'
  const style = enterHint ? { top: `${(enterHintTopFraction() * 100).toFixed(2)}%` } : undefined
  // On touch the prompt is the only interaction affordance, so it becomes
  // tappable: a tap dispatches the same synthetic Space keydown the use key
  // would (design.md §17.5, point 84) — one input path. On desktop it stays a
  // plain, non-interactive label (PC play unchanged).
  if (touchActive) {
    return (
      <button className={`${cls} prompt-tappable`} style={style} onClick={() => dispatchSyntheticKey('Space')}>
        {prompt}
      </button>
    )
  }
  return <div className={cls} style={style}>{prompt}</div>
}


/** Sun blindness (design.md §6): the view narrows to a glaring tunnel. */
function SunblindVeil() {
  const sunblind = useGame((s) => s.afflictions.sunblind)
  if (!sunblind) return null
  return <div className="sunblind-veil" />
}

/**
 * Defeat overlay (design.md §15/§18): on death the journal falls silent and
 * a report about the explorer's remains appears instead; an expired deadline
 * shows its own report.
 */
function DefeatOverlay() {
  const t = useStrings()
  const defeat = useGame((s) => s.defeat)
  const deathCause = useGame((s) => s.deathCause)
  const day = useGame((s) => s.day)
  const newGame = useGame((s) => s.newGame)
  const hasCheckpoint = useGame((s) => s.hasCheckpoint)
  const successorTakeOver = useGame((s) => s.successorTakeOver)
  if (!defeat) return null
  return (
    <div className="overlay defeat">
      <h1>{t.overlays.title}</h1>
      <p>
        {defeat === 'death'
          ? t.overlays.remainsReport(t.overlays.deathCauses[deathCause ?? 'wounds'], Math.floor(day))
          : t.overlays.deadlineExpired(Math.floor(day))}
      </p>
      <div className="actions">
        {defeat === 'death' && hasCheckpoint && (
          <button className="hud-button" onClick={() => successorTakeOver()}>
            {t.overlays.successor}
          </button>
        )}
        <button className="hud-button" onClick={newGame}>{t.overlays.newExpedition}</button>
      </div>
    </div>
  )
}

function VictoryOverlay() {
  const t = useStrings()
  const victory = useGame((s) => s.victory)
  const day = useGame((s) => s.day)
  const newGame = useGame((s) => s.newGame)
  if (!victory) return null
  return (
    <div className="overlay">
      <h1>{t.overlays.title}</h1>
      <p>{t.overlays.victoryText(Math.floor(day))}</p>
      <div className="actions">
        <button className="hud-button" onClick={newGame}>{t.overlays.newExpedition}</button>
      </div>
    </div>
  )
}

/**
 * Load menu (design.md §18): an overview of all port visits as a table —
 * port city, date, money, food, gifts and health state — from which the
 * player picks the state to continue from.
 */
// Exported so the load-table columns stay unit-tested even though the startup
// overlay that reaches it is suspended for the PoC (SAVE_LOAD_ENABLED, pt. 284).
export function LoadMenu({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const t = useStrings()
  const loadCheckpoint = useGame((s) => s.loadCheckpoint)
  const [rows] = useState(() => listCheckpoints())
  return (
    <div className="overlay">
      <h1>{t.loadMenu.title}</h1>
      <table className="load-menu">
        <thead>
          <tr>
            <th>{t.loadMenu.port}</th>
            <th>{t.status.date}</th>
            <th>{t.status.cash}</th>
            <th>{t.status.provisions}</th>
            <th>{t.status.gifts}</th>
            <th>{t.loadMenu.health}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.index}>
              <td>{t.places[r.placeId] ?? r.placeId}</td>
              <td>{t.formatDate(r.day, START_YEAR)}</td>
              <td>{Math.floor(r.money)} $</td>
              <td>{t.status.provisionsWeeks(t.formatDecimal(r.foodDays / 7))}</td>
              <td>{r.gifts}</td>
              <td>{t.health.states[healthState(r.health)]}</td>
              <td>
                <button
                  className="hud-button"
                  onClick={() => {
                    if (loadCheckpoint(r.index)) onDone()
                  }}
                >
                  {t.loadMenu.resume}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="actions">
        <button className="hud-button" onClick={onBack}>{t.loadMenu.back}</button>
      </div>
    </div>
  )
}

/** Save-load is DISABLED for the PoC (user decision 24.07.2026): the game does
 *  not need to load old saves yet, and the startup "a saved game was found —
 *  load it?" prompt was an unwanted popup on every launch. Flipping this back to
 *  true restores the checkpoint prompt — all the load code (LoadMenu,
 *  loadCheckpoint, the port snapshots) is left intact, so it is a one-line
 *  revert. */
const SAVE_LOAD_ENABLED = false

/** Shown once at startup when checkpoints exist (design.md §18); suppressed
 *  entirely while SAVE_LOAD_ENABLED is false. */
function StartOverlay() {
  const t = useStrings()
  const [decided, setDecided] = useState(false)
  const [showLoad, setShowLoad] = useState(false)
  const [hadCheckpoint] = useState(() => SAVE_LOAD_ENABLED && useGame.getState().hasCheckpoint)
  if (decided || !hadCheckpoint) return null
  if (showLoad) return <LoadMenu onDone={() => setDecided(true)} onBack={() => setShowLoad(false)} />
  return (
    <div className="overlay">
      <h1>{t.overlays.title}</h1>
      <p>{t.overlays.checkpointFound}</p>
      <div className="actions">
        <button className="hud-button" onClick={() => setShowLoad(true)}>
          {t.overlays.loadCheckpoint}
        </button>
        <button className="hud-button" onClick={() => setDecided(true)}>
          {t.overlays.newExpedition}
        </button>
      </div>
    </div>
  )
}

export function Hud() {
  const t = useStrings()
  const setJournalOpen = useGame((s) => s.setJournalOpen)
  const toggleDebug = useUi((s) => s.toggleDebug)
  const setDialog = useUi((s) => s.setDialog)
  // Camp button visibility (point 93): the same predicate as the C-shortcut.
  const campMode = useGame((s) => s.mode)
  const campPlaceId = useGame((s) => s.placeId)
  const campHonored = useGame((s) => s.honoredFriend)
  const showCamp = canCampHere({ mode: campMode, placeId: campPlaceId, honoredFriend: campHonored })
  const touchActive = useUi((s) => s.touchActive)

  // The first real touch arms the touch layer (deliberate-input guard in
  // input.ts) and applies the mobile quality preset (design.md §17.5, point 84).
  useEffect(() => onTouchEngage(() => useUi.getState().activateTouch()), [])

  useEffect(() => {
    // Tab toggles the journal (design.md §17). It is handled directly rather
    // than via onKeyPress so its default focus-cycling can be suppressed —
    // except inside text inputs, textareas and selects, where Tab still moves
    // focus on.
    const onTab = (e: KeyboardEvent) => {
      if (e.code !== 'Tab') return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      e.preventDefault()
      const g = useGame.getState()
      g.setJournalOpen(!g.journalOpen)
    }
    window.addEventListener('keydown', onTab)
    const offM = onKeyPress('KeyM', () => {
      if (!useUi.getState().dialog) useUi.getState().toggleMap()
    })
    const offF1 = onKeyPress('F1', () => toggleDebug())
    // H: health query (design.md §17) as a toast in the current language.
    const offH = onKeyPress('KeyH', () => {
      const g = useGame.getState()
      const st = getStrings()
      const state = st.health.states[healthState(g.health)]
      const list = [
        g.afflictions.fever ? st.health.fever : null,
        g.afflictions.dehydration ? st.health.dehydration : null,
        g.afflictions.sunblind ? st.health.sunblind : null,
        g.afflictions.wounds === 1 ? st.health.woundsLight : null,
        g.afflictions.wounds === 2 ? st.health.woundsSevere : null,
      ].filter((x): x is string => x !== null)
      g.setToast(st.health.report(state, list))
    })
    // P: position query (design.md §17) — the coordinates as a spoken-style
    // toast in the current language (the status bar shows no coordinates).
    const offP = onKeyPress('KeyP', () => {
      const g = useGame.getState()
      const st = getStrings()
      const coords =
        g.mode === 'place' && g.placeId
          ? { lat: placeById(g.placeId).lat, lon: placeById(g.placeId).lon }
          : worldToLatLon(g.pos.x, g.pos.z)
      g.setToast(st.toasts.positionReport(st.formatLatLon(coords.lat, coords.lon), st.regions[g.region]))
    })
    // C: camps (design.md §6/§17) — pitch/open a free camp while travelling,
    // open the village cache inside villages (Honored Friend privilege).
    const offC = onKeyPress('KeyC', () => {
      if (useUi.getState().dialog) return
      const g = useGame.getState()
      // Same gate as the camp button (point 93): no camping in ports or
      // non-friend villages, so the key and the button never disagree.
      if (!canCampHere(g)) return
      if (g.mode === 'travel') g.pitchOrOpenCamp()
      else g.openVillageCamp()
    })
    // F2 toggles the journal do-not-disturb option (design.md §16/§21).
    const offF2 = onKeyPress('F2', () => {
      const ui = useUi.getState()
      ui.setJournalDnd(!ui.journalDnd)
      const s = getStrings()
      useGame.getState().setToast(ui.journalDnd ? s.toasts.journalDndOff : s.toasts.journalDndOn)
    })
    // F3 grants the full debug loadout and unlocks the extended zoom
    // (design.md §21.1).
    const offF3 = onKeyPress('F3', () => {
      useGame.getState().debugFullLoadout()
      useUi.getState().setWheelZoomEnabled(true)
    })
    // F4 toggles the canoe in and out of the pack (design.md §21).
    const offF4 = onKeyPress('F4', () => useGame.getState().debugToggleCanoe())
    // F6 = state-dump popup for bug reports (design.md §21.1; F5 is unusable —
    // the browser reloads before preventDefault runs).
    const offF6 = onKeyPress('F6', () => useUi.getState().toggleStateDump())
    // F9 = graphics quality level (design.md §21, point 276). Each press steps
    // DOWN one level, wrapping the bottom to the top: medium → low → high →
    // medium. It sets detailLevel alone, so the individual debug flags are
    // never clobbered. (F9, not the neighbouring key Windows Chrome binds
    // to its Caret-Browsing dialog.)
    const offF9 = onKeyPress('F9', () => {
      useUi.getState().cycleDetailLevel()
      const s = getStrings()
      useGame.getState().setToast(s.toasts.graphicsLevel[useUi.getState().detailLevel])
    })
    // F8 = in-game render benchmark (design.md §21.1). It SHIPS in the
    // delivered build — the numbers must come from the player's own hardware —
    // so the runner is not dev-gated but imported LAZILY here, keeping it out
    // of the eager startup chunks (like the TTS stack).
    const offF8 = onKeyPress('F8', (event) => {
      if (event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
        // Shift+F8 first asks which presets the diagnosis runs.
        const ui = useUi.getState()
        if (!ui.benchProgress && !ui.benchReport) ui.setDiagnosisPicker(true)
      } else {
        void startBenchmarkSafely()
      }
    })
    // Shift + the twelve keys of the number row jump to the twelve months of
    // the current year, for stepping through the seasons (design.md §21.1);
    // the plain digits belong to the inventory.
    // PHYSICAL codes, so the row reads 1..0 ß ´ on a German keyboard and
    // 1..0 - = on a US one — the same twelve adjacent keys either way.
    // + and - step the YEAR inside the game's window 1890..1895 (design.md
    // §21.1); at either end they simply do nothing. The German layout puts +
    // right of ´ (BracketRight) and - right of . (Slash); the numpad keys
    // carry the same signs on every layout.
    const jumpYear = (delta: number) => {
      const before = useGame.getState().day
      useGame.getState().debugJumpYear(delta)
      const g = useGame.getState()
      const st = getStrings()
      // Silent at the window's edge: nothing moved, so say nothing.
      if (g.day !== before) useGame.getState().setToast(st.formatDateShort(g.day, START_YEAR))
    }
    // Browser zoom/tab chords stay with the browser; plain digits use inventory.
    // The complete debug month row requires Shift alone.
    const calendarKey = { ignoreModified: true }
    const offYears = [
      onKeyPress('BracketRight', () => jumpYear(1), calendarKey),
      onKeyPress('NumpadAdd', () => jumpYear(1), calendarKey),
      onKeyPress('Slash', () => jumpYear(-1), calendarKey),
      onKeyPress('NumpadSubtract', () => jumpYear(-1), calendarKey),
    ]
    const offMonths = MONTH_KEYS.map((code, i) =>
      onKeyPress(code, () => {
        useGame.getState().debugJumpToMonth(i + 1)
        const s = getStrings()
        useGame.getState().setToast(`${s.months[i]} ${s.formatDateShort(useGame.getState().day, START_YEAR).slice(6)}`)
      }, { exactModifiers: { shiftKey: true } }),
    )
    const offEsc = onKeyPress('Escape', () => {
      // A running benchmark comes first: Esc aborts it and the runner restores
      // every setting it changed (design.md §21.1).
      if (useUi.getState().benchProgress) useUi.getState().requestBenchAbort()
      else if (requestDiagnosisStartupAbort()) return
      else if (useUi.getState().benchReport) useUi.getState().setBenchReport(null)
      else if (useUi.getState().diagnosisPicker) useUi.getState().setDiagnosisPicker(false)
      else if (useUi.getState().stateDumpOpen) useUi.getState().toggleStateDump()
      else if (useUi.getState().dialog) setDialog(null)
      else if (useUi.getState().mapOpen) useUi.getState().toggleMap()
      else if (useGame.getState().journalOpen) setJournalOpen(false)
    })
    // Function keys trigger browser actions by default (F1 help, F3 find) —
    // prevent that for the keys the game uses, F6 (state-dump), F8 (benchmark)
    // and F9 (graphics level) included so any browser default stays suppressed.
    // F5 stays with the browser: its reload fires before preventDefault can stop
    // it, which is why the state-dump moved to F6. The graphics level uses F9
    // (not F-seven, which Windows Chrome binds to Caret-Browsing).
    const preventFn = (e: KeyboardEvent) => {
      if (e.code === 'F1' || e.code === 'F3' || e.code === 'F6' || e.code === 'F8' || e.code === 'F9') e.preventDefault()
    }
    window.addEventListener('keydown', preventFn)
    return () => {
      window.removeEventListener('keydown', onTab)
      offM()
      offF1()
      offF2()
      offF3()
      offF4()
      offF6()
      offF9()
      offF8()
      offMonths.forEach((off) => off())
      offYears.forEach((off) => off())
      offH()
      offP()
      offC()
      offEsc()
      window.removeEventListener('keydown', preventFn)
    }
  }, [setJournalOpen, toggleDebug, setDialog])

  // ?bench=1 starts the benchmark without any key at all (point 280) — the
  // entry point to hand a remote tester as a link. Fires once, after a short
  // settle so the scene and its streamed chunks are up.
  useEffect(() => {
    let unmounted = false
    let timer: number | undefined
    const restart = () => { void resumeBenchmarkDiagnosis(() => unmounted) }
    window.addEventListener(DIAGNOSIS_RESTART, restart)
    void (async () => {
      if (await resumeBenchmarkDiagnosis(() => unmounted) || unmounted) return
      if (await openDiagnosisCheckpoint(window.location.search) || unmounted) return
      const { start, short } = benchmarkFromUrl(window.location.search)
      if (start) timer = window.setTimeout(() => void startBenchmarkSafely({ short }), 4000)
    })()
    return () => {
      unmounted = true
      window.removeEventListener(DIAGNOSIS_RESTART, restart)
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <>
      <StatusBar />
      <FpsCounter />
      {/* The health bar lives inside the status bar's right end (StatusBar). */}
      {/* The bottom band is ONE row (point 1146): the inventory bar on the left,
          the buttons on the right, so flex decides both their shared bottom edge
          and their clearance. The steering hint is the row's own child and out
          of flow (point 1160), so it can stand at the viewport's centre without
          either group moving for it. */}
      <div className="hud-bottom-row">
        <div className="hud-bottom-left">
          <InventoryBar />
        </div>
        {/* Bottom-right: camp (only where allowed), map and journal buttons. */}
        <div className="hud-bottom-right">
          {showCamp && (
            <button className="hud-button camp-toggle" onClick={() => {
              if (useUi.getState().dialog) return
              const g = useGame.getState()
              if (!canCampHere(g)) return
              if (g.mode === 'travel') g.pitchOrOpenCamp()
              else g.openVillageCamp()
            }}>
              {t.hud.campToggle}
            </button>
          )}
          <button className="hud-button map-toggle" onClick={() => {
            if (!useUi.getState().dialog) useUi.getState().toggleMap()
          }}>
            {t.hud.mapToggle}
          </button>
          <button className="hud-button journal-toggle" onClick={() => {
            const g = useGame.getState()
            g.setJournalOpen(!g.journalOpen)
          }}>
            {t.hud.journalToggle}
          </button>
        </div>
        <CursorModeHint />
      </div>
      <Prompt />
      {touchActive && <TouchControls />}
      <JournalPanel />
      <MapOverlay />
      <Dialogs />
      {/* Waits out the chief's drums and opens his message (point 486). */}
      <DrumMessageWatcher />
      <DebugMenu />
      {/* After Dialogs/DebugMenu so the state dump stacks above them (§17.4). */}
      <StateDump />
      {/* The benchmark's progress/result modal (design.md §21.1, F8). */}
      <BenchmarkOverlay />
      <SunblindVeil />
      <div className="hud-notice-stack">
        <RendererWarning />
        <RendererUnavailableNotice />
        <DeviceLostNotice />
        <Toast />
      </div>
      <StartOverlay />
      <VictoryOverlay />
      <DefeatOverlay />
    </>
  )
}
