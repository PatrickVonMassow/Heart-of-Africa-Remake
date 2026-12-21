import { flushGlobalEffects } from '@react-three/fiber'
import { expect, it, vi } from 'vitest'
import { declutterProjectedLabels } from './labelPlacement'

it('lays out the projected border boxes and restores standing labels on Ctrl release', () => {
  const root = document.createElement('div')
  root.innerHTML = `
    <div class="projected-label"><div class="map-label landmark">Unknown landmark</div></div>
    <div class="projected-label"><div class="map-label actor-label" data-actor-label-depth="1">Adult giraffe</div></div>
    <div class="projected-label"><div class="map-label" data-actor-label-depth="2">Zebra</div></div>
  `
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  const [world, giraffe, zebra] = root.querySelectorAll<HTMLElement>('.projected-label')
  const lift = (wrapper: HTMLElement) => Number.parseFloat(wrapper.style.getPropertyValue('--projected-label-lift')) || 0
  let actorTop = 100
  let worldHeight = 24
  const getRect = (wrapper: HTMLElement, x: number, y: () => number, width: number, height: () => number) => {
    vi.spyOn(wrapper.firstElementChild!, 'getBoundingClientRect')
      .mockImplementation(() => new DOMRect(x, y() - lift(wrapper), width, height()))
  }
  getRect(world, 300, () => 96, 220, () => worldHeight)
  getRect(giraffe, 450, () => actorTop, 60, () => 20)
  getRect(zebra, 465, () => actorTop, 60, () => 20)
  const stop = declutterProjectedLabels(root)
  const frame = () => flushGlobalEffects('after', 0)
  try {
    frame()
    expect(lift(world)).toBe(0)
    expect(lift(giraffe)).toBe(46)
    expect(lift(zebra)).toBe(69)
    frame()
    expect(lift(giraffe)).toBe(46)

    worldHeight = 150
    frame()
    expect(zebra.hasAttribute('data-label-occluded')).toBe(false)
    actorTop = 160
    frame()
    expect(giraffe.hasAttribute('data-label-occluded')).toBe(true)
    actorTop = 300
    frame()
    expect(giraffe.hasAttribute('data-label-occluded')).toBe(false)
    expect(lift(giraffe)).toBe(0)
    expect(lift(zebra)).toBe(23)
  } finally {
    stop()
  }
  expect(lift(zebra)).toBe(0)
})

it('uses the same placement rule for two standing names', () => {
  const root = document.createElement('div')
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  for (const zIndex of ['1', '2']) {
    const wrapper = document.createElement('div')
    wrapper.className = 'projected-label'
    wrapper.style.zIndex = zIndex
    const card = document.createElement('div')
    card.className = 'map-label'
    wrapper.append(card)
    root.append(wrapper)
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 120, 80, 30))
  }

  const stop = declutterProjectedLabels(root)
  try {
    flushGlobalEffects('after', 0)
    expect((root.children[0] as HTMLElement).style.getPropertyValue('--projected-label-lift')).toBe('33px')
    expect((root.children[1] as HTMLElement).style.getPropertyValue('--projected-label-lift')).toBe('')
  } finally {
    stop()
  }
})
