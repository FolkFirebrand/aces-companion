import { act, renderHook } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { useMyUnitsStore } from '@/store/my-units'
import { mergeMyUnits, myUnitEntry, myUnitName, myUnitStats } from '@/lib/my-units'
import type { IncomingUnit, MyUnit, MyUnitStats } from '@/lib/my-units'
import { importForce } from '@/lib/unit-list/import-force'
import { searchUnitList, unitFromEntry } from '@/lib/unit-list/convert'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import { uploadNote, useSaveUpload } from '@/components/roster/ForceFile'

const NOW = new Date('2027-01-01T12:00:00Z')
let n = 0
const newId = () => `id${++n}`

const HELLFIRE: MyUnitStats = { unitType: 'BattleMech', pvAtSkill4: 40, size: 3, ene: false, armor: 6, structure: 5, tmm: 1, overheat: 1 }
const incoming = (name: string, unit: Partial<MyUnitStats> = {}, bv?: number): IncomingUnit => ({ name, unit: { ...HELLFIRE, ...unit }, ...(bv !== undefined ? { bv } : {}) })

beforeEach(() => {
  n = 0
  useCampaignStore.getState().resetStore()
  useMyUnitsStore.setState({ units: [], include: true })
})

describe('saving Custom Units to My Units (ADR 0013)', () => {
  it('saves a new name, and skips one whose name and stats are already there', () => {
    const first = mergeMyUnits([], [incoming('Warhammer Hellfire')], NOW, newId)
    const again = mergeMyUnits(first.units, [incoming('  warhammer   HELLFIRE ')], NOW, newId)

    expect(first.saved).toEqual(['Warhammer Hellfire'])
    expect(again.saved).toEqual([])
    expect(again.units).toHaveLength(1)
  })

  it('saves the same name with different stats as the next version, never replacing the old one', () => {
    const v1 = mergeMyUnits([], [incoming('Warhammer Hellfire')], NOW, newId)
    const v2 = mergeMyUnits(v1.units, [incoming('Warhammer Hellfire', { armor: 7 })], NOW, newId)
    const sameAsV2 = mergeMyUnits(v2.units, [incoming('Warhammer Hellfire', { armor: 7 })], NOW, newId)
    const v3 = mergeMyUnits(sameAsV2.units, [incoming('Warhammer Hellfire', { armor: 8 })], NOW, newId)

    expect(v2.versions).toEqual([{ name: 'Warhammer Hellfire', savedAs: 'Warhammer Hellfire (2)' }])
    expect(sameAsV2.saved).toEqual([])
    expect(v3.units.map(myUnitName)).toEqual(['Warhammer Hellfire', 'Warhammer Hellfire (2)', 'Warhammer Hellfire (3)'])
  })

  it('tells versions of a Classic BattleTech upload apart by BV, as it has no card stats', () => {
    const cbt = { unitType: 'BattleMech', pvAtSkill4: 0, size: 1, ene: false } as const
    const v1 = mergeMyUnits([], [incoming('Coyotl (Hellfire)', cbt, 1609)], NOW, newId)
    const same = mergeMyUnits(v1.units, [incoming('Coyotl (Hellfire)', cbt, 1609)], NOW, newId)
    const redesigned = mergeMyUnits(v1.units, [incoming('Coyotl (Hellfire)', cbt, 1702)], NOW, newId)

    expect(same.saved).toEqual([])
    expect(redesigned.saved).toEqual(['Coyotl (Hellfire) (2)'])
  })

  it('keeps one copy when an upload holds the same unit twice', () => {
    expect(mergeMyUnits([], [incoming('Laser Boat'), incoming('Laser Boat')], NOW, newId).saved).toEqual(['Laser Boat'])
  })

  it('notes what was saved and flags a new version', () => {
    useMyUnitsStore.getState().add([incoming('Warhammer Hellfire')])
    const result = { units: [], unmatched: ['Warhammer Hellfire'], custom: [{ ...incoming('Warhammer Hellfire', { armor: 9 }), index: 0 }] }

    const note = uploadNote(result, useMyUnitsStore.getState().add(result.custom))

    expect(note.saved).toBe('Saved 1 to My Units. Warhammer Hellfire differs from the one in My Units, so it was saved as Warhammer Hellfire (2).')
  })

  it('names each uploaded Custom Unit as My Units does, new version or one already there', () => {
    const row = (model: string, armor: number) => `Lance,Warhammer,${model},,4,40,,3,1,"8""",1,5,BM,${armor},3,3,2,`
    const csv = (...rows: string[]) => ['group,chassis,model,pilot,skill,PV,role,SZ,OV,MV,TMM,Str,TP,Arm,dmgS,dmgM,dmgL,specials', ...rows].join('\n')
    const saveUpload = renderHook(() => useSaveUpload()).result.current
    saveUpload(importForce(csv(row('Hellfire', 6)), []))
    saveUpload(importForce(csv(row('Hellfire', 7)), []))

    const { units } = saveUpload(importForce(csv(row('Hellfire', 7), row('Hellfire', 9), row('WHM-6R', 5)), []))

    expect(units.map(u => u.nameAndVariant)).toEqual(['Warhammer Hellfire (2)', 'Warhammer Hellfire (3)', 'Warhammer WHM-6R'])
  })
})

describe('what uploads bring into My Units', () => {
  it('keeps the card stats from MekBay’s Alpha Strike CSV', () => {
    const csv = [
      'group,chassis,model,pilot,skill,PV,role,SZ,OV,MV,TMM,Str,TP,Arm,dmgS,dmgM,dmgL,specials',
      'Lance,Homebrew,HB-1,,3,38,Skirmisher,2,1,"8""/6""j",2,4,BM,5,3,3,0*,"CASE, ENE"',
    ].join('\n')

    const { units, custom } = importForce(csv, [])

    expect(units[0]).toMatchObject({ skill: 3, pvAtSkill4: 38, size: 2, ene: true, role: 'Skirmisher' })
    expect(custom).toEqual([{
      name: 'Homebrew HB-1',
      index: 0,
      unit: expect.objectContaining({
        armor: 5, structure: 4, tmm: 2, overheat: 1, move: [{ move: 8, type: '' }, { move: 6, type: 'j' }],
        damageText: ['3', '3', '0*'], damage: { short: 3, medium: 3, long: 0, extreme: 0 }, abilities: ['CASE', 'ENE'],
      }),
    }])
  })

  it('reads a Classic BattleTech export’s gunnery as Skill, and keeps its type, tonnage and BV', () => {
    const csv = [
      'group,chassis,model,pilot,gunnery,piloting,BV,tonnage,type,components',
      'g1,Regent,(Hellfire),,3,5,2798,90,Mek,"ER PPC:RA"',
      'g1,Hover Tank,HT-1,,4,5,650,40,Tank,"SRM 6:Front"',
    ].join('\n')

    const { units, custom } = importForce(csv, [])

    expect(units.map(u => [u.unitType, u.skill, u.tonnage, u.pvAtSkill4])).toEqual([['BattleMech', 3, 90, 0], ['Combat Vehicle', 4, 40, 0]])
    expect(custom.map(c => c.bv)).toEqual([2798, 650])
    expect(custom[0].unit.armor).toBeUndefined()
  })
})

describe('My Units in the unit search', () => {
  const saved: MyUnit = { id: 'u1', baseName: 'Warhammer Hellfire', version: 2, savedAt: NOW.toISOString(), unit: { ...HELLFIRE, move: [{ move: 8, type: '' }] } }
  const listed: UnitListEntry = {
    id: 'BMWarhammer_WHM6R', chassis: 'Warhammer', model: 'WHM-6R', type: 'BM', pv: 37, size: 3, tmm: 1, move: { '': 8 },
    armor: 5, structure: 6, damage: ['3', '3', '2'], ov: 1, specials: [], factions: [[0, 1]],
  }

  it('finds them beside the unit list, but not while an availability filter is on', () => {
    const entries = [listed, myUnitEntry(saved)]

    expect(searchUnitList(entries, { text: 'warhammer' }).map(e => e.id)).toEqual(['BMWarhammer_WHM6R', 'mine:u1'])
    expect(searchUnitList(entries, { text: 'warhammer', factions: [0] }).map(e => e.id)).toEqual(['BMWarhammer_WHM6R'])
  })

  it('gives the force its own copy, still a Custom Unit', () => {
    const unit = unitFromEntry(myUnitEntry(saved))

    expect(unit).toMatchObject({ nameAndVariant: 'Warhammer Hellfire (2)', pvAtSkill4: 40, armor: 6, pilotId: null, totalSpEarned: 0 })
    expect(unit.unitListId).toBeUndefined()
  })
})

describe('My Units in Campaign Files', () => {
  it('carries them in the file, and loading adds them without removing any', () => {
    useMyUnitsStore.getState().add([incoming('Warhammer Hellfire'), incoming('Laser Boat', { pvAtSkill4: 30 })])
    const { contents } = useCampaignStore.getState().exportCampaignFile(NOW)
    const result = useCampaignStore.getState().readCampaignFile(contents)
    if (!result.ok) throw new Error(result.error)
    expect(result.file.myUnits?.map(myUnitName)).toEqual(['Warhammer Hellfire', 'Laser Boat'])

    // Another device, with one of them already and a unit of its own.
    useMyUnitsStore.setState({ units: [] })
    useMyUnitsStore.getState().add([incoming('Laser Boat', { pvAtSkill4: 30 }), incoming('Atlas Custom', { size: 4 })])
    act(() => useCampaignStore.getState().loadCampaignFile(result.file))

    expect(useMyUnitsStore.getState().units.map(myUnitName)).toEqual(['Laser Boat', 'Atlas Custom', 'Warhammer Hellfire'])
  })

  it('leaves My Units out of a file when there are none', () => {
    expect(JSON.parse(useCampaignStore.getState().exportCampaignFile(NOW).contents)).not.toHaveProperty('myUnits')
  })

  it('strips a force copy’s pilot and history before saving', () => {
    const stats = myUnitStats({ ...HELLFIRE, nameAndVariant: 'X', pilotId: 'p1', totalSpEarned: 90, skill: 2 } as never)
    expect(stats).toEqual(HELLFIRE)
  })
})
