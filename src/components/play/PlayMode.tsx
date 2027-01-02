'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCampaignStore } from '@/store/campaign'
import { selectEffectivePilot, selectPilotEdgeTokens, selectPilotSkill, selectSortieUnit } from '@/store/selectors'
import { sortieBattle, unitBattle } from '@/lib/battle'
import { opposingForcePv, opposingUnitPv } from '@/lib/opposing-force'
import type { Sortie } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import type { BattleCardActions } from './BattleCard'
import { PlayBoard } from './PlayBoard'
import type { PlayCard } from './PlayBoard'

const CREW_SKILL = 4

/** Play mode: both forces as Alpha Strike cards. Marks stay pending until Apply or End Round. */
export function PlayMode({ sortie }: { sortie: Sortie }) {
  const router = useRouter()
  const { campaign, endRound, discardAllBattle, updateSortie, markBattle, applyBattle, discardBattle, setBattleNotes } = useCampaignStore()
  const battle = sortieBattle(sortie.battle)
  const actionsFor = (unitId: string): BattleCardActions => ({
    mark: change => markBattle(sortie.id, unitId, change),
    apply: () => applyBattle(sortie.id, unitId),
    discard: () => discardBattle(sortie.id, unitId),
    setNotes: notes => setBattleNotes(sortie.id, unitId, notes),
  })

  const player: PlayCard[] = sortie.fieldedUnits.flatMap(f => {
    const rosterUnit = campaign.units.find(u => u.id === f.unitId)
    if (!rosterUnit) return []
    const unit = selectSortieUnit(sortie, rosterUnit)
    const stored = f.pilotId ? campaign.namedPilots.find(p => p.id === f.pilotId) : undefined
    const pilot = stored ? selectEffectivePilot(campaign, stored) : undefined
    return [{
      unit, record: unitBattle(battle, unit.id), pilotName: pilot?.callsign ?? null,
      skill: pilot ? selectPilotSkill(pilot) : CREW_SKILL, edgeTokens: pilot ? selectPilotEdgeTokens(pilot) : undefined,
      ...(pilot ? { pilot: { callsign: pilot.callsign, edgeAbilities: pilot.edgeAbilitiesLearned.filter(Boolean) } } : {}),
    }]
  })
  // The book's ready-made Player Force (00's lances) plays under its lance names, at the book's Skills and Edge.
  const book: PlayCard[] = (sortie.bookPlayerUnits ?? []).map(u => ({
    unit: { ...u, pilotId: null, totalSpEarned: 0 }, record: unitBattle(battle, u.id), pilotName: null, skill: u.skill, pv: opposingUnitPv(u),
    ...(u.force ? { force: u.force } : {}),
    ...(u.edgeTokens ? { edgeTokens: u.edgeTokens } : {}),
    ...(u.edgeAbilities?.length ? { pilot: { callsign: 'Book pilot', edgeAbilities: u.edgeAbilities } } : {}),
  }))
  const opposing: PlayCard[] = (sortie.opposingForce ?? []).map(u => ({
    unit: { ...u, pilotId: null, totalSpEarned: 0 }, record: unitBattle(battle, u.id), pilotName: null, skill: u.skill, pv: opposingUnitPv(u),
    ...(u.force ? { force: u.force } : {}), ...(u.allied ? { allied: true as const } : {}),
  }))

  // Ending the Sortie: the Primary Objective decides whether the after-sortie steps happen at all.
  function finish(outcome: Sortie['outcome']) {
    updateSortie(sortie.id, { outcome })
    router.push(outcome === 'victory' ? `/sortie/${sortie.id}/step/after-1` : `/sortie/${sortie.id}`)
  }

  return (
    <PlayBoard
      viewKey="aces-play-view" scopeId={sortie.id} round={battle.round} player={[...player, ...book]} opposing={opposing}
      opposingExtra={`${opposingForcePv(sortie.opposingForce ?? [])} PV`}
      playerEmpty={<>No Fielded Units yet. Choose them in <Link href={`/sortie/${sortie.id}/step/setup-5`} className="text-result underline">Sortie Setup step 5</Link>.</>}
      opposingEmpty={<>No enemy units yet. Add them in <Link href={`/sortie/${sortie.id}/step/setup-6`} className="text-result underline">Sortie Setup step 6</Link>.</>}
      readOnly={sortie.status !== 'draft'} readOnlyNote="This sortie is completed. Reopen it to change the battle."
      actionsFor={actionsFor} onEndRound={() => endRound(sortie.id)} onDiscardAll={() => discardAllBattle(sortie.id)}
      back={<Link href={`/sortie/${sortie.id}`} className="text-result">&lt; Sortie {sortie.sortieNumber}</Link>}
      title="Play the Sortie"
      finishQuestion="Battle over · did you complete the Primary Objective?"
      finishButtons={disabled => (
        <>
          <DossierButton variant="primary" className="h-touch px-2 text-sm sm:text-base whitespace-nowrap" disabled={disabled} onClick={() => finish('victory')}>Yes · After-Sortie</DossierButton>
          <DossierButton variant="danger" className="self-stretch" disabled={disabled} onClick={() => finish('failed')}>No · Failed</DossierButton>
        </>
      )}
    />
  )
}
