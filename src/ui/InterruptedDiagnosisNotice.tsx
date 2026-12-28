import { useCallback, useEffect, useRef, useState } from 'react'
import { useStrings } from '../i18n'
import { useUi } from '../state/ui'
import { DIAGNOSIS_RELEASED, discardDiagnosis, interruptedDiagnosis, stillInterrupted, type DiagnosisCheckpoint } from '../systems/diagnosisCheckpoint'
import { resumeInterruptedDiagnosis } from '../systems/startBenchmark'

/** Reports a preset diagnosis that an earlier page load left unfinished. The
 *  game starts normally; only the player's click resumes or ends the run. */
export function InterruptedDiagnosisNotice() {
  const t = useStrings()
  const [shown, setShown] = useState<DiagnosisCheckpoint | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const [failed, setFailed] = useState(false)
  const unmounted = useRef(false)
  const busy = useUi((s) => s.benchProgress !== null || s.benchReport !== null || s.diagnosisPicker)

  const look = useCallback(async () => {
    const checkpoint = await interruptedDiagnosis()
    if (!checkpoint || unmounted.current || useUi.getState().benchProgress?.diagnosis) return
    setShown(checkpoint)
    setFailed(false)
  }, [])

  useEffect(() => {
    unmounted.current = false
    const lookAgain = () => void look()
    lookAgain()
    window.addEventListener(DIAGNOSIS_RELEASED, lookAgain)
    // A new diagnosis replaces the stored run this notice is about, unless it
    // ends before it saved anything.
    const unsubscribe = useUi.subscribe((s, before) => {
      if (s.benchProgress?.diagnosis) setShown(null)
      else if (before.benchProgress?.diagnosis) lookAgain()
    })
    return () => {
      unmounted.current = true
      window.removeEventListener(DIAGNOSIS_RELEASED, lookAgain)
      unsubscribe()
    }
  }, [look])

  if (!shown || busy) return null
  const resume = () => {
    setShown(null)
    // Another run may have taken the place of the one shown.
    void resumeInterruptedDiagnosis(shown, () => unmounted.current).then(look)
  }
  // The notice stays until the end of the run is saved, so a failure can be retried.
  const discard = async () => {
    setDiscarding(true)
    const checkpoint = await stillInterrupted(shown)
    const done = !checkpoint || await discardDiagnosis(checkpoint)
    if (unmounted.current) return
    setDiscarding(false)
    setFailed(!done)
    if (!done) return
    setShown(null)
    void look()
  }
  return (
    <div className="renderer-warning diagnosis-interrupted" role="status">
      <span>{failed ? t.benchmark.diagnosisInterrupted.discardFailed : t.benchmark.diagnosisInterrupted.text}</span>
      <button onClick={resume} disabled={discarding}>{t.benchmark.diagnosisInterrupted.resume}</button>
      <button onClick={() => void discard()} disabled={discarding}>{t.benchmark.diagnosisInterrupted.discard}</button>
    </div>
  )
}
