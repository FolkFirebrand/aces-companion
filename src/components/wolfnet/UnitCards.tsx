'use client'

import { useState } from 'react'
import { unitBattle } from '@/lib/battle'
import { ARTILLERY, cardUnit, forcePv, unitPv } from '@/lib/wolfnet/rules'
import type { WnArtillery, WnUnit } from '@/lib/wolfnet/types'
import { BattleCard, type BattleCardActions } from '@/components/play/BattleCard'

const NO_ACTIONS: BattleCardActions = { mark: () => {}, apply: () => {}, discard: () => {}, setNotes: () => {} }

/** Which cards in a list are open: tap a card to open it, tap again to close it. */
export function useOpenCards() {
  const [open, setOpen] = useState<string[]>([])
  return { isOpen: (id: string) => open.includes(id), toggle: (id: string) => setOpen(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id])) }
}

/** A force unit's Alpha Strike card before play: closed it shows PV, Skill, movement, damage and OV; open, the whole card. */
export function UnitCard({ unit, open, onToggle }: { unit: WnUnit; open: boolean; onToggle: () => void }) {
  const pv = unitPv(unit)
  return (
    <BattleCard actions={NO_ACTIONS} unit={cardUnit(unit)} record={unitBattle(undefined, unit.id)} pilotName={`${pv} PV`} skill={unit.skill} pv={pv}
      open={open} onToggle={onToggle} readOnly closedStats />
  )
}

/** An artillery card's line: name, PV and what it does. */
export function ArtilleryLine({ artillery }: { artillery: WnArtillery }) {
  const a = ARTILLERY[artillery.kind]
  return (
    <div className="flex items-center gap-3 px-2.5 py-1.5 min-h-touch bg-surface border border-line">
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="font-label font-bold text-[15px] leading-tight tracking-[0.5px] uppercase truncate">{a.name}</span>
        <span className="text-xs text-text-secondary">Off-Board Artillery · to-hit {a.toHit} · damage {a.damage} · {a.template}</span>
      </span>
      <span className="font-mono font-bold text-active">{a.pv}</span>
    </div>
  )
}

/** A list of units and artillery as cards, each opening on a tap. */
export function ForceListView({ units, artillery, limit }: { units: WnUnit[]; artillery: WnArtillery[]; limit?: number }) {
  const cards = useOpenCards()
  return (
    <div className="flex flex-col gap-1.5">
      <span className="field-label text-text-secondary">{units.length} units · {forcePv(units, artillery)}{limit ? `/${limit}` : ''} PV</span>
      {units.map(u => <UnitCard key={u.id} unit={u} open={cards.isOpen(u.id)} onToggle={() => cards.toggle(u.id)} />)}
      {artillery.map(a => <ArtilleryLine key={a.id} artillery={a} />)}
    </div>
  )
}
