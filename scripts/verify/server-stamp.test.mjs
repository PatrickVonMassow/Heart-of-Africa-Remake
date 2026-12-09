// Point 574: a suite never guesses a server, and never photographs another checkout's.
import { describe, expect, it, vi } from 'vitest'
import { STAMP_PATH, checkServer, compareStamp, resolveBase, stampPayload, verifiedBase } from './server-stamp.mjs'

const HERE = '/repo/main'

describe('resolveBase', () => {
  it('refuses without BASE_URL and names the runner as the remedy', () => {
    const { base, refusal } = resolveBase({}, 'collision')
    expect(base).toBeUndefined()
    expect(refusal).toContain('node scripts/verify/run-all.mjs collision')
  })
  it('takes a supplied BASE_URL and normalises the trailing slash', () => {
    expect(resolveBase({ BASE_URL: 'http://127.0.0.1:41234' }).base).toBe('http://127.0.0.1:41234/')
  })
})

describe('compareStamp', () => {
  it('passes when the stamp names this checkout', () => {
    expect(compareStamp({ base: 'b', stamp: { checkout: HERE }, checkout: HERE })).toBeNull()
  })
  it('fails a server serving a different checkout', () => {
    const msg = compareStamp({ base: 'b', stamp: { checkout: '/repo/main/.claude/worktrees/old' }, checkout: HERE })
    expect(msg).toMatch(/not this checkout/)
  })
  it('fails a server that publishes no stamp', () => {
    expect(compareStamp({ base: 'b', stamp: null, checkout: HERE })).toMatch(/no checkout stamp/)
  })
  it('round-trips the payload the dev server publishes', () => {
    expect(compareStamp({ base: 'b', stamp: JSON.parse(stampPayload(HERE)), checkout: HERE })).toBeNull()
  })
})

describe('checkServer', () => {
  it('fetches the stamp path under the base', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ checkout: HERE }) }))
    expect(await checkServer({ base: 'http://x:1/', checkout: HERE, fetchImpl })).toBeNull()
    expect(fetchImpl).toHaveBeenCalledWith(`http://x:1/${STAMP_PATH}`)
  })
  it('reports a server that answers HTML instead of a stamp as stamp-less', async () => {
    const fetchImpl = async () => ({ ok: true, json: async () => JSON.parse('<!doctype html>') })
    expect(await checkServer({ base: 'http://x:1/', checkout: HERE, fetchImpl })).toMatch(/no checkout stamp/)
  })
  it('names an unreachable server', async () => {
    const fetchImpl = async () => {
      throw Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } })
    }
    expect(await checkServer({ base: 'http://x:1/', checkout: HERE, fetchImpl })).toMatch(/ECONNREFUSED/)
  })
})

describe('verifiedBase', () => {
  it('exits non-zero with the remedy instead of running when BASE_URL is unset', async () => {
    const exit = vi.fn()
    const log = vi.fn()
    expect(await verifiedBase({ env: {}, suite: 'enrichments', exit, log })).toBeNull()
    expect(exit).toHaveBeenCalledWith(2)
    expect(log.mock.calls[0][0]).toContain('run-all.mjs enrichments')
  })
  it('lets --section=list through without a server — it loads no page', async () => {
    const exit = vi.fn()
    expect(await verifiedBase({ env: {}, argv: ['node', 'collision.mjs', '--section=list'], exit, log: vi.fn() })).toBeNull()
    expect(exit).not.toHaveBeenCalled()
  })
})
