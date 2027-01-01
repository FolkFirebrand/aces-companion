'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useCampaignStore } from '@/store/campaign'
import { DossierButton } from '@/components/dossier/DossierButton'
import { ReplaceCampaignDialog } from '@/components/campaign/LoadCampaignFile'
import { ExistingForceButton } from './ExistingForceButton'
import { SetupDiscardWarning } from './SetupDiscardWarning'

/** Start a new campaign, fresh or with an Existing Force, or resume a setup in progress. */
export function NewCampaignButtons() {
  const router = useRouter()
  const { setupDraft, startSetup, cancelSetup, hasCampaignData } = useCampaignStore()
  const [confirmNew, setConfirmNew] = useState(false)

  function beginSetup() {
    cancelSetup()
    startSetup()
    router.push('/setup')
  }

  return (
    <>
      {setupDraft && (
        <DossierButton variant="primary" onClick={() => router.push('/setup')}>
          Continue setting up{setupDraft.name ? `: ${setupDraft.name}` : ''}
        </DossierButton>
      )}
      <DossierButton
        variant={setupDraft ? 'secondary' : 'primary'}
        onClick={() => (setupDraft || hasCampaignData() ? setConfirmNew(true) : beginSetup())}
      >
        Start new campaign
      </DossierButton>
      <ExistingForceButton />
      <ReplaceCampaignDialog
        open={confirmNew}
        title="Start a new campaign?"
        warning={setupDraft ? <SetupDiscardWarning name={setupDraft.name} /> : undefined}
        confirmLabel="Start new campaign"
        onCancel={() => setConfirmNew(false)}
        onConfirm={() => { setConfirmNew(false); beginSetup() }}
      />
    </>
  )
}
