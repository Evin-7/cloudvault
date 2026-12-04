import { useCallback, useState, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { ConfirmationContext, type ConfirmationOptions } from './confirmationContext'
import { Button } from './Button'
import { Dialog } from './Dialog'

type PendingConfirmation = ConfirmationOptions & { resolve: (confirmed: boolean) => void }

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirmation | null>(null)
  const confirm = useCallback((options: ConfirmationOptions) => new Promise<boolean>((resolve) => {
    setPending({ ...options, resolve })
  }), [])

  const finish = useCallback((accepted: boolean) => {
    if (!pending) return
    pending.resolve(accepted)
    setPending(null)
  }, [pending])

  return <ConfirmationContext.Provider value={confirm}>
    {children}
    <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) finish(false) }} title={pending?.title ?? ''} description={pending?.description} size="sm" alertDialog className="cv-confirmation-dialog">
      <div className="cv-confirmation-content"><div className={pending?.destructive ? 'cv-confirmation-icon is-destructive' : 'cv-confirmation-icon'}><AlertTriangle size={19} aria-hidden="true" /></div><footer className="cv-dialog__footer"><Button variant="secondary" size="md" onClick={() => finish(false)}>Cancel</Button><Button variant={pending?.destructive ? 'destructive' : 'primary'} size="md" autoFocus onClick={() => finish(true)}>{pending?.confirmLabel || 'Continue'}</Button></footer></div>
    </Dialog>
  </ConfirmationContext.Provider>
}
