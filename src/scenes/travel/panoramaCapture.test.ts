import { describe, expect, it, vi } from 'vitest'
import type * as THREE from 'three/webgpu'
import { captureTargets } from './panoramaCapture'

function fakeRenderer() {
  return {
    getRenderTarget: vi.fn(() => null),
    setRenderTarget: vi.fn(),
    getClearAlpha: vi.fn(() => 1),
    setClearAlpha: vi.fn(),
    clear: vi.fn(),
  } as unknown as THREE.WebGPURenderer
}

describe('panorama capture targets (point 548a)', () => {
  it('reuses the targets for the same renderer', () => {
    const r = fakeRenderer()
    expect(captureTargets(r)).toBe(captureTargets(r))
    expect((r.clear as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1)
  })

  it('re-initialises the band when the renderer is recreated', () => {
    const a = fakeRenderer()
    const first = captureTargets(a)
    const b = fakeRenderer()
    const second = captureTargets(b)
    expect(second).not.toBe(first)
    expect(second.owner).toBe(b)
    // The new renderer ran its own clearing pass, so its first copy has a texture.
    expect((b.clear as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1)
  })
})
