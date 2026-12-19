// Types for the communication drive's route helpers (communicationRouteCore.mjs),
// used by src/scenes/travel/socketStandRoute.test.ts. Only what a typed caller
// imports is declared here; add a symbol when a TS consumer needs it.

export interface StandPoint { x: number; z: number }

/** The first candidate clear of every [x, z, r] collider, roomier clearance first. */
export declare function clearStand(candidates: StandPoint[], colliders: Array<[number, number, number]>, clearances?: number[]): StandPoint | null

/** Stand spots in front of (south of) a socket, preferred one first, all within reach. */
export declare function socketStands(socket: StandPoint, ahead?: number, reach?: number): StandPoint[]
