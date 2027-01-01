// Uploading a force built elsewhere, e.g. on a PC (#37, #40): MegaMek .mul files and MekBay's CSV export,
// Unit Builder JSON, or this app's own force file. Units are linked to the unit list where they match.
import { parseUnitBuilderJson } from '@/lib/importUnitBuilder'
import type { Unit } from '@/lib/types'
import { ACES_UNIT_TYPES, unitFromEntry, unitListName } from './convert'
import type { UnitListEntry } from './convert'

export const FORCE_FILE_FORMAT = 'aces-campaign-log/force'

export type ForceUnit = Omit<Unit, 'id'> & { skill?: number }

export interface ForceImport {
  units: ForceUnit[]
  /** Names of units with no match in the unit list; they come in as custom units. */
  unmatched: string[]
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
  const result: ForceImport = { units: [], unmatched: [] }
  for (const entity of Array.from(doc.getElementsByTagName('entity'))) {
    const chassis = entity.getAttribute('chassis') ?? ''
    const model = entity.getAttribute('model') ?? ''
    const gunnery = Number(entity.getElementsByTagName('pilot')[0]?.getAttribute('gunnery'))
    const skill = Number.isFinite(gunnery) && gunnery > 0 ? gunnery : undefined
    const entry = byChassisAndModel(list, chassis, model)
    const name = model ? `${chassis} ${model}` : chassis
    if (!entry) result.unmatched.push(name)
    result.units.push({ ...(entry ? unitFromEntry(entry) : customUnit(name)), ...(skill !== undefined ? { skill } : {}) })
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

// MekBay's CSV export: a header row (group,chassis,model,pilot,skill,…,PV,…,TP,…,SZ,…,specials,…) and a row per unit.
// Its Classic BattleTech export has BV in place of PV and none of the Alpha Strike stats.
function readMekBayCsv(text: string, list: UnitListEntry[]): ForceImport {
  const [header, ...rows] = csvRows(text)
  const column = (name: string) => header.findIndex(h => h.trim().toLowerCase() === name.toLowerCase())
  const at = { chassis: column('chassis'), model: column('model'), skill: column('skill'), pv: column('PV'), type: column('TP'), size: column('SZ'), specials: column('specials') }
  const result: ForceImport = { units: [], unmatched: [] }
  for (const row of rows) {
    const get = (i: number) => (i >= 0 ? row[i]?.trim() ?? '' : '')
    const chassis = get(at.chassis)
    const model = get(at.model)
    if (!chassis) continue
    const skillValue = Number(get(at.skill))
    const skill = get(at.skill) && Number.isFinite(skillValue) ? skillValue : undefined
    const entry = byChassisAndModel(list, chassis, model)
    const name = model ? `${chassis} ${model}` : chassis
    let unit: Omit<Unit, 'id'>
    if (entry) unit = unitFromEntry(entry)
    else {
      result.unmatched.push(name)
      const type = ACES_UNIT_TYPES[get(at.type) as keyof typeof ACES_UNIT_TYPES]
      unit = {
        ...customUnit(name),
        ...(type ? { unitType: type } : {}),
        pvAtSkill4: Number(get(at.pv)) || 0,
        size: Number(get(at.size)) || 1,
        ene: /\bENE\b/.test(get(at.specials)),
      }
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
    return { units: data.units, unmatched: data.units.filter(u => !u.unitListId).map(u => u.nameAndVariant) }
  }
  if (Array.isArray(data.members)) {
    const result: ForceImport = { units: [], unmatched: [] }
    for (const parsed of parseUnitBuilderJson(json)) {
      const unit: ForceUnit = { ...parsed }
      delete (unit as Partial<Unit>).id
      const entry = byName(list, unit.nameAndVariant)
      if (!entry) result.unmatched.push(unit.nameAndVariant)
      result.units.push(entry ? { ...unitFromEntry(entry), pvAtSkill4: unit.pvAtSkill4 } : unit)
    }
    return result
  }
  throw new Error(`This is not a force file. ${UPLOAD_HINT}`)
}
