'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useCampaignStore } from '@/store/campaign'
import { DEFAULT_OPPOSING_SKILL, groupByForce, opposingForcePv, opposingTemplate, opposingUnitPv } from '@/lib/opposing-force'
import type { OpposingTemplate } from '@/lib/opposing-force'
import { importForce, forceFileContents } from '@/lib/unit-list/import-force'
import { UploadNoteText, useSaveUpload } from '@/components/roster/ForceFile'
import type { UploadNote } from '@/components/roster/ForceFile'
import type { ForceUnit } from '@/lib/unit-list/import-force'
import { loadOpposingUnitListFile } from '@/lib/unit-list/load'
import { unitFromEntry, unitListName } from '@/lib/unit-list/convert'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import { downloadTextFile } from '@/lib/campaign-io'
import type { OpposingListUnit, OpposingUnit, Sortie, UnitType } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { BookForce } from '@/components/sortie/BookForce'
import { Select, TextInput } from '@/components/sortie/fields'
import { UnitListPicker } from '@/components/roster/UnitListPicker'
import { UnitPhoto } from '@/components/roster/UnitPhoto'

const TYPE_LABELS: Record<UnitType, string> = { BattleMech: "'Mech", 'Combat Vehicle': 'Vehicle', 'Battle Armor': 'Battle armor', 'Conventional Infantry': 'Infantry', Emplacement: 'Emplacement' }
const SKILLS = [0, 1, 2, 3, 4, 5, 6, 7]

export function statLine(u: Omit<OpposingUnit, 'baseName'>) {
  const damage = u.damageText?.join('/') ?? (u.damage ? `${u.damage.short}/${u.damage.medium}/${u.damage.long}` : null)
  return [TYPE_LABELS[u.unitType], `Size ${u.size}`, u.armor !== undefined ? `A${u.armor} S${u.structure ?? 0}` : null, damage, `${opposingUnitPv(u)} PV`, `Skill ${u.skill}`]
    .filter(Boolean).join(' · ')
}

/** One unit in a force: tap it to rename it or set its Skill. */
export function ForceUnitRow({ unit, onChange, onRemove }: {
  unit: OpposingUnit
  onChange: (partial: Partial<Pick<OpposingUnit, 'nameAndVariant' | 'skill'>>) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex flex-col border-b border-line py-2 gap-2">
      <div className="flex items-center gap-2.5">
        <UnitPhoto unit={unit} size={40} />
        <button type="button" onClick={() => setEditing(e => !e)} aria-expanded={editing} className="flex-1 min-w-0 flex flex-col text-left min-h-touch justify-center">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="font-label font-bold text-base tracking-[0.5px] truncate">{unit.nameAndVariant}</span>
            {unit.commander && <StatusTag tone="keyword" className="shrink-0">Commander</StatusTag>}
            {unit.reserve && <StatusTag tone="neutral" className="shrink-0">Reserve</StatusTag>}
          </span>
          <span className="text-[13px] text-text-secondary">{statLine(unit)}</span>
        </button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${unit.nameAndVariant}`}
          className="w-touch h-touch shrink-0 text-text-secondary hover:text-danger">✕</button>
      </div>
      {editing && (
        <div className="grid grid-cols-[1fr_auto] gap-2 items-end pl-[50px]">
          <label className="flex flex-col gap-1">
            <span className="field-label text-text-secondary">Name</span>
            <TextInput id={`enemy-name-${unit.id}`} value={unit.nameAndVariant} onChange={nameAndVariant => onChange({ nameAndVariant })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label text-text-secondary">Skill</span>
            <Select id={`enemy-skill-${unit.id}`} value={String(unit.skill)} onChange={v => onChange({ skill: Number(v) })}>
              {SKILLS.map(s => <option key={s} value={s}>{s}</option>)}
            </Select>
          </label>
        </div>
      )}
    </div>
  )
}

function EnemyRow({ sortieId, unit }: { sortieId: string; unit: OpposingUnit }) {
  const { updateOpposingUnit, removeOpposingUnit } = useCampaignStore()
  return <ForceUnitRow unit={unit} onChange={partial => updateOpposingUnit(sortieId, unit.id, partial)} onRemove={() => removeOpposingUnit(sortieId, unit.id)} />
}

/** Search the unit list and add a unit, with as many copies as the table fields. `emplacements` lists those too. */
export function AddUnitsPanel({ title, emplacements = false, onAdd, onClose }: {
  title: string
  emplacements?: boolean
  onAdd: (template: OpposingTemplate, copies: number) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<UnitListEntry | null>(null)
  const [copies, setCopies] = useState(1)

  function addPicked() {
    if (!picked) return
    onAdd(opposingTemplate(unitFromEntry(picked)), copies)
    setPicked(null)
    setCopies(1)
    onClose()
  }

  return (
    <div className="flex flex-col gap-3 p-3.5 bg-surface border border-line">
      <span className="font-label font-bold text-sm tracking-[1px] text-active">{title}</span>
      {picked ? (
        <>
          <div className="flex items-center gap-2.5 pb-2 border-b border-line">
            <span className="flex-1 flex flex-col">
              <span className="font-label font-bold text-[15px]">{unitListName(picked)}</span>
              <span className="text-[13px] text-text-secondary">Size {picked.size} · A{picked.armor} S{picked.structure} · {picked.damage.join('/')} · {picked.pv} PV</span>
            </span>
            <button type="button" onClick={() => setPicked(null)} className="field-label text-result min-h-touch px-1">Change</button>
          </div>
          <div className="flex justify-between items-center">
            <span className="field-label text-text-secondary">Copies</span>
            <span className="flex items-center gap-2.5">
              <button type="button" aria-label="Fewer copies" disabled={copies <= 1} onClick={() => setCopies(c => c - 1)}
                className="w-touch h-touch border border-active text-active font-label font-bold text-lg disabled:border-line disabled:text-text-disabled">−</button>
              <span className="font-display font-bold text-2xl w-7 text-center">{copies}</span>
              <button type="button" aria-label="More copies" disabled={copies >= 12} onClick={() => setCopies(c => c + 1)}
                className="w-touch h-touch border border-active text-active font-label font-bold text-lg disabled:border-line disabled:text-text-disabled">+</button>
            </span>
          </div>
          <DossierButton variant="primary" className="h-touch text-base" onClick={addPicked}>
            Add {copies === 1 ? '1 unit' : `${copies} units`}
          </DossierButton>
        </>
      ) : (
        <UnitListPicker emplacements={emplacements} myUnits="all" onPick={entry => { setPicked(entry); setCopies(1) }} />
      )}
      <DossierButton variant="secondary" className="self-start border-line text-text-secondary" onClick={() => { setPicked(null); onClose() }}>Cancel</DossierButton>
    </div>
  )
}

/** The campaign's Opposing Force list (built in setup): check a unit to add it to this sortie, uncheck to take it out. */
function OpposingList({ sortie, list }: { sortie: Sortie; list: OpposingListUnit[] }) {
  const { checkOpposingListUnits } = useCampaignStore()
  const checked = new Set((sortie.opposingForce ?? []).map(u => u.listUnitId).filter(Boolean))
  const all = list.every(u => checked.has(u.id))
  return (
    <section className="flex flex-col">
      <div className="flex justify-between items-center pb-1 border-b-2 border-line">
        <span className="field-label text-text-secondary">Opposing Force list · {checked.size} of {list.length} checked</span>
        <button type="button" onClick={() => checkOpposingListUnits(sortie.id, list.map(u => u.id), !all)} className="field-label text-result min-h-touch px-1">
          {all ? 'Uncheck all' : 'Check all'}
        </button>
      </div>
      {list.map(u => {
        const on = checked.has(u.id)
        return (
          <label key={u.id} className="flex items-center gap-2.5 py-1.5 border-b border-line cursor-pointer">
            <input type="checkbox" checked={on} onChange={e => checkOpposingListUnits(sortie.id, [u.id], e.target.checked)} className="sr-only peer" />
            <span aria-hidden="true" className={'peer-focus-visible:outline-2 peer-focus-visible:outline-active ' + (on
              ? 'w-6 h-6 shrink-0 flex items-center justify-center bg-active text-on-active font-label font-bold text-sm'
              : 'w-6 h-6 shrink-0 border-2 border-line')}>{on ? '✓' : ''}</span>
            <UnitPhoto unit={u} size={32} />
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="font-label font-bold text-[15px] tracking-[0.5px] truncate">{u.nameAndVariant}</span>
              <span className="text-[13px] text-text-secondary">{statLine({ ...u, skill: u.skill ?? DEFAULT_OPPOSING_SKILL })}</span>
            </span>
          </label>
        )
      })}
      <p className="m-0 pt-1.5 text-[13px] text-text-secondary">
        From your <Link href="/roster/opposing" className="text-result underline">Opposing Force Roster</Link>. Check the units this sortie fields; they join the enemy units below.
      </p>
    </section>
  )
}

/** Sortie Setup step 6: this sortie's enemy units, tracked in play mode. */
export function OpposingForceStep({ sortie }: { sortie: Sortie }) {
  const { campaign, addOpposingCopies } = useCampaignStore()
  const force = sortie.opposingForce ?? []
  const list = campaign.opposingForceList ?? []
  // Units from a sortie's second book force (or its allies) sit under their own force's name.
  const groups = groupByForce(force)
  const fileRef = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<UploadNote | null>(null)
  const saveUpload = useSaveUpload()
  // The campaign book and the Opposing Force list come first; the unit search waits for "+ Add enemy units".
  const [mode, setMode] = useState<'pick' | null>(null)

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const list = await loadOpposingUnitListFile().then(f => f.units).catch(() => [])
      const { units, note } = saveUpload(importForce(await file.text(), list))
      units.forEach(u => addOpposingCopies(sortie.id, opposingTemplate(u, u.skill), 1))
      setNote(note)
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'The file could not be uploaded.' })
    }
  }

  function download() {
    const units: ForceUnit[] = force.map(u => {
      const unit: Partial<OpposingUnit> = { ...u }
      delete unit.id
      delete unit.baseName
      return { ...(unit as Omit<OpposingUnit, 'id' | 'baseName'>), nameAndVariant: u.baseName, pilotId: null, totalSpEarned: 0 }
    })
    const name = (campaign.name || 'campaign').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadTextFile(`${name}_sortie-${sortie.sortieNumber}_opposing-force.json`, forceFileContents(units, 'opposing'))
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <DossierButton variant="secondary" onClick={() => fileRef.current?.click()}>Upload file</DossierButton>
        <DossierButton variant="secondary" onClick={download} disabled={force.length === 0}>Download</DossierButton>
        <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
      </div>
      <p className="m-0 text-[13px] text-text-secondary">
        Upload a MegaMek .mul or MekBay CSV, a Unit Builder file, or an Opposing Force downloaded from this app, e.g. built on your PC.
      </p>
      {note && <UploadNoteText note={note} />}

      <BookForce sortie={sortie} />

      {list.length > 0 ? <OpposingList sortie={sortie} list={list} /> : (
        <p className="m-0 text-[13px] text-text-secondary">
          Playing a campaign? Build an <Link href="/roster/opposing" className="text-result underline">Opposing Force Roster</Link> once, then check units off here each sortie.
        </p>
      )}

      <section className="flex flex-col">
        <div className="flex justify-between items-baseline pb-1 border-b-2 border-line">
          <span className="field-label text-text-secondary">Enemy units · {force.length}</span>
          <span className="font-display font-bold text-xl text-active">{opposingForcePv(force)} <span className="text-xs text-text-secondary">PV</span></span>
        </div>
        {force.length === 0 && <p className="m-0 py-2 text-sm text-text-secondary">No enemy units yet.</p>}
        {groups.map((g, i) => (
          <div key={g.force ?? `other-${i}`} className="flex flex-col">
            {groups.length > 1 && (
              <div className="flex flex-wrap justify-between items-baseline gap-2 pt-3 pb-1 border-b border-line">
                <span className="flex flex-wrap items-center gap-2 font-label font-bold text-[13px] tracking-[1px] uppercase">
                  {g.force ?? 'Other units'}
                  {g.allied && <StatusTag tone="keyword">Allied</StatusTag>}
                </span>
                <span className="text-[13px] text-text-secondary">{g.units.length} · {opposingForcePv(g.units)} PV</span>
              </div>
            )}
            {g.units.map(u => <EnemyRow key={u.id} sortieId={sortie.id} unit={u} />)}
          </div>
        ))}
        {force.length > 0 && <p className="m-0 pt-1.5 text-[13px] text-text-secondary">Tap a unit to rename it or set its Skill, e.g. to match the counter on your table.</p>}
      </section>

      {mode === null && (
        <DossierButton variant="secondary" className="self-start" onClick={() => setMode('pick')}>+ Add enemy units</DossierButton>
      )}

      {mode === 'pick' && (
        <AddUnitsPanel title="ADD ENEMY UNITS" emplacements onAdd={(template, copies) => addOpposingCopies(sortie.id, template, copies)} onClose={() => setMode(null)} />
      )}

      <p className="m-0 text-[13px] text-text-secondary">
        The Opposing Force belongs to this sortie only. It never joins your Roster and never counts toward the Warchest or Campaign Log. You&apos;ll track it in Play the Sortie.
      </p>
    </>
  )
}
