import { afterEach, describe, expect, it, vi } from 'vitest'
import { probeWebglRendererName, startProbeName } from './backendInfo'

describe('startProbeName (point 1562)', () => {
  it('probes on WebGPU when the WebGL renderer can change the quality pick', () => {
    expect(startProbeName({ backend: 'webgpu', adapter: 'amd rdna-2' }, 1.75, () => 'AMD Radeon(TM) RX 6800')).toBe('AMD Radeon(TM) RX 6800')
  })

  it.each([
    ['webgl2', 'amd rdna-2', 1.75],
    ['webgpu', 'amd rdna-2', 1],
    ['webgpu', 'amd rdna-2 Radeon RX 6800', 1.75],
    ['webgpu', 'nvidia lovelace', 2],
    ['webgpu', 'intel gen-8', 2],
    ['webgpu', 'unknown', 2],
  ])('skips the probe on %s for %s at DPR %s', (backend, adapter, dpr) => {
    const probe = vi.fn(() => 'x')
    expect(startProbeName({ backend, adapter }, dpr, probe)).toBe('')
    expect(probe).not.toHaveBeenCalled()
  })
})

describe('probeWebglRendererName (point 1562)', () => {
  afterEach(() => vi.restoreAllMocks())

  function fakeContext(opts: { debug: boolean; throwOnRead?: boolean }) {
    const loseContext = vi.fn()
    const gl = {
      getExtension: (name: string) => {
        if (name === 'WEBGL_lose_context') return { loseContext }
        if (name === 'WEBGL_debug_renderer_info') return opts.debug ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null
        throw new Error(`unexpected extension ${name}`)
      },
      getParameter: (pname: number) => {
        if (opts.throwOnRead) throw new Error('refused')
        return pname === 0x9246 ? 'AMD Radeon(TM) Graphics' : 'WebKit WebGL'
      },
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
      type === 'webgl2' ? gl : null) as never)
    return loseContext
  }

  it('reads the unmasked name and releases the context', () => {
    const lose = fakeContext({ debug: true })
    expect(probeWebglRendererName()).toBe('AMD Radeon(TM) Graphics')
    expect(lose).toHaveBeenCalledOnce()
  })

  it('returns empty for a masked name and still releases the context', () => {
    const lose = fakeContext({ debug: false })
    expect(probeWebglRendererName()).toBe('')
    expect(lose).toHaveBeenCalledOnce()
  })

  it('returns empty when a read throws and still releases the context', () => {
    const lose = fakeContext({ debug: true, throwOnRead: true })
    expect(probeWebglRendererName()).toBe('')
    expect(lose).toHaveBeenCalledOnce()
  })

  it('returns empty without WebGL 2', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(probeWebglRendererName()).toBe('')
  })
})
