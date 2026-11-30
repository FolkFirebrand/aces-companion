'use client'

import './globals.css'
import { useEffect } from 'react'
import { isStaleReleaseError, reloadOnceForStaleRelease } from '@/lib/error-recovery'
import { DossierButton } from '@/components/dossier/DossierButton'

/** Last resort when the app frame itself (top bar, layout) fails: replaces the whole page instead of leaving it blank. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const stale = isStaleReleaseError(error)

  useEffect(() => {
    console.error(error)
    reloadOnceForStaleRelease(error)
  }, [error])

  return (
    <html lang="en">
      <body className="min-h-screen">
        <title>Aces Campaign Log</title>
        <div className="max-w-xl mx-auto px-gutter py-8 flex flex-col gap-3">
          <h1 className="m-0 text-2xl text-active">{stale ? 'A new version is out' : 'Something went wrong'}</h1>
          <p className="m-0 text-sm">
            {stale ? 'This page was opened before the update. Reloading picks up the new version.' : 'The app could not be shown. Reloading usually fixes it.'}
            {' '}Your campaign is still saved in this browser.
          </p>
          <DossierButton variant="primary" onClick={() => window.location.reload()}>Reload page</DossierButton>
        </div>
      </body>
    </html>
  )
}
