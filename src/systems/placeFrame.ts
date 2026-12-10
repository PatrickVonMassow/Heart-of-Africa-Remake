// Frame callbacks of the walkable settlement, booked per game system for the
// Shift+F8 Cairo split (item B2) and steerable by its CPU probes (item B3):
// a behaviour interval above 1 steps behaviour every Nth frame with the
// summed delta, and `labelsOff` skips the label callbacks.

import { useRef } from 'react'
import { useFrame, type RenderCallback } from '@react-three/fiber'
import { timedFrame, type FrameSystem } from './longFrame'

export type PlaceFrameSystem = Extract<FrameSystem, 'place-figures' | 'place-behaviour' | 'place-player' | 'place-settlement' | 'labels'>

export interface PlaceFrameOverrides {
  behaviourInterval: number
  labelsOff: boolean
}

const DEFAULTS: PlaceFrameOverrides = { behaviourInterval: 1, labelsOff: false }
let overrides: PlaceFrameOverrides = DEFAULTS

/** Set by a diagnosis probe for its own frames only; `null` restores play. */
export function setPlaceFrameOverrides(next: Partial<PlaceFrameOverrides> | null): void {
  overrides = next ? { ...DEFAULTS, ...next } : DEFAULTS
}

export interface PlaceFrameState {
  frames: number
  delta: number
}

/** Whether a callback runs this frame, and with which delta. Pure apart from `state`. */
export function placeFrameStep(system: PlaceFrameSystem, delta: number, state: PlaceFrameState,
  current: PlaceFrameOverrides = overrides): number | null {
  if (system === 'labels' && current.labelsOff) return null
  const interval = system === 'place-behaviour' ? Math.max(1, Math.round(current.behaviourInterval)) : 1
  if (interval === 1) {
    state.frames = 0
    state.delta = 0
    return delta
  }
  state.delta += delta
  if (++state.frames % interval !== 0) return null
  const summed = state.delta
  state.delta = 0
  return summed
}

/** `useFrame` booked as `system` work and stepped through `placeFrameStep`. */
export function usePlaceFrame(system: PlaceFrameSystem, callback: RenderCallback, renderPriority?: number): null {
  const state = useRef<PlaceFrameState>({ frames: 0, delta: 0 })
  return useFrame(timedFrame(system, (root, delta, frame) => {
    const step = placeFrameStep(system, delta, state.current)
    if (step !== null) callback(root, step, frame)
  }), renderPriority)
}
