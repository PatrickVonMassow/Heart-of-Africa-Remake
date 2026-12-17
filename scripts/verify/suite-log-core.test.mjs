import { describe, expect, it } from 'vitest'
import { DEFAULT_FAIL_TAIL, failTailLength, failureEcho, logPathLine, runStamp, suiteLogPath } from './suite-log-core.mjs'

describe('suite evidence log shaping (point 460)', () => {
  it('the failure tail defaults to 12 and is calibratable through VERIFY_FAIL_TAIL', () => {
    expect(DEFAULT_FAIL_TAIL).toBe(12)
    expect(failTailLength({})).toBe(12)
    expect(failTailLength({ VERIFY_FAIL_TAIL: '40' })).toBe(40)
    expect(failTailLength({ VERIFY_FAIL_TAIL: '0' })).toBe(0)
    expect(failTailLength({ VERIFY_FAIL_TAIL: 'many' })).toBe(12)
    expect(failTailLength({ VERIFY_FAIL_TAIL: '-3' })).toBe(12)
  })
  it('names the log local/verify-logs/<run-stamp>/<suite>-<backend>.log', () => {
    const stamp = runStamp(new Date('2026-12-17T01:22:33.456Z'))
    expect(stamp).toBe('2026-12-17T01-22-33Z')
    expect(suiteLogPath('/r', stamp, 'polish', 'webgpu')).toBe('/r/local/verify-logs/2026-12-17T01-22-33Z/polish-webgpu.log')
    expect(logPathLine('/r/x.log')).toBe('      log: /r/x.log')
  })
  it('a green suite echoes nothing beyond its verdict', () => {
    expect(failureEcho('PASS  a\nnoise', true)).toEqual([])
  })
  it('a red suite echoes its FAIL/ERR lines and the last N non-blank lines', () => {
    const out = ['a', 'FAIL  broken check', '', 'ERR: boom', 'b', 'c'].join('\n')
    expect(failureEcho(out, false, 2)).toEqual([
      '      FAIL  broken check', '      ERR: boom', '      | b', '      | c',
    ])
    expect(failureEcho(out, false, 0)).toEqual(['      FAIL  broken check', '      ERR: boom'])
  })
})
