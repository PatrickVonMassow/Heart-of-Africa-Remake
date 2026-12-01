import { balance } from '../../config/balance'
import { bankChildCanSeparate, bankChildTouching, insideStrangerBerth, type BankState, type BankWorld } from './bankGame'
import { separateGroup, type InhabitantBody, type InhabitantSet, type SeparationForwardLimit } from './inhabitantBodies'
import { absorbSeparation, type TagChild } from './tagGame'

/** Resolve the live round and its replays with the same body positions and limits. */
export function separateChildren(
  set: InhabitantSet,
  bodies: readonly InhabitantBody[],
  children: readonly TagChild[],
  beforeSteering: ReadonlyArray<Pick<TagChild, 'x' | 'z' | 'nudges'>>,
  dt: number,
  world: BankWorld,
  bank: BankState | null,
): void {
  const { bankGame, separation } = balance.villageLife
  const walkPace = Math.max(0, bankGame.walkPace)
  const separable: InhabitantBody[] = []
  const limits = new Map<InhabitantBody, SeparationForwardLimit>()
  for (let i = 0; i < children.length; i++) {
    const body = bodies[i]
    if (!body) continue
    const child = children[i]
    body.x = child.x
    body.z = child.z
    if (bank && !bankChildCanSeparate(bank.children[i], bankChildTouching(bank, i))) continue
    separable.push(body)

    const before = beforeSteering[i]
    if (!before || child.held || child.pace <= walkPace || child.nudges !== before.nudges) continue
    const x = Math.sin(child.facing)
    const z = Math.cos(child.facing)
    // Let contact cancel the forward stride and give at most a walk's worth
    // of ground. If steering already went farther backwards, separation may
    // sidestep or move forward from there.
    const minimum = Math.min(before.x * x + before.z * z - walkPace * dt, child.x * x + child.z * z)
    limits.set(body, { x, z, minimum })
  }
  separateGroup(set, separable, dt, separation, {
    blocked: (x, z) => world.blocked(x, z) || insideStrangerBerth(world, bankGame, x, z),
    nudge: world.nudge,
  }, limits)
  for (let i = 0; i < children.length; i++) {
    const body = bodies[i]
    if (body) absorbSeparation(children[i], body)
  }
}
