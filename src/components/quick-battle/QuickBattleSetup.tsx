'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { useCampaignStore } from '@/store/campaign'
import { useQuickBattleStore } from '@/store/quick-battle'
import type { QuickSide } from '@/store/quick-battle'
import { selectEffectivePilot, selectPilotSkill } from '@/store/selectors'
import { DEFAULT_OPPOSING_SKILL, groupByForce, opposingForcePv, opposingTemplate } from '@/lib/opposing-force'
import { forceFileContents, importForce } from '@/lib/unit-list/import-force'
import type { ForceUnit } from '@/lib/unit-list/import-force'
import { loadOpposingUnitListFile, loadUnitList } from '@/lib/unit-list/load'
import { downloadTextFile } from '@/lib/campaign-io'
import type { OpposingUnit } from '@/lib/types'
import { FileHeader, PageBody } from '@/components/dossier/FileHeader'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { UploadNoteText, useSaveUpload } from '@/components/roster/ForceFile'
import type { UploadNote } from '@/components/roster/ForceFile'
import { UnitPhoto } from '@/components/roster/UnitPhoto'
import { BookForcePicker } from '@/components/sortie/BookForce'
import { AddUnitsPanel, ForceUnitRow, statLine } from '@/components/sortie/OpposingForceStep'
import { OptionalNumberInput } from '@/components/sortie/fields'
import { NewQuickBattleDialog } from './NewQuickBattleDialog'
import { QuickResult } from './QuickResult'

const SIDE_NAMES: Record<QuickSide, string> = { player: 'Player Force', opposing: 'Opposing Force' }

/** The campaign's roster, for copying units into the Player Force; each comes in at its Named Pilot's Skill. */
function CampaignRoster({ onClose }: { onClose: () => void }) {
  const campaign = useCampaignStore(s => s.campaign)
  const addCopies = useQuickBattleStore(s => s.addCopies)
  const [added, setAdded] = useState<string[]>([])
  const skillOf = (pilotId: string | null) => {
    const pilot = pilotId ? campaign.namedPilots.find(p => p.id === pilotId) : undefined
    return pilot ? selectPilotSkill(selectEffectivePilot(campaign, pilot)) : DEFAULT_OPPOSING_SKILL
  }
  return (
    <div className="flex flex-col gap-2 p-3.5 bg-surface border border-line">
      <span className="font-label font-bold text-sm tracking-[1px] text-active">FROM {(campaign.forceName || 'my campaign').toUpperCase()}</span>
      <p className="m-0 text-[13px] text-text-secondary">Tap a unit to copy it in. Your campaign doesn&apos;t change.</p>
      <div className="flex flex-col">
        {campaign.units.map(u => {
          const skill = skillOf(u.pilotId)
          const times = added.filter(id => id === u.id).length
          return (
            <button key={u.id} type="button" onClick={() => { addCopies('player', opposingTemplate(u, skill), 1); setAdded(a => [...a, u.id]) }}
              className="flex items-center gap-2.5 py-1.5 border-b border-line text-left min-h-touch">
              <UnitPhoto unit={u} size={32} />
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="font-label font-bold text-[15px] tracking-[0.5px] truncate">{u.nameAndVariant}</span>
                <span className="text-[13px] text-text-secondary">{statLine({ ...u, skill })}</span>
              </span>
              <span className="field-label text-result">{times ? `×${times}` : '+'}</span>
            </button>
          )
        })}
      </div>
      <DossierButton variant="secondary" className="self-start border-line text-text-secondary" onClick={onClose}>Done</DossierButton>
    </div>
  )
}

function ForceSection({ side }: { side: QuickSide }) {
  const { quick, addCopies, updateUnit, removeUnit, clearSide, setPvTarget, setCampaignBook } = useQuickBattleStore()
  const hasRoster = useCampaignStore(s => s.campaign.units.length > 0)
  const units = quick[side]
  const opposing = side === 'opposing'
  const pv = opposingForcePv(units)
  const target = quick.pvTarget[side]
  const groups = groupByForce(units)
  const fileRef = useRef<HTMLInputElement>(null)
  const saveUpload = useSaveUpload()
  const [note, setNote] = useState<UploadNote | null>(null)
  const [mode, setMode] = useState<'pick' | 'roster' | null>(null)

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const list = await (opposing ? loadOpposingUnitListFile().then(f => f.units) : loadUnitList()).catch(() => [])
      const { units: uploaded, note } = saveUpload(importForce(await file.text(), list))
      uploaded.forEach(u => addCopies(side, opposingTemplate(u, u.skill), 1))
      setNote(note)
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'The file could not be uploaded.' })
    }
  }

  function download() {
    const file: ForceUnit[] = units.map(u => {
      const unit: Partial<OpposingUnit> = { ...u }
      delete unit.id
      delete unit.baseName
      return { ...(unit as Omit<OpposingUnit, 'id' | 'baseName'>), nameAndVariant: u.baseName, pilotId: null, totalSpEarned: 0 }
    })
    downloadTextFile(`quick-battle_${side}-force.json`, forceFileContents(file, side))
  }

  return (
    <section className="flex flex-col gap-3 min-w-0">
      <div className="flex justify-between items-baseline gap-2 pb-1 border-b-2 border-line">
        <h2 className={opposing ? 'm-0 text-lg text-result' : 'm-0 text-lg text-active'}>{SIDE_NAMES[side]}</h2>
        <span className="font-display font-bold text-xl text-result">
          {pv}{target ? <span className="text-text-secondary"> / {target}</span> : null} <span className="text-xs text-text-secondary">PV</span>
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
        <label htmlFor={`pv-target-${side}`} className="flex flex-col gap-0.5">
          <span className="field-label text-text-secondary">PV target</span>
          <span className="text-[13px] text-text-secondary">Optional. Leave blank for no limit.</span>
        </label>
        <OptionalNumberInput id={`pv-target-${side}`} value={target} onChange={v => setPvTarget(side, v)} className="w-[110px]" />
      </div>
      {target !== undefined && pv > target && (
        <p role="status" className="m-0 text-sm text-danger">{pv - target} PV over the target.</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <DossierButton variant="secondary" onClick={() => fileRef.current?.click()}>Upload file</DossierButton>
        <DossierButton variant="secondary" onClick={download} disabled={units.length === 0}>Download</DossierButton>
        <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
      </div>
      <p className="m-0 text-[13px] text-text-secondary">
        Upload a MegaMek .mul or MekBay CSV, a Unit Builder file, or a force file downloaded from this app.
      </p>
      {note && <UploadNoteText note={note} />}

      {opposing && (
        <BookForcePicker bookId={quick.campaignBook} onBookChange={setCampaignBook} forceCount={units.length}
          onAdd={templates => templates.forEach(t => addCopies('opposing', t, 1))} />
      )}

      <div className="flex flex-col">
        <div className="flex justify-between items-center pb-1 border-b border-line">
          <span className="field-label text-text-secondary">Units · {units.length}</span>
          {units.length > 0 && (
            <button type="button" onClick={() => clearSide(side)} className="field-label text-text-secondary min-h-touch px-1 hover:text-danger">Remove all</button>
          )}
        </div>
        {units.length === 0 && <p className="m-0 py-2 text-sm text-text-secondary">No units yet.</p>}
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
            {g.units.map(u => (
              <ForceUnitRow key={u.id} unit={u} onChange={partial => updateUnit(side, u.id, partial)} onRemove={() => removeUnit(side, u.id)} />
            ))}
          </div>
        ))}
        {units.length > 0 && <p className="m-0 pt-1.5 text-[13px] text-text-secondary">Tap a unit to rename it or set its Skill.</p>}
      </div>

      {mode === null && (
        <div className="flex flex-wrap gap-2">
          <DossierButton variant="secondary" onClick={() => setMode('pick')}>+ Add units</DossierButton>
          {!opposing && hasRoster && <DossierButton variant="secondary" onClick={() => setMode('roster')}>+ From my campaign</DossierButton>}
        </div>
      )}
      {mode === 'pick' && (
        <AddUnitsPanel title={`ADD TO THE ${SIDE_NAMES[side].toUpperCase()}`} emplacements={opposing}
          onAdd={(template, copies) => addCopies(side, template, copies)} onClose={() => setMode(null)} />
      )}
      {mode === 'roster' && <CampaignRoster onClose={() => setMode(null)} />}
    </section>
  )
}

/** Quick Battle setup: both forces on one page, then play. Nothing here touches a campaign. */
export function QuickBattleSetup() {
  const router = useRouter()
  const { quick, hasUnits, newBattle } = useQuickBattleStore()
  const [confirmNew, setConfirmNew] = useState(false)
  const ready = quick.player.length > 0 && quick.opposing.length > 0
  const inProgress = !!quick.battle

  return (
    <>
      <FileHeader label="Quick Battle · One game, no campaign" title="Quick Battle"
        summary="Build both forces, then play the battle on Alpha Strike cards. No sortie steps, no Support Points, and your campaign is never touched.">
        <Link href="/" className="field-label text-result self-start min-h-6">&lt; Home</Link>
      </FileHeader>
      <PageBody>
        {quick.finishedAt ? (
          <QuickResult />
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 md:gap-8">
              <ForceSection side="player" />
              <ForceSection side="opposing" />
            </div>
            <div className="flex flex-col gap-2.5 pt-2 md:max-w-md">
              {!ready && <p className="m-0 text-sm text-result">Add at least one unit to each force to play.</p>}
              <DossierButton variant="primary" disabled={!ready} onClick={() => router.push('/quick-battle/play')}>
                {inProgress ? `Back to the battle · Round ${quick.battle!.round}` : 'Play the battle'}
              </DossierButton>
              {hasUnits() && <DossierButton variant="danger" onClick={() => setConfirmNew(true)}>New battle</DossierButton>}
            </div>
          </>
        )}
      </PageBody>
      <NewQuickBattleDialog open={confirmNew} onCancel={() => setConfirmNew(false)} onConfirm={() => { setConfirmNew(false); newBattle() }} />
    </>
  )
}
