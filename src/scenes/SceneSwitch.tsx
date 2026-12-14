import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { currentPlaceResidencyRun, currentPlaceVisit, subscribePlaceVisit } from '../state/placeVisit'
import { TravelScene } from './travel/TravelScene'
import { PlaceScene } from './place/PlaceScene'
import { FigureWarmupEnabled } from '../render/figureWarmup'
import { PlaceRenderScope } from './place/placeRenderScope'
import { PlaceVisitScope } from './place/placeVisitScope'
import { benchmarkSceneCommitted, benchmarkSceneRevision, subscribeBenchmarkScene } from '../state/benchmarkScene'

interface ResidentPlace {
  placeId: string
  seed: number
  detail: ReturnType<typeof useUi.getState>['detailLevel']
  visit: number
  day: number
  run: number
}

export function SceneSwitch() {
  const mode = useGame((s) => s.mode)
  const placeId = useGame((s) => s.placeId)
  const seed = useGame((s) => s.seed)
  const detail = useUi((s) => s.detailLevel)
  const visit = useSyncExternalStore(subscribePlaceVisit, currentPlaceVisit)
  const benchmarkScene = useSyncExternalStore(subscribeBenchmarkScene, benchmarkSceneRevision)
  const run = currentPlaceResidencyRun()
  const [resident, setResident] = useState<ResidentPlace | null>(null)
  const active = mode === 'place' && placeId !== null
  useLayoutEffect(() => { benchmarkSceneCommitted(benchmarkScene) }, [benchmarkScene])

  if (active) {
    if (!resident || resident.run !== run || resident.placeId !== placeId || resident.seed !== seed ||
      (resident.visit !== visit && resident.detail !== detail)) {
      setResident({ placeId, seed, detail, visit, run, day: useGame.getState().day })
    } else if (resident.visit !== visit || resident.detail !== detail) {
      // A settings change during a visit updates the live place. The slot now
      // represents the latest detail so an unchanged return still reuses it.
      setResident({ ...resident, visit, detail, day: resident.visit === visit ? resident.day : useGame.getState().day })
    }
  } else if (resident && (resident.seed !== seed || resident.detail !== detail)) {
    setResident(null)
  }

  return (
    <>
      {resident && (active || benchmarkScene === 0) && (
        <PlaceRenderScope active={active} key={JSON.stringify([resident.placeId, resident.seed, resident.run, benchmarkScene])}>
          <PlaceVisitScope.Provider value={{ active, visit: resident.visit, day: resident.day }}>
            <FigureWarmupEnabled.Provider value={true}>
              <PlaceScene placeId={resident.placeId} seed={resident.seed} />
            </FigureWarmupEnabled.Provider>
          </PlaceVisitScope.Provider>
        </PlaceRenderScope>
      )}
      {mode === 'travel' && <TravelScene key={benchmarkScene} />}
    </>
  )
}
