'use client'

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DossierButton } from '@/components/dossier/DossierButton'

/** Confirms End Round: every pending mark is committed and the next round starts. */
export function EndRoundDialog({ open, round, pending, forces, onConfirm, onCancel }: {
  open: boolean
  round: number
  pending: number
  /** Whose cards End Round commits, e.g. "both forces" or "your force". */
  forces: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onCancel() }}>
      <DialogContent className="bg-surface border-line text-text-primary">
        <DialogHeader>
          <DialogTitle className="font-display font-bold text-2xl uppercase text-active">End round {round}?</DialogTitle>
        </DialogHeader>
        <p className="m-0 text-sm text-text-secondary">
          You are about to apply all pending damage and critical hits on {forces} and end the combat round. Round {round + 1} starts next.
        </p>
        <p className="m-0 text-sm text-text-secondary">
          {pending > 0 ? `${pending} ${pending === 1 ? 'card has' : 'cards have'} pending changes.` : 'Nothing is pending.'}
        </p>
        <DialogFooter className="gap-2 flex-wrap">
          <DossierButton variant="secondary" onClick={onCancel} className="sm:w-auto sm:px-6 border-line text-text-secondary">Cancel</DossierButton>
          <DossierButton variant="primary" className="sm:w-auto sm:px-6" onClick={onConfirm}>End round</DossierButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
