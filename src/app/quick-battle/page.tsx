'use client'

import { useHydrated } from '@/lib/useHydrated'
import { QuickBattleSetup } from '@/components/quick-battle/QuickBattleSetup'

export default function QuickBattlePage() {
  const hydrated = useHydrated()
  // The Quick Battle lives in this browser, so it can only be shown after hydration.
  if (!hydrated) return null
  return <QuickBattleSetup />
}
