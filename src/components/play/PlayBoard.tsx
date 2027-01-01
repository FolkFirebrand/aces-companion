'use client'

import { useRef, useState } from 'react'
import { sideSummary } from '@/lib/battle'
import type { SideSummary } from '@/lib/battle'
import { groupByForce } from '@/lib/opposing-force'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { usePlayView } from '@/lib/usePlayView'
import { NO_SORT, sortTargets, splitDestroyed, type TargetSort } from '@/lib/target-sort'
import type { Unit, UnitBattle } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { BattleCard } from './BattleCard'
import type { BattleCardActions, BattleCardPilot } from './BattleCard'
import { DestroyedFold, TargetSortBar } from './TargetSort'
import { EndRoundDialog } from './EndRoundDialog'
import { cn } from '@/lib/utils'

export interface PlayCard {
  unit: Unit
  record: UnitBattle
  pilotName: string | null
  skill: number
  /** The Named Pilot's Edge Tokens stat; only piloted Player Force cards have one (#45). */
  edgeTokens?: number
  /** The Named Pilot, shown at the foot of the open card; campaign sorties only. */
  pilot?: BattleCardPilot
  /** The book force a card belongs to, when the side fields more than one. */
  force?: string
  allied?: true
  /** PV at the card's Skill; campaign Player Force cards show PV at Skill 4. */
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

function SideColumn({ side, title, tone, cards, summary, extra, empty, actionsFor, readOnly, openIds, onToggle, sort, onSort }: {
  side: Side
  title: string
  tone: string
  cards: PlayCard[]
  summary: SideSummary
  extra?: string
  empty: React.ReactNode
  actionsFor: (unitId: string) => BattleCardActions
  readOnly: boolean
  openIds: string[]
  onToggle: (unitId: string) => void
  sort: TargetSort
  onSort: (sort: TargetSort) => void
}) {
  // A side with two book forces (or an allied one) shows each under its own heading, sorted within it.
  // Destroyed units leave the list for a folded row at the end.
  const { active, destroyed } = splitDestroyed(cards)
  const groups = groupByForce(active).map(g => ({ ...g, units: sortTargets(g.units, sort) }))
  const card = (c: PlayCard) => (
    <BattleCard key={c.unit.id} actions={actionsFor(c.unit.id)} unit={c.unit} record={c.record} pilotName={c.pilotName} skill={c.skill} pv={c.pv} edgeTokens={c.edgeTokens} pilot={c.pilot}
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

export interface PlayBoardProps {
  /** Where the layout (open cards, side shown, sort) is saved, and for which sortie or battle. */
  viewKey: string
  scopeId: string
  round: number
  player: PlayCard[]
  opposing: PlayCard[]
  playerExtra?: string
  opposingExtra?: string
  playerEmpty: React.ReactNode
  opposingEmpty: React.ReactNode
  readOnly: boolean
  actionsFor: (unitId: string) => BattleCardActions
  onEndRound: () => void
  onDiscardAll: () => void
  /** The link back, above the title. */
  back: React.ReactNode
  title: string
  /** Shown above the cards, e.g. a finished battle's result. */
  top?: React.ReactNode
  readOnlyNote?: React.ReactNode
  /** The question "Battle over" asks. */
  finishQuestion: string
  /** The answers to it; `disabled` while cards have pending damage. */
  finishButtons: (disabled: boolean) => React.ReactNode
}

/** Both forces as Alpha Strike cards, for a campaign sortie or a Quick Battle. Marks stay pending until Apply or End Round. */
export function PlayBoard(props: PlayBoardProps) {
  const { viewKey, scopeId, round, player, opposing, readOnly, actionsFor } = props
  const [finishing, setFinishing] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const tablet = useMediaQuery('(min-width: 768px)')
  const { view: { open: openIds, phoneSide, tabletView, sort }, update, toggleCard, closeAll } =
    usePlayView<{ open: string[]; phoneSide: Side; tabletView: View; sort: Record<Side, TargetSort> }>(viewKey, scopeId,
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

  const playerSummary = sideSummary(player)
  const opposingSummary = sideSummary(opposing)
  const pendingCount = playerSummary.pending + opposingSummary.pending
  const view: View = tablet ? tabletView : phoneSide
  const anyOpen = [...player, ...opposing].some(c => openIds.includes(c.unit.id))
  const column = { actionsFor, readOnly, openIds, onToggle: toggleCard }

  const playerColumn = (
    <SideColumn side="player" {...sortFor('player')} {...column} title="Player Force" tone="text-active" cards={player} summary={playerSummary}
      extra={props.playerExtra} empty={props.playerEmpty} />
  )
  const opposingColumn = (
    <SideColumn side="opposing" {...sortFor('opposing')} {...column} title="Opposing Force" tone="text-result" cards={opposing} summary={opposingSummary}
      extra={props.opposingExtra} empty={props.opposingEmpty} />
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
            {props.back}
            <span className="text-active">Round {round}</span>
          </div>
          <div className="flex flex-wrap justify-between items-end gap-2">
            <h1 className="m-0 text-[26px] leading-[1.05] text-active">{props.title}</h1>
            {!tablet && closeAllButton}
          </div>
          <p className="m-0 text-[13px] text-text-secondary">
            Tap a pip to mark damage; tap it again to unmark it. Changes stay pending until Apply or End Round
          </p>
        </div>
      </header>
      {props.top}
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
        {readOnly && props.readOnlyNote && <p className="m-0 px-1 text-[13px] text-text-secondary">{props.readOnlyNote}</p>}
      </div>

      {/* The play screen hides the phone tab bar, so the footer sits on the bottom edge on every screen. */}
      {!readOnly && player.length + opposing.length > 0 && (
        <div className="sticky bottom-0 z-30 bg-surface border-t-2 border-active pb-[env(safe-area-inset-bottom,0px)]">
          {finishing && (
            <div className="max-w-6xl mx-auto px-gutter pt-2.5 flex flex-col gap-1.5">
              <span className="field-label text-text-secondary">{props.finishQuestion}</span>
              {pendingCount > 0 && (
                <p className="m-0 text-[13px] leading-snug text-danger">{pendingCount} {pendingCount === 1 ? 'card has' : 'cards have'} pending damage. End the round or discard it first so the damage counts.</p>
              )}
              <div className="grid grid-cols-2 gap-2">{props.finishButtons(pendingCount > 0)}</div>
            </div>
          )}
          <div className="max-w-6xl mx-auto px-gutter py-2 flex items-center justify-between gap-2">
            <span className="shrink-0 flex flex-col text-[13px] leading-tight text-text-secondary">
              <span className="font-label font-bold text-[15px] text-active whitespace-nowrap">ROUND {round}</span>
              {pendingCount > 0 ? (
                <span className="whitespace-nowrap">
                  {pendingCount} pending · <button type="button" className="underline text-text-primary" onClick={props.onDiscardAll}>Discard all</button>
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
      <EndRoundDialog open={confirmEnd} round={round} pending={pendingCount} forces="both forces"
        onCancel={() => setConfirmEnd(false)} onConfirm={() => { setConfirmEnd(false); props.onEndRound() }} />
    </>
  )
}
