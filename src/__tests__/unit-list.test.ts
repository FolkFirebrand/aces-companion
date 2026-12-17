import { act } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { selectSortieUnit, selectWarchestBalance } from '@/store/selectors'
import type { PurchaseEntry } from '@/lib/types'
import { ERAS, convertCatalog, isAcesType, matchMulUnits, mulDataProblems, omniConfigurations, searchUnitList, sortUnitList, specialCode, unitFromEntry, unitListFactions, unitListName, unitListRoles, unitListSpecials } from '@/lib/unit-list/convert'
import { ALL_STEP_IDS } from '@/lib/steps'
import type { CatalogUnit, MulData, MulUnit } from '@/lib/unit-list/convert'
import { unitIconUrl } from '@/lib/unit-list/icons'
import { UNIT_LIST } from '@/lib/unit-list/manifest'
import { EMPLACEMENTS } from '@/lib/unit-list/emplacements'

// Small samples in the format of MegaMek's generated catalog (as published by MekBay).
function catalogUnit(name: string, chassis: string, model: string, as: Partial<CatalogUnit['as']>, extra: Partial<CatalogUnit> = {}): CatalogUnit {
  return {
    name, chassis, model, type: 'Mek', role: 'Juggernaut', tons: 100, omni: 0,
    as: { TP: 'BM', PV: 52, SZ: 4, TMM: 1, MVm: { '': 6 }, Arm: 10, Str: 8, OV: 0, dmg: { dmgS: '5', dmgM: '5', dmgL: '2' }, specials: ['IF1', 'REAR1/1/-'], ...as },
    ...extra,
  }
}

const ATLAS = catalogUnit('BMAtlas_AS7D', 'Atlas', 'AS7-D', {}, { icon: 'meks/Atlas.png' })
const GOTH_A = catalogUnit('Goth_A', 'Goth', 'A', { PV: 40, SZ: 2, specials: ['ENE', 'OMNI'] }, { omni: 1, role: 'Striker' })
const GOTH_B = catalogUnit('Goth_B', 'Goth', 'B', { PV: 43, SZ: 2, specials: ['OMNI'] }, { omni: 1, role: 'Striker' })
const BANSHEE_VEHICLE = catalogUnit('Demolisher_Tank', 'Demolisher Heavy Tank', '', { TP: 'CV', PV: 34, SZ: 3, MVm: { t: 6 }, dmg: { dmgS: '6', dmgM: '6', dmgL: '0' } }, { type: 'Tank', role: 'None' })
const ELEMENTAL = catalogUnit('BA_Elemental', 'Elemental Battle Armor', '[Laser](Sqd5)', { TP: 'BA', PV: 33, SZ: 1, TMM: 2, MVm: { '': 2, j: 6 }, Arm: 2, Str: 2, dmg: { dmgS: '2', dmgM: '1', dmgL: '0*' } }, { type: 'Infantry' })
const RIFLES = catalogUnit('CI_Foot', 'Foot Platoon', '(Rifle)', { TP: 'CI', PV: 9, SZ: 1, MVm: { f: 2 }, Arm: 2, Str: 1, dmg: { dmgS: '1', dmgM: '0*', dmgL: '0' } }, { type: 'Infantry' })
const EMPLACEMENT = catalogUnit('Bunker', 'Missile Emplacement', '', { TP: 'CV', Str: -1 }, { type: 'Building Entity' })
const FIGHTER = catalogUnit('AF_Shilone', 'Shilone', 'SL-17', { TP: 'AF' }, { type: 'Aero' })
const INDUSTRIAL = catalogUnit('IM_Crane', 'Crane', 'Mod', { TP: 'IM' }, { level: 'Experimental' })
const PROTO = catalogUnit('PM_Centaur', 'Centaur', '2', { TP: 'PM', PV: 10, SZ: 1 }, { type: 'ProtoMek' })

const FULL_LIST = convertCatalog([GOTH_B, ATLAS, FIGHTER, ELEMENTAL, EMPLACEMENT, GOTH_A, INDUSTRIAL, PROTO, RIFLES, BANSHEE_VEHICLE])
// What Aces's pickers see: the loader keeps its four types.
const LIST = FULL_LIST.filter(e => isAcesType(e.type))

describe('converting the catalog into the unit list', () => {
  it('keeps BattleMechs, IndustrialMechs, ProtoMechs, combat vehicles, battle armor and conventional infantry, sorted by name', () => {
    expect(FULL_LIST.map(e => e.id)).toEqual(['BMAtlas_AS7D', 'PM_Centaur', 'IM_Crane', 'Demolisher_Tank', 'BA_Elemental', 'CI_Foot', 'Goth_A', 'Goth_B'])
  })

  it('gives Aces only its four types', () => {
    expect(LIST.map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'BA_Elemental', 'CI_Foot', 'Goth_A', 'Goth_B'])
  })

  it('notes a rules level other than Standard', () => {
    expect(FULL_LIST.find(e => e.id === 'IM_Crane')).toMatchObject({ type: 'IM', rules: 'Experimental' })
    expect(FULL_LIST.find(e => e.id === 'BMAtlas_AS7D')).not.toHaveProperty('rules')
  })

  it('keeps each unit’s Alpha Strike stats, role, picture and OMNI flag', () => {
    expect(LIST.find(e => e.id === 'BMAtlas_AS7D')).toEqual({
      id: 'BMAtlas_AS7D', chassis: 'Atlas', model: 'AS7-D', type: 'BM', pv: 52, size: 4, tmm: 1, move: { '': 6 },
      armor: 10, structure: 8, damage: ['5', '5', '2'], ov: 0, specials: ['IF1', 'REAR1/1/-'],
      role: 'Juggernaut', tons: 100, icon: 'meks/Atlas.png',
    })
    expect(LIST.find(e => e.id === 'Goth_A')).toMatchObject({ omni: true, role: 'Striker' })
    expect(LIST.find(e => e.id === 'Demolisher_Tank')).not.toHaveProperty('role')
    expect(LIST.find(e => e.id === 'BMAtlas_AS7D')).not.toHaveProperty('omni')
  })
})

describe('unit icons (ADR 0006)', () => {
  it('drops icons that mm-data does not have, so the placeholder shows', () => {
    const lam = catalogUnit('LAM', 'Phoenix Hawk LAM', 'PHX-HK1', {}, { icon: 'defaults/default_lam_mek.png' })

    const [atlas, phoenix] = convertCatalog([ATLAS, lam], new Set(['meks/Atlas.png']))

    expect(atlas.icon).toBe('meks/Atlas.png')
    expect(phoenix).not.toHaveProperty('icon')
  })

  it('load from mm-data on GitHub, pinned to the commit the unit list was built with', () => {
    expect(unitIconUrl('battle armor/Elemental_5-CO.png')).toBe(
      `https://raw.githubusercontent.com/MegaMek/mm-data/${UNIT_LIST.iconsCommit}/data/images/units/battle%20armor/Elemental_5-CO.png`,
    )
  })

  it('come with a picked unit', () => {
    expect(unitFromEntry(LIST[0]).iconPath).toBe('meks/Atlas.png')
  })
})

describe('searching the unit list', () => {
  it('matches every word of the search against the unit’s name', () => {
    expect(searchUnitList(LIST, { text: 'goth b' }).map(e => e.id)).toEqual(['Goth_B'])
    expect(searchUnitList(LIST, { text: 'AS7' }).map(e => e.id)).toEqual(['BMAtlas_AS7D'])
  })

  it('filters by type', () => {
    expect(searchUnitList(LIST, { types: ['BA', 'CI'] }).map(e => e.id)).toEqual(['BA_Elemental', 'CI_Foot'])
  })

  it('stops at the limit', () => {
    expect(searchUnitList(LIST, { limit: 2 })).toHaveLength(2)
  })
})

describe('a unit picked from the list', () => {
  it('fills in the Unit: name, type, PV, Size, ENE and the Alpha Strike stats, with "0*" damage as 0', () => {
    const elemental = LIST.find(e => e.id === 'BA_Elemental')!

    expect(unitFromEntry(elemental)).toMatchObject({
      nameAndVariant: 'Elemental Battle Armor [Laser](Sqd5)', unitType: 'Battle Armor', pvAtSkill4: 33, size: 1, ene: false,
      unitListId: 'BA_Elemental', tmm: 2, move: [{ move: 2, type: '' }, { move: 6, type: 'j' }], armor: 2, structure: 2,
      damage: { short: 2, medium: 1, long: 0, extreme: 0 },
    })
    expect(unitFromEntry(LIST.find(e => e.id === 'Goth_A')!).ene).toBe(true)
  })

  it('joins the Player Force with its stats and its link to the unit list', () => {
    useCampaignStore.getState().resetStore()
    act(() => useCampaignStore.getState().addUnit({ id: 'u1', ...unitFromEntry(LIST[0]) }))

    expect(useCampaignStore.getState().campaign.units[0]).toMatchObject({ id: 'u1', unitListId: 'BMAtlas_AS7D', pvAtSkill4: 52, size: 4, armor: 10 })
  })
})

describe('emplacements (Scouring Sands)', () => {
  it('come in as Emplacement units, immobile, with the card’s stats', () => {
    const light = EMPLACEMENTS.find(e => e.id === 'Light Emplacement (3x AC/2)')!

    expect(unitFromEntry(light)).toMatchObject({
      nameAndVariant: 'Light Emplacement (3x AC/2)', unitType: 'Emplacement', pvAtSkill4: 9, size: 0, tmm: 0,
      move: [{ move: 0, type: '' }], armor: 3, structure: 3, damageText: ['0*', '1', '1'], abilities: ['CF:3', 'IMMOBILE'],
    })
  })

  it('are not an Aces Player Force type', () => {
    expect(EMPLACEMENTS.every(e => !isAcesType(e.type))).toBe(true)
    expect(specialCode('CF:4')).toBe('CF')
  })
})

describe('Campaign Files from v1', () => {
  it('load into v2 unchanged (schema 10 → 11)', () => {
    const store = useCampaignStore.getState
    store().resetStore()
    act(() => {
      store().updateCampaignMeta({ name: 'Iron Ravens' })
      store().addUnit({ id: 'u1', nameAndVariant: 'Hand-entered Wolverine', unitType: 'BattleMech', pvAtSkill4: 40, size: 2, ene: false, pilotId: null, totalSpEarned: 0 })
    })
    const v1File = { ...JSON.parse(store().exportCampaignFile().contents), schemaVersion: 10 }
    store().resetStore()

    const result = store().readCampaignFile(JSON.stringify(v1File))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.file.campaign.name).toBe('Iron Ravens')
      expect(result.file.campaign.units[0]).toMatchObject({ nameAndVariant: 'Hand-entered Wolverine', pvAtSkill4: 40 })
      expect(result.file.campaign.units[0].unitListId).toBeUndefined()
    }
  })
})

describe('OMNI configurations from the unit list', () => {
  const GOTH_PRIME = catalogUnit('Goth_Prime', 'Goth', 'Prime', { PV: 38, SZ: 2, specials: ['OMNI', 'ENE'] }, { omni: 1, role: 'Striker', icon: 'meks/Goth.png' })
  const OMNI_LIST = convertCatalog([GOTH_B, ATLAS, GOTH_A, GOTH_PRIME])

  it('lists every configuration sharing the OMNI chassis, and none for other units', () => {
    const gothA = OMNI_LIST.find(e => e.id === 'Goth_A')!

    expect(omniConfigurations(OMNI_LIST, gothA).map(e => e.id)).toEqual(['Goth_A', 'Goth_B', 'Goth_Prime'])
    expect(omniConfigurations(OMNI_LIST, OMNI_LIST.find(e => e.id === 'BMAtlas_AS7D')!)).toEqual([])
  })

  const gothA = OMNI_LIST.find(e => e.id === 'Goth_A')!
  const gothB = OMNI_LIST.find(e => e.id === 'Goth_B')!
  const store = useCampaignStore.getState
  const omni = (sortieId: string) => store().campaign.sorties.find(s => s.id === sortieId)!.purchases.find(p => p.kind === 'omni')!

  function reconfigureGoth(): string {
    store().resetStore()
    let sortieId = ''
    act(() => {
      store().addPilot({ id: 'p1', callsign: 'Ghost', pilotType: 'BattleMech', wounded: false, mvpCount: 0, totalSpEarned: 150, spSpentOnSkill: 0, spSpentOnEdgeTokens: 120, spSpentOnEdgeAbilities: 30, edgeAbilitiesLearned: [], campaignHistory: [] })
      store().addUnit({ id: 'g1', ...unitFromEntry(gothA), pilotId: 'p1', photoUrl: 'data:image/png;base64,x' })
      sortieId = store().addSortie()
      store().setFielded(sortieId, 'g1', true)
      store().reconfigureOmni(sortieId, 'g1', unitListName(gothB), gothB.pv, gothB)
    })
    return sortieId
  }

  function finish(sortieId: string) {
    act(() => {
      ALL_STEP_IDS.forEach(step => store().setStepDone(sortieId, step, true))
      store().completeSortie(sortieId)
    })
  }

  const AS_GOTH_A = { nameAndVariant: 'Goth A', pvAtSkill4: 40, unitListId: 'Goth_A', ene: true, pilotId: 'p1', photoUrl: 'data:image/png;base64,x' }
  const AS_GOTH_B = { id: 'g1', nameAndVariant: 'Goth B', pvAtSkill4: 43, unitListId: 'Goth_B', ene: false, abilities: ['OMNI'], pilotId: 'p1', photoUrl: 'data:image/png;base64,x' }

  it('reconfigure a linked unit: priced by the book, and the roster takes the new configuration’s stats at once, keeping its pilot and photo', () => {
    const sortieId = reconfigureGoth()

    expect(omni(sortieId)).toMatchObject({ kind: 'omni', toName: 'Goth B', toPv: 43, spCost: 120 })
    expect(store().campaign.units[0]).toMatchObject({ ...AS_GOTH_B, armor: gothB.armor, structure: gothB.structure })
    expect(store().campaign.sorties[0].fieldedUnits[0]).toMatchObject({ nameAndVariant: 'Goth B', pvAtSkill4: 43, ene: false })
  })

  it('stays reconfigured through completing and reopening the sortie', () => {
    const sortieId = reconfigureGoth()

    finish(sortieId)
    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_B)

    act(() => store().reopenSortie(sortieId))
    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_B)
  })

  it('goes back to the old configuration on undo, keeping a pilot assigned since', () => {
    const sortieId = reconfigureGoth()
    act(() => store().assignPilot('g1', null))

    act(() => store().removePurchase(sortieId, omni(sortieId).id))

    expect(store().campaign.units[0]).toMatchObject({ ...AS_GOTH_A, pilotId: null })
    expect(store().campaign.sorties[0].fieldedUnits[0]).toMatchObject({ nameAndVariant: 'Goth A', pvAtSkill4: 40 })
  })

  it('goes back to the old configuration when its draft sortie is deleted', () => {
    const sortieId = reconfigureGoth()

    act(() => store().deleteSortie(sortieId))

    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_A)
  })

  it('stays reconfigured and is paid for when the sortie is Failed', () => {
    const sortieId = reconfigureGoth()
    const warchest = selectWarchestBalance(store().campaign)
    act(() => store().updateSortie(sortieId, { outcome: 'failed' }))

    finish(sortieId)

    expect(store().campaign.sorties[0].status).toBe('completed')
    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_B)
    expect(selectWarchestBalance(store().campaign)).toBe(warchest - 120)
  })

  it('leaves the Starting Warchest alone: the reconfiguration is a purchase, not a change to the starting force', () => {
    store().resetStore()
    act(() => { store().addUnit({ id: 'g1', ...unitFromEntry(gothA), pilotId: null }) })
    const starting = store().campaign.startingWarchest
    let sortieId = ''
    act(() => {
      sortieId = store().addSortie()
      store().reconfigureOmni(sortieId, 'g1', unitListName(gothB), gothB.pv, gothB)
    })

    expect(store().campaign.startingWarchest).toBe(starting)
  })

  it('applies a reconfiguration saved before the roster changed at once (no fromUnit) when the sortie is completed', () => {
    const sortieId = reconfigureGoth()
    const { fromUnit, ...legacy } = omni(sortieId) as Extract<PurchaseEntry, { kind: 'omni' }>
    act(() => useCampaignStore.setState(s => ({
      campaign: {
        ...s.campaign,
        units: s.campaign.units.map(u => ({ ...fromUnit!, pilotId: u.pilotId })),
        sorties: s.campaign.sorties.map(x => ({ ...x, purchases: [legacy] })),
      },
    })))
    expect(selectSortieUnit(store().campaign.sorties[0], store().campaign.units[0])).toMatchObject(AS_GOTH_B)

    finish(sortieId)
    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_B)

    act(() => store().reopenSortie(sortieId))
    expect(store().campaign.units[0]).toMatchObject(AS_GOTH_A)
  })
})

describe('unit list filters (#37)', () => {
  it('filter by PV range, Size, role and ground move', () => {
    expect(searchUnitList(LIST, { pvMin: 30, pvMax: 45 }).map(e => e.id)).toEqual(['Demolisher_Tank', 'BA_Elemental', 'Goth_A', 'Goth_B'])
    expect(searchUnitList(LIST, { sizes: [1] }).map(e => e.id)).toEqual(['BA_Elemental', 'CI_Foot'])
    expect(searchUnitList(LIST, { role: 'Striker' }).map(e => e.id)).toEqual(['Goth_A', 'Goth_B'])
    expect(searchUnitList(LIST, { minMove: 6 }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'Goth_A', 'Goth_B'])
  })

  it('filter by damage at short, medium and long range separately', () => {
    expect(searchUnitList(LIST, { minDamage: [undefined, 5] }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'Goth_A', 'Goth_B'])
    expect(searchUnitList(LIST, { minDamage: [2, undefined, 2] }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Goth_A', 'Goth_B'])
    expect(searchUnitList(LIST, { minDamage: [6, 6] }).map(e => e.id)).toEqual(['Demolisher_Tank'])
    expect(searchUnitList(LIST, { minDamage: [1] }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'BA_Elemental', 'CI_Foot', 'Goth_A', 'Goth_B'])
  })

  it('filter by move type, and by move in those types', () => {
    expect(searchUnitList(LIST, { moveTypes: ['jump'] }).map(e => e.id)).toEqual(['BA_Elemental'])
    expect(searchUnitList(LIST, { moveTypes: ['tracked', 'foot'] }).map(e => e.id)).toEqual(['Demolisher_Tank', 'CI_Foot'])
    expect(searchUnitList(LIST, { moveTypes: ['jump'], minMove: 8 }).map(e => e.id)).toEqual([])
    expect(searchUnitList(LIST, { moveTypes: ['walk', 'jump'], minMove: 6 }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'BA_Elemental', 'Goth_A', 'Goth_B'])
  })

  it('filter by armor, structure and overheat', () => {
    expect(searchUnitList(LIST, { minArmor: 3 }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'Goth_A', 'Goth_B'])
    expect(searchUnitList(LIST, { minStructure: 2 }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'BA_Elemental', 'Goth_A', 'Goth_B'])
    const hot = convertCatalog([catalogUnit('Hot', 'Hot', 'H', { OV: 2 }), ATLAS])
    expect(searchUnitList(hot, { minOv: 1 }).map(e => e.id)).toEqual(['Hot'])
  })

  it('filter by TMM, and sort by PV, highest damage band (then total) and move', () => {
    expect(searchUnitList(LIST, { minTmm: 2 }).map(e => e.id)).toEqual(['BA_Elemental'])
    expect(sortUnitList(LIST, 'pvHigh').map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Goth_B', 'Goth_A', 'Demolisher_Tank', 'BA_Elemental', 'CI_Foot'])
    expect(sortUnitList(LIST, 'damage').map(e => e.id)).toEqual(['Demolisher_Tank', 'BMAtlas_AS7D', 'Goth_A', 'Goth_B', 'BA_Elemental', 'CI_Foot'])
    expect(sortUnitList(LIST, 'move', ['jump']).map(e => e.id)[0]).toBe('BA_Elemental')
    expect(sortUnitList(LIST, 'name')).toBe(LIST)
  })

  it('filter by every chosen special, ignoring its numbers', () => {
    expect(specialCode('IF2')).toBe('IF')
    expect(specialCode('TUR(4/4/2,SRM2/2)')).toBe('TUR')
    expect(specialCode('C3M2')).toBe('C3M')
    expect(specialCode('REAR1/1/-')).toBe('REAR')
    expect(specialCode('ARTAIS-2')).toBe('ARTAIS')
    expect(searchUnitList(LIST, { specials: ['IF'] }).map(e => e.id)).toEqual(['BMAtlas_AS7D', 'Demolisher_Tank', 'BA_Elemental', 'CI_Foot'])
    expect(searchUnitList(LIST, { specials: ['ENE', 'OMNI'] }).map(e => e.id)).toEqual(['Goth_A'])
    expect(unitListSpecials(LIST)).toEqual([{ code: 'IF', count: 4 }, { code: 'REAR', count: 4 }, { code: 'OMNI', count: 2 }, { code: 'ENE', count: 1 }])
  })

  it('combine with the name search and type', () => {
    expect(searchUnitList(LIST, { text: 'goth', pvMax: 41, types: ['BM'] }).map(e => e.id)).toEqual(['Goth_A'])
  })

  it('list the roles for the role filter', () => {
    expect(unitListRoles(LIST)).toEqual(['Juggernaut', 'Striker'])
  })
})

describe('PV, eras and faction availability from the MUL (ADR 0012)', () => {
  const mulUnit = (id: string, n: string, m: string | null, t = 1, pv = 0): MulUnit => ({ id, n, m, t, pv })
  // MUL era ids: 12 is Late Succession War – Renaissance, 4 Clan Invasion, 6 Early Republic; 99 isn't an era.
  const MUL: MulData = {
    version: 'test',
    units: [mulUnit('M-ATLAS', 'Atlas', 'AS7-D', 1, 54), mulUnit('M-GOTH', 'Goth', 'A', 1, 0), mulUnit('M-OTHER', 'Locust', 'LCT-1V', 1, 18)],
    availability: {
      d: [[2], [2, 3], [1, 2], [1]],
      u: { 'M-ATLAS': [[12, 1], [4, 0]], 'M-GOTH': [[4, 2], [6, 3], [99, 3]] },
    },
    eras: ERAS.map((e, sort) => ({ id: e.id, name: e.name, ys: e.from, ds: null, ye: e.to, sort })),
    factions: [{ id: 2, name: 'Federated Suns' }, { id: 1, name: 'Clan Wolf' }, { id: 3, name: 'Capellan Confederation' }],
    groups: { 'Federated Suns': 'Inner Sphere', 'Clan Wolf': 'Clan', 'Capellan Confederation': 'Inner Sphere' },
  }
  const GOTH = catalogUnit('Goth_A', 'Goth', 'A', { PV: 40 })
  const UNITS = convertCatalog([ATLAS, GOTH, RIFLES], undefined, MUL)
  const names = unitListFactions(MUL).map(f => f.name)
  const index = (name: string) => names.indexOf(name)
  const bit = (eraId: number) => 1 << ERAS.findIndex(e => e.id === eraId)

  it('lists the factions by the MUL’s groups, then by name', () => {
    expect(unitListFactions(MUL)).toEqual([
      { name: 'Capellan Confederation', group: 'Inner Sphere' },
      { name: 'Federated Suns', group: 'Inner Sphere' },
      { name: 'Clan Wolf', group: 'Clan' },
    ])
  })

  it('takes the MUL’s PV when it gives one, and keeps MegaMek’s otherwise', () => {
    expect(UNITS.find(e => e.id === 'BMAtlas_AS7D')).toMatchObject({ pv: 54, mulId: 'M-ATLAS' })
    expect(UNITS.find(e => e.id === 'Goth_A')).toMatchObject({ pv: 40, mulId: 'M-GOTH' })
    expect(UNITS.find(e => e.id === 'CI_Foot')).toMatchObject({ pv: 9 })
    expect(UNITS.find(e => e.id === 'CI_Foot')).not.toHaveProperty('mulId')
  })

  it('stores each unit’s factions with a bitmask of the MUL’s eras, skipping eras it doesn’t know', () => {
    expect(UNITS.find(e => e.id === 'BMAtlas_AS7D')?.factions).toEqual([[index('Capellan Confederation'), bit(12)], [index('Federated Suns'), bit(12) | bit(4)]])
    expect(UNITS.find(e => e.id === 'Goth_A')?.factions).toEqual([[index('Federated Suns'), bit(4)], [index('Clan Wolf'), bit(4) | bit(6)]])
    expect(UNITS.find(e => e.id === 'CI_Foot')).not.toHaveProperty('factions')
  })

  it('match any selected faction, in the selected era (by MUL era id)', () => {
    const ids = (q: Parameters<typeof searchUnitList>[1]) => searchUnitList(UNITS, q).map(e => e.id)
    expect(ids({ factions: [index('Clan Wolf')] })).toEqual(['Goth_A'])
    expect(ids({ factions: [index('Clan Wolf'), index('Capellan Confederation')] })).toEqual(['BMAtlas_AS7D', 'Goth_A'])
    expect(ids({ factions: [index('Federated Suns')], era: 12 })).toEqual(['BMAtlas_AS7D'])
    expect(ids({ era: 6 })).toEqual(['Goth_A'])
    expect(ids({ factions: [index('Capellan Confederation')], era: 4 })).toEqual([])
    expect(ids({ era: 99 })).toEqual([])
  })

  it('stops the build when the MUL’s eras change or a faction has no group', () => {
    expect(mulDataProblems(MUL)).toEqual([])
    expect(mulDataProblems({ ...MUL, eras: MUL.eras.slice(1) })).toEqual([expect.stringMatching(/eras have changed/)])
    expect(mulDataProblems({ ...MUL, groups: { ...MUL.groups, 'Clan Wolf': 'Clans' } })).toEqual([expect.stringMatching(/Clan Wolf's group "Clans"/)])
    expect(mulDataProblems({ ...MUL, factions: [...MUL.factions, { id: 9, name: 'Tamar Pact' }] })).toEqual(['Tamar Pact has no group in data/mul/faction-groups.json.'])
  })
})

describe('matching unit-list entries to MUL units by name (ADR 0012)', () => {
  type Entry = Parameters<typeof matchMulUnits>[0][number]
  const entry = (id: string, chassis: string, model: string, type: Entry['type'] = 'BM'): Entry => ({ id, chassis, model, type })
  const mul = (id: string, n: string, m: string | null, t = 1): MulUnit => ({ id, n, m, t, pv: 1 })
  const pairs = (entries: Entry[], units: MulUnit[]) => Object.fromEntries([...matchMulUnits(entries, units)].map(([id, u]) => [id, u.id]))

  it('ignores case, accents and punctuation, and finds chassis and model split differently', () => {
    expect(pairs([entry('a', 'Guillotine', 'GLT-3N (Estridsen)'), entry('b', 'Ailette Rescue PA(L)', '(Sqd4)', 'BA')],
      [mul('1', 'Guillotine', 'GLT-3N (Estriđsen)'), mul('2', 'Ailette', 'Rescue PA(L) (Sqd4)', 2)])).toEqual({ a: '1', b: '2' })
  })

  it('only pairs units of the same type', () => {
    expect(pairs([entry('a', 'Bandit Hovercraft', 'D', 'CV')], [mul('1', 'Bandit Hovercraft', 'D', 1)])).toEqual({})
    expect(pairs([entry('a', 'Bandit Hovercraft', 'D', 'CV')], [mul('1', 'Bandit Hovercraft', 'D', 3)])).toEqual({ a: '1' })
  })

  it('uses the alias list, drops nicknames, and fills in Battle Armor and ProtoMech names', () => {
    expect(pairs([
      entry('a', 'Banshee', 'BNC-3E (El Gaupo)'),
      entry('b', 'Scarecrow', "UCU-F4r 'Hobbled Scarecrow'"),
      entry('c', 'Tortoise II', '(aSRM)(Sqd4)', 'BA'),
      entry('d', 'Boggart Ultraheavy ProtoMech', '2', 'PM'),
    ], [mul('1', 'Banshee', 'BNC-3E (El Guapo)'), mul('2', 'Scarecrow', 'UCU-F4r'), mul('3', 'Tortoise II Battle Armor', '[aSRM] (Sqd4)', 2), mul('4', 'Boggart', '2', 8)]))
      .toEqual({ a: '1', b: '2', c: '3', d: '4' })
  })

  it('matches a chassis the MUL lists without a model only when one entry has that chassis', () => {
    expect(pairs([entry('a', 'AA Jump Infantry', '292nd League Regulars', 'CI')], [mul('1', 'AA Jump Infantry', null, 6)])).toEqual({ a: '1' })
    expect(pairs([entry('a', 'Foot Platoon', '(Rifle)', 'CI'), entry('b', 'Foot Platoon', '(Laser)', 'CI')], [mul('1', 'Foot Platoon', null, 6)])).toEqual({})
  })

  it('leaves a unit unmatched rather than guess between two, and never gives one MUL unit to two entries', () => {
    expect(pairs([entry('a', 'Archer', 'ARC-2R')], [mul('1', 'Archer', 'ARC-2R'), mul('2', 'Archer', 'ARC 2R')])).toEqual({})
    expect(pairs([entry('a', 'Scarecrow', "UCU-F4r 'Hobbled'"), entry('b', 'Scarecrow', "UCU-F4r 'Limping'")], [mul('1', 'Scarecrow', 'UCU-F4r')])).toEqual({})
    // An exact match takes the MUL unit first, so a looser one can't.
    expect(pairs([entry('a', 'Scarecrow', 'UCU-F4r'), entry('b', 'Scarecrow', "UCU-F4r 'Hobbled'")], [mul('1', 'Scarecrow', 'UCU-F4r')])).toEqual({ a: '1' })
  })

  it('reads battle armor weapons as the MUL writes them, either name of a unit listed under two, and support vehicles', () => {
    expect(pairs([
      entry('a', 'Simian Battle Armor', '[Heavy MG](Sqd4)', 'BA'),
      entry('b', 'Grenadier Battle Armor', '[TAG](Sqd5)', 'BA'),
      entry('c', 'Crosscut', 'ED-X2M LoggerMech MOD', 'IM'),
      entry('d', 'Crosscut', 'ED-X2 (Flamer)', 'IM'),
      entry('e', 'Koryu Submarine', '(Military)', 'CV'),
    ], [
      mul('1', 'Simian Battle Armor', '[HMG] (Sqd4)', 2),
      mul('2', 'Grenadier Battle Armor', '[SRM/TAG] (Sqd5)', 2),
      mul('3', 'Crosscut', 'ED-X2M LoggerMech MOD / ED-X2 (Flamer)', 7),
      mul('4', 'Koryu Submarine', '(Military)', 9),
    ])).toEqual({ a: '1', b: '2', c: '3', d: '3', e: '4' })
  })

  describe('generic infantry', () => {
    const ci = (id: string, chassis: string, model: string, pv: number, tons: number): Entry => ({ id, chassis, model, type: 'CI', pv, tons })
    const platoon = (id: string, n: string, m: string, pv: number, ton: number): MulUnit => ({ id, n, m, t: 6, pv, ton })

    it('reads the MUL’s army tags and weapon names as MegaMek writes them', () => {
      expect(pairs([
        ci('a', 'Foot Platoon (FWLM)', '(Laser 3035+)', 13, 2.5),
        ci('b', 'Jump Platoon (AFFS)', '(Rifle 3067+)', 11, 3.5),
        ci('c', 'Clan Foot Point', '(SRM Basic)', 9, 2.5),
        ci('d', 'Clan Foot Point', '(SRM)', 11, 2.5),
        ci('e', 'Foot Platoon (Taurian 3047+)', '(LRM)', 9, 3),
      ], [
        platoon('1', 'Foot Platoon (FW3035+)', '(Rifle, Energy)', 13, 3),
        platoon('2', 'Jump Platoon (FS3067+)', '(Rifle, Ballistic)', 11, 4),
        platoon('3', 'Clan Foot Point (Basic)', '(SRM)', 9, 3),
        platoon('4', 'Foot Platoon, Taurian', '(LRM)', 9, 3),
      ])).toEqual({ a: '1', b: '2', c: '3', e: '4' })
    })

    it('picks the size of a Marian platoon closest in PV and tons, and none on a tie', () => {
      const contubernia = [ci('a', 'Foot Duplus Contubernium (MHAF)', '(MG)', 5, 2), ci('b', 'Foot Triplus Contubernium (MHAF)', '(MG)', 7, 3)]
      expect(pairs(contubernia, [platoon('1', 'Foot Platoon, Marian', '(1/4) (MG)', 7, 3)])).toEqual({ b: '1' })
      expect(pairs(contubernia, [platoon('1', 'Foot Platoon, Marian', '(1/4) (MG)', 6, 2.5)])).toEqual({})
    })

    it('gives a Level I to both of MegaMek’s identical ComStar and Word of Blake copies', () => {
      expect(pairs([ci('a', 'Foot demi-I (ComGuards)', '(SRM)', 9, 2), ci('b', 'Foot demi-I (WOBM)', '(SRM)', 9, 2)],
        [platoon('1', 'Foot Level I', '(1/2) (SRM)', 9, 2)])).toEqual({ a: '1', b: '1' })
    })
  })
})

describe('linking a custom unit to the unit list (#37)', () => {
  const store = useCampaignStore.getState
  const custom = { id: 'u1', nameAndVariant: 'My Atlas', unitType: 'BattleMech' as const, pvAtSkill4: 50, size: 4, ene: false, pilotId: 'p1', totalSpEarned: 30, photoUrl: 'data:x' }

  beforeEach(() => {
    store().resetStore()
    act(() => store().addUnit(custom))
  })

  it('adds the list’s stats and icon, keeping its name, pilot, photo, history and id; PV from the list', () => {
    act(() => store().linkUnit('u1', LIST.find(e => e.id === 'BMAtlas_AS7D')!, false))

    expect(store().campaign.units[0]).toMatchObject({
      id: 'u1', nameAndVariant: 'My Atlas', pilotId: 'p1', totalSpEarned: 30, photoUrl: 'data:x',
      unitListId: 'BMAtlas_AS7D', iconPath: 'meks/Atlas.png', pvAtSkill4: 52, size: 4, armor: 10, structure: 8, damageText: ['5', '5', '2'],
    })
  })

  it('can keep the player’s PV', () => {
    act(() => store().linkUnit('u1', LIST.find(e => e.id === 'BMAtlas_AS7D')!, true))

    expect(store().campaign.units[0]).toMatchObject({ pvAtSkill4: 50, unitListId: 'BMAtlas_AS7D' })
  })
})
