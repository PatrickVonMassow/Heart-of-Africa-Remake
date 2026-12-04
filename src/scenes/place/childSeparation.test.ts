import { describe, expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { separateChildren } from './childSeparation'
import { claimBodies, createInhabitantSet, type InhabitantBody } from './inhabitantBodies'
import { createTagGame, type TagWorld } from './tagGame'

const world: TagWorld = {
  radius: 10,
  childRadius: 0.3,
  blocked: () => false,
  nudge: (x, z) => ({ x, z, found: false }),
}
const dt = 1 / 60
const { tag, bankGame } = balance.villageLife

describe('child separation', () => {
  it('skips missing bodies and writes the resolved position back to the matching child', () => {
    const { children } = createTagGame([{ x: -1, z: 0 }, { x: 1, z: 0 }, { x: 3, z: 0 }], () => 0.5, tag)
    const set = createInhabitantSet()
    const [body] = claimBodies(set, 1)
    claimBodies(set, 1, { x: 1.2, fixed: true })
    const bodies = new Array<InhabitantBody>(2)
    bodies[1] = body
    const before = children.map(({ x, z, nudges }) => ({ x, z, nudges }))

    separateChildren(set, bodies, children, before, dt, world, null)

    expect(children[0]).toMatchObject({ x: -1, z: 0 })
    expect(children[1]).toMatchObject({ x: body.x, z: body.z })
    expect(children[1].x).toBeLessThan(1)
    expect(children[2]).toMatchObject({ x: 3, z: 0 })
  })

  it('leaves bodies without a corresponding child in place', () => {
    const { children } = createTagGame([{ x: 1, z: 0 }], () => 0.5, tag)
    const set = createInhabitantSet()
    const bodies = claimBodies(set, 2, { x: 3 })
    const before = children.map(({ x, z, nudges }) => ({ x, z, nudges }))

    separateChildren(set, bodies, children, before, dt, world, null)

    expect(bodies[0]).toMatchObject({ x: 1, z: 0 })
    expect(bodies[1]).toMatchObject({ x: 3, z: 0 })
  })

  it('resolves a running child without a steering snapshot', () => {
    const { children } = createTagGame([{ x: 1, z: 0 }], () => 0.5, tag)
    children[0].pace = bankGame.walkPace + 1
    const set = createInhabitantSet()
    const bodies = claimBodies(set, 1)
    claimBodies(set, 1, { x: 1.2, fixed: true })

    separateChildren(set, bodies, children, [], dt, world, null)

    expect(children[0].x).toBeLessThan(1)
  })
})
