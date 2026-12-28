import { useEffect, useRef, useState } from 'react'
import { useStrings } from '../i18n'
import { useUi } from '../state/ui'
import { discardDiagnosis, interruptedDiagnosis } from '../systems/diagnosisCheckpoint'
import { resumeInterruptedDiagnosis } from '../systems/startBenchmark'

/** Reports a preset diagnosis that an earlier page load left unfinished. The
 *  game starts normally; only the player's click resumes or ends the run. */
export function InterruptedDiagnosisNotice() {
  const t = useStrings()
  const [open, setOpen] = useState(false)
  const unmounted = useRef(false)
  const busy = useUi((s) => s.benchProgress !== null || s.benchReport !== null || s.diagnosisPicker)

  useEffect(() => {
    unmounted.current = false
    void interruptedDiagnosis().then((checkpoint) => {
      if (checkpoint && !unmounted.current && !useUi.getState().benchProgress?.diagnosis) setOpen(true)
    })
    // A new diagnosis replaces the stored run this notice is about.
    const unsubscribe = useUi.subscribe((s) => { if (s.benchProgress?.diagnosis) setOpen(false) })
    return () => {
      unmounted.current = true
      unsubscribe()
    }
  }, [])

  if (!open || busy) return null
  const resume = () => {
    setOpen(false)
    void resumeInterruptedDiagnosis(() => unmounted.current)
  }
  const discard = () => {
    setOpen(false)
    void interruptedDiagnosis().then((checkpoint) => checkpoint && discardDiagnosis(checkpoint))
  }
  return (
    <div className="renderer-warning diagnosis-interrupted" role="status">
      <span>{t.benchmark.diagnosisInterrupted.text}</span>
      <button onClick={resume}>{t.benchmark.diagnosisInterrupted.resume}</button>
      <button onClick={discard}>{t.benchmark.diagnosisInterrupted.discard}</button>
    </div>
  )
}
