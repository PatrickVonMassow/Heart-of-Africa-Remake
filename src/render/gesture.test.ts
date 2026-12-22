// The villager gesture state machine (point 479). Everything the point makes
// VERIFIABLE without a browser lives here: the duration is bounded, one figure
// never runs two gestures at once, the pose returns to rest, and each of the
// four gestures actually moves — and moves differently from the other three.
//
// The arm maths is checked against a REAL `THREE.Object3D` rather than against a
// second hand-written formula: `armDirection` claims to mirror three.js' `YXZ`
// Euler composition, and a claim like that is only worth the cross-check that
// proves the renderer and the module can never drift apart.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { FIGURE_LIMBS } from './figures'
import {
  GESTURE_BLEND,
  GESTURE_DURATIONS,
  GESTURE_KINDS,
  GESTURE_NO_FADE_IN,
  REST_POSE,
  advanceGesture,
  aimAt,
  armAim,
  armDirection,
  DIG_CYCLE_SECONDS,
  digPose,
  FILL_CARRY_SIDE,
  FILL_REACH_BEARING,
  FILL_SQUAT,
  fillHandAt,
  fillPose,
  fillSquat,
  gestureArm,
  gestureBlendOf,
  gestureEnvelope,
  gesturePose,
  handAt,
  isGesturing,
  poseDistanceFromRest,
  restGesture,
  startGesture,
  TOUCH_LEAN,
  WORK_LEAN_MAX,
  type GestureKind,
  type GestureState,
} from './gesture'

describe.each(['point', 'indicate'] as const)('skinned %s', (kind) => {
  it('starts the gaze before the arm, shoulders and hand shape', () => {
    const state = startGesture(kind, { bearing: 0.6, elevation: 0.25 })
    for (const t of [0, 0.1, 0.15]) {
      const { body } = gesturePose({ ...state, t })
      expect(body?.gaze).toEqual({ yaw: 0.6, pitch: 0.25, turn: 0 })
      expect(body?.point?.weight).toBe(0)
      expect(body?.pointHand).toEqual({ left: 0, right: 0 })
      expect(body?.shoulders?.left.protraction).toBe(0)
    }
    expect(gesturePose({ ...state, t: 0.16 }).body?.point?.weight).toBeGreaterThan(0)
    const { body } = gesturePose({ ...state, t: 0.5 })
    expect(body?.pointHand).toEqual({ left: 1, right: 0 })
    expect(body?.shoulders?.left.protraction).toBeCloseTo(0.1)
    expect(body?.shoulders?.right.protraction).toBe(0)
    expect(body?.right).toEqual(REST_POSE.right)
    expect(gesturePose(advanceGesture(state, state.duration)).body).toBeUndefined()
  })

  it('keeps the original arm as the aim crosses the figure', () => {
    const state = startGesture(kind, { bearing: -0.5, duration: 4 })
    for (const bearing of [-0.5, -0.01, 0, 0.01, 0.5]) {
      const { body } = gesturePose({ ...state, bearing, t: 2 })
      expect(body?.point).toMatchObject({ side: 'right', bearing, weight: 1, sweep: 1 })
      expect(body?.pointHand).toEqual({ left: 0, right: 1 })
    }
  })

  it('fits a short raise and release around the gaze lead', () => {
    const state = startGesture(kind, { bearing: 0.6, duration: 0.35 })
    expect(gesturePose({ ...state, t: 0.15 }).body?.point?.weight).toBe(0)
    expect(gesturePose({ ...state, t: 0.25 }).body?.point?.weight).toBe(1)
    expect(gesturePose({ ...state, t: 0.34 }).body?.point?.weight).toBeLessThan(0.1)
    expect(gesturePose({ ...state, duration: 0.1, t: 0.08 }).body?.point?.weight).toBe(0)
  })
})

it('sweeps the skinned indication toward the bearing the gaze already names', () => {
  const { body } = gesturePose({ ...startGesture('indicate', { bearing: 1 }), t: 0.5 })
  expect(body?.gaze?.yaw).toBe(1)
  expect(body!.point!.sweep).toBeGreaterThan(0)
  expect(body!.point!.sweep).toBeLessThan(1)
})

/** Run a gesture forward in fixed steps, collecting every state it passes. */
function run(start: GestureState, dt: number, steps: number): GestureState[] {
  const seen: GestureState[] = [start]
  let s = start
  for (let i = 0; i < steps; i++) {
    s = advanceGesture(s, dt)
    seen.push(s)
  }
  return seen
}

describe('a gesture is BOUNDED — it can never become a state a figure sits in', () => {
  it('every kind has a positive, finite duration', () => {
    for (const kind of GESTURE_KINDS) {
      expect(GESTURE_DURATIONS[kind], kind).toBeGreaterThan(0)
      expect(Number.isFinite(GESTURE_DURATIONS[kind]), kind).toBe(true)
    }
  })

  it('each kind is back at rest once its own duration is spent', () => {
    for (const kind of GESTURE_KINDS) {
      // ITS OWN duration, off the state — a kind that begins at its pose is
      // given its fade-out BEYOND the time it was asked to hold, so the two
      // numbers are not the same one (work-order 1065).
      const d = startGesture(kind).duration
      const states = run(startGesture(kind), d / 40, 41)
      expect(states[states.length - 1].kind, kind).toBeNull()
      expect(isGesturing(states[states.length - 1]), kind).toBe(false)
    }
  })

  it('a single overlong frame ends it too — no leftover gesture after a stall', () => {
    for (const kind of GESTURE_KINDS) {
      expect(advanceGesture(startGesture(kind), 60).kind, kind).toBeNull()
    }
  })

  it('it stays running right up to the last instant before the duration', () => {
    for (const kind of GESTURE_KINDS) {
      const d = startGesture(kind).duration
      const almost = advanceGesture(startGesture(kind), d - 0.001)
      expect(almost.kind, kind).toBe(kind)
      expect(advanceGesture(almost, 0.002).kind, kind).toBeNull()
    }
  })

  it('advancing rest does nothing at all (the same object comes back)', () => {
    const rest = restGesture()
    expect(advanceGesture(rest, 0.5)).toBe(rest)
  })

  it('a negative or non-finite delta never runs the clock backwards', () => {
    const s = advanceGesture(startGesture('point'), 0.5)
    expect(advanceGesture(s, -1).t).toBeCloseTo(s.t, 10)
    expect(advanceGesture(s, Number.NaN).t).toBeCloseTo(s.t, 10)
  })

  it('an explicit duration is honoured, a nonsense one falls back to the kind default', () => {
    expect(startGesture('point', { duration: 5 }).duration).toBe(5)
    expect(startGesture('point', { duration: 0 }).duration).toBe(GESTURE_DURATIONS.point)
    expect(startGesture('point', { duration: -3 }).duration).toBe(GESTURE_DURATIONS.point)
    expect(startGesture('point', { duration: Number.NaN }).duration).toBe(GESTURE_DURATIONS.point)
  })
})

describe('ONE gesture per figure — a second one replaces, never joins', () => {
  it('starting while another runs discards the first whole', () => {
    let s = advanceGesture(startGesture('beckon', { bearing: 1 }), 0.6)
    expect(s.kind).toBe('beckon')
    s = startGesture('refuse', { bearing: -0.4 })
    expect(s.kind).toBe('refuse')
    expect(s.t).toBe(0)
    expect(s.duration).toBe(GESTURE_DURATIONS.refuse)
    expect(s.bearing).toBe(-0.4)
  })

  it('the state carries exactly one kind at every instant of every gesture', () => {
    for (const kind of GESTURE_KINDS) {
      for (const s of run(startGesture(kind), 0.05, 80)) {
        expect(s.kind === null || s.kind === kind, `${kind} at t=${s.t}`).toBe(true)
      }
    }
  })

  it('the pose is a pure function of the state — same state, same pose', () => {
    const s = advanceGesture(startGesture('indicate', { bearing: 0.8 }), 1.0)
    expect(gesturePose(s)).toEqual(gesturePose({ ...s }))
  })
})

describe('THE POSE RETURNS TO REST — at the start, at the end, and after it', () => {
  it('rest yields exactly the rest pose', () => {
    expect(gesturePose(restGesture())).toEqual({
      left: { ...REST_POSE.left },
      right: { ...REST_POSE.right },
      lean: 0,
      turn: 0,
    })
    expect(poseDistanceFromRest(gesturePose(restGesture()))).toBe(0)
  })

  it('a gesture BEGINS at rest — no snap into the pose', () => {
    // …with ONE named exception, and the exception is what makes the tap true:
    // a touch is issued in the same frame as the word it belongs to, so a hand
    // that grew into its pose would be off the stone exactly while ROCK is
    // spoken (measured 08.09.2026, work-order 1065). Its own describe block
    // below owns that claim and the fade-OUT it keeps.
    for (const kind of GESTURE_KINDS) {
      if (GESTURE_NO_FADE_IN.includes(kind)) continue
      expect(poseDistanceFromRest(gesturePose(startGesture(kind, { bearing: 1.2 }))), kind).toBeCloseTo(0, 10)
    }
    expect([...GESTURE_NO_FADE_IN]).toEqual(['touch'])
  })

  it('and settles back into rest as it ends, continuously', () => {
    for (const kind of GESTURE_KINDS) {
      const d = startGesture(kind).duration
      const near = { ...startGesture(kind, { bearing: 1.2 }), t: d - 1e-4 }
      expect(poseDistanceFromRest(gesturePose(near)), kind).toBeLessThan(0.01)
      // …and the state after it is rest, so the pose is exactly rest again.
      const after = advanceGesture(near, 1e-3)
      expect(poseDistanceFromRest(gesturePose(after)), kind).toBe(0)
    }
  })

  it('no frame of any gesture jumps: the pose moves smoothly, step to step', () => {
    for (const kind of GESTURE_KINDS) {
      const d = startGesture(kind).duration
      const dt = d / 200
      let prev = gesturePose(startGesture(kind, { bearing: 1.0, elevation: 0.3 }))
      let s = startGesture(kind, { bearing: 1.0, elevation: 0.3 })
      for (let i = 0; i < 200; i++) {
        s = advanceGesture(s, dt)
        const now = gesturePose(s)
        const jump =
          Math.abs(now.left.pitch - prev.left.pitch) +
          Math.abs(now.right.pitch - prev.right.pitch) +
          Math.abs(now.left.yaw - prev.left.yaw) +
          Math.abs(now.right.yaw - prev.right.yaw)
        expect(jump, `${kind} step ${i}`).toBeLessThan(0.5)
        prev = now
      }
    }
  })

  it('the rest pose itself is never mutated by posing', () => {
    const before = JSON.stringify(REST_POSE)
    for (const kind of GESTURE_KINDS) gesturePose({ ...startGesture(kind), t: 1 })
    expect(JSON.stringify(REST_POSE)).toBe(before)
  })

  it('the envelope opens and closes and never leaves the unit range', () => {
    const s = startGesture('beckon')
    expect(gestureEnvelope(s)).toBe(0)
    expect(gestureEnvelope({ ...s, t: s.duration / 2 })).toBeCloseTo(1, 6)
    expect(gestureEnvelope({ ...s, t: s.duration })).toBe(0)
    for (let i = 0; i <= 50; i++) {
      const e = gestureEnvelope({ ...s, t: (i / 50) * s.duration })
      expect(e).toBeGreaterThanOrEqual(0)
      expect(e).toBeLessThanOrEqual(1)
    }
    expect(gestureEnvelope(restGesture())).toBe(0)
  })

  it('a gesture shorter than the blend still never snaps', () => {
    const s = startGesture('point', { duration: GESTURE_BLEND / 4 })
    for (let i = 0; i <= 20; i++) {
      const e = gestureEnvelope({ ...s, t: (i / 20) * s.duration })
      expect(e).toBeGreaterThanOrEqual(0)
      expect(e).toBeLessThanOrEqual(1)
    }
    expect(gestureEnvelope({ ...s, t: 0 })).toBe(0)
  })
})

describe('all four gestures READ — each moves, and each moves differently', () => {
  const midPose = (kind: GestureKind, bearing = 0.9) => {
    const s = startGesture(kind, { bearing, elevation: 0.1 })
    return gesturePose({ ...s, t: s.duration / 2 })
  }

  it('every kind is visibly away from rest at its middle', () => {
    for (const kind of GESTURE_KINDS) {
      expect(poseDistanceFromRest(midPose(kind)), kind).toBeGreaterThan(0.5)
    }
  })

  it('no two kinds show the same pose', () => {
    for (let i = 0; i < GESTURE_KINDS.length; i++) {
      for (let j = i + 1; j < GESTURE_KINDS.length; j++) {
        const a = midPose(GESTURE_KINDS[i])
        const b = midPose(GESTURE_KINDS[j])
        expect(JSON.stringify(a), `${GESTURE_KINDS[i]} vs ${GESTURE_KINDS[j]}`).not.toBe(JSON.stringify(b))
      }
    }
  })

  it('a REFUSE raises BOTH arms; the aimed gestures raise only the near one', () => {
    const refuse = midPose('refuse')
    expect(refuse.left.pitch).toBeLessThan(-0.5)
    expect(refuse.right.pitch).toBeLessThan(-0.5)
    // …and shakes the trunk, which is what makes it read as "no".
    const shaken = [0.2, 0.4, 0.6, 0.8].map((u) => {
      const s = startGesture('refuse')
      return gesturePose({ ...s, t: u * s.duration }).turn
    })
    expect(Math.max(...shaken.map(Math.abs))).toBeGreaterThan(0.15)
    expect(Math.min(...shaken)).toBeLessThan(0)
    expect(Math.max(...shaken)).toBeGreaterThan(0)

    for (const kind of ['beckon', 'point', 'indicate'] as GestureKind[]) {
      const p = midPose(kind, 0.9) // bearing to the figure's LEFT
      expect(p.left.pitch, kind).toBeLessThan(-0.5)
      expect(p.right.pitch, kind).toBeCloseTo(REST_POSE.right.pitch, 6)
    }
  })

  it('a BECKON scoops — the raised arm swings back and forth more than once', () => {
    const s = startGesture('beckon')
    const pitches = Array.from({ length: 41 }, (_, i) => gesturePose({ ...s, t: (i / 40) * s.duration }).left.pitch)
    let turns = 0
    for (let i = 2; i < pitches.length; i++) {
      const a = pitches[i - 1] - pitches[i - 2]
      const b = pitches[i] - pitches[i - 1]
      if (a * b < 0) turns++
    }
    expect(turns).toBeGreaterThanOrEqual(3)
  })

  it('a POINT holds one aim while an INDICATE travels onto its bearing', () => {
    const bearing = 1.0
    const yaws = (kind: GestureKind) => {
      const s = startGesture(kind, { bearing })
      return [0.25, 0.5, 0.75].map((u) => gesturePose({ ...s, t: u * s.duration }).left.yaw)
    }
    const pointYaws = yaws('point')
    expect(Math.abs(pointYaws[2] - pointYaws[0])).toBeLessThan(0.02)
    const indicateYaws = yaws('indicate')
    expect(indicateYaws[2] - indicateYaws[0]).toBeGreaterThan(0.3)
    // …and it arrives at the bearing rather than overshooting past it.
    expect(indicateYaws[2]).toBeLessThanOrEqual(bearing + 1e-6)
  })

  it('an INDICATE given a long duration sweeps at its own pace and then HOLDS', () => {
    // WORK-ORDER 1082. The sweep used to ride a FRACTION of the duration, so an
    // arm asked to stay out for the seven seconds a child stands on a stone
    // travelled onto its bearing in slow motion for four of them. It now rides
    // its own seconds: the ordinary gesture is unchanged, and the long one
    // reaches the same aim at the same moment and keeps it.
    const bearing = 1.0
    const long = startGesture('indicate', { bearing, duration: 7 })
    const ordinary = startGesture('indicate', { bearing })
    const sweepDone = GESTURE_DURATIONS.indicate * 0.6
    expect(gesturePose({ ...long, t: sweepDone }).left.yaw).toBeCloseTo(
      gesturePose({ ...ordinary, t: sweepDone }).left.yaw,
      9,
    )
    // …and it is STILL out at the bearing five seconds later, which is the whole
    // point: something is pointing at the stone for as long as the child is up
    // on it.
    const held = gesturePose({ ...long, t: 6 }).left.yaw
    expect(held).toBeCloseTo(gesturePose({ ...long, t: sweepDone }).left.yaw, 6)
    expect(advanceGesture({ ...long, t: 6 }, 1 / 60).kind).toBe('indicate')
    // The pose is genuinely up through the hold, not faded to rest.
    expect(gestureEnvelope({ ...long, t: 6 })).toBeGreaterThan(0.5)
  })

  it('a BECKON leans in and a REFUSE leans away — point 351 reads posture the same way', () => {
    expect(midPose('beckon').lean).toBeGreaterThan(0)
    expect(midPose('refuse').lean).toBeLessThan(0)
  })
})

describe('the gesturing arm is the NEAR one', () => {
  it('a bearing to the figure\'s left takes the left arm, and the mirror the right', () => {
    expect(gestureArm(0.9)).toBe('left')
    expect(gestureArm(-0.9)).toBe('right')
    expect(gestureArm(0)).toBe('left') // straight ahead: either, pinned for determinism
  })

  it('the choice mirrors exactly across straight ahead', () => {
    for (let b = 0.05; b < Math.PI; b += 0.17) {
      expect(gestureArm(b), `${b}`).not.toBe(gestureArm(-b))
    }
  })
})

describe('the arm maths matches what three.js actually draws', () => {
  it('armDirection reproduces a real Object3D with YXZ order', () => {
    const obj = new THREE.Object3D()
    obj.rotation.order = 'YXZ'
    const v = new THREE.Vector3()
    for (const pose of [
      { pitch: 0, yaw: 0, roll: 0 },
      { pitch: -Math.PI / 2, yaw: 0, roll: 0 },
      { pitch: -1.2, yaw: 0.7, roll: -0.3 },
      { pitch: -2.1, yaw: -1.4, roll: 0.45 },
      { pitch: 0.4, yaw: 2.2, roll: 0.9 },
    ]) {
      obj.rotation.set(pose.pitch, pose.yaw, pose.roll)
      obj.updateMatrixWorld(true)
      v.set(0, -1, 0).applyMatrix4(obj.matrixWorld)
      const [x, y, z] = armDirection(pose)
      expect(x, `x @ ${JSON.stringify(pose)}`).toBeCloseTo(v.x, 10)
      expect(y, `y @ ${JSON.stringify(pose)}`).toBeCloseTo(v.y, 10)
      expect(z, `z @ ${JSON.stringify(pose)}`).toBeCloseTo(v.z, 10)
    }
  })

  it('armAim really aims: the arm direction IS the (bearing, elevation) asked for', () => {
    for (const bearing of [-2.4, -1.0, 0, 0.6, 1.9]) {
      for (const elevation of [-0.7, -0.1, 0, 0.35, 1.1]) {
        const [x, y, z] = armDirection(armAim(bearing, elevation))
        expect(y, `y @ ${bearing}/${elevation}`).toBeCloseTo(Math.sin(elevation), 10)
        expect(x, `x @ ${bearing}/${elevation}`).toBeCloseTo(Math.cos(elevation) * Math.sin(bearing), 10)
        expect(z, `z @ ${bearing}/${elevation}`).toBeCloseTo(Math.cos(elevation) * Math.cos(bearing), 10)
      }
    }
  })

  it('a rest arm hangs down — the limb reads as an arm, not as a raised one', () => {
    for (const a of [REST_POSE.left, REST_POSE.right]) {
      const [, y] = armDirection(a)
      expect(y).toBeLessThan(-0.85)
    }
    // …and each hangs out to its OWN side, so the two never overlap.
    expect(armDirection(REST_POSE.left)[0]).toBeGreaterThan(0)
    expect(armDirection(REST_POSE.right)[0]).toBeLessThan(0)
  })
})

describe('aiming a gesture at something in the world', () => {
  it('straight ahead is bearing zero, whichever way the figure faces', () => {
    expect(aimAt({ x: 0, z: 0, yaw: 0 }, { x: 0, y: 0.8, z: 5 }, 0.8).bearing).toBeCloseTo(0, 10)
    expect(aimAt({ x: 0, z: 0, yaw: Math.PI / 2 }, { x: 5, y: 0.8, z: 0 }, 0.8).bearing).toBeCloseTo(0, 10)
    expect(aimAt({ x: 0, z: 0, yaw: Math.PI }, { x: 0, y: 0.8, z: -5 }, 0.8).bearing).toBeCloseTo(0, 10)
  })

  it('a target on the figure\'s left gives a positive bearing (its left arm)', () => {
    // Facing +z, the figure's LEFT is local +x — right = forward x up = −x.
    const left = aimAt({ x: 0, z: 0, yaw: 0 }, { x: 5, y: 0.8, z: 0 }, 0.8)
    expect(left.bearing).toBeCloseTo(Math.PI / 2, 10)
    expect(gestureArm(left.bearing)).toBe('left')
    const right = aimAt({ x: 0, z: 0, yaw: 0 }, { x: -5, y: 0.8, z: 0 }, 0.8)
    expect(gestureArm(right.bearing)).toBe('right')
  })

  it('the aim rides the figure: turning it turns the bearing with it', () => {
    const target = { x: 4, y: 0.8, z: 0 }
    const a = aimAt({ x: 0, z: 0, yaw: 0 }, target, 0.8).bearing
    const b = aimAt({ x: 0, z: 0, yaw: Math.PI / 2 }, target, 0.8).bearing
    expect(a - b).toBeCloseTo(Math.PI / 2, 10)
  })

  it('elevation follows the target height against the shoulder', () => {
    expect(aimAt({ x: 0, z: 0, yaw: 0 }, { x: 0, y: 0.8, z: 4 }, 0.8).elevation).toBeCloseTo(0, 10)
    expect(aimAt({ x: 0, z: 0, yaw: 0 }, { x: 0, y: 4.8, z: 4 }, 0.8).elevation).toBeCloseTo(Math.PI / 4, 10)
    expect(aimAt({ x: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 4 }, 0.8).elevation).toBeLessThan(0)
  })

  it('a target the figure stands on does not blow the elevation up', () => {
    const a = aimAt({ x: 2, z: 2, yaw: 0 }, { x: 2, y: 0, z: 2 }, 0.8)
    expect(Number.isFinite(a.bearing)).toBe(true)
    expect(Number.isFinite(a.elevation)).toBe(true)
  })
})

// The digging pose (work-order point 483): the one adult action the teaching
// hangs on — a player has to read "digging" from the body alone, so the motion
// must be a real swing, repeat, and be driven by the seconds actually worked.
describe('the digging pose', () => {
  it('is visibly away from rest at every point of the stroke', () => {
    for (let t = 0; t < DIG_CYCLE_SECONDS * 2; t += DIG_CYCLE_SECONDS / 24) {
      expect(poseDistanceFromRest(digPose(t)), `t=${t}`).toBeGreaterThan(1)
    }
  })

  it('swings: the arms and the trunk travel through the stroke', () => {
    const samples = []
    for (let t = 0; t < DIG_CYCLE_SECONDS; t += DIG_CYCLE_SECONDS / 32) samples.push(digPose(t))
    const pitches = samples.map((p) => p.left.pitch)
    const leans = samples.map((p) => p.lean)
    expect(Math.max(...pitches) - Math.min(...pitches)).toBeGreaterThan(0.6)
    expect(Math.max(...leans) - Math.min(...leans)).toBeGreaterThan(0.1)
    // The trunk folds over the ground when the arms are DOWN and comes up as
    // they rise: the blow and the lift are one motion, not two.
    const low = samples.reduce((a, b) => (a.left.pitch > b.left.pitch ? a : b))
    const high = samples.reduce((a, b) => (a.left.pitch < b.left.pitch ? a : b))
    expect(low.lean).toBeGreaterThan(high.lean)
  })

  it('repeats on its own cycle, and takes both hands to the shaft', () => {
    for (const t of [0, 0.3, 0.75, 1.1]) {
      const a = digPose(t)
      const b = digPose(t + DIG_CYCLE_SECONDS)
      expect(b.left.pitch).toBeCloseTo(a.left.pitch, 8)
      expect(b.lean).toBeCloseTo(a.lean, 8)
      // Both arms swing together, rolled in toward each other rather than out
      // along the body cone as they hang at rest.
      expect(a.right.pitch).toBeCloseTo(a.left.pitch, 8)
      expect(Math.abs(a.left.roll)).toBeLessThan(Math.abs(REST_POSE.left.roll))
    }
  })

  it('keeps two villagers on one patch out of lockstep, and never runs backwards', () => {
    expect(digPose(0.4, 0.6).left.pitch).not.toBeCloseTo(digPose(0.4).left.pitch, 3)
    // A negative reading (a clock that stepped back) still yields a valid pose.
    for (const t of [-0.2, -DIG_CYCLE_SECONDS * 1.4]) {
      const p = digPose(t)
      expect(Number.isFinite(p.left.pitch)).toBe(true)
      expect(Number.isFinite(p.lean)).toBe(true)
    }
  })
})

// The fill (work-order 1085). The reading these pin is the one four re-aimed
// cameras could not fix: a trunk folded twice as deep as a digging strike reads
// as a man face-down in the river, because a legless cone has no knee to say the
// body meant to go down. So the fold is BOUNDED here, and the reach that the
// fold no longer provides is proved to come from somewhere else — the sink and
// the arm. A picture judges whether it reads; this layer judges that the three
// things the design decided on are all actually there.
describe('the fill: fetching water from a body with no legs', () => {
  const across = (f: (p: number) => number) => {
    const out: number[] = []
    for (let p = 0; p <= 1.0001; p += 0.005) out.push(f(Math.min(1, p)))
    return out
  }

  it('never folds the trunk deeper than a digging strike does', () => {
    const leans = across((p) => fillPose(p).lean)
    expect(Math.max(...leans)).toBeLessThanOrEqual(WORK_LEAN_MAX + 1e-9)
    const strikes = []
    for (let t = 0; t < DIG_CYCLE_SECONDS; t += DIG_CYCLE_SECONDS / 64) strikes.push(digPose(t).lean)
    expect(Math.max(...leans)).toBeLessThanOrEqual(Math.max(...strikes) + 1e-9)
    // …and it does fold that far: a bound nothing reaches would prove nothing
    // about the pose the player actually sees.
    expect(Math.max(...leans)).toBeCloseTo(WORK_LEAN_MAX, 8)
  })

  it('sinks the body and reaches with the arm, so the hand arrives at the water', () => {
    // Standing, the hand hangs at hip height and BESIDE the body; at the bottom
    // of the dip it is down at the feet and out in FRONT, which is where water a
    // figure is standing in lies.
    const [, restY, restZ] = fillHandAt(0)
    const [, dipY, dipZ] = fillHandAt(0.5)
    expect(restY).toBeGreaterThan(0.2)
    expect(dipY).toBeLessThan(0.125)
    expect(dipZ).toBeGreaterThan(restZ + 0.15)
    // The sink CARRIES its share: the capped fold and the arm on their own leave
    // the hand above the band, and it is the squat that takes it under. That is
    // the whole reason the fold could be capped at all.
    expect(dipY / FILL_SQUAT).toBeGreaterThan(0.125)
    expect(fillSquat(0.5)).toBeCloseTo(FILL_SQUAT, 8)
  })

  it('holds the dip, and comes back to rest at both ends', () => {
    expect(poseDistanceFromRest(fillPose(0))).toBeCloseTo(0, 8)
    expect(poseDistanceFromRest(fillPose(1))).toBeCloseTo(0, 8)
    expect(fillSquat(0)).toBeCloseTo(1, 8)
    expect(fillSquat(1)).toBeCloseTo(1, 8)
    // The middle is a HOLD, not a passing instant: the moment a screenshot has
    // to be able to catch lasts for over half the act.
    const held = across((p) => (fillPose(p).lean >= WORK_LEAN_MAX - 1e-9 ? 1 : 0))
    expect(held.filter(Boolean).length / held.length).toBeGreaterThan(0.5)
    expect(poseDistanceFromRest(fillPose(0.5))).toBeGreaterThan(1)
  })

  it('throws the free arm back while the carrying arm goes down', () => {
    const rest = fillPose(0)
    const dip = fillPose(0.5)
    const carryRest = FILL_CARRY_SIDE === 'left' ? rest.left : rest.right
    const carryDip = FILL_CARRY_SIDE === 'left' ? dip.left : dip.right
    const freeRest = FILL_CARRY_SIDE === 'left' ? rest.right : rest.left
    const freeDip = FILL_CARRY_SIDE === 'left' ? dip.right : dip.left
    // Negative pitch raises an arm forward, positive swings it back — so the two
    // arms move in OPPOSITE directions. A body that only bends reads as a bow.
    expect(carryDip.pitch).toBeLessThan(carryRest.pitch)
    expect(freeDip.pitch).toBeGreaterThan(freeRest.pitch)
    // The free arm also goes OUT, away from the flank it hangs against.
    expect(Math.abs(freeDip.roll)).toBeGreaterThan(Math.abs(freeRest.roll))
    // And the carrying arm swings across the front rather than straight down a
    // side, so the jar is where the camera can see it.
    expect(carryDip.yaw).toBeCloseTo(FILL_REACH_BEARING, 8)
  })

  it('survives a progress reading outside its own range', () => {
    for (const p of [-0.4, -1, 1.6, 12]) {
      const pose = fillPose(p)
      expect(Number.isFinite(pose.lean), `p=${p}`).toBe(true)
      expect(Number.isFinite(pose.left.pitch), `p=${p}`).toBe(true)
      expect(poseDistanceFromRest(pose), `p=${p}`).toBeCloseTo(0, 8)
      expect(fillSquat(p), `p=${p}`).toBeCloseTo(1, 8)
    }
  })
})

describe('the touch: a hand laid on a thing and held there (work-order 1065)', () => {
  const held = startGesture('touch', { bearing: 0.2, elevation: 0.8, duration: 1.5 })

  it('holds ONE aim for its whole length, so the hand does not wander off the surface', () => {
    const aims = [0.2, 0.5, 0.9, 1.2].map((t) => {
      const pose = gesturePose({ ...held, t })
      const side = gestureArm(held.bearing)
      return armDirection(pose[side])
    })
    for (const dir of aims.slice(1)) {
      for (let axis = 0; axis < 3; axis++) expect(dir[axis]).toBeCloseTo(aims[0][axis], 6)
    }
  })

  it('BEGINS at its full pose — the word falls with the hand already on the stone', () => {
    // A SHORTENED ramp is not the same as none. Measured in the browser on
    // 08.09.2026, the 0.12 s ramp still put the worst reading of the drawn hand
    // 29-59 cm off the stone fifty milliseconds after the word opened, because
    // word and gesture are one utterance issued in the same frame.
    expect(gestureBlendOf('touch')).toBeLessThan(GESTURE_BLEND)
    expect(gestureEnvelope({ ...held, t: 0 })).toBe(1)
    expect(gestureEnvelope({ ...held, t: 0.001 })).toBeGreaterThan(0.999)
    expect(gestureEnvelope({ ...held, t: 0.15 })).toBeGreaterThan(0.95)
  })

  it('still RETURNS to rest, so the arm is never dropped by a snap', () => {
    expect(gestureEnvelope({ ...held, t: held.duration })).toBe(0)
    expect(gestureEnvelope({ ...held, t: held.duration - 0.06 })).toBeLessThan(0.75)
    // Monotone over the fade-out: no bounce on the way down.
    let prev = Infinity
    for (let i = 0; i <= 20; i++) {
      const t = held.duration - gestureBlendOf('touch') + (i / 20) * gestureBlendOf('touch')
      const e = gestureEnvelope({ ...held, t })
      expect(e).toBeLessThanOrEqual(prev + 1e-9)
      prev = e
    }
  })

  it('leaves every OTHER kind growing out of rest', () => {
    for (const kind of GESTURE_KINDS) {
      if (kind === 'touch') continue
      const s = { ...held, kind, duration: 1.5 }
      expect(gestureEnvelope({ ...s, t: 0 })).toBe(0)
    }
  })

  it('leans the trunk into the reach, by the lean the stand is solved through', () => {
    expect(gesturePose({ ...held, t: 0.75 }).lean).toBeCloseTo(TOUCH_LEAN, 3)
  })

  it('takes the free arm back, so a still frame is not a point', () => {
    const pose = gesturePose({ ...held, t: 0.75 })
    const free = gestureArm(held.bearing) === 'left' ? 'right' : 'left'
    expect(pose[free].pitch).toBeGreaterThan(REST_POSE[free].pitch)
  })

  it('returns to rest when it is spent, like every other gesture', () => {
    expect(advanceGesture({ ...held, t: held.duration - 0.01 }, 0.02).kind).toBeNull()
  })

  it('is asked for a HOLD, and takes its fade-out BEYOND it (work-order 1065)', () => {
    // The other half of the same defect as the fade-in. The gesture used to run
    // exactly as long as the hold it was given, so its out-ramp ate the last
    // 0.12 s of that hold: measured in the browser on 08.09.2026, the drawn hand
    // stood 50.8 cm off the stone with 0.07 s of the hold still to run, while
    // the word was by definition still falling.
    expect(held.duration).toBeCloseTo(1.5 + gestureBlendOf('touch'), 6)
    // Whole for every instant of the hold it was asked for…
    expect(gestureEnvelope({ ...held, t: 1.5 })).toBeCloseTo(1, 6)
    expect(gestureEnvelope({ ...held, t: 1.5 - 1e-4 })).toBeCloseTo(1, 6)
    // …and only then on its way back to rest.
    expect(gestureEnvelope({ ...held, t: held.duration })).toBe(0)
    // Every other kind keeps the total it was given.
    for (const kind of GESTURE_KINDS) {
      if (kind === 'touch') continue
      expect(startGesture(kind, { duration: 1.5 }).duration, kind).toBe(1.5)
    }
  })
})

describe('where the hand actually is (shared by every solve and the picture)', () => {
  it('puts a straight arm a full arm length from the shoulder', () => {
    const [x, y, z] = handAt('left', 0, 0)
    expect(Math.hypot(x - FIGURE_LIMBS.shoulderX, y - FIGURE_LIMBS.shoulderY, z)).toBeCloseTo(
      FIGURE_LIMBS.armLength,
      9,
    )
  })

  it('mirrors the shoulder for the right arm', () => {
    expect(handAt('right', 0, 0)[0]).toBeCloseTo(-handAt('left', 0, 0)[0], 9)
  })

  it('carries the hand FORWARD and DOWN when the trunk leans in', () => {
    const upright = handAt('left', 0, 0.6, 0, FIGURE_LIMBS.hipY)
    const leaning = handAt('left', 0, 0.6, 0.5, FIGURE_LIMBS.hipY)
    expect(leaning[2]).toBeGreaterThan(upright[2])
    expect(leaning[1]).toBeLessThan(upright[1])
  })

  it('leaves the pivot itself where it is', () => {
    const pivot = FIGURE_LIMBS.hipY
    // A point AT the pivot height on the figure's axis cannot move when the
    // trunk turns about it — which is what makes the pivot the right one.
    const arm = FIGURE_LIMBS.armLength
    const elevation = Math.asin((pivot - FIGURE_LIMBS.shoulderY) / arm)
    const [, y, z] = handAt('left', Math.PI / 2, elevation, 0.7, pivot)
    expect(y).toBeCloseTo(pivot, 9)
    expect(z).toBeCloseTo(0, 9)
  })
})
