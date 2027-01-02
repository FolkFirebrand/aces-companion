import { readFileSync } from 'fs'
import { join } from 'path'
import {
  bookForceGroups, bookForceName, bookForcePv, bookForceTemplates, bookForceUnits, bookListedPv, bookPlayerTemplates, bookSortieFor, bookUnitPool, hasKeyword,
  listedPvForNumber, playerUnitCountIssue, playerUnitCountLabel,
} from '@/lib/book-forces'
import type { BookSortie } from '@/lib/book-forces'
import { SCOURING_SANDS } from '@/lib/campaign-books/scouring-sands'
import { SNOWBLIND } from '@/lib/campaign-books/snowblind'
import { CAMPAIGN_BOOKS, campaignBookFor } from '@/lib/campaign-books'
import { groupByForce, opposingForcePv } from '@/lib/opposing-force'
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
  it('has the training sortie and all 21 sorties, each with one Commander', () => {
    expect(SCOURING_SANDS.sorties.map(s => s.number)).toEqual(Array.from({ length: 22 }, (_, i) => i))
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
  // 00 prints 309; its Skill 2 units come to 306.
  it.each([1, 2, 3, 4, 6, 8, 12, 13, 14, 15, 20, 21])('sortie %i adds up to the book’s PV at the units’ Skills', n => {
    expect(bookForcePv(bookForceUnits(sortie(n), false), ENTRIES)).toBe(sortie(n).bookPv)
  })

  it('counts the HIDDEN RAID unit in sortie 11’s printed total', () => {
    expect(bookForcePv(bookForceUnits(sortie(11), false), ENTRIES)).toBe(323)
  })
})

describe('the Player Force PV', () => {
  it('is listed for every Scouring Sands sortie, as the book prints it', () => {
    expect(SCOURING_SANDS.sorties.map(s => s.playerForce?.pv)).toEqual([
      300, 180, 120, 240, 240, 300, 240, 180, 150, 360, 360, 360, 300, 200, 240, 300, 400, 300, 400, 400, 360, 300,
    ])
  })

  it('is listed for every Snowblind sortie, as the book prints it', () => {
    expect(SNOWBLIND.sorties.map(s => s.playerForce?.pv)).toEqual([
      300, 240, 240, 180, 180, 220, 200, 300, 240, 300, 250, 300, 240, 360, 300, 360, 360, 360, 400, 350, 400,
    ])
  })

  it('is 0 for a number the book has no PV for', () => {
    expect(bookListedPv(SCOURING_SANDS, '05')).toBe(300)
    expect(bookListedPv(SCOURING_SANDS, '22')).toBe(0)
    expect(bookListedPv(SNOWBLIND, '21')).toBe(0)
  })

  it('follows the Sortie Number unless the player typed their own', () => {
    expect(listedPvForNumber(SCOURING_SANDS, 0, '', '05')).toBe(300)
    expect(listedPvForNumber(SCOURING_SANDS, 180, '01', '05')).toBe(300)
    expect(listedPvForNumber(SCOURING_SANDS, 250, '01', '05')).toBe(250)
    expect(listedPvForNumber(SCOURING_SANDS, 180, '01', '22')).toBe(180)
  })

  it('checks the book’s unit counts', () => {
    const seven = sortie(7).playerForce
    const last = sortie(21).playerForce
    expect(playerUnitCountLabel(seven)).toBe('up to 6 units')
    expect(playerUnitCountLabel(last)).toBe('exactly 5 units')
    expect(playerUnitCountLabel(sortie(0).playerForce)).toBe('5–8 units')
    expect(playerUnitCountLabel(sortie(1).playerForce)).toBeNull()
    expect(playerUnitCountIssue(seven, 6)).toBeNull()
    expect(playerUnitCountIssue(seven, 7)).toBe('This sortie fields at most 6 units.')
    expect(playerUnitCountIssue(last, 4)).toBe('This sortie fields exactly 5 units.')
    expect(playerUnitCountIssue(sortie(0).playerForce, 4)).toBe('This sortie fields at least 5 units.')
    expect(playerUnitCountIssue(last, 0)).toBeNull()
  })
})

describe('00’s ready-made Player Force', () => {
  const lances = sortie(0).playerForce!.lances!

  it('finds every unit, the Recon Lance at the book’s 115 PV and the Command Lance within a point of its 193', () => {
    expect(bookPlayerTemplates(lances, ENTRIES).missing).toEqual([])
    expect(lances.map(l => bookForcePv(l.units, ENTRIES))).toEqual([192, 115])
  })

  it('loads tagged with its lance, with the Force Commander and the book’s Edge', () => {
    const { templates } = bookPlayerTemplates(lances, ENTRIES)

    expect(templates.map(t => [t.baseName, t.skill, t.force, !!t.commander, t.edgeTokens ?? 0, t.edgeAbilities ?? []])).toEqual([
      ['Atlas AS7-S4', 3, 'Command Lance', true, 0, []],
      ['Archer ARC-7C', 3, 'Command Lance', false, 0, []],
      ['Warhammer WHM-8R', 4, 'Command Lance', false, 2, ['Marksman']],
      ['Blackjack BJ-5', 4, 'Command Lance', false, 0, []],
      ['Wraith TR5', 4, 'Recon Lance', false, 0, []],
      ['Phoenix Hawk PXH-4M', 4, 'Recon Lance', false, 2, ['Jumping Jack']],
      ['Wasp WSP-5A', 4, 'Recon Lance', false, 0, []],
      ['Locust LCT-7V', 4, 'Recon Lance', false, 0, []],
    ])
  })

  it('gives Snowblind’s Edge to the Archer and the Wraith instead', () => {
    const { templates, missing } = bookPlayerTemplates(SNOWBLIND.sorties[0].playerForce!.lances!, ENTRIES)

    expect(missing).toEqual([])
    expect(templates.filter(t => t.edgeTokens).map(t => [t.baseName, t.edgeTokens, t.edgeAbilities])).toEqual([
      ['Archer ARC-7C', 2, ['Finisher']],
      ['Wraith TR5', 2, ['High Flyer']],
    ])
    expect(bookForceName(SNOWBLIND, SNOWBLIND.sorties[0])).toBe('Clan Ghost Bear Simulated Battle Star')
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
    expect(bookSortieFor(SCOURING_SANDS, '00')?.force).toBe('Simulated Battle Star')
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

describe('a loaded book force', () => {
  it('counts the same PV as the book preview', () => {
    for (const book of [SCOURING_SANDS, SNOWBLIND]) {
      for (const s of book.sorties) {
        for (const g of bookForceGroups(s, false)) {
          expect(opposingForcePv(bookForceTemplates(g.units, ENTRIES).templates)).toBe(bookForcePv(g.units, ENTRIES))
        }
      }
    }
  })
})

describe('Snowblind Opposing Forces', () => {
  const snowblind = (n: number) => SNOWBLIND.sorties.find(s => s.number === n)!
  const groups = (n: number) => bookForceGroups(snowblind(n), false)

  it('has the training sortie and sorties 1–20, each force with at most one Commander', () => {
    expect(SNOWBLIND.sorties.map(s => s.number)).toEqual(Array.from({ length: 21 }, (_, i) => i))
    for (const s of SNOWBLIND.sorties) {
      for (const g of bookForceGroups(s, false)) expect(g.units.filter(u => u.commander).length).toBeLessThanOrEqual(1)
    }
  })

  it('finds every unit', () => {
    const units = SNOWBLIND.sorties.flatMap(s => bookForceGroups(s, false).flatMap(g => g.units))
    expect(bookForceTemplates(units, ENTRIES).missing).toEqual([])
  })

  // 09, 12, 13 and 17 print totals that don't add up.
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 14, 15, 16, 18, 19, 20])('sortie %i adds up to the book’s PV, force by force', n => {
    for (const g of groups(n)) expect(bookForcePv(g.units, ENTRIES)).toBe(g.bookPv)
  })

  it('names each force with its faction, as the book prints it', () => {
    expect(groups(18).map(g => bookForceName(SNOWBLIND, g))).toEqual(['Pirate Occupation Force', 'Joiner Cavalry Star'])
    expect(groups(5).map(g => bookForceName(SNOWBLIND, g))).toEqual(['Joiners', 'Deniers'])
    expect(bookForceName(SNOWBLIND, groups(1)[0])).toBe('Trial of Refusal')
    expect(bookForceName(SCOURING_SANDS, bookForceGroups(sortie(1), false)[0])).toBe('Clan Jade Falcon Probe')
  })

  it('gives sortie 18’s two forces their own command decks and Commanders', () => {
    expect(groups(18).map(g => [g.commandDeck, g.startingCard, g.units.length, g.units.filter(u => u.commander).length]))
      .toEqual([['Pirate', 'A', 6, 1], ['MechWarrior, Rasalhague Dominion', 'A', 5, 1]])
  })

  it('marks sortie 04’s convoy allied and in Forced Withdrawal', () => {
    const [opposing, allied] = groups(4)
    expect(opposing.allied).toBeUndefined()
    expect(allied).toMatchObject({ allied: true, forcedWithdrawal: true, startingCard: 'E' })
  })

  it('tags templates with their force, so the two forces stay apart', () => {
    const [pirates, joiners] = groups(18)
    const a = bookForceTemplates(pirates.units, ENTRIES, { force: bookForceName(SNOWBLIND, pirates) }).templates
    const b = bookForceTemplates(joiners.units, ENTRIES, { force: bookForceName(SNOWBLIND, joiners) }).templates
    const grouped = groupByForce([...a, ...b])
    expect(grouped.map(g => [g.force, g.units.length])).toEqual([['Pirate Occupation Force', 6], ['Joiner Cavalry Star', 5]])

    const [, convoy] = groups(4)
    expect(bookForceTemplates(convoy.units, ENTRIES, { force: 'Joiner Convoy', allied: true }).templates.every(t => t.allied)).toBe(true)
  })

  it('pools second forces’ units too', () => {
    const keys = bookUnitPool(SNOWBLIND).map(u => `${u.unitId}@${u.skill}`)
    expect(keys).toContain('BMNovaCat_Prime@2')
    expect(keys).toContain('CVManticoreHeavyTank@3')
  })
})

describe('campaign books', () => {
  it('falls back to Scouring Sands when the campaign has none', () => {
    expect(CAMPAIGN_BOOKS.map(b => b.id)).toEqual(['scouring-sands', 'snowblind'])
    expect(campaignBookFor(undefined).id).toBe('scouring-sands')
    expect(campaignBookFor('snowblind').name).toBe('Snowblind')
  })
})
