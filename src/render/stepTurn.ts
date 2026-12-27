// The step turn of the glTF villager (natural-villager-motion step 12): a body
// turning on the spot does not pivot on its feet nor walk in place — one foot
// after the other is lifted, turned and planted at the heading the body will
// have by then, while the other stands still on the ground. The inner foot
// goes first, the outer follows.
//
// Pure: the feet's plants in the world, advanced by the body's place and yaw;
// scenes/place/gltfClipLayers.ts solves the legs onto them.

/** The numbers of a step turn: VILLAGER_POSE.stepTurn (src/config/balance.ts) names the units. */
export interface StepTurnConfig {
  seconds: number
  minSeconds: number
  headingMax: number
  footMax: number
  trigger: number
  settle: number
  settleReach: number
  stillSeconds: number
  lead: number
  twistMax: number
  rateSmoothing: number
  liftShare: number
  liftMin: number
  liftMax: number
  toeDown: number
  liftPower: number
  setDown: number
}

export interface Spot {
  x: number
  z: number
}

/** A foot on the ground: its ankle's world place and the body heading (rad, as
 *  the body's yaw) it stands for. */
export interface FootStand extends Spot {
  yaw: number
}

export interface StepTurn {
  /** Left, right: where each foot stands — the one in the air, where it is now. */
  feet: [FootStand, FootStand]
  /** The step under way: the foot in the air, its share of the step (0 … 1)
   *  where it left the ground, the heading it is bound for and the ground its
   *  ball covers (figure units). */
  swing: { foot: 0 | 1; u: number; from: FootStand; goal: number; cover: number } | null
  /** The body's yaw last seen (null: none yet), its turn rate (rad/s),
   *  smoothed, and that of the last frame alone. */
  yaw: number | null
  rate: number
  rateNow: number
  /** Seconds the body has not turned. */
  still: number
  /** Steps set down since the feet were taken over (`plantFeet`). */
  steps: number
}

export interface TurnBody extends Spot {
  yaw: number
  /** World per figure unit. */
  unit: number
}

export const newStepTurn = (): StepTurn => ({
  feet: [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0 }],
  swing: null,
  yaw: null,
  rate: 0,
  rateNow: 0,
  still: 0,
  steps: 0,
})

export const wrapTurn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

/** A body-frame spot (figure units) under the body turned to `yaw`, in the world. */
export function spotAt(b: TurnBody, yaw: number, local: Spot): Spot {
  const c = Math.cos(yaw) * b.unit
  const s = Math.sin(yaw) * b.unit
  return { x: b.x + local.x * c + local.z * s, z: b.z - local.x * s + local.z * c }
}

/** The body's turn read, whatever its feet do: call once a frame. */
export function trackTurn(s: StepTurn, yaw: number, dt: number, cfg: StepTurnConfig): void {
  if (dt <= 0) return
  const by = s.yaw === null ? 0 : wrapTurn(yaw - s.yaw)
  s.yaw = yaw
  s.rateNow = by / dt
  s.rate += (s.rateNow - s.rate) * (1 - Math.exp(-dt / Math.max(1e-6, cfg.rateSmoothing)))
  s.still = Math.abs(by) > 1e-6 ? 0 : s.still + dt
}

/** Take the feet over where they stand. */
export function plantFeet(s: StepTurn, feet: readonly [FootStand, FootStand]): void {
  s.feet = [{ ...feet[0] }, { ...feet[1] }]
  s.swing = null
  s.steps = 0
}

/** Seconds of one step at a turn rate: no longer than the body takes to turn `headingMax`. */
export function stepSeconds(rate: number, cfg: StepTurnConfig): number {
  return Math.max(cfg.minSeconds, Math.min(cfg.seconds, cfg.headingMax / Math.max(1e-6, Math.abs(rate))))
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/** How far a step at share `u` is over the ground (0 … 1): the foot leaves the
 *  ground before it moves and is over its spot before it lands. */
export function stepPath(u: number, cfg: StepTurnConfig): number {
  return smooth(Math.min(1, Math.max(0, (u - cfg.setDown) / (1 - 2 * cfg.setDown))))
}

/** The foot's lift (share of its peak) at `u`, and its toes hanging (share of
 *  `toeDown`) as the walk's swinging foot leaves the ground heel first and
 *  comes down level. */
export function stepShape(u: number, cfg: StepTurnConfig): { lift: number; toes: number } {
  const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** cfg.liftPower
  return { lift: arc, toes: arc * Math.min(1, 2 * (1 - u)) }
}

/**
 * One frame of the feet under a standing body. `stand` is each foot's ankle in
 * the body frame as the stand has it, `ball` the ball of the foot off that
 * ankle (both figure units, left first). A step sets out once the heading the
 * body will have at its landing leaves a foot `trigger` behind — or, the body
 * standing still, once a foot is `settle` or `settleReach` off it. A foot is turned by at most
 * `footMax` a step; a planted foot the body has turned `twistMax` away from
 * (faster than the feet can step) turns about its ball.
 */
export function stepFeet(s: StepTurn, body: TurnBody, stand: readonly [Spot, Spot], ball: readonly [Spot, Spot], dt: number, cfg: StepTurnConfig): void {
  if (dt <= 0) return
  const most = cfg.headingMax / cfg.minSeconds
  const rate = Math.max(-most, Math.min(most, s.rate))
  // still: no lead, whatever is left of the smoothed rate
  const turning = s.still > 0 ? 0 : Math.min(1, Math.abs(rate) * cfg.minSeconds)
  const lead = Math.sign(rate) * cfg.lead * turning
  const seconds = stepSeconds(Math.max(Math.abs(rate), Math.abs(s.rateNow)), cfg)
  let left = dt
  const landed = [false, false]
  // (a frame longer than a step may land one and set the next out)
  for (let k = 0; k < 4 && left > 0; k++) {
    // a step set out in this frame gets no further than its middle, the rest
    // of the frame let go: each step is drawn in the air at least once
    const fresh = !s.swing
    if (!s.swing) {
      const goal = body.yaw + rate * seconds + lead
      const by = s.feet.map((f) => wrapTurn(goal - f.yaw))
      const now = s.feet.map((f) => wrapTurn(body.yaw - f.yaw))
      const off = s.feet.map((f, i) => {
        const at = spotAt(body, f.yaw, stand[i])
        return Math.hypot(at.x - f.x, at.z - f.z) / (body.unit || 1)
      })
      const due = [0, 1].map((i) => Math.abs(by[i]) > cfg.trigger || (s.still >= cfg.stillSeconds && (Math.abs(now[i]) > cfg.settle || off[i] > cfg.settleReach)))
      if (!due[0] && !due[1]) break
      // the foot further behind; level, the inner one (the side turned toward)
      const inner = by[0] + by[1] >= 0 ? 0 : 1
      const behind = Math.abs(by[0]) - Math.abs(by[1])
      const foot = (due[0] !== due[1] ? (due[0] ? 0 : 1) : Math.abs(behind) < 1e-3 ? inner : behind > 0 ? 0 : 1) as 0 | 1
      s.swing = { foot, u: 0, from: { ...s.feet[foot] }, goal: s.feet[foot].yaw + by[foot], cover: 0 }
    }
    const w = s.swing
    const step = Math.min(left, ((fresh ? 0.5 : 1) - w.u) * seconds)
    left = fresh ? 0 : left - step
    w.u = Math.min(1, w.u + step / seconds)
    const rest = (1 - w.u) * seconds
    // a body changing its turn takes the foot in the air along, eased; one
    // about to land keeps its spot (the next step makes up what is left)
    const by = wrapTurn(body.yaw + rate * Math.max(0, rest - left) + lead - w.goal)
    if (w.u < 1 - 2 * cfg.setDown) w.goal += by * (1 - Math.exp(-step / Math.max(1e-6, cfg.rateSmoothing)))
    // (the goal runs on unwrapped: past 180° off the lift-off the foot keeps its way round)
    const turn = Math.max(-cfg.footMax, Math.min(cfg.footMax, w.goal - w.from.yaw))
    const yaw = w.from.yaw + turn
    const at = spotAt(body, yaw, stand[w.foot])
    const p = stepPath(w.u, cfg)
    w.cover = Math.hypot(at.x - w.from.x, at.z - w.from.z) / (body.unit || 1) + Math.abs(turn) * Math.hypot(ball[w.foot].x, ball[w.foot].z)
    s.feet[w.foot] = { x: w.from.x + (at.x - w.from.x) * p, z: w.from.z + (at.z - w.from.z) * p, yaw: w.from.yaw + turn * p }
    if (w.u >= 1 - 1e-9) {
      s.swing = null
      s.steps++
      landed[w.foot] = true
    }
  }
  s.feet.forEach((f, i) => {
    // (one landed in this frame has had its turn: it pivots from the next on)
    if (s.swing?.foot === i || landed[i]) return
    const twist = wrapTurn(body.yaw - f.yaw)
    const over = Math.abs(twist) - cfg.twistMax
    if (over <= 0) return
    const yaw = f.yaw + Math.sign(twist) * over
    const at = { x: f.x, z: f.z, yaw: 0, unit: body.unit }
    const a = spotAt(at, f.yaw, ball[i])
    const b = spotAt(at, yaw, ball[i])
    s.feet[i] = { x: f.x + a.x - b.x, z: f.z + a.z - b.z, yaw }
  })
}
