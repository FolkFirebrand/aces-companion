// The setup phase between choosing a scenario and Round 1: sides, templates, the Terrain Phase (AS350 rules 3.0,
// Terrain Rules and Terrain Phase Order) and deployment. Numbers follow the rules book; the wording is our own.
import type { SideColor, TerrainOption, WnMatch, WnSetup, WnSide } from './types'

export const BLANK_SETUP: WnSetup = {
  templatesPlaced: false, roll: null, option: null, terrain: {}, locked: false, templatesChecked: false, done: false, revealed: false,
}

/** A side's setup. A side saved before the setup phase existed was already playing, so it counts as done and revealed. */
export function sideSetup(side: WnSide | null | undefined): WnSetup {
  if (!side) return BLANK_SETUP
  return side.setup ? { ...BLANK_SETUP, ...side.setup } : { ...BLANK_SETUP, locked: true, done: true, revealed: true }
}

export const otherColor = (color: SideColor): SideColor => (color === 'blue' ? 'red' : 'blue')

/** This device's colour and the opponent's: the host is always Red, the guest Blue. */
export function matchColors(match: Pick<WnMatch, 'role'>): { me: SideColor; opponent: SideColor } {
  const me: SideColor = match.role === 'host' ? 'red' : 'blue'
  return { me, opponent: otherColor(me) }
}

export const colorName = (color: SideColor) => (color === 'blue' ? 'Blue' : 'Red')

export type TerrainCategory = 'primary' | 'secondary'

export interface TerrainPiece {
  id: string
  category: TerrainCategory
  size: 'Large' | 'Medium' | 'Small'
  /** Recommended size across, in inches. */
  inches: number
}

/** The ten recommended pieces: five primary, five secondary. */
export const TERRAIN_PIECES: TerrainPiece[] = [
  { id: 'primary-large', category: 'primary', size: 'Large', inches: 15 },
  { id: 'primary-medium-1', category: 'primary', size: 'Medium', inches: 10 },
  { id: 'primary-medium-2', category: 'primary', size: 'Medium', inches: 10 },
  { id: 'primary-small-1', category: 'primary', size: 'Small', inches: 5 },
  { id: 'primary-small-2', category: 'primary', size: 'Small', inches: 5 },
  { id: 'secondary-large', category: 'secondary', size: 'Large', inches: 10 },
  { id: 'secondary-medium-1', category: 'secondary', size: 'Medium', inches: 7 },
  { id: 'secondary-medium-2', category: 'secondary', size: 'Medium', inches: 7 },
  { id: 'secondary-small-1', category: 'secondary', size: 'Small', inches: 5 },
  { id: 'secondary-small-2', category: 'secondary', size: 'Small', inches: 5 },
]

export const TERRAIN_TYPES: Record<TerrainCategory, { name: string; about: string; types: string[] }> = {
  primary: {
    name: 'Primary',
    about: 'Big pieces that block line of sight.',
    types: ['Hills', 'Buildings (block line of sight only; can\'t be attacked, destroyed or entered)', 'DropShips (as buildings)', 'Boulders'],
  },
  secondary: {
    name: 'Secondary',
    about: 'Smaller pieces and difficult ground.',
    types: ['Hills', 'Buildings', 'Woods', 'Water (depth 1 at most)', 'Deep snow', 'Jungle', 'Swamp', 'Mud', 'Lava', 'Boulders', 'Rough', 'Rubble', 'Craters (line of sight as water)'],
  },
}

export const PLACEMENT_RULES: string[] = [
  'Keep every piece 2" from other terrain and from every template, whatever its height.',
  'Terrain may touch the table edge but not go in either 2" deployment zone.',
  'Only hills can have terrain or templates stacked on them; a stacked template sits wholly on the hill.',
  'Stacked terrain needs a 2" step on at least one side so ground units can climb it.',
  'Rocks or buildings inside one terrain piece are part of it and ignore the 2" gap. Keep to one terrain type per piece.',
  'Round terrain heights normally.',
]

/** The Bunkers scenario also needs a clear 2" in front of each bunker's wedge. */
export const BUNKER_CLEARANCE = 'Leave 2" clear in front of each bunker\'s wedge.'

export type Who = 'me' | 'opponent'

export type TerrainRoll =
  | { state: 'rolling'; attempt: number }
  | { state: 'tie'; attempt: number }
  | { state: 'won'; winner: Who; attempt: number }

/** Where the Terrain Phase initiative stands: rolls are compared only when both are for the same attempt. */
export function terrainRoll(me: WnSetup, opponent: WnSetup): TerrainRoll {
  const mine = me.roll
  const theirs = opponent.roll
  const attempt = Math.max(mine?.attempt ?? 1, theirs?.attempt ?? 1)
  if (!mine || !theirs || mine.attempt !== theirs.attempt) return { state: 'rolling', attempt }
  if (mine.value === theirs.value) return { state: 'tie', attempt }
  return { state: 'won', winner: mine.value > theirs.value ? 'me' : 'opponent', attempt }
}

/** The attempt a new roll from this device counts for: the next one after a tie, otherwise the current one. */
export function nextRollAttempt(me: WnSetup, opponent: WnSetup): number {
  const roll = terrainRoll(me, opponent)
  return roll.state === 'tie' ? roll.attempt + 1 : roll.attempt
}

export interface TerrainOrder {
  /** Places the first terrain piece. */
  placesFirst: Who
  /** Wins initiative in Round 1. */
  roundOne: Who
}

/** Who places first and who has Round 1 initiative, once the roll's winner has picked an option. */
export function terrainOrder(me: WnSetup, opponent: WnSetup): TerrainOrder | null {
  const roll = terrainRoll(me, opponent)
  if (roll.state !== 'won') return null
  const option: TerrainOption | null = (roll.winner === 'me' ? me : opponent).option
  if (!option) return null
  const loser: Who = roll.winner === 'me' ? 'opponent' : 'me'
  return option === 'place-first'
    ? { placesFirst: roll.winner, roundOne: loser }
    : { placesFirst: loser, roundOne: roll.winner }
}

/** Who placed a piece: whoever ticked it, or the first to if both did. */
export function pieceOwner(pieceId: string, me: WnSetup, opponent: WnSetup): Who | null {
  const mine = me.terrain[pieceId]
  const theirs = opponent.terrain[pieceId]
  if (mine === undefined && theirs === undefined) return null
  if (theirs === undefined) return 'me'
  if (mine === undefined) return 'opponent'
  return mine <= theirs ? 'me' : 'opponent'
}

export function piecesPlaced(me: WnSetup, opponent: WnSetup): number {
  return TERRAIN_PIECES.filter(p => pieceOwner(p.id, me, opponent)).length
}

/** Whose turn it is to place terrain: players alternate, starting with whoever places first. */
export function nextToPlace(order: TerrainOrder | null, placed: number): Who | null {
  if (!order || placed >= TERRAIN_PIECES.length) return null
  const other: Who = order.placesFirst === 'me' ? 'opponent' : 'me'
  return placed % 2 === 0 ? order.placesFirst : other
}
