'use client'

import { useHydrated } from '@/lib/useHydrated'
import { QuickBattlePlay } from '@/components/quick-battle/QuickBattlePlay'

export default function QuickBattlePlayPage() {
  const hydrated = useHydrated()
  // The Quick Battle lives in this browser, so it can only be shown after hydration.
  if (!hydrated) return null
  return <QuickBattlePlay />
}
