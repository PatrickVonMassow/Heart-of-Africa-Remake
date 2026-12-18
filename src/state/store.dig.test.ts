// Store dig / goal loop and treasure-buy guards (CLAUDE.md §7.1 pt. 10/25,
// design.md §8/§10/§13.3). Ports the dig-to-victory loop and the bazaar buy
// refusals — previously only exercised through Playwright (flow.mjs) — into fast
// jsdom store checks. The bazaar bid/sell/ferry/bounty asserts stay in
// src/state/store.economy.test.ts; the pure treasureBuyPrice lives in economy.ts.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { balance } from '../config/balance'
import { g, freshGame, withWorld, useGame } from '../test/store'
import { startState } from './store'
import { sampleTerrain } from '../world/terrain'
import { getStrings, useLocale } from '../i18n'
import { de } from '../i18n/de'
import { en } from '../i18n/en'
import { stripVoiceMarkup } from '../journal/voiceMarkup'

withWorld()

const capacityDefault = balance.inventoryCapacity

beforeEach(() => {
  freshGame()
  balance.randomEventsEnabled = false
})
afterEach(() => {
  balance.randomEventsEnabled = true
  balance.inventoryCapacity = capacityDefault
  vi.restoreAllMocks()
})

const bodyKeys = () => g().journal.map((e) => e.text.key)

describe('dig and the goal loop (design.md §13.3)', () => {
  it('digging up the grave with a shovel wins the game', () => {
    const grave = g().graveLatLon
    g().debugJumpTo(grave.lat, grave.lon)
    g().debugAddEquipment('shovel')
    g().dig()
    expect(g().victory).toBe(true)
    expect(bodyKeys()).toContain('journal.victory')
  })

  it('digging without a shovel fails with the no-shovel toast', () => {
    const grave = g().graveLatLon
    g().debugJumpTo(grave.lat, grave.lon)
    g().dig()
    expect(g().victory).toBe(false)
    expect(g().toast).toBe(getStrings().toasts.digNoShovel)
  })

  it('digging on empty ground far from any site yields nothing', () => {
    // Clear the procedural caches and move to open ground away from the grave
    // and the elephant graveyard so only the "nothing found" branch can fire.
    useGame.setState({ treasureSites: [] })
    g().debugJumpTo(-25, 24) // southern interior, far from grave and graveyard
    g().debugAddEquipment('shovel')
    const treasures0 = { ...g().treasures }
    g().dig()
    expect(g().victory).toBe(false)
    expect(g().toast).toBe(stripVoiceMarkup(getStrings().journal.digNothing))
    expect(g().treasures).toEqual(treasures0) // nothing gained
  })

  it('inside a settlement the shovel answers instead of digging', () => {
    g().debugAddEquipment('shovel')
    g().enterPlace('cairo')
    const before = g().journal.length
    g().dig()
    expect(g().victory).toBe(false)
    expect(g().toast).toBe(getStrings().toasts.digInSettlement)
    expect(g().journal).toHaveLength(before) // a toast, never a chronicle page
  })
})

describe('bazaar buy guards in a port (design.md §10)', () => {
  it('buying a locally rejected material is a no-op (no price)', () => {
    g().enterPlace('cairo') // North rejects silver
    const money0 = g().money
    g().buyTreasure('silver')
    expect(g().money).toBe(money0)
    expect(g().treasures.silver).toBe(0)
  })

  it('buying beyond the purse is refused with the not-enough-money toast', () => {
    g().enterPlace('cairo')
    const money0 = g().money // 250 < the statue's revered asking price
    g().buyTreasure('statue')
    expect(g().money).toBe(money0)
    expect(g().treasures.statue).toBe(0)
    expect(g().toast).toBe(getStrings().toasts.notEnoughMoney)
  })

  it('buying into a full pack is refused with the inventory-full toast', () => {
    g().enterPlace('cairo')
    balance.inventoryCapacity = 2
    g().debugAddGift('copper')
    g().debugAddGift('copper') // the expedition starts empty, so fill the pack first
    const money0 = g().money
    g().buyTreasure('copper') // affordable and traded in the North
    expect(g().treasures.copper).toBe(0)
    expect(g().money).toBe(money0)
    expect(g().toast).toBe(getStrings().toasts.inventoryFull)
  })

  it('buying a gift material in a port spends money and stocks the gift', () => {
    g().enterPlace('cairo')
    const money0 = g().money
    const gold0 = g().gifts.gold
    g().buy('gold')
    expect(g().gifts.gold).toBe(gold0 + 1)
    expect(g().money).toBeLessThan(money0)
  })
})

describe('the tomb lies on dry land and water cannot be dug', () => {
  const dry = (lat: number, lon: number, seed: number) => {
    const t = sampleTerrain(lat, lon, seed).type
    return t === 'desert' || t === 'savanna'
  }

  it('seed 42 no longer rounds its tomb onto the Nile', () => {
    const grave = startState(42, 'cairo').graveLatLon
    expect(dry(grave.lat, grave.lon, 42)).toBe(true)
  })

  it('every generated tomb across a seed sweep lies on land', () => {
    for (let seed = 0; seed < 300; seed++) {
      const grave = startState(seed, 'cairo').graveLatLon
      expect(dry(grave.lat, grave.lon, seed), `seed ${seed} at ${grave.lat},${grave.lon}`).toBe(true)
      // The hint quotes 0.1° coordinates, so the tomb sits exactly on that grid.
      expect(Math.round(grave.lat * 10) / 10).toBe(grave.lat)
      expect(Math.round(grave.lon * 10) / 10).toBe(grave.lon)
    }
  })

  it('a dig from a water cell is refused, even right over the tomb', () => {
    const seed = g().seed
    // The Nile reach the point-205 audit reproduced the swimming dig on.
    let spot: { lat: number; lon: number } | null = null
    for (let lat = 25.5; lat <= 26 && !spot; lat += 0.01) {
      for (let lon = 32.6; lon <= 33.1 && !spot; lon += 0.01) {
        if (sampleTerrain(lat, lon, seed).type === 'water') spot = { lat, lon }
      }
    }
    expect(spot).not.toBeNull()
    useGame.setState({ graveLatLon: { lat: spot!.lat, lon: spot!.lon } })
    g().debugJumpTo(spot!.lat, spot!.lon)
    g().debugAddEquipment('shovel')
    g().dig()
    expect(g().victory).toBe(false)
    expect(g().toast).toBe(getStrings().toasts.digInWater)
  })
  const firstCell = (type: string, lat0: number, lat1: number, lon0: number, lon1: number) => {
    const seed = g().seed
    for (let lat = lat0; lat <= lat1; lat += 0.05) {
      for (let lon = lon0; lon <= lon1; lon += 0.05) {
        if (sampleTerrain(lat, lon, seed).type === type) return { lat, lon }
      }
    }
    return null
  }

  it('a dig from the open sea is refused as well', () => {
    // Red Sea off the Egyptian coast.
    const spot = firstCell('ocean', 24, 27, 34.5, 36.5)
    expect(spot).not.toBeNull()
    useGame.setState({ graveLatLon: { lat: spot!.lat, lon: spot!.lon } })
    g().debugJumpTo(spot!.lat, spot!.lon)
    g().debugAddEquipment('shovel')
    g().dig()
    expect(g().victory).toBe(false)
    expect(g().toast).toBe(getStrings().toasts.digInWater)
  })

  it('the water refusal speaks in the current language', () => {
    expect(de.toasts.digInWater).not.toBe(en.toasts.digInWater)
    const spot = firstCell('water', 25.5, 26, 32.6, 33.1)
    expect(spot).not.toBeNull()
    const lang0 = useLocale.getState().lang
    try {
      useLocale.getState().setLang('de')
      g().debugJumpTo(spot!.lat, spot!.lon)
      g().debugAddEquipment('shovel')
      g().dig()
      expect(g().toast).toBe(de.toasts.digInWater)
    } finally {
      useLocale.getState().setLang(lang0)
    }
  })
})
