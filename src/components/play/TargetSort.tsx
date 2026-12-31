'use client'

import { useState } from 'react'
import { TARGET_SORT_OPTIONS, type TargetSort, type TargetSortKey } from '@/lib/target-sort'

/** A side's sort menu and its high-to-low / low-to-high toggle. */
export function TargetSortBar({ id, sort, onChange }: { id: string; sort: TargetSort; onChange: (sort: TargetSort) => void }) {
  return (
    <div className="flex items-center gap-1.5 px-1">
      <label htmlFor={id} className="field-label text-[11px] tracking-[1.5px] text-text-secondary shrink-0">Sort</label>
      <select id={id} value={sort.key} onChange={e => onChange({ ...sort, key: e.target.value as TargetSortKey })}
        className="h-9 flex-1 min-w-0 bg-surface-deep border border-line px-2 text-sm text-text-primary focus:border-active">
        {TARGET_SORT_OPTIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
      <button type="button" disabled={sort.key === 'none'} onClick={() => onChange({ ...sort, descending: !sort.descending })}
        aria-label={sort.descending ? 'High to low; switch to low to high' : 'Low to high; switch to high to low'}
        className="h-9 px-2.5 shrink-0 border border-line font-label font-bold text-xs tracking-[1px] uppercase text-text-primary disabled:opacity-35">
        {sort.descending ? 'High → low' : 'Low → high'}
      </button>
    </div>
  )
}

/** Destroyed cards, folded away under one row so they're out of the target list but can still be reopened. */
export function DestroyedFold({ count, children }: { count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  if (count === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="h-9 px-2 flex items-center justify-between border border-dashed border-line font-label font-bold text-xs tracking-[1px] uppercase text-text-secondary">
        <span>Destroyed · {count}</span>
        <span aria-hidden="true">{open ? '▴ Hide' : '▾ Show'}</span>
      </button>
      {open && children}
    </div>
  )
}
