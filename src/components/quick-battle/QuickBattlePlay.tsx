'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { quickCardUnit, useQuickBattleStore } from '@/store/quick-battle'
import { sortieBattle, unitBattle } from '@/lib/battle'
import { opposingForcePv, opposingUnitPv } from '@/lib/opposing-force'
import type { OpposingUnit, SortieBattle } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import type { BattleCardActions } from '@/components/play/BattleCard'
import { PlayBoard } from '@/components/play/PlayBoard'
import type { PlayCard } from '@/components/play/PlayBoard'
import { QuickResult } from './QuickResult'

function cards(units: OpposingUnit[], battle: SortieBattle): PlayCard[] {
  return units.map(u => ({
    unit: quickCardUnit(u), record: unitBattle(battle, u.id), pilotName: null, skill: u.skill, pv: opposingUnitPv(u),
    ...(u.force ? { force: u.force } : {}), ...(u.allied ? { allied: true as const } : {}),
  }))
}

/** Quick Battle's play screen: the same Alpha Strike cards as a campaign sortie, with no after-sortie steps. */
export function QuickBattlePlay() {
  const router = useRouter()
  const { quick, markBattle, applyBattle, discardBattle, setBattleNotes, endRound, discardAllBattle, finish } = useQuickBattleStore()
  const battle = sortieBattle(quick.battle)
  const actionsFor = (unitId: string): BattleCardActions => ({
    mark: change => markBattle(unitId, change),
    apply: () => applyBattle(unitId),
    discard: () => discardBattle(unitId),
    setNotes: notes => setBattleNotes(unitId, notes),
  })
  const setupLink = <Link href="/quick-battle" className="text-result underline">Quick Battle setup</Link>

  return (
    <PlayBoard
      viewKey="aces-quick-battle-view" scopeId={quick.id} round={battle.round}
      player={cards(quick.player, battle)} opposing={cards(quick.opposing, battle)}
      playerExtra={`${opposingForcePv(quick.player)} PV`} opposingExtra={`${opposingForcePv(quick.opposing)} PV`}
      playerEmpty={<>No units yet. Add them in {setupLink}.</>} opposingEmpty={<>No enemy units yet. Add them in {setupLink}.</>}
      readOnly={!!quick.finishedAt} actionsFor={actionsFor} onEndRound={endRound} onDiscardAll={discardAllBattle}
      back={<Link href="/quick-battle" className="text-result">&lt; Forces</Link>}
      title="Quick Battle"
      top={quick.finishedAt && <div className="max-w-6xl mx-auto px-gutter pt-4"><QuickResult showCards={false} /></div>}
      finishQuestion="Battle over · end the battle here?"
      finishButtons={disabled => (
        <>
          <DossierButton variant="primary" className="h-touch px-2 text-sm sm:text-base whitespace-nowrap" disabled={disabled}
            onClick={() => { finish(); window.scrollTo({ top: 0 }) }}>End the battle</DossierButton>
          <DossierButton variant="secondary" className="h-touch" onClick={() => router.push('/quick-battle')}>Change forces</DossierButton>
        </>
      )}
    />
  )
}
