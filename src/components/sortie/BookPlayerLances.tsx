'use client'

import { useEffect, useState } from 'react'
import { useCampaignStore } from '@/store/campaign'
import { bookForcePv, bookPlayerTemplates } from '@/lib/book-forces'
import type { BookLance, BookUnit } from '@/lib/book-forces'
import { opposingForcePv } from '@/lib/opposing-force'
import { loadOpposingUnitListFile } from '@/lib/unit-list/load'
import { unitListName } from '@/lib/unit-list/convert'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import type { Sortie } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'

function LanceUnitRow({ unit, entry }: { unit: BookUnit; entry: UnitListEntry | undefined }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 border-b border-line">
      <span className="font-label font-bold text-[15px] tracking-[0.5px]">{entry ? unitListName(entry) : unit.unitId}</span>
      <span className="text-[13px] text-text-secondary">Skill {unit.skill}</span>
      {unit.commander && <StatusTag tone="keyword">Force Commander</StatusTag>}
      {!!unit.edgeTokens && <StatusTag tone="neutral">+{unit.edgeTokens} Edge</StatusTag>}
      {unit.edgeAbility && <StatusTag tone="keyword">{unit.edgeAbility}</StatusTag>}
    </li>
  )
}

function Lance({ lance, entries, byId }: { lance: BookLance; entries: UnitListEntry[] | null; byId: Map<string, UnitListEntry> }) {
  const pv = entries ? bookForcePv(lance.units, entries) : null
  return (
    <div className="flex flex-col gap-1.5 pl-2.5 border-l-4 border-active">
      <span className="font-label font-bold text-[15px] tracking-[1px]">{lance.name.toUpperCase()}</span>
      <ul className="m-0 p-0 list-none flex flex-col">
        {lance.units.map((u, i) => <LanceUnitRow key={i} unit={u} entry={byId.get(u.unitId)} />)}
      </ul>
      <div className="flex justify-between items-baseline">
        <span className="field-label text-text-secondary">{lance.units.length} units · PV at these Skills</span>
        <span className="font-display font-bold text-xl text-result">{pv ?? '…'} <span className="text-xs text-text-secondary">PV</span></span>
      </div>
      {pv !== null && pv !== lance.bookPv && <p className="m-0 text-[13px] text-text-secondary">The book prints {lance.bookPv} PV for this lance.</p>}
    </div>
  )
}

/**
 * Sortie Setup step 5: the ready-made Player Force a book sortie offers (00's two lances), loaded in one tap. The units
 * fight this sortie only; they never join the Roster.
 */
export function BookPlayerLances({ sortie, lances }: { sortie: Sortie; lances: BookLance[] }) {
  const { setBookPlayerUnits } = useCampaignStore()
  const [entries, setEntries] = useState<UnitListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState<string[]>([])
  const loaded = sortie.bookPlayerUnits ?? []
  const count = lances.reduce((n, l) => n + l.units.length, 0)
  const byId = new Map((entries ?? []).map(e => [e.id, e]))

  useEffect(() => {
    let live = true
    loadOpposingUnitListFile().then(
      file => { if (live) setEntries(file.units) },
      err => { if (live) setError(err instanceof Error ? err.message : 'The unit list could not be loaded.') },
    )
    return () => { live = false }
  }, [])

  function load() {
    if (!entries) return
    const result = bookPlayerTemplates(lances, entries)
    setBookPlayerUnits(sortie.id, result.templates)
    setMissing(result.missing)
  }

  return (
    <section className="flex flex-col gap-2.5 p-3.5 bg-surface border border-line">
      <span className="font-label font-bold text-sm tracking-[1px] text-active">FROM THE CAMPAIGN BOOK</span>
      {loaded.length > 0 ? (
        <>
          <p className="m-0 text-sm">
            The book&apos;s {loaded.length} ready-made units are fielded at {opposingForcePv(loaded)} PV. They fight this sortie
            only: they never join your Roster and need no rearming or repairs.
          </p>
          {missing.length > 0 && <p className="m-0 text-[13px] text-danger">Not on the unit list: {missing.join(', ')}.</p>}
          <DossierButton variant="secondary" className="self-start" onClick={() => { setBookPlayerUnits(sortie.id, []); setMissing([]) }}>
            Remove the book&apos;s units
          </DossierButton>
        </>
      ) : (
        <>
          <p className="m-0 text-sm">
            This sortie offers a ready-made force in place of your own. It fights this sortie only and never joins your Roster.
          </p>
          {error ? <p role="alert" className="m-0 text-sm text-danger">{error}</p> : (
            <>
              {lances.map(l => <Lance key={l.name} lance={l} entries={entries} byId={byId} />)}
              <DossierButton variant="primary" className="h-touch text-base" onClick={load} disabled={!entries}>
                Field these {count} units
              </DossierButton>
            </>
          )}
        </>
      )}
    </section>
  )
}
