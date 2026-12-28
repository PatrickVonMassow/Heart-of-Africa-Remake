import { describe, expect, it } from 'vitest'
import {
  AXIS_SAMPLES,
  KID_HEIGHT,
  MIN_CHILD_PIXELS,
  VILLAGE_BEHIND,
  PREPARE_ARMS,
  describeReading,
  judgeChaserArms,
  judgePrepareArms,
  judgeRunnerArms,
  recordArmFrame,
  ARM_ACQUISITION,
  judgeTagStandpoint,
} from './tagFrameReading.mjs'

/**
 * The readings below are MEASURED, not invented: they were read off the live
 * Maasai village on the seeded world (WebGL 2, 1440x900) by projecting the
 * chaser and its quarry through the place camera and ray-probing each at five
 * heights up its own axis. `back` names the metres the standpoint stood behind
 * the pair and `off` the bearing offset of the sweep, so any row can be
 * re-measured.
 */
const kid = (over = {}) => ({
  pixels: 120,
  occluded: 0,
  confirmed: 5,
  ndcFeet: [0, -0.45],
  ndcHead: [0, -0.18],
  ...over,
})
const standpoint = (over = {}) => ({
  clear: true,
  behind: 6,
  gap: 1.3,
  nearestWall: 5.4,
  separation: 120,
  children: [kid(), kid()],
  ...over,
})

describe('the child figure the floor is derived from', () => {
  it('is the rendered one: 0.55 of a grown figure, 0.737 m to the crown', () => {
    expect(KID_HEIGHT).toBeCloseTo(0.737, 3)
  })

  it('fixes the floor at 67 px — a readable head, not a round number', () => {
    expect(MIN_CHILD_PIXELS).toBe(67)
  })
})

describe('the standpoint the reviewer rejected', () => {
  // The frame that passed every check and was rejected by eye: the camera stood
  // behind the settlement's boulder line, so the rocks hid the children to the
  // shoulders and about forty pixels of figure showed above them.
  it('fails on the occluder the old single chest probe missed', () => {
    // back=5.5 off=5: the chaser's whole axis met `hut-roof` at 0.167 of its
    // distance — every sample but the one the old probe happened to take.
    const v = judgeTagStandpoint(standpoint({ children: [kid({ occluded: 4, confirmed: 1 }), kid()] }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('occluded at 4/5')
  })

  it('fails on the pixel height even where nothing stands in the way', () => {
    // 41 px is what the suite's old 14 m distance cap allowed: in frame, clear,
    // and a speck.
    const v = judgeTagStandpoint(standpoint({ children: [kid(), kid({ pixels: 41 })] }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('41 px')
  })

  it('fails when only ONE of the two reads', () => {
    const v = judgeTagStandpoint(standpoint({ children: [kid(), kid({ occluded: 2 })] }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('the quarry')
  })

  it('still fails on the empty plain the point was written about', () => {
    const v = judgeTagStandpoint(standpoint({ behind: VILLAGE_BEHIND - 1 }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('buildings stand behind')
  })

  it('fails a figure whose legs are cut off by the bottom edge', () => {
    // back=3.5 off=6: 226 px of chaser, and its feet at ndc y -0.93.
    const v = judgeTagStandpoint(standpoint({ children: [kid({ pixels: 226, ndcFeet: [0.08, -0.93] }), kid()] }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('outside the inner')
  })

  it('fails a child that projects into frame but is not drawn there', () => {
    const v = judgeTagStandpoint(standpoint({ children: [kid({ confirmed: 1 }), kid()] }))
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('not drawn on its sight line')
  })

  it('fails the seconds after a catch, where the rear child hides in the front one', () => {
    // Measured at back=8.5 off=4 with the pair 0.15 m apart: both read 82-84 px
    // tall and clear at every sample, and they project onto the same pixels.
    const v = judgeTagStandpoint(
      standpoint({ separation: 6, children: [kid({ pixels: 82.1 }), kid({ pixels: 83.4 })] }),
    )
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('the two overlap')
  })

  it('demands the separation in BODY WIDTHS, so it scales with the standpoint', () => {
    // A 240 px pair needs twice the pixels between them that a 120 px pair does.
    const near = judgeTagStandpoint(
      standpoint({ separation: 60, children: [kid({ pixels: 240 }), kid({ pixels: 240 })] }),
    )
    expect(near.ok).toBe(false)
    const far = judgeTagStandpoint(
      standpoint({ separation: 60, children: [kid({ pixels: 120 }), kid({ pixels: 120 })] }),
    )
    expect(far.ok).toBe(true)
  })
})

describe('the standpoints that photograph the chase', () => {
  it('accepts 5.5 m with eight buildings behind the pair', () => {
    // back=5.5 off=0: chaser 117 px at 6.0 m, quarry 144 px at 4.9 m, both
    // clear at every sample, 8 buildings behind, nearest wall 6.3 m.
    const v = judgeTagStandpoint(
      standpoint({
        behind: 8,
        nearestWall: 6.3,
        gap: 1.27,
        children: [
          kid({ pixels: 116.7, ndcFeet: [-0.05, -0.42], ndcHead: [-0.05, -0.16] }),
          kid({ pixels: 143.9, ndcFeet: [0.09, -0.55], ndcHead: [0.09, -0.23] }),
        ],
      }),
    )
    expect(v.ok).toBe(true)
  })

  it('accepts the furthest standpoint the sweep may fall back to', () => {
    // back=8.5 off=4: 82 px each — the smallest reading any clear standpoint in
    // this village produced, and it must stay above the floor.
    const v = judgeTagStandpoint(
      standpoint({ behind: 4, nearestWall: 7.87, children: [kid({ pixels: 82.1 }), kid({ pixels: 83.4 })] }),
    )
    expect(v.ok).toBe(true)
  })
})

describe('the rules that already held keep holding', () => {
  it('rejects an obstructed sight line to the pair', () => {
    expect(judgeTagStandpoint(standpoint({ clear: false })).ok).toBe(false)
  })

  it('rejects a pair that has sprinted apart', () => {
    expect(judgeTagStandpoint(standpoint({ gap: 7.2 })).reason).toContain('m apart')
  })

  it('rejects a lens pressed against a wall', () => {
    expect(judgeTagStandpoint(standpoint({ nearestWall: 2.1 })).reason).toContain('from the lens')
  })

  it('rejects a round with no pair in play', () => {
    expect(judgeTagStandpoint(standpoint({ children: [kid()] })).ok).toBe(false)
  })
})

describe('the reading is reported with its numbers', () => {
  it('names what each child measured', () => {
    expect(describeReading(standpoint({ children: [kid({ pixels: 116.7 }), kid({ occluded: 3 })] }))).toBe(
      'chaser 117px/0occl/5hit quarry 120px/3occl/5hit apart=120px behind=6 gap=1.3m wall=5.4m',
    )
  })

  it('probes the child from shin to head', () => {
    expect(AXIS_SAMPLES[0]).toBeLessThan(0.2)
    expect(AXIS_SAMPLES.at(-1)).toBeGreaterThan(0.7)
  })
})

describe('the chaser\'s arms inside the prepare window', () => {
  // a window of frames at 60 Hz: the readied left hand at z ahead plus its own
  // sweep, the free right hand swinging by `free` over a 0.8 s stride
  const window = (seconds, readiedSweep, free = 0.2) =>
    Array.from({ length: Math.round(seconds * 60) + 1 }, (_, i) => {
      const t = i / 60
      const phase = Math.sin((2 * Math.PI * t) / 0.8)
      return {
        clock: 10 + t,
        gap: 2.5,
        side: 'left',
        chaser: [
          { hand: 'hand-left', local: { x: 0.2, y: 0.7, z: 0.3 + (readiedSweep / 2) * phase } },
          { hand: 'hand-right', local: { x: -0.2, y: 0.6, z: 0.1 + (free / 2) * phase } },
        ],
      }
    })

  it('passes a held readied hand beside a swinging free hand', () => {
    expect(judgePrepareArms([window(0.7, 0.02)]).ok).toBe(true)
  })

  it('fails a defective short window even when a healthy long one follows', () => {
    const verdict = judgePrepareArms([window(0.45, 0.2), window(0.7, 0.02)])
    expect(verdict.ok).toBe(false)
    expect(verdict.detail).toMatch(/NOT HELD/)
  })

  it('needs one window long enough to judge the free arm', () => {
    expect(judgePrepareArms([window(0.45, 0.02)]).ok).toBe(false)
    expect(PREPARE_ARMS.longSpan).toBeGreaterThanOrEqual(0.6)
  })

  it('fails a free hand that does not swing', () => {
    expect(judgePrepareArms([window(0.7, 0.02, 0.05)]).ok).toBe(false)
  })

  it('fails a short window whose free hand stands still, beside a healthy long one', () => {
    const verdict = judgePrepareArms([window(0.45, 0.02, 0), window(0.7, 0.02, 0.2)])
    expect(verdict.ok).toBe(false)
    expect(verdict.detail).toMatch(/FREE HAND STILL/)
  })

  it('fails a later long window whose free hand stands still, after a healthy first one', () => {
    const verdict = judgePrepareArms([window(0.7, 0.02, 0.2), window(0.7, 0.0, 0)])
    expect(verdict.ok).toBe(false)
  })

  it('passes a short window whose free hand is mid-swing', () => {
    expect(judgePrepareArms([window(0.45, 0.02, 0.2), window(0.7, 0.02, 0.2)]).ok).toBe(true)
  })

  it('names a window too short to measure a swing as unmeasured, never as swinging evidence', () => {
    // 0.15 s cannot show a stride's swing: it is counted, its readied hand still judged
    const verdict = judgePrepareArms([window(0.15, 0.02, 0), window(0.7, 0.02, 0.2)])
    expect(verdict.ok).toBe(true)
    expect(verdict.detail).toMatch(/1 too short to measure the free hand/)
    // and alone it is no evidence at all
    expect(judgePrepareArms([window(0.15, 0.02, 0.2)]).ok).toBe(false)
    expect(PREPARE_ARMS.measureSpan).toBeLessThan(PREPARE_ARMS.longSpan)
  })
})

describe('the prepare window is recorded to its end', () => {
  // a 0.9 s window whose readied left hand snaps back 0.2 m at 0.7 s; the free
  // hand swings throughout. The probe ends the window after 0.9 s.
  const frames = Array.from({ length: Math.round(1.2 * 60) + 1 }, (_, i) => {
    const t = i / 60
    if (t > 0.9) return null
    const phase = Math.sin((2 * Math.PI * t) / 0.8)
    return {
      clock: 10 + t,
      gap: 2.5,
      side: 'left',
      at: { x: 2 * t, z: 0 },
      chaser: [
        { hand: 'hand-left', local: { x: 0.2, y: 0.7, z: t >= 0.7 ? 0.1 : 0.3 } },
        { hand: 'hand-right', local: { x: -0.2, y: 0.6, z: 0.1 + 0.1 * phase } },
      ],
    }
  })
  const acquire = (cfg) => {
    const acq = { first: frames[0], all: [frames[0]], frames: 0 }
    for (const r of frames.slice(1)) {
      const got = recordArmFrame(acq, r, cfg)
      if (got) return got
    }
    return null
  }

  it('keeps recording past the minimum span, so a late snap is judged', () => {
    const got = acquire(ARM_ACQUISITION.near)
    expect(got.complete).toBe(true)
    expect(got.all.at(-1).clock - got.all[0].clock).toBeCloseTo(0.9, 6)
    const verdict = judgePrepareArms([got.all])
    expect(verdict.ok).toBe(false)
    expect(verdict.detail).toMatch(/NOT HELD/)
  })

  it('calls a window that ends before the minimum span incomplete', () => {
    const acq = { first: frames[0], all: [frames[0]], frames: 0 }
    const got = recordArmFrame(acq, null, ARM_ACQUISITION.near)
    expect(got.complete).toBe(false)
  })

  it('reads the far swing over its span alone', () => {
    const got = farRun(swing(0, [0.1, 0.1]), { step: 1 / 60 })
    expect(got.complete).toBe(true)
    expect(got.all.at(-1).clock - got.all[0].clock).toBeLessThan(ARM_ACQUISITION.far.span + 0.02)
  })

  // A run at 24 frames a second: `z(hand, t)` places each hand, `speed` moves the child.
  const farRun = (z, { speed = 2, step = 1 / 24 } = {}) => {
    const at = (i) => ({
      clock: i * step,
      gap: 4,
      side: null,
      at: { x: speed * i * step, z: 0 },
      chaser: ['hand-left', 'hand-right'].map((hand, k) => ({ hand, local: { z: z(k, i * step) } })),
    })
    const acq = { first: at(0), all: [at(0)], frames: 0 }
    for (let i = 1; i < 100; i++) {
      const got = recordArmFrame(acq, at(i), ARM_ACQUISITION.far)
      if (got) return got
    }
    throw new Error('the recorder never ended the window')
  }
  const swing = (phase, amplitudes) => (k, t) => 0.25 + amplitudes[k] * Math.sin(phase + k * Math.PI + (2 * Math.PI * t) / 0.83)

  it('reads a far window over more than a whole stride', () => {
    const got = farRun(swing(0, [0.1, 0.1]))
    expect(got.complete).toBe(true)
    expect(got.all.at(-1).clock - got.all[0].clock).toBeGreaterThanOrEqual(1.2)
  })

  it('passes two swinging hands from any phase of the stride, and refuses either hand held still', () => {
    for (let k = 0; k < 16; k++) {
      const phase = (k * Math.PI) / 8
      expect(judgeChaserArms(farRun(swing(phase, [0.1, 0.1])).all).ok).toBe(true)
      expect(judgeChaserArms(farRun(swing(phase, [0, 0.1])).all).ok).toBe(false)
      expect(judgeChaserArms(farRun(swing(phase, [0.1, 0])).all).ok).toBe(false)
    }
  })

  it('refuses one change of pose between two held places as a swing', () => {
    const got = farRun((k, t) => (t < 0.4 ? 0.1 : 0.25))
    expect(got.complete).toBe(true)
    expect(judgeChaserArms(got.all).ok).toBe(false)
  })

  it('refuses a one-frame jump of two held hands as a swing', () => {
    const got = farRun((k, t) => (Math.abs(t - 0.5) < 0.01 ? 0.25 : 0.1))
    expect(got.complete).toBe(true)
    expect(judgeChaserArms(got.all).detail).toMatch(/^left sweep 0\.000 /)
    expect(judgeChaserArms(got.all).ok).toBe(false)
  })

  it('holds the 0.12 m bound for hands that travel both ways', () => {
    // a swing that dwells at both turns, so its median keeps its whole way
    const dwell = (way) => (k, t) => 0.2 + way * Math.min(1, Math.max(0, Math.abs(((t / 0.6) % 1) * 2 - 1) * 2 - 0.5))
    const read = (way) => judgeChaserArms(farRun(dwell(way)).all)
    expect(read(0.119).ok).toBe(false)
    expect(read(0.121).ok).toBe(true)
  })

  it('refuses a one-frame jump on top of a small sway, and keeps a true swing at the coarsest step', () => {
    const jump = (k, t) => (Math.abs(t - 0.5) < 0.01 ? 0.25 : t > 0.4 && t < 0.6 ? 0.14 : 0.1)
    expect(judgeChaserArms(farRun(jump).all).ok).toBe(false)
    const early = (k, t) => (t === 0 ? 0.25 : t > 0.4 && t < 0.6 ? 0.14 : 0.1)
    expect(judgeChaserArms(farRun(early).all).ok).toBe(false)
    for (let k = 0; k < 16; k++) {
      const got = farRun(swing((k * Math.PI) / 8, [0.1, 0.1]), { step: 0.079 })
      expect(got.complete).toBe(true)
      expect(judgeChaserArms(got.all).ok).toBe(true)
    }
  })

  it('completes a window at the 15 frames a second the loaded page draws', () => {
    for (let k = 0; k < 16; k++) {
      const got = farRun(swing((k * Math.PI) / 8, [0.1, 0.1]), { step: 1 / 15 })
      expect(got.complete).toBe(true)
      expect(judgeChaserArms(got.all).ok).toBe(true)
    }
  })

  it('takes neither a child that covers no ground nor a sparse window as a whole stride', () => {
    expect(farRun(swing(0, [0.1, 0.1]), { speed: 0 }).complete).toBe(false)
    // the nearest refusals: 0.081 s between frames, 0.58 m covered over the span
    expect(farRun(swing(0, [0.1, 0.1]), { step: 0.081 }).complete).toBe(false)
    expect(farRun(swing(0, [0.1, 0.1]), { speed: 0.45 }).complete).toBe(false)
    expect(farRun(swing(0, [0.1, 0.1]), { speed: 0.55 }).complete).toBe(true)
  })

  it('refuses to judge without a window', () => {
    expect(judgeChaserArms(null).ok).toBe(false)
  })

  it('a window cut off by the frame bound is not complete', () => {
    const acq = { first: frames[0], all: [frames[0]], frames: 0 }
    const got = frames.slice(1, 50).reduce((r, f) => r ?? recordArmFrame(acq, f, { ...ARM_ACQUISITION.near, maxFrames: 40 }), null)
    expect(got.complete).toBe(false)
  })
})

describe("a runner's arms are never held out", () => {
  const frame = (l, r) => ({ runner: [{ hand: 'hand-left', local: { z: l } }, { hand: 'hand-right', local: { z: r } }] })
  it('passes the bent run swing measured 08.11.2026 on WebGPU, both hands ahead but sweeping', () => {
    const series = [frame(0.401, 0.104), frame(0.3, 0.2), frame(0.152, 0.359)]
    expect(judgeRunnerArms(series).ok).toBe(true)
  })
  it('passes hands hanging still at the sides', () => {
    expect(judgeRunnerArms([frame(0.02, -0.03), frame(0.04, -0.01)]).ok).toBe(true)
  })
  it('fails a hand held still out in front', () => {
    const got = judgeRunnerArms([frame(0.35, 0.0), frame(0.37, 0.1), frame(0.36, -0.05)])
    expect(got.ok).toBe(false)
    expect(got.detail).toMatch(/hand-left max z 0\.370 sweep 0\.020/)
  })
  it('fails without a runner frame', () => {
    expect(judgeRunnerArms([]).ok).toBe(false)
    expect(judgeRunnerArms(null).detail).toBe('no runner frame')
    // two children each holding still hands do not add up to one sweep
    const a = { ...frame(0.2, 0.2), runnerIndex: 1 }
    const b = { ...frame(0.4, 0.4), runnerIndex: 2 }
    expect(judgeRunnerArms([a, b, a]).ok).toBe(false)
  })
})
