// The game's one input path: polled keyboard state and one-shot key events,
// the gamepad poll, the touch layer, wheel routing, and the keyboard-lock install.

import { installKeyboardLock, preventsBrowserChord } from './keyboardGuard'
import { createEngageLatch } from './touchInput'
import { UNSTUCK_KEY_CODE } from './unstuck'

const pressed = new Set<string>()

/**
 * True while the event targets a form control (debug-menu fields, the
 * bug-report description, the guess field), so game keys
 * don't fire and Tab still navigates between fields — matching the journal
 * toggle guard in the HUD (design.md §17/§21).
 */
function isTypingTarget(e: Event): boolean {
  const tag = (e.target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const typing = isTypingTarget(e)
    // A modifier chord on a key the game binds belongs to the game, not to the
    // browser (work-order 601): holding the label modifier while walking must
    // not bookmark, print or save the page. The RESERVED chords ignore this —
    // the keyboard lock below covers Ctrl+W and Ctrl+T.
    if (preventsBrowserChord(e, { typing })) e.preventDefault()
    if (typing) return
    // Synthetic pad/touch presses are actions, not held physical keys. They
    // have no keyup: recording a d-pad arrow here would latch movement forever.
    if (keyPressSource(e) === 'keyboard') pressed.add(e.code)
  })
  window.addEventListener('keyup', (e) => pressed.delete(e.code))
  window.addEventListener('blur', () => pressed.clear())
  installKeyboardLock()
}

export function isKeyDown(code: string): boolean {
  return pressed.has(code)
}

/**
 * What really produced a keydown. The game keeps ONE input path (design.md
 * §17.5): gamepad buttons and the touch layer's tappable prompt re-enter the
 * keyboard pipeline as synthetic keydowns, so every key handler serves them
 * unchanged. A handler that must tell the three apart asks keyPressSource() —
 * the pad's A button carries BOTH meanings of the settlement keys, because the
 * §17.5 button map has no free face button for the guess (point 1139).
 */
type KeyPressSource = 'keyboard' | 'gamepad' | 'touch'

// WeakMap, not a flag on the event: the mark dies with the event object, and a
// handler can never read it off a LATER press.
const syntheticSource = new WeakMap<KeyboardEvent, KeyPressSource>()

/**
 * Re-enter the keyboard pipeline with a synthetic keydown, so every existing
 * key handler serves alternative inputs (gamepad buttons, a tapped touch
 * prompt) unchanged — one input path, not two (design.md §17.5). The source is
 * carried with the event; it defaults to the tapped prompt, the other synthetic
 * sender.
 */
export function dispatchSyntheticKey(code: string, source: Exclude<KeyPressSource, 'keyboard'> = 'touch'): void {
  if (typeof window === 'undefined') return
  const event = new KeyboardEvent('keydown', { code })
  syntheticSource.set(event, source)
  window.dispatchEvent(event)
}

/** Which input produced this keydown; an unmarked event is a real key press. */
export function keyPressSource(e: KeyboardEvent): KeyPressSource {
  return syntheticSource.get(e) ?? 'keyboard'
}

/**
 * The HUD overlays that scroll on their own (design.md §21 debug menu, §15
 * journal, §18 load table). The wheel belongs to whichever of these the pointer
 * sits over — see wheelTargetsScene.
 */
const SCROLLABLE_OVERLAY_SELECTOR = '.debug-menu, .journal, .load-menu'

/**
 * True when a wheel event should drive the SCENE (the bird's-eye zoom of §21.4)
 * rather than an overlay's own scrollbar (point 325). The zoom listener sits on
 * `window`, so a wheel over the long debug panel used to scroll the panel AND
 * change the view; the panel keeps the wheel to itself now.
 *
 * Pure: reads only the event target's DOM ancestry. A non-element target (the
 * window itself, as the headless suites dispatch it) targets the scene.
 */
export function wheelTargetsScene(target: EventTarget | null): boolean {
  const el = target as Element | null
  if (!el || typeof el.closest !== 'function') return true
  return el.closest(SCROLLABLE_OVERLAY_SELECTOR) === null
}

interface KeyPressOptions {
  /** Match exactly these modifiers; omitted flags must be false. {} means plain. */
  exactModifiers?: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>>
  /**
   * Ignore a press carrying Ctrl, Alt or Meta (work-order 601). For a key whose
   * CHORD is left to the browser — the calendar row of §21.1, see
   * PREVENTED_CHORD_CODES — the handler must stand down, or the one press does
   * two things at once: Ctrl+3 would switch the browser to tab 3 AND jump the
   * expedition to March. Shift is not a chord any browser binds, so it still
   * reaches the handler.
   */
  ignoreModified?: boolean
  /**
   * Take the press away from the browser once the game has acted on it
   * (work-order point 691). The use key OPENS a dialog whose field takes the
   * keyboard at once, and React flushes a discrete keydown synchronously — so
   * the very press that opened the guess went on to type its own space into the
   * field that had just appeared under it, and every reading began with a blank.
   * A key the game consumed is the game's; it may not also reach what the game
   * put on screen with it. Opt-in, because Escape and the F-keys keep browser
   * behaviour a player relies on (leaving fullscreen, reloading).
   */
  preventDefault?: boolean
}

/**
 * Register a keydown handler for a specific code; returns unsubscribe. The
 * handler is given the event, so one that cares WHERE the press came from can
 * ask keyPressSource() — most do not and take no argument at all.
 */
export function onKeyPress(
  code: string,
  cb: (e: KeyboardEvent) => void,
  options: KeyPressOptions = {},
): () => void {
  const handler = (e: KeyboardEvent) => {
    if (isTypingTarget(e)) return
    if (options.ignoreModified && (e.ctrlKey || e.altKey || e.metaKey)) return
    // Meta chords are the browser's and the OS's (Cmd+G/C/M run their own
    // command), so a game key acts on Meta only when it asks for it (point 618).
    if (e.metaKey && !options.exactModifiers?.metaKey) return
    if (e.code !== code) return
    if (options.exactModifiers) {
      for (const flag of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey'] as const) {
        if (e[flag] !== (options.exactModifiers[flag] ?? false)) return
      }
    }
    if (options.preventDefault) e.preventDefault()
    cb(e)
  }
  window.addEventListener('keydown', handler)
  return () => window.removeEventListener('keydown', handler)
}

/** WASD/arrow movement axes merged with the gamepad's left stick (§17) and,
 *  on touch devices, the virtual stick (design.md §17.5, point 84). */
export function moveAxes(): { x: number; y: number } {
  let x = 0
  let y = 0
  if (isKeyDown('KeyW') || isKeyDown('ArrowUp')) y += 1
  if (isKeyDown('KeyS') || isKeyDown('ArrowDown')) y -= 1
  if (isKeyDown('KeyA') || isKeyDown('ArrowLeft')) x -= 1
  if (isKeyDown('KeyD') || isKeyDown('ArrowRight')) x += 1
  const pad = engagedPad()
  if (pad) {
    x += deadzoned(pad.axes[0])
    y -= deadzoned(pad.axes[1]) // stick up (negative) = forward
  }
  x += touchState.stickX
  y += touchState.stickY
  return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }
}

// --- Gamepad (design.md §17: controls suitable for gamepad too) --------------

const GAMEPAD_DEADZONE = 0.22
/** Deliberate input threshold that arms the gamepad for steering. */
const GAMEPAD_ENGAGE = 0.6

// A connected pad steers only after a deliberate input (button press or a
// full stick push). Idle axis drift of wheels, flight sticks or worn pads
// must never move the game on its own.
let gamepadEngaged = false

function activePad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null
  for (const pad of navigator.getGamepads()) {
    // Only standard-mapped pads: other HID devices report arbitrary axes.
    if (pad && pad.mapping === 'standard') return pad
  }
  return null
}

function engagedPad(): Gamepad | null {
  const pad = activePad()
  if (!pad) return null
  if (!gamepadEngaged) {
    const pressed = pad.buttons.some((b) => b.pressed)
    const pushed = pad.axes.some((a) => Math.abs(a) > GAMEPAD_ENGAGE)
    if (!pressed && !pushed) return null
    gamepadEngaged = true
  }
  return pad
}

function deadzoned(v: number | undefined): number {
  const x = v ?? 0
  return Math.abs(x) < GAMEPAD_DEADZONE ? 0 : x
}

/** Right-stick look axes for the first-person view. */
export function gamepadLook(): { x: number; y: number } {
  const pad = engagedPad()
  if (!pad) return { x: 0, y: 0 }
  return { x: deadzoned(pad.axes[2]), y: deadzoned(pad.axes[3]) }
}

/** Left-stick movement axes: x = strafe right, y = forward. */
export function gamepadMove(): { x: number; y: number } {
  const pad = engagedPad()
  if (!pad) return { x: 0, y: 0 }
  return { x: deadzoned(pad.axes[0]), y: -deadzoned(pad.axes[1]) }
}

// Buttons re-enter the keyboard pipeline as synthetic keydown events, so
// every existing key handler serves the gamepad unchanged.
// Exported for the map's own test (src/systems/gamepadMap.test.ts): a binding
// that exists only in the poll loop cannot be checked without a browser.
export const GAMEPAD_BUTTON_KEYS: Record<number, string> = {
  0: 'Space', // A: interact / enter (the use key, design.md §17.5)
  1: 'Escape', // B: close dialogs/panels
  2: 'KeyG', // X: dig
  3: 'Tab', // Y: journal
  4: 'KeyM', // LB: map
  5: 'KeyC', // RB: camp
  8: 'KeyP', // Select: position query
  9: 'F1', // Start: debug menu
  // L3 (left stick press): the escape from a wedge (work-order 610). The pad had
  // no route to it at all, so a pad-only player who was stuck still lost the
  // expedition — the exact loss the escape exists to prevent. L3 is the button
  // §17.5's map leaves free, and it sits under the thumb that was pushing him
  // into the wedge.
  10: UNSTUCK_KEY_CODE,
  14: 'ArrowLeft', // D-pad: inventory selection; A remains the use key.
  15: 'ArrowRight',
}
const gamepadButtonDown: Record<number, boolean> = {}

function pollGamepadButtons(): void {
  const pad = activePad()
  if (pad) {
    for (const key of Object.keys(GAMEPAD_BUTTON_KEYS)) {
      const i = Number(key)
      const down = pad.buttons[i]?.pressed ?? false
      if (down && !gamepadButtonDown[i]) {
        gamepadEngaged = true // a button press is always deliberate
        dispatchSyntheticKey(GAMEPAD_BUTTON_KEYS[i], 'gamepad')
      }
      gamepadButtonDown[i] = down
    }
  }
  requestAnimationFrame(pollGamepadButtons)
}

if (typeof window !== 'undefined') requestAnimationFrame(pollGamepadButtons)

// --- Touch (design.md §17.5, point 84): a third input source ------------------

// Written only by the TouchControls overlay, consumed at the same merge points
// as the gamepad: stick axes in moveAxes(), look-drag in the first-person yaw,
// pinch in the bird's-eye zoom. Values are in the overlay's already-normalised
// units (axes [-1..1], look px, accumulated pinch ratio).
const touchState = { stickX: 0, stickY: 0, lookDX: 0, lookDY: 0, pinch: 1 }

// Deliberate-input guard: the layer arms only on the first real touchstart —
// desktops (even touch-screen laptops that are never touched) stay identical.
const touchLatch = createEngageLatch()
const touchEngageCbs = new Set<() => void>()

/** Register a callback fired once the touch layer arms (immediately if already
 *  armed). Returns an unsubscribe. Used by the HUD to set ui.touchActive. */
export function onTouchEngage(cb: () => void): () => void {
  if (touchLatch.engaged()) {
    cb()
    return () => {}
  }
  touchEngageCbs.add(cb)
  return () => touchEngageCbs.delete(cb)
}

/** Overlay writes the normalised virtual-stick axes (x = strafe, y = forward). */
export function setTouchStick(x: number, y: number): void {
  touchState.stickX = x
  touchState.stickY = y
}

/** Virtual-stick axes (x = strafe right, y = forward) for the first-person
 *  scene, which merges them like the gamepad's left stick. */
export function touchMove(): { x: number; y: number } {
  return { x: touchState.stickX, y: touchState.stickY }
}

/** Overlay accumulates raw look-drag deltas (px); the scene consumes them. */
export function addTouchLook(dx: number, dy: number): void {
  touchState.lookDX += dx
  touchState.lookDY += dy
}

/** Consume the accumulated look-drag deltas (px), zeroing them. */
export function consumeTouchLook(): { dx: number; dy: number } {
  const r = { dx: touchState.lookDX, dy: touchState.lookDY }
  touchState.lookDX = 0
  touchState.lookDY = 0
  return r
}

/** Overlay folds a pinch step into the pending zoom ratio (multiplicative). */
export function addTouchPinch(ratio: number): void {
  touchState.pinch *= ratio
}

/** Consume the pending pinch ratio, resetting it to the identity (1). */
export function consumeTouchPinch(): number {
  const r = touchState.pinch
  touchState.pinch = 1
  return r
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'touchstart',
    () => {
      if (touchLatch.engage()) {
        touchEngageCbs.forEach((cb) => cb())
        touchEngageCbs.clear()
      }
    },
    { passive: true },
  )
}
