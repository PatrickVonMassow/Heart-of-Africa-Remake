// The hypothesis over the speaker's head, drawn (design.md §13.4, §17.4,
// docs/communication-poc-spec.md, work-order point 485).
//
// One label per speaking figure, riding on that figure's own object so it is
// unmistakably attached to it, and gone again after a moment unless the
// player is targeting it — speech never stands as permanent text (building
// and name labels are separate). What each label SAYS is derived from the player's own
// notes on every render, never copied onto the label, so a reading edited in
// the journal changes over the speaker's head immediately: one source, two
// views. The syllables stand beside the reading, so the label never replaces
// what is being said — it annotates it.
//
// Layering (§17.4): drei's <Html> lands in the HUD layer with the other
// in-scene labels; modals and full-screen overlays sit above it through the
// z-index constants in index.css.

import { usePlaceFrame } from '../../systems/placeFrame'
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { addAfterEffect, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three/webgpu'
import { useGame } from '../../state/store'
import { useUi } from '../../state/ui'
import type { CommunicationMemory } from '../../communication/heard'
import { type Phrase } from '../../communication/lexicon'
import {
  isSpeechLabelVisible,
  speechLabelRecedes,
  type SpeechLabel,
} from '../../communication/speechLabel'
import { labelPresentation } from '../../communication/speechTarget'
import { speechBubbleScale } from '../../communication/speechBubbleScale'
import { fitSpeechCard } from '../../communication/speechViewport'
import { balance } from '../../config/balance'
import { SpeechLabelCard } from '../../ui/SpeechLabelCard'
import { ANCHOR_HEAD_RADIUS } from '../actorLabelSource'
import {
  clearSpeechLabels,
  pruneSpeechLabels,
  speakOverhead,
  speechAnchor,
  placeSpeechNote,
  speechLabelState,
  speechTipWorld,
  subscribeSpeechLabels,
  updateSpeechTarget,
} from './speechChannel'

/** Scratch vector — the label positions are sampled every frame. */
const WORLD = new THREE.Vector3()
/** Scratch vector for the camera's world place. */
const EYE = new THREE.Vector3()

/** Lifts drei's wrapper by its own size so its bottom centre — the tail tip —
 *  sits on the anchor (the head's silhouette top), plus the calibratable
 *  screen gap that keeps the tip off the hair at every distance (point 1276).
 *  The gap is a CSS variable the frame callback keeps current, so the debug
 *  menu's setting moves the notes already shown. */
const TIP_ON_ANCHOR = { transform: 'translate3d(-50%,calc(-100% - var(--speech-tip-gap, 0px)),0)' }

/** The calibrated tip gap as a CSS length. */
const tipGap = () => `${Math.max(0, balance.communication.labelTipGap.px)}px`

let anchorSphere: THREE.SphereGeometry | null = null
/** The head sphere a geometry-less `figure-head` anchor stands for (dev hook only). */
function anchorHeadSphere(): THREE.SphereGeometry {
  return (anchorSphere ??= new THREE.SphereGeometry(ANCHOR_HEAD_RADIUS, 24, 16))
}

/**
 * Stands one note on its speaker's head each frame. Its own component, drawn
 * BEFORE the note's <Html>: R3F subscribes a frame callback in a layout
 * effect, React runs a child's layout effects before its parent's, and drei's
 * <Html> projects its group in a frame callback of its own — so a placement
 * in the view itself ran AFTER that projection and the note trailed a moving
 * speaker by one frame (point 1276). A sibling ahead of the <Html> subscribes
 * first, and the projection reads this frame's place.
 */
function NoteFollower({
  label,
  group,
  sizer,
}: {
  label: SpeechLabel
  group: RefObject<THREE.Group | null>
  sizer: RefObject<HTMLDivElement | null>
}) {
  const lastScale = useRef(0)
  const lastGap = useRef('')
  usePlaceFrame('labels', ({ camera }) => {
    // The tip follows the top of the speaker's drawn head as this camera sees
    // it, every frame — its lean, its kneel, its step — not a height sampled
    // when the speech began (point 1276). placeSpeechNote also publishes the
    // group's world matrix: drei's <Html> reads it before the renderer
    // refreshes the graph, and without it the note never leaves the origin.
    if (!group.current || !placeSpeechNote(group.current, label, camera)) return
    const el = sizer.current
    // drei's styled wrapper — the element whose transform reads the gap.
    const wrap = el?.parentElement
    const gap = tipGap()
    if (wrap && gap !== lastGap.current) {
      lastGap.current = gap
      wrap.style.setProperty('--speech-tip-gap', gap)
    }
    if (el) {
      // The note's own layout size (untouched by its transforms) and the
      // viewport: the scale grows with the speaker but never past the caps.
      const scale = speechBubbleScale(
        camera.getWorldPosition(EYE).distanceTo(group.current.getWorldPosition(WORLD)),
        balance.communication.speechBubble,
        { width: el.offsetWidth, height: el.offsetHeight, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight },
      )
      if (Math.abs(scale - lastScale.current) > 0.002) {
        lastScale.current = scale
        el.style.setProperty('--speech-distance-scale', scale.toFixed(3))
      }
    }
  })
  return null
}

/** One speaker's note, following its figure. */
function SpeechLabelView({
  label,
  memory,
  targeted,
  receded,
}: {
  label: SpeechLabel
  memory: CommunicationMemory
  targeted: boolean
  receded: boolean
}) {
  const group = useRef<THREE.Group>(null)
  // The note's distance scale (point 1271) rides a wrapper of its own, set
  // straight on the DOM each frame: no React render per frame, and the card's
  // own transform (the receded look) and its .targeted styling stay untouched.
  const sizer = useRef<HTMLDivElement>(null)
  // DEBUG (user 09.08.2026): the concept behind the utterance instead of the
  // syllables and the player's guess. Never on in a real run — it hands the
  // player the very answer the mechanic asks him to work out.
  const vocabulary = useGame((s) => s.vocabulary)
  const conceptLabels = useUi((s) => s.speechConceptLabels)


  // The card can slide against the viewport edge while the SVG tip stays
  // on the speaker. Read the actual projected scale, including the recede
  // transition, after drei and the HUD have positioned their wrappers.
  useEffect(() => {
    let previousX = 0
    let previousY = 0
    return addAfterEffect(() => {
      const body = sizer.current?.querySelector<HTMLElement>('.speech-label')
      const tail = sizer.current?.querySelector<SVGSVGElement>('.speech-tail')
      const path = tail?.querySelector('path')
      if (!body || !tail || !path) return
      const rect = body.getBoundingClientRect()
      const tailRect = tail.getBoundingClientRect()
      const { width, height } = tail.viewBox.baseVal
      const scale = tailRect.width / width
      if (!(scale > 0)) return
      const fit = fitSpeechCard({
        left: rect.left - previousX * scale,
        right: rect.right - previousX * scale,
        top: rect.top - previousY * scale,
        bottom: rect.bottom - previousY * scale,
      }, tailRect, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }, width, height)
      const x = Math.round(fit.x * 100) / 100
      const y = Math.round(fit.y * 100) / 100
      if (x !== previousX || y !== previousY) {
        body.style.translate = `${x}px ${y}px`
        previousX = x
        previousY = y
      }
      const base = Math.round(fit.baseX * 100) / 100
      const outline = `M${base} ${fit.baseY} L${width / 2} ${height} L${base + width} ${fit.baseY}`
      if (path.getAttribute('d') !== outline) path.setAttribute('d', outline)
    })
  }, [])

  return (
    <group ref={group}>
      {/* Not centred: the bubble's bottom centre — its tail's tip — stands on
          the anchor, so the tail points down at this speaker's crown. */}
      <NoteFollower label={label} group={group} sizer={sizer} />
      <Html wrapperClass="projected-label" style={TIP_ON_ANCHOR} zIndexRange={[20, 10]}>
        <div ref={sizer} className="speech-distance">
          <SpeechLabelCard
            speakerId={label.speakerId}
            atoms={label.atoms}
            memory={memory}
            vocabulary={vocabulary}
            conceptLabels={conceptLabels}
            targeted={targeted}
            receded={receded}
          />
        </div>
      </Html>
    </group>
  )
}

/**
 * The label layer of the settlement scene. Mounted once; a speaking figure only
 * calls speakOverhead() and never touches React.
 */
export function SpeechLabels() {
  const labels = useSyncExternalStore(subscribeSpeechLabels, speechLabelState, speechLabelState)
  const memory = useGame((s) => s.communication)
  // With the concept view on, the "only what he has already heard" gate is
  // lifted too: the developer is looking for whether a situation staged the
  // concept it meant to, and that question is asked about the utterances the
  // run has NOT taught yet as much as about the others.
  const conceptLabels = useUi((s) => s.speechConceptLabels)
  const dialog = useUi((s) => s.dialog)
  // Whether the guess key has a word to act on right now (point 1139).
  const guessKeyArmed = useUi((s) => s.guessKeyArmed)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  // Leaving the settlement takes every label with it.
  useEffect(() => clearSpeechLabels, [])

  // Which label a drawn label IS — the same gate the render below applies, so
  // the guess-key candidate and the highlighted note can never be two different
  // things.
  const visible = (label: SpeechLabel) => conceptLabels || isSpeechLabelVisible(memory, label.atoms)
  const visibleRef = useRef(visible)
  visibleRef.current = visible

  // The speaker candidate is picked first, then the sweep runs: the target is
  // what holds its label against expiry (point 588), so deciding it after the
  // sweep would drop the very note the player is reaching for. This picks WHICH
  // speaker is the candidate; E acts on him (point 1139), and only the pad
  // weighs him against every other thing its use button could do in PlaceScene
  // (point 691).
  usePlaceFrame('labels', () => {
    updateSpeechTarget((label) => visibleRef.current(label))
    pruneSpeechLabels()
  })

  // Dev hook for the headless verification and manual checks (CLAUDE.md §7.2):
  // Speak over a named scene object, or reuse a live speaker's own anchor when
  // no explicit name is supplied (children have unnamed groups). `anchorScreen` projects the
  // label's anchor point to the rendered frame, so a check can judge the
  // ATTACHMENT by the picture (§7.2) instead of by an assumed offset.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__speech = {
      // `reach` narrows who may TARGET the note, so a picture can stage two
      // notes near the player with neither being the guess target.
      speak: (speakerId: string, atoms: Phrase, anchorName?: string, seconds?: number, reach?: number) => {
        const anchor = scene.getObjectByName(anchorName ?? speakerId) ??
          (anchorName === undefined ? speechAnchor(speakerId) : null)
        if (!anchor || scene.getObjectById(anchor.id) !== anchor) return false
        speakOverhead(speakerId, atoms, anchor, { seconds, reach })
        return true
      },
      anchorScreen: (speakerId: string) => {
        const label = speechLabelState().labels.find((l) => l.speakerId === speakerId)
        if (!label || !speechTipWorld(label, WORLD, camera)) return null
        WORLD.project(camera)
        // Behind the camera the projection mirrors onto the screen while drei
        // hides the note; report what the picture shows, which is nothing.
        if (WORLD.z > 1) return null
        return {
          x: ((WORLD.x + 1) / 2) * size.width,
          y: ((1 - WORLD.y) / 2) * size.height,
        }
      },
      anchorWorld: (speakerId: string) => {
        const anchor = speechAnchor(speakerId)
        return anchor ? anchor.getWorldPosition(WORLD).toArray() : null
      },
      // Where the note's tail tip stands in the world for this camera — the
      // point its distance scale is measured from (point 1278).
      tipWorld: (speakerId: string) => {
        const label = speechLabelState().labels.find((l) => l.speakerId === speakerId)
        return label && speechTipWorld(label, WORLD, camera) ? WORLD.toArray() : null
      },
      // The speaker's DRAWN head top on screen, measured on the projected
      // geometry itself, and its feet as the anchor's projected origin
      // (point 1276): every vertex of the visible
      // head mesh goes through the camera, and the head's top on screen is the
      // smallest screen y among them — the silhouette's upper edge under any
      // perspective and pitch, not a projected world-up offset of its centre.
      figureScreen: (speakerId: string) => {
        const anchor = speechAnchor(speakerId)
        if (!anchor) return null
        anchor.updateWorldMatrix(true, true)
        // Only a head the renderer draws: the anchor and every ancestor
        // visible, and traverseVisible skips a hidden group's whole subtree.
        for (let o: THREE.Object3D | null = anchor; o; o = o.parent) if (!o.visible) return null
        let head: THREE.Mesh | null = null
        anchor.traverseVisible((o) => {
          if (!head && o.name === 'figure-head') head = o as THREE.Mesh
        })
        const toScreen = (v: THREE.Vector3) => ({ x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height })
        const v = anchor.getWorldPosition(new THREE.Vector3()).project(camera)
        const feet = v.z > 1 ? null : toScreen(v)
        if (!head) return { feet, headTop: null }
        const mesh = head as THREE.Mesh
        // The skinned figure's head is a bare anchor; its sphere stands in.
        const pos = (mesh.geometry ?? anchorHeadSphere()).getAttribute('position')
        let top: { x: number; y: number } | null = null
        let left = Infinity
        let right = -Infinity
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera)
          if (v.z > 1) return { feet, headTop: null } // partly behind the camera
          const p = toScreen(v)
          if (!top || p.y < top.y) top = p
          left = Math.min(left, p.x)
          right = Math.max(right, p.x)
        }
        if (!top) return { feet, headTop: null }
        // The top edge's x: the mean over the vertices within a sliver of the
        // top — a coarse sphere's single highest vertex can sit a ring off the
        // true top, while for a tilted head the true top IS off the outline's
        // centre, so neither the one vertex nor the centre will do. The
        // outline's centre and drawn width are reported beside it.
        const sliver = top.y + Math.max(1, 0.03 * (right - left))
        let sx = 0
        let n = 0
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera)
          const p = toScreen(v)
          if (p.y <= sliver) {
            sx += p.x
            n += 1
          }
        }
        return {
          feet,
          headTop: { x: sx / n, y: top.y },
          headCenterX: (left + right) / 2,
          headWidth: right - left,
        }
      },
      labels: () => speechLabelState().labels,
      clear: clearSpeechLabels,
    }
    return () => {
      delete w.__speech
    }
  }, [scene, camera, size])

  // While a modal stands open E does nothing, so no note may still invite it —
  // and the guess dialog shows its own utterance, so the note it was opened
  // from is not drawn a second time behind it. The highlight and the invitation
  // otherwise follow the guess key's OWN target (point 1139): the door at the
  // player's feet takes Space, not E, so the word keeps its invitation while
  // the bottom prompt offers the hut.
  const { targetedId, hiddenId } = labelPresentation(dialog, labels.targetId, guessKeyArmed)

  const drawn = labels.labels.filter(visible).filter((label) => label.speakerId !== hiddenId)
  return (
    <>
      {drawn.map((label) => (
        <SpeechLabelView
          key={label.speakerId}
          label={label}
          memory={memory}
          targeted={label.speakerId === targetedId}
          receded={speechLabelRecedes(label, drawn, targetedId)}
        />
      ))}
    </>
  )
}
