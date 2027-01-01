// Play mode (v2): a sortie's battle, card by card. Effects are derived from the marks, never stored (ADR 0007).
// Heat and critical-hit effects follow the formulas of BattleTech Tools' Alpha Strike play mode (GPL; see NOTICE),
// checked against Alpha Strike: Commander's Edition pp. 48–53 and 126, whose wording wins where they differ.
import type { BattleMarks, DamageState, MoveHit, SortieBattle, Unit, UnitBattle } from './types'

export const NO_MARKS: BattleMarks = {
  armor: 0, structure: 0, destroyed: false, heat: 0, engine: 0, fireControl: 0, mp: 0, weapons: 0, weaponsBeforeEngine: 0, ammoHit: false, motive: [], immobilized: false,
  edgeSpent: 0, specialsUsed: {},
}

/** A Named Pilot's Edge tokens left this battle: their Edge Tokens stat less those spent, never below zero. */
export function edgeTokensLeft(tokens: number, spent: number): number {
  return Math.max(0, tokens - spent)
}

/** Heat levels 0–3, and 4 for Shutdown (S). */
export const SHUTDOWN = 4
/** The second Engine hit destroys a unit. Other critical and motive hits have no limit: the printed bubbles are only a convenience. */
export const ENGINE_DESTROYS = 2

// Records saved before heat and crits existed (#41) have only armor, structure and destroyed.
function marksOf(marks: Partial<BattleMarks> | undefined): BattleMarks {
  return { ...NO_MARKS, ...marks }
}

export function sortieBattle(battle: SortieBattle | undefined): SortieBattle {
  return battle ?? { round: 1, units: {} }
}

export function unitBattle(battle: SortieBattle | undefined, unitId: string): UnitBattle {
  const record = battle?.units[unitId]
  if (!record) return { committed: NO_MARKS, notes: '' }
  return { ...record, committed: marksOf(record.committed), pending: record.pending && marksOf(record.pending) }
}

function sameUses(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every(k => (a[k] ?? 0) === (b[k] ?? 0))
}

function sameMarks(a: BattleMarks, b: BattleMarks): boolean {
  return (Object.keys(NO_MARKS) as (keyof BattleMarks)[]).every(key =>
    key === 'specialsUsed' ? sameUses(a.specialsUsed, b.specialsUsed)
      : Array.isArray(a[key]) ? (a[key] as MoveHit[]).join() === (b[key] as MoveHit[]).join() : a[key] === b[key])
}

export type SpecialCounter = { kind: 'uses'; max: number } | { kind: 'exhaust' }

/**
 * Specials tracked during play (#55): consumables with a count in their code (BOMB#, MDS#, FUEL#, and the one-shot
 * TSEMP-O#), and exhaustible ones (RHS, ECS). Other specials are shown as plain codes.
 */
export function specialCounter(code: string): SpecialCounter | null {
  const uses = /^(BOMB|MDS|FUEL|TSEMP-O)(\d+)$/.exec(code.toUpperCase())
  if (uses) return { kind: 'uses', max: Number(uses[2]) }
  if (['RHS', 'ECS'].includes(code.toUpperCase())) return { kind: 'exhaust' }
  return null
}

/** The new uses of a special after one more use (+1) or undo (−1), kept between 0 and its limit. */
export function withSpecialUse(used: Record<string, number>, code: string, change: 1 | -1): Record<string, number> {
  const counter = specialCounter(code)
  if (!counter) return used
  const max = counter.kind === 'uses' ? counter.max : 1
  const next = Math.min(max, Math.max(0, (used[code] ?? 0) + change))
  const rest = { ...used }
  delete rest[code]
  return next ? { ...rest, [code]: next } : rest
}

/** Sets how many hits of one kind a vehicle has, keeping the order the hits happened in; new hits go last. */
export function withMotiveCount(motive: MoveHit[], kind: MoveHit, count: number): MoveHit[] {
  const current = motive.filter(m => m === kind).length
  if (count > current) return [...motive, ...Array<MoveHit>(count - current).fill(kind)]
  let toRemove = current - count
  const next = [...motive]
  for (let i = next.length - 1; i >= 0 && toRemove > 0; i--) {
    if (next[i] === kind) { next.splice(i, 1); toRemove-- }
  }
  return next
}

/**
 * Sets a vehicle's Engine hits, listing them with its motive hits so they apply in order. The first Engine hit notes
 * how many Weapons hits came before it, so damage is halved at the right point.
 */
export function withVehicleEngine(marks: Pick<BattleMarks, 'motive' | 'engine' | 'weapons' | 'weaponsBeforeEngine'>, count: number):
  Pick<BattleMarks, 'engine' | 'motive' | 'weaponsBeforeEngine'> {
  const weaponsBeforeEngine = count === 0 ? 0 : marks.engine === 0 ? marks.weapons : marks.weaponsBeforeEngine
  return { engine: count, motive: withMotiveCount(marks.motive, 'engine', count), weaponsBeforeEngine }
}

/** A vehicle's move-changing hits in the order they happened; Engine hits saved before they were listed come first. */
export function vehicleMoveHits(marks: Pick<BattleMarks, 'engine' | 'motive'>): MoveHit[] {
  const unlisted = Math.max(0, marks.engine - marks.motive.filter(m => m === 'engine').length)
  return [...Array<MoveHit>(unlisted).fill('engine'), ...marks.motive]
}

/** Removes the hit at `index` of {@link vehicleMoveHits}: the hit log's chips. */
export function withoutVehicleMoveHit(marks: Pick<BattleMarks, 'engine' | 'motive'>, index: number): Pick<BattleMarks, 'engine' | 'motive'> {
  const hits = vehicleMoveHits(marks)
  const hit = hits[index]
  if (!hit) return { engine: marks.engine, motive: marks.motive }
  const unlisted = hits.length - marks.motive.length
  const motive = index < unlisted ? marks.motive : marks.motive.filter((_, i) => i !== index - unlisted)
  return { engine: hit === 'engine' ? marks.engine - 1 : marks.engine, motive }
}

// An Engine hit halves move (rounded down); a −2" hit takes 2"; a ½ MOVE hit halves move rounded down, losing at least 2".
function moveAfter(move: number, hit: MoveHit): number {
  if (hit === 'engine') return Math.floor(move / 2)
  return Math.max(0, hit === 'minus2' ? move - 2 : Math.min(move - 2, Math.floor(move / 2)))
}

// TMM likewise: −1 for a −2" hit, and at least 1 lost to a ½ MOVE hit.
function tmmAfter(tmm: number, hit: MoveHit): number {
  if (hit === 'engine') return Math.floor(tmm / 2)
  return Math.max(0, hit === 'minus2' ? tmm - 1 : Math.min(tmm - 1, Math.floor(tmm / 2)))
}

// Only the first Engine hit slows a vehicle; the second destroys it.
function applyHits(value: number, hits: MoveHit[], after: (value: number, hit: MoveHit) => number): number[] {
  const steps = [value]
  let engineSeen = false
  for (const hit of hits) {
    const last = steps[steps.length - 1]
    steps.push(hit === 'engine' && engineSeen ? last : after(last, hit))
    if (hit === 'engine') engineSeen = true
  }
  return steps
}

/** A vehicle's move after each of its move-changing hits, starting from `move`: the hit log's running total. */
export function moveSteps(move: number, hits: MoveHit[]): number[] {
  return applyHits(move, hits, moveAfter)
}

/** What the card shows: pending marks when there are any, otherwise the committed ones. */
export function shownMarks(record: UnitBattle): BattleMarks {
  return marksOf(record.pending ?? record.committed)
}

export function hasPending(record: UnitBattle): boolean {
  return !!record.pending && !sameMarks(marksOf(record.pending), marksOf(record.committed))
}

/** Tapping pip `index` (from 0) on a track with `hits` marked: a marked pip is unmarked with those after it; an unmarked one is marked with those before it. */
export function tapPip(hits: number, index: number): number {
  return index < hits ? index : index + 1
}

/** Changes the pending marks; back to the committed marks means nothing is pending. */
export function withPending(record: UnitBattle, change: Partial<BattleMarks>): UnitBattle {
  const committed = marksOf(record.committed)
  const pending = { ...shownMarks(record), ...change }
  return sameMarks(pending, committed) ? { ...record, committed, pending: undefined } : { ...record, committed, pending }
}

type CardUnit = Pick<Unit, 'unitType' | 'armor' | 'structure' | 'tmm' | 'move' | 'damage' | 'damageText' | 'abilities'>

function hasSpecial(unit: CardUnit, code: string): boolean {
  return (unit.abilities ?? []).some(a => a.toUpperCase() === code)
}

/** An ammo critical destroys a unit outright unless it has CASE, CASEII or ENE: an automatic Truly Destroyed case. */
export function trulyDestroyedCause(marks: BattleMarks, unit: CardUnit): 'ammo' | null {
  return marks.ammoHit && !['CASE', 'CASEII', 'ENE'].some(code => hasSpecial(unit, code)) ? 'ammo' : null
}

/** What an ammo critical does to this unit, for the card. */
export function ammoHitEffect(unit: CardUnit): string {
  if (hasSpecial(unit, 'CASEII') || hasSpecial(unit, 'ENE')) return 'No effect (CASEII or ENE)'
  if (hasSpecial(unit, 'CASE')) return 'Has CASE: 1 extra damage'
  return 'No CASE: destroyed'
}

export function isDestroyed(marks: BattleMarks, unit: CardUnit): boolean {
  return marks.destroyed
    || (!!unit.structure && marks.structure >= unit.structure)
    || marks.engine >= ENGINE_DESTROYS
    || trulyDestroyedCause(marks, unit) !== null
}

/** Apply: pending marks become committed, noting the round a unit is destroyed in. */
export function commitUnit(record: UnitBattle, round: number, unit: CardUnit): UnitBattle {
  if (!record.pending) return record
  const committed = marksOf(record.pending)
  const destroyedRound = isDestroyed(committed, unit) ? (record.destroyedRound ?? round) : undefined
  return { ...record, committed, pending: undefined, destroyedRound }
}

const RANGE_MODIFIERS = [0, 2, 4] as const
export const RANGES = ['S', 'M', 'L'] as const

/** Heat and the 'Mech crit tracks apply to BattleMechs; vehicles get their own tracks (#44). */
export function usesHeatAndMechCrits(unit: Pick<Unit, 'unitType'>): boolean {
  return unit.unitType === 'BattleMech'
}

/** Combat vehicles: Engine, Fire Control, Weapons, Ammo hit and motive damage; no heat. */
export function usesVehicleCrits(unit: Pick<Unit, 'unitType'>): boolean {
  return unit.unitType === 'Combat Vehicle'
}

// Motive damage roll modifiers by movement type (MegaMek move codes).
const MOTIVE_MODIFIERS: Record<string, [string, number]> = {
  t: ['tracked', 0], n: ['naval', 0], s: ['naval', 0], w: ['wheeled', 1], h: ['hover', 1], v: ['VTOL', 2], g: ['WiGE', 2],
}

/** The motive damage roll modifier for a vehicle's movement type, for the reminder. */
export function motiveRollModifier(unit: Pick<Unit, 'move'>): string {
  const known = MOTIVE_MODIFIERS[unit.move?.[0]?.type ?? '']
  return known ? `${known[0]} +${known[1]}` : 'tracked/naval +0, wheeled/hover +1, VTOL/WiGE +2'
}

/** A hit that changes damage values: a Weapons hit (−1) or a vehicle's first Engine hit (half). */
type DamageStep = 'weapons' | 'halve'

/**
 * A damage value after its hits, in order (ASCE p. 51): a Weapons hit takes 1, to a minimum of 0; a vehicle Engine
 * hit halves it, rounded down. Minimal damage (0*) goes to 0 either way (p. 48).
 */
function damageAfterSteps(text: string, steps: DamageStep[]): string {
  if (!steps.length || !/^\d+\*?$/.test(text)) return text
  let value = text === '0*' ? 0 : parseInt(text, 10)
  for (const step of steps) value = step === 'weapons' ? Math.max(0, value - 1) : Math.floor(value / 2)
  return String(value)
}

// Specials whose damage values drop with the unit's (ASCE pp. 48, 51); ARTX is its number of pieces.
const DAMAGE_SPECIAL = /^(AC|FLK|HT|IF|LRM|SRM|TOR|REAR)((?:\d+\*?|-)(?:\/(?:\d+\*?|-))*)$/i
const ARTILLERY_SPECIAL = /^(ART[A-Z]+-)(\d+)$/i

// Splits at the commas not inside brackets: TUR(4/4/2,SRM2/2).
function topLevelParts(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') depth--
    else if (text[i] === ',' && depth === 0) { parts.push(text.slice(start, i)); start = i + 1 }
  }
  return [...parts, text.slice(start)]
}

/** A special after damage-changing hits: IF2 → IF1, TUR(4/4/2,SRM2/2) → TUR(3/3/1,SRM1/1). Others are unchanged. */
export function specialAfterSteps(code: string, steps: DamageStep[]): string {
  if (!steps.length) return code
  const values = (list: string) => list.split('/').map(v => damageAfterSteps(v, steps)).join('/')
  const turret = /^TUR\((.*)\)$/i.exec(code)
  if (turret) {
    return `${code.slice(0, 4)}${topLevelParts(turret[1]).map(p => /^[\d/*-]+$/.test(p) ? values(p) : specialAfterSteps(p, steps)).join(',')})`
  }
  const damage = DAMAGE_SPECIAL.exec(code)
  if (damage) return damage[1] + values(damage[2])
  const artillery = ARTILLERY_SPECIAL.exec(code)
  if (artillery) return artillery[1] + damageAfterSteps(artillery[2], steps)
  return code
}

// Every damage value a special carries, for "no damage left".
function specialValues(code: string): string[] {
  const turret = /^TUR\((.*)\)$/i.exec(code)
  if (turret) return topLevelParts(turret[1]).flatMap(p => /^[\d/*-]+$/.test(p) ? p.split('/') : specialValues(p))
  const damage = DAMAGE_SPECIAL.exec(code)
  if (damage) return damage[2].split('/')
  const artillery = ARTILLERY_SPECIAL.exec(code)
  return artillery ? [artillery[2]] : []
}

/** The damage-changing hits on a card, in order: a vehicle's Engine halving comes after the Weapons hits before it. */
function damageSteps(marks: BattleMarks, vehicle: boolean): DamageStep[] {
  const weapons = Array<DamageStep>(marks.weapons).fill('weapons')
  if (!vehicle || marks.engine === 0) return weapons
  const before = Math.min(marks.weaponsBeforeEngine, marks.weapons)
  return [...weapons.slice(0, before), 'halve', ...weapons.slice(before)]
}

// MP hits halve move (rounded), losing at least 2"; TMM likewise, losing at least 1.
function halved(value: number, minimumLoss: number): number {
  return Math.max(0, value - Math.max(minimumLoss, Math.round(value / 2)))
}

export interface CardReadout {
  move: string
  /** Move before any damage, shown alongside when it has changed. */
  baseMove: string
  sprint: string
  /** Ground move after damage, before heat: once it is 0, more move hits do nothing. */
  damagedMove: number | null
  /** Every damage value, specials' included, is 0: more Weapons hits do nothing. */
  noDamageLeft: boolean
  tmm: number | null
  damage: { range: (typeof RANGES)[number]; text: string; toHit: number }[]
  /** The unit's specials as printed (`code`) and after Weapons and Engine hits (`text`). */
  specials: { code: string; text: string }[]
  armorLeft: number
  structureLeft: number
  destroyed: boolean
  shutdown: boolean
  /** Alpha Strike Forced Withdrawal crippling damage. */
  crippled: boolean
  /** No armor or structure on the unit: link it to the unit list or fill the stats in. */
  missingStats: boolean
}

/** The live values on a unit's card: to-hit is Skill + range + heat + 2 per fire-control hit. */
export function cardReadout(unit: CardUnit, marks: BattleMarks, skill: number): CardReadout {
  const mech = usesHeatAndMechCrits(unit)
  const vehicle = usesVehicleCrits(unit)
  const heat = mech ? marks.heat : 0
  const mpHits = mech ? marks.mp : 0
  const fireControl = mech || vehicle ? marks.fireControl : 0
  const steps = damageSteps(marks, vehicle)
  const moveHits = vehicle ? vehicleMoveHits(marks) : []
  const immobilized = vehicle && marks.immobilized

  const baseMoves = (unit.move ?? []).map(m => ({ move: m.move, type: m.type ?? '' }))
  // Damage first (MP hits), then heat, which slows ground movement only; Shutdown stops it.
  const damagedMoves = baseMoves.map(m => {
    let move = m.move
    for (let i = 0; i < mpHits; i++) move = halved(move, 2)
    // Vehicles: Engine and motive hits apply in the order they happened.
    move = moveSteps(move, moveHits).at(-1)!
    if (immobilized) move = 0
    return { move, type: m.type }
  })
  const moves = damagedMoves.map(m => ({
    move: m.type !== 'j' || baseMoves.length === 1 ? (heat >= SHUTDOWN ? 0 : Math.max(0, m.move - heat * 2)) : m.move,
    type: m.type,
  }))
  const ground = moves[0]?.move

  let tmm = unit.tmm ?? null
  if (tmm !== null) {
    for (let i = 0; i < mpHits; i++) tmm = halved(tmm, 1)
    tmm = applyHits(tmm, moveHits, tmmAfter).at(-1)!
    if (heat >= SHUTDOWN || (baseMoves.length > 0 && ground === 0)) tmm = -4
    else if (heat >= 2) tmm = Math.max(0, tmm - 1)
  }

  const format = (list: { move: number; type: string }[]) => (list.length ? list.map(m => `${m.move}"${m.type}`).join('/') : '–')
  const damageText = unit.damageText ?? (unit.damage ? [unit.damage.short, unit.damage.medium, unit.damage.long].map(String) : ['–', '–', '–'])
  const damage = RANGES.map((range, i) => ({
    range,
    text: damageAfterSteps(damageText[i] ?? '–', steps),
    toHit: skill + RANGE_MODIFIERS[i] + heat + fireControl * 2,
  }))
  const specials = (unit.abilities ?? []).map(code => ({ code, text: specialAfterSteps(code, steps) }))
  const armorLeft = Math.max(0, (unit.armor ?? 0) - marks.armor)
  const structureLeft = Math.max(0, (unit.structure ?? 0) - marks.structure)
  const destroyed = isDestroyed(marks, unit)
  // Forced Withdrawal crippling damage (ASCE p. 126).
  const noDamage = (text: string | undefined) => text === undefined || text === '0' || text === '–'
  const crippled = !destroyed && !!unit.structure && (
    // No armor and half the starting structure (rounded up) or less; 1 structure is crippled once the armor is gone.
    (armorLeft === 0 && structureLeft <= Math.ceil(unit.structure / 2) && marks.armor + marks.structure > 0)
    // Medium and long damage down to 0, unless the card started with none at both.
    || (noDamage(damage[1].text) && noDamage(damage[2].text) && !(noDamage(damageText[1]) && noDamage(damageText[2])))
    // Unable to move from damage; heat and Shutdown pass. A unit that never moved (an emplacement) isn't crippled by it.
    || (baseMoves.some(m => m.move > 0) && damagedMoves.every(m => m.move === 0))
  )

  return {
    move: format(moves),
    baseMove: format(baseMoves),
    // Alpha Strike sprinting: half again the ground move, rounded up.
    sprint: ground ? `${Math.ceil(ground * 1.5)}"` : ground === 0 ? '0"' : '–',
    damagedMove: damagedMoves[0]?.move ?? null,
    noDamageLeft: [...damage.map(d => d.text), ...specials.flatMap(s => specialValues(s.text))].every(t => t === '0' || t === '–' || t === '-'),
    tmm,
    damage,
    specials,
    armorLeft,
    structureLeft,
    destroyed,
    shutdown: heat >= SHUTDOWN,
    crippled,
    missingStats: !unit.armor && !unit.structure,
  }
}

export interface SideSummary {
  active: number
  crippled: number
  destroyed: number
  pending: number
}

/** One side's line in play mode: how many units are active, crippled, destroyed or have pending changes (committed marks). */
export function sideSummary(cards: { unit: CardUnit; record: UnitBattle; skill: number }[]): SideSummary {
  return cards.reduce((sum, c) => {
    const readout = cardReadout(c.unit, marksOf(c.record.committed), c.skill)
    return {
      active: sum.active + (readout.destroyed ? 0 : 1),
      crippled: sum.crippled + (readout.crippled ? 1 : 0),
      destroyed: sum.destroyed + (readout.destroyed ? 1 : 0),
      pending: sum.pending + (hasPending(c.record) ? 1 : 0),
    }
  }, { active: 0, crippled: 0, destroyed: 0, pending: 0 })
}

/**
 * The Damage State a battle leaves a Fielded Unit in (After-Sortie step 3, Aces Rulebook): destroyed, crippled,
 * structure damage or criticals, armor damage only, or undamaged. Heat leaves no damage.
 */
export function battleDamageState(marks: BattleMarks, unit: CardUnit): DamageState {
  const readout = cardReadout(unit, marks, 4)
  if (readout.destroyed) return 'destroyed'
  if (readout.crippled) return 'crippled'
  if (marks.structure > 0 || marks.engine > 0 || marks.fireControl > 0 || marks.mp > 0 || marks.weapons > 0 || marks.ammoHit
    || marks.motive.length > 0 || marks.immobilized) return 'structure'
  if (marks.armor > 0) return 'armor'
  return 'undamaged'
}
