import { checkDeployment, checkForce, forceLimits, forcePv, importedUnits, marginOfVictory, pvAtSkill, sideStanding, unitFromListEntry } from '@/lib/wolfnet/rules'
import { newMatchCode, normalizeMatchCode } from '@/lib/wolfnet/codes'
import { SCENARIOS, TABLE, placements, rollScenario, scenarioByNumber, standUpFightPoints } from '@/lib/wolfnet/scenarios'
import { publicSide } from '@/lib/wolfnet/sync'
import { migrateForce, migrateSide } from '@/lib/wolfnet/migrate'
import { BLANK_SETUP, matchColors, nextToPlace, pieceOwner, sideSetup, terrainOrder, terrainRoll } from '@/lib/wolfnet/setup'
import type { WnSetup } from '@/lib/wolfnet/types'
import { useWolfnetStore } from '@/store/wolfnet'
import { ERAS } from '@/lib/unit-list/convert'
import type { UnitListEntry, UnitListFaction } from '@/lib/unit-list/convert'
import type { WnForce, WnSide, WnUnit } from '@/lib/wolfnet/types'

function entry(over: Partial<UnitListEntry> = {}): UnitListEntry {
  return {
    id: 'Atlas AS7-D', chassis: 'Atlas', model: 'AS7-D', type: 'BM', pv: 30, size: 4, tmm: 1, move: { '': 6 },
    armor: 10, structure: 8, damage: ['5', '5', '2'], ov: 0, specials: [], ...over,
  }
}

let n = 0
function unit(over: Partial<UnitListEntry> = {}, skill = 4): WnUnit {
  return { ...unitFromListEntry(entry(over), `u${++n}`), skill }
}

function force(units: WnUnit[], over: Partial<WnForce> = {}): WnForce {
  return { id: 'f', name: 'Test', era: 5, faction: 'Clan Wolf', units, artillery: [], deployments: [], createdAt: '', updatedAt: '', ...over }
}

describe('PV at Skill', () => {
  it('adds 20% of the Skill 4 PV per level better, rounded, at least 1', () => {
    expect(pvAtSkill(43, 3)).toBe(52)
    expect(pvAtSkill(5, 2)).toBe(7)
    expect(pvAtSkill(6, 3)).toBe(7)
  })
  it('takes 10% off per level worse, at least 1', () => {
    expect(pvAtSkill(20, 6)).toBe(16)
    expect(pvAtSkill(10, 5)).toBe(9)
    expect(pvAtSkill(30, 4)).toBe(30)
  })
})

describe('Force construction', () => {
  it('passes a small legal force', () => {
    expect(checkForce(force([unit(), unit({ id: 'Atlas AS7-K', model: 'AS7-K' })])).problems).toEqual([])
  })

  it('counts artillery toward PV but not units', () => {
    const f = force([unit({ pv: 340 })], { artillery: [{ id: 'a', kind: 'sniper' }, { id: 'b', kind: 'thumper' }] })
    expect(forcePv(f.units, f.artillery)).toBe(353)
    expect(checkForce(f).problems).toContainEqual(expect.stringContaining('350 PV'))
  })

  it('holds a one-off force to 250 PV, 10 units and a full ProtoMech Point', () => {
    const big = force([unit({ pv: 240 }), unit({ id: 'Atlas AS7-K', model: 'AS7-K', pv: 20 })], { oneOff: true })
    expect(forceLimits(big)).toEqual({ pv: 250, units: 10 })
    expect(checkForce(big).problems).toContainEqual(expect.stringContaining('260 PV is over the 250 PV one-off limit'))
    expect(checkForce({ ...big, oneOff: undefined }).problems).toEqual([])
    const many = Array.from({ length: 11 }, (_, i) => unit({ id: `Foot ${i}`, chassis: `Foot ${i}`, type: 'CI', pv: 7 }))
    expect(checkForce(force(many, { oneOff: true })).problems).toContainEqual(expect.stringContaining('no more than 10 per one-off list'))
    const protos = [1, 2, 3].map(i => unit({ id: `Proto ${i}`, chassis: `Proto ${i}`, type: 'PM', pv: 7 }))
    expect(checkForce(force(protos, { oneOff: true })).problems).toContainEqual(expect.stringContaining('full Point of 5'))
  })

  it('creates one-off forces in the store', () => {
    const forceId = useWolfnetStore.getState().createForce('Raiders', true)
    expect(useWolfnetStore.getState().forces.find(f => f.id === forceId)).toMatchObject({ name: 'Raiders', oneOff: true, deployments: [] })
    expect(useWolfnetStore.getState().forces.find(f => f.id === useWolfnetStore.getState().createForce())?.oneOff).toBeUndefined()
  })

  it('limits units sharing a chassis and repeated variants', () => {
    expect(checkForce(force([unit(), unit(), unit()])).problems).toContainEqual(expect.stringContaining('3 Atlas'))
    expect(checkForce(force([unit(), unit()])).problems).toContainEqual(expect.stringContaining('different variants'))
    const infantry = { type: 'CI' as const, chassis: 'Foot', id: 'Foot', pv: 7 }
    expect(checkForce(force([unit(infantry), unit(infantry)])).problems).toEqual([])
    const apc = { type: 'CV' as const, chassis: 'APC', id: 'APC', pv: 7, specials: ['IT4'] }
    expect(checkForce(force([unit(apc), unit(apc)])).problems).toEqual([])
  })

  it('checks Skill extremes, minimum PV, JMPS and banned tech', () => {
    const problems = checkForce(force([
      unit({ id: 'a', chassis: 'A' }, 2), unit({ id: 'b', chassis: 'B' }, 6), unit({ id: 'c', chassis: 'C' }, 2),
      unit({ id: 'd', chassis: 'D', pv: 6 }), unit({ id: 'e', chassis: 'E', specials: ['JMPS2'] }), unit({ id: 'f', chassis: 'F', specials: ['JMPS1'] }),
      unit({ id: 'g', chassis: 'G', rules: 'Experimental' }), unit({ id: 'h', chassis: 'H', specials: ['DRO'] }),
    ])).problems.join('\n')
    expect(problems).toMatch(/3 units at Skill 2 or 6/)
    expect(problems).toMatch(/6 PV at Skill 4/)
    expect(problems).toMatch(/JMPS is 3/)
    expect(problems).toMatch(/Experimental/)
    expect(problems).toMatch(/DRO/)
  })

  it('checks availability to the faction in the era, as the MUL gives it (ADR 0012)', () => {
    const factions: UnitListFaction[] = [{ name: 'Clan Wolf', group: 'Clan' }, { name: 'Clan Jade Falcon', group: 'Clan' }]
    const bit = (eraId: number) => 1 << ERAS.findIndex(e => e.id === eraId)
    const CLAN_INVASION = 4
    const wolf = entry({ id: 'W', chassis: 'W', factions: [[0, bit(CLAN_INVASION)]] })
    const falcon = entry({ id: 'F', chassis: 'F', factions: [[1, bit(CLAN_INVASION)]] })
    // Extinct by the Clan Invasion: the MUL lists no faction for it then.
    const extinct = entry({ id: 'E', chassis: 'E', factions: [[0, bit(2)]] })
    const unknown = entry({ id: 'N', chassis: 'N' })
    const all = [wolf, falcon, extinct, unknown]
    const list = { entries: new Map(all.map(e => [e.id, e])), factions }
    const units = all.map(e => unitFromListEntry(e, e.id))

    const check = checkForce(force(units, { era: CLAN_INVASION }), list)
    expect(check.problems).toEqual([
      "F AS7-D isn't available to Clan Wolf in the Clan Invasion era.",
      "E AS7-D isn't available to Clan Wolf in the Clan Invasion era.",
    ])
    expect(check.notes).toContainEqual('No faction data for N AS7-D: check them on the MUL by hand.')
    expect(checkForce(force(units, { era: 99 }), list).problems).toContainEqual('Choose an era and a faction for the force.')
  })
})

describe('Deployment', () => {
  it('keeps to 250 PV and 10 units, and ProtoMechs as a full Point', () => {
    const protos = Array.from({ length: 5 }, (_, i) => unit({ type: 'PM', id: `P${i}`, chassis: 'Proto', pv: 10 }))
    const big = unit({ id: 'B', chassis: 'B', pv: 246 })
    const f = force([big, ...protos], { artillery: [{ id: 'art', kind: 'thumper' }] })
    expect(checkDeployment(f, { unitIds: [big.id], artilleryIds: ['art'] }).problems).toContainEqual(expect.stringContaining('250 PV'))
    expect(checkDeployment(f, { unitIds: protos.slice(0, 3).map(p => p.id), artilleryIds: [] }).problems).toContainEqual(expect.stringContaining('full Point'))
    expect(checkDeployment(f, { unitIds: protos.map(p => p.id), artilleryIds: ['art'] }).problems).toEqual([])
  })
})

describe('Margin of Victory', () => {
  const units = [{ ...unit({ pv: 40 }), pv: 40 }, { ...unit({ id: 'b', chassis: 'b', pv: 21, structure: 4 }), pv: 21 }]
  it('is 250 less the PV left, crippled units counting half rounded up', () => {
    const side = { units, battle: { round: 2, units: { [units[1].id]: { committed: { ...emptyMarks(), armor: 10, structure: 2 }, notes: '' } } } }
    expect(sideStanding(side).remainingPv).toBe(51)
    expect(marginOfVictory(side)).toBe(199)
  })
  it('counts destroyed units as gone', () => {
    const side = { units, battle: { round: 2, units: { [units[0].id]: { committed: { ...emptyMarks(), destroyed: true }, notes: '' } } } }
    expect(sideStanding(side)).toEqual({ remainingPv: 21, destroyedPv: 40, allDestroyed: false })
  })
})

function emptyMarks() {
  return { armor: 0, structure: 0, destroyed: false, heat: 0, engine: 0, fireControl: 0, mp: 0, weapons: 0, weaponsBeforeEngine: 0, ammoHit: false, motive: [], immobilized: false, edgeSpent: 0, specialsUsed: {} }
}

describe('Importing a force file', () => {
  const entries = new Map([entry(), entry({ id: 'Jenner JR7-D', chassis: 'Jenner', model: 'JR7-D' })].map(e => [e.id, e]))

  it('takes units on the unit list at their Skill, kept within 0–8, and leaves out the rest', () => {
    const result = importedUnits([
      { nameAndVariant: 'Atlas AS7-D', unitListId: 'Atlas AS7-D', skill: 3 },
      { nameAndVariant: 'Jenner JR7-D', unitListId: 'Jenner JR7-D', skill: 9 },
      { nameAndVariant: 'Homebrew Mech', skill: 4 },
      { nameAndVariant: 'Atlas AS7-D' },
    ], entries)
    expect(result.units.map(u => [u.entry.id, u.skill])).toEqual([['Atlas AS7-D', 3], ['Jenner JR7-D', 8]])
    expect(result.skipped).toEqual(['Homebrew Mech', 'Atlas AS7-D'])
  })

  it('adds them to the force at those Skills', () => {
    const forceId = useWolfnetStore.getState().createForce('Imported')
    useWolfnetStore.getState().addUnits(forceId, [{ entry: entry(), skill: 3 }])
    const f = useWolfnetStore.getState().forces.find(x => x.id === forceId)!
    expect(f.units).toHaveLength(1)
    expect(f.units[0]).toMatchObject({ unitListId: 'Atlas AS7-D', skill: 3, basePv: 30 })
  })

  it('lets a Skill go outside 2–6, flagged as a warning rather than blocked', () => {
    const store = useWolfnetStore.getState()
    const forceId = store.createForce('Veterans')
    store.addUnits(forceId, [{ entry: entry(), skill: 2 }])
    const unitId = useWolfnetStore.getState().forces.find(x => x.id === forceId)!.units[0].id
    store.setUnitSkill(forceId, unitId, 1)
    const f = useWolfnetStore.getState().forces.find(x => x.id === forceId)!
    expect(f.units[0].skill).toBe(1)
    expect(checkForce(f).problems).toContainEqual(expect.stringContaining('Skills run from 2 to 6'))
    store.setUnitSkill(forceId, unitId, -3)
    expect(useWolfnetStore.getState().forces.find(x => x.id === forceId)!.units[0].skill).toBe(0)
  })
})

describe('Scenarios', () => {
  it('lists where each template goes, measured from the nearest edges', () => {
    expect(placements(scenarioByNumber(1)!)).toContain('Blue bunker: 8" from the left edge, 8" from the blue edge, door faces right.')
    expect(placements(scenarioByNumber(4)!)).toEqual(['5" OAT: centred side to side, on the centre line.'])
    expect(placements(scenarioByNumber(2)!)).toContain('Red team base: centred side to side, 1.5" from the red edge.')
  })

  it('measures every dimension chain from edge to edge, inside the table', () => {
    for (const s of SCENARIOS) {
      for (const d of s.dimensions) {
        const length = d.axis === 'x' ? TABLE.width : TABLE.depth
        expect([d.stops[0], d.stops[d.stops.length - 1]]).toEqual([0, length])
        expect([...d.stops].sort((a, b) => a - b)).toEqual(d.stops)
      }
    }
  })

  it('gives every scenario its victory conditions and a map that fits the table', () => {
    for (const s of SCENARIOS) {
      expect(s.win.length && s.components.length && s.rules.length).toBeTruthy()
      for (const f of s.map) {
        expect(f.y).toBeGreaterThanOrEqual(0)
        expect(f.y).toBeLessThanOrEqual(TABLE.depth)
        if ('x' in f) expect(f.x >= 0 && f.x <= TABLE.width).toBe(true)
      }
    }
  })

  it('leaves beta scenarios out of the roll unless included', () => {
    expect(rollScenario(false, () => 0.999)).toBe(8)
    expect(rollScenario(true, () => 0.999)).toBe(10)
  })
  it('scores Stand Up Fight by PV destroyed', () => {
    expect([0, 65, 130, 195].map(pv => standUpFightPoints(pv, false))).toEqual([0, 1, 2, 3])
    expect(standUpFightPoints(10, true)).toBe(4)
  })
})

describe('Setup phase', () => {
  const setup = (over: Partial<WnSetup> = {}): WnSetup => ({ ...BLANK_SETUP, ...over })

  it('makes the host Red and the guest Blue', () => {
    expect(matchColors({ role: 'host' })).toEqual({ me: 'red', opponent: 'blue' })
    expect(matchColors({ role: 'guest' })).toEqual({ me: 'blue', opponent: 'red' })
  })

  it('compares terrain rolls for the same attempt and rerolls ties', () => {
    expect(terrainRoll(setup({ roll: { value: 7, attempt: 1 } }), setup()).state).toBe('rolling')
    expect(terrainRoll(setup({ roll: { value: 7, attempt: 1 } }), setup({ roll: { value: 7, attempt: 1 } })).state).toBe('tie')
    expect(terrainRoll(setup({ roll: { value: 9, attempt: 2 } }), setup({ roll: { value: 7, attempt: 1 } })).state).toBe('rolling')
    expect(terrainRoll(setup({ roll: { value: 9, attempt: 2 } }), setup({ roll: { value: 10, attempt: 2 } }))).toEqual({ state: 'won', winner: 'opponent', attempt: 2 })
  })

  it("follows the winner's choice for first terrain and Round 1 initiative", () => {
    const won = setup({ roll: { value: 11, attempt: 1 } })
    const lost = setup({ roll: { value: 4, attempt: 1 } })
    expect(terrainOrder(won, lost)).toBeNull()
    expect(terrainOrder({ ...won, option: 'place-first' }, lost)).toEqual({ placesFirst: 'me', roundOne: 'opponent' })
    expect(terrainOrder(lost, { ...won, option: 'round-one' })).toEqual({ placesFirst: 'me', roundOne: 'opponent' })
  })

  it('gives a piece both players ticked to the first, and alternates who places next', () => {
    expect(pieceOwner('primary-large', setup({ terrain: { 'primary-large': 5 } }), setup({ terrain: { 'primary-large': 3 } }))).toBe('opponent')
    expect(pieceOwner('primary-large', setup(), setup())).toBeNull()
    const order = { placesFirst: 'opponent' as const, roundOne: 'me' as const }
    expect([0, 1, 2, 10].map(n => nextToPlace(order, n))).toEqual(['opponent', 'me', 'opponent', null])
  })

  it('records rolls, choices and terrain on this side, and the guest is Blue', () => {
    const store = useWolfnetStore.getState()
    const forceId = store.createForce('Setup')
    store.startMatch({ code: 'SETUPX', role: 'guest', forceId, scenario: null })
    useWolfnetStore.getState().receive({ kind: 'side', from: 'host', role: 'host', scenario: 1, side: { playerId: 'host', playerName: 'H', forceName: '', faction: null, era: null, units: [], artillery: [], battle: { round: 1, units: {} }, vp: 0, commandUnitIds: [], setup: setup({ roll: { value: 3, attempt: 1 } }), updatedAt: 1 } })
    expect(matchColors(useWolfnetStore.getState().match!).me).toBe('blue')
    useWolfnetStore.getState().rollTerrain(9)
    useWolfnetStore.getState().chooseTerrainOption('round-one')
    useWolfnetStore.getState().toggleTerrain('secondary-large')
    const mine = sideSetup(useWolfnetStore.getState().match!.me)
    expect(mine).toMatchObject({ roll: { value: 9, attempt: 1 }, option: 'round-one' })
    expect(Object.keys(mine.terrain)).toEqual(['secondary-large'])
    useWolfnetStore.getState().rollTerrain(2)
    expect(sideSetup(useWolfnetStore.getState().match!.me).roll?.value).toBe(9)
    useWolfnetStore.getState().leaveMatch()
  })
})

describe('Force lists and the secret deployment', () => {
  function opponentSide(setup: Partial<WnSetup>): WnSide {
    return {
      playerId: 'host', playerName: 'H', forceName: '', faction: null, era: null, units: [], artillery: [],
      battle: { round: 1, units: {} }, vp: 0, commandUnitIds: [], setup: { ...BLANK_SETUP, ...setup }, updatedAt: 1,
    }
  }

  beforeEach(() => {
    const store = useWolfnetStore.getState()
    const forceId = store.createForce('Secret')
    store.addUnits(forceId, [{ entry: entry(), skill: 4 }, { entry: entry({ id: 'Locust LCT-1V', chassis: 'Locust', pv: 12 }), skill: 3 }])
    store.startMatch({ code: 'SECRET', role: 'guest', forceId, scenario: 1 })
  })
  afterEach(() => useWolfnetStore.getState().leaveMatch())

  it('sends the whole force list from the start, but not the pick', () => {
    const { match, setDeployment } = useWolfnetStore.getState()
    const list = match!.me.forceList!
    expect(list.units.map(u => u.pv)).toEqual([30, 14])
    setDeployment({ unitIds: [list.units[0].id], artilleryIds: [] })
    const sent = publicSide(useWolfnetStore.getState().match!.me)
    expect(sent.forceList?.units).toHaveLength(2)
    expect(sent.units).toEqual([])
    expect(useWolfnetStore.getState().match!.me.units.map(u => u.name)).toEqual([list.units[0].name])
  })

  it('needs a pick to lock in, and a lock to finish deploying; a locked pick stays put', () => {
    const s = () => useWolfnetStore.getState()
    s().setLocked(true)
    s().setSetupDone(true)
    expect(sideSetup(s().match!.me)).toMatchObject({ locked: false, done: false })
    const [first, second] = s().match!.me.forceList!.units
    s().setDeployment({ unitIds: [first.id], artilleryIds: [] })
    s().setLocked(true)
    s().setDeployment({ unitIds: [second.id], artilleryIds: [] })
    expect(s().match!.me.units.map(u => u.id)).toEqual([first.id])
    s().setSetupDone(true)
    s().setLocked(false)
    expect(sideSetup(s().match!.me)).toMatchObject({ locked: true, done: true, revealed: false })
  })

  it('reveals both deployments once both players are done, and keeps them revealed', () => {
    const s = () => useWolfnetStore.getState()
    s().setDeployment({ unitIds: [s().match!.me.forceList!.units[0].id], artilleryIds: [] })
    s().setLocked(true)
    s().receive({ kind: 'side', from: 'host', role: 'host', scenario: 1, side: opponentSide({ locked: true }) })
    s().setSetupDone(true)
    expect(publicSide(s().match!.me).units).toEqual([])
    s().receive({ kind: 'side', from: 'host', role: 'host', scenario: 1, side: { ...opponentSide({ locked: true, done: true }), updatedAt: 2 } })
    expect(sideSetup(s().match!.me).revealed).toBe(true)
    expect(publicSide(s().match!.me).units).toHaveLength(1)
    s().setSetupDone(false)
    s().setLocked(false)
    expect(sideSetup(s().match!.me).locked).toBe(true)
    expect(publicSide(s().match!.me).units).toHaveLength(1)
  })
})

describe('One-off games', () => {
  const hostSide = (oneOffList = false): WnSide => ({
    playerId: 'host', playerName: 'H', forceName: '', faction: null, era: null, units: [], artillery: [],
    battle: { round: 1, units: {} }, vp: 0, commandUnitIds: [], setup: BLANK_SETUP, updatedAt: oneOffList ? 2 : 1,
  })
  let forceId = ''
  beforeEach(() => {
    const store = useWolfnetStore.getState()
    forceId = store.createForce('Raid')
    store.addUnits(forceId, [{ entry: entry(), skill: 4 }, { entry: entry({ id: 'Locust LCT-1V', chassis: 'Locust', pv: 12 }), skill: 3 }])
  })
  afterEach(() => useWolfnetStore.getState().leaveMatch())

  it("deploys the host's whole list, locked in, from the start", () => {
    useWolfnetStore.getState().startMatch({ code: 'ONEOFF', role: 'host', forceId, scenario: 5, oneOff: true })
    const { match } = useWolfnetStore.getState()
    expect(match!.oneOff).toBe(true)
    expect(match!.me.units.map(u => u.pv)).toEqual([30, 14])
    expect(sideSetup(match!.me).locked).toBe(true)
    useWolfnetStore.getState().setDeployment({ unitIds: [], artilleryIds: [] })
    expect(useWolfnetStore.getState().match!.me.units).toHaveLength(2)
  })

  it("takes the host's one-off choice on the guest, replacing any pick not yet done", () => {
    const s = () => useWolfnetStore.getState()
    s().startMatch({ code: 'ONEOFF', role: 'guest', forceId, scenario: null, oneOff: true })
    expect(s().match!.oneOff).toBe(false)
    s().setDeployment({ unitIds: [s().match!.me.forceList!.units[0].id], artilleryIds: [] })
    s().setLocked(true)
    s().receive({ kind: 'side', from: 'host', role: 'host', scenario: 5, oneOff: true, side: hostSide(true) })
    expect(s().match!.oneOff).toBe(true)
    expect(s().match!.me.units).toHaveLength(2)
    expect(sideSetup(s().match!.me).locked).toBe(true)
  })

  it('still lets an over-limit list play: the checks are warnings', () => {
    const store = useWolfnetStore.getState()
    store.addUnits(forceId, [{ entry: entry({ id: 'Big', chassis: 'Big', pv: 240 }), skill: 4 }])
    store.startMatch({ code: 'ONEOFF', role: 'host', forceId, scenario: 5, oneOff: true })
    const me = useWolfnetStore.getState().match!.me
    expect(checkDeployment(me.forceList!, { unitIds: me.units.map(u => u.id), artilleryIds: [] }).problems).toContainEqual(expect.stringContaining('over the 250 PV'))
    useWolfnetStore.getState().setSetupDone(true)
    expect(sideSetup(useWolfnetStore.getState().match!.me).done).toBe(true)
  })

  it('stays a tournament match when the host leaves it unticked', () => {
    useWolfnetStore.getState().startMatch({ code: 'TOURNY', role: 'host', forceId, scenario: 5 })
    expect(useWolfnetStore.getState().match).toMatchObject({ oneOff: false, me: { units: [] } })
  })
})

describe('Match codes', () => {
  it('makes six readable characters and accepts typed-in variations', () => {
    const code = newMatchCode()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    expect(normalizeMatchCode(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `)).toBe(code)
    expect(normalizeMatchCode('ABC1O0')).toBeNull()
  })
})

describe('Match sync', () => {
  function side(playerId: string, updatedAt: number): WnSide {
    return { playerId, playerName: '', forceName: '', faction: null, era: null, units: [], artillery: [], battle: { round: 1, units: {} }, vp: 1, commandUnitIds: [], updatedAt }
  }

  beforeEach(() => {
    const store = useWolfnetStore.getState()
    const forceId = store.createForce('Mine')
    store.startMatch({ code: 'ABCDEF', role: 'guest', forceId, scenario: 3 })
  })

  it("takes the host's side and scenario, ignoring a third device and older news", () => {
    const { receive } = useWolfnetStore.getState()
    receive({ kind: 'side', from: 'host', role: 'host', scenario: 5, side: side('host', 10) })
    expect(useWolfnetStore.getState().match).toMatchObject({ scenario: 5, opponent: { playerId: 'host' } })
    receive({ kind: 'side', from: 'other', role: 'guest', scenario: null, side: side('other', 20) })
    receive({ kind: 'side', from: 'host', role: 'host', scenario: 5, side: { ...side('host', 5), vp: 3 } })
    expect(useWolfnetStore.getState().match?.opponent).toMatchObject({ playerId: 'host', vp: 1 })
  })

  it("doesn't take its own messages, and never sends pending marks", () => {
    const { receive, playerId, markBattle } = useWolfnetStore.getState()
    receive({ kind: 'side', from: playerId, role: 'host', scenario: 1, side: side(playerId, 99) })
    expect(useWolfnetStore.getState().match?.opponent).toBeNull()
    markBattle('x', { armor: 2 })
    const me = useWolfnetStore.getState().match!.me
    const sent = publicSide({ ...me, setup: { ...sideSetup(me), revealed: true } })
    expect(sent.battle.units.x).toEqual({ committed: expect.objectContaining({ armor: 0 }), notes: '', destroyedRound: undefined })
  })
})

describe('saved forces move onto the MUL’s eras and factions (ADR 0012)', () => {
  const saved = (era: number | null, faction: string | null) =>
    ({ ...force([]), era, faction, generalList: 'IS Clan General' }) as unknown as Parameters<typeof migrateForce>[0]

  it('turns an old era position into its MUL era id, and clears the Republic Age, which is now two eras', () => {
    expect(migrateForce(saved(0, null)).era).toBe(1)
    expect(migrateForce(saved(3, null)).era).toBe(11)
    expect(migrateForce(saved(5, null)).era).toBe(4)
    expect(migrateForce(saved(8, null)).era).toBeNull()
    expect(migrateForce(saved(10, null)).era).toBe(13)
    expect(migrateForce(saved(null, null)).era).toBeNull()
  })

  it('renames factions the MUL renamed, clears ones it split, and drops the General List', () => {
    expect(migrateForce(saved(0, 'Free Worlds League (Duchy of Andurien)')).faction).toBe('Duchy of Andurien (FWL)')
    expect(migrateForce(saved(0, 'Escorpión Imperio')).faction).toBe('Scorpion Empire')
    expect(migrateForce(saved(0, 'Star League (Clan Wolf)')).faction).toBeNull()
    expect(migrateForce(saved(0, 'Clan Wolf')).faction).toBe('Clan Wolf')
    expect(migrateForce(saved(0, null))).not.toHaveProperty('generalList')
  })

  it('migrates both sides of a match in progress too', () => {
    const side = { playerId: 'p', era: 8, faction: 'Rim Worlds Republic - Home Guard' } as unknown as WnSide
    expect(migrateSide(side)).toMatchObject({ era: null, faction: 'Rim Worlds Republic' })
  })
})
