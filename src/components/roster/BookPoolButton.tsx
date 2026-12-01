'use client'

import { useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { bookUnitPool } from '@/lib/book-forces'
import { SCOURING_SANDS } from '@/lib/campaign-books/scouring-sands'
import { loadOpposingUnitListFile } from '@/lib/unit-list/load'
import { unitFromEntry } from '@/lib/unit-list/convert'
import type { OpposingListUnit } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'

const BOOK = SCOURING_SANDS

/** Adds every unit the book's Opposing Forces use, once per Skill, skipping those already on the list. */
export function BookPoolButton({ units, onAdd }: { units: OpposingListUnit[]; onAdd: (unit: OpposingListUnit) => void }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function add() {
    try {
      const byId = new Map((await loadOpposingUnitListFile()).units.map(e => [e.id, e]))
      const have = new Set(units.map(u => `${u.unitListId}@${u.skill ?? 4}`))
      const added = bookUnitPool(BOOK).filter(u => !have.has(`${u.unitId}@${u.skill}`) && byId.has(u.unitId))
      added.forEach(u => onAdd({ id: uuidv4(), ...unitFromEntry(byId.get(u.unitId)!), skill: u.skill }))
      setNote({ ok: true, text: added.length ? `${added.length} unit${added.length === 1 ? '' : 's'} added.` : `Every ${BOOK.name} unit is already on the list.` })
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'The unit list could not be loaded.' })
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <DossierButton variant="secondary" className="self-start" onClick={add}>+ Add the {BOOK.name} units</DossierButton>
      <p className="m-0 text-[13px] text-text-secondary">
        {`Every enemy unit the ${BOOK.name} sorties field, once each at the Skill the book gives it. Each sortie's Opposing Force step can also load that sortie's exact force.`}
      </p>
      {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'm-0 text-sm text-text-secondary' : 'm-0 text-sm text-danger'}>{note.text}</p>}
    </div>
  )
}
