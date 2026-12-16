import { mulberry32 } from '../world/noise'

let replay: (() => number) | null = null

/** Route simulation rolls are replayable without reseeding library code such
 * as Three's UUID generator. Ordinary play uses the current default source. */
export function gameRandom(): number {
  return replay ? replay() : Math.random()
}

export function setGameRandomSeed(seed: number | null): void {
  replay = seed === null ? null : mulberry32(seed)
}
