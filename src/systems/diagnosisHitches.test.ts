import { RenderTarget } from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { capDiagnosisGaps, captureDiagnosisHitches, classifyDiagnosisGap, retainDiagnosisGap } from './diagnosisHitches'
import { newDiagnosisRecovery } from './diagnosisRecovery'
import type { DiagnosisGap } from './presetDiagnosis'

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
    const capture = captureDiagnosisHitches({ backend }, (gap) => Boolean(gaps.push(gap)))
    const position = { preset: 'low', phase: 'savanna-standing', probe: 'dpr-0.7', stage: 'sample' } as const
    try {
      target.setSize(20, 10)
      backend.createRenderPipeline()
      capture.observe(position, 0, 0, { at: 100, cpuMs: 15, rendererFrame: 3 })
      capture.observe(position, 1, 700, { at: 800, cpuMs: 15, rendererFrame: 4 })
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

  it('records a canvas resize only when restoring renderer state changes its dimensions', () => {
    const canvas = { width: 100, height: 50 }
    let pixelRatio = 1
    const renderer = {
      domElement: canvas,
      setSize(width: number, height: number) {
        canvas.width = width * pixelRatio
        canvas.height = height * pixelRatio
      },
      setPixelRatio(ratio: number) {
        if (ratio === pixelRatio) return
        canvas.width *= ratio / pixelRatio
        canvas.height *= ratio / pixelRatio
        pixelRatio = ratio
      },
    }
    const gaps: DiagnosisGap[] = []
    const capture = captureDiagnosisHitches(renderer, (gap) => Boolean(gaps.push(gap)))
    const position = { preset: 'medium', phase: 'savanna-standing', probe: 'medium-baseline', stage: 'sample' } as const
    try {
      renderer.setPixelRatio(1)
      renderer.setSize(100, 50)
      capture.observe(position, 1, 0, { at: 100, cpuMs: 850, rendererFrame: 1 })
      capture.observe(position, 2, 860, { at: 960, cpuMs: 20, rendererFrame: 2 })
      renderer.setPixelRatio(2)
      capture.observe(position, 3, 700, { at: 1660, cpuMs: 20, rendererFrame: 3 })
      renderer.setSize(120, 60)
      capture.observe(position, 4, 800, { at: 2460, cpuMs: 20, rendererFrame: 4 })
      capture.reconcile(() => null)
      expect(gaps).toMatchObject([
        { resized: false, attribution: { cause: 'cpu' } },
        { resized: true },
        { resized: true },
      ])
    } finally {
      capture.stop()
    }
  })
})

it('limits hitch details to the longest gaps while counting all observed gaps across a resume', () => {
  const recovery = newDiagnosisRecovery()
  const position = { preset: 'low', phase: 'savanna-standing', probe: 'dpr-0.7', stage: 'sample' } as const
  recovery.gaps = Array.from({ length: 140 }, (_, frame) => ({ ...position, frame, ms: 501 + frame }))
  capDiagnosisGaps(recovery)
  expect(retainDiagnosisGap(recovery, { ...position, frame: 140, ms: 502 })).toBe(false)
  expect(retainDiagnosisGap(recovery, { ...position, frame: 141, ms: 10_000 })).toBe(true)
  expect(recovery.gapCount).toBe(142)
  expect(recovery.gaps).toHaveLength(128)
  expect(recovery.gaps[0].ms).toBe(514)
  expect(recovery.gaps.at(-1)?.ms).toBe(10_000)
})
