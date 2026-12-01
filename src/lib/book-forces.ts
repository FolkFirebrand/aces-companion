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

export interface BookSortie {
  number: number
  /** The force's name without the faction, e.g. "Probe". */
  force: string
  /** The PV the book prints, at the units' Skills. A few printed totals don't add up; the app shows its own sum too. */
  bookPv: number
  commandDeck: string
  startingCard: string
  units: BookUnit[]
  /** Extra units that join only if the player has (or lacks) a keyword; `takesCommand` moves the Commander to them. */
  keyword?: { name: string; addsUnitsIf: 'have' | 'lack'; units: BookUnit[]; takesCommand?: true }
}

export interface CampaignBook {
  id: string
  name: string
  faction: string
  sorties: BookSortie[]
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

/** The book units as Opposing Force templates, in book order; ids not on the unit list come back in `missing`. */
export function bookForceTemplates(units: BookUnit[], entries: UnitListEntry[]): { templates: OpposingTemplate[]; missing: string[] } {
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
    })
  }
  return { templates, missing }
}

/** The units' PV at their Skills, as the book counts it. */
export function bookForcePv(units: BookUnit[], entries: UnitListEntry[]): number {
  const byId = new Map(entries.map(e => [e.id, e]))
  return units.reduce((sum, u) => sum + pvAtSkill(byId.get(u.unitId)?.pv ?? 0, u.skill), 0)
}

/** Every distinct unit and Skill the book's Opposing Forces use, keyword units included, in order of first use. */
export function bookUnitPool(book: CampaignBook): BookUnit[] {
  const seen = new Set<string>()
  const pool: BookUnit[] = []
  for (const sortie of book.sorties) {
    for (const u of [...sortie.units, ...(sortie.keyword?.units ?? [])]) {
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
