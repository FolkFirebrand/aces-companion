'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useQuickBattleStore } from '@/store/quick-battle'
import type { QuickSide } from '@/store/quick-battle'
import { quickSideResult } from '@/lib/quick-battle'
import type { QuickSideResult } from '@/lib/quick-battle'
import { DossierButton } from '@/components/dossier/DossierButton'
import { NewQuickBattleDialog } from './NewQuickBattleDialog'
import { cn } from '@/lib/utils'

function SideResult({ side, result }: { side: QuickSide; result: QuickSideResult }) {
  const rows: [string, number][] = [['Still fighting', result.active], ['Crippled', result.crippled], ['Destroyed', result.destroyed]]
  return (
    <div className="flex flex-col gap-1.5 p-3 bg-surface border border-line">
      <span className={cn('font-label font-bold text-sm tracking-[1px] uppercase', side === 'player' ? 'text-active' : 'text-result')}>
        {side === 'player' ? 'Player Force' : 'Opposing Force'} · {result.units}
      </span>
      {rows.map(([label, n]) => (
        <div key={label} className="flex justify-between text-sm">
          <span className="text-text-secondary">{label}</span>
          <span className={cn('font-mono', label === 'Destroyed' && n > 0 && 'text-danger')}>{n}</span>
        </div>
      ))}
      <div className="flex flex-wrap justify-between items-baseline gap-x-2 pt-1 border-t border-line">
        <span className="field-label text-text-secondary whitespace-nowrap">PV destroyed</span>
        <span className="font-display font-bold text-lg text-result whitespace-nowrap">{result.pvDestroyed} <span className="text-xs text-text-secondary">of {result.pvLeft + result.pvDestroyed}</span></span>
      </div>
    </div>
  )
}

/** A finished Quick Battle: what's left of each side, then a rematch with the same forces or a new battle. */
export function QuickResult({ showCards = true }: { showCards?: boolean }) {
  const router = useRouter()
  const { quick, rematch, newBattle } = useQuickBattleStore()
  const [confirmNew, setConfirmNew] = useState(false)
  const player = quickSideResult(quick.player, quick.battle)
  const opposing = quickSideResult(quick.opposing, quick.battle)
  const rounds = quick.battle?.round ?? 1

  return (
    <section className="flex flex-col gap-3" aria-label="Battle result">
      <div className="flex justify-between items-baseline gap-2 pb-1 border-b-2 border-line">
        <h2 className="m-0 text-lg text-active">Battle over</h2>
        <span className="field-label text-text-secondary">{rounds === 1 ? 'Round 1' : `Rounds 1–${rounds}`}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <SideResult side="player" result={player} />
        <SideResult side="opposing" result={opposing} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 md:max-w-xl">
        <DossierButton variant="primary" onClick={() => { rematch(); router.push('/quick-battle/play') }}>Rematch</DossierButton>
        <DossierButton variant="secondary" className="h-button-primary" onClick={() => setConfirmNew(true)}>New battle</DossierButton>
      </div>
      <p className="m-0 text-[13px] text-text-secondary">
        Rematch plays the same forces again with the damage cleared.
        {showCards && <> <Link href="/quick-battle/play" className="text-result underline">See the cards</Link> as the battle left them.</>}
      </p>
      <NewQuickBattleDialog open={confirmNew} onCancel={() => setConfirmNew(false)}
        onConfirm={() => { setConfirmNew(false); newBattle(); router.push('/quick-battle') }} />
    </section>
  )
}
