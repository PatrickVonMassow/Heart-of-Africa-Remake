/**
 * @vitest-environment jsdom
 *
 * EXCEPTION to the tooling project's Node environment: this file runs browser-page
 * code here — a function Playwright serializes into the page, or a polish-suite
 * sampler block — and that code reads `window`/`document` directly. It needs a DOM,
 * so it keeps jsdom per file instead of dragging the other tooling tests back into one.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import {
  UNITS_PER_DEGREE,
  worldPointOf,
  normaliseDeclaration,
  describeSubject,
  offScreenReason,
  judgeFrameSubject,
  describeFinding,
  formatFrameFailure,
  formatFramePass,
  findRawFrames,
  formatRawFrameFindings,
  findUnbudgetedCaptures,
  formatUnbudgetedCaptureFindings,
} from './frameSubject-core.mjs'
import {
  CAPTURE_BUDGET_MS,
  captureFrame,
  capturePixels,
  expectRefusal,
  jumpBeside,
  probeFrameSubject,
  probeCaptureCanvas,
  refusedFrames,
  sampleSceneCounts,
  standCandidates,
} from './frameSubject.mjs'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal()
  const overrides = { mkdir: vi.fn(), writeFile: vi.fn() }
  return { ...actual, ...overrides, default: { ...actual.default, ...overrides } }
})
afterEach(() => vi.mocked(writeFile).mockClear())

const lakeVictoria = () => normaliseDeclaration('12-worldmodel-lake-victoria', { world: { lat: -0.8, lon: 33 }, label: 'Lake Victoria' })

describe('normaliseDeclaration', () => {
  it('refuses a frame that declares no subject at all', () => {
    expect(() => normaliseDeclaration('99-something', undefined)).toThrow(/no subject declaration/)
    expect(() => normaliseDeclaration('99-something', {})).toThrow(/declares none of/)
  })

  it('refuses two subjects — a frame has one', () => {
    expect(() => normaliseDeclaration('99', { world: { lat: 1, lon: 2 }, element: '.hud' })).toThrow(/more than one subject/)
  })

  it('refuses a general view that does not say why', () => {
    expect(() => normaliseDeclaration('99', { general: '' })).toThrow(/without saying why/)
    expect(() => normaliseDeclaration('99', { general: 'because' })).toThrow(/without saying why/)
    expect(normaliseDeclaration('99', { general: 'the whole savanna dressing is the subject' }).kind).toBe('general')
  })

  it('takes a live scene position in world units as well as a lat/lon', () => {
    const d = normaliseDeclaration('68-lion-feeding', { world: { x: 330, z: 8 }, label: 'the feeding lion' })
    expect(d.point).toEqual({ x: 330, z: 8 })
    expect(d.world.lat).toBeCloseTo(-0.8, 6)
    expect(d.world.lon).toBeCloseTo(33, 6)
  })

  it('refuses a malformed world or settlement subject', () => {
    expect(() => normaliseDeclaration('99', { world: { lat: 1 } })).toThrow(/finite lat\/lon or x\/z/)
    expect(() => normaliseDeclaration('99', { local: { x: 3 } })).toThrow(/finite x\/z/)
    expect(() => normaliseDeclaration('99', { element: '  ' })).toThrow(/without a selector/)
  })

  it('projects a world subject to the equirectangular ground point', () => {
    expect(worldPointOf(-0.8, 33)).toEqual({ x: 33 * UNITS_PER_DEGREE, z: 0.8 * UNITS_PER_DEGREE })
    expect(lakeVictoria().point.x).toBeCloseTo(330, 6)
  })

  it('defaults the scene and the settle wait per kind, and lets a moving frame opt out', () => {
    expect(lakeVictoria().scene).toBe('travel')
    expect(lakeVictoria().settle).toBe(true)
    expect(normaliseDeclaration('9', { world: { lat: 0, lon: 0 }, settle: false }).settle).toBe(false)
    expect(normaliseDeclaration('9', { local: { x: 1, z: 2 } }).scene).toBe('place')
    expect(normaliseDeclaration('9', { local: { x: 1, z: 2 } }).local.y).toBe(1.5)
    expect(normaliseDeclaration('9', { element: '.journal-panel' }).scene).toBe(null)
  })
})

describe('judgeFrameSubject', () => {
  it('passes a world subject that projects inside the frame', () => {
    const v = judgeFrameSubject(lakeVictoria(), { mode: 'travel', onScreen: true, settled: true, ndc: { x: 0.1, y: -0.2, z: 0.9 } })
    expect(v.ok).toBe(true)
  })

  it('FAILS a world subject that is off the frame — the reported world-suite case', () => {
    const v = judgeFrameSubject(lakeVictoria(), {
      mode: 'travel',
      onScreen: false,
      settled: true,
      ndc: { x: 2.41, y: -0.13, z: 0.98 },
      player: { x: 124, z: 8 },
    })
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/off the right edge/)
  })

  it('FAILS when the game is in the wrong scene, naming where it was instead', () => {
    const v = judgeFrameSubject(lakeVictoria(), { mode: 'place', placeId: 'cairo' })
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('place mode (inside cairo)')
  })

  it('FAILS — never silently passes — when the subject could not be probed at all', () => {
    const v = judgeFrameSubject(lakeVictoria(), { mode: 'travel', available: false, reason: 'window.__camera is not installed' })
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('__camera')
    expect(judgeFrameSubject(lakeVictoria(), null).ok).toBe(false)
  })

  it('judges a settlement subject by the settlement the game actually stands in', () => {
    const d = normaliseDeclaration('03-village-nubians', { place: 'nubians-village' })
    expect(d.scene).toBe('place')
    expect(judgeFrameSubject(d, { mode: 'place', placeId: 'nubians-village' }).ok).toBe(true)
    const v = judgeFrameSubject(d, { mode: 'place', placeId: 'maasai-village' })
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('stood in maasai-village')
  })

  it('judges an element subject by its visibility in the viewport', () => {
    const d = normaliseDeclaration('55-i18n-german-journal', { element: '.journal-panel' })
    expect(judgeFrameSubject(d, { visible: true }).ok).toBe(true)
    const v = judgeFrameSubject(d, { visible: false, reason: '.journal-panel is hidden (display/visibility/opacity)' })
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/hidden/)
  })

  it('passes a declared general view, and still enforces a declared scene', () => {
    const d = normaliseDeclaration('115-savanna-dry', { general: 'the whole savanna dressing is the subject', scene: 'travel' })
    expect(judgeFrameSubject(d, { mode: 'travel' }).ok).toBe(true)
    expect(judgeFrameSubject(d, { mode: 'place', placeId: 'timbuktu' }).ok).toBe(false)
  })

  it('waits for the camera to settle but does not FAIL a settled-late frame that shows its subject', () => {
    const d = lakeVictoria()
    expect(d.settle).toBe(true) // the page-side probe polls on it
    // …while the verdict turns on the picture alone: a subject in frame passes
    // even if the camera was still easing, with the note saying so. A busy
    // machine must not turn a correct frame into a red run.
    const probe = { mode: 'travel', onScreen: true, settled: false, ndc: { x: 0.2, y: 0.1, z: 0.9 } }
    expect(judgeFrameSubject(d, probe).ok).toBe(true)
    expect(formatFramePass(d, probe)).toContain('camera still easing')
  })
})

describe('offScreenReason', () => {
  it('names the edge the subject went past', () => {
    expect(offScreenReason({ x: 1.4, y: 0, z: 0.5 })).toBe('off the right edge of the frame')
    expect(offScreenReason({ x: -1.2, y: -3, z: 0.5 })).toBe('off the left and bottom edge of the frame')
    expect(offScreenReason({ x: 0, y: 0, z: 1.2 })).toMatch(/outside the depth range/)
    // The live self-test case: past the far plane AND above the frame.
    expect(offScreenReason({ x: -0.13, y: 4.25, z: 1 })).toMatch(/depth range.*, and off the top edge/)
    expect(offScreenReason(null)).toMatch(/could not be projected/)
  })
})

describe('the failure message', () => {
  const probe = {
    mode: 'travel',
    onScreen: false,
    settled: false,
    ndc: { x: 2.41, y: -0.13, z: 0.98 },
    player: { x: 124, z: 8 },
    waitedMs: 8000,
  }

  it('names the frame, what it claimed and what was found instead', () => {
    const d = lakeVictoria()
    const msg = formatFrameFailure(d, probe, judgeFrameSubject(d, probe))
    expect(msg).toContain('FAIL  frame 12-worldmodel-lake-victoria')
    expect(msg).toContain('Lake Victoria')
    expect(msg).toMatch(/ndc \(2\.41/)
    expect(msg).toMatch(/traveller stood at world/)
    expect(msg).toContain('NOT written')
  })

  it('reports the distance to the subject in degrees and the unsettled camera', () => {
    const found = describeFinding(lakeVictoria(), probe)
    expect(found).toMatch(/° from the subject/)
    expect(found).toContain('the camera had NOT settled')
    expect(found).toContain('polled for 8000 ms')
  })

  it('is total when the page told us nothing', () => {
    expect(describeFinding(lakeVictoria(), {})).toMatch(/nothing further/)
  })

  it('describes every subject kind for the log line', () => {
    expect(describeSubject(lakeVictoria())).toContain('lat -0.80, lon 33.00')
    expect(describeSubject(normaliseDeclaration('9', { local: { x: 1, z: 2 }, label: 'the mosque' }))).toContain('the mosque')
    expect(describeSubject(normaliseDeclaration('9', { element: '.map-place-plan' }))).toContain('.map-place-plan')
    expect(formatFramePass(lakeVictoria(), { ndc: { x: 0.1, y: 0.2 } })).toContain('shot 12-worldmodel-lake-victoria')
    expect(formatFramePass(normaliseDeclaration('9', { general: 'the whole savanna is the subject' }), {})).toContain('general view')
  })
})

// The in-page probe itself, run in jsdom. Only the element branch is reachable
// without a three.js camera, and that is the branch that has to judge a selector
// matching SEVERAL elements — the `.building-highlight` case of point 375, where
// a settlement carries one marker per important building.
describe('probeFrameSubject on an element subject', () => {
  const box = (el, x, y, w = 60, h = 70) => {
    el.getBoundingClientRect = () => ({ x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h })
    return el
  }
  const mount = (...els) => {
    document.body.innerHTML = ''
    for (const el of els) document.body.appendChild(el)
  }
  const marker = () => {
    const el = document.createElement('div')
    el.className = 'building-highlight'
    return el
  }
  const probe = (selector = '.building-highlight') =>
    probeFrameSubject({ ...normaliseDeclaration('93-orientation-highlight', { element: selector }), report: true })

  it('passes when ANY match is on screen, not only the first in DOM order', () => {
    // The chief's marker sits far off the right edge, the market's is in view.
    // The picture shows the subject, so the frame is evidence.
    mount(box(marker(), 19586, -5270), box(marker(), 700, 300))
    const p = probe()
    expect(p.ok).toBe(true)
    expect(p.matches).toBe(2)
    expect(p.rect.x).toBe(700) // the reader is pointed at the VISIBLE one
  })

  it('FAILS when every match is outside the viewport — the measured frame-93 case', () => {
    mount(box(marker(), 19586, -5270), box(marker(), 1837, -332))
    const p = probe()
    expect(p.ok).toBe(false)
    expect(p.matches).toBe(2)
    expect(p.reason).toMatch(/lies outside the viewport/)
  })

  it('FAILS a match that is rendered nowhere, and says so differently', () => {
    const hidden = box(marker(), 100, 100)
    hidden.style.display = 'none'
    mount(hidden)
    const p = probe()
    expect(p.ok).toBe(false)
    expect(p.reason).toMatch(/hidden/)
  })

  it('FAILS — not passes — when the selector matches nothing at all', () => {
    mount()
    const p = probe()
    expect(p.ok).toBe(false)
    expect(p.available).toBe(false)
    expect(p.matches).toBe(0)
    expect(p.reason).toMatch(/no element matches/)
  })

  it('refuses a degenerate zero-size match, and says so rather than blaming the aim', () => {
    mount(box(marker(), 700, 300, 0, 0))
    const p = probe()
    expect(p.ok).toBe(false)
    expect(p.reason).toMatch(/no rendered size/)
  })

  it('reports the match count in the failure text, so a reader need not open the page', () => {
    mount(box(marker(), 19586, -5270), box(marker(), 1837, -332))
    const d = normaliseDeclaration('93-orientation-highlight', { element: '.building-highlight' })
    const p = probeFrameSubject({ ...d, report: true })
    const message = formatFrameFailure(d, p, judgeFrameSubject(d, p))
    expect(message).toContain('2 element(s) matched .building-highlight')
    expect(message).toContain('93-orientation-highlight')
  })
})

describe('findRawFrames', () => {
  it('finds an undeclared frame write in either shape', () => {
    expect(findRawFrames('await page.screenshot({ path: `${OUT}12.png` })')).toBe(1)
    expect(findRawFrames("await page.locator('.map').screenshot({ path: f })")).toBe(1)
    expect(findRawFrames('await page.screenshot({ path: p, clip: { x: 1, y: 2, width: 3, height: 4 } })')).toBe(1)
  })

  it('leaves a pixel PROBE alone — a screenshot without a path returns a buffer to assert on', () => {
    expect(findRawFrames('const buf = await page.screenshot({ clip: { x: 1, y: 2, width: 3, height: 4 } })')).toBe(0)
    expect(findRawFrames('const buf = await page.screenshot()')).toBe(0)
  })

  it('is total on missing input', () => {
    expect(findRawFrames(null)).toBe(0)
    expect(formatRawFrameFindings([])).toBe('')
    expect(formatRawFrameFindings([{ file: 'a.mjs', count: 2 }])).toContain('a.mjs: 2')
  })
})

describe('findUnbudgetedCaptures', () => {
  it('finds a pathless probe taken straight off the page, in either shape', () => {
    expect(findUnbudgetedCaptures('const buf = await page.screenshot()')).toBe(1)
    expect(findUnbudgetedCaptures('const buf = await page.screenshot({ clip })')).toBe(1)
    expect(findUnbudgetedCaptures("const buf = await page.locator('.map').screenshot()")).toBe(1)
  })

  it('reports a frame WRITE only once — through the gate that is about it', () => {
    // Both gates see the same `.screenshot(` call; a write is the first gate's
    // finding, and counting it here too would send the reader after a budget
    // when the real hole is a missing subject.
    expect(findUnbudgetedCaptures('await page.screenshot({ path: `${OUT}12.png` })')).toBe(0)
    expect(findUnbudgetedCaptures('await page.screenshot({ path: p, clip: { x: 1, y: 2, width: 3, height: 4 } })')).toBe(0)
  })

  it('passes a probe that goes through the harness budget', () => {
    expect(findUnbudgetedCaptures("const buf = await capturePixels(page, 'TRAA mean luma')")).toBe(0)
    expect(findUnbudgetedCaptures("const buf = await capturePixels(page, 'snow cover', { clip })")).toBe(0)
  })

  it('is total on missing input', () => {
    expect(findUnbudgetedCaptures(null)).toBe(0)
    expect(formatUnbudgetedCaptureFindings([])).toBe('')
    expect(formatUnbudgetedCaptureFindings([{ file: 'a.mjs', count: 2 }])).toContain('a.mjs: 2')
  })
})

// The WRITE carries its own budget. Playwright's silent 30 s default is not
// enough on a host rendering through SwiftShader with no GPU: the capture that
// takes 5 s in isolation exceeds it under suite load, and the suite then dies
// far from the check it was running — a machine speed reported as a red frame.
/** A page that answers both reads the shutter makes: the subject probe and the
 *  scene sampler (point 489). `scene` is the sample buffer it hands back — the
 *  default is a settled one, so a capture that is not ABOUT the wait writes at
 *  once. */
const fakePage = (calls, {
  scene = settledSamples(),
  captured = scene?.at?.(-1) ?? null,
  reprobe = subjectFound,
  layout = null,
  locatorBox = null,
  png = Buffer.alloc(0),
} = {}) => ({
  evaluate: async (fn, config) => {
    if (fn === sampleSceneCounts) {
      if (!config) {
        calls.push({ via: 'capture-sample' })
        return captured
      }
      calls.push({ via: 'scene-sample' })
      return typeof scene === 'function' ? scene(calls.filter((c) => c.via === 'scene-sample').length) : scene
    }
    if (fn === probeCaptureCanvas) return layout
    calls.push({ via: 'subject-read' })
    return { ...reprobe }
  },
  // The subject is in the picture in every case here; what these tests are about
  // is what happens between proving that and opening the shutter.
  waitForFunction: async () => ({ jsonValue: async () => subjectFound, dispose: async () => {} }),
  waitForTimeout: async (ms) => calls.push({ via: 'sleep', ms }),
  screenshot: async (options) => {
    calls.push({ via: 'page', options })
    return png
  },
  locator: (selector) => ({
    scrollIntoViewIfNeeded: async () => {},
    boundingBox: async () => locatorBox,
    screenshot: async (options) => {
      calls.push({ via: 'locator', selector, options })
      return png
    },
  }),
})

const subjectFound = { ok: true, available: true, visible: true, onScreen: true, settled: true, mode: null }

/** A buffer of readings that stand still over the whole quiet window. */
function settledSamples(end = Date.now()) {
  return Array.from({ length: 19 }, (_, i) => ({ t: end - (18 - i) * 500, frame: i, drawCalls: 458, triangles: 2676537 }))
}

describe('captureFrame waits for the picture to be drawn (point 489)', () => {
  it('opens the shutter on a world frame only once the scene stands still', async () => {
    const calls = []
    // Climbing for the first three reads, settled from the fourth: the shape the
    // container host draws while the terrain streams in.
    const scene = (n) =>
      n < 4
        ? Array.from({ length: 19 }, (_, i) => ({ t: Date.now() - (18 - i) * 500, frame: i, drawCalls: 99 + i * 8, triangles: 5500 + i * 50000 }))
        : settledSamples()
    await captureFrame(fakePage(calls, { scene }), 'out/', '12-worldmodel-lake-victoria', {
      world: { lat: -0.8, lon: 33 },
      label: 'Lake Victoria',
    })
    const order = calls.map((c) => c.via)
    expect(order.filter((v) => v === 'scene-sample').length).toBe(4)
    expect(order.filter((v) => v === 'sleep').length).toBe(3)
    expect(order.slice(-3)).toEqual(['subject-read', 'page', 'capture-sample'])
    expect(writeFile).toHaveBeenCalledOnce()
  })

  it('refuses the frame using the projection after readiness and the live action', async () => {
    const calls = []
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const result = await captureFrame(fakePage(calls, {
        reprobe: { ...subjectFound, ok: false, onScreen: false, ndc: { x: 2, y: 0, z: 0 } },
      }), 'out/', 'aswan', {
        world: { lat: 24.09, lon: 32.9 },
        label: 'the Aswan reach',
      }, { beforeCapture: () => calls.push({ via: 'action' }) })

      expect(result).toBeNull()
      expect(expectRefusal('aswan')).toMatch(/its subject is not in the rendered picture/)
      expect(calls.map((c) => c.via)).toEqual(['scene-sample', 'action', 'subject-read'])
      expect(writeFile).not.toHaveBeenCalled()
      expect(log).toHaveBeenCalledWith(expect.stringMatching(/found:.*ndc \(2\.00, 0\.00, 0\.00\)/))
    } finally {
      log.mockRestore()
    }
  })

  it('REFUSES the frame when the scene never settles, and writes nothing', async () => {
    const calls = []
    const climbing = () =>
      Array.from({ length: 19 }, (_, i) => ({ t: Date.now() - (18 - i) * 500, frame: i, drawCalls: 99 + i * 8, triangles: 5500 + i * 50000 }))
    const result = await captureFrame(fakePage(calls, { scene: climbing }), 'out/', '18-worldmodel-bambara-village-niger', {
      world: { lat: 12.6, lon: -8.0 },
      label: 'the Bambara village',
      // A zero budget makes the timeout path immediate; the wait itself is
      // pinned with a fake clock in sceneReady.test.mjs.
    }, { scene: { timeoutMs: 0 } })
    // A refusal is a failed check, not a throw (point 1145).
    expect(result).toBeNull()
    expect(expectRefusal('18-worldmodel-bambara-village-niger')).toMatch(/never finished drawing/)
    expect(calls.some((c) => c.via === 'page' || c.via === 'locator')).toBe(false)
  })

  it('does not hold a frame taken deliberately in motion back until the scene stands still', async () => {
    // `settle: false` says the picture IS the moment (a lunge, a fire line): the
    // shutter still checks that something is drawn, but never waits it out.
    const calls = []
    const moving = () =>
      Array.from({ length: 19 }, (_, i) => ({ t: Date.now() - (18 - i) * 500, frame: i, drawCalls: 300 + i * 20, triangles: 900000 + i * 80000 }))
    await captureFrame(fakePage(calls, { scene: moving }), 'out/', '131-burning-grass', {
      world: { lat: 13.5, lon: 5.0 },
      label: 'the Sahel fire line',
      settle: false,
    })
    expect(calls.filter((c) => c.via === 'scene-sample').length).toBe(1)
    expect(calls.map((c) => c.via)).toEqual(['scene-sample', 'page', 'capture-sample'])
  })

  it('waits for the scene behind an element in a viewport capture', async () => {
    const calls = []
    await captureFrame(fakePage(calls), 'out/', '84-movement-penalty', { element: '.movement-penalty' })
    expect(calls.map((c) => c.via)).toEqual(['scene-sample', 'subject-read', 'page', 'capture-sample'])
    expect(writeFile).toHaveBeenCalledOnce()
  })

  it('opens the shutter immediately for a clipped element', async () => {
    const calls = []
    await captureFrame(fakePage(calls, { captured: { drawCalls: 0, triangles: 0 } }), 'out/', '84-movement-penalty', {
      element: '.movement-penalty',
      clip: { x: 0, y: 0, width: 20, height: 10 },
    })
    expect(calls.map((c) => c.via)).toEqual(['page'])
    expect(writeFile).toHaveBeenCalledOnce()
  })

  it('writes a frame on a page that has no renderer to sample at all', async () => {
    // The production preview: no dev hook, so readiness cannot be judged — and
    // waiting for one that will never appear would refuse a good frame.
    const calls = []
    await captureFrame(fakePage(calls, { scene: null }), 'out/', '09-production-build', {
      general: 'the production build renders at all — it exposes no dev hook to project a subject through',
    })
    expect(calls.filter((c) => c.via === 'scene-sample').length).toBe(1)
    expect(calls.some((c) => c.via === 'page')).toBe(true)
  })

  it.each([
    { drawCalls: 0, triangles: 0 },
    { drawCalls: 1, triangles: 0 },
  ])('refuses to write when the capture reading is %j', async (captured) => {
    const calls = []
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const result = await captureFrame(fakePage(calls, { captured }), 'out/', '52-collision-port-wall', {
        local: { x: 5, z: 5 },
        label: 'the rammed wall',
      }, { beforeCapture: () => calls.push({ via: 'action' }) })
      expect(result).toBeNull()
      expect(expectRefusal('52-collision-port-wall')).toMatch(/drew no geometry/)
      expect(calls.map((c) => c.via)).toEqual(['scene-sample', 'action', 'subject-read', 'page', 'capture-sample'])
      expect(calls[3].options.path).toBeUndefined()
      expect(writeFile).not.toHaveBeenCalled()
      expect(log).toHaveBeenCalledWith(expect.stringMatching(/FAIL  frame 52-collision-port-wall.*\n.*Restore the scene/))
    } finally {
      log.mockRestore()
    }
  })
})

describe('captureFrame judges canvas pixels in the written image', () => {
  const box = (x, y, width, height) => ({ x, y, width, height })
  const layout = { canvas: box(5, 0, 10, 10), viewport: box(0, 0, 20, 10), scroll: { x: 0, y: 0 } }
  const grey = 0x888888

  async function picture(width, canvasStart, canvasEnd, differentPixels = 1) {
    const data = Buffer.alloc(width * 10 * 3)
    let replaced = 0
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < width; x++) {
        const onCanvas = x >= canvasStart && x < canvasEnd
        const colour = onCanvas && replaced++ >= differentPixels ? grey : 0x253621 + 10 * x + y
        data.writeUIntBE(colour, (y * width + x) * 3, 3)
      }
    }
    return sharp(data, { raw: { width, height: 10, channels: 3 } }).png().toBuffer()
  }

  it('finds the production scene canvas without a renderer hook', () => {
    const host = document.createElement('div')
    host.innerHTML = '<div class="game-root"><div><div><canvas></canvas></div></div></div>'
    document.body.append(host)
    try {
      const canvas = host.querySelector('canvas')
      canvas.getBoundingClientRect = () => box(5, 0, 10, 10)
      expect(probeCaptureCanvas()?.canvas).toEqual(layout.canvas)
      canvas.style.visibility = 'hidden'
      expect(probeCaptureCanvas()).toBeNull()
    } finally {
      host.remove()
    }
  })

  it('refuses a 99% grey canvas even when the pixels around it vary', async () => {
    const png = await picture(20, 5, 15)
    const result = await captureFrame(fakePage([], { layout, png }), 'out/', 'grey-scene', {
      local: { x: 1, z: 2 }, settle: false,
    })
    expect(result).toBeNull()
    expect(expectRefusal('grey-scene')).toBe('the captured canvas is 99.00% #888888 (limit 98.00%)')
    expect(writeFile).not.toHaveBeenCalled()
  })

  it.each([2, 60])('accepts a canvas with %i varied pixels out of 100', async (differentPixels) => {
    const png = await picture(20, 5, 15, differentPixels)
    await expect(captureFrame(fakePage([], { layout, png }), 'out/', 'varied-scene', {
      element: '.hud',
    })).resolves.toBe(png)
    expect(writeFile).toHaveBeenCalledWith('out/varied-scene.png', png)
  })

  it('accepts a uniform canvas when the declaration explains it', async () => {
    const png = await picture(20, 5, 15, 0)
    await expect(captureFrame(fakePage([], { layout, png }), 'out/', 'wash', {
      general: 'the intentional grey fade',
      allowUniformCanvas: 'the screen is fading to grey',
    })).resolves.toBe(png)
    expect(writeFile).toHaveBeenCalledOnce()
  })

  it('rejects a uniform-canvas allowance without a reason', () => {
    expect(() => normaliseDeclaration('wash', { element: '.hud', allowUniformCanvas: true }))
      .toThrow(/must give a reason/)
  })

  it.each([
    { clip: box(0, 0, 4, 10) },
    { locator: '.hud' },
  ])('skips the pixel check when the capture bounds miss the canvas (%j)', async (bounds) => {
    const png = await picture(4, 0, 4, 0)
    const page = fakePage([], { layout, locatorBox: box(0, 0, 4, 10), png })
    await expect(captureFrame(page, 'out/', 'outside-canvas', { element: '.hud', ...bounds })).resolves.toBe(png)
  })

  it.each([
    { clip: box(2, 0, 10, 10) },
    { locator: '.hud' },
  ])('checks only the intersecting region of a bounded capture (%j)', async (bounds) => {
    const png = await picture(10, 3, 10, 0)
    const page = fakePage([], { layout, locatorBox: box(2, 0, 10, 10), png })
    await expect(captureFrame(page, 'out/', 'partial-canvas', { element: '.hud', ...bounds })).resolves.toBeNull()
    expect(expectRefusal('partial-canvas')).toMatch(/100.00% #888888/)
  })

  it('accepts a share at the configured threshold', async () => {
    const png = await picture(20, 5, 15)
    await expect(captureFrame(fakePage([], { layout, png }), 'out/', 'calibrated-limit', {
      element: '.hud',
    }, { maxCanvasColourShare: 0.99 })).resolves.toBe(png)
  })
})

describe('captureFrame budgets the picture write', () => {
  /** The write itself, whatever the shutter did before it (point 489 reads the
   *  scene counters first, so the write is no longer the only call). */
  const written = (calls) => calls.filter((c) => c.via === 'page' || c.via === 'locator')

  it('hands the full-page write an explicit timeout instead of inheriting one', async () => {
    const calls = []
    await captureFrame(fakePage(calls), 'out/', '115-savanna-dry', { general: 'the whole dressing is the subject' })
    const write = written(calls)
    expect(write).toHaveLength(1)
    expect(write[0].via).toBe('page')
    expect(write[0].options.path).toBeUndefined()
    expect(writeFile).toHaveBeenCalledWith('out/115-savanna-dry.png', expect.any(Buffer))
    expect(write[0].options.timeout).toBeGreaterThan(30000)
  })

  it('budgets a clipped write and an element write the same way', async () => {
    const clipped = []
    const clip = { x: 1, y: 2, width: 3, height: 4 }
    await captureFrame(fakePage(clipped), 'out/', '115-savanna-dry', {
      general: 'the whole dressing is the subject',
      clip,
    })
    expect(written(clipped)[0].options.clip).toEqual(clip)
    expect(written(clipped)[0].options.timeout).toBeGreaterThan(30000)

    const element = []
    await captureFrame(fakePage(element), 'out/', '92-map-fog-of-war', {
      general: 'the fog of war is the subject',
      locator: '.map-overlay',
    })
    expect(written(element)[0].via).toBe('locator')
    expect(written(element)[0].selector).toBe('.map-overlay')
    expect(written(element)[0].options.timeout).toBeGreaterThan(30000)
  })
})

// The PROBE carries the same budget (point 492). A pathless screenshot writes no
// file and declares no subject, so it deliberately bypasses the shutter — and it
// used to bypass the budget with it, inheriting the same silent 30 s that killed
// the writes. `timeout: 0` is not a budget either: Playwright reads it as "no
// deadline", which is the hang this exists to bound.
describe('capturePixels budgets the pixel probe', () => {
  it('is one named budget, not a second number — and never a disabled deadline', () => {
    expect(CAPTURE_BUDGET_MS).toBeGreaterThan(30000)
    expect(CAPTURE_BUDGET_MS).not.toBe(0)
  })

  it('hands a full-frame probe an explicit timeout instead of inheriting one', async () => {
    const calls = []
    const buf = await capturePixels(fakePage(calls), 'TRAA mean luma')
    expect(Buffer.isBuffer(buf)).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].via).toBe('page')
    expect(calls[0].options.path).toBeUndefined()
    expect(calls[0].options.timeout).toBe(CAPTURE_BUDGET_MS)
    expect(calls[0].options.timeout).toBeGreaterThan(30000)
  })

  it('budgets a clipped probe and a locator probe the same way', async () => {
    const clipped = []
    const clip = { x: 400, y: 280, width: 560, height: 320 }
    await capturePixels(fakePage(clipped), 'Toubkal snow cover fraction', { clip })
    expect(clipped[0].options.clip).toEqual(clip)
    expect(clipped[0].options.timeout).toBeGreaterThan(30000)

    const element = []
    await capturePixels(fakePage(element), 'map overlay ink', { locator: '.map-overlay' })
    expect(element[0].via).toBe('locator')
    expect(element[0].selector).toBe('.map-overlay')
    expect(element[0].options.timeout).toBeGreaterThan(30000)
  })

  it('fails naming the harness and the site, not as a bare Playwright timeout', async () => {
    const page = {
      screenshot: async () => {
        throw new Error('page.screenshot: Timeout 30000ms exceeded.\n  at internal')
      },
    }
    await expect(capturePixels(page, 'campfire light contrast')).rejects.toThrow(
      /pixel probe "campfire light contrast".*verification harness allowed the capture 120 s/s,
    )
    await expect(capturePixels(page, 'campfire light contrast')).rejects.toThrow(/Timeout 30000ms exceeded/)
  })

  // The four-eyes review (06.08.2026) found the pinned constant guarded and the
  // per-site OVERRIDE not: a call site could still hand in Playwright's "no
  // deadline", which is the hang the budget exists to bound.
  it('refuses a per-site override that switches the deadline off', async () => {
    const calls = []
    await expect(capturePixels(fakePage(calls), 'TRAA mean luma', { timeout: 0 })).rejects.toThrow(
      /disables the deadline/,
    )
    await expect(capturePixels(fakePage(calls), 'TRAA mean luma', { timeout: -1 })).rejects.toThrow(
      /disables the deadline/,
    )
    expect(calls, 'no capture is taken with a disabled deadline').toHaveLength(0)
  })

  // A crash is not a slow machine. Retelling it as "the machine, not the product"
  // would send the reader after the wrong cause, so only a budget failure is retold.
  it('rethrows a non-timeout failure untouched, call log and all', async () => {
    const crash = new Error('page.screenshot: Target page, context or browser has been closed\n  call log:\n  - x')
    const page = {
      screenshot: async () => {
        throw crash
      },
    }
    await expect(capturePixels(page, 'campfire light contrast')).rejects.toBe(crash)
  })
})

// THE GATE: no verify script may write a frame that declared no subject. Runs in
// the ordinary unit layer, so every regression run enforces it without any hook
// wiring — the same shape as the fixed-wait ratchet next door.
describe('the real verify suites', () => {
  const dir = resolve(process.cwd(), 'scripts/verify')
  // The shutter performs the write, and the core states the pattern it looks
  // for — scanning either would count the mechanism as a violation of itself.
  const SELF = new Set(['frameSubject.mjs', 'frameSubject-core.mjs'])

  const suites = () => readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs') && !SELF.has(f))

  it('declare a subject for every frame they write', () => {
    const findings = []
    for (const f of suites()) {
      const count = findRawFrames(readFileSync(resolve(dir, f), 'utf8'))
      if (count) findings.push({ file: f, count })
    }
    expect(findings, `\n${formatRawFrameFindings(findings)}\n`).toEqual([])
  })

  // The other half of the same rule (point 492): no capture in the harness — a
  // written frame or a measured one — carries an undeclared deadline.
  it('take every pixel probe through the harness capture budget', () => {
    const findings = []
    for (const f of suites()) {
      const count = findUnbudgetedCaptures(readFileSync(resolve(dir, f), 'utf8'))
      if (count) findings.push({ file: f, count })
    }
    expect(findings, `\n${formatUnbudgetedCaptureFindings(findings)}\n`).toEqual([])
  })
})

// The world-unit constant is duplicated into this Node-side module because the
// verify scripts cannot import the TS source. Pin it against that source, or a
// silent divergence would aim every world subject at the wrong spot.
describe('UNITS_PER_DEGREE', () => {
  it('matches src/world/geo.ts', () => {
    const geo = readFileSync(resolve(process.cwd(), 'src/world/geo.ts'), 'utf8')
    const m = /export const UNITS_PER_DEGREE\s*=\s*(\d+(?:\.\d+)?)/.exec(geo)
    expect(m, 'UNITS_PER_DEGREE not found in src/world/geo.ts').toBeTruthy()
    expect(Number(m[1])).toBe(UNITS_PER_DEGREE)
  })
})


describe('a live action at the shutter', () => {
  it('starts after scene readiness and immediately before capture', async () => {
    const calls = []
    await captureFrame(fakePage(calls), 'out/', '150-artefact-chiefs-answer', {
      local: { x: 1, z: 2 }, label: 'the drummer answering beside the chief',
    }, { beforeCapture: async () => calls.push({ via: 'live-action' }) })
    expect(calls.map((c) => c.via)).toEqual(['scene-sample', 'live-action', 'subject-read', 'page', 'capture-sample'])
  })

  it('writes no frame if the live state refuses the shutter', async () => {
    const calls = []
    await expect(captureFrame(fakePage(calls), 'out/', '150-artefact-chiefs-answer', {
      local: { x: 1, z: 2 }, label: 'the drummer answering beside the chief',
    }, { beforeCapture: async () => { throw new Error('drumPerformance has ended') } })).rejects.toThrow(/drumPerformance/)
    expect(calls.some((c) => c.via === 'page')).toBe(false)
  })
})

// A MISS FAILS ITS CHECK AND LETS THE SUITE FINISH (point 1145). The shutter used
// to throw, which killed the node process and turned one mis-aimed frame into a
// crashed run that covered no backend.
describe('a frame-subject miss is a failing check, not a crash', () => {
  const realExit = process.exit
  const realExitCode = process.exitCode
  afterEach(() => {
    for (const { frame } of refusedFrames()) expectRefusal(frame)
    process.exit = realExit
    process.exitCode = realExitCode
  })

  /** The `72-water-victoria-falls` shape: the wait expires and the report says
   *  the subject projected off the left and bottom edge, camera still moving. */
  const missingPage = (calls) => ({
    evaluate: async () => ({
      ok: false, available: true, mode: 'travel', placeId: null,
      ndc: { x: -4.26, y: -3.7, z: 0.99 }, onScreen: false, settled: false, player: { x: 300, z: 140 },
    }),
    waitForFunction: async () => { throw new Error('Timeout 15000ms exceeded.') },
    screenshot: async (options) => { calls.push({ via: 'page', options }); return Buffer.alloc(0) },
  })

  it('returns null, prints the FAIL line, writes nothing and marks the run red', async () => {
    const calls = []
    const lines = []
    const log = vi.spyOn(console, 'log').mockImplementation((line) => lines.push(String(line)))
    process.exit = vi.fn()
    let result
    try {
      result = await captureFrame(missingPage(calls), 'out/', '72-water-victoria-falls', {
        world: { lat: -17.92, lon: 25.85 },
        label: 'Victoria Falls',
      })
    } finally {
      log.mockRestore()
    }
    expect(result).toBeNull()
    expect(calls).toEqual([])
    expect(lines.join('\n')).toMatch(/^FAIL {2}frame 72-water-victoria-falls — its subject is not in the rendered picture: off the left and bottom edge/m)
    expect(lines.join('\n')).toMatch(/the camera had NOT settled/)
    expect(refusedFrames().map((r) => r.frame)).toEqual(['72-water-victoria-falls'])
    expect(process.exitCode).toBe(1)
  })

  it('keeps a suite that ends with process.exit(0) from reporting the refused frame green', async () => {
    const exit = vi.fn()
    process.exit = exit
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await captureFrame(missingPage([]), 'out/', '11-worldmodel-khartoum-confluence', {
        world: { lat: 15.6, lon: 32.6 },
        label: 'the Nile confluence at Khartoum',
      })
    } finally {
      log.mockRestore()
    }
    process.exit(0)
    process.exit('0')
    process.exit(null)
    process.exit(3)
    expect(exit.mock.calls).toEqual([[1], [1], [1], [3]])
  })

  it('lets a self-test take back the refusal it provoked, and the run is clean again', async () => {
    process.exit = vi.fn()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await captureFrame(missingPage([]), 'out/', '999-frame-subject-selftest', {
        world: { lat: -0.8, lon: 33 },
        label: 'Lake Victoria',
      })
    } finally {
      log.mockRestore()
    }
    expect(expectRefusal('999-frame-subject-selftest')).toMatch(/not in the rendered picture/)
    expect(expectRefusal('999-frame-subject-selftest')).toBeNull()
    expect(refusedFrames()).toEqual([])
    expect(process.exitCode).toBe(0)
  })
})

describe('standing beside a river subject (point 1145)', () => {
  it('tries the subject first, then rings outward to 0.3 degrees', () => {
    const c = standCandidates(-17.92, 25.85)
    expect(c[0]).toEqual([-17.92, 25.85])
    expect(c.length).toBe(1 + 15 * 16)
    const dist = ([a, o]) => Math.hypot(a + 17.92, o - 25.85)
    expect(dist(c[1])).toBeCloseTo(0.02, 6)
    expect(dist(c[c.length - 1])).toBeCloseTo(0.3, 6)
    for (let i = 2; i < c.length; i++) expect(dist(c[i])).toBeGreaterThanOrEqual(dist(c[i - 1]) - 1e-9)
  })

  it('returns the still candidate the page chose', async () => {
    const page = { evaluate: async () => 17 }
    expect(await jumpBeside(page, -17.92, 25.85, '72-water-victoria-falls')).toEqual(standCandidates(-17.92, 25.85)[17])
  })

  it('refuses with a FAIL line instead of standing in the current when nothing is still', async () => {
    const lines = []
    const log = vi.spyOn(console, 'log').mockImplementation((line) => lines.push(String(line)))
    let stand
    try {
      stand = await jumpBeside({ evaluate: async () => -1 }, 15.6, 32.6, '11-worldmodel-khartoum-confluence')
    } finally {
      log.mockRestore()
    }
    expect(stand).toBeNull()
    expect(lines.join('\n')).toMatch(/^FAIL {2}frame 11-worldmodel-khartoum-confluence — no stand clear of the current/m)
    // The refusal reddens the run like a mis-aimed frame; otherwise a green run hides it.
    expect(process.exitCode).toBe(1)
    expect(expectRefusal('11-worldmodel-khartoum-confluence')).toMatch(/no stand clear of the current/)
  })
})
