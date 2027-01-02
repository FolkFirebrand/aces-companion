import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { v4 as uuidv4 } from 'uuid'
import type {
  Campaign, Unit, NamedPilot, MemorialEntry,
  Sortie, PurchaseEntry, StatTrack, FieldedUnit, HireRequest, SetupDraft, PilotRedo, BattleMarks, SortieBattle, OpposingUnit, OpposingListUnit
} from '@/lib/types'
import {
  selectAvailableSP, selectCompletionBlockers, selectEffectivePilot, selectMvpCandidates, selectPilotTracksLocked,
  selectPilotShares, selectReopenBlocker, selectHireBlocker, selectDismissBlocker, MAX_NAMED_PILOTS,
  selectSetupForceErrors, selectSetupPilotErrors, selectWarchestBalance, selectCanEditStartingForce,
} from './selectors'
import { configurationStats } from '@/lib/unit-list/convert'
import { battleDamageState, commitUnit, sortieBattle, trulyDestroyedCause, unitBattle, withPending } from '@/lib/battle'
import { addCopies, checkListUnits } from '@/lib/opposing-force'
import { bookListedPv } from '@/lib/book-forces'
import type { BookPlayerTemplate } from '@/lib/book-forces'
import { campaignBookFor } from '@/lib/campaign-books'
import type { OpposingTemplate } from '@/lib/opposing-force'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import { NAMED_PILOT_STARTING_SP, STARTING_SP, omniReconfigurationCost, purchasePrice, salePrice, unspentPvSp } from '@/lib/rules'
import { applySortie, revertSortie } from '@/lib/sortie-effects'
import { reconfiguredUnit, selectCanPilot, selectSortieUnit } from './selectors'
import type { OmniReconfiguration } from './selectors'
import {
  CAMPAIGN_SCHEMA_VERSION, UPGRADE_STEPS, runUpgrades, createCampaignFile,
  readCampaignFile, hasCampaignData, campaignFileMyUnits,
} from '@/lib/campaign-file'
import { useMyUnitsStore } from './my-units'
import type { CampaignFile, ReadCampaignFileResult, SavedData } from '@/lib/campaign-file'

function defaultCampaign(): Campaign {
  return {
    id: uuidv4(),
    name: '',
    forceName: '',
    commandingOfficer: '',
    difficultyLevel: 'standard',
    customPvPercent: 0,
    customSpPercent: 100,
    startingWarchest: STARTING_SP,
    warchestBase: STARTING_SP,
    units: [],
    namedPilots: [],
    memorial: [],
    sorties: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

const trackField: Record<StatTrack, 'spSpentOnSkill' | 'spSpentOnEdgeTokens' | 'spSpentOnEdgeAbilities'> = {
  skill: 'spSpentOnSkill',
  edgeTokens: 'spSpentOnEdgeTokens',
  edgeAbilities: 'spSpentOnEdgeAbilities',
}

// While the force is set up (ADR 0009), the Starting Warchest is its base plus 40 SP per unspent PV, worked out
// again after every change so no route in (setup, Build the Force, an upload, a loaded file) can leave it stale.
function settle(campaign: Campaign): Campaign {
  if (!selectCanEditStartingForce(campaign)) return campaign
  return { ...campaign, startingWarchest: campaign.warchestBase + unspentPvSp(startingForcePv(campaign)) }
}

// An OMNI reconfigured in a draft sortie is paid for as a purchase, so the force is set up at its PV from before.
function startingForcePv(campaign: Pick<Campaign, 'units' | 'sorties'>): { pvAtSkill4: number }[] {
  const pvBefore = new Map<string, number>()
  for (const sortie of campaign.sorties) {
    if (sortie.status !== 'draft') continue
    for (const p of sortie.purchases) {
      if (p.kind === 'omni' && p.fromUnit && !pvBefore.has(p.unitId)) pvBefore.set(p.unitId, p.fromUnit.pvAtSkill4)
    }
  }
  return campaign.units.map(u => ({ pvAtSkill4: pvBefore.get(u.id) ?? u.pvAtSkill4 }))
}

// The unit's own things (pilot, SP, photo) stay as they are now when its old configuration comes back.
const UNIT_OWN_FIELDS = ['pilotId', 'totalSpEarned', 'photoUrl', 'currentSkill'] as const

function unreconfiguredUnit(current: Unit, before: Unit): Unit {
  const unit: Unit = { ...before }
  for (const key of UNIT_OWN_FIELDS) {
    if (current[key] === undefined) delete unit[key]
    else Object.assign(unit, { [key]: current[key] })
  }
  return unit
}

// Undoes a draft sortie's OMNI reconfigurations on the roster, latest first.
function undoReconfigurations(units: Unit[], purchases: PurchaseEntry[]): Unit[] {
  return [...purchases].reverse().reduce((next, p) => (p.kind === 'omni' && p.fromUnit
    ? next.map(u => (u.id === p.unitId ? unreconfiguredUnit(u, p.fromUnit!) : u))
    : next), units)
}

function touch(campaign: Campaign): Campaign {
  return settle({ ...campaign, updatedAt: new Date().toISOString() })
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function withDraftSortie(campaign: Campaign, sortieId: string, change: (sortie: Sortie) => Partial<Sortie>) {
  const sortie = campaign.sorties.find(s => s.id === sortieId)
  if (!sortie || sortie.status !== 'draft') return { campaign }
  return { campaign: touch({ ...campaign, sorties: campaign.sorties.map(s => (s.id === sortieId ? { ...s, ...change(s) } : s)) }) }
}

// Play mode changes a draft sortie's battle; the roster's units give each card its structure (ADR 0002).
function withBattle(campaign: Campaign, sortieId: string, change: (battle: SortieBattle, units: Record<string, Unit>) => SortieBattle) {
  const sortie = campaign.sorties.find(s => s.id === sortieId)
  if (!sortie || sortie.status !== 'draft') return { campaign }
  // Cards are Fielded Units (the roster's units, as this sortie configured them), any book Player Force units and the
  // sortie's Opposing Force (#42).
  const units: Record<string, Unit> = Object.fromEntries([
    ...campaign.units.map(u => [u.id, selectSortieUnit(sortie, u)]),
    ...[...(sortie.bookPlayerUnits ?? []), ...(sortie.opposingForce ?? [])].map(u => [u.id, { ...u, pilotId: null, totalSpEarned: 0 }]),
  ])
  const battle = change(sortieBattle(sortie.battle), units)
  return { campaign: touch({ ...campaign, sorties: campaign.sorties.map(s => (s.id === sortieId ? { ...s, battle } : s)) }) }
}

// The Force Commander must be a Named Pilot fielded in the sortie.
function withValidCommander(sortie: Sortie): Sortie {
  const stillFielded = sortie.fieldedUnits.some(f => f.pilotId !== null && f.pilotId === sortie.forceCommanderPilotId)
  return stillFielded ? sortie : { ...sortie, forceCommanderPilotId: null }
}

// Units join and leave the force for free until the campaign is under way; a removed unit also leaves any draft sortie.
function withStartingForce(campaign: Campaign, units: Unit[]) {
  if (!selectCanEditStartingForce(campaign)) return { campaign }
  const kept = new Set(units.map(u => u.id))
  const sorties = campaign.sorties.map(s => (s.status === 'draft'
    ? withValidCommander({ ...s, fieldedUnits: s.fieldedUnits.filter(f => kept.has(f.unitId)) })
    : s))
  return { campaign: touch({ ...campaign, units, sorties }) }
}

type SetCampaign = (fn: (s: { campaign: Campaign }) => { campaign: Campaign }) => void

function addPurchaseTo(set: SetCampaign, sortieId: string, purchase: PurchaseEntry) {
  set(s => ({
    campaign: touch({
      ...s.campaign,
      sorties: s.campaign.sorties.map(s2 =>
        s2.id === sortieId ? withConfiguredFielded({ ...s2, purchases: [...s2.purchases, purchase] }, s.campaign.units) : s2
      ),
    }),
  }))
}

// What a Fielded Unit records of its unit.
function fieldedStats(unit: Unit): Pick<FieldedUnit, 'nameAndVariant' | 'unitType' | 'pvAtSkill4' | 'size' | 'ene'> {
  return { nameAndVariant: unit.nameAndVariant, unitType: unit.unitType, pvAtSkill4: unit.pvAtSkill4, size: unit.size, ene: unit.ene }
}

// Reconfiguring an OMNI, or undoing it, changes the unit already fielded in this sortie too.
function withConfiguredFielded(sortie: Sortie, units: Unit[]): Sortie {
  if (sortie.status !== 'draft') return sortie
  return {
    ...sortie,
    fieldedUnits: sortie.fieldedUnits.map(f => {
      const unit = units.find(u => u.id === f.unitId)
      return unit ? { ...f, ...fieldedStats(selectSortieUnit(sortie, unit)) } : f
    }),
  }
}

function emptySetup(): SetupDraft {
  return {
    step: 1, name: '', forceName: '', commandingOfficer: '', difficultyLevel: 'standard', customPvPercent: 0,
    customSpPercent: 100, units: [], pilots: [],
  }
}

interface CampaignStore {
  campaign: Campaign
  /** A new campaign being set up; kept (and saved) until started or cancelled. */
  setupDraft: SetupDraft | null
  startSetup: () => void
  /** Starts a setup that carries over a finished campaign's force and Named Pilots. */
  startExistingForceSetup: (finished: Campaign) => void
  updateSetup: (partial: Partial<SetupDraft>) => void
  addSetupUnit: (unit: Unit) => void
  removeSetupUnit: (unitId: string) => void
  addSetupOpposingUnit: (unit: OpposingListUnit) => void
  removeSetupOpposingUnit: (unitId: string) => void
  addSetupPilot: (pilot: NamedPilot) => void
  updateSetupPilot: (pilotId: string, partial: Partial<NamedPilot>) => void
  removeSetupPilot: (pilotId: string) => void
  /**
   * Once per carried-over pilot: take back all their spent SP to split again ('reallocate'), or make them a new
   * pilot with 150 SP ('reset'). Either way their Edge Abilities are cleared, to be chosen again.
   */
  redoSetupPilot: (pilotId: string, redo: PilotRedo) => void
  cancelSetup: () => void
  /** Replaces the campaign in this browser with the new one; false if a setup rule is broken. */
  finishSetup: () => boolean
  updateCampaignMeta: (partial: Partial<Campaign>) => void
  addUnit: (unit: Unit) => void
  updateUnit: (id: string, partial: Partial<Unit>) => void
  removeUnit: (id: string) => void
  /** Build the Force from the Roster, before the first sortie: unspent PV still converts to SP. */
  addStartingUnit: (unit: Unit) => void
  removeStartingUnit: (id: string) => void
  assignPilot: (unitId: string, pilotId: string | null) => void
  addPilot: (pilot: NamedPilot) => void
  updatePilot: (id: string, partial: Partial<NamedPilot>) => void
  spendOnStat: (pilotId: string, track: StatTrack, cost: number) => void
  refundStat: (pilotId: string, track: StatTrack, cost: number) => void
  addToMemorial: (entry: MemorialEntry) => void
  addMemorialEntry: (entry: Pick<MemorialEntry, 'name' | 'type' | 'note'>) => string
  updateMemorialEntry: (id: string, partial: Partial<Pick<MemorialEntry, 'name' | 'type' | 'note'>>) => void
  updateFieldedUnit: (sortieId: string, unitId: string, partial: Partial<FieldedUnit>) => void
  /** Play mode (#41): change a Fielded Unit's pending marks; Apply or End Round commits them. */
  markBattle: (sortieId: string, unitId: string, change: Partial<BattleMarks>) => void
  applyBattle: (sortieId: string, unitId: string) => void
  discardBattle: (sortieId: string, unitId: string) => void
  /** Commits every unit's pending marks and starts the next round. */
  endRound: (sortieId: string) => void
  /** Drops every unit's pending marks, on both sides. */
  discardAllBattle: (sortieId: string) => void
  /** After-Sortie step 3 (#46): fills in Fielded Units' Damage States from play mode, except those set by hand. */
  syncBattleResults: (sortieId: string) => void
  setBattleNotes: (sortieId: string, unitId: string, notes: string) => void
  /** Links a custom unit to a unit-list entry (#37): its stats and icon, keeping its name, pilot, photo and history. */
  linkUnit: (unitId: string, entry: UnitListEntry, keepPv: boolean) => void
  /** Sortie Setup step 6 (#40): add copies of an enemy unit, numbered when there is more than one. */
  addOpposingCopies: (sortieId: string, template: OpposingTemplate, count: number) => void
  /** Sortie Setup step 5: the book's ready-made Player Force for this sortie, replacing any loaded before; [] removes it. */
  setBookPlayerUnits: (sortieId: string, templates: BookPlayerTemplate[]) => void
  updateOpposingUnit: (sortieId: string, unitId: string, partial: Partial<Pick<OpposingUnit, 'nameAndVariant' | 'skill'>>) => void
  removeOpposingUnit: (sortieId: string, unitId: string) => void
  /** The Opposing Force Roster: the campaign's Opposing Force list, editable at any time. */
  addOpposingListUnit: (unit: OpposingListUnit) => void
  removeOpposingListUnit: (unitId: string) => void
  /** Sortie Setup step 6: check (or uncheck) units on the campaign's Opposing Force list into this sortie's Opposing Force. */
  checkOpposingListUnits: (sortieId: string, listUnitIds: string[], checked: boolean) => void
  removeFromMemorial: (id: string) => void
  addSortie: () => string
  updateSortie: (id: string, partial: Partial<Sortie>) => void
  deleteSortie: (id: string) => void
  setStepDone: (sortieId: string, stepId: string, done: boolean) => void
  buyUnit: (sortieId: string, unit: Unit) => void
  sellUnit: (sortieId: string, unitId: string) => void
  /** `toEntry`, a configuration from the unit list, also brings that configuration's stats. */
  reconfigureOmni: (sortieId: string, unitId: string, toName: string, toPv: number, toEntry?: UnitListEntry) => void
  /** Returns why the sortie wasn't completed (or wasn't saved), or null when it was. */
  completeSortie: (sortieId: string) => string | null
  hirePilot: (sortieId: string, hire: HireRequest) => void
  removeHire: (sortieId: string, pilotId: string) => void
  dismissPilot: (pilotId: string) => void
  setPilotAllocation: (sortieId: string, pilotId: string, track: StatTrack, amount: number) => void
  setMvp: (sortieId: string, pilotId: string | null) => void
  setFielded: (sortieId: string, unitId: string, fielded: boolean) => void
  assignFieldedPilot: (sortieId: string, unitId: string, pilotId: string | null) => void
  setForceCommander: (sortieId: string, pilotId: string | null) => void
  reopenSortie: (sortieId: string) => void
  removePurchase: (sortieId: string, purchaseId: string) => void
  exportCampaignFile: (now?: Date) => { fileName: string; contents: string }
  readCampaignFile: (text: string) => ReadCampaignFileResult
  loadCampaignFile: (file: CampaignFile) => void
  hasCampaignData: () => boolean
  resetStore: () => void
}

export const useCampaignStore = create<CampaignStore>()(
  persist(
    (set, get) => ({
      campaign: defaultCampaign(),
      setupDraft: null,

      startSetup: () => set(s => ({ setupDraft: s.setupDraft ?? emptySetup() })),

      startExistingForceSetup: (finished) => set({
        setupDraft: {
          ...emptySetup(),
          forceName: finished.forceName,
          commandingOfficer: finished.commandingOfficer,
          units: finished.units,
          pilots: finished.namedPilots.map(p => {
            const pilot = selectEffectivePilot(finished, p)
            return {
              ...pilot,
              carriedOverSp: pilot.totalSpEarned - NAMED_PILOT_STARTING_SP,
              campaignHistory: finished.name ? [...pilot.campaignHistory, finished.name] : pilot.campaignHistory,
            }
          }),
          existingForce: {
            fromCampaign: finished.name,
            warchest: selectWarchestBalance(finished),
            unitIds: finished.units.map(u => u.id),
          },
        },
      }),

      updateSetup: (partial) => set(s => (s.setupDraft ? { setupDraft: { ...s.setupDraft, ...partial } } : s)),

      addSetupUnit: (unit) => set(s => (s.setupDraft ? { setupDraft: { ...s.setupDraft, units: [...s.setupDraft.units, unit] } } : s)),

      removeSetupUnit: (unitId) =>
        set(s => (s.setupDraft ? { setupDraft: { ...s.setupDraft, units: s.setupDraft.units.filter(u => u.id !== unitId) } } : s)),

      addSetupOpposingUnit: (unit) =>
        set(s => (s.setupDraft ? { setupDraft: { ...s.setupDraft, opposingForce: [...(s.setupDraft.opposingForce ?? []), unit] } } : s)),

      removeSetupOpposingUnit: (unitId) =>
        set(s => (s.setupDraft
          ? { setupDraft: { ...s.setupDraft, opposingForce: (s.setupDraft.opposingForce ?? []).filter(u => u.id !== unitId) } }
          : s)),

      addSetupPilot: (pilot) =>
        set(s => (s.setupDraft && s.setupDraft.pilots.length < MAX_NAMED_PILOTS
          ? { setupDraft: { ...s.setupDraft, pilots: [...s.setupDraft.pilots, pilot] } }
          : s)),

      updateSetupPilot: (pilotId, partial) =>
        set(s => (s.setupDraft
          ? { setupDraft: { ...s.setupDraft, pilots: s.setupDraft.pilots.map(p => (p.id === pilotId ? { ...p, ...partial } : p)) } }
          : s)),

      removeSetupPilot: (pilotId) =>
        set(s => (s.setupDraft ? { setupDraft: { ...s.setupDraft, pilots: s.setupDraft.pilots.filter(p => p.id !== pilotId) } } : s)),

      redoSetupPilot: (pilotId, redo) =>
        set(s => {
          const draft = s.setupDraft
          const pilot = draft?.pilots.find(p => p.id === pilotId)
          if (!draft?.existingForce || !pilot || pilot.carriedOverSp === undefined || draft.pilotRedos?.[pilotId]) return s
          const cleared = { spSpentOnSkill: 0, spSpentOnEdgeTokens: 0, spSpentOnEdgeAbilities: 0, edgeAbilitiesLearned: [] }
          const redone = redo === 'reset'
            ? { ...pilot, ...cleared, totalSpEarned: NAMED_PILOT_STARTING_SP, carriedOverSp: 0 }
            : { ...pilot, ...cleared }
          return {
            setupDraft: {
              ...draft,
              pilots: draft.pilots.map(p => (p.id === pilotId ? redone : p)),
              pilotRedos: { ...draft.pilotRedos, [pilotId]: redo },
            },
          }
        }),

      cancelSetup: () => set({ setupDraft: null }),

      finishSetup: () => {
        const draft = get().setupDraft
        if (!draft || selectSetupForceErrors(draft).length > 0 || selectSetupPilotErrors(draft).length > 0) return false
        const now = new Date().toISOString()
        const campaign: Campaign = {
          ...defaultCampaign(),
          name: draft.name.trim(),
          forceName: draft.forceName.trim(),
          commandingOfficer: draft.commandingOfficer.trim(),
          difficultyLevel: draft.difficultyLevel,
          customPvPercent: draft.customPvPercent,
          customSpPercent: draft.customSpPercent,
          // Aces Rulebook: an Existing Force's Warchest is raised to 400 SP if lower.
          warchestBase: draft.existingForce ? Math.max(STARTING_SP, draft.existingForce.warchest) : STARTING_SP,
          ...(draft.existingForce ? { existingForceFrom: draft.existingForce.fromCampaign } : {}),
          units: draft.units,
          namedPilots: draft.pilots.map(p => ({ ...p, callsign: p.callsign.trim() })),
          ...(draft.opposingForce?.length ? { opposingForceList: draft.opposingForce } : {}),
          ...(draft.opposingPvTarget ? { opposingPvTarget: draft.opposingPvTarget } : {}),
          createdAt: now,
          updatedAt: now,
        }
        set({ campaign: settle(campaign), setupDraft: null })
        return true
      },

      updateCampaignMeta: (partial) =>
        set(s => {
          // While the force is set up, a typed Starting Warchest sets the base under the unspent-PV SP.
          if (partial.startingWarchest !== undefined && selectCanEditStartingForce(s.campaign)) {
            const { startingWarchest, ...rest } = partial
            const force = { units: rest.units ?? s.campaign.units, sorties: rest.sorties ?? s.campaign.sorties }
            return { campaign: touch({ ...s.campaign, ...rest, warchestBase: startingWarchest - unspentPvSp(startingForcePv(force)) }) }
          }
          return { campaign: touch({ ...s.campaign, ...partial }) }
        }),

      addUnit: (unit) =>
        set(s => ({ campaign: touch({ ...s.campaign, units: [...s.campaign.units, unit] }) })),

      updateUnit: (id, partial) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            units: s.campaign.units.map(u => u.id === id ? { ...u, ...partial } : u),
          }),
        })),

      removeUnit: (id) =>
        set(s => ({ campaign: touch({ ...s.campaign, units: s.campaign.units.filter(u => u.id !== id) }) })),

      addStartingUnit: (unit) =>
        set(s => withStartingForce(s.campaign, [...s.campaign.units, unit])),

      removeStartingUnit: (id) =>
        set(s => withStartingForce(s.campaign, s.campaign.units.filter(u => u.id !== id))),

      assignPilot: (unitId, pilotId) =>
        set(s => {
          const pilot = pilotId ? s.campaign.namedPilots.find(p => p.id === pilotId) : null
          const unit = s.campaign.units.find(u => u.id === unitId)
          if (pilot && unit && !selectCanPilot(pilot, unit)) return s
          return {
            campaign: touch({
              ...s.campaign,
              units: s.campaign.units.map(u => {
                if (u.pilotId === pilotId && pilotId !== null) return { ...u, pilotId: null }
                if (u.id === unitId) return { ...u, pilotId }
                return u
              }),
            }),
          }
        }),

      addPilot: (pilot) =>
        set(s => ({ campaign: touch({ ...s.campaign, namedPilots: [...s.campaign.namedPilots, pilot] }) })),

      updatePilot: (id, partial) =>
        set(s => {
          const namedPilots = s.campaign.namedPilots.map(p => p.id === id ? { ...p, ...partial } : p)
          const pilot = namedPilots.find(p => p.id === id)
          // A new type takes the pilot off a unit they can no longer crew, on the Roster and in draft sorties.
          const keeps = (unitType: Unit['unitType']) => !pilot || selectCanPilot(pilot, { unitType })
          return {
            campaign: touch({
              ...s.campaign,
              namedPilots,
              units: s.campaign.units.map(u => u.pilotId === id && !keeps(u.unitType) ? { ...u, pilotId: null } : u),
              sorties: s.campaign.sorties.map(s2 => s2.status !== 'draft' ? s2 : withValidCommander({
                ...s2,
                fieldedUnits: s2.fieldedUnits.map(f => f.pilotId === id && !keeps(f.unitType) ? { ...f, pilotId: null } : f),
              })),
            }),
          }
        }),

      spendOnStat: (pilotId, track, cost) =>
        set(s => {
          const pilot = s.campaign.namedPilots.find(p => p.id === pilotId)
          if (!pilot || selectPilotTracksLocked(s.campaign, pilot)) return s
          if (selectAvailableSP(selectEffectivePilot(s.campaign, pilot)) < cost) return s
          const field = trackField[track]
          return {
            campaign: touch({
              ...s.campaign,
              namedPilots: s.campaign.namedPilots.map(p =>
                p.id === pilotId ? { ...p, [field]: p[field] + cost } : p
              ),
            }),
          }
        }),

      refundStat: (pilotId, track, cost) =>
        set(s => {
          const pilot = s.campaign.namedPilots.find(p => p.id === pilotId)
          if (!pilot || selectPilotTracksLocked(s.campaign, pilot)) return s
          const field = trackField[track]
          return {
            campaign: touch({
              ...s.campaign,
              namedPilots: s.campaign.namedPilots.map(p =>
                p.id === pilotId ? { ...p, [field]: Math.max(0, p[field] - cost) } : p
              ),
            }),
          }
        }),

      addToMemorial: (entry) =>
        set(s => ({ campaign: touch({ ...s.campaign, memorial: [...s.campaign.memorial, entry] }) })),

      addMemorialEntry: (entry) => {
        const id = uuidv4()
        set(s => ({ campaign: touch({ ...s.campaign, memorial: [...s.campaign.memorial, { id, ...entry, reason: 'manual' }] }) }))
        return id
      },

      updateMemorialEntry: (id, partial) =>
        set(s => ({
          campaign: touch({ ...s.campaign, memorial: s.campaign.memorial.map(m => m.id === id ? { ...m, ...partial } : m) }),
        })),

      updateFieldedUnit: (sortieId, unitId, partial) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 =>
              s2.id === sortieId && s2.status === 'draft'
                ? { ...s2, fieldedUnits: s2.fieldedUnits.map(f => f.unitId === unitId ? { ...f, ...partial } : f) }
                : s2
            ),
          }),
        })),

      markBattle: (sortieId, unitId, change) =>
        set(s => withBattle(s.campaign, sortieId, (battle) => ({
          ...battle, units: { ...battle.units, [unitId]: withPending(unitBattle(battle, unitId), change) },
        }))),

      applyBattle: (sortieId, unitId) =>
        set(s => withBattle(s.campaign, sortieId, (battle, units) => ({
          ...battle, units: { ...battle.units, [unitId]: commitUnit(unitBattle(battle, unitId), battle.round, units[unitId] ?? {}) },
        }))),

      discardBattle: (sortieId, unitId) =>
        set(s => withBattle(s.campaign, sortieId, (battle) => ({
          ...battle, units: { ...battle.units, [unitId]: { ...unitBattle(battle, unitId), pending: undefined } },
        }))),

      endRound: (sortieId) =>
        set(s => withBattle(s.campaign, sortieId, (battle, units) => ({
          round: battle.round + 1,
          units: Object.fromEntries(Object.entries(battle.units).map(([id, record]) => [id, commitUnit(record, battle.round, units[id] ?? {})])),
        }))),

      syncBattleResults: (sortieId) =>
        set(s => {
          const sortie = s.campaign.sorties.find(x => x.id === sortieId)
          if (!sortie || sortie.status !== 'draft' || sortie.outcome === 'failed' || !sortie.battle) return s
          let changed = false
          const fieldedUnits = sortie.fieldedUnits.map(f => {
            const rosterUnit = s.campaign.units.find(u => u.id === f.unitId)
            if (f.setByHand || !rosterUnit || !sortie.battle!.units[f.unitId]) return f
            const unit = selectSortieUnit(sortie, rosterUnit)
            const marks = unitBattle(sortie.battle, f.unitId).committed
            const damage = battleDamageState(marks, unit)
            const cause = trulyDestroyedCause(marks, unit)
            // Only the ammo case comes from play mode; emplacement and airborne crashes are still ticked by hand.
            const autoTrulyDestroyed = cause ?? (f.autoTrulyDestroyed === 'ammo' ? null : f.autoTrulyDestroyed)
            if (damage === f.damage && autoTrulyDestroyed === f.autoTrulyDestroyed) return f
            changed = true
            return { ...f, damage, autoTrulyDestroyed }
          })
          if (!changed) return s
          return { campaign: touch({ ...s.campaign, sorties: s.campaign.sorties.map(x => (x.id === sortieId ? { ...x, fieldedUnits } : x)) }) }
        }),

      discardAllBattle: (sortieId) =>
        set(s => withBattle(s.campaign, sortieId, (battle) => ({
          ...battle,
          units: Object.fromEntries(Object.entries(battle.units).map(([id, record]) => [id, { ...record, pending: undefined }])),
        }))),

      setBattleNotes: (sortieId, unitId, notes) =>
        set(s => withBattle(s.campaign, sortieId, (battle) => ({
          ...battle, units: { ...battle.units, [unitId]: { ...unitBattle(battle, unitId), notes } },
        }))),

      linkUnit: (unitId, entry, keepPv) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            units: s.campaign.units.map(u => {
              if (u.id !== unitId) return u
              const stats = configurationStats(entry)
              return { ...u, ...stats, nameAndVariant: u.nameAndVariant, pvAtSkill4: keepPv ? u.pvAtSkill4 : entry.pv }
            }),
          }),
        })),

      setBookPlayerUnits: (sortieId, templates) =>
        set(s => withDraftSortie(s.campaign, sortieId, () => ({
          bookPlayerUnits: templates.map(t => ({ ...t, id: uuidv4(), nameAndVariant: t.baseName })),
        }))),

      addOpposingCopies: (sortieId, template, count) =>
        set(s => withDraftSortie(s.campaign, sortieId, sortie => ({
          opposingForce: addCopies(sortie.opposingForce ?? [], template, count, uuidv4),
        }))),

      updateOpposingUnit: (sortieId, unitId, partial) =>
        set(s => withDraftSortie(s.campaign, sortieId, sortie => ({
          opposingForce: (sortie.opposingForce ?? []).map(u => (u.id === unitId ? { ...u, ...partial } : u)),
        }))),

      removeOpposingUnit: (sortieId, unitId) =>
        set(s => withDraftSortie(s.campaign, sortieId, sortie => ({
          opposingForce: (sortie.opposingForce ?? []).filter(u => u.id !== unitId),
        }))),

      addOpposingListUnit: (unit) =>
        set(s => ({ campaign: touch({ ...s.campaign, opposingForceList: [...(s.campaign.opposingForceList ?? []), unit] }) })),

      // Sorties keep the units already checked from it: each holds its own copy.
      removeOpposingListUnit: (unitId) =>
        set(s => ({ campaign: touch({ ...s.campaign, opposingForceList: (s.campaign.opposingForceList ?? []).filter(u => u.id !== unitId) }) })),

      checkOpposingListUnits: (sortieId, listUnitIds, checked) =>
        set(s => withDraftSortie(s.campaign, sortieId, sortie => ({
          opposingForce: checkListUnits(sortie.opposingForce ?? [], s.campaign.opposingForceList ?? [], listUnitIds, checked, uuidv4),
        }))),

      removeFromMemorial: (id) =>
        set(s => ({ campaign: touch({ ...s.campaign, memorial: s.campaign.memorial.filter(m => m.id !== id) }) })),

      // One draft at a time: logging a sortie while one is in progress continues it.
      addSortie: () => {
        const draft = get().campaign.sorties.find(s => s.status === 'draft')
        if (draft) return draft.id
        const id = uuidv4()
        const sortieNumber = String(get().campaign.sorties.length + 1).padStart(2, '0')
        // The Listed PV starts at the book's, when the campaign's book has one for this number.
        const listedPv = bookListedPv(campaignBookFor(get().campaign.campaignBook), sortieNumber)
        const sortie: Sortie = {
          id, sortieNumber,
          name: '',
          datePlayed: new Date().toISOString().split('T')[0],
          status: 'draft',
          stepsDone: [],
          outcome: 'victory',
          listedPv,
          primaryObjective: 0, otherObjectives: 0,
          reconnaissanceCost: 0, reconnaissanceNote: '', waypointsSP: 0, waypointsNote: '',
          legacyUnitsWithoutENE: 0, fieldedUnits: [], forceCommanderPilotId: null, legacyWoundedOrKilledCrew: 0, legacyNewReplacementPilots: 0, hires: [],
          legacyRepairs: [], legacyNamedPilotSp: 0, maxSpPerPilot: 0, mvpPilotId: null, pilotAllocations: [], pilotShares: [], purchases: [], keywordsGained: [], nextSortieNote: '',
          appliedEffects: null,
        }
        set(s => ({ campaign: touch({ ...s.campaign, sorties: [...s.campaign.sorties, sortie] }) }))
        return id
      },

      updateSortie: (id, partial) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 => s2.id === id ? { ...s2, ...partial } : s2),
          }),
        })),

      deleteSortie: (id) =>
        set(s => {
          const sortie = s.campaign.sorties.find(s2 => s2.id === id)
          const units = sortie?.status === 'draft' ? undoReconfigurations(s.campaign.units, sortie.purchases) : s.campaign.units
          return { campaign: touch({ ...s.campaign, units, sorties: s.campaign.sorties.filter(s2 => s2.id !== id) }) }
        }),

      setStepDone: (sortieId, stepId, done) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 => {
              if (s2.id !== sortieId) return s2
              const others = s2.stepsDone.filter(id => id !== stepId)
              return { ...s2, stepsDone: done ? [...others, stepId] : others }
            }),
          }),
        })),

      buyUnit: (sortieId, unit) =>
        addPurchaseTo(set, sortieId, { id: uuidv4(), kind: 'buy', unit, spCost: purchasePrice(unit.pvAtSkill4) }),

      sellUnit: (sortieId, unitId) => {
        const unit = get().campaign.units.find(u => u.id === unitId)
        if (!unit) return
        addPurchaseTo(set, sortieId, {
          id: uuidv4(), kind: 'sell', unitId, unitName: unit.nameAndVariant,
          pvAtSkill4: unit.pvAtSkill4, spCost: -salePrice(unit.pvAtSkill4),
        })
      },

      // The roster's unit changes now: it is fielded in the new configuration (ADR 0011).
      reconfigureOmni: (sortieId, unitId, toName, toPv, toEntry) =>
        set(s => {
          const unit = s.campaign.units.find(u => u.id === unitId)
          const sortie = s.campaign.sorties.find(s2 => s2.id === sortieId)
          if (!unit || sortie?.status !== 'draft') return s
          const omni: OmniReconfiguration = {
            id: uuidv4(), kind: 'omni', unitId, fromName: unit.nameAndVariant, toName,
            fromPv: unit.pvAtSkill4, toPv, spCost: omniReconfigurationCost(unit.pvAtSkill4, toPv, unit.size ?? 1),
            ...(toEntry ? { toUnit: configurationStats(toEntry) } : {}), fromUnit: unit,
          }
          const units = s.campaign.units.map(u => (u.id === unitId ? reconfiguredUnit(u, omni) : u))
          return {
            campaign: touch({
              ...s.campaign,
              units,
              sorties: s.campaign.sorties.map(s2 =>
                s2.id === sortieId ? withConfiguredFielded({ ...s2, purchases: [...s2.purchases, omni] }, units) : s2),
            }),
          }
        }),

      setFielded: (sortieId, unitId, fielded) =>
        set(s => {
          const unit = s.campaign.units.find(u => u.id === unitId)
          return {
            campaign: touch({
              ...s.campaign,
              sorties: s.campaign.sorties.map(s2 => {
                if (s2.id !== sortieId || s2.status !== 'draft') return s2
                const others = s2.fieldedUnits.filter(f => f.unitId !== unitId)
                if (!fielded || !unit) return withValidCommander({ ...s2, fieldedUnits: others })
                // The roster's assignment carries over, unless that pilot is Wounded, already fielded or the wrong type.
                const rosterPilot = s.campaign.namedPilots.find(p => p.id === unit.pilotId)
                const pilotId = rosterPilot && !rosterPilot.wounded && selectCanPilot(rosterPilot, unit) && !others.some(f => f.pilotId === rosterPilot.id)
                  ? rosterPilot.id : null
                const entry: FieldedUnit = {
                  unitId, ...fieldedStats(selectSortieUnit(s2, unit)), pilotId,
                  damage: 'undamaged', autoTrulyDestroyed: null, salvageRoll: null, crewMode: 'roll', crewRoll: null,
                }
                return { ...s2, fieldedUnits: [...others, entry] }
              }),
            }),
          }
        }),

      assignFieldedPilot: (sortieId, unitId, pilotId) =>
        set(s => {
          const pilot = pilotId ? s.campaign.namedPilots.find(p => p.id === pilotId) : null
          if (pilotId && pilot?.wounded !== false) return s
          const fieldedUnit = s.campaign.sorties.find(s2 => s2.id === sortieId)?.fieldedUnits.find(f => f.unitId === unitId)
          if (pilot && fieldedUnit && !selectCanPilot(pilot, fieldedUnit)) return s
          return {
            campaign: touch({
              ...s.campaign,
              sorties: s.campaign.sorties.map(s2 => {
                if (s2.id !== sortieId || s2.status !== 'draft') return s2
                // A pilot already on another fielded unit moves here, leaving a generic crew behind.
                const fieldedUnits = s2.fieldedUnits.map(f =>
                  f.unitId === unitId ? { ...f, pilotId } : pilotId && f.pilotId === pilotId ? { ...f, pilotId: null } : f
                )
                return withValidCommander({ ...s2, fieldedUnits })
              }),
            }),
          }
        }),

      setForceCommander: (sortieId, pilotId) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 =>
              s2.id === sortieId && (pilotId === null || s2.fieldedUnits.some(f => f.pilotId === pilotId))
                ? { ...s2, forceCommanderPilotId: pilotId }
                : s2
            ),
          }),
        })),

      setPilotAllocation: (sortieId, pilotId, track, amount) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 => {
              if (s2.id !== sortieId || s2.status !== 'draft') return s2
              const existing = s2.pilotAllocations.find(a => a.pilotId === pilotId) ?? { pilotId, skill: 0, edgeTokens: 0, edgeAbilities: 0 }
              const updated = { ...existing, [track]: Math.max(0, Math.round(amount)) }
              return { ...s2, pilotAllocations: [...s2.pilotAllocations.filter(a => a.pilotId !== pilotId), updated] }
            }),
          }),
        })),

      setMvp: (sortieId, pilotId) =>
        set(s => {
          const sortie = s.campaign.sorties.find(s2 => s2.id === sortieId)
          if (!sortie || sortie.status !== 'draft') return s
          if (pilotId && !selectMvpCandidates(s.campaign, sortie).some(c => c.pilotId === pilotId)) return s
          return {
            campaign: touch({
              ...s.campaign,
              sorties: s.campaign.sorties.map(s2 => (s2.id === sortieId ? { ...s2, mvpPilotId: pilotId } : s2)),
            }),
          }
        }),

      // Aces Rulebook: a new Named Pilot costs 150 SP and starts with 150 SP to spend.
      hirePilot: (sortieId, hire) =>
        set(s => {
          const sortie = s.campaign.sorties.find(s2 => s2.id === sortieId)
          const total = hire.skill + hire.edgeTokens + hire.edgeAbilities
          if (!sortie || selectHireBlocker(s.campaign, sortie) !== null || total !== 150 || !hire.callsign.trim()) return s
          const pilot: NamedPilot = {
            id: uuidv4(), callsign: hire.callsign.trim(), pilotType: hire.pilotType, wounded: false, mvpCount: 0,
            totalSpEarned: 150, spSpentOnSkill: hire.skill, spSpentOnEdgeTokens: hire.edgeTokens, spSpentOnEdgeAbilities: hire.edgeAbilities,
            edgeAbilitiesLearned: [], campaignHistory: [],
          }
          return {
            campaign: touch({
              ...s.campaign,
              sorties: s.campaign.sorties.map(s2 => (s2.id === sortieId ? { ...s2, hires: [...s2.hires, pilot] } : s2)),
            }),
          }
        }),

      removeHire: (sortieId, pilotId) =>
        set(s => ({
          campaign: touch({
            ...s.campaign,
            sorties: s.campaign.sorties.map(s2 =>
              s2.id === sortieId && s2.status === 'draft' ? { ...s2, hires: s2.hires.filter(p => p.id !== pilotId) } : s2
            ),
          }),
        })),

      dismissPilot: (pilotId) =>
        set(s => {
          const pilot = s.campaign.namedPilots.find(p => p.id === pilotId)
          if (!pilot || selectDismissBlocker(s.campaign, pilotId) !== null) return s
          return {
            campaign: touch({
              ...s.campaign,
              namedPilots: s.campaign.namedPilots.filter(p => p.id !== pilotId),
              units: s.campaign.units.map(u => (u.pilotId === pilotId ? { ...u, pilotId: null } : u)),
              memorial: [...s.campaign.memorial, { id: uuidv4(), name: pilot.callsign, type: 'pilot', reason: 'dismissed' }],
            }),
          }
        }),

      completeSortie: (sortieId) => {
        const { campaign } = get()
        const sortie = campaign.sorties.find(s2 => s2.id === sortieId)
        if (!sortie) return 'This sortie is no longer in the campaign. Go back to the Campaign Log and check it is still there.'
        if (sortie.status === 'completed') return 'This sortie is already completed.'
        const blockers = selectCompletionBlockers(sortie, campaign)
        if (blockers.length > 0) return `Not completed. Still to do: ${blockers.join('; ')}.`
        let next: Campaign
        try {
          // A Failed Sortie is recorded but changes nothing.
          if (sortie.outcome === 'failed') {
            next = touch({
              ...campaign,
              sorties: campaign.sorties.map(s2 =>
                s2.id === sortieId ? { ...s2, status: 'completed' as const, appliedEffects: null } : s2
              ),
            })
          } else {
            const pilotShares = selectPilotShares(campaign, sortie)
            const { units, namedPilots, memorial, effects } = applySortie(campaign, sortie, uuidv4)
            next = touch({
              ...campaign,
              units,
              namedPilots,
              memorial,
              sorties: campaign.sorties.map(s2 =>
                s2.id === sortieId ? { ...s2, status: 'completed' as const, appliedEffects: effects, pilotShares } : s2
              ),
            })
          }
        } catch (error) {
          return `Not completed: something went wrong applying this sortie (${errorText(error)}). Nothing was changed. Export your campaign file from the Campaign Log and report the problem.`
        }
        try {
          set({ campaign: next })
        } catch (error) {
          return `The sortie was completed, but this browser could not save it (${errorText(error)}). Use Download Campaign File below now so it isn't lost.`
        }
        return null
      },

      reopenSortie: (sortieId) =>
        set(s => {
          if (selectReopenBlocker(s.campaign, sortieId) !== null) return s
          const sortie = s.campaign.sorties.find(s2 => s2.id === sortieId)!
          const reverted = sortie.appliedEffects ? revertSortie(s.campaign, sortie.appliedEffects) : {}
          return {
            campaign: touch({
              ...s.campaign,
              ...reverted,
              sorties: s.campaign.sorties.map(s2 =>
                s2.id === sortieId ? { ...s2, status: 'draft' as const, appliedEffects: null, pilotShares: [] } : s2
              ),
            }),
          }
        }),

      removePurchase: (sortieId, purchaseId) =>
        set(s => {
          const sortie = s.campaign.sorties.find(s2 => s2.id === sortieId)
          const purchase = sortie?.purchases.find(p => p.id === purchaseId)
          if (!sortie || !purchase) return s
          const units = sortie.status === 'draft' ? undoReconfigurations(s.campaign.units, [purchase]) : s.campaign.units
          return {
            campaign: touch({
              ...s.campaign,
              units,
              sorties: s.campaign.sorties.map(s2 =>
                s2.id === sortieId ? withConfiguredFielded({ ...s2, purchases: s2.purchases.filter(p => p.id !== purchaseId) }, units) : s2),
            }),
          }
        }),

      // My Units are this device's, not the campaign's, but the Campaign File is their backup too (ADR 0013).
      exportCampaignFile: (now = new Date()) => createCampaignFile(get().campaign, now, useMyUnitsStore.getState().units),

      readCampaignFile: (text) => readCampaignFile(text, get().campaign),

      loadCampaignFile: (file) => {
        useMyUnitsStore.getState().add(campaignFileMyUnits(file))
        set({ campaign: settle(file.campaign) })
      },

      hasCampaignData: () => hasCampaignData(get().campaign),

      resetStore: () => set({ campaign: defaultCampaign(), setupDraft: null }),
    }),
    {
      name: 'aces-campaign',
      version: CAMPAIGN_SCHEMA_VERSION,
      // Clean break (ADR 0001): data saved before the versioned schema is discarded.
      migrate: (persistedState: unknown, fromVersion: number) => {
        if (fromVersion < CAMPAIGN_SCHEMA_VERSION && !(fromVersion in UPGRADE_STEPS)) {
          return { campaign: defaultCampaign() }
        }
        const upgraded = runUpgrades(persistedState as SavedData, fromVersion, CAMPAIGN_SCHEMA_VERSION, UPGRADE_STEPS)
        return { ...upgraded, campaign: settle(upgraded.campaign as unknown as Campaign) }
      },
    }
  )
)
