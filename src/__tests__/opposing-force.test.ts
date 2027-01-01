import { act } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { selectCampaignLog, selectWarchestBalance } from '@/store/selectors'
import { ALL_STEP_IDS } from '@/lib/steps'
import { addCopies, checkListUnits, opposingForcePv, opposingTemplate } from '@/lib/opposing-force'
import { CBT_EXPORT_WARNING, forceFileContents, importForce } from '@/lib/unit-list/import-force'
import { convertCatalog } from '@/lib/unit-list/convert'
import type { CatalogUnit } from '@/lib/unit-list/convert'
import { myUnitStats } from '@/lib/my-units'
import type { OpposingListUnit, OpposingUnit, Unit } from '@/lib/types'

function store() {
  return useCampaignStore.getState()
}

const HUNCHBACK: Omit<Unit, 'id'> = {
  nameAndVariant: 'Hunchback HBK-4G', unitType: 'BattleMech', pvAtSkill4: 39, size: 2, ene: false, pilotId: null, totalSpEarned: 0,
  armor: 6, structure: 5, tmm: 1, move: [{ move: 8, type: '' }],
}
const JENNER: Omit<Unit, 'id'> = { ...HUNCHBACK, nameAndVariant: 'Jenner JR7-D', pvAtSkill4: 23, size: 1 }

let ids = 0
const newId = () => `o${++ids}`
const names = (units: OpposingUnit[]) => units.map(u => u.nameAndVariant)

describe('numbering copies', () => {
  it('keeps a lone unit’s plain name, and numbers copies from 1 when a second joins', () => {
    const one = addCopies([], opposingTemplate(HUNCHBACK), 1, newId)
    expect(names(one)).toEqual(['Hunchback HBK-4G'])

    expect(names(addCopies(one, opposingTemplate(HUNCHBACK), 2, newId))).toEqual(['Hunchback HBK-4G 1', 'Hunchback HBK-4G 2', 'Hunchback HBK-4G 3'])
  })

  it('numbers each kind of unit separately, and leaves a renamed unit’s name alone', () => {
    let force = addCopies([], opposingTemplate(HUNCHBACK), 1, newId)
    force = force.map(u => ({ ...u, nameAndVariant: 'Big Hunch' }))
    force = addCopies(force, opposingTemplate(JENNER), 2, newId)
    force = addCopies(force, opposingTemplate(HUNCHBACK), 1, newId)

    expect(names(force)).toEqual(['Big Hunch', 'Jenner JR7-D 1', 'Jenner JR7-D 2', 'Hunchback HBK-4G 2'])
    expect(opposingForcePv(force)).toBe(39 + 23 + 23 + 39)
  })

  it('counts each enemy unit’s PV at its Skill, and Skill 4 when it has none', () => {
    const force = [...addCopies([], opposingTemplate(HUNCHBACK, 3), 1, newId), ...addCopies([], opposingTemplate(JENNER, 5), 1, newId)]
    expect(opposingForcePv(force)).toBe(47 + 21)
    expect(opposingForcePv([HUNCHBACK])).toBe(39)
  })

  it('give enemy units Skill 4 unless set', () => {
    expect(opposingTemplate(HUNCHBACK).skill).toBe(4)
    expect(opposingTemplate(HUNCHBACK, 3).skill).toBe(3)
  })
})

describe('the Opposing Force in a sortie', () => {
  let sortieId = ''
  beforeEach(() => {
    store().resetStore()
    act(() => { sortieId = store().addSortie() })
  })
  const force = () => store().campaign.sorties.find(s => s.id === sortieId)!.opposingForce ?? []

  it('can be added to, renamed, given a Skill and trimmed while the sortie is a draft', () => {
    act(() => {
      store().addOpposingCopies(sortieId, opposingTemplate(HUNCHBACK), 2)
      store().addOpposingCopies(sortieId, opposingTemplate(JENNER), 1)
    })
    const [first, second] = force()
    act(() => {
      store().updateOpposingUnit(sortieId, first.id, { nameAndVariant: 'Hunchback (left flank)', skill: 3 })
      store().removeOpposingUnit(sortieId, second.id)
    })

    expect(force().map(u => [u.nameAndVariant, u.skill])).toEqual([['Hunchback (left flank)', 3], ['Jenner JR7-D', 4]])
  })

  it('never joins the Player Force or touches the Warchest and Campaign Log, and is kept on completion and reopen', () => {
    const warchest = selectWarchestBalance(store().campaign)
    act(() => {
      store().updateSortie(sortieId, { primaryObjective: 100 })
      store().addOpposingCopies(sortieId, opposingTemplate(HUNCHBACK), 3)
      ALL_STEP_IDS.forEach(step => store().setStepDone(sortieId, step, true))
      store().completeSortie(sortieId)
    })

    expect(store().campaign.units).toEqual([])
    expect(selectCampaignLog(store().campaign)[0].earnings).toBe(100)
    expect(selectWarchestBalance(store().campaign)).toBe(warchest + 100)
    expect(force()).toHaveLength(3)

    act(() => store().addOpposingCopies(sortieId, opposingTemplate(JENNER), 1))
    expect(force()).toHaveLength(3)

    act(() => store().reopenSortie(sortieId))
    expect(force()).toHaveLength(3)
  })
})

describe('uploading a force', () => {
  const catalog = (name: string, chassis: string, model: string): CatalogUnit => ({
    name, chassis, model, type: 'Mek', role: 'Brawler', tons: 50, omni: 0, icon: 'meks/x.png',
    as: { TP: 'BM', PV: 39, SZ: 2, TMM: 1, MVm: { '': 8 }, Arm: 6, Str: 5, OV: 0, dmg: { dmgS: '4', dmgM: '4', dmgL: '0*' }, specials: ['AC2/2/-'] },
  })
  const LIST = convertCatalog([catalog('BMHunchback_HBK4G', 'Hunchback', 'HBK-4G'), catalog('BMJenner_JR7D', 'Jenner', 'JR7-D')])

  it('reads a MegaMek .mul, linking units to the unit list and taking Skill from gunnery', () => {
    const mul = `<?xml version="1.0" encoding="UTF-8"?>
<unit version="0.50">
  <entity chassis="Hunchback" model="HBK-4G" type="Biped"><pilot name="A" gunnery="3" piloting="4"/></entity>
  <entity chassis="Jenner" model="JR7-D" type="Biped"><pilot name="B" gunnery="4" piloting="5"/></entity>
  <entity chassis="Homebrew" model="HB-1" type="Biped"/>
</unit>`

    const { units, unmatched } = importForce(mul, LIST)

    expect(units.map(u => [u.nameAndVariant, u.unitListId, u.skill])).toEqual([
      ['Hunchback HBK-4G', 'BMHunchback_HBK4G', 3], ['Jenner JR7-D', 'BMJenner_JR7D', 4], ['Homebrew HB-1', undefined, undefined],
    ])
    expect(units[0]).toMatchObject({ pvAtSkill4: 39, armor: 6, structure: 5, damageText: ['4', '4', '0*'] })
    expect(unmatched).toEqual(['Homebrew HB-1'])
  })

  it('reads a Unit Builder file, linking units whose name is on the unit list', () => {
    const builder = JSON.stringify({ members: [
      { name: 'Jenner JR7-D', type: 'BM', basePoints: 23, size: 1 },
      { name: 'Laser Boat', type: 'BM', basePoints: 30, size: 2, abilities: ['ENE'] },
    ] })

    const { units, unmatched } = importForce(builder, LIST)

    expect(units.map(u => [u.nameAndVariant, u.unitListId])).toEqual([['Jenner JR7-D', 'BMJenner_JR7D'], ['Laser Boat', undefined]])
    expect(unmatched).toEqual(['Laser Boat'])
  })

  it('round-trips the app’s own force file', () => {
    const units = [{ ...HUNCHBACK, unitListId: 'BMHunchback_HBK4G', skill: 3 }, { ...JENNER }]

    expect(importForce(forceFileContents(units, 'opposing'), LIST)).toEqual({
      units, unmatched: ['Jenner JR7-D'], custom: [{ name: 'Jenner JR7-D', unit: myUnitStats(JENNER), index: 1 }],
    })
  })

  it('reads MekBay’s CSV export, taking Skill from the file and stats for units not on the unit list', () => {
    const header = 'group,chassis,model,pilot,skill,adjustedPV,armorDamage,structureDamage,destroyed,year,PV,cost,level,techBase,techRating,source,publishedRS,tags,role,SZ,usesOV,OV,MV,TMM,usesTh,Th,Str,TP,Arm,usesE,dmgS,dmgM,dmgL,dmgE,specials,usesArcs'
    const csv = '﻿' + [
      header,
      'Point,Hunchback,HBK-4G,,3,47,0,0,FALSE,3025,39,1,Introductory,Inner Sphere,D/C-E-D-C,TRO,TRO,,Brawler,2,TRUE,0,"8""",1,FALSE,,5,BM,6,FALSE,4,4,0,0,"AC2/2/-, ENE",FALSE',
      'Point,Atlas,AS7-00 (Jurn),,4,51,0,0,FALSE,3081,51,25128000,Advanced,Inner Sphere,E/X-X-F-E,XTR:Periphery,XTR:Periphery,,Sniper,4,TRUE,0,"6""",1,FALSE,,4,BM,10,FALSE,4,4,4,0,"ARM, CASEII, IF1, MHQ1, PRB, RCN, RSD2",FALSE',
    ].join('\r\n') + '\r\n'

    const { units, unmatched } = importForce(csv, LIST)

    expect(units.map(u => [u.nameAndVariant, u.unitListId, u.skill])).toEqual([
      ['Hunchback HBK-4G', 'BMHunchback_HBK4G', 3], ['Atlas AS7-00 (Jurn)', undefined, 4],
    ])
    expect(units[1]).toMatchObject({ unitType: 'BattleMech', pvAtSkill4: 51, size: 4, ene: false })
    expect(unmatched).toEqual(['Atlas AS7-00 (Jurn)'])
  })

  it('warns that MekBay’s Classic BattleTech export has no PV for units not on the unit list', () => {
    const header = 'group,chassis,model,pilot,gunnery,piloting,wounds,BV,totalBV,year,tonnage,type,armor,structure,walk,jump,components'
    const row = (chassis: string, model: string) => `Lance,${chassis},${model},,4,5,0,1000,1000,3025,55,Mek,100,50,5,0,"Medium Laser:RA"`

    const mixed = importForce([header, row('Hunchback', 'HBK-4G'), row('Warhammer', 'Hellfire')].join('\n'), LIST)
    expect(mixed.units[1]).toMatchObject({ nameAndVariant: 'Warhammer Hellfire', pvAtSkill4: 0 })
    expect(mixed.warning).toBe(CBT_EXPORT_WARNING)

    expect(importForce([header, row('Hunchback', 'HBK-4G')].join('\n'), LIST).warning).toBeUndefined()
  })

  it('explains when a file is not a force, or holds no units', () => {
    expect(() => importForce('{"hello": 1}', LIST)).toThrow(/not a force file/)
    expect(() => importForce('nonsense', LIST)).toThrow(/could not be read/)
    expect(() => importForce('<unit version="0.50"></unit>', LIST)).toThrow(/No units were found/)
    expect(() => importForce('group,chassis,model,skill\n', LIST)).toThrow(/No units were found/)
  })
})

describe('the Opposing Force list', () => {
  const LIST: OpposingListUnit[] = [
    { ...HUNCHBACK, id: 'l1' }, { ...HUNCHBACK, id: 'l2' }, { ...JENNER, id: 'l3', skill: 2 },
  ]

  it('checks units into a sortie once each, numbering copies and keeping a file’s Skill', () => {
    let force = checkListUnits([], LIST, ['l1', 'l3'], true, newId)
    force = checkListUnits(force, LIST, ['l1', 'l2', 'l3'], true, newId)

    expect(force.map(u => [u.nameAndVariant, u.listUnitId, u.skill])).toEqual([
      ['Hunchback HBK-4G 1', 'l1', 4], ['Jenner JR7-D', 'l3', 2], ['Hunchback HBK-4G 2', 'l2', 4],
    ])
  })

  it('unchecks only the units checked from the list', () => {
    const added = addCopies([], opposingTemplate(JENNER), 1, newId)
    const force = checkListUnits(added, LIST, ['l1', 'l3'], true, newId)

    expect(checkListUnits(force, LIST, ['l1', 'l3'], false, newId).map(u => u.listUnitId)).toEqual([undefined])
  })

  it('can be edited from the Opposing Force Roster at any time; sorties keep units already checked', () => {
    store().resetStore()
    let sortieId = ''
    act(() => {
      store().addOpposingListUnit(LIST[0])
      store().addOpposingListUnit(LIST[2])
      sortieId = store().addSortie()
      store().checkOpposingListUnits(sortieId, ['l1'], true)
      store().removeOpposingListUnit('l1')
    })

    expect(store().campaign.opposingForceList).toEqual([LIST[2]])
    expect(store().campaign.sorties.find(s => s.id === sortieId)!.opposingForce!.map(u => u.listUnitId)).toEqual(['l1'])
  })

  it('is checked from Sortie Setup step 6 while the sortie is a draft', () => {
    store().resetStore()
    let sortieId = ''
    act(() => {
      useCampaignStore.setState(s => ({ campaign: { ...s.campaign, opposingForceList: LIST } }))
      sortieId = store().addSortie()
      store().checkOpposingListUnits(sortieId, ['l1', 'l2', 'l3'], true)
      store().checkOpposingListUnits(sortieId, ['l2'], false)
    })

    const force = store().campaign.sorties.find(s => s.id === sortieId)!.opposingForce ?? []
    expect(force.map(u => u.listUnitId)).toEqual(['l1', 'l3'])
    expect(store().campaign.opposingForceList).toEqual(LIST)
  })
})
