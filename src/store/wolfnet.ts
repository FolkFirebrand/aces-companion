// The Wolfnet 350 module's own store: saved forces and the match in progress. Kept apart from the campaign (its own
// localStorage key), so a Wolfnet force never touches an Aces campaign and vice versa.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { v4 as uuidv4 } from 'uuid'
import type { BattleMarks, Unit } from '@/lib/types'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import { commitUnit, sortieBattle, unitBattle, withPending } from '@/lib/battle'
import { SKILL_BOUNDS, cardUnit, matchUnits, unitFromListEntry } from '@/lib/wolfnet/rules'
import type { ArtilleryKind, MatchRole, TerrainOption, WnDeployment, WnForce, WnMatch, WnSetup, WnSide } from '@/lib/wolfnet/types'
import { BLANK_SETUP, nextRollAttempt, sideSetup, terrainRoll } from '@/lib/wolfnet/setup'
import type { MatchMessage } from '@/lib/wolfnet/sync'
import { migrateForce, migrateSide } from '@/lib/wolfnet/migrate'

const now = () => new Date().toISOString()

function blankForce(name: string, oneOff: boolean): WnForce {
  return {
    id: uuidv4(), name, era: null, faction: null, units: [], artillery: [], deployments: [],
    ...(oneOff ? { oneOff } : {}),
    createdAt: now(), updatedAt: now(),
  }
}

export interface StartMatch {
  code: string
  role: MatchRole
  forceId: string
  scenario: number | null
  /** A one-off game with a single 250 PV list each; ignored for a guest, who takes the host's. */
  oneOff?: boolean
}

interface WolfnetState {
  /** This device's player, so the other device can tell the two sides apart. */
  playerId: string
  playerName: string
  forces: WnForce[]
  match: WnMatch | null

  setPlayerName: (name: string) => void
  /** A 350 PV tournament force, or a 250 PV one-off force. Returns its id. */
  createForce: (name?: string, oneOff?: boolean) => string
  updateForce: (forceId: string, change: Partial<Pick<WnForce, 'name' | 'era' | 'faction'>>) => void
  deleteForce: (forceId: string) => void
  addUnit: (forceId: string, entry: UnitListEntry) => void
  /** Adds several units at once, e.g. from an uploaded force file. */
  addUnits: (forceId: string, units: { entry: UnitListEntry; skill: number }[]) => void
  setUnitSkill: (forceId: string, unitId: string, skill: number) => void
  removeUnit: (forceId: string, unitId: string) => void
  addArtillery: (forceId: string, kind: ArtilleryKind) => void
  removeArtillery: (forceId: string, artilleryId: string) => void
  /** Adds the deployment, or replaces the one with its id. Returns its id. */
  saveDeployment: (forceId: string, deployment: Omit<WnDeployment, 'id'> & { id?: string }) => string
  deleteDeployment: (forceId: string, deploymentId: string) => void

  startMatch: (start: StartMatch) => boolean
  leaveMatch: () => void
  setScenario: (scenario: number | null) => void
  /** This player's 250 PV pick from their force list; ignored once locked in. */
  setDeployment: (pick: Pick<WnDeployment, 'unitIds' | 'artilleryIds'>) => void
  /** Locks the pick in (it needs at least one unit), or unlocks it until deployment is done or revealed. */
  setLocked: (locked: boolean) => void
  setTemplatesPlaced: (placed: boolean) => void
  /** This player's 2D6 for Terrain Phase initiative; after a tie it counts as the reroll. */
  rollTerrain: (value: number) => void
  /** The roll's winner picks: place the first terrain piece, or win Round 1 initiative. */
  chooseTerrainOption: (option: TerrainOption) => void
  /** Ticks or unticks a terrain piece as placed by this player. */
  toggleTerrain: (pieceId: string) => void
  setTemplatesChecked: (checked: boolean) => void
  /** Deployment done (it needs a locked pick), or back to setup. Both players done reveals the deployments. */
  setSetupDone: (done: boolean) => void
  setVp: (vp: number) => void
  toggleCommandUnit: (unitId: string) => void
  markBattle: (unitId: string, change: Partial<BattleMarks>) => void
  applyBattle: (unitId: string) => void
  discardBattle: (unitId: string) => void
  discardAllBattle: () => void
  setBattleNotes: (unitId: string, notes: string) => void
  endRound: () => void
  /** A message from the match channel: the opponent's side, or their scenario if they host. */
  receive: (message: MatchMessage) => void
}

function withForce(forces: WnForce[], forceId: string, change: (force: WnForce) => Partial<WnForce>): WnForce[] {
  return forces.map(f => (f.id === forceId ? { ...f, ...change(f), updatedAt: now() } : f))
}

function withMe(match: WnMatch | null, change: (me: WnSide) => Partial<WnSide>): { match: WnMatch | null } {
  if (!match) return { match }
  return { match: { ...match, me: { ...match.me, ...change(match.me), updatedAt: Date.now() } } }
}

function withSetup(match: WnMatch | null, change: (setup: WnSetup) => Partial<WnSetup>): { match: WnMatch | null } {
  return withMe(match, me => {
    const setup = sideSetup(me)
    return { setup: { ...setup, ...change(setup) } }
  })
}

/** In a one-off game the whole list is the deployment, locked in from the start. */
function withWholeList(match: WnMatch): WnMatch {
  const list = match.me.forceList
  const setup = sideSetup(match.me)
  if (!match.oneOff || !list || setup.done || setup.revealed) return match
  if (setup.locked && match.me.units.length === list.units.length && match.me.artillery.length === list.artillery.length) return match
  return {
    ...match,
    me: { ...match.me, units: list.units, artillery: list.artillery, setup: { ...setup, locked: true }, updatedAt: Date.now() },
  }
}

/** Marks the deployments revealed once both players are done; they stay revealed after that. */
function withReveal(match: WnMatch | null): { match: WnMatch | null } {
  if (!match) return { match }
  const mine = sideSetup(match.me)
  if (mine.revealed || !mine.done || !match.opponent || !sideSetup(match.opponent).done) return { match }
  return withSetup(match, () => ({ revealed: true }))
}

function cardFor(me: WnSide, unitId: string): Pick<Unit, 'unitType'> & Partial<Unit> {
  const unit = me.units.find(u => u.id === unitId)
  // A record for a unit not deployed can't be destroyed by structure; any type will do.
  return unit ? cardUnit(unit) : { unitType: 'BattleMech' }
}

export const useWolfnetStore = create<WolfnetState>()(
  persist(
    (set, get) => ({
      playerId: uuidv4(),
      playerName: '',
      forces: [],
      match: null,

      setPlayerName: playerName => set(s => ({ playerName, ...withMe(s.match, () => ({ playerName })) })),

      createForce: (name = '', oneOff = false) => {
        const force = blankForce(name, oneOff)
        set(s => ({ forces: [...s.forces, force] }))
        return force.id
      },

      updateForce: (forceId, change) => set(s => ({ forces: withForce(s.forces, forceId, () => change) })),

      deleteForce: forceId => set(s => ({ forces: s.forces.filter(f => f.id !== forceId) })),

      addUnit: (forceId, entry) =>
        set(s => ({ forces: withForce(s.forces, forceId, f => ({ units: [...f.units, unitFromListEntry(entry, uuidv4())] })) })),

      addUnits: (forceId, units) =>
        set(s => ({
          forces: withForce(s.forces, forceId, f => ({
            units: [...f.units, ...units.map(({ entry, skill }) => ({ ...unitFromListEntry(entry, uuidv4()), skill }))],
          })),
        })),

      setUnitSkill: (forceId, unitId, skill) => {
        const clamped = Math.min(SKILL_BOUNDS.max, Math.max(SKILL_BOUNDS.min, Math.round(skill)))
        set(s => ({ forces: withForce(s.forces, forceId, f => ({ units: f.units.map(u => (u.id === unitId ? { ...u, skill: clamped } : u)) })) }))
      },

      // Deployments drop a removed unit too, so a saved list never points at a unit that's gone.
      removeUnit: (forceId, unitId) =>
        set(s => ({
          forces: withForce(s.forces, forceId, f => ({
            units: f.units.filter(u => u.id !== unitId),
            deployments: f.deployments.map(d => ({ ...d, unitIds: d.unitIds.filter(id => id !== unitId) })),
          })),
        })),

      addArtillery: (forceId, kind) =>
        set(s => ({ forces: withForce(s.forces, forceId, f => ({ artillery: [...f.artillery, { id: uuidv4(), kind }] })) })),

      removeArtillery: (forceId, artilleryId) =>
        set(s => ({
          forces: withForce(s.forces, forceId, f => ({
            artillery: f.artillery.filter(a => a.id !== artilleryId),
            deployments: f.deployments.map(d => ({ ...d, artilleryIds: d.artilleryIds.filter(id => id !== artilleryId) })),
          })),
        })),

      saveDeployment: (forceId, deployment) => {
        const id = deployment.id ?? uuidv4()
        const saved: WnDeployment = { ...deployment, id }
        set(s => ({
          forces: withForce(s.forces, forceId, f => ({
            deployments: f.deployments.some(d => d.id === id) ? f.deployments.map(d => (d.id === id ? saved : d)) : [...f.deployments, saved],
          })),
        }))
        return id
      },

      deleteDeployment: (forceId, deploymentId) =>
        set(s => ({ forces: withForce(s.forces, forceId, f => ({ deployments: f.deployments.filter(d => d.id !== deploymentId) })) })),

      startMatch: ({ code, role, forceId, scenario, oneOff = false }) => {
        const { forces, playerId, playerName } = get()
        const force = forces.find(f => f.id === forceId)
        if (!force) return false
        const me: WnSide = {
          playerId, playerName, forceName: force.name, faction: force.faction, era: force.era,
          units: [], artillery: [],
          forceList: { units: matchUnits(force, force.units.map(u => u.id)), artillery: force.artillery },
          battle: { round: 1, units: {} }, vp: 0, commandUnitIds: [], setup: BLANK_SETUP, updatedAt: Date.now(),
        }
        set({ match: withWholeList({ code, role, scenario: role === 'host' ? scenario : null, oneOff: role === 'host' ? oneOff : false, me, deployments: force.deployments, opponent: null, startedAt: now() }) })
        return true
      },

      leaveMatch: () => set({ match: null }),

      setScenario: scenario => set(s => (s.match?.role === 'host' ? { match: { ...s.match, scenario, me: { ...s.match.me, updatedAt: Date.now() } } } : s)),

      setDeployment: ({ unitIds, artilleryIds }) => set(s => {
        const list = s.match?.me.forceList
        if (!s.match || !list || sideSetup(s.match.me).locked) return s
        return withMe(s.match, () => ({
          units: list.units.filter(u => unitIds.includes(u.id)),
          artillery: list.artillery.filter(a => artilleryIds.includes(a.id)),
          commandUnitIds: [],
        }))
      }),

      setLocked: locked => set(s => withSetup(s.match, setup => {
        if (locked && !s.match?.me.units.length) return {}
        if (!locked && (setup.done || setup.revealed)) return {}
        return { locked }
      })),

      setTemplatesPlaced: templatesPlaced => set(s => withSetup(s.match, () => ({ templatesPlaced }))),

      rollTerrain: value => set(s => {
        const opponent = sideSetup(s.match?.opponent)
        return withSetup(s.match, setup => {
          if (terrainRoll(setup, opponent).state === 'won') return {}
          return { roll: { value: Math.min(12, Math.max(2, Math.round(value))), attempt: nextRollAttempt(setup, opponent) }, option: null }
        })
      }),

      chooseTerrainOption: option => set(s => {
        const roll = terrainRoll(sideSetup(s.match?.me), sideSetup(s.match?.opponent))
        return roll.state === 'won' && roll.winner === 'me' ? withSetup(s.match, () => ({ option })) : s
      }),

      toggleTerrain: pieceId => set(s => withSetup(s.match, setup => {
        const terrain = { ...setup.terrain }
        if (pieceId in terrain) delete terrain[pieceId]
        else terrain[pieceId] = Date.now()
        return { terrain }
      })),

      setTemplatesChecked: templatesChecked => set(s => withSetup(s.match, () => ({ templatesChecked }))),

      setSetupDone: done => set(s => withReveal(withSetup(s.match, setup => (done && !setup.locked ? {} : { done })).match)),

      setVp: vp => set(s => withMe(s.match, () => ({ vp: Math.max(0, Math.round(vp)) }))),

      toggleCommandUnit: unitId => set(s => withMe(s.match, me => ({
        commandUnitIds: me.commandUnitIds.includes(unitId) ? me.commandUnitIds.filter(id => id !== unitId) : [...me.commandUnitIds, unitId],
      }))),

      markBattle: (unitId, change) => set(s => withMe(s.match, me => ({
        battle: { ...me.battle, units: { ...me.battle.units, [unitId]: withPending(unitBattle(me.battle, unitId), change) } },
      }))),

      applyBattle: unitId => set(s => withMe(s.match, me => ({
        battle: { ...me.battle, units: { ...me.battle.units, [unitId]: commitUnit(unitBattle(me.battle, unitId), me.battle.round, cardFor(me, unitId)) } },
      }))),

      discardBattle: unitId => set(s => withMe(s.match, me => ({
        battle: { ...me.battle, units: { ...me.battle.units, [unitId]: { ...unitBattle(me.battle, unitId), pending: undefined } } },
      }))),

      discardAllBattle: () => set(s => withMe(s.match, me => ({
        battle: { ...me.battle, units: Object.fromEntries(Object.entries(me.battle.units).map(([id, r]) => [id, { ...r, pending: undefined }])) },
      }))),

      setBattleNotes: (unitId, notes) => set(s => withMe(s.match, me => ({
        battle: { ...me.battle, units: { ...me.battle.units, [unitId]: { ...unitBattle(me.battle, unitId), notes } } },
      }))),

      endRound: () => set(s => withMe(s.match, me => {
        const battle = sortieBattle(me.battle)
        return {
          battle: {
            round: battle.round + 1,
            units: Object.fromEntries(Object.entries(battle.units).map(([id, r]) => [id, commitUnit(r, battle.round, cardFor(me, id))])),
          },
        }
      })),

      receive: message => set(s => {
        const match = s.match
        if (!match || message.from === s.playerId || message.kind !== 'side') return s
        // The first other player to send a side is the opponent; anyone else on the code is ignored.
        if (match.opponent && match.opponent.playerId !== message.from) return s
        if (match.opponent && match.opponent.updatedAt > message.side.updatedAt) return s
        const fromHost = match.role === 'guest' && message.role === 'host'
        const scenario = fromHost ? message.scenario : match.scenario
        const oneOff = fromHost ? !!message.oneOff : match.oneOff
        return withReveal(withWholeList({ ...match, scenario, oneOff, opponent: message.side }))
      }),
    }),
    {
      name: 'aces-wolfnet',
      version: 2,
      // Version 2 saves eras by MUL id and factions by their MUL names, with no General List (ADR 0012).
      migrate: (persistedState: unknown, fromVersion: number) => {
        const state = persistedState as Pick<WolfnetState, 'playerId' | 'playerName' | 'forces' | 'match'>
        if (fromVersion >= 2) return state
        const match = state.match && {
          ...state.match,
          me: migrateSide(state.match.me),
          opponent: state.match.opponent && migrateSide(state.match.opponent),
        }
        return { ...state, forces: (state.forces ?? []).map(migrateForce), match }
      },
    },
  ),
)
