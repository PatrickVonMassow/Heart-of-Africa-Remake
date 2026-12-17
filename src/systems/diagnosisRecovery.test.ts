import { describe, expect, it } from 'vitest'
import {
  beginDiagnosisJob, diagnosisJobPending, diagnosisVisibility, finishDiagnosisJob, newDiagnosisRecovery,
  recoverDiagnosisJob, type DiagnosisJob,
} from './diagnosisRecovery'

const first: DiagnosisJob = { preset: 'low', phase: 'savanna-standing', probe: 'hide-sea', pass: 1, retry: false }
const next = { ...first, probe: 'hide-sky' }
const retry = { ...first, retry: true }

describe('diagnosis recovery', () => {
  it.each(['stalled', 'errored', 'device-loss'] as const)('continues after %s and offers one retry', (status) => {
    const state = newDiagnosisRecovery()
    beginDiagnosisJob(state, first)
    state.current!.stage = 'sample'
    finishDiagnosisJob(state, status, 'failure', 3)
    expect(diagnosisJobPending(state, first)).toBe(false)
    expect(diagnosisJobPending(state, next)).toBe(true)
    expect(diagnosisJobPending(state, retry)).toBe(true)
    beginDiagnosisJob(state, retry)
    finishDiagnosisJob(state, status, 'second failure')
    expect(diagnosisJobPending(state, retry)).toBe(false)
    expect(state.attempts[0]).toMatchObject({ stage: 'sample', frame: 3, status })
  })

  it('resumes an interrupted probe once and skips it after a second page death', () => {
    const state = newDiagnosisRecovery()
    beginDiagnosisJob(state, first)
    const reloaded = JSON.parse(JSON.stringify(state)) as typeof state
    recoverDiagnosisJob(reloaded)
    expect(diagnosisJobPending(reloaded, first)).toBe(true)
    beginDiagnosisJob(reloaded, first)
    recoverDiagnosisJob(reloaded)
    expect(diagnosisJobPending(reloaded, first)).toBe(false)
    expect(diagnosisJobPending(reloaded, retry)).toBe(false)
    expect(diagnosisJobPending(reloaded, next)).toBe(true)
    expect(reloaded.attempts.map(({ status }) => status)).toEqual(['page-died', 'page-died', 'skipped'])
  })

  it('preserves a completed pass when the same lever loses the device twice on its other pass', () => {
    const state = newDiagnosisRecovery()
    beginDiagnosisJob(state, first)
    finishDiagnosisJob(state, 'measured')
    const second = { ...first, pass: 2 }
    beginDiagnosisJob(state, second)
    finishDiagnosisJob(state, 'device-loss')
    beginDiagnosisJob(state, { ...second, retry: true })
    finishDiagnosisJob(state, 'device-loss')
    expect(diagnosisJobPending(state, first)).toBe(false)
    expect(diagnosisJobPending(state, second)).toBe(false)
    expect(state.attempts.at(-1)).toMatchObject({ status: 'skipped', pass: 2 })
    expect(state.attempts.filter(({ pass }) => pass === 1)).toMatchObject([{ status: 'measured' }])
  })

  it('keys every attempt, retry and device-loss count by its preset', () => {
    const state = newDiagnosisRecovery(['low', 'medium'])
    const medium = { ...first, preset: 'medium' as const }
    beginDiagnosisJob(state, first)
    finishDiagnosisJob(state, 'measured')
    expect(diagnosisJobPending(state, first)).toBe(false)
    expect(diagnosisJobPending(state, medium)).toBe(true)
    for (const job of [first, { ...first, pass: 2 }]) {
      beginDiagnosisJob(state, { ...job, preset: 'low' })
      finishDiagnosisJob(state, 'device-loss')
    }
    expect(diagnosisJobPending(state, medium)).toBe(true)
    expect(diagnosisJobPending(state, { ...medium, retry: true })).toBe(false)
  })

  it('freezes the watchdog clock while hidden and reports the pause on return', () => {
    let now = 100
    const doc = Object.assign(new EventTarget(), { hidden: false })
    const pauses: number[] = []
    const visibility = diagnosisVisibility(doc, () => now, (ms) => pauses.push(ms))
    doc.hidden = true
    doc.dispatchEvent(new Event('visibilitychange'))
    now += 180_000
    expect(visibility.activeNow()).toBe(100)
    doc.hidden = false
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(visibility.activeNow()).toBe(100)
    expect(pauses).toEqual([180_000])
    visibility.stop()
  })
})
