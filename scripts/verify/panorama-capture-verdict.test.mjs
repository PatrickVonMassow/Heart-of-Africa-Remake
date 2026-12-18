import { describe, expect, it } from 'vitest'
import { compassVerdict, leaveCaptureVerdict, nileVerdict } from './panorama-capture-verdict.mjs'

describe('leave-capture verdict', () => {
  it('fails an all-transparent capture as EMPTY, not as a threshold miss', () => {
    const v = leaveCaptureVerdict({ frac: 0, opaqueAny: 0 })
    expect(v.ok).toBe(false)
    expect(v.detail).toMatch(/^EMPTY capture/)
    expect(v.detail).toContain('bottom-quarter opaque 0.000')
  })
  it('fails a missing capture', () => {
    expect(leaveCaptureVerdict(null)).toEqual({ ok: false, detail: 'no maasai capture' })
  })
  it('fails a terrainless band that still holds sky-line landmarks', () => {
    const v = leaveCaptureVerdict({ frac: 0.1, opaqueAny: 0.05 })
    expect(v.ok).toBe(false)
    expect(v.detail).not.toMatch(/EMPTY/)
  })
  it('passes a band whose bottom quarter is ground', () => {
    expect(leaveCaptureVerdict({ frac: 1, opaqueAny: 0.6 }).ok).toBe(true)
  })
})

describe('compass verdict', () => {
  it('passes the measured west-only reading', () => {
    expect(compassVerdict(34418, 0).ok).toBe(true)
  })
  it('fails a deliberately inverted band (probe shows east)', () => {
    const v = compassVerdict(0, 34418)
    expect(v.ok).toBe(false)
    expect(v.detail).toMatch(/^INVERTED/)
  })
  it('fails a blank band as EMPTY', () => {
    const v = compassVerdict(0, 0)
    expect(v.ok).toBe(false)
    expect(v.detail).toMatch(/^EMPTY/)
  })
  it('fails a probe that shows on both sides', () => {
    expect(compassVerdict(5000, 4000).ok).toBe(false)
  })
})

describe('Nile water verdict (point 1502)', () => {
  it('passes the lowest recorded real capture with margin', () => {
    expect(nileVerdict([0.001, 0, 0.0002, 0.0016]).ok).toBe(true)
  })
  it('passes a typical capture', () => {
    expect(nileVerdict([0.0054, 0, 0.0011, 0.0016]).ok).toBe(true)
  })
  it('fails the all-zero signature by name', () => {
    const v = nileVerdict([0, 0, 0, 0])
    expect(v.ok).toBe(false)
    expect(v.detail).toMatch(/^NO WATER/)
  })
  it('fails a missing capture', () => {
    expect(nileVerdict(null).ok).toBe(false)
  })
})
