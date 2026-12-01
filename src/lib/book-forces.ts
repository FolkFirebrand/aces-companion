// Campaign book Opposing Forces: each sortie's enemy units as its Campaign Book entry lists them, to load in Sortie
// Setup step 6 or onto the campaign's Opposing Force list. Only the mechanics are kept (units, Skill, deck, deployment),
// never the book's text.
import { opposingTemplate } from './opposing-force'
import type { OpposingTemplate } from './opposing-force'
import { unitFromEntry } from './unit-list/convert'
import type { UnitListEntry } from './unit-list/convert'
import { pvAtSkill } from './wolfnet/rules'

/** How a unit comes onto the table: placed as the book's map shows (the default), entering later, or held back. */
export type BookDeployment = 'shown' | 'enters' | 'reserve' | 'special'

export interface BookUnit {
  /** The unit list id, or a hand-entered card's id. */
  unitId: string
  skill: number
  /** The AI deck the unit draws from; units sharing one are a group. Emplacements have none. */
  deck?: string
  commander?: true
  deploy?: BookDeployment
}

/** One force the book lists for a sortie, with its own command deck. */
export interface BookForceGroup {
  /** The force's name without the faction, e.g. "Probe". */
  force: string
  /** The faction, when it differs from the book's (Snowblind's Pirates, Joiners and Deniers); blank for none. */
  faction?: string
  /** The PV the book prints, at the units' Skills. A few printed totals don't add up; the app shows its own sum too. */
  bookPv: number
  commandDeck: string
  startingCard: string
  units: BookUnit[]
  /** Fights on the player's side, though the Aces deck runs it. */
  allied?: true
  /** The force starts the sortie in Forced Withdrawal. */
  forcedWithdrawal?: true
}

export interface BookSortie extends BookForceGroup {
  number: number
  /** Extra units that join only if the player has (or lacks) a keyword; `takesCommand` moves the Commander to them. */
  keyword?: { name: string; addsUnitsIf: 'have' | 'lack'; units: BookUnit[]; takesCommand?: true }
  /** A second force in the same sortie (Snowblind 04, 05 and 18), listed after the first. */
  otherForces?: BookForceGroup[]
}

export interface CampaignBook {
  id: string
  name: string
  /** The faction every force belongs to, unless a force names its own. */
  faction: string
  sorties: BookSortie[]
}

/** A force's full name as the book prints it, e.g. "Pirate Occupation Force". */
export function bookForceName(book: CampaignBook, group: BookForceGroup): string {
  return [group.faction ?? book.faction, group.force].filter(Boolean).join(' ')
}

/** Every force a sortie fields, the first with its keyword units applied; one entry for most sorties. */
export function bookForceGroups(sortie: BookSortie, hasKeyword: boolean): BookForceGroup[] {
  return [{ ...sortie, units: bookForceUnits(sortie, hasKeyword) }, ...(sortie.otherForces ?? [])]
}

/** The units a sortie fields: its own, plus the keyword units when they apply (who then take command if the book says so). */
export function bookForceUnits(sortie: BookSortie, hasKeyword: boolean): BookUnit[] {
  const k = sortie.keyword
  if (!k || hasKeyword !== (k.addsUnitsIf === 'have')) return sortie.units
  const base = k.takesCommand ? sortie.units.map(u => { const rest = { ...u }; delete rest.commander; return rest }) : sortie.units
  return [...base, ...k.units]
}

/** Whether the campaign's keywords (typed in After-Sortie step 2) include this one, ignoring case and spaces. */
export function hasKeyword(keywords: string[], name: string): boolean {
  const want = name.trim().toUpperCase()
  return keywords.some(k => k.trim().toUpperCase() === want)
}

/**
 * The book units as Opposing Force templates, in book order; ids not on the unit list come back in `missing`. `group`
 * labels each unit with its force, for a sortie with more than one.
 */
export function bookForceTemplates(
  units: BookUnit[], entries: UnitListEntry[], group?: { force: string; allied?: true },
): { templates: OpposingTemplate[]; missing: string[] } {
  const byId = new Map(entries.map(e => [e.id, e]))
  const templates: OpposingTemplate[] = []
  const missing: string[] = []
  for (const u of units) {
    const entry = byId.get(u.unitId)
    if (!entry) { missing.push(u.unitId); continue }
    templates.push({
      ...opposingTemplate(unitFromEntry(entry), u.skill),
      ...(u.commander ? { commander: true as const } : {}),
      ...(u.deploy === 'reserve' ? { reserve: true as const } : {}),
      ...(group ? { force: group.force } : {}),
      ...(group?.allied ? { allied: true as const } : {}),
    })
  }
  return { templates, missing }
}

/** The units' PV at their Skills, as the book counts it. */
export function bookForcePv(units: BookUnit[], entries: UnitListEntry[]): number {
  const byId = new Map(entries.map(e => [e.id, e]))
  return units.reduce((sum, u) => sum + pvAtSkill(byId.get(u.unitId)?.pv ?? 0, u.skill), 0)
}

/** Every distinct unit and Skill the book's sorties field, keyword units and second forces included, in order of first use. */
export function bookUnitPool(book: CampaignBook): BookUnit[] {
  const seen = new Set<string>()
  const pool: BookUnit[] = []
  for (const sortie of book.sorties) {
    for (const u of [...sortie.units, ...(sortie.keyword?.units ?? []), ...(sortie.otherForces ?? []).flatMap(g => g.units)]) {
      const key = `${u.unitId}@${u.skill}`
      if (seen.has(key)) continue
      seen.add(key)
      pool.push({ unitId: u.unitId, skill: u.skill })
    }
  }
  return pool
}

/** A sortie number as typed ("1", "01", "Sortie 5") to the book's sortie, if it has one. */
export function bookSortieFor(book: CampaignBook, sortieNumber: string): BookSortie | undefined {
  const n = parseInt(sortieNumber.replace(/\D+/g, ''), 10)
  return book.sorties.find(s => s.number === n)
}
