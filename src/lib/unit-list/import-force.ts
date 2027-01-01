// Uploading a force built elsewhere, e.g. on a PC (#37, #40): MegaMek .mul files and MekBay's CSV export,
// Unit Builder JSON, or this app's own force file. Units are linked to the unit list where they match.
import { parseUnitBuilderJson } from '@/lib/importUnitBuilder'
import { myUnitStats } from '@/lib/my-units'
import type { IncomingUnit } from '@/lib/my-units'
import type { Unit, UnitType } from '@/lib/types'
import { ACES_UNIT_TYPES, unitFromEntry, unitListName } from './convert'
import type { UnitListEntry } from './convert'

export const FORCE_FILE_FORMAT = 'aces-campaign-log/force'

export type ForceUnit = Omit<Unit, 'id'> & { skill?: number }

export interface ForceImport {
  units: ForceUnit[]
  /** Names of units with no match in the unit list; they come in as custom units. */
  unmatched: string[]
  /** The Custom Units among them, for My Units (ADR 0013), each with its place in `units`. */
  custom: (IncomingUnit & { index: number })[]
  /** Something about the file to tell the player, e.g. that its units came in without Point Values. */
  warning?: string
}

export const CBT_EXPORT_WARNING = 'This is a Classic BattleTech export, so it has no Alpha Strike stats or Point Value. '
  + 'Units not on the unit list came in with 0 PV. For Aces, export your force from MekBay’s Alpha Strike view instead.'

export function forceFileContents(units: ForceUnit[], kind: 'player' | 'opposing', now = new Date()): string {
  return JSON.stringify({ format: FORCE_FILE_FORMAT, version: 1, kind, exportedAt: now.toISOString(), units }, null, 2)
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function byChassisAndModel(list: UnitListEntry[], chassis: string, model: string): UnitListEntry | undefined {
  return list.find(e => same(e.chassis, chassis) && same(e.model, model))
}

function byName(list: UnitListEntry[], name: string): UnitListEntry | undefined {
  return list.find(e => same(unitListName(e), name))
}

function customUnit(name: string): Omit<Unit, 'id'> {
  return { nameAndVariant: name, unitType: 'BattleMech', pvAtSkill4: 0, size: 1, ene: false, pilotId: null, totalSpEarned: 0 }
}

// MegaMek .mul: <unit><entity chassis="Atlas" model="AS7-D" …><pilot gunnery="4" …/></entity>…</unit>
function readMul(text: string, list: UnitListEntry[]): ForceImport {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This .mul file could not be read.')
  const result: ForceImport = { units: [], unmatched: [], custom: [] }
  for (const entity of Array.from(doc.getElementsByTagName('entity'))) {
    const chassis = entity.getAttribute('chassis') ?? ''
    const model = entity.getAttribute('model') ?? ''
    const gunnery = Number(entity.getElementsByTagName('pilot')[0]?.getAttribute('gunnery'))
    const skill = Number.isFinite(gunnery) && gunnery > 0 ? gunnery : undefined
    const entry = byChassisAndModel(list, chassis, model)
    const name = model ? `${chassis} ${model}` : chassis
    const unit = entry ? unitFromEntry(entry) : customUnit(name)
    if (!entry) {
      result.unmatched.push(name)
      result.custom.push({ name, unit: myUnitStats(unit), index: result.units.length })
    }
    result.units.push({ ...unit, ...(skill !== undefined ? { skill } : {}) })
  }
  return result
}

/** Splits CSV into rows of fields, honouring quoted fields with commas, newlines and doubled quotes. */
function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  row.push(field)
  rows.push(row)
  return rows.filter(r => r.some(f => f.trim()))
}

const isMekBayCsv = (text: string) => {
  const header = text.slice(0, text.search(/\r?\n|$/)).toLowerCase().split(',').map(h => h.trim())
  return header.includes('chassis') && header.includes('model')
}

/** A number from a CSV field, or undefined when it's blank or isn't one. */
function csvNumber(field: string): number | undefined {
  const n = parseInt(field, 10)
  return Number.isFinite(n) ? n : undefined
}

/** MekBay's MV, e.g. 8" or 8"/6"j, as the unit's moves. */
function csvMoves(field: string): NonNullable<Unit['move']> {
  return field.split('/').flatMap(part => {
    const m = part.trim().match(/^(\d+)"?([a-z]*)$/)
    return m ? [{ move: Number(m[1]), type: m[2] }] : []
  })
}

/** A Classic BattleTech export's unit type, as the nearest Alpha Strike one. */
function cbtUnitType(type: string): UnitType | undefined {
  if (/battle ?armou?r/i.test(type)) return 'Battle Armor'
  if (/infantry/i.test(type)) return 'Conventional Infantry'
  if (/tank|vehicle|vtol|naval|hover|wheeled|tracked/i.test(type)) return 'Combat Vehicle'
  if (/mek|mech/i.test(type)) return 'BattleMech'
  return undefined
}

// MekBay's CSV export: a header row (group,chassis,model,pilot,skill,…,PV,…,SZ,…,OV,MV,TMM,…,Str,TP,Arm,…,dmgS,dmgM,dmgL,
// …,specials,…) and a row per unit. Its Classic BattleTech export has gunnery, BV, tonnage and type in their place, and
// none of the Alpha Strike stats.
function readMekBayCsv(text: string, list: UnitListEntry[]): ForceImport {
  const [header, ...rows] = csvRows(text)
  const column = (name: string) => header.findIndex(h => h.trim().toLowerCase() === name.toLowerCase())
  const at = {
    chassis: column('chassis'), model: column('model'), skill: column('skill'), gunnery: column('gunnery'), pv: column('PV'), bv: column('BV'),
    tp: column('TP'), cbtType: column('type'), size: column('SZ'), tons: column('tonnage'), role: column('role'), specials: column('specials'),
    mv: column('MV'), tmm: column('TMM'), arm: column('Arm'), str: column('Str'), ov: column('OV'), damage: [column('dmgS'), column('dmgM'), column('dmgL')],
  }
  const result: ForceImport = { units: [], unmatched: [], custom: [] }
  for (const row of rows) {
    const get = (i: number) => (i >= 0 ? row[i]?.trim() ?? '' : '')
    const chassis = get(at.chassis)
    const model = get(at.model)
    if (!chassis) continue
    // A Classic BattleTech export's gunnery is the pilot's Alpha Strike Skill.
    const skill = csvNumber(get(at.skill >= 0 ? at.skill : at.gunnery))
    const entry = byChassisAndModel(list, chassis, model)
    const name = model ? `${chassis} ${model}` : chassis
    let unit: Omit<Unit, 'id'>
    if (entry) unit = unitFromEntry(entry)
    else {
      result.unmatched.push(name)
      const type = ACES_UNIT_TYPES[get(at.tp) as keyof typeof ACES_UNIT_TYPES] ?? cbtUnitType(get(at.cbtType))
      const specials = get(at.specials).split(/,\s*/).filter(Boolean)
      const tons = csvNumber(get(at.tons))
      unit = {
        ...customUnit(name),
        ...(type ? { unitType: type } : {}),
        pvAtSkill4: csvNumber(get(at.pv)) ?? 0,
        size: csvNumber(get(at.size)) || 1,
        ene: specials.includes('ENE'),
        ...(tons !== undefined ? { tonnage: tons } : {}),
        ...(get(at.role) ? { role: get(at.role) } : {}),
      }
      // The Alpha Strike export's card stats, when the file has them.
      const armor = csvNumber(get(at.arm))
      const structure = csvNumber(get(at.str))
      if (armor !== undefined && structure !== undefined) {
        const damageText = at.damage.map(get) as [string, string, string]
        const [short, medium, long] = damageText.map(d => parseInt(d, 10) || 0)
        Object.assign(unit, {
          armor, structure, tmm: csvNumber(get(at.tmm)) ?? 0, move: csvMoves(get(at.mv)), overheat: csvNumber(get(at.ov)) ?? 0,
          damage: { short, medium, long, extreme: 0 }, damageText, abilities: specials,
        })
      }
      const bv = at.pv < 0 ? csvNumber(get(at.bv)) : undefined
      result.custom.push({ name, unit: myUnitStats(unit), index: result.units.length, ...(bv !== undefined ? { bv } : {}) })
    }
    result.units.push({ ...unit, ...(skill !== undefined ? { skill } : {}) })
  }
  if (at.pv < 0 && column('BV') >= 0 && result.unmatched.length) result.warning = CBT_EXPORT_WARNING
  return result
}

const UPLOAD_HINT = 'Upload a MegaMek .mul or MekBay CSV, a Unit Builder file, or a force file from this app.'

/** Reads an uploaded force file; throws with a message to show when it isn't one or holds no units. */
export function importForce(text: string, list: UnitListEntry[]): ForceImport {
  const result = readForce(text.trim(), list)
  if (result.units.length === 0) throw new Error(`No units were found in this file. ${UPLOAD_HINT}`)
  return result
}

function readForce(trimmed: string, list: UnitListEntry[]): ForceImport {
  if (trimmed.startsWith('<')) return readMul(trimmed, list)
  if (isMekBayCsv(trimmed)) return readMekBayCsv(trimmed, list)

  let json: unknown
  try {
    json = JSON.parse(trimmed)
  } catch {
    throw new Error(`This file could not be read. ${UPLOAD_HINT}`)
  }
  const data = json as { format?: string; units?: ForceUnit[]; members?: unknown[] }

  if (data.format === FORCE_FILE_FORMAT && Array.isArray(data.units)) {
    const custom = data.units.flatMap((u, index) => (u.unitListId ? [] : [{ name: u.nameAndVariant, unit: myUnitStats(u), index }]))
    return { units: data.units, unmatched: custom.map(c => c.name), custom }
  }
  if (Array.isArray(data.members)) {
    const result: ForceImport = { units: [], unmatched: [], custom: [] }
    for (const parsed of parseUnitBuilderJson(json)) {
      const unit: ForceUnit = { ...parsed }
      delete (unit as Partial<Unit>).id
      const entry = byName(list, unit.nameAndVariant)
      if (!entry) {
        result.unmatched.push(unit.nameAndVariant)
        result.custom.push({ name: unit.nameAndVariant, unit: myUnitStats(unit), index: result.units.length })
      }
      result.units.push(entry ? { ...unitFromEntry(entry), pvAtSkill4: unit.pvAtSkill4 } : unit)
    }
    return result
  }
  throw new Error(`This is not a force file. ${UPLOAD_HINT}`)
}
