// My Units: the Custom Units saved on this device from past uploads, shared by every campaign and carried in
// Campaign Files. MekBay's exports give no unit id, so a unit is its name and stats together (ADR 0013).
import type { Unit } from './types'
import type { ListTypeCode, UnitListEntry } from './unit-list/convert'

/** A Custom Unit's stats as My Units keeps them: everything a force's copy gets, less its pilot and history. */
export type MyUnitStats = Omit<Unit, 'id' | 'nameAndVariant' | 'pilotId' | 'totalSpEarned' | 'currentSkill' | 'unitListId' | 'photoUrl'>

export interface MyUnit {
  id: string
  /** The name as uploaded; a second version of it shows as "Name (2)". */
  baseName: string
  version: number
  savedAt: string
  unit: MyUnitStats
  /** A Classic BattleTech export's BV, which stands in for the card stats it lacks when telling versions apart. */
  bv?: number
}

/** A Custom Unit as an upload brings it in. */
export interface IncomingUnit {
  name: string
  unit: MyUnitStats
  bv?: number
}

export interface MyUnitsMerge {
  units: MyUnit[]
  /** Names of the units saved, as My Units shows them. */
  saved: string[]
  /** New versions of a name already in My Units, and the name each was saved as. */
  versions: { name: string; savedAs: string }[]
  /** For each incoming unit, the name it has in My Units, whether just saved or already there ('' for a blank name). */
  names: string[]
}

/** The id prefix that marks a My Units entry among the unit list's. */
export const MY_UNIT_PREFIX = 'mine:'

export const myUnitName = (m: Pick<MyUnit, 'baseName' | 'version'>) => (m.version > 1 ? `${m.baseName} (${m.version})` : m.baseName)

const sameName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** What makes two units with one name the same design (ADR 0013). */
function fingerprint(unit: MyUnitStats, bv: number | undefined): string {
  return JSON.stringify([
    unit.unitType, unit.size, unit.pvAtSkill4, unit.ene, unit.tonnage ?? null, bv ?? null,
    unit.tmm ?? null, [...(unit.move ?? [])].map(m => `${m.move}${m.type}`).sort(), unit.armor ?? null, unit.structure ?? null,
    unit.damageText ?? (unit.damage ? [unit.damage.short, unit.damage.medium, unit.damage.long] : null), unit.overheat ?? null,
    [...(unit.abilities ?? [])].sort(),
  ])
}

/** The stats a Custom Unit in a force or upload carries into My Units. */
export function myUnitStats(unit: Omit<Unit, 'id'> & { skill?: number; bv?: number }): MyUnitStats {
  const stats: Partial<Unit> & { skill?: number; bv?: number } = { ...unit }
  for (const key of ['nameAndVariant', 'pilotId', 'totalSpEarned', 'currentSkill', 'unitListId', 'photoUrl', 'skill', 'bv'] as const) delete stats[key]
  return stats as MyUnitStats
}

/**
 * Adds uploaded Custom Units to My Units. One with a name and stats already there changes nothing; the same name with
 * different stats is saved as the next version; nothing is ever replaced or removed.
 */
export function mergeMyUnits(existing: MyUnit[], incoming: IncomingUnit[], now: Date, newId: () => string): MyUnitsMerge {
  const units = [...existing]
  const result: MyUnitsMerge = { units, saved: [], versions: [], names: [] }
  for (const { name, unit, bv } of incoming) {
    const baseName = name.trim()
    if (!baseName) {
      result.names.push('')
      continue
    }
    const sameNamed = units.filter(m => sameName(m.baseName) === sameName(baseName))
    const print = fingerprint(unit, bv)
    const there = sameNamed.find(m => fingerprint(m.unit, m.bv) === print)
    if (there) {
      result.names.push(myUnitName(there))
      continue
    }
    const version = sameNamed.length ? Math.max(...sameNamed.map(m => m.version)) + 1 : 1
    const saved: MyUnit = { id: newId(), baseName: sameNamed[0]?.baseName ?? baseName, version, savedAt: now.toISOString(), unit, ...(bv !== undefined ? { bv } : {}) }
    units.push(saved)
    result.saved.push(myUnitName(saved))
    result.names.push(myUnitName(saved))
    if (version > 1) result.versions.push({ name: baseName, savedAs: myUnitName(saved) })
  }
  return result
}

/** The My Units records in a Campaign File, skipping anything that isn't one. */
export function readMyUnits(value: unknown): MyUnit[] {
  if (!Array.isArray(value)) return []
  return value.filter((m): m is MyUnit => typeof m === 'object' && m !== null
    && typeof m.id === 'string' && typeof m.baseName === 'string' && typeof m.version === 'number'
    && typeof m.unit === 'object' && m.unit !== null && typeof m.unit.unitType === 'string')
}

const TYPE_CODES: Record<Unit['unitType'], ListTypeCode> = {
  BattleMech: 'BM', 'Combat Vehicle': 'CV', 'Battle Armor': 'BA', 'Conventional Infantry': 'CI', Emplacement: 'BD',
}

/** Whether a Custom Unit came with its Alpha Strike card stats (a Classic BattleTech export has none). */
export const hasCardStats = (unit: MyUnitStats) => unit.armor !== undefined && unit.structure !== undefined

/** A My Units entry in the shape of the unit list's, so the search can list, filter and sort it with the rest. */
export function myUnitEntry(m: MyUnit): UnitListEntry {
  const u = m.unit
  return {
    id: `${MY_UNIT_PREFIX}${m.id}`,
    chassis: myUnitName(m),
    model: '',
    type: TYPE_CODES[u.unitType] ?? 'BM',
    pv: u.pvAtSkill4,
    size: u.size,
    tmm: u.tmm ?? 0,
    move: Object.fromEntries((u.move ?? []).map(({ type, move }) => [type, move])),
    armor: u.armor ?? 0,
    structure: u.structure ?? 0,
    damage: u.damageText ?? (u.damage ? [String(u.damage.short), String(u.damage.medium), String(u.damage.long)] : ['0', '0', '0']),
    ov: u.overheat ?? 0,
    specials: u.abilities ?? [],
    ...(u.role ? { role: u.role } : {}),
    ...(u.tonnage ? { tons: u.tonnage } : {}),
    ...(u.iconPath ? { icon: u.iconPath } : {}),
    myUnit: m,
  }
}
