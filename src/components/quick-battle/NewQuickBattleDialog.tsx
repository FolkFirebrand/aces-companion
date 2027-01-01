'use client'

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DossierButton } from '@/components/dossier/DossierButton'

/** Confirms throwing the current Quick Battle away; a device keeps only one. */
export function NewQuickBattleDialog({ open, onConfirm, onCancel }: { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onCancel() }}>
      <DialogContent className="bg-surface border-line text-text-primary">
        <DialogHeader>
          <DialogTitle className="font-display font-bold text-2xl uppercase text-active">Start a new battle?</DialogTitle>
        </DialogHeader>
        <p className="m-0 text-sm text-text-secondary">
          This clears both forces and the battle. Download a force first if you want to use it again. Your campaign isn&apos;t affected.
        </p>
        <DialogFooter className="gap-2 flex-wrap">
          <DossierButton variant="secondary" onClick={onCancel} className="border-line text-text-secondary">Cancel</DossierButton>
          <DossierButton variant="danger" onClick={onConfirm}>New battle</DossierButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
