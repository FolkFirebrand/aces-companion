// Play mode's target sort: order a side's cards by a stat to pick targets. Live values are the card's applied marks
// (pending marks don't move a card until they are applied); "starting" values are the printed ones.
import { cardReadout } from './battle'
import type { Unit, UnitBattle } from './types'

export type TargetSortKey =
  | 'none' | 'pv' | 'size' | 'mv' | 'tmm'
  | 'armorStart' | 'armorLost' | 'armorLeft' | 'structureStart' | 'structureLost' | 'structureLeft'
  | 'damageS' | 'damageM' | 'damageL'

export interface TargetSort {
  key: TargetSortKey
  /** High to low unless false. */
  descending: boolean
}

export const NO_SORT: TargetSort = { key: 'none', descending: true }

export const TARGET_SORT_OPTIONS: { key: TargetSortKey; label: string }[] = [
  { key: 'none', label: 'Force order' },
  { key: 'pv', label: 'PV' },
  { key: 'size', label: 'Size' },
  { key: 'mv', label: 'MV' },
  { key: 'tmm', label: 'TMM' },
  { key: 'armorStart', label: 'Armor · starting' },
  { key: 'armorLost', label: 'Armor · lost' },
  { key: 'armorLeft', label: 'Armor · left' },
  { key: 'structureStart', label: 'Structure · starting' },
  { key: 'structureLost', label: 'Structure · lost' },
  { key: 'structureLeft', label: 'Structure · left' },
  { key: 'damageS', label: 'Damage · S' },
  { key: 'damageM', label: 'Damage · M' },
  { key: 'damageL', label: 'Damage · L' },
]

export interface SortableCard {
  unit: Unit
  record: UnitBattle
  skill: number
  /** The PV the card shows; PV at Skill 4 when not given. */
  pv?: number
}

// Minimal damage (0*) sorts just above 0; no value (–) has no place and goes last.
function damageValue(text: string): number | null {
  if (text === '0*') return 0.5
  const n = parseInt(text, 10)
  return Number.isFinite(n) ? n : null
}

/** A card's value for a sort key, or null when it has none (those go last). */
export function targetSortValue(card: SortableCard, key: TargetSortKey): number | null {
  const { unit } = card
  const live = cardReadout(unit, card.record.committed, card.skill)
  switch (key) {
    case 'none': return null
    case 'pv': return card.pv ?? unit.pvAtSkill4 ?? null
    case 'size': return unit.size ?? null
    case 'mv': {
      const n = parseInt(live.move, 10)
      return Number.isFinite(n) ? n : null
    }
    case 'tmm': return live.tmm
    case 'armorStart': return unit.armor ?? null
    case 'armorLost': return unit.armor ? unit.armor - live.armorLeft : null
    case 'armorLeft': return unit.armor ? live.armorLeft : null
    case 'structureStart': return unit.structure ?? null
    case 'structureLost': return unit.structure ? unit.structure - live.structureLeft : null
    case 'structureLeft': return unit.structure ? live.structureLeft : null
    case 'damageS': return damageValue(live.damage[0].text)
    case 'damageM': return damageValue(live.damage[1].text)
    case 'damageL': return damageValue(live.damage[2].text)
  }
}

/** Sorts cards by a key; ties and cards with no value keep their force order, the latter at the end. */
export function sortTargets<C extends SortableCard>(cards: C[], sort: TargetSort): C[] {
  if (sort.key === 'none') return cards
  const valued = cards.map((card, index) => ({ card, index, value: targetSortValue(card, sort.key) }))
  return valued.sort((a, b) => {
    if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1
    return (sort.descending ? b.value - a.value : a.value - b.value) || a.index - b.index
  }).map(v => v.card)
}

/** Cards still in the fight, and those whose destruction is applied, which play mode folds away. */
export function splitDestroyed<C extends SortableCard>(cards: C[]): { active: C[]; destroyed: C[] } {
  const destroyed = cards.filter(c => cardReadout(c.unit, c.record.committed, c.skill).destroyed)
  return { active: cards.filter(c => !destroyed.includes(c)), destroyed }
}
