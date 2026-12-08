// StatusBar HUD component (CLAUDE.md §7.1 pt. 9/17, design.md §17). Ports the
// status-bar asserts of i18n.mjs and enrichments.mjs into React Testing Library
// checks (jsdom, no browser): localized labels, no permanent coordinate
// display, and the movement-penalty hint rendered inside the bar. The
// acceptance screenshots stay in Playwright.
import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { StatusBar } from './StatusBar'
import { en } from '../i18n/en'
import { de } from '../i18n/de'
import { useLocale } from '../i18n'
import { useUi } from '../state/ui'
import { freshGame, withWorld, jumpTo, terrainAt, g, useGame, COORD } from '../test/store'

withWorld()

beforeEach(() => {
  freshGame()
  useLocale.getState().setLang('en')
  useUi.setState({ dialog: null })
})
afterEach(() => {
  useLocale.getState().setLang('en')
  useUi.setState({ dialog: null })
})

describe('StatusBar localization and symbols (design.md §17.1)', () => {
  it('leads each stat with a symbol; the localized word is the tooltip, not text', () => {
    render(<StatusBar />)
    for (const label of [en.status.date, en.status.cash, en.status.provisions, en.status.gifts, en.status.region]) {
      const stat = screen.getByTitle(label)
      expect(stat).toBeInTheDocument()
      expect(stat.querySelector('.stat-icon')).toBeInTheDocument()
      // The word itself no longer takes bar width.
      expect(stat.textContent).not.toContain(label)
    }
    expect(document.body.textContent).not.toMatch(/Latitude|Longitude/)
  })

  it('shows the date as DD.MM.YYYY', () => {
    render(<StatusBar />)
    expect(screen.getByTitle(en.status.date).textContent).toBe('01.01.1890')
  })

  it('localizes the tooltips after a runtime language switch', () => {
    useLocale.getState().setLang('de')
    render(<StatusBar />)
    expect(screen.getByTitle(de.status.date)).toBeInTheDocument()
    expect(screen.getByTitle(de.status.cash)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain(en.status.cash)
  })

  it('hosts the health bar inside the bar (never covered by the journal)', () => {
    render(<StatusBar />)
    expect(document.querySelector('.status-bar .status-health .health-bar-fill')).toBeInTheDocument()
  })
})

describe('movement-penalty hint (design.md §11/§17)', () => {
  it.each(['en', 'de'] as const)('yields overlapping status items while the %s hint is visible', async (lang) => {
    const t = lang === 'en' ? en : de
    jumpTo(...COORD.desert)
    useLocale.getState().setLang(lang)
    const style = document.createElement('style')
    style.textContent = readFileSync('src/index.css', 'utf8')
    document.head.append(style)
    let hintLeft = lang === 'en' ? 100 : 90
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('.movement-penalty')) return new DOMRect(hintLeft, 0, 400 - 2 * hintLeft, 20)
      if (this.getAttribute('title') === t.status.date) return new DOMRect(10, 0, 80, 20)
      if (this.getAttribute('title') === t.status.region) return new DOMRect(95, 0, 50, 20)
      if (this.matches('.affliction-badge')) return new DOMRect(275, 0, 50, 20)
      if (this.matches('.health-bar')) return new DOMRect(330, 0, 60, 20)
      return new DOMRect()
    })
    let resize = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe() {}
      disconnect() {}
    })
    try {
      render(<StatusBar />)
      const region = screen.getByTitle(t.status.region)
      const regionText = region.textContent
      expect(region).toBeVisible()

      act(() => g().debugAddEquipment('canoe'))
      expect(screen.getByText(t.hud.movementPenalty.canoeOnLand)).toBeVisible()
      expect(region).not.toBeVisible()
      expect(screen.getByTitle(t.status.date)).toBeVisible()
      expect(screen.getByTitle(t.hud.healthBar)).toBeVisible()

      act(() => useGame.setState({ afflictions: { ...g().afflictions, dehydration: true } }))
      const badge = screen.getByText(t.health.dehydration)
      await waitFor(() => expect(badge).not.toBeVisible())

      hintLeft = 145
      resize()
      expect(region).toBeVisible()
      expect(badge).toBeVisible()

      hintLeft = 85
      resize()
      expect(region).not.toBeVisible()
      expect(screen.getByTitle(t.status.date)).not.toBeVisible()

      act(() => useGame.setState({ equipment: { ...g().equipment, canoe: 0 } }))
      expect(screen.queryByText(t.hud.movementPenalty.canoeOnLand)).not.toBeInTheDocument()
      expect(region).toBeVisible()
      expect(region.textContent).toBe(regionText)
      expect(badge).toBeVisible()
      expect(screen.getByTitle(t.status.date)).toBeVisible()
    } finally {
      vi.unstubAllGlobals()
      rects.mockRestore()
      style.remove()
    }
  })

  it('names the slowdown inside the status bar and clears with the relief item', () => {
    jumpTo(...COORD.jungle)
    expect(terrainAt(...COORD.jungle)).toBe('jungle')
    const { rerender } = render(<StatusBar />)
    // The hint is a descendant of the bar (not a floating panel).
    const hint = document.querySelector('.status-bar .movement-penalty')
    expect(hint).toBeInTheDocument()
    expect(hint?.textContent).toBe(en.hud.movementPenalty.jungle)

    // Carrying the machete removes the jungle slowdown → hint gone.
    g().debugAddEquipment('machete')
    rerender(<StatusBar />)
    expect(document.querySelector('.movement-penalty')).not.toBeInTheDocument()
  })

  it('shows no penalty hint inside a settlement (place mode)', () => {
    g().enterPlace('cairo')
    render(<StatusBar />)
    expect(document.querySelector('.movement-penalty')).not.toBeInTheDocument()
  })

  it('hides the hint while a dialog is open, even mid-travel on penalized terrain (point 173)', () => {
    jumpTo(...COORD.jungle)
    expect(terrainAt(...COORD.jungle)).toBe('jungle')
    useUi.setState({ dialog: { kind: 'bazaar' } })
    render(<StatusBar />)
    expect(document.querySelector('.movement-penalty')).not.toBeInTheDocument()
  })
})

describe('region stat place-name suffix (design.md §17.1, point 173)', () => {
  it('appends "· <place>" once inside a settlement', () => {
    g().enterPlace('cairo')
    render(<StatusBar />)
    const stat = screen.getByTitle(en.status.region)
    expect(stat.textContent).toBe(`${en.regions[g().region]} · ${en.places.cairo}`)
  })

  it('shows only the region name while travelling (no place suffix)', () => {
    g().leavePlace() // freshGame starts the traveller inside Cairo (design.md §5)
    render(<StatusBar />)
    const stat = screen.getByTitle(en.status.region)
    expect(stat.textContent).toBe(en.regions[g().region])
    expect(stat.textContent).not.toContain('·')
  })
})
