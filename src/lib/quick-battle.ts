// Quick Battle (one game, no campaign): what the battle left of each side.
import type { OpposingUnit, SortieBattle } from './types'
import { isDestroyed, sideSummary, unitBattle } from './battle'
import { opposingForcePv, opposingUnitPv } from './opposing-force'

export interface QuickSideResult {
  units: number
  active: number
  crippled: number
  destroyed: number
  /** PV at Skill of the units still in the fight, and of those destroyed. */
  pvLeft: number
  pvDestroyed: number
}

export function quickSideResult(units: OpposingUnit[], battle: SortieBattle | undefined): QuickSideResult {
  const cards = units.map(u => ({ unit: { ...u, pilotId: null, totalSpEarned: 0 }, record: unitBattle(battle, u.id), skill: u.skill }))
  const summary = sideSummary(cards)
  const pvDestroyed = cards.filter(c => isDestroyed(c.record.committed, c.unit)).reduce((sum, c) => sum + opposingUnitPv(c.unit), 0)
  return {
    units: units.length, active: summary.active, crippled: summary.crippled, destroyed: summary.destroyed,
    pvLeft: opposingForcePv(units) - pvDestroyed, pvDestroyed,
  }
}
