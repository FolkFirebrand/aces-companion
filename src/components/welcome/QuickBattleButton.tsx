'use client'

import Link from 'next/link'
import { useQuickBattleStore } from '@/store/quick-battle'

/** One game with no campaign: both forces from search or uploads, straight to the cards. */
export function QuickBattleButton() {
  const quick = useQuickBattleStore(s => s.quick)
  const units = quick.player.length + quick.opposing.length
  const status = quick.finishedAt ? 'Battle over'
    : quick.battle ? `Round ${quick.battle.round}`
    : units > 0 ? `${units} unit${units === 1 ? '' : 's'} ready`
    : null
  return (
    <Link href="/quick-battle" className="mt-2 flex justify-between items-center gap-3 p-3 min-h-touch bg-surface border border-line hover:border-active">
      <span className="flex flex-col gap-0.5">
        <span className="font-label font-bold text-[15px] tracking-[1px] uppercase text-active">{status ? 'Continue Quick Battle' : 'Quick Battle'}</span>
        <span className="text-sm text-text-secondary">{status ?? 'One game, no campaign. Pick or upload both forces and play.'}</span>
      </span>
      <span className="field-label text-result">&gt;</span>
    </Link>
  )
}
