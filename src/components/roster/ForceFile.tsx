'use client'

import { useRef } from 'react'
import { forceFileContents, importForce } from '@/lib/unit-list/import-force'
import type { ForceUnit } from '@/lib/unit-list/import-force'
import { loadOpposingUnitListFile, loadUnitList } from '@/lib/unit-list/load'
import { downloadTextFile } from '@/lib/campaign-io'
import type { Unit } from '@/lib/types'

/** Downloads a player force as a force file, e.g. to open on another device (#37). */
export function downloadForceFile(units: Unit[], campaignName: string) {
  const forceUnits: ForceUnit[] = units.map(u => {
    const unit: Partial<Unit> = { ...u }
    delete unit.id
    delete unit.photoUrl
    return { ...(unit as Omit<Unit, 'id'>), pilotId: null, totalSpEarned: 0 }
  })
  const name = (campaignName || 'force').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  downloadTextFile(`${name}_player-force.json`, forceFileContents(forceUnits, 'player'))
}

/**
 * Upload a force built elsewhere, e.g. a MegaMek .mul or a force file from this app. Shares the Opposing Force's
 * importer (#40); units not on the unit list still come in, with the stats the file gives.
 */
export type UploadNote = { ok: boolean; text: string; warning?: string }

/** `opposing`: match against the list with emplacements, which only an Opposing Force fields. */
export function UploadForceLink({ onUpload, onNote, opposing = false }: { onUpload: (units: ForceUnit[]) => void; onNote: (note: UploadNote) => void; opposing?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const list = await (opposing ? loadOpposingUnitListFile().then(f => f.units) : loadUnitList()).catch(() => [])
      const { units: uploaded, unmatched, warning } = importForce(await file.text(), list)
      onUpload(uploaded)
      onNote({
        ok: true,
        text: `${uploaded.length} unit${uploaded.length === 1 ? '' : 's'} uploaded.${unmatched.length ? ` Not on the unit list: ${unmatched.join(', ')}.` : ''}`,
        warning,
      })
    } catch (err) {
      onNote({ ok: false, text: err instanceof Error ? err.message : 'The file could not be uploaded.' })
    }
  }

  return (
    <>
      <button type="button" onClick={() => fileRef.current?.click()} className="min-h-touch field-label text-result"
        title="A MegaMek .mul or MekBay CSV, a Unit Builder file, or a force file from this app">
        Upload a force file ›
      </button>
      <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </>
  )
}

/** What an upload brought in, and any warning about the file. */
export function UploadNoteText({ note }: { note: UploadNote }) {
  return (
    <>
      <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'm-0 text-sm text-text-secondary' : 'm-0 text-sm text-danger'}>{note.text}</p>
      {note.warning && <p role="alert" className="m-0 border-l-2 border-danger pl-2 text-sm text-text-primary">{note.warning}</p>}
    </>
  )
}
