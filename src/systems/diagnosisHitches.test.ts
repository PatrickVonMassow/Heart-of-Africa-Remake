import { RenderTarget } from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { captureDiagnosisHitches, classifyDiagnosisGap } from './diagnosisHitches'
import type { DiagnosisGap } from './lowDiagnosis'

describe('diagnosis hitch attribution', () => {
  it('classifies dominant CPU and GPU work, presentation, and missing signals', () => {
    expect(classifyDiagnosisGap(600, { cpuMs: 400, gpuMs: 20, loaf: [] }).cause).toBe('cpu')
    expect(classifyDiagnosisGap(600, { cpuMs: 20, gpuMs: 400, loaf: [] }).cause).toBe('gpu')
    expect(classifyDiagnosisGap(600, { cpuMs: 20, gpuMs: 20, loaf: [] }).cause).toBe('presentation')
    expect(classifyDiagnosisGap(600, { cpuMs: 20, gpuMs: null, loaf: null })).toMatchObject({
      cause: 'indeterminate', reason: 'Missing per-frame GPU timestamp, Long Animation Frame API',
    })
  })

  it('joins GPU timing to the frame preceding the gap and restores the render hooks', () => {
    const target = new RenderTarget(10, 10)
    const setSize = target.setSize
    const backend = { createRenderPipeline: vi.fn() }
    const originalCompile = backend.createRenderPipeline
    const gaps: DiagnosisGap[] = []
    const capture = captureDiagnosisHitches({ backend }, (gap) => gaps.push(gap) > 0)
    const position = { phase: 'savanna-standing', probe: 'dpr-0.7', stage: 'sample' } as const
    try {
      target.setSize(20, 10)
      backend.createRenderPipeline()
      capture.observe(position, 0, 0, { at: 100, end: 115, cpuMs: 15, rendererFrame: 3 })
      capture.observe(position, 1, 700, { at: 800, end: 815, cpuMs: 15, rendererFrame: 4 })
      capture.reconcile((frame) => frame === 3 ? 600 : null)
      expect(gaps).toMatchObject([{
        ms: 700, cpuMs: 15, gpuMs: 600, resized: true, compiled: true, attribution: { cause: 'gpu' },
      }])
    } finally {
      capture.stop()
    }
    expect(target.setSize).toBe(setSize)
    expect(backend.createRenderPipeline).toBe(originalCompile)
  })
})
