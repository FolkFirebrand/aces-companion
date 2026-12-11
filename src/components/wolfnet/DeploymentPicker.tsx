'use client'

import { ARTILLERY, MAX_DEPLOYED_UNITS, SCENARIO_PV, checkDeployment, forcePv } from '@/lib/wolfnet/rules'
import type { WnDeployment, WnForce } from '@/lib/wolfnet/types'
import { StatusTag } from '@/components/dossier/StatusTag'
import { ArtilleryLine, UnitCard, useOpenCards } from './UnitCards'
import { cn } from '@/lib/utils'

export type DeploymentPick = Pick<WnDeployment, 'unitIds' | 'artilleryIds'>
/** The units and artillery to pick from: a saved force, or the force list sent in a match. */
type ForceList = Pick<WnForce, 'units' | 'artillery'>

function toggled(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter(x => x !== id) : [...list, id]
}

/** The running totals and any rules a deployment breaks. */
export function DeploymentTotals({ force, pick }: { force: ForceList; pick: DeploymentPick }) {
  const units = force.units.filter(u => pick.unitIds.includes(u.id))
  const pv = forcePv(units, force.artillery.filter(a => pick.artilleryIds.includes(a.id)))
  const { problems } = checkDeployment(force, pick)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className={cn('font-mono font-bold text-lg', pv > SCENARIO_PV ? 'text-danger' : 'text-result')}>{pv}/{SCENARIO_PV} PV</span>
        <span className={cn('font-mono font-bold text-lg', units.length > MAX_DEPLOYED_UNITS ? 'text-danger' : 'text-result')}>{units.length}/{MAX_DEPLOYED_UNITS} units</span>
        {problems.length === 0 ? <StatusTag tone="keyword">Legal deployment</StatusTag> : <StatusTag tone="hurt">{problems.length === 1 ? '1 problem' : `${problems.length} problems`}</StatusTag>}
      </div>
      {problems.length > 0 && (
        <ul className="m-0 pl-4 text-sm text-danger flex flex-col gap-0.5">
          {problems.map(p => <li key={p}>{p}</li>)}
        </ul>
      )}
      {problems.length > 0 && <p className="m-0 text-xs text-text-muted">Warnings only: you can still play with it, but it isn&apos;t tournament legal.</p>}
    </div>
  )
}

/** Tick the units and artillery cards to deploy for a scenario, with the totals kept as you go. Tap a card to open it. */
export function DeploymentPicker({ force, pick, onChange }: { force: ForceList; pick: DeploymentPick; onChange: (pick: DeploymentPick) => void }) {
  const cards = useOpenCards()
  const tick = (on: boolean, label: string, onToggle: () => void) => (
    <label className="min-h-touch min-w-touch grid place-items-center shrink-0 cursor-pointer">
      <input type="checkbox" checked={on} onChange={onToggle} aria-label={label} className="size-5 accent-[var(--color-active)]" />
    </label>
  )
  return (
    <div className="flex flex-col gap-2">
      <DeploymentTotals force={force} pick={pick} />
      <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
        {force.units.map(u => {
          const on = pick.unitIds.includes(u.id)
          return (
            <li key={u.id} className={cn('flex items-start gap-1', !on && 'opacity-70')}>
              {tick(on, `Deploy ${u.name}`, () => onChange({ ...pick, unitIds: toggled(pick.unitIds, u.id) }))}
              <div className="flex-1 min-w-0"><UnitCard unit={u} open={cards.isOpen(u.id)} onToggle={() => cards.toggle(u.id)} /></div>
            </li>
          )
        })}
        {force.artillery.map(a => {
          const on = pick.artilleryIds.includes(a.id)
          return (
            <li key={a.id} className={cn('flex items-start gap-1', !on && 'opacity-70')}>
              {tick(on, `Deploy ${ARTILLERY[a.kind].name}`, () => onChange({ ...pick, artilleryIds: toggled(pick.artilleryIds, a.id) }))}
              <div className="flex-1 min-w-0"><ArtilleryLine artillery={a} /></div>
            </li>
          )
        })}
        {force.units.length + force.artillery.length === 0 && <li className="p-3 text-sm text-text-secondary bg-surface border border-line">This force has no units yet.</li>}
      </ul>
    </div>
  )
}
