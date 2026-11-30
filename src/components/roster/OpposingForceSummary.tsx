'use client'

import Link from 'next/link'
import { useCampaignStore } from '@/store/campaign'
import { selectTotalRosterPV } from '@/store/selectors'

/** The Roster's pointer to the Opposing Force Roster, with the list's size. */
export function OpposingForceSummary() {
  const list = useCampaignStore(s => s.campaign.opposingForceList) ?? []
  const target = useCampaignStore(s => s.campaign.opposingPvTarget)
  const pv = selectTotalRosterPV(list)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 pb-1 border-b-2 border-line">
        <h2 className="m-0 text-lg text-active">Opposing Force</h2>
        <span className="text-sm text-text-secondary">Enemy units each sortie can check off. Optional.</span>
      </div>
      <div className="flex flex-wrap justify-between items-center gap-x-3 px-3 py-1 bg-surface border border-line">
        <span className="text-sm text-text-secondary">
          {list.length === 0
            ? 'No Opposing Force list yet.'
            : <><span className="field-label text-active">{list.length} unit{list.length === 1 ? '' : 's'}</span> · {pv}{target ? ` / ${target}` : ''} PV</>}
        </span>
        <Link href="/roster/opposing" className="min-h-touch flex items-center field-label text-result">
          {list.length === 0 ? 'Build the Opposing Force ›' : 'Edit the Opposing Force ›'}
        </Link>
      </div>
    </section>
  )
}
