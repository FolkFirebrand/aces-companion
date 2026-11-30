'use client'

import Link from 'next/link'
import { useCampaignStore } from '@/store/campaign'
import { FileHeader } from '@/components/dossier/FileHeader'
import { OpposingListBuilder } from '@/components/roster/OpposingListBuilder'

/** The Opposing Force Roster: the campaign's Opposing Force list, built in setup or here, editable at any time. */
export default function OpposingForceRosterPage() {
  const { campaign, updateCampaignMeta, addOpposingListUnit, removeOpposingListUnit } = useCampaignStore()

  return (
    <>
      <FileHeader label={`${campaign.forceName || 'New force'} · Opposing force`} title="Opposing Force Roster"
        summary="The enemy units your sorties draw on. Build or upload them here; each sortie checks off the ones it fields" />
      <div className="max-w-xl mx-auto px-gutter py-4 flex flex-col gap-3.5">
        <OpposingListBuilder units={campaign.opposingForceList ?? []} target={campaign.opposingPvTarget}
          onTarget={opposingPvTarget => updateCampaignMeta({ opposingPvTarget })} onAdd={addOpposingListUnit} onRemove={removeOpposingListUnit} />
        <p className="m-0 text-[13px] text-text-secondary">Removing a unit here leaves it in any sortie that already checked it.</p>
        <Link href="/roster" className="self-start min-h-touch flex items-center field-label text-result">‹ Back to the Roster</Link>
      </div>
    </>
  )
}
