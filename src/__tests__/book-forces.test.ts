import { readFileSync } from 'fs'
import { join } from 'path'
import { bookForcePv, bookForceTemplates, bookForceUnits, bookSortieFor, bookUnitPool, hasKeyword } from '@/lib/book-forces'
import type { BookSortie } from '@/lib/book-forces'
import { SCOURING_SANDS } from '@/lib/campaign-books/scouring-sands'
import { HAND_ENTERED_UNITS } from '@/lib/unit-list/emplacements'
import { UNIT_LIST } from '@/lib/unit-list/manifest'
import type { UnitListFile } from '@/lib/unit-list/convert'

// The real unit list, as the app loads it for an Opposing Force.
const catalog = JSON.parse(readFileSync(join(process.cwd(), 'public', UNIT_LIST.file), 'utf8')) as UnitListFile
const ENTRIES = [...catalog.units, ...HAND_ENTERED_UNITS]

function sortie(n: number): BookSortie {
  return SCOURING_SANDS.sorties.find(s => s.number === n)!
}

describe('Scouring Sands Opposing Forces', () => {
  it('has all 21 sorties, each with one Commander', () => {
    expect(SCOURING_SANDS.sorties.map(s => s.number)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1))
    for (const s of SCOURING_SANDS.sorties) {
      expect(bookForceUnits(s, false).filter(u => u.commander)).toHaveLength(1)
      expect(bookForceUnits(s, true).filter(u => u.commander)).toHaveLength(1)
    }
  })

  it('finds every unit on the unit list or among the hand-entered cards', () => {
    const units = SCOURING_SANDS.sorties.flatMap(s => [...s.units, ...(s.keyword?.units ?? [])])
    expect(bookForceTemplates(units, ENTRIES).missing).toEqual([])
  })

  // Where the book's printed total adds up, the units are the right variants. 05, 07, 09, 10 and 16–19 print totals
  // no choice of variants reaches; their units follow the text.
  it.each([1, 2, 3, 4, 6, 8, 12, 13, 14, 15, 20, 21])('sortie %i adds up to the book’s PV at the units’ Skills', n => {
    expect(bookForcePv(bookForceUnits(sortie(n), false), ENTRIES)).toBe(sortie(n).bookPv)
  })

  it('counts the HIDDEN RAID unit in sortie 11’s printed total', () => {
    expect(bookForcePv(bookForceUnits(sortie(11), false), ENTRIES)).toBe(323)
  })
})

describe('keyword units', () => {
  it('join sortie 5 only when the player has EARLY WARNING', () => {
    expect(bookForceUnits(sortie(5), false)).toHaveLength(6)
    expect(bookForceUnits(sortie(5), true)).toHaveLength(8)
  })

  it('join sortie 11 only when the player lacks HIDDEN RAID', () => {
    expect(bookForceUnits(sortie(11), true)).toHaveLength(8)
    expect(bookForceUnits(sortie(11), false)).toHaveLength(9)
  })

  it('take command in sortie 19 when the player lacks SENDOFF', () => {
    const withSendoff = bookForceUnits(sortie(19), true)
    expect(withSendoff.find(u => u.commander)?.unitId).toBe('BMKraken_3')

    const without = bookForceUnits(sortie(19), false)
    expect(without).toHaveLength(9)
    expect(without.filter(u => u.commander).map(u => u.unitId)).toEqual(['BMThunderboltIIC'])
  })

  it('match the campaign’s keywords ignoring case and spaces', () => {
    expect(hasKeyword(['Early warning '], 'EARLY WARNING')).toBe(true)
    expect(hasKeyword(['SENDOFF'], 'HIDDEN RAID')).toBe(false)
  })
})

describe('loading a book Opposing Force', () => {
  it('makes templates at the book’s Skill, marking the Commander and the reserve', () => {
    const { templates } = bookForceTemplates(bookForceUnits(sortie(10), false), ENTRIES)

    expect(templates.map(t => [t.baseName, t.skill, !!t.commander, !!t.reserve])).toEqual([
      ['Thunderbolt IIC', 2, true, false],
      ['Kraken (Bane) 3', 3, false, false],
      ['Thor (Summoner) H', 3, false, false],
      ['Baboon (Howler) 6', 3, false, true],
      ['Locust IIC', 3, false, true],
    ])
  })

  it('reports units it can’t find instead of failing', () => {
    expect(bookForceTemplates([{ unitId: 'nope', skill: 3 }], ENTRIES)).toEqual({ templates: [], missing: ['nope'] })
  })

  it('reads the sortie number as typed', () => {
    expect(bookSortieFor(SCOURING_SANDS, '07')?.force).toBe('Convoy Escort')
    expect(bookSortieFor(SCOURING_SANDS, 'Sortie 21')?.number).toBe(21)
    expect(bookSortieFor(SCOURING_SANDS, '22')).toBeUndefined()
    expect(bookSortieFor(SCOURING_SANDS, '')).toBeUndefined()
  })
})

describe('the book’s unit pool', () => {
  it('lists each unit and Skill once', () => {
    const pool = bookUnitPool(SCOURING_SANDS)
    const keys = pool.map(u => `${u.unitId}@${u.skill}`)

    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toContain('BMThunderboltIIC@2')
    expect(keys).toContain('BMThunderboltIIC@3')
    expect(keys).toContain('Heavy Emplacement (AC/20)@4')
    expect(pool.every(u => !u.commander && !u.deploy)).toBe(true)
  })
})
