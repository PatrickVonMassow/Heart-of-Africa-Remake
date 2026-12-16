import { expect, it, vi } from 'vitest'
import { beginDiagnosisMedia, diagnosisMediaName } from './diagnosisMedia'

it('copies a live frame synchronously and encodes the detached canvas only after the shutter', async () => {
  const source = document.createElement('canvas')
  const calls: string[] = []
  const drawImage = vi.fn(() => { calls.push('copy') })
  const blob = new Blob(['frame'], { type: 'image/png' })
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    calls.push('encode')
    callback(blob)
  })
  try {
    const capture = beginDiagnosisMedia(source, 'still')
    capture.frame()
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0)
    expect(toBlob).not.toHaveBeenCalled()
    await expect(capture.finish()).resolves.toBe(blob)
    expect(calls).toEqual(['copy', 'encode'])
  } finally {
    getContext.mockRestore()
    toBlob.mockRestore()
  }
})

it('keys media by preset, phase and probe without the measurement pass', () => {
  const job = { preset: 'high', phase: 'savanna-driving', probe: 'traa' } as const
  expect(diagnosisMediaName(job, 'clip')).toBe('high/savanna-driving/traa.webm')
  expect(diagnosisMediaName({ ...job, preset: 'medium' }, 'still')).toBe('medium/savanna-driving/traa.png')
})
