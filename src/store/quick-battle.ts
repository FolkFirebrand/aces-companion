// Quick Battle: one Aces game with no campaign. Kept apart from the campaign (its own localStorage key and never in
// the Campaign File), so a Quick Battle never touches a campaign and vice versa. One per device.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { v4 as uuidv4 } from 'uuid'
import type { BattleMarks, OpposingUnit, SortieBattle, Unit } from '@/lib/types'
import { addCopies } from '@/lib/opposing-force'
import type { OpposingTemplate } from '@/lib/opposing-force'
import { commitUnit, sortieBattle, unitBattle, withPending } from '@/lib/battle'

export type QuickSide = 'player' | 'opposing'

export interface QuickBattle {
  /** New for every battle and rematch, so the play screen's layout starts fresh. */
  id: string
  /** Both forces hold units the way an Opposing Force does: each with its own Skill, copies numbered. */
  player: OpposingUnit[]
  opposing: OpposingUnit[]
  /** A PV to build each side up to (optional); over it only warns. */
  pvTarget: Partial<Record<QuickSide, number>>
  /** The campaign book the Opposing Force section offers. */
  campaignBook?: string
  battle?: SortieBattle
  /** Set once "Battle over" is confirmed; the cards are then read-only. */
  finishedAt?: string
  updatedAt: string
}

const now = () => new Date().toISOString()

export function blankQuickBattle(): QuickBattle {
  return { id: uuidv4(), player: [], opposing: [], pvTarget: {}, updatedAt: now() }
}

/** A card's unit: the side's unit with the fields a Player Force unit has. */
export function quickCardUnit(u: OpposingUnit): Unit {
  return { ...u, pilotId: null, totalSpEarned: 0 }
}

interface QuickBattleState {
  quick: QuickBattle
  hasUnits: () => boolean
  /** Throws the current battle away and starts a blank one. */
  newBattle: () => void
  /** The same forces again, with the battle cleared. */
  rematch: () => void
  addCopies: (side: QuickSide, template: OpposingTemplate, count: number) => void
  updateUnit: (side: QuickSide, unitId: string, partial: Partial<Pick<OpposingUnit, 'nameAndVariant' | 'skill'>>) => void
  removeUnit: (side: QuickSide, unitId: string) => void
  clearSide: (side: QuickSide) => void
  setPvTarget: (side: QuickSide, pv: number | undefined) => void
  setCampaignBook: (id: string) => void
  markBattle: (unitId: string, change: Partial<BattleMarks>) => void
  applyBattle: (unitId: string) => void
  discardBattle: (unitId: string) => void
  endRound: () => void
  discardAllBattle: () => void
  setBattleNotes: (unitId: string, notes: string) => void
  finish: () => void
}

type Set = (fn: (s: QuickBattleState) => Partial<QuickBattleState>) => void

/** Changes one side while the battle is still being played (a finished one is read-only). */
function changeQuick(set: Set, change: (q: QuickBattle) => Partial<QuickBattle>) {
  set(s => (s.quick.finishedAt ? {} : { quick: { ...s.quick, ...change(s.quick), updatedAt: now() } }))
}

function withBattle(set: Set, change: (battle: SortieBattle, units: Record<string, Unit>) => SortieBattle) {
  changeQuick(set, q => {
    const units = Object.fromEntries([...q.player, ...q.opposing].map(u => [u.id, quickCardUnit(u)]))
    return { battle: change(sortieBattle(q.battle), units) }
  })
}

export const useQuickBattleStore = create<QuickBattleState>()(
  persist(
    (set, get) => ({
      quick: blankQuickBattle(),
      hasUnits: () => get().quick.player.length + get().quick.opposing.length > 0,

      newBattle: () => set(s => ({ quick: { ...blankQuickBattle(), ...(s.quick.campaignBook ? { campaignBook: s.quick.campaignBook } : {}) } })),

      rematch: () => set(s => {
        const rest = { ...s.quick }
        delete rest.battle
        delete rest.finishedAt
        return { quick: { ...rest, id: uuidv4(), updatedAt: now() } }
      }),

      addCopies: (side, template, count) =>
        changeQuick(set, q => ({ [side]: addCopies(q[side], template, count, uuidv4) })),

      updateUnit: (side, unitId, partial) =>
        changeQuick(set, q => ({ [side]: q[side].map(u => (u.id === unitId ? { ...u, ...partial } : u)) })),

      removeUnit: (side, unitId) =>
        changeQuick(set, q => ({ [side]: q[side].filter(u => u.id !== unitId) })),

      clearSide: (side) => changeQuick(set, () => ({ [side]: [] })),

      setPvTarget: (side, pv) =>
        changeQuick(set, q => {
          const pvTarget = { ...q.pvTarget }
          if (pv && pv > 0) pvTarget[side] = pv
          else delete pvTarget[side]
          return { pvTarget }
        }),

      setCampaignBook: (id) => set(s => ({ quick: { ...s.quick, campaignBook: id } })),

      markBattle: (unitId, change) =>
        withBattle(set, battle => ({ ...battle, units: { ...battle.units, [unitId]: withPending(unitBattle(battle, unitId), change) } })),

      applyBattle: (unitId) =>
        withBattle(set, (battle, units) => ({
          ...battle, units: { ...battle.units, [unitId]: commitUnit(unitBattle(battle, unitId), battle.round, units[unitId] ?? {}) },
        })),

      discardBattle: (unitId) =>
        withBattle(set, battle => ({ ...battle, units: { ...battle.units, [unitId]: { ...unitBattle(battle, unitId), pending: undefined } } })),

      endRound: () =>
        withBattle(set, (battle, units) => ({
          round: battle.round + 1,
          units: Object.fromEntries(Object.entries(battle.units).map(([id, record]) => [id, commitUnit(record, battle.round, units[id] ?? {})])),
        })),

      discardAllBattle: () =>
        withBattle(set, battle => ({
          ...battle,
          units: Object.fromEntries(Object.entries(battle.units).map(([id, record]) => [id, { ...record, pending: undefined }])),
        })),

      setBattleNotes: (unitId, notes) =>
        withBattle(set, battle => ({ ...battle, units: { ...battle.units, [unitId]: { ...unitBattle(battle, unitId), notes } } })),

      finish: () => changeQuick(set, () => ({ finishedAt: now() })),
    }),
    { name: 'aces-quick-battle', version: 1, partialize: s => ({ quick: s.quick }) },
  ),
)
