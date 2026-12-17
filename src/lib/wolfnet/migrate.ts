// Moves saved Wolfnet forces and matches onto the MUL's eras and factions (ADR 0012).
import type { WnForce, WnSide } from './types'

/**
 * Eras were saved as positions in the old Sarna-based list; now they're MUL era ids. The Republic Age is now Early
 * and Late Republic, so a force saved in it has its era cleared for the player to pick again.
 */
const OLD_ERA_IDS: (number | null)[] = [1, 2, 3, 11, 12, 4, 8, 5, null, 7, 13]

/** Old faction names and what the MUL calls them now; null where no one faction replaces it. */
export const FACTION_RENAMES: Record<string, string | null> = {
  'Free Worlds League (Duchy of Andurien)': 'Duchy of Andurien (FWL)',
  'Free Worlds League (Duchy of Tamarind-Abbey)': 'Duchy of Tamarind-Abbey (FWL)',
  'Free Worlds League (Marik-Stewart Commonwealth)': 'Marik-Stewart Commonwealth (FWL)',
  'Free Worlds League (Non-Aligned Worlds)': 'Non-Aligned Worlds (FWL)',
  'Free Worlds League (Oriente Protectorate)': 'Oriente Protectorate (FWL)',
  'Free Worlds League (Regulan Fiefs)': 'Regulan Fiefs (FWL)',
  'Free Worlds League (Rim Commonality)': 'Rim Commonality (FWL)',
  'Escorpión Imperio': 'Scorpion Empire',
  'Rim Worlds Republic - Home Guard': 'Rim Worlds Republic',
  'Rim Worlds Republic - Terran Corps': 'Rim Worlds Republic',
  'Star League Regular': 'Star League (First)',
  'Star League Royal': 'Star League (First)',
  'Star League (Clan Jade Falcon)': null,
  'Star League (Clan Smoke Jaguar)': null,
  'Star League (Clan Wolf)': null,
}

function migrateEra(era: unknown): number | null {
  return typeof era === 'number' ? OLD_ERA_IDS[era] ?? null : null
}

function migrateFaction(faction: unknown): string | null {
  if (typeof faction !== 'string') return null
  return faction in FACTION_RENAMES ? FACTION_RENAMES[faction] : faction
}

type OldForce = Omit<WnForce, 'era' | 'faction'> & { era: unknown; faction: unknown; generalList?: unknown }

/** A force saved before ADR 0012: era by MUL id, faction by its MUL name, and no General List. */
export function migrateForce(force: OldForce): WnForce {
  const migrated: OldForce = { ...force, era: migrateEra(force.era), faction: migrateFaction(force.faction) }
  delete migrated.generalList
  return migrated as WnForce
}

/** A match side saved before ADR 0012, likewise. */
export function migrateSide<S extends Pick<WnSide, 'era' | 'faction'>>(side: S): S {
  return { ...side, era: migrateEra(side.era), faction: migrateFaction(side.faction) }
}
