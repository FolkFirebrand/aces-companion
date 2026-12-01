'use client'

import { selectTotalRosterPV } from '@/store/selectors'
import type { OpposingListUnit } from '@/lib/types'
import { Field, OptionalNumberInput } from '@/components/sortie/fields'
import { BookPoolButton } from './BookPoolButton'
import { ForceBuilder } from './ForceBuilder'

/**
 * The campaign's Opposing Force list: an optional PV target and the force builder's search, filters and upload.
 * Used by setup step 4 and the Opposing Force Roster.
 */
export function OpposingListBuilder({ units, target, onTarget, onAdd, onRemove }: {
  units: OpposingListUnit[]
  target: number | undefined
  onTarget: (target: number | undefined) => void
  onAdd: (unit: OpposingListUnit) => void
  onRemove: (unitId: string) => void
}) {
  return (
    <>
      <Field id="opposing-pv-target" label="PV target (optional)" hint="Leave it blank if you don't know it: the list has no limit.">
        <OptionalNumberInput id="opposing-pv-target" value={target} onChange={onTarget} placeholder="None" className="max-w-[140px]" />
      </Field>
      <BookPoolButton units={units} onAdd={onAdd} />
      <ForceBuilder units={units} onAdd={onAdd} onRemove={onRemove} opposing
        limit={target ?? null} over={target !== undefined && selectTotalRosterPV(units) > target} />
      <p className="m-0 text-[13px] text-text-secondary">
        Each sortie&apos;s Opposing Force step lists these units to check off, and you can still add others there. Enemy units never join your Roster.
      </p>
    </>
  )
}
