'use client'

import { useEffect, useMemo, useState } from 'react'
import { useCampaignStore } from '@/store/campaign'
import { bookForceGroups, bookForceName, bookForcePv, bookForceTemplates, bookSortieFor, hasKeyword } from '@/lib/book-forces'
import type { BookDeployment, BookForceGroup, BookSortie, BookUnit, CampaignBook } from '@/lib/book-forces'
import { CAMPAIGN_BOOKS, campaignBookFor } from '@/lib/campaign-books'
import { loadOpposingUnitListFile } from '@/lib/unit-list/load'
import { unitListName } from '@/lib/unit-list/convert'
import type { UnitListEntry } from '@/lib/unit-list/convert'
import type { Sortie } from '@/lib/types'
import type { OpposingTemplate } from '@/lib/opposing-force'
import { DossierButton } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { Select } from '@/components/sortie/fields'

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

/** The sortie as the picker lists it: every force's name and printed PV. */
function sortieLabel(book: CampaignBook, sortie: BookSortie): string {
  const groups = bookForceGroups(sortie, false)
  const names = groups.map(g => bookForceName(book, g) + (g.allied ? ' (allied)' : '')).join(' + ')
  return `${pad(sortie.number)} · ${names} (${groups.map(g => g.bookPv).join(' + ')} PV)`
}

/** One force: its command deck, units and PV. A sortie with two forces shows each under its own name. */
function BookGroup({ book, group, entries, byId, labelled }: {
  book: CampaignBook; group: BookForceGroup; entries: UnitListEntry[] | null; byId: Map<string, UnitListEntry>; labelled: boolean
}) {
  const pv = entries ? bookForcePv(group.units, entries) : null
  const name = bookForceName(book, group)
  return (
    <div className={labelled ? `flex flex-col gap-1.5 pl-2.5 border-l-4 ${group.allied ? 'border-active' : 'border-result'}` : 'flex flex-col gap-1.5'}>
      {labelled && (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-label font-bold text-[15px] tracking-[1px]">{name.toUpperCase()}</span>
          <StatusTag tone={group.allied ? 'keyword' : 'neutral'}>{group.allied ? 'Allied' : 'Opposing'}</StatusTag>
        </span>
      )}
      <p className="m-0 text-sm">
        {labelled ? '' : `${name}. `}Command deck: {group.commandDeck}, starting with card {group.startingCard}.
        {group.allied ? ' It fights on your side; the Aces deck runs it.' : ''}
        {group.forcedWithdrawal ? ' Its units start in Forced Withdrawal.' : ''}
      </p>
      <ul className="m-0 p-0 list-none flex flex-col">
        {group.units.map((u, i) => <BookUnitRow key={i} unit={u} entry={byId.get(u.unitId)} />)}
      </ul>
      <div className="flex justify-between items-baseline">
        <span className="field-label text-text-secondary">{group.units.length} units · PV at these Skills</span>
        <span className="font-display font-bold text-xl text-result">{pv ?? '…'} <span className="text-xs text-text-secondary">PV</span></span>
      </div>
      {pv !== null && pv !== group.bookPv && (
        <p className="m-0 text-[13px] text-text-secondary">The book prints {group.bookPv} PV for this force.</p>
      )}
    </div>
  )
}

/** Sortie Setup step 6: the Opposing Force a campaign book sortie lists, loaded in one tap. */
export function BookForce({ sortie }: { sortie: Sortie }) {
  const { campaign, addOpposingCopies, updateCampaignMeta } = useCampaignStore()
  const keywords = useMemo(() => campaign.sorties.flatMap(s => s.keywordsGained), [campaign.sorties])
  return (
    <BookForcePicker bookId={campaign.campaignBook} onBookChange={id => updateCampaignMeta({ campaignBook: id })}
      sortieNumber={sortie.sortieNumber} keywords={keywords} forceCount={(sortie.opposingForce ?? []).length}
      onAdd={templates => templates.forEach(t => addOpposingCopies(sortie.id, t, 1))} />
  )
}

/**
 * A campaign book sortie's forces, loaded in one tap. `sortieNumber` picks the matching sortie to start with;
 * `keywords` are those already gained, which can add units; `forceCount` is how many units the force already has.
 */
export function BookForcePicker({ bookId, onBookChange, sortieNumber = '', keywords = [], forceCount, onAdd }: {
  bookId: string | undefined
  onBookChange: (id: string) => void
  sortieNumber?: string
  keywords?: string[]
  forceCount: number
  onAdd: (templates: OpposingTemplate[]) => void
}) {
  const book = campaignBookFor(bookId)
  const [entries, setEntries] = useState<UnitListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Null until a sortie is picked: 00, the training sortie, is a real number.
  const [number, setNumber] = useState<number | null>(() => bookSortieFor(book, sortieNumber)?.number ?? null)
  const picked = book.sorties.find(s => s.number === number)
  const [keyword, setKeyword] = useState(() => !!picked?.keyword && hasKeyword(keywords, picked.keyword.name))
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    loadOpposingUnitListFile().then(
      file => { if (live) setEntries(file.units) },
      err => { if (live) setError(err instanceof Error ? err.message : 'The unit list could not be loaded.') },
    )
    return () => { live = false }
  }, [])

  function show(next: BookSortie | undefined) {
    setNumber(next?.number ?? null)
    setKeyword(!!next?.keyword && hasKeyword(keywords, next.keyword.name))
    setNote(null)
  }

  function pickBook(id: string) {
    onBookChange(id)
    show(bookSortieFor(campaignBookFor(id), sortieNumber))
  }

  const groups = picked ? bookForceGroups(picked, keyword) : []
  // With two forces, each unit loads tagged with its force's name so step 6 and Play Mode can tell them apart.
  const labelled = groups.length > 1
  const count = groups.reduce((n, g) => n + g.units.length, 0)
  const byId = new Map((entries ?? []).map(e => [e.id, e]))

  function load() {
    if (!picked || !entries) return
    const results = groups.map(g => bookForceTemplates(g.units, entries, labelled ? { force: bookForceName(book, g), ...(g.allied ? { allied: true as const } : {}) } : undefined))
    const templates = results.flatMap(r => r.templates)
    const missing = results.flatMap(r => r.missing)
    onAdd(templates)
    setNote(`${templates.length} unit${templates.length === 1 ? '' : 's'} added from sortie ${pad(picked.number)}.${missing.length ? ` Not on the unit list: ${missing.join(', ')}.` : ''}`)
  }

  return (
    <section className="flex flex-col gap-2.5 p-3.5 bg-surface border border-line">
      <span className="font-label font-bold text-sm tracking-[1px] text-active">FROM THE CAMPAIGN BOOK</span>
      <label className="flex flex-col gap-1">
        <span className="field-label text-text-secondary">Campaign book</span>
        <Select id="book-name" value={book.id} onChange={pickBook}>
          {CAMPAIGN_BOOKS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="field-label text-text-secondary">{book.name} sortie</span>
        <Select id="book-sortie" value={number === null ? '' : String(number)} onChange={value => show(value === '' ? undefined : book.sorties.find(s => s.number === Number(value)))}>
          <option value="">Choose a sortie</option>
          {book.sorties.map(s => <option key={s.number} value={s.number}>{sortieLabel(book, s)}</option>)}
        </Select>
      </label>

      {picked && (
        <>
          {labelled && (
            <p className="m-0 text-sm">This sortie fields {groups.length} forces, each with its own command deck. Each unit loads tagged with its force.</p>
          )}

          {picked.keyword && (
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" checked={keyword} onChange={e => setKeyword(e.target.checked)} className="sr-only peer" />
              <span aria-hidden="true" className={'peer-focus-visible:outline-2 peer-focus-visible:outline-active ' + (keyword
                ? 'w-6 h-6 shrink-0 flex items-center justify-center bg-active text-on-active font-label font-bold text-sm'
                : 'w-6 h-6 shrink-0 border-2 border-line')}>{keyword ? '✓' : ''}</span>
              <span className="flex flex-col">
                <span className="text-sm">You have the keyword <StatusTag tone="keyword">{picked.keyword.name}</StatusTag></span>
                <span className="text-[13px] text-text-secondary">
                  {picked.keyword.addsUnitsIf === 'have' ? 'With it' : 'Without it'}, {picked.keyword.units.length === 1 ? '1 more unit joins' : `${picked.keyword.units.length} more units join`}
                  {picked.keyword.takesCommand ? ' and takes command' : ''}.
                </span>
              </span>
            </label>
          )}

          {error ? <p role="alert" className="m-0 text-sm text-danger">{error}</p> : (
            <>
              {groups.map((g, i) => <BookGroup key={i} book={book} group={g} entries={entries} byId={byId} labelled={labelled} />)}
              <DossierButton variant="primary" className="h-touch text-base" onClick={load} disabled={!entries}>
                {forceCount ? `Add these ${count} units` : `Load these ${count} units`}
              </DossierButton>
              {forceCount > 0 && !note && <p className="m-0 text-[13px] text-text-secondary">They join the {forceCount} enemy unit{forceCount === 1 ? '' : 's'} already below.</p>}
            </>
          )}
          {note && <p role="status" className="m-0 text-sm text-text-secondary">{note}</p>}
        </>
      )}
    </section>
  )
}
