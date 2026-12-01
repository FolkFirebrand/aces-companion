'use client'

import { useEffect, useMemo, useState } from 'react'
import { useCampaignStore } from '@/store/campaign'
import { bookForcePv, bookForceTemplates, bookForceUnits, bookSortieFor, hasKeyword } from '@/lib/book-forces'
import type { BookDeployment, BookUnit } from '@/lib/book-forces'
import { SCOURING_SANDS } from '@/lib/campaign-books/scouring-sands'
import { loadOpposingUnitListFile } from '@/lib/unit-list/load'
import { unitListName } from '@/lib/unit-list/convert'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import type { Sortie } from '@/lib/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { Select } from '@/components/sortie/fields'

const BOOK = SCOURING_SANDS

const DEPLOY_TAGS: Partial<Record<BookDeployment, string>> = { enters: 'Enters later', reserve: 'Reserve', special: 'Special rule' }

const pad = (n: number) => String(n).padStart(2, '0')

function BookUnitRow({ unit, entry }: { unit: BookUnit; entry: UnitListEntry | undefined }) {
  const tag = unit.deploy && DEPLOY_TAGS[unit.deploy]
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 border-b border-line">
      <span className="font-label font-bold text-[15px] tracking-[0.5px]">{entry ? unitListName(entry) : unit.unitId}</span>
      <span className="text-[13px] text-text-secondary">Skill {unit.skill}</span>
      {unit.commander && <StatusTag tone="keyword">Commander</StatusTag>}
      {tag && <StatusTag tone="neutral">{tag}</StatusTag>}
    </li>
  )
}

/** Sortie Setup step 6: the Opposing Force a Scouring Sands sortie lists, loaded in one tap. */
export function BookForce({ sortie }: { sortie: Sortie }) {
  const { campaign, addOpposingCopies } = useCampaignStore()
  const force = sortie.opposingForce ?? []
  const [entries, setEntries] = useState<UnitListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [number, setNumber] = useState(() => bookSortieFor(BOOK, sortie.sortieNumber)?.number ?? 0)
  const book = BOOK.sorties.find(s => s.number === number)
  const keywords = useMemo(() => campaign.sorties.flatMap(s => s.keywordsGained), [campaign.sorties])
  const [keyword, setKeyword] = useState(() => !!book?.keyword && hasKeyword(keywords, book.keyword.name))
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    loadOpposingUnitListFile().then(
      file => { if (live) setEntries(file.units) },
      err => { if (live) setError(err instanceof Error ? err.message : 'The unit list could not be loaded.') },
    )
    return () => { live = false }
  }, [])

  function pick(value: string) {
    const next = BOOK.sorties.find(s => s.number === Number(value))
    setNumber(next?.number ?? 0)
    setKeyword(!!next?.keyword && hasKeyword(keywords, next.keyword.name))
    setNote(null)
  }

  const units = book ? bookForceUnits(book, keyword) : []
  const byId = new Map((entries ?? []).map(e => [e.id, e]))

  function load() {
    if (!book || !entries) return
    const { templates, missing } = bookForceTemplates(units, entries)
    templates.forEach(t => addOpposingCopies(sortie.id, t, 1))
    setNote(`${templates.length} unit${templates.length === 1 ? '' : 's'} added from sortie ${pad(book.number)}.${missing.length ? ` Not on the unit list: ${missing.join(', ')}.` : ''}`)
  }

  return (
    <section className="flex flex-col gap-2.5 p-3.5 bg-surface border border-line">
      <span className="font-label font-bold text-sm tracking-[1px] text-active">FROM THE CAMPAIGN BOOK</span>
      <label className="flex flex-col gap-1">
        <span className="field-label text-text-secondary">{BOOK.name} sortie</span>
        <Select id="book-sortie" value={String(number)} onChange={pick}>
          <option value="0">Choose a sortie</option>
          {BOOK.sorties.map(s => <option key={s.number} value={s.number}>{pad(s.number)} · {s.force} ({s.bookPv} PV)</option>)}
        </Select>
      </label>

      {book && (
        <>
          <p className="m-0 text-sm">
            {BOOK.faction} {book.force}. Command deck: {book.commandDeck}, starting with card {book.startingCard}.
          </p>

          {book.keyword && (
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" checked={keyword} onChange={e => setKeyword(e.target.checked)} className="sr-only peer" />
              <span aria-hidden="true" className={'peer-focus-visible:outline-2 peer-focus-visible:outline-active ' + (keyword
                ? 'w-6 h-6 shrink-0 flex items-center justify-center bg-active text-on-active font-label font-bold text-sm'
                : 'w-6 h-6 shrink-0 border-2 border-line')}>{keyword ? '✓' : ''}</span>
              <span className="flex flex-col">
                <span className="text-sm">You have the keyword <StatusTag tone="keyword">{book.keyword.name}</StatusTag></span>
                <span className="text-[13px] text-text-secondary">
                  {book.keyword.addsUnitsIf === 'have' ? 'With it' : 'Without it'}, {book.keyword.units.length === 1 ? '1 more unit joins' : `${book.keyword.units.length} more units join`}
                  {book.keyword.takesCommand ? ' and takes command' : ''}.
                </span>
              </span>
            </label>
          )}

          {error ? <p role="alert" className="m-0 text-sm text-danger">{error}</p> : (
            <>
              <ul className="m-0 p-0 list-none flex flex-col">
                {units.map((u, i) => <BookUnitRow key={i} unit={u} entry={byId.get(u.unitId)} />)}
              </ul>
              <div className="flex justify-between items-baseline">
                <span className="field-label text-text-secondary">{units.length} units · PV at these Skills</span>
                <span className="font-display font-bold text-xl text-result">
                  {entries ? bookForcePv(units, entries) : '…'} <span className="text-xs text-text-secondary">PV</span>
                </span>
              </div>
              {entries && bookForcePv(units, entries) !== book.bookPv && (
                <p className="m-0 text-[13px] text-text-secondary">The book prints {book.bookPv} PV for this force.</p>
              )}
              <DossierButton variant="primary" className="h-touch text-base" onClick={load} disabled={!entries}>
                {force.length ? `Add these ${units.length} units` : `Load these ${units.length} units`}
              </DossierButton>
              {force.length > 0 && !note && <p className="m-0 text-[13px] text-text-secondary">They join the {force.length} enemy unit{force.length === 1 ? '' : 's'} already below.</p>}
            </>
          )}
          {note && <p role="status" className="m-0 text-sm text-text-secondary">{note}</p>}
        </>
      )}
    </section>
  )
}
