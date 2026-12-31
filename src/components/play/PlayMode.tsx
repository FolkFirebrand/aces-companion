'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useCampaignStore } from '@/store/campaign'
import { selectEffectivePilot, selectPilotEdgeTokens, selectPilotSkill, selectSortieUnit } from '@/store/selectors'
import { sideSummary, sortieBattle, unitBattle } from '@/lib/battle'
import type { SideSummary } from '@/lib/battle'
import { groupByForce, opposingForcePv, opposingUnitPv } from '@/lib/opposing-force'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { usePlayView } from '@/lib/usePlayView'
import { NO_SORT, sortTargets, splitDestroyed, type TargetSort } from '@/lib/target-sort'
import type { Sortie, Unit, UnitBattle } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { BattleCard } from './BattleCard'
import type { BattleCardActions } from './BattleCard'
import { DestroyedFold, TargetSortBar } from './TargetSort'
import { EndRoundDialog } from './EndRoundDialog'
import { cn } from '@/lib/utils'

const CREW_SKILL = 4

interface Card {
  unit: Unit
  record: UnitBattle
  pilotName: string | null
  skill: number
  /** The Named Pilot's Edge Tokens stat; only piloted Player Force cards have one (#45). */
  edgeTokens?: number
  /** The book force an Opposing Force card belongs to, when the sortie fields more than one. */
  force?: string
  allied?: true
  /** An Opposing Force card's PV at its Skill; Player Force cards show PV at Skill 4. */
  pv?: number
}

type Side = 'player' | 'opposing'
type View = Side | 'both'

function summaryText(s: SideSummary): string {
  return [
    `${s.active} active`,
    s.crippled > 0 && `${s.crippled} crippled`,
    s.destroyed > 0 && `${s.destroyed} destroyed`,
    s.pending > 0 && `${s.pending} pending`,
  ].filter(Boolean).join(' · ')
}

function SideColumn({ side, title, tone, cards, summary, extra, empty, sortieId, readOnly, openIds, onToggle, sort, onSort }: {
  side: Side
  title: string
  tone: string
  cards: Card[]
  summary: SideSummary
  extra?: string
  empty: React.ReactNode
  sortieId: string
  readOnly: boolean
  openIds: string[]
  onToggle: (unitId: string) => void
  sort: TargetSort
  onSort: (sort: TargetSort) => void
}) {
  const { markBattle, applyBattle, discardBattle, setBattleNotes } = useCampaignStore()
  const actionsFor = (unitId: string): BattleCardActions => ({
    mark: change => markBattle(sortieId, unitId, change),
    apply: () => applyBattle(sortieId, unitId),
    discard: () => discardBattle(sortieId, unitId),
    setNotes: notes => setBattleNotes(sortieId, unitId, notes),
  })
  // A sortie with two book forces (or an allied one) shows each under its own heading, sorted within it.
  // Destroyed units leave the list for a folded row at the end.
  const { active, destroyed } = splitDestroyed(cards)
  const groups = groupByForce(active).map(g => ({ ...g, units: sortTargets(g.units, sort) }))
  const card = (c: Card) => (
    <BattleCard key={c.unit.id} actions={actionsFor(c.unit.id)} unit={c.unit} record={c.record} pilotName={c.pilotName} skill={c.skill} pv={c.pv} edgeTokens={c.edgeTokens}
      open={openIds.includes(c.unit.id)} onToggle={() => onToggle(c.unit.id)} readOnly={readOnly} />
  )
  return (
    <section className="flex flex-col gap-2 min-w-0">
      <div className="flex justify-between items-baseline gap-2 px-1 pb-1 border-b-2 border-line">
        <h2 className={cn('m-0 text-sm', tone)}>{title}</h2>
        <span className="text-xs text-text-secondary text-right">{summaryText(summary)}{extra ? ` · ${extra}` : ''}</span>
      </div>
      {cards.length === 0 && <p className="m-0 px-1 text-sm text-text-secondary">{empty}</p>}
      {active.length > 1 && <TargetSortBar id={`sort-${side}`} sort={sort} onChange={onSort} />}
      {groups.map((g, i) => (
        <div key={g.force ?? `other-${i}`} className="flex flex-col gap-2">
          {groups.length > 1 && (
            <h3 className="m-0 flex flex-wrap items-center gap-2 px-1 pt-1 font-label font-bold text-[13px] tracking-[1px] uppercase">
              {g.force ?? 'Other units'}
              {g.allied && <StatusTag tone="keyword">Allied</StatusTag>}
            </h3>
          )}
          {g.units.map(card)}
        </div>
      ))}
      <DestroyedFold count={destroyed.length}>{destroyed.map(card)}</DestroyedFold>
    </section>
  )
}

/** Play mode: both forces as Alpha Strike cards. Marks stay pending until Apply or End Round. */
export function PlayMode({ sortie }: { sortie: Sortie }) {
  const router = useRouter()
  const { campaign, endRound, discardAllBattle, updateSortie } = useCampaignStore()
  const [finishing, setFinishing] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const battle = sortieBattle(sortie.battle)
  const readOnly = sortie.status !== 'draft'
  const tablet = useMediaQuery('(min-width: 768px)')
  const { view: { open: openIds, phoneSide, tabletView, sort }, update, toggleCard, closeAll } =
    usePlayView<{ open: string[]; phoneSide: Side; tabletView: View; sort: Record<Side, TargetSort> }>('aces-play-view', sortie.id,
      { open: [], phoneSide: 'player', tabletView: 'both', sort: { player: NO_SORT, opposing: NO_SORT } })
  const sortFor = (side: Side) => ({ sort: sort[side], onSort: (s: TargetSort) => update({ sort: { ...sort, [side]: s } }) })
  const cardsRef = useRef<HTMLDivElement>(null)
  // The side switcher sticks to the top; switching from deep in a list jumps to the top of the cards.
  const toTopOfCards = () => {
    const cards = cardsRef.current
    if (cards && cards.getBoundingClientRect().top < (tablet ? 53 : 45)) cards.scrollIntoView({ block: 'start' })
  }
  const setPhoneSide = (side: Side) => { update({ phoneSide: side }); toTopOfCards() }
  const setTabletView = (v: View) => { update({ tabletView: v }); toTopOfCards() }

  const player: Card[] = sortie.fieldedUnits.flatMap(f => {
    const rosterUnit = campaign.units.find(u => u.id === f.unitId)
    if (!rosterUnit) return []
    const unit = selectSortieUnit(sortie, rosterUnit)
    const stored = f.pilotId ? campaign.namedPilots.find(p => p.id === f.pilotId) : undefined
    const pilot = stored ? selectEffectivePilot(campaign, stored) : undefined
    return [{
      unit, record: unitBattle(battle, unit.id), pilotName: pilot?.callsign ?? null,
      skill: pilot ? selectPilotSkill(pilot) : CREW_SKILL, edgeTokens: pilot ? selectPilotEdgeTokens(pilot) : undefined,
    }]
  })
  const opposing: Card[] = (sortie.opposingForce ?? []).map(u => ({
    unit: { ...u, pilotId: null, totalSpEarned: 0 }, record: unitBattle(battle, u.id), pilotName: null, skill: u.skill, pv: opposingUnitPv(u),
    ...(u.force ? { force: u.force } : {}), ...(u.allied ? { allied: true as const } : {}),
  }))
  const playerSummary = sideSummary(player)
  const opposingSummary = sideSummary(opposing)
  const pendingCount = playerSummary.pending + opposingSummary.pending
  const view: View = tablet ? tabletView : phoneSide
  const anyOpen = [...player, ...opposing].some(c => openIds.includes(c.unit.id))

  // Ending the Sortie: the Primary Objective decides whether the after-sortie steps happen at all.
  function finish(outcome: Sortie['outcome']) {
    updateSortie(sortie.id, { outcome })
    router.push(outcome === 'victory' ? `/sortie/${sortie.id}/step/after-1` : `/sortie/${sortie.id}`)
  }

  const playerColumn = (
    <SideColumn side="player" {...sortFor('player')} title="Player Force" tone="text-active" cards={player} summary={playerSummary} sortieId={sortie.id} readOnly={readOnly}
      openIds={openIds} onToggle={toggleCard}
      empty={<>No Fielded Units yet. Choose them in <Link href={`/sortie/${sortie.id}/step/setup-5`} className="text-result underline">Sortie Setup step 5</Link>.</>} />
  )
  const opposingColumn = (
    <SideColumn side="opposing" {...sortFor('opposing')} title="Opposing Force" tone="text-result" cards={opposing} summary={opposingSummary} extra={`${opposingForcePv(sortie.opposingForce ?? [])} PV`}
      sortieId={sortie.id} readOnly={readOnly} openIds={openIds} onToggle={toggleCard}
      empty={<>No enemy units yet. Add them in <Link href={`/sortie/${sortie.id}/step/setup-6`} className="text-result underline">Sortie Setup step 6</Link>.</>} />
  )

  const closeAllButton = anyOpen && (
    <button type="button" onClick={closeAll}
      className="h-9 px-3 border-2 border-line font-label font-bold text-xs tracking-[1px] uppercase text-text-secondary">
      Close all
    </button>
  )

  return (
    <>
      <header className="bg-surface border-b-2 border-active">
        <div className="max-w-6xl mx-auto px-gutter pt-3 pb-2.5 flex flex-col gap-1">
          <div className="field-label flex justify-between gap-3 text-text-secondary">
            <Link href={`/sortie/${sortie.id}`} className="text-result">&lt; Sortie {sortie.sortieNumber}</Link>
            <span className="text-active">Round {battle.round}</span>
          </div>
          <div className="flex flex-wrap justify-between items-end gap-2">
            <h1 className="m-0 text-[26px] leading-[1.05] text-active">Play the Sortie</h1>
            {!tablet && closeAllButton}
          </div>
          <p className="m-0 text-[13px] text-text-secondary">
            Tap a pip to mark damage; tap it again to unmark it. Changes stay pending until Apply or End Round
          </p>
        </div>
      </header>
      {tablet && (
        <div className="sticky top-0 z-20 bg-surface border-b border-line">
          <div className="max-w-6xl mx-auto px-gutter py-2 flex justify-end gap-1.5">
            {closeAllButton}
            <div className="flex gap-1.5" role="group" aria-label="Show">
              {(['both', 'player', 'opposing'] as View[]).map(v => (
                <button key={v} type="button" aria-pressed={tabletView === v} onClick={() => setTabletView(v)}
                  className={cn('h-9 px-3 border-2 font-label font-bold text-xs tracking-[1px] uppercase',
                    tabletView === v ? 'border-active text-active' : 'border-line text-text-secondary')}>
                  {v === 'both' ? 'Both sides' : v === 'player' ? 'Player' : 'Opposing'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {!tablet && (
        <div role="tablist" className="sticky top-0 z-20 grid grid-cols-2 bg-surface border-b border-line">
          {(['player', 'opposing'] as Side[]).map(side => (
            <button key={side} type="button" role="tab" aria-selected={phoneSide === side} onClick={() => setPhoneSide(side)}
              className={cn('h-11 font-label font-bold text-sm tracking-[1px] uppercase border-b-[3px]',
                phoneSide === side ? 'text-active border-active' : 'text-text-secondary border-transparent')}>
              {side === 'player' ? `Player Force · ${player.length}` : `Opposing · ${opposing.length}`}
            </button>
          ))}
        </div>
      )}

      <div ref={cardsRef} className={cn('mx-auto px-3 py-3 scroll-mt-[45px] md:scroll-mt-[53px] grid gap-4', view === 'both' ? 'max-w-6xl md:grid-cols-2' : 'max-w-3xl')}>
        {(view === 'player' || view === 'both') && playerColumn}
        {(view === 'opposing' || view === 'both') && opposingColumn}
        {readOnly && <p className="m-0 px-1 text-[13px] text-text-secondary">This sortie is completed. Reopen it to change the battle.</p>}
      </div>

      {/* A draft sortie hides the phone tab bar, so the footer sits on the bottom edge on every screen. */}
      {!readOnly && player.length + opposing.length > 0 && (
        <div className="sticky bottom-0 z-30 bg-surface border-t-2 border-active pb-[env(safe-area-inset-bottom,0px)]">
          {finishing && (
            <div className="max-w-6xl mx-auto px-gutter pt-2.5 flex flex-col gap-1.5">
              <span className="field-label text-text-secondary">Battle over · did you complete the Primary Objective?</span>
              {pendingCount > 0 && (
                <p className="m-0 text-[13px] leading-snug text-danger">{pendingCount} {pendingCount === 1 ? 'card has' : 'cards have'} pending damage. End the round or discard it first so the damage counts.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <DossierButton variant="primary" className="h-touch px-2 text-sm sm:text-base whitespace-nowrap" disabled={pendingCount > 0} onClick={() => finish('victory')}>Yes · After-Sortie</DossierButton>
                <DossierButton variant="danger" className="self-stretch" disabled={pendingCount > 0} onClick={() => finish('failed')}>No · Failed</DossierButton>
              </div>
            </div>
          )}
          <div className="max-w-6xl mx-auto px-gutter py-2 flex items-center justify-between gap-2">
            <span className="shrink-0 flex flex-col text-[13px] leading-tight text-text-secondary">
              <span className="font-label font-bold text-[15px] text-active whitespace-nowrap">ROUND {battle.round}</span>
              {pendingCount > 0 ? (
                <span className="whitespace-nowrap">
                  {pendingCount} pending · <button type="button" className="underline text-text-primary" onClick={() => discardAllBattle(sortie.id)}>Discard all</button>
                </span>
              ) : <span>Nothing pending</span>}
            </span>
            <span className="flex gap-1.5 sm:gap-2 min-w-0">
              <DossierButton variant="secondary" className="w-auto h-touch px-2.5 sm:px-3.5 text-sm sm:text-[15px] whitespace-nowrap" aria-expanded={finishing} onClick={() => setFinishing(!finishing)}>
                {finishing ? 'Keep playing' : 'Battle over'}
              </DossierButton>
              <DossierButton variant="primary" className="w-auto h-touch px-3 sm:px-4 text-sm sm:text-base whitespace-nowrap" onClick={() => setConfirmEnd(true)}>End round</DossierButton>
            </span>
          </div>
        </div>
      )}
      <EndRoundDialog open={confirmEnd} round={battle.round} pending={pendingCount} forces="both forces"
        onCancel={() => setConfirmEnd(false)} onConfirm={() => { setConfirmEnd(false); endRound(sortie.id) }} />
    </>
  )
}
