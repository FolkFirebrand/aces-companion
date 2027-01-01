// The unit list: MegaMek's generated unit catalog trimmed to what Aces uses (ADR 0005), with PV, eras and faction
// availability from the Master Unit List (ADR 0012).
// Only type imports here: the build script runs this file directly in Node.
import type { Unit, UnitType } from '@/lib/types'
import type { MyUnit } from '@/lib/my-units'

/** Alpha Strike unit types an Aces force may include. */
export const ACES_UNIT_TYPES = { BM: 'BattleMech', CV: 'Combat Vehicle', BA: 'Battle Armor', CI: 'Conventional Infantry' } as const satisfies Record<string, UnitType>
export type AcesTypeCode = keyof typeof ACES_UNIT_TYPES

/** Every Alpha Strike type in the unit list: Aces's four, plus the IndustrialMechs and ProtoMechs other formats allow. */
export const LIST_UNIT_TYPES = { ...ACES_UNIT_TYPES, IM: 'IndustrialMech', PM: 'ProtoMech' } as const

/** Emplacements (BD on the card): entered by hand, not in the list file, and offered only for an Opposing Force. */
export const OPPOSING_UNIT_TYPES = { ...ACES_UNIT_TYPES, BD: 'Emplacement' } as const satisfies Record<string, UnitType>
export type ListTypeCode = keyof typeof LIST_UNIT_TYPES | 'BD'

export function isAcesType(type: ListTypeCode): type is AcesTypeCode {
  return type in ACES_UNIT_TYPES
}

/** A unit's rules level when it isn't Standard, as in MegaMek's catalog. */
export type RulesLevel = 'Introductory' | 'Advanced' | 'Experimental' | 'Unofficial'

/**
 * BattleTech eras as the Master Unit List names, dates and orders them (ADR 0012). `id` is the MUL's own era id,
 * which is what forces save; the build stops if the MUL's eras stop matching this list.
 */
export const ERAS = [
  { id: 1, name: 'Age of War', from: 2398, to: 2570 },
  { id: 2, name: 'Star League', from: 2571, to: 2780 },
  { id: 3, name: 'Early Succession War', from: 2781, to: 2900 },
  { id: 11, name: 'Late Succession War – LosTech', from: 2901, to: 3019 },
  { id: 12, name: 'Late Succession War – Renaissance', from: 3020, to: 3049 },
  { id: 4, name: 'Clan Invasion', from: 3050, to: 3061 },
  { id: 8, name: 'Civil War', from: 3062, to: 3067 },
  { id: 5, name: 'Jihad', from: 3068, to: 3080 },
  { id: 6, name: 'Early Republic', from: 3081, to: 3100 },
  { id: 10, name: 'Late Republic', from: 3101, to: 3130 },
  { id: 7, name: 'Dark Age', from: 3131, to: 3150 },
  { id: 13, name: 'ilClan', from: 3151, to: 3153 },
] as const
export type Era = (typeof ERAS)[number]

/** The era with this MUL id, if there is one. */
export function eraById(id: number | null | undefined): Era | undefined {
  return ERAS.find(e => e.id === id)
}

/** The era's position in ERAS: its bit in a unit's availability masks. -1 if there's no such era. */
function eraBit(id: number): number {
  return ERAS.findIndex(e => e.id === id)
}

/** Groups factions are listed under, in the MUL's order. */
export const FACTION_GROUPS = ['Inner Sphere', 'Clan', 'Periphery', 'Mercenary', 'Other'] as const

/** A faction a unit can be available to, as the MUL names and groups it (ADR 0012). */
export interface UnitListFaction {
  name: string
  group: string
}

/** One unit in the unit list, with its Alpha Strike stats. Damage keeps the card's text, e.g. "0*". */
export interface UnitListEntry {
  id: string
  chassis: string
  model: string
  type: ListTypeCode
  pv: number
  size: number
  tmm: number
  /** Move in inches by mode; "" is ground move, "j" jump, and so on. */
  move: Record<string, number>
  armor: number
  structure: number
  damage: [short: string, medium: string, long: string]
  ov: number
  specials: string[]
  role?: string
  tons?: number
  /** Present on OMNI units; configurations share their chassis. */
  omni?: true
  /** MegaMek's unit icon: a path under mm-data's data/images/units/ (ADR 0006). */
  icon?: string
  /** The unit's id on the Master Unit List, when it's there (ADR 0012). */
  mulId?: string
  /** The rules level, when it isn't Standard. */
  rules?: RulesLevel
  /** Factions the unit is available to: each pair is an index into the file's factions and a bitmask of ERAS positions. */
  factions?: [faction: number, eras: number][]
  /** Set on a Custom Unit from My Units listed beside the unit list; it has no factions, so availability filters drop it. */
  myUnit?: MyUnit
}

export interface UnitListFile {
  source: string
  license: string
  attribution: string
  catalogVersion: string
  /** The mm-data commit the unit icons are loaded from. */
  iconsCommit: string
  fetchedAt: string
  mulSource: string
  /** The version of the MUL data PV and availability come from (ADR 0012). */
  mulVersion: string
  factions: UnitListFaction[]
  units: UnitListEntry[]
}

/** One unit in the MUL's own units file, under its short field names. */
export interface MulUnit {
  id: string
  /** Chassis. */
  n: string
  /** Model; null when the chassis has only one. */
  m: string | null
  /** MUL unit type id. */
  t: number
  pv: number
  /** Tons. */
  ton?: number
}

/** The MUL data the build reads, as saved in data/mul/ (ADR 0012). */
export interface MulData {
  version: string
  units: MulUnit[]
  /** `u` gives each unit's [era id, index into `d`] pairs; `d` holds shared lists of faction ids. */
  availability: { d: number[][]; u: Record<string, [era: number, factions: number][]> }
  eras: { id: number; name: string; ys: number; ds: number | null; ye: number | null; sort: number }[]
  factions: { id: number; name: string }[]
  /** Faction name → group, kept by hand from the MUL's factions page. */
  groups: Record<string, string>
}

/** Problems with the MUL's eras and factions that would make the unit list wrong; none means the build may go on. */
export function mulDataProblems(mul: MulData): string[] {
  const problems: string[] = []
  const eras = [...mul.eras].sort((a, b) => a.sort - b.sort).map(e => ({ id: e.id, name: e.name, from: e.ds ?? e.ys, to: e.ye }))
  if (JSON.stringify(eras) !== JSON.stringify(ERAS)) problems.push(`The MUL's eras have changed; update ERAS in convert.ts to: ${JSON.stringify(eras)}`)
  for (const f of mul.factions) {
    const group = mul.groups[f.name]
    if (!group) problems.push(`${f.name} has no group in data/mul/faction-groups.json.`)
    else if (!(FACTION_GROUPS as readonly string[]).includes(group)) problems.push(`${f.name}'s group "${group}" isn't one of ${FACTION_GROUPS.join(', ')}.`)
  }
  return problems
}

/** The MUL's factions ordered by group, then name; unit entries index into this order. */
function sortedFactions(mul: MulData): MulData['factions'] {
  const groupOrder = (f: MulData['factions'][number]) => (FACTION_GROUPS as readonly string[]).indexOf(mul.groups[f.name])
  return [...mul.factions].sort((a, b) => groupOrder(a) - groupOrder(b) || a.name.localeCompare(b.name))
}

/** The factions in the unit list; unit entries index into this order. */
export function unitListFactions(mul: MulData): UnitListFaction[] {
  return sortedFactions(mul).map(f => ({ name: f.name, group: mul.groups[f.name] }))
}

/** Each MUL unit's factions and the eras it's available to them, as stored on unit entries. */
function availabilityByMulId(mul: MulData): Map<string, [number, number][]> {
  const factionIndex = new Map(sortedFactions(mul).map((f, i) => [f.id, i]))
  const byMulId = new Map<string, [number, number][]>()
  for (const [mulId, eras] of Object.entries(mul.availability.u)) {
    const masks = new Map<number, number>()
    for (const [eraId, list] of eras) {
      const bit = eraBit(eraId)
      if (bit < 0) continue
      for (const factionId of mul.availability.d[list] ?? []) {
        const index = factionIndex.get(factionId)
        if (index !== undefined) masks.set(index, (masks.get(index) ?? 0) | (1 << bit))
      }
    }
    if (masks.size) byMulId.set(mulId, [...masks].sort((a, b) => a[0] - b[0]))
  }
  return byMulId
}

// MUL unit type ids for each unit-list type: Combat Vehicles include OmniVehicles (3), and the support vehicles (9)
// MegaMek gives Alpha Strike's vehicle type.
const MUL_TYPES: Record<ListTypeCode, number[]> = { BM: [1], BA: [2], CV: [3, 4, 9], CI: [6], IM: [7], PM: [8], BD: [] }

/** Names as the matcher compares them: case, accents, spacing and punctuation don't count. */
function nameKey(text: string | null | undefined): string {
  return (text ?? '').normalize('NFKD').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

/** A model without its nickname in quotes, e.g. UCU-F4r 'Hobbled Scarecrow' → UCU-F4r. */
function withoutNickname(model: string | null): string {
  return (model ?? '').replace(/\s*(?:'[^']*'|"[^"]*"|“[^”]*”)/g, '')
}

/**
 * Where MegaMek and the MUL name the same unit differently, beyond what the match rules cover. Keyed by
 * MegaMek's "chassis|model", each gives the MUL's "chassis|model" (model empty for none).
 */
export const MUL_ALIASES: Record<string, string> = {
  'Banshee|BNC-3E (El Gaupo)': 'Banshee|BNC-3E (El Guapo)',
  'Bandit Hovercraft|Mk 2': 'Bandit Hovercraft Mk. II|',
  'Browning Mobile HQ|': 'Browning Mobile Headquarters|',
  'Browning Mobile HQ|(Half Track)': 'Browning Mobile Headquarters|(Half-Track)',
  'Gauss-Buster|MilitiaMech': 'Gauss-Buster|MillitiaMech',
  'Sokar Urban Combat Unit|': 'Sokar Urban Combat Tank|',
  'Calliope|CAL-1MAFSW \'Snow White\'': 'Calliope|CAL-1MAFW "Snow White"',
  'Deva|C-DVA-O (Achilleus)': 'Deva|C-DVA-O (Achillius)',
  'Dola|DOL-1A2 \'Yoh Ti Ts\'angs\'': 'Dola|DOL-1A2 "Yoh Ti Ts\'ang"',
  'Huron Warrior|HUR-WO-RX4': 'Huron Warrior|HUR-WO-R4X',
  'Centurion|CN9-H2 MilitiaMech': 'Centurion|CN9-H2',
  'Dig King|RCL-1 MiningMech MOD': 'Dig King|RCL-1M MiningMech MOD',
  'Inquisitor II|ITW-200': 'Inquisitor II|ITW-200 SecurityMech',
  'Patron|LoaderMech': 'Patron|PTN LoaderMech',
  'Patron|PTN-2M MilitiaMech': 'Patron|PTN-2M PatrolMech',
  'Powerman|SC XI-M LoaderMech MOD': 'Powerman|SC XI-M HaulerMech MOD',
  'Powerman|SC XI-M-B LoaderMech MOD': 'Powerman|SC XI-M-B HaulerMech MOD',
  'Uni|ATAE-70 MilitiaMech': 'Uni|ATAE-70M MiltiaMech',
  'Eldingar Hover Sled|\'HumHov\'': 'Eldingar Hover Sled|(HMMHV) "HumHov"',
  'Gun Trailer|(Artillery/AA)': 'Gun Trailer|(Artillery/AAA)',
  'Gun Trailer|(Sniper Cannon)': 'Gun Trailer|(SC)',
  'Phalanx Support Tank|(Production)': 'Phalanx Support Tank|',
  'Rommel Tank|(Howitzer) Production': 'Rommel Tank|Howitzer',
  // Infantry MegaMek names by the unit the MUL names it after.
  'Ceremonial Guard|Caesar\'s Royal Guard; Marion Hegemony': 'Hegemony Ceremonial Guard|(1/4)',
  'Ceremonial Guard|Otomo Guard': 'Otomo Ceremonial Guard|',
  'Clan Foot Infantry|Ad Hoc Point': 'Ad Hoc Clan Foot Infantry|',
  'Foot Ballistic Rifle|Hastati V': 'Foot Ballistic Rifle Infantry|',
  'Heavy Jump Infantry|DEST Heavy Response Platoon': 'DEST Heavy Jump Infantry|',
  'Heavy Jump Infantry|Royal Gurkha Battalion': 'Heavy Jump Infantry|',
  'Manei Domini Attack Squad|\'Tau Zombie\'': 'Tau Zombie|',
  'Manei Domini Recon Squad|\'Tau Wraith\'': 'Tau Wraith|',
  'Minesweepers|Thirty-fifth Cluster Support Force; Red Chasseurs': 'Minesweeper Infantry|',
  'Mountaineer|45th Cerulean Mountain Infantry; 3rd Davion Guards': 'Mountaineer Infantry|',
  'Skaret Assassins|JàrnFòlk': 'Assassin|',
  'Space Marine|Com Guards Warship Fleet Marine': 'Space Marines|',
}

/** Battle armor weapons MegaMek writes out and the MUL abbreviates (or the other way), by chassis. */
export const MUL_BA_WEAPONS: Record<string, [string, string][]> = {
  'Amazon Battle Armor': [['[Support PPC]', '[PPC]']],
  'Fenrir II Assault Battle Armor': [['(Med. Laser)', '[ML]']],
  'Gladiator Exoskeleton': [['[AG]', '[Armored Glove]'], ['[BC/ID]', '[Industrial Drill]']],
  'Grenadier Battle Armor': [['[Heavy Flamer]', '[Heavy Flamer/Heavy Flamer]'], ['[Flamer]', '[SRM/Flamer]'], ['[LRR]', '[SRM/LRR]'], ['[MagShot]', '[SRM/MagShot]'], ['[TAG]', '[SRM/TAG]']],
  'Longinus C Battle Armor': [['[MMR]', '[MRR]']],
  'Salrilla Exoskeleton': [['[Mine Clearance]', 'PEX-2F [Mine Clearance]'], ['[Salvage Arm]', 'PEX-2F [Salvage Arm]']],
  'Shen Long Battle Armor': [['[David Light Gauss]', '[David]']],
  'Simian Battle Armor': [['[Heavy MG]', '[HMG]']],
}

// Generic infantry, which the two name differently: the MUL's "Foot Platoon (FW3035+) (Rifle, Energy)" is MegaMek's
// "Foot Platoon (FWLM) (Laser 3035+)", and its "Foot Platoon, Marian (1/4)" one of MegaMek's Marian contubernia.
const INFANTRY_MOTIVE = '(Foot|Jump|Motorized|Mechanized (?:Hover|Tracked|Wheeled))'
const MUL_INFANTRY = new RegExp(`^(Clan )?${INFANTRY_MOTIVE} (Platoon|Point|Level I)(?:, (Marian|Taurian)(?: (\\d{4})\\+)?)?(?: \\((FedCom|FS3067\\+|FW3035\\+|Basic|Advanced)\\))?$`)
const MEGAMEK_INFANTRY = new RegExp(`^(Clan )?${INFANTRY_MOTIVE} (?:Platoon|Point|Squad|Level I|demi-I|Century|(?:Duplus |Triplus )?Contubernium)(?: \\(([A-Za-z]+)(?: (\\d{4})\\+)?\\))?$`)
/** The MUL's tags for one army's platoons, as MegaMek names the army. Its year for them varies by weapon. */
const MUL_INFANTRY_ARMIES: Record<string, string> = { FedCom: 'LCAF', 'FS3067+': 'AFFS', 'FW3035+': 'FWLM', Marian: 'MHAF', Taurian: 'Taurian' }
/** MegaMek keeps ComStar's and the Word of Blake's Level I's apart; the MUL has one for both. */
const MEGAMEK_LEVEL_I_ARMIES = ['ComGuards', 'WOBM', 'Domini']
const MUL_INFANTRY_WEAPONS: Record<string, string> = { 'Rifle, Ballistic': 'Rifle', 'Rifle, Energy': 'Laser', Flamers: 'Flamer' }

/** Motive, army, weapon and Clan grade, as one key, and the year ('*' for any). */
interface InfantryKey { key: string; year: string }

function mulInfantryKey(u: MulUnit): InfantryKey | null {
  const name = u.n.match(MUL_INFANTRY)
  const weapon = (u.m ?? '').replace(/\(1\/[24]\)/, '').trim().match(/^\((.+)\)$/)
  if (!name || !weapon) return null
  const [, clan, motive, size, place, year, tag] = name
  const grade = tag === 'Basic' || tag === 'Advanced' ? tag : ''
  const army = MUL_INFANTRY_ARMIES[place ?? (grade ? '' : tag ?? '')] ?? (size === 'Level I' ? 'Level I' : '')
  const anyYear = size === 'Level I' || (!place && !grade && !!tag)
  return { key: [clan ?? '', motive, army, MUL_INFANTRY_WEAPONS[weapon[1]] ?? weapon[1], grade].join('|'), year: anyYear ? '*' : year ?? '' }
}

function megamekInfantryKey(e: Pick<UnitListEntry, 'chassis' | 'model'>): InfantryKey | null {
  const name = e.chassis.match(MEGAMEK_INFANTRY)
  const weapon = e.model.match(/^\((.+?)(?: (Basic|Advanced))?(?: (\d{4})\+?)?\)$/)
  if (!name || !weapon) return null
  const [, clan, motive, army, armyYear] = name
  const key = [clan ?? '', motive, army && MEGAMEK_LEVEL_I_ARMIES.includes(army) ? 'Level I' : army ?? '', weapon[1], weapon[2] ?? '']
  return { key: key.join('|'), year: armyYear ?? weapon[3] ?? '' }
}

/**
 * Pairs unit-list entries with MUL units by name, in passes from strictest to loosest: the same chassis and
 * model; chassis and model run together; an alias; models without nicknames; Battle Armor named with "Battle
 * Armor", and ProtoMechs without "ProtoMech" or "Ultraheavy"; then a chassis the MUL lists without a model, when
 * only one entry has that chassis; battle armor weapons the two write differently (`MUL_BA_WEAPONS`). A pass only pairs an entry with a MUL unit no earlier pass took, and only when
 * exactly one entry and one MUL unit want each other. Then either name of a MUL unit listed under two. Last, generic infantry by its name read both ways; where
 * MegaMek has more than one size of the platoon, the one closest in PV and tons, and none on a tie.
 */
export function matchMulUnits(
  entries: (Pick<UnitListEntry, 'id' | 'chassis' | 'model' | 'type'> & Partial<Pick<UnitListEntry, 'pv' | 'tons'>>)[],
  mulUnits: MulUnit[],
): Map<string, MulUnit> {
  type Entry = (typeof entries)[number]
  const chassisCount = new Map<string, number>()
  for (const e of entries) chassisCount.set(`${e.type}|${nameKey(e.chassis)}`, (chassisCount.get(`${e.type}|${nameKey(e.chassis)}`) ?? 0) + 1)
  const passes: { mul: (u: MulUnit) => string | null; entry: (e: Entry) => string | null }[] = [
    { mul: u => `${nameKey(u.n)}|${nameKey(u.m)}`, entry: e => `${nameKey(e.chassis)}|${nameKey(e.model)}` },
    { mul: u => nameKey(`${u.n} ${u.m ?? ''}`), entry: e => nameKey(`${e.chassis} ${e.model}`) },
    {
      mul: u => `${nameKey(u.n)}|${nameKey(u.m)}`,
      entry: e => {
        const alias = MUL_ALIASES[`${e.chassis}|${e.model}`]
        return alias ? alias.split('|').map(nameKey).join('|') : null
      },
    },
    { mul: u => `${nameKey(u.n)}|${nameKey(withoutNickname(u.m))}`, entry: e => `${nameKey(e.chassis)}|${nameKey(withoutNickname(e.model))}` },
    {
      mul: u => `${nameKey(u.n)}|${nameKey(u.m)}`,
      entry: e => {
        if (e.type === 'BA' && !/battle armor/i.test(e.chassis)) return `${nameKey(`${e.chassis} Battle Armor`)}|${nameKey(e.model)}`
        if (e.type === 'PM') return `${nameKey(e.chassis.replace(/\b(?:Ultraheavy|ProtoMech)\b/g, ''))}|${nameKey(e.model)}`
        return null
      },
    },
    {
      mul: u => `${nameKey(u.n)}|${nameKey(u.m)}`,
      entry: e => {
        const weapon = e.type === 'BA' ? MUL_BA_WEAPONS[e.chassis]?.find(([ours]) => e.model.startsWith(ours)) : undefined
        return weapon ? `${nameKey(e.chassis)}|${nameKey(weapon[1] + e.model.slice(weapon[0].length))}` : null
      },
    },
    {
      mul: u => (u.m === null ? nameKey(u.n) : null),
      entry: e => (chassisCount.get(`${e.type}|${nameKey(e.chassis)}`) === 1 ? nameKey(e.chassis) : null),
    },
  ]

  const mulById = new Map(mulUnits.map(u => [u.id, u]))
  const matched = new Map<string, MulUnit>()
  const taken = new Set<string>()
  for (const pass of passes) {
    const mulByKey = new Map<string, MulUnit[]>()
    for (const u of mulUnits) {
      if (taken.has(u.id)) continue
      const key = pass.mul(u)
      if (key) mulByKey.set(key, [...(mulByKey.get(key) ?? []), u])
    }
    const wanted = new Map<string, Entry[]>()
    for (const e of entries) {
      if (matched.has(e.id)) continue
      const key = pass.entry(e)
      const candidates = key ? mulByKey.get(key)?.filter(u => MUL_TYPES[e.type].includes(u.t)) : undefined
      if (candidates?.length !== 1) continue
      wanted.set(candidates[0].id, [...(wanted.get(candidates[0].id) ?? []), e])
    }
    for (const [mulId, [entry, ...others]] of wanted) {
      if (others.length) continue
      matched.set(entry.id, mulById.get(mulId)!)
      taken.add(mulId)
    }
  }

  // The MUL lists a few units under two names joined by " / ", e.g. "BC XV-M HaulerMech MOD / BC XV (AC)"; an entry
  // under either name takes it, and both may.
  const joined = new Map<string, MulUnit>()
  for (const u of mulUnits) {
    if (!taken.has(u.id) && u.m?.includes(' / ')) for (const model of u.m.split(' / ')) joined.set(`${nameKey(u.n)}|${nameKey(model)}`, u)
  }
  for (const e of entries) {
    const u = matched.has(e.id) ? undefined : joined.get(`${nameKey(e.chassis)}|${nameKey(e.model)}`)
    if (!u || !MUL_TYPES[e.type].includes(u.t)) continue
    matched.set(e.id, u)
    taken.add(u.id)
  }

  const infantry = new Map<string, (Entry & { year: string })[]>()
  for (const e of entries) {
    const key = e.type === 'CI' && !matched.has(e.id) ? megamekInfantryKey(e) : null
    if (key) infantry.set(key.key, [...(infantry.get(key.key) ?? []), { ...e, year: key.year }])
  }
  const claims = new Map<string, MulUnit[]>()
  for (const u of mulUnits) {
    const key = !taken.has(u.id) && MUL_TYPES.CI.includes(u.t) ? mulInfantryKey(u) : null
    if (!key) continue
    const sameName = infantry.get(key.key) ?? []
    let candidates = sameName.filter(e => key.year === '*' || e.year === key.year)
    // The MUL's Taurian platoons have no year; MegaMek has some only as its 3047+ ones.
    if (!candidates.length && key.key.split('|')[2] === 'Taurian') candidates = sameName
    const distance = (e: Entry) => (u.pv ? Math.abs(u.pv - (e.pv ?? 0)) : 0) + Math.abs((u.ton ?? 0) - (e.tons ?? 0))
    const best = Math.min(...candidates.map(distance))
    const closest = candidates.filter(e => distance(e) === best)
    // A tie is fine only between MegaMek's identical ComStar and Word of Blake copies: both take the MUL unit.
    if (closest.some(e => e.model !== closest[0].model || e.pv !== closest[0].pv || e.tons !== closest[0].tons)) continue
    for (const e of closest) claims.set(e.id, [...(claims.get(e.id) ?? []), u])
  }
  for (const [id, [u, ...others]] of claims) if (!others.length) matched.set(id, u)
  return matched
}

/** The fields of MegaMek's catalog (as published by MekBay) that the unit list reads. */
export interface CatalogUnit {
  name: string
  chassis: string
  model: string
  type: string
  role?: string
  tons?: number
  omni?: number
  level?: string
  icon?: string
  as: {
    TP: string
    PV: number
    SZ: number
    TMM: number
    MVm?: Record<string, number> | null
    Arm: number
    Str: number
    OV?: number
    dmg: { dmgS: string; dmgM: string; dmgL: string }
    specials?: string[]
  }
}

function isListUnit(unit: CatalogUnit): boolean {
  // Emplacements share the combat vehicle type code but aren't vehicles.
  return unit.as.TP in LIST_UNIT_TYPES && unit.type !== 'Building Entity' && unit.as.Str > 0
}

const RULES_LEVELS: RulesLevel[] = ['Introductory', 'Advanced', 'Experimental', 'Unofficial']

/** `iconPaths`, when given, are the icons that exist in mm-data; others are dropped so the placeholder shows. */
export function toUnitListEntry(unit: CatalogUnit, iconPaths?: Set<string>): UnitListEntry {
  const icon = unit.icon && (!iconPaths || iconPaths.has(unit.icon)) ? unit.icon : undefined
  const a = unit.as
  return {
    id: unit.name,
    chassis: unit.chassis,
    model: unit.model,
    type: a.TP as ListTypeCode,
    pv: a.PV,
    size: a.SZ,
    tmm: a.TMM,
    move: a.MVm ?? {},
    armor: a.Arm,
    structure: a.Str,
    damage: [a.dmg.dmgS, a.dmg.dmgM, a.dmg.dmgL],
    ov: a.OV ?? 0,
    specials: a.specials ?? [],
    ...(unit.role && unit.role !== 'None' ? { role: unit.role } : {}),
    ...(unit.tons ? { tons: unit.tons } : {}),
    ...(unit.omni ? { omni: true as const } : {}),
    ...(icon ? { icon } : {}),
    ...(RULES_LEVELS.includes(unit.level as RulesLevel) ? { rules: unit.level as RulesLevel } : {}),
  }
}

/**
 * Keeps the unit types any format here may include (Aces's own pickers filter to its four), trimmed to their Alpha
 * Strike stats, sorted by name. With `mul`, each unit found on the MUL takes its PV (when the MUL gives one) and its
 * faction availability from there (ADR 0012); units it doesn't have keep MegaMek's PV and have no availability.
 */
export function convertCatalog(units: CatalogUnit[], iconPaths?: Set<string>, mul?: MulData): UnitListEntry[] {
  const entries = units.filter(isListUnit).map(u => toUnitListEntry(u, iconPaths))
  const matched = mul ? matchMulUnits(entries, mul.units) : new Map<string, MulUnit>()
  const availability = mul ? availabilityByMulId(mul) : new Map<string, [number, number][]>()
  return entries
    .map(e => {
      const m = matched.get(e.id)
      if (!m) return e
      const available = availability.get(m.id)
      return { ...e, ...(m.pv > 0 ? { pv: m.pv } : {}), mulId: m.id, ...(available ? { factions: available } : {}) }
    })
    .sort((a, b) => unitListName(a).localeCompare(unitListName(b)))
}

export function unitListName(entry: Pick<UnitListEntry, 'chassis' | 'model'>): string {
  return entry.model ? `${entry.chassis} ${entry.model}` : entry.chassis
}

/** Every configuration of an OMNI's chassis (including the entry itself), in list order; none for other units. */
export function omniConfigurations(entries: UnitListEntry[], entry: UnitListEntry): UnitListEntry[] {
  if (!entry.omni) return []
  return entries.filter(e => e.omni && e.chassis === entry.chassis && e.type === entry.type)
}

/** The stats a unit takes on when reconfigured to this entry; its pilot, photo and history stay its own. */
export function configurationStats(entry: UnitListEntry): Partial<Unit> {
  const stats: Partial<Unit> = unitFromEntry(entry)
  delete stats.pilotId
  delete stats.totalSpEarned
  return stats
}

export interface UnitListQuery {
  text?: string
  types?: ListTypeCode[]
  pvMin?: number
  pvMax?: number
  sizes?: number[]
  role?: string
  /** Moves in any of these ways (keys of MOVE_TYPES). */
  moveTypes?: MoveTypeKey[]
  /** Moves at least this many inches in one of `moveTypes`, or by its main move if none are given. */
  minMove?: number
  minTmm?: number
  minArmor?: number
  minStructure?: number
  /** Damage at least this much at short, medium and long range; 0* counts as 0. */
  minDamage?: [short?: number, medium?: number, long?: number]
  /** Overheat at least this much. */
  minOv?: number
  /** Has every one of these specials, by their codes without numbers (see specialCode). */
  specials?: string[]
  /** Available to any of these factions (indexes into the file's factions), in `era` if one is given. */
  factions?: number[]
  /** Available in this era (its MUL id, as in ERAS), to any of `factions` if some are given. */
  era?: number
  limit?: number
}

/** The roles in the unit list, for the role filter. */
export function unitListRoles(entries: UnitListEntry[]): string[] {
  return [...new Set(entries.flatMap(e => (e.role ? [e.role] : [])))].sort()
}

/** Ways a unit can move, as the filter groups them; each lists the catalog's move codes. */
export const MOVE_TYPES = {
  walk: { label: 'Walk', codes: [''] },
  jump: { label: 'Jump', codes: ['j'] },
  tracked: { label: 'Tracked', codes: ['t', 'qt'] },
  wheeled: { label: 'Wheeled', codes: ['w', 'qw'] },
  hover: { label: 'Hover', codes: ['h'] },
  vtol: { label: 'VTOL', codes: ['v'] },
  naval: { label: 'Naval', codes: ['n', 's'] },
  wige: { label: 'WiGE', codes: ['g'] },
  foot: { label: 'Foot', codes: ['f'] },
  motorized: { label: 'Motorized', codes: ['m'] },
} as const satisfies Record<string, { label: string; codes: readonly string[] }>
export type MoveTypeKey = keyof typeof MOVE_TYPES

/** A special's code without its numbers or bracketed contents, e.g. IF2 → IF, TUR(4/4/2,SRM2/2) → TUR, C3M2 → C3M, CF:3 → CF. */
export function specialCode(special: string): string {
  return special.replace(/\(.*\)$/, '').replace(/[-\d./*:]+$/, '').replace(/^TSEMP.*/, 'TSEMP')
}

/** Every special code in the unit list with how many units have it, most common first. */
export function unitListSpecials(entries: UnitListEntry[]): { code: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const entry of entries) for (const code of new Set(entry.specials.map(specialCode))) counts.set(code, (counts.get(code) ?? 0) + 1)
  return [...counts].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
}

/** Every word of the search must appear in the unit's name, and every filter set must match; results keep the list's order. */
export function searchUnitList(entries: UnitListEntry[], query: UnitListQuery): UnitListEntry[] {
  const { text = '', types, pvMin, pvMax, sizes, role, moveTypes, minMove, minTmm, minArmor, minStructure, minDamage, minOv, specials, factions, era, limit = 50 } = query
  const moveCodes: string[] = (moveTypes ?? []).flatMap(t => MOVE_TYPES[t].codes)
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const results: UnitListEntry[] = []
  for (const entry of entries) {
    if (types?.length && !types.includes(entry.type)) continue
    if (pvMin !== undefined && entry.pv < pvMin) continue
    if (pvMax !== undefined && entry.pv > pvMax) continue
    if (sizes?.length && !sizes.includes(entry.size)) continue
    if (role && entry.role !== role) continue
    if ((moveCodes.length || minMove !== undefined) && !moves(entry, moveCodes, minMove ?? 0)) continue
    if (minTmm !== undefined && entry.tmm < minTmm) continue
    if (minArmor !== undefined && entry.armor < minArmor) continue
    if (minStructure !== undefined && entry.structure < minStructure) continue
    if (minDamage?.some((min, r) => min !== undefined && damageNumber(entry.damage[r]) < min)) continue
    if (minOv !== undefined && entry.ov < minOv) continue
    if (specials?.length && !specials.every(code => entry.specials.some(s => specialCode(s) === code))) continue
    if ((factions?.length || era !== undefined) && !isAvailable(entry, factions, era)) continue
    const name = unitListName(entry).toLowerCase()
    if (!words.every(w => name.includes(w))) continue
    results.push(entry)
    if (results.length >= limit) break
  }
  return results
}

/** Orders the results can be sorted in; the list's own order is by name. */
export const UNIT_LIST_SORTS = {
  name: 'Name',
  pvLow: 'PV, low first',
  pvHigh: 'PV, high first',
  damage: 'Damage, highest band',
  move: 'Move, fastest first',
  armor: 'Armor + structure',
} as const
export type UnitListSort = keyof typeof UNIT_LIST_SORTS

/** The results in `sort` order, ties kept in name order. Move counts the fastest of `moveTypes`, or the main move if none. */
export function sortUnitList(entries: UnitListEntry[], sort: UnitListSort, moveTypes: MoveTypeKey[] = []): UnitListEntry[] {
  const codes: string[] = moveTypes.flatMap(t => MOVE_TYPES[t].codes)
  const fastest = (e: UnitListEntry) => codes.length
    ? Math.max(0, ...Object.entries(e.move).filter(([c]) => codes.includes(c)).map(([, m]) => m))
    : Object.values(e.move)[0] ?? 0
  const key: Record<UnitListSort, ((e: UnitListEntry) => number) | null> = {
    name: null,
    pvLow: e => e.pv,
    pvHigh: e => -e.pv,
    // Highest band first; between equal peaks, the more total damage wins.
    damage: e => -(Math.max(...e.damage.map(damageNumber)) * 100 + e.damage.reduce((sum, d) => sum + damageNumber(d), 0)),
    move: e => -fastest(e),
    armor: e => -(e.armor + e.structure),
  }
  const by = key[sort]
  return by ? [...entries].sort((a, b) => by(a) - by(b)) : entries
}

function moves(entry: UnitListEntry, codes: string[], min: number): boolean {
  if (!codes.length) return (Object.values(entry.move)[0] ?? 0) >= min
  return Object.entries(entry.move).some(([code, inches]) => codes.includes(code) && inches >= min)
}

/** Whether the entry is available to any of `factions` (or any faction, if none), in the era with MUL id `era` (or any era). */
export function isAvailable(entry: Pick<UnitListEntry, 'factions'>, factions: number[] | undefined, era: number | null | undefined): boolean {
  const mask = era === undefined || era === null ? -1 : eraBit(era) < 0 ? 0 : 1 << eraBit(era)
  return !!entry.factions?.some(([faction, eras]) => (!factions?.length || factions.includes(faction)) && (eras & mask) !== 0)
}

// "0*" is minimal damage; the Unit's damage numbers record it as 0.
function damageNumber(text: string): number {
  const n = parseInt(text, 10)
  return Number.isFinite(n) ? n : 0
}

/** A Unit for the Player Force, filled in from a unit-list entry. */
export function unitFromEntry(entry: UnitListEntry): Omit<Unit, 'id'> {
  // A Custom Unit from My Units: the force gets its own copy, still not on the unit list (ADR 0013).
  if (entry.myUnit) return { ...entry.myUnit.unit, nameAndVariant: unitListName(entry), pilotId: null, totalSpEarned: 0 }
  return {
    nameAndVariant: unitListName(entry),
    // Aces's own lists hold only its four types; other formats map IndustrialMechs and ProtoMechs to the nearest card.
    unitType: isAcesType(entry.type) ? ACES_UNIT_TYPES[entry.type] : entry.type === 'BD' ? 'Emplacement' : entry.type === 'IM' ? 'BattleMech' : 'Battle Armor',
    pvAtSkill4: entry.pv,
    size: entry.size,
    ene: entry.specials.includes('ENE'),
    pilotId: null,
    totalSpEarned: 0,
    unitListId: entry.id,
    ...(entry.icon ? { iconPath: entry.icon } : {}),
    ...(entry.role ? { role: entry.role } : {}),
    ...(entry.tons ? { tonnage: entry.tons } : {}),
    tmm: entry.tmm,
    move: Object.entries(entry.move).map(([type, move]) => ({ move, type })),
    armor: entry.armor,
    structure: entry.structure,
    damage: { short: damageNumber(entry.damage[0]), medium: damageNumber(entry.damage[1]), long: damageNumber(entry.damage[2]), extreme: 0 },
    damageText: entry.damage,
    overheat: entry.ov,
    abilities: entry.specials,
  }
}
