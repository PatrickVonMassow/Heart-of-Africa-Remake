// The hold-Ctrl label layer (design.md §17.8), in both perspectives.
//
// It mounts only while the key is down: an idle frame runs one boolean
// subscription and nothing else — no traversal, no projection, no DOM. While it
// is up it refreshes ten times a second rather than every frame; the labels
// ride their subjects closely enough for a reading aid, and a per-frame React
// pass over a herd would cost more than the picture gains.
//
// It reuses the map/region label machinery (drei's <Html> and the `map-label`
// class) rather than inventing a second one, so the labels layer with the rest
// of the in-scene text under §17.4. What it does NOT take from them is their
// distance scaling: a place name may swell as the camera nears it, but a
// reading aid that did so filled half the bird's-eye frame with one word (the
// first probe frame). These stay one small size, whatever the distance.
//
// The roster refreshes at 10 Hz. Box placement runs after projection on
// every rendered frame, so camera motion and a newly committed portal cannot
// carry a previous placement into a different set of screen rectangles.

import { useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { usePlaceFrame } from '../systems/placeFrame'
import { Html } from '@react-three/drei'
import { balance } from '../config/balance'
import { useStrings } from '../i18n'
import { actorLabelText, nearestActors, qualifiesAsActor } from '../systems/actorLabels'
import { declutterProjectedLabels } from '../render/labelPlacement'
import { useCtrlHeld } from '../ui/ctrlHold'
import { collectActors, pushMarkedActors, type LabelledActor } from './actorLabelSource'
import { pointOnScreen } from './travel/frameVisibility'

/** How often the labels re-read the scene while the key is held (seconds). */
const REFRESH_SECONDS = 0.1

interface DrawnLabel {
  key: string
  /** What it is, for the dev hook — the picture shows only the text. */
  kind: string
  text: string
  x: number
  y: number
  z: number
  depth: number
}

function ActorLabelLayer() {
  const strings = useStrings()
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const canvas = useThree((s) => s.gl.domElement)
  const [labels, setLabels] = useState<DrawnLabel[]>([])
  const scratch = useRef<LabelledActor[]>([])
  const onScreen = useRef<LabelledActor[]>([])
  // Past the interval at the first frame, so the labels appear on the key press
  // rather than a tenth of a second later.
  const since = useRef(REFRESH_SECONDS)

  usePlaceFrame('labels', (_, dt) => {
    since.current += dt
    if (since.current < REFRESH_SECONDS) return
    since.current = 0
    const found = collectActors(scratch.current)
    // The registered sources cover what is drawn from a list (the herds, the
    // vultures); the marked objects cover what is drawn as its own node — an
    // inhabitant, a goat, a pitched camp.
    pushMarkedActors(scene, found)
    const visible = onScreen.current
    visible.length = 0
    for (const actor of found) {
      // Only what ACTS, and only what is really in the picture: the projection
      // through the live camera, never a radius (point 172).
      if (!qualifiesAsActor(actor)) continue
      if (!pointOnScreen(camera, actor.x, actor.y, actor.z)) continue
      visible.push(actor)
    }
    const kept = nearestActors(visible, camera.position, balance.labelOverlay.maxLabels)
    setLabels(kept.map((actor, index) => ({
      // Stable slots avoid remounting portals when distance order changes.
      key: String(index),
      kind: actor.kind,
      text: actorLabelText(strings, actor),
      x: actor.x,
      y: actor.y,
      z: actor.z,
      depth: Math.hypot(actor.x - camera.position.x, actor.y - camera.position.y, actor.z - camera.position.z),
    })))
  })

  useEffect(() => {
    const root = canvas.closest<HTMLElement>('.game-root')
    if (root) return declutterProjectedLabels(root)
  }, [canvas])

  // Dev hook for the headless verification (CLAUDE.md §7.2): what stands right
  // now, WITH the world point each label claims — so a check can project it
  // through the live camera instead of trusting the picture's word for it. It
  // exists only while the layer does, which is itself the release assertion.
  const drawn = useRef(labels)
  drawn.current = labels
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__actorLabels = () => {
      const cards = canvas.closest('.game-root')?.querySelectorAll<HTMLElement>(
        '.projected-label:not([data-label-occluded]) .actor-label',
      )
      return Array.from(cards ?? [], (card) => drawn.current[Number(card.dataset.actorLabelSlot)])
        .filter((label) => label !== undefined)
        .map(({ kind, text, x, y, z }) => ({ kind, text, x, y, z }))
    }
    // The set BEFORE the predicate and the projection (point 600): a missing
    // label has two very different causes — the subject was never collected
    // (its scene draws it outside every registered source), or it was collected
    // and then excluded (concealed, a map point, off screen). Only the raw set
    // tells the two apart, and the first hold in real play turned on exactly
    // that question. Freshly collected on call, not the refresh's leftovers.
    w.__actorCandidates = () => {
      const all = collectActors([])
      pushMarkedActors(scene, all)
      return all
    }
    return () => {
      delete w.__actorLabels
      delete w.__actorCandidates
    }
  }, [canvas, scene])

  return (
    <>
      {labels.map((label) => (
        <Html key={label.key} wrapperClass="projected-label" center position={[label.x, label.y, label.z]}>
          <div className="map-label actor-label" data-actor-label-slot={label.key} data-actor-label-depth={label.depth}>
            {label.text}
          </div>
        </Html>
      ))}
    </>
  )
}

/**
 * Mounts the layer while Ctrl is held and unmounts it on release — including
 * the release that never arrived because the window went away (see ctrlHold).
 */
export function ActorLabels() {
  return useCtrlHeld() ? <ActorLabelLayer /> : null
}
