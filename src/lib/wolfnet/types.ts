// Wolfnet 350 (AS350): a tournament format for Alpha Strike. Forces of up to 350 PV, of which up to 250 PV is
// deployed for each scenario. Its own module beside the Aces campaign; nothing here touches a Campaign.
import type { SortieBattle } from '@/lib/types'
import type { ListTypeCode, RulesLevel } from '@/lib/unit-list/convert'

/** A unit in a Wolfnet force: its unit-list entry's Alpha Strike stats, copied in when added, and its Skill. */
export interface WnUnit {
  id: string
  /** The unit-list entry it came from; its faction and era availability are read from there. */
  unitListId: string
  name: string
  chassis: string
  type: ListTypeCode
  /** PV at Skill 4. */
  basePv: number
  skill: number
  size: number
  tmm: number
  move: Record<string, number>
  armor: number
  structure: number
  damage: [string, string, string]
  ov: number
  specials: string[]
  icon?: string
  role?: string
  rules?: RulesLevel
}

export type ArtilleryKind = 'sniper' | 'thumper'

/** An Off-Board Artillery Support card: counts toward PV, never toward unit counts. */
export interface WnArtillery {
  id: string
  kind: ArtilleryKind
}

/** A 250 PV list picked from the force for one scenario (pre-built lists are encouraged). */
export interface WnDeployment {
  id: string
  name: string
  unitIds: string[]
  artilleryIds: string[]
}

export interface WnForce {
  id: string
  name: string
  /** Index into ERAS. */
  era: number | null
  /** Faction name, as in the unit list's factions. */
  faction: string | null
  /** The General List the faction adds, or null for a Blank General List. */
  generalList: string | null
  units: WnUnit[]
  artillery: WnArtillery[]
  deployments: WnDeployment[]
  /** A one-off force: a single 250 PV list for one-off games, deployed whole. Missing on older forces (350 PV). */
  oneOff?: boolean
  createdAt: string
  updatedAt: string
}

/** A deployed unit as both players see it in a match: the force unit with its PV at its Skill. */
export interface WnMatchUnit extends WnUnit {
  pv: number
}

/** One player's side of a match. Each device owns its own side and sends it to the other. */
export interface WnSide {
  playerId: string
  playerName: string
  forceName: string
  faction: string | null
  era: number | null
  /** The deployed units: picked in secret during setup and only sent once both players have finished deploying. */
  units: WnMatchUnit[]
  artillery: WnArtillery[]
  /** The whole force, sent from the start so both players can read each other's list; missing on older matches. */
  forceList?: { units: WnMatchUnit[]; artillery: WnArtillery[] }
  battle: SortieBattle
  /** Objective points scored. */
  vp: number
  /** Deployed units designated Command Units (Headhunter). */
  commandUnitIds: string[]
  /** This player's part of the setup phase; missing on matches saved before it existed. */
  setup?: WnSetup
  updatedAt: number
}

/** Which home edge a player takes: blue at the top of the scenario map, red at the bottom. */
export type SideColor = 'blue' | 'red'

/** What the Terrain Phase initiative winner takes: place the first terrain piece, or win initiative in Round 1. */
export type TerrainOption = 'place-first' | 'round-one'

/** One player's ticks and rolls in the setup phase. Each device owns its own and sends it with its side. */
export interface WnSetup {
  /** Templates placed as the scenario shows. */
  templatesPlaced: boolean
  /** The 2D6 Terrain Phase initiative roll; `attempt` goes up when a tie is rerolled. */
  roll: { value: number; attempt: number } | null
  /** Set by the roll's winner only. */
  option: TerrainOption | null
  /** Terrain pieces this player placed: piece id → when, so a piece both players tick goes to the first. */
  terrain: Record<string, number>
  /** The 250 PV deployment is locked in; the opponent sees that it is, but not what it is. */
  locked: boolean
  /** Templates checked again once all terrain is down. */
  templatesChecked: boolean
  /** Deployment finished on this device; once both players are done, the match goes on to Round 1. */
  done: boolean
  /** Both players have finished deploying, so each side's deployment is sent and shown. Stays true once set. */
  revealed: boolean
}

export type MatchRole = 'host' | 'guest'

export interface WnMatch {
  code: string
  role: MatchRole
  /** Scenario number on the roll table (1–10); the host picks it, the guest takes the host's. */
  scenario: number | null
  /** A one-off game: each player brings a single 250 PV list and deploys all of it. The host picks; the guest takes the host's. */
  oneOff?: boolean
  me: WnSide
  /** This player's saved deployments for the force, to pick from in setup; kept on this device only. */
  deployments?: WnDeployment[]
  /** The opponent's side as last received; read-only here. */
  opponent: WnSide | null
  startedAt: string
}
