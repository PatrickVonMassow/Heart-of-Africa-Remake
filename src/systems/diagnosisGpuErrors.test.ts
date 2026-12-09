import { describe, expect, it, vi } from 'vitest'
import { captureDiagnosisGpuErrors } from './diagnosisGpuErrors'

describe('diagnosis WebGPU validation capture', () => {
  it('records scope validation and rejected pipelines, and restores the device methods', async () => {
    const device = {
      pushErrorScope: vi.fn(),
      popErrorScope: vi.fn(async () => ({ message: 'invalid shader' })),
      createRenderPipelineAsync: vi.fn(async () => { throw new Error('pipeline compilation failed') }),
    }
    const original = device.createRenderPipelineAsync
    const capture = captureDiagnosisGpuErrors(device as unknown as GPUDevice)
    await expect(device.createRenderPipelineAsync()).rejects.toThrow('pipeline compilation failed')
    expect(device.pushErrorScope).toHaveBeenCalledWith('validation')
    expect(device.popErrorScope).toHaveBeenCalledOnce()
    expect((await capture.finish())?.message).toContain('invalid shader')
    expect(capture.failure()?.message).toContain('pipeline compilation failed')
    expect(device.createRenderPipelineAsync).toBe(original)
  })
})
