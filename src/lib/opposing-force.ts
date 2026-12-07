// A sortie's Opposing Force (v2, #40): enemy units with their stats, numbered when there are copies.
import type { OpposingListUnit, OpposingUnit, Unit } from './types'
import { pvAtSkill } from './wolfnet/rules'

export const DEFAULT_OPPOSING_SKILL = 4

export type OpposingTemplate = Omit<OpposingUnit, 'id' | 'nameAndVariant'>

/** An enemy unit's template from a unit's stats (picked from the list, custom or uploaded). */
export function opposingTemplate(unit: Omit<Unit, 'id'>, skill = DEFAULT_OPPOSING_SKILL): OpposingTemplate {
  const stats: Partial<Unit> = { ...unit }
  delete stats.pilotId
  delete stats.totalSpEarned
  delete stats.photoUrl
  delete stats.nameAndVariant
  return { ...(stats as Omit<OpposingTemplate, 'baseName' | 'skill'>), baseName: unit.nameAndVariant, skill }
}

/**
 * Adds `count` copies of a unit. Copies are numbered from 1 ("Hunchback HBK-4G 1", "… 2"); a lone unit keeps
 * its plain name, and is numbered 1 when a second copy joins it.
 */
export function addCopies(existing: OpposingUnit[], template: OpposingTemplate, count: number, newId: () => string): OpposingUnit[] {
  if (count < 1) return existing
  const base = template.baseName
  const same = existing.filter(u => u.baseName === base)
  const numbered = same.length + count > 1
  const next = existing.map(u => (numbered && same.length === 1 && u.id === same[0].id && u.nameAndVariant === base ? { ...u, nameAndVariant: `${base} 1` } : u))
  const added = Array.from({ length: count }, (_, i) => ({
    ...template, id: newId(), nameAndVariant: numbered ? `${base} ${same.length + i + 1}` : base,
  }))
  return [...next, ...added]
}

/** An enemy unit's PV at its Skill (Skill 4 when it has none), as the books count it. */
export function opposingUnitPv(unit: Pick<OpposingListUnit, 'pvAtSkill4' | 'skill'>): number {
  return pvAtSkill(unit.pvAtSkill4, unit.skill ?? DEFAULT_OPPOSING_SKILL)
}

/** The enemy units' PV, each at its Skill. */
export function opposingForcePv(units: Pick<OpposingListUnit, 'pvAtSkill4' | 'skill'>[]): number {
  return units.reduce((sum, u) => sum + opposingUnitPv(u), 0)
}

/**
 * Checks units on the campaign's Opposing Force list into a sortie's Opposing Force, one copy each (already-checked
 * units are left alone), or unchecks them, removing the copies checked from them.
 */
export function checkListUnits(
  existing: OpposingUnit[], list: OpposingListUnit[], listUnitIds: string[], checked: boolean, newId: () => string,
): OpposingUnit[] {
  if (!checked) return existing.filter(u => !u.listUnitId || !listUnitIds.includes(u.listUnitId))
  return list
    .filter(u => listUnitIds.includes(u.id) && !existing.some(e => e.listUnitId === u.id))
    .reduce((force, u) => addCopies(force, { ...opposingTemplate(u, u.skill), listUnitId: u.id }, 1, newId), existing)
}

export interface ForceGroup<T> {
  /** The book force's name; blank for units added any other way. */
  force?: string
  allied?: true
  units: T[]
}

/** Units grouped by their book force, in order of first appearance; one group when the sortie fields a single force. */
export function groupByForce<T extends Pick<OpposingUnit, 'force' | 'allied'>>(units: T[]): ForceGroup<T>[] {
  const groups: ForceGroup<T>[] = []
  for (const u of units) {
    const group = groups.find(g => g.force === u.force)
    if (group) group.units.push(u)
    else groups.push({ ...(u.force ? { force: u.force } : {}), ...(u.allied ? { allied: true as const } : {}), units: [u] })
  }
  return groups
}
