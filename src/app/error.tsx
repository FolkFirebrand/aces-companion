'use client'

import { useEffect } from 'react'
import { isStaleReleaseError, reloadOnceForStaleRelease } from '@/lib/error-recovery'
import { DossierButton } from '@/components/dossier/DossierButton'

/** Shown in place of a page that failed to draw, so the player never gets a blank screen. Saved data is untouched. */
export default function PageError({ error }: { error: Error & { digest?: string } }) {
  const stale = isStaleReleaseError(error)

  useEffect(() => {
    console.error(error)
    reloadOnceForStaleRelease(error)
  }, [error])

  return (
    <div className="max-w-xl mx-auto px-gutter py-8 flex flex-col gap-3">
      <h1 className="m-0 text-2xl text-active">{stale ? 'A new version is out' : 'Something went wrong'}</h1>
      <p className="m-0 text-sm">
        {stale ? 'This page was opened before the update. Reloading picks up the new version.' : 'This page could not be shown. Reloading usually fixes it.'}
        {' '}Your campaign is still saved in this browser.
      </p>
      <DossierButton variant="primary" onClick={() => window.location.reload()}>Reload page</DossierButton>
    </div>
  )
}
