// The end of the drum errand (work-order point 487): digging at the landmark
// boulder recovers the artefact, digging anywhere else does not, and handing it
// to the chief in his own village is what solves the puzzle. The rock's
// PLACEMENT is pinned in src/world/communicationRock.test.ts — this file pins
// the store wiring: the dig branch, the hand-over guards, the chronicle in both
// languages, and the save/load round trip.
import { SHIPPED_VOCABULARY } from '../communication/vocabulary'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { balance } from '../config/balance'
import { g, freshGame, withWorld, useGame, standBeforeChief, leaveTheChief } from '../test/store'
import { communicationRockSite } from '../world/communicationRock'
import { sampleTerrain } from '../world/terrain'
import { drumMessagePhrase } from '../communication/drumMessage'
import { hasHeard, hypothesisFor } from '../communication/heard'
import { utteranceOf } from '../communication/lexicon'
import { DRUM_MESSAGE_VILLAGE } from './store'
import { DICTIONARIES, getStrings, resolveText } from '../i18n'
import { stripVoiceMarkup } from '../journal/voiceMarkup'

withWorld()

beforeEach(() => {
  freshGame()
  useGame.setState({ vocabulary: SHIPPED_VOCABULARY })
  balance.randomEventsEnabled = false
})
afterEach(() => {
  balance.randomEventsEnabled = true
})

const rock = () => communicationRockSite(g().seed)
const bodyKeys = () => g().journal.map((e) => e.text.key)
const artefactEntries = () => g().journal.filter((e) => e.text.key === 'journal.rockArtefact')

/** Stand at the boulder the renderer draws, with a shovel in the pack. */
function atTheRockWithShovel(): void {
  const site = rock()
  g().debugJumpTo(site.lat, site.lon)
  g().debugAddEquipment('shovel')
}

describe('digging at the landmark boulder (point 487)', () => {
  it('a fresh expedition leaves the artefact buried', () => {
    expect(g().rockArtefact).toBe('buried')
  })

  it('digging at the spot the renderer draws recovers it, with its own entry', () => {
    atTheRockWithShovel()
    g().dig()
    expect(g().rockArtefact).toBe('carried')
    expect(bodyKeys()).toContain('journal.rockArtefact')
    expect(g().journal.at(-1)?.title.key).toBe('journal.titles.rockArtefact')
  })

  it('digging a step away from the boulder recovers nothing', () => {
    useGame.setState({ treasureSites: [] }) // no cache may answer instead
    const site = rock()
    const off = (balance.digRadius / 10) * 3
    // A dry step: digging from water is refused before any site is consulted.
    const step = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      .map(([a, b]) => ({ lat: site.lat + a * off, lon: site.lon + b * off }))
      .find((p) => !['water', 'ocean'].includes(sampleTerrain(p.lat, p.lon, g().seed).type))
    expect(step).toBeDefined()
    g().debugJumpTo(step!.lat, step!.lon)
    g().debugAddEquipment('shovel')
    g().dig()
    expect(g().rockArtefact).toBe('buried')
    expect(g().toast).toBe(stripVoiceMarkup(getStrings().journal.digNothing))
  })

  it('without a shovel the ground keeps it', () => {
    const site = rock()
    g().debugJumpTo(site.lat, site.lon)
    g().dig()
    expect(g().rockArtefact).toBe('buried')
    expect(g().toast).toBe(getStrings().toasts.digNoShovel)
  })

  it('the ground yields it once — a second dig finds only stones', () => {
    useGame.setState({ treasureSites: [] })
    atTheRockWithShovel()
    g().dig()
    g().dig()
    expect(artefactEntries()).toHaveLength(1)
    expect(g().toast).toBe(stripVoiceMarkup(getStrings().journal.digNothing))
  })

  it('a full pack never strands the errand — the artefact is no trade good', () => {
    const capacity = balance.inventoryCapacity
    try {
      atTheRockWithShovel()
      balance.inventoryCapacity = 0 // the pack cannot hold one more thing
      g().dig()
      expect(g().rockArtefact).toBe('carried')
    } finally {
      balance.inventoryCapacity = capacity
    }
  })
})

describe('giving the find to the chief', () => {
  /** Carry it into the chief's own village, call him out, and stand before him
   *  — the pose the give is an act in (design.md §6). */
  function carriedIntoTheVillage(): void {
    atTheRockWithShovel()
    g().dig()
    g().enterPlace(DRUM_MESSAGE_VILLAGE)
    g().callChiefOut()
    standBeforeChief()
  }

  it('the hand-over solves the puzzle and is written down', () => {
    carriedIntoTheVillage()
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('given')
    expect(bodyKeys()).toContain('journal.artefactGiven')
    expect(g().journal.at(-1)?.title.key).toBe('journal.titles.artefactGiven')
  })

  it('the give alone records no unheard answer atoms', () => {
    carriedIntoTheVillage()
    g().debugSet({ day: 60 })
    g().handArtefactToChief()
    for (const atom of drumMessagePhrase(SHIPPED_VOCABULARY, 'answer')) {
      expect(hasHeard(g().communication, atom)).toBe(false)
    }
    // Nothing is translated for the player: an utterance he wrote no note for
    // stays without one.
    expect(hypothesisFor(g().communication, utteranceOf('ROCK', SHIPPED_VOCABULARY))).toBe('')
  })

  it('keeps the day and the note of a concept already heard in the village', () => {
    const DIG = utteranceOf('DIG', SHIPPED_VOCABULARY)
    g().debugSet({ day: 4 })
    g().hearUtterance(DIG)
    g().setUtteranceHypothesis(DIG, 'dig')
    carriedIntoTheVillage()
    g().debugSet({ day: 55 })
    g().handArtefactToChief()
    expect(g().communication.heard[DIG].firstHeardDay).toBe(4)
    expect(hypothesisFor(g().communication, DIG)).toBe('dig')
  })

  it('cannot be handed over without having been dug up', () => {
    g().enterPlace(DRUM_MESSAGE_VILLAGE)
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('buried')
    expect(bodyKeys()).not.toContain('journal.artefactGiven')
  })

  it('cannot be handed to another people’s chief', () => {
    atTheRockWithShovel()
    g().dig()
    const elsewhere = 'cairo'
    expect(elsewhere).not.toBe(DRUM_MESSAGE_VILLAGE)
    g().enterPlace(elsewhere)
    g().callChiefOut()
    standBeforeChief()
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('carried')
    expect(g().toast).toBe(getStrings().toasts.findNeedsChief)
  })

  it('cannot be handed over out in the open, only in the settlement', () => {
    atTheRockWithShovel()
    g().dig()
    expect(g().mode).toBe('travel')
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('carried')
    expect(g().toast).toBe(getStrings().toasts.findNeedsChief)
  })

  it('gives nothing while the chief is still inside his hut', () => {
    atTheRockWithShovel()
    g().dig()
    g().enterPlace(DRUM_MESSAGE_VILLAGE)
    standBeforeChief()
    expect(g().chiefOutside[DRUM_MESSAGE_VILLAGE]).toBeFalsy()
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('carried')
    expect(bodyKeys()).not.toContain('journal.artefactGiven')
    expect(g().toast).toBe(getStrings().toasts.findNeedsChief)
  })

  it('gives nothing from across the village — it must be laid in his hands', () => {
    carriedIntoTheVillage()
    // One step past the reach is out of reach; the find stays in the pack and
    // the refusal says why.
    standBeforeChief(balance.communication.giveReach + 0.5)
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('carried')
    expect(bodyKeys()).not.toContain('journal.artefactGiven')
    expect(g().toast).toBe(getStrings().toasts.findNeedsChief)
    // And from inside the reach the same click gives it.
    standBeforeChief(balance.communication.giveReach - 0.1)
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('given')
  })

  it('gives nothing while nobody stands in the open at all', () => {
    carriedIntoTheVillage()
    leaveTheChief()
    g().handArtefactToChief()
    expect(g().rockArtefact).toBe('carried')
    expect(g().toast).toBe(getStrings().toasts.findNeedsChief)
  })

  it('is given once — a second attempt writes no second page', () => {
    carriedIntoTheVillage()
    g().handArtefactToChief()
    g().handArtefactToChief()
    expect(g().journal.filter((e) => e.text.key === 'journal.artefactGiven')).toHaveLength(1)
  })
})

describe('the artefact travels with the checkpoint (point 487)', () => {
  it('a carried artefact is still carried after a load', () => {
    atTheRockWithShovel()
    g().dig()
    g().saveCheckpoint()
    g().newGame()
    expect(g().rockArtefact).toBe('buried')
    expect(g().loadCheckpoint()).toBe(true)
    expect(g().rockArtefact).toBe('carried')
  })

  it('a snapshot from before the boulder was dug leaves it buried', () => {
    atTheRockWithShovel()
    g().dig()
    g().saveCheckpoint()
    const key = 'hoa-checkpoints-v1'
    const snaps = JSON.parse(localStorage.getItem(key) ?? '[]') as Array<Record<string, unknown>>
    delete snaps[snaps.length - 1].rockArtefact
    localStorage.setItem(key, JSON.stringify(snaps))
    expect(g().loadCheckpoint()).toBe(true)
    expect(g().rockArtefact).toBe('buried')
  })
})

describe('both languages carry the new chronicle texts (point 487)', () => {
  it.each(['en', 'de'] as const)('%s: both entries read as prose without their markup', (lang) => {
    const s = DICTIONARIES[lang]
    for (const key of ['journal.rockArtefact', 'journal.artefactGiven']) {
      const text = resolveText(s, { key })
      expect(text.length).toBeGreaterThan(80)
      expect(text).toMatch(/\[(awe|whisper|excited|somber|weary|fear|emph|mute|pause|breath)\]/)
      expect(stripVoiceMarkup(text)).not.toMatch(/\[|\]/)
    }
    for (const key of ['journal.titles.rockArtefact', 'journal.titles.artefactGiven']) {
      expect(resolveText(s, { key }).length).toBeGreaterThan(3)
    }
  })
})
