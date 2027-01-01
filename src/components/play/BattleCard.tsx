'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ENGINE_DESTROYS, SHUTDOWN, ammoHitEffect, edgeTokensLeft, specialCounter, withSpecialUse, cardReadout, hasPending, motiveRollModifier, moveSteps, shownMarks, tapPip,
  usesHeatAndMechCrits, usesVehicleCrits, vehicleMoveHits, withMotiveCount, withVehicleEngine, withoutVehicleMoveHit,
} from '@/lib/battle'
import type { BattleMarks, MotiveHit, MoveHit, Unit, UnitBattle } from '@/lib/types'
import { StatusTag } from '@/components/dossier/StatusTag'
import { DossierButton } from '@/components/dossier/DossierButton'
import { TextInput } from '@/components/sortie/fields'
import { UnitPhoto } from '@/components/roster/UnitPhoto'
import { cn } from '@/lib/utils'

type PipState = 'empty' | 'hit' | 'pendingHit' | 'pendingHeal'

function pipState(index: number, committed: number, shown: number): PipState {
  if (index < Math.min(committed, shown)) return 'hit'
  if (index < shown) return 'pendingHit'
  if (index < committed) return 'pendingHeal'
  return 'empty'
}

const PIP_STYLES: Record<PipState, string> = {
  empty: 'bg-transparent',
  hit: 'bg-active border-active',
  pendingHit: 'border-dashed border-danger bg-[repeating-linear-gradient(45deg,rgba(239,122,95,.45)_0_4px,transparent_4px_8px)]',
  pendingHeal: 'border-dashed border-result',
}

const PIP_LABELS: Record<PipState, string> = { empty: '', hit: ', hit', pendingHit: ', hit (pending)', pendingHeal: ', repaired (pending)' }

function PipTrack({ label, short, total, field, committed, shown, structure, disabled, onTap }: {
  label: string
  short: string
  total: number
  field: 'armor' | 'structure'
  committed: BattleMarks
  shown: BattleMarks
  structure?: boolean
  disabled: boolean
  onTap: (hits: number) => void
}) {
  return (
    <div className="flex items-start" role="group" aria-label={`${label} · ${Math.max(0, total - shown[field])} of ${total} left`}>
      <span className="field-label text-[11px] tracking-[1.5px] text-text-secondary w-5 shrink-0 leading-8">{short}</span>
      <div className="flex-1 flex flex-wrap">
        {Array.from({ length: total }, (_, i) => {
          const state = pipState(i, committed[field], shown[field])
          return (
            <button key={i} type="button" aria-label={`${label} ${i + 1}${PIP_LABELS[state]}`} disabled={disabled} onClick={() => onTap(tapPip(shown[field], i))}
              className="w-7 h-8 flex items-center justify-center shrink-0">
              <span className={cn('block w-[22px] h-[22px] rounded-full border-2', structure ? 'border-text-secondary bg-surface-raised' : 'border-text-primary', PIP_STYLES[state])} />
            </button>
          )
        })}
      </div>
      <span className="font-label font-bold text-sm leading-8 shrink-0 pl-1">
        {Math.max(0, total - shown[field])}<span className="text-text-secondary">/{total}</span>
      </span>
    </div>
  )
}

/** A small tap target holding one crit or motive pip. */
function CritPip({ label, state, disabled, onClick }: { label: string; state: PipState; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={`${label}${PIP_LABELS[state]}`} disabled={disabled} onClick={onClick} className="w-[22px] h-[30px] flex items-center justify-center shrink-0">
      <span className={cn('block w-[18px] h-[18px] rounded-full border-2 border-text-primary', state === 'hit' ? 'bg-text-primary' : PIP_STYLES[state])} />
    </button>
  )
}

/**
 * A critical or motive track's hit count: − and + instead of printed bubbles, since hits aren't limited to the bubbles.
 * + stops once another hit would do nothing (move or damage already 0) or, for Engine, once the unit is destroyed.
 */
function HitStepper({ label, committed, shown, max, canAdd, disabled, onChange }: {
  label: string
  committed: number
  shown: number
  max?: number
  canAdd: boolean
  disabled: boolean
  onChange: (count: number) => void
}) {
  const button = 'w-[30px] h-[30px] border border-line bg-surface font-display font-bold text-base leading-none disabled:opacity-35'
  const changed = shown !== committed
  return (
    <span className="flex items-center gap-1 shrink-0">
      <button type="button" aria-label={`Remove ${label} hit`} disabled={disabled || shown === 0} onClick={() => onChange(shown - 1)} className={button}>−</button>
      <span role="status" aria-label={`${label}: ${shown} hit${shown === 1 ? '' : 's'}${changed ? ' (pending)' : ''}`}
        className={cn('min-w-[30px] h-[30px] px-1 flex items-center justify-center font-display font-bold text-base border',
          changed ? 'border-2 border-dashed border-danger text-danger' : shown > 0 ? 'bg-text-primary border-text-primary text-surface-deep' : 'border-surface-raised text-text-secondary')}>
        {shown}
      </span>
      <button type="button" aria-label={`Add ${label} hit`} disabled={disabled || !canAdd || (max !== undefined && shown >= max)} onClick={() => onChange(shown + 1)}
        className={button}>+</button>
    </span>
  )
}

const MOVE_HIT_LABELS: Record<MoveHit, string> = { engine: 'Eng', minus2: '−2"', half: '½' }
const MOVE_HIT_NAMES: Record<MoveHit, string> = { engine: 'Engine', minus2: '−2" move', half: '½ move' }

/** A vehicle's move hits in the order they happened, with the move after each: tap a hit to take it back. */
function MoveHitLog({ unit, record, shown, disabled, onRemove }: {
  unit: Unit
  record: UnitBattle
  shown: BattleMarks
  disabled: boolean
  onRemove: (index: number) => void
}) {
  const hits = vehicleMoveHits(shown)
  if (hits.length === 0) return null
  const committedHits = vehicleMoveHits(record.committed)
  const start = unit.move?.[0]
  const steps = start ? moveSteps(start.move, hits) : []
  return (
    <div className="flex flex-col gap-1" role="group" aria-label="Move hits, in the order they happened">
      <span className="field-label text-[11px] tracking-[1.5px] text-text-secondary">Move hits, in order · tap to remove</span>
      <div className="flex flex-wrap items-center gap-1">
        {start && <span className="font-label font-bold text-xs text-text-secondary">{start.move}&quot;</span>}
        {hits.map((hit, i) => (
          <span key={i} className="flex items-center gap-1">
            <span aria-hidden="true" className="text-text-secondary text-xs">→</span>
            <button type="button" disabled={disabled} onClick={() => onRemove(i)}
              aria-label={`Remove ${MOVE_HIT_NAMES[hit]} hit ${i + 1}${start ? `, move ${steps[i + 1]}"` : ''}`}
              className={cn('h-7 px-1.5 font-label font-bold text-xs tracking-[0.5px] inline-flex items-center gap-1 text-danger',
                committedHits[i] === hit ? 'border border-danger' : 'border-2 border-dashed border-danger')}>
              {MOVE_HIT_LABELS[hit]}
              {start && <span className="text-text-primary">{steps[i + 1]}&quot;</span>}
              <span aria-hidden="true" className="text-text-secondary">✕</span>
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}

/** One box of the critical-hit grid: name and pips on top, the effect underneath, as on the printed card. */
function CritBox({ label, effect, pending, children }: { label: string; effect: string; pending: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('bg-surface-deep border px-1.5 pt-0.5 pb-1 flex flex-col min-w-0', pending ? 'border-dashed border-danger' : 'border-surface-raised')}>
      {/* On a narrow card the stepper wraps under the name rather than cutting it short. */}
      <div className="flex flex-wrap items-center justify-end gap-x-0.5">
        <span className="flex-1 min-w-[5.5rem] font-label font-bold text-xs tracking-[0.5px] uppercase whitespace-nowrap">{label}</span>
        {children}
      </div>
      <span className="text-[11px] leading-tight text-text-secondary">{effect}</span>
    </div>
  )
}

/** Armor and structure left, as tiny bars for a closed card. */
function MiniTrack({ short, total, hits }: { short: string; total: number; hits: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      <span className="field-label text-[10px] tracking-[1px] text-text-secondary mr-0.5">{short}</span>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('w-1.5 h-3 border', i < hits ? 'bg-active border-active' : 'border-text-secondary')} />
      ))}
    </span>
  )
}

/** Edge left and crits taken, for a closed card's bar. */
function TokenStrip({ shown, edgeTokens }: { shown: BattleMarks; edgeTokens?: number }) {
  const tag = 'inline-flex items-center gap-1 h-5 px-1.5 border font-label font-bold text-[11px] tracking-[0.5px] uppercase whitespace-nowrap'
  const crits: [string, number][] = [
    ['Eng', shown.engine], ['FC', shown.fireControl], ['MP', shown.mp], ['Wpn', shown.weapons],
    ['−2"', shown.motive.filter(m => m === 'minus2').length], ['½ MV', shown.motive.filter(m => m === 'half').length],
  ]
  const taken = crits.filter(([, n]) => n > 0)
  const hasEdge = edgeTokens !== undefined && edgeTokens > 0
  if (!hasEdge && taken.length === 0 && !shown.immobilized && !shown.ammoHit) return null
  const left = hasEdge ? edgeTokensLeft(edgeTokens, shown.edgeSpent) : 0
  return (
    <span className="flex flex-wrap items-center gap-1">
      {hasEdge && (
        <span className={cn(tag, left > 0 ? 'border-active text-active' : 'border-line text-text-secondary')}>
          <span aria-hidden="true" className={cn('block w-2 h-2 rotate-45 border-[1.5px] border-current', left > 0 && 'bg-current')} />
          Edge {left}/{edgeTokens}
        </span>
      )}
      {taken.length > 0 && <span className="sr-only">Critical hits:</span>}
      {taken.map(([label, n]) => <span key={label} className={cn(tag, 'border-danger text-danger')}>{label} {n}</span>)}
      {shown.immobilized && <span className={cn(tag, 'border-danger text-danger')}>Immobile</span>}
      {shown.ammoHit && <span className={cn(tag, 'border-danger text-danger')}>Ammo</span>}
    </span>
  )
}

const CRITS: { key: 'engine' | 'fireControl' | 'mp' | 'weapons'; label: string; effect: string }[] = [
  { key: 'engine', label: 'Engine', effect: '+1 heat firing · 2nd destroys' },
  { key: 'fireControl', label: 'Fire control', effect: '+2 to-hit each' },
  { key: 'mp', label: 'MP', effect: '½ move and TMM each' },
  { key: 'weapons', label: 'Weapons', effect: '−1 damage each' },
]

const VEHICLE_CRITS: { key: 'engine' | 'fireControl' | 'weapons'; label: string; effect: string }[] = [
  { key: 'engine', label: 'Engine', effect: '½ move and damage · 2nd destroys' },
  { key: 'fireControl', label: 'Fire control', effect: '+2 to-hit each' },
  { key: 'weapons', label: 'Weapons', effect: '−1 damage each' },
]

// Battle armor, infantry and emplacements: Weapons only, as on their Scouring Sands cards.
const WEAPON_CRITS: { key: 'weapons'; label: string; effect: string }[] = [
  { key: 'weapons', label: 'Weapons', effect: '−1 damage each' },
]

const MOTIVE: { kind: MotiveHit; label: string; effect: string }[] = [
  { kind: 'minus2', label: '−2" move', effect: '−2" and −1 TMM each' },
  { kind: 'half', label: '½ move', effect: '½ move and TMM each' },
]

function heatEffect(heat: number): string {
  if (heat >= SHUTDOWN) return 'Shutdown: no move, TMM −4'
  if (heat === 0) return 'No heat effects'
  return `−${heat * 2}" move${heat >= 2 ? ', −1 TMM' : ''}, +${heat} to-hit`
}

/** One unit's Alpha Strike card in play mode (#41, #43): compact when closed, full when open. */
/** What a card's taps do: a campaign sortie's play mode and a Wolfnet match each keep their own battle. */
export interface BattleCardActions {
  mark: (change: Partial<BattleMarks>) => void
  apply: () => void
  discard: () => void
  setNotes: (notes: string) => void
}

/** An on/off chip a mode adds to the open card, e.g. Wolfnet's Command Unit. */
export interface BattleCardToggle {
  label: string
  pressed: boolean
  onToggle: () => void
}

/** A campaign Named Pilot, named at the foot of the open card with their Edge Abilities. */
export interface BattleCardPilot {
  callsign: string
  edgeAbilities: string[]
}

export function BattleCard({ actions, unit, record, pilotName, skill, pv, open, onToggle, readOnly, edgeTokens, pilot, tags = [], toggles = [] }: {
  actions: BattleCardActions
  unit: Unit
  record: UnitBattle
  pilotName: string | null
  skill: number
  /** The PV the open card shows; PV at Skill 4 when not given. */
  pv?: number
  open: boolean
  onToggle: () => void
  readOnly: boolean
  /** The Named Pilot's Edge Tokens stat (#45); absent for crews and enemies. */
  edgeTokens?: number
  /** The Named Pilot flying it in a campaign sortie; absent for crews, enemies and Quick Battle. */
  pilot?: BattleCardPilot
  /** Extra tags beside the unit's name. */
  tags?: string[]
  /** Extra chips on the open card; not shown read-only. */
  toggles?: BattleCardToggle[]
}) {
  const shown = shownMarks(record)
  const readout = cardReadout(unit, shown, skill)
  const pending = hasPending(record)
  const committedReadout = cardReadout(unit, record.committed, skill)
  const committedDestroyed = committedReadout.destroyed
  const mech = usesHeatAndMechCrits(unit)
  const vehicle = usesVehicleCrits(unit)
  const emplacement = unit.unitType === 'Emplacement'
  const crits = mech ? CRITS : vehicle ? VEHICLE_CRITS : WEAPON_CRITS
  // Structure gone destroys the unit by itself; the button is for crit results like a 12.
  const structureGone = !!unit.structure && shown.structure >= unit.structure

  // On the open card's teal header bar the tags turn dark so they stay readable.
  const headerBar = open && !committedDestroyed
  const onBar = headerBar ? 'bg-surface-deep border-0' : ''
  const [notesOpen, setNotesOpen] = useState(record.notes !== '')
  const heatShown = mech && shown.heat > 0
  // An emplacement's card TMM, as on the open card; anything else shows TMM after crits and heat.
  const closedTmm = emplacement ? unit.tmm : committedReadout.tmm

  const edge = edgeTokens !== undefined && edgeTokens > 0 && (
    <>
      <span className="field-label text-[11px] tracking-[1.5px] text-text-secondary">Edge</span>
      <div className="flex flex-wrap" role="group" aria-label={`Edge tokens · ${edgeTokensLeft(edgeTokens, shown.edgeSpent)} of ${edgeTokens} left`}>
        {Array.from({ length: edgeTokens }, (_, i) => {
          const state = pipState(i, record.committed.edgeSpent, shown.edgeSpent)
          return (
            <button key={i} type="button" aria-label={`Edge token ${i + 1}${state === 'empty' ? '' : state === 'hit' ? ', spent' : state === 'pendingHit' ? ', spent (pending)' : ', restored (pending)'}`}
              disabled={readOnly}
              onClick={() => actions.mark({ edgeSpent: Math.min(edgeTokens, tapPip(shown.edgeSpent, i)) })}
              className="w-[30px] h-[30px] flex items-center justify-center">
              <span className={cn('block w-4 h-4 rotate-45 border-2 border-active', state === 'hit' ? 'bg-active' : PIP_STYLES[state])} />
            </button>
          )
        })}
      </div>
    </>
  )
  // A few Edge tokens fit beside Heat; more get their own row.
  const edgeBesideHeat = mech && (edgeTokens ?? 0) <= 3

  const header = (
    <>
      <UnitPhoto unit={unit} size={open ? 32 : 28} />
      <span className="flex-1 min-w-0 flex flex-col">
        <span className={cn('font-label font-bold text-[15px] leading-tight tracking-[0.5px] uppercase truncate', committedDestroyed && 'line-through decoration-danger')}>
          {unit.nameAndVariant}
        </span>
        <span className={cn('flex flex-wrap items-center gap-1.5 text-xs', headerBar ? 'text-on-active' : 'text-text-secondary')}>
          <span>
            {pilotName && `${pilotName} · `}Sk {skill} · SZ {unit.size}
            {/* Movement, damage and OV on the closed card; the open card has them in the stat row. */}
            {!open && !!unit.move?.length && (
              <> · <span className={cn(committedReadout.move !== committedReadout.baseMove && 'text-danger')}>MV {committedReadout.move}</span></>
            )}
            {!open && closedTmm !== null && closedTmm !== undefined && (
              <> · <span className={cn(!emplacement && closedTmm !== unit.tmm && 'text-danger')}>TMM {String(closedTmm).replace('-', '−')}</span></>
            )}
            {!open && !readout.missingStats && (
              <>
                {' · '}
                <span className={cn(readout.damage.some((d, i) => d.text !== committedReadout.damage[i].text) && 'text-danger')}>
                  DMG {committedReadout.damage.map(d => d.text).join('/')}
                </span>
                {' · '}OV {unit.overheat ?? 0}
              </>
            )}
          </span>
          {committedDestroyed && <StatusTag tone="hurt">Destroyed{record.destroyedRound ? ` · round ${record.destroyedRound}` : ''}</StatusTag>}
          {committedReadout.crippled && <StatusTag tone="active" className={cn(onBar, headerBar && 'text-active')}>Crippled</StatusTag>}
          {committedReadout.shutdown && !committedDestroyed && <StatusTag tone="hurt" className={cn(onBar, headerBar && 'text-danger')}>Shutdown</StatusTag>}
          {tags.map(tag => <StatusTag key={tag} tone="computed" className={cn(onBar, headerBar && 'text-result')}>{tag}</StatusTag>)}
          {pending && <StatusTag tone="neutral" className={cn('border-dashed', headerBar ? 'border-on-active text-on-active' : 'border-danger text-danger')}>Pending</StatusTag>}
        </span>
      </span>
      {open ? (
        <span className={cn('font-display font-bold text-[22px]', headerBar ? 'text-on-active' : 'text-active')}>{pv ?? unit.pvAtSkill4}</span>
      ) : !committedDestroyed && (
        <>
          {/* Its own row under the name on a narrow card; beside the tracks on a wide one. */}
          <span className="order-last basis-full pl-9 @xl:order-none @xl:basis-auto @xl:pl-0 empty:hidden">
            <TokenStrip shown={shown} edgeTokens={edgeTokens} />
          </span>
          {!readout.missingStats && (
            <>
              <span className="flex flex-col items-end gap-[3px]">
                <MiniTrack short="A" total={unit.armor ?? 0} hits={shown.armor} />
                <MiniTrack short="S" total={unit.structure ?? 0} hits={shown.structure} />
              </span>
              <span className="sr-only">Armor {readout.armorLeft} of {unit.armor ?? 0}, structure {readout.structureLeft} of {unit.structure ?? 0} left</span>
              {heatShown && <StatusTag tone="keyword">{shown.heat >= SHUTDOWN ? 'Heat S' : `Heat ${shown.heat}`}</StatusTag>}
            </>
          )}
        </>
      )}
    </>
  )

  const chip = 'h-8 px-2 border font-label font-bold text-xs tracking-[1px] uppercase inline-flex items-center gap-1.5'

  return (
    <div className={cn('@container bg-surface border border-line', pending && 'outline-2 outline-dashed outline-danger -outline-offset-1')}>
      <button type="button" onClick={onToggle} aria-expanded={open}
        className={cn('w-full flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 text-left min-h-touch', headerBar && 'bg-active text-on-active')}>
        {header}
      </button>

      {open && (
        <>
          {readout.missingStats ? (
            <div className="px-2.5 py-2 border-t border-line text-[13px] text-text-secondary">
              This unit has no armor or structure yet. <Link href="/roster" className="text-result underline">Link it to the unit list or fill its stats in on the Roster</Link> to track it.
            </div>
          ) : (
            <div className="px-2 pt-1.5 pb-2 flex flex-col gap-1.5">
              <div className="grid grid-cols-7 gap-[3px] text-center"
                title={`To-hit is Skill + range${mech ? ' + heat + fire control' : vehicle ? ' + fire control' : ''}. Add the target's TMM and terrain at the table.`}>
                {/* Committed values: pending crits and heat change them only on Apply; a dashed border marks a value about to change. */}
                {[
                  ['MV', committedReadout.move, readout.move, committedReadout.move !== committedReadout.baseMove ? committedReadout.baseMove : null],
                  ['SPR', committedReadout.sprint, readout.sprint, null],
                  // An emplacement shows its card's TMM, with the immobile −4 under it.
                  emplacement ? ['TMM', unit.tmm ?? 0, unit.tmm ?? 0, String(committedReadout.tmm).replace('-', '−')] : ['TMM', committedReadout.tmm ?? '–', readout.tmm ?? '–', null],
                  ['OV', unit.overheat ?? 0, unit.overheat ?? 0, null],
                ].map(([label, value, pendingValue, base]) => (
                  <div key={String(label)} className={cn('bg-surface-deep border py-0.5 min-w-0', value !== pendingValue ? 'border-dashed border-danger' : 'border-surface-raised')}>
                    <div className="field-label text-[10px] tracking-[1px] text-text-secondary">{label}</div>
                    <div className="font-label font-bold text-[15px] leading-tight">{value}</div>
                    {base !== null && <div className="text-[10px] leading-tight text-text-secondary">({base})</div>}
                  </div>
                ))}
                {committedReadout.damage.map((d, i) => (
                  <div key={d.range} className={cn('bg-surface-deep border py-0.5 min-w-0',
                    d.text !== readout.damage[i].text || d.toHit !== readout.damage[i].toHit ? 'border-dashed border-danger' : 'border-surface-raised')}>
                    <div className="field-label text-[10px] tracking-[1px] text-text-secondary">{d.range}</div>
                    <div className="font-label font-bold text-[15px] leading-tight whitespace-nowrap">
                      {d.text}<span className="sr-only">, to-hit</span><span className="text-xs text-result ml-0.5">{d.toHit}+</span>
                    </div>
                  </div>
                ))}
              </div>

              {mech && (
                <div className="flex items-center gap-1">
                  <span className="field-label text-[11px] tracking-[1.5px] text-text-secondary w-9">Heat</span>
                  <div className="flex gap-[3px]" role="group" aria-label="Heat">
                    {[0, 1, 2, 3, SHUTDOWN].map(level => {
                      const now = record.committed.heat === level
                      const next = shown.heat === level && shown.heat !== record.committed.heat
                      return (
                        <button key={level} type="button" aria-pressed={shown.heat === level} disabled={readOnly}
                          onClick={() => actions.mark({ heat: level })}
                          className={cn('w-8 h-[30px] border font-display font-bold text-[15px]',
                            next ? 'border-2 border-dashed border-danger text-danger' : now ? 'bg-active border-active text-on-active' : 'border-line bg-surface-deep text-text-secondary')}>
                          {level === SHUTDOWN ? 'S' : level}
                        </button>
                      )
                    })}
                  </div>
                  <span className="flex-1" />
                  {edgeBesideHeat && edge}
                </div>
              )}
              {!edgeBesideHeat && edge && <div className="flex items-center gap-1 justify-end">{edge}</div>}
              {mech && shown.heat !== record.committed.heat && (
                <span className="text-[11px] text-danger">Pending heat {shown.heat === SHUTDOWN ? 'S' : shown.heat}: {heatEffect(shown.heat)}</span>
              )}

              <div className="flex flex-col">
                <PipTrack label="Armor" short="A" total={unit.armor ?? 0} field="armor" committed={record.committed} shown={shown} disabled={readOnly}
                  onTap={hits => actions.mark({ armor: hits })} />
                <PipTrack label="Structure" short="S" total={unit.structure ?? 0} field="structure" committed={record.committed} shown={shown} structure disabled={readOnly}
                  onTap={hits => actions.mark({ structure: hits })} />
                {shown.structure > record.committed.structure && (
                  <span className="text-[11px] text-danger">Structure hit: roll for a critical hit and mark it below.</span>
                )}
                {vehicle && (shown.armor > record.committed.armor || shown.structure > record.committed.structure) && (
                  <span className="text-[11px] text-result">Hit to a vehicle: roll for motive damage ({motiveRollModifier(unit)}).</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-[3px]" role="group" aria-label="Critical hits">
                {crits.map(c => (
                  <CritBox key={c.key} label={c.key === 'fireControl' ? 'Fire ctrl' : c.label} effect={c.effect} pending={shown[c.key] !== record.committed[c.key]}>
                    <HitStepper label={c.label} committed={record.committed[c.key]} shown={shown[c.key]} disabled={readOnly}
                      max={c.key === 'engine' ? ENGINE_DESTROYS : undefined}
                      canAdd={c.key === 'weapons' ? !readout.noDamageLeft : c.key === 'mp' ? readout.damagedMove !== 0 : true}
                      onChange={count => actions.mark(vehicle && c.key === 'engine' ? withVehicleEngine(shown, count) : { [c.key]: count })} />
                  </CritBox>
                ))}
                {vehicle && MOTIVE.map(m => {
                  const committedCount = record.committed.motive.filter(x => x === m.kind).length
                  const shownCount = shown.motive.filter(x => x === m.kind).length
                  return (
                    <CritBox key={m.kind} label={m.label} effect={m.effect} pending={shownCount !== committedCount}>
                      <HitStepper label={m.label} committed={committedCount} shown={shownCount} disabled={readOnly} canAdd={readout.damagedMove !== 0}
                        onChange={count => actions.mark({ motive: withMotiveCount(shown.motive, m.kind, count) })} />
                    </CritBox>
                  )
                })}
                {vehicle && (
                  <CritBox label="Immobile" effect="No move, TMM −4" pending={shown.immobilized !== record.committed.immobilized}>
                    <CritPip label="Immobilized" state={pipState(0, record.committed.immobilized ? 1 : 0, shown.immobilized ? 1 : 0)} disabled={readOnly}
                      onClick={() => actions.mark({ immobilized: !shown.immobilized })} />
                  </CritBox>
                )}
              </div>
              {vehicle && (
                <MoveHitLog unit={unit} record={record} shown={shown} disabled={readOnly} onRemove={i => actions.mark(withoutVehicleMoveHit(shown, i))} />
              )}

              <div className="flex flex-wrap items-center gap-1">
                {(unit.abilities ?? []).map((a, i) => {
                  const counter = specialCounter(a)
                  if (!counter) {
                    // Weapons and vehicle Engine hits lower a special's damage values too: the live value, the printed one struck through.
                    const now = committedReadout.specials[i].text
                    const next = readout.specials[i].text
                    return (
                      <span key={a} className={cn(chip, 'bg-surface-deep text-text-primary', now !== next ? 'border-dashed border-danger' : 'border-line')}>
                        {now !== a && <s className="text-text-secondary font-normal">{a}</s>}
                        <span className={cn(now !== a && 'text-danger')}>{now}</span>
                        {now !== a && <span className="sr-only">, reduced from {a}</span>}
                      </span>
                    )
                  }
                  const used = shown.specialsUsed[a] ?? 0
                  const pendingUse = used !== (record.committed.specialsUsed[a] ?? 0)
                  const step = (change: 1 | -1) => actions.mark({ specialsUsed: withSpecialUse(shown.specialsUsed, a, change) })
                  const frame = cn('h-8 flex border bg-surface-deep', pendingUse ? 'border-dashed border-danger' : 'border-result')
                  if (counter.kind === 'uses') {
                    return (
                      <span key={a} className={cn(frame, 'items-stretch')}>
                        <span className="px-2 flex items-center gap-1 font-label font-bold text-xs tracking-[0.5px] text-active">
                          {a}<span className="text-text-secondary font-normal">· {counter.max - used} left</span>
                        </span>
                        <button type="button" aria-label={`Undo a use of ${a}`} disabled={readOnly || used === 0} onClick={() => step(-1)}
                          className="w-8 border-l border-line text-result font-bold disabled:text-text-disabled">−</button>
                        <button type="button" aria-label={`Use ${a}`} disabled={readOnly || used >= counter.max} onClick={() => step(1)}
                          className="px-2 border-l border-line text-result font-label font-bold text-xs tracking-[1px] uppercase disabled:text-text-disabled">Use</button>
                      </span>
                    )
                  }
                  return (
                    <button key={a} type="button" disabled={readOnly} aria-pressed={used > 0} onClick={() => step(used ? -1 : 1)}
                      className={cn(frame, 'px-2 items-center gap-1 font-label font-bold text-xs tracking-[0.5px] text-active')}>
                      {a}<span className="text-text-secondary font-normal">· {used ? 'Exhausted' : 'Ready'}</span>
                    </button>
                  )
                })}
                {(mech || vehicle) && (
                  <button type="button" disabled={readOnly} aria-pressed={shown.ammoHit} onClick={() => actions.mark({ ammoHit: !shown.ammoHit })}
                    className={cn(chip, shown.ammoHit !== record.committed.ammoHit ? 'border-2 border-dashed border-danger text-danger'
                      : shown.ammoHit ? 'bg-text-primary text-ink border-text-primary' : 'border-line bg-surface-deep text-text-secondary')}>
                    Ammo hit
                  </button>
                )}
                {!readOnly && toggles.map(t => (
                  <button key={t.label} type="button" aria-pressed={t.pressed} onClick={t.onToggle}
                    className={cn(chip, t.pressed ? 'border-result text-result bg-surface-deep' : 'border-line bg-surface-deep text-text-secondary')}>
                    {t.label}
                  </button>
                ))}
                <button type="button" aria-expanded={notesOpen} onClick={() => setNotesOpen(!notesOpen)}
                  className={cn(chip, 'border-line bg-surface-deep', record.notes ? 'text-text-primary' : 'text-text-secondary')}>
                  Notes {notesOpen ? '−' : '+'}
                </button>
                <span className="flex-1" />
                {!readOnly && !structureGone && (
                  <button type="button" onClick={() => actions.mark({ destroyed: !shown.destroyed })}
                    className={cn(chip, shown.destroyed ? 'border-result text-result' : 'border-danger text-danger')}>
                    {shown.destroyed ? 'Not destroyed' : 'Mark destroyed'}
                  </button>
                )}
              </div>
              {shown.ammoHit && <span className="text-[11px] text-text-secondary">Ammo hit: {ammoHitEffect(unit)}</span>}
            </div>
          )}

          {(readout.missingStats || notesOpen) && (
            <div className="px-2 pb-2">
              <label htmlFor={`notes-${unit.id}`} className="sr-only">Notes</label>
              <TextInput id={`notes-${unit.id}`} value={record.notes} disabled={readOnly} onChange={notes => actions.setNotes(notes)} />
            </div>
          )}

          {pilot && (
            <div className="px-2.5 py-1.5 border-t border-line flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span><span className="field-label text-[11px] tracking-[1.5px] text-text-secondary">Pilot </span><span className="font-label font-bold text-[13px]">{pilot.callsign}</span></span>
              <span className="field-label text-[11px] tracking-[1.5px] text-text-secondary">Edge Abilities</span>
              {pilot.edgeAbilities.length > 0
                ? pilot.edgeAbilities.map(a => <StatusTag key={a} tone="keyword">{a}</StatusTag>)
                : <span className="text-text-secondary">None</span>}
            </div>
          )}

          {pending && !readOnly && (
            <div className="px-2 pb-2 grid grid-cols-[1fr_auto] gap-1.5">
              <DossierButton variant="primary" className="h-touch text-base" onClick={() => actions.apply()}>Apply</DossierButton>
              <DossierButton variant="secondary" onClick={() => actions.discard()}>Discard</DossierButton>
            </div>
          )}
        </>
      )}
    </div>
  )
}
