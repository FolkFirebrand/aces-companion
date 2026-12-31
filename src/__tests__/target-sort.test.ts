import { NO_MARKS } from '@/lib/battle'
import { sortTargets, splitDestroyed, targetSortValue, type SortableCard } from '@/lib/target-sort'
import type { BattleMarks, Unit } from '@/lib/types'

const BASE: Unit = {
  id: 'a', nameAndVariant: 'A', unitType: 'BattleMech', pvAtSkill4: 30, size: 2, ene: false, pilotId: null, totalSpEarned: 0,
  tmm: 1, move: [{ move: 10, type: '' }], armor: 4, structure: 4, damageText: ['3', '2', '1'], overheat: 0, abilities: [],
}

function card(id: string, unit: Partial<Unit>, marks: Partial<BattleMarks> = {}, pending?: Partial<BattleMarks>): SortableCard {
  return {
    unit: { ...BASE, id, ...unit }, skill: 4,
    record: { committed: { ...NO_MARKS, ...marks }, pending: pending && { ...NO_MARKS, ...pending }, notes: '' },
  }
}

const ids = (cards: SortableCard[]) => cards.map(c => c.unit.id)

describe('target sort', () => {
  const light = card('light', { pvAtSkill4: 20, size: 1, armor: 2, damageText: ['2', '1', '0*'] })
  const heavy = card('heavy', { pvAtSkill4: 45, size: 3, armor: 8, damageText: ['4', '4', '2'] }, { armor: 6 })
  const medium = card('medium', { pvAtSkill4: 30, size: 2, armor: 5, damageText: ['3', '3', '–'] })
  const cards = [light, heavy, medium]

  it('keeps force order with no sort', () => {
    expect(ids(sortTargets(cards, { key: 'none', descending: true }))).toEqual(['light', 'heavy', 'medium'])
  })

  it('sorts high to low and low to high', () => {
    expect(ids(sortTargets(cards, { key: 'pv', descending: true }))).toEqual(['heavy', 'medium', 'light'])
    expect(ids(sortTargets(cards, { key: 'size', descending: false }))).toEqual(['light', 'medium', 'heavy'])
  })

  it('uses live armor for lost and left, the printed value for starting', () => {
    expect(ids(sortTargets(cards, { key: 'armorStart', descending: true }))).toEqual(['heavy', 'medium', 'light'])
    expect(ids(sortTargets(cards, { key: 'armorLeft', descending: true }))).toEqual(['medium', 'light', 'heavy'])
    expect(ids(sortTargets(cards, { key: 'armorLost', descending: true }))).toEqual(['heavy', 'light', 'medium'])
  })

  it('uses live damage and move, with 0* just above 0 and no value last', () => {
    expect(targetSortValue(light, 'damageL')).toBe(0.5)
    expect(ids(sortTargets(cards, { key: 'damageL', descending: true }))).toEqual(['heavy', 'light', 'medium'])
    expect(ids(sortTargets(cards, { key: 'damageL', descending: false }))).toEqual(['light', 'heavy', 'medium'])
    const hot = card('hot', {}, { heat: 2 })
    expect(targetSortValue(hot, 'mv')).toBe(6)
  })

  it('ignores pending marks until they are applied', () => {
    expect(targetSortValue(card('p', {}, {}, { armor: 3 }), 'armorLost')).toBe(0)
  })

  it('folds away units whose destruction is applied', () => {
    const dead = card('dead', {}, { structure: 4 })
    const dying = card('dying', {}, {}, { structure: 4 })
    const { active, destroyed } = splitDestroyed([light, dead, dying])
    expect(ids(active)).toEqual(['light', 'dying'])
    expect(ids(destroyed)).toEqual(['dead'])
  })
})
