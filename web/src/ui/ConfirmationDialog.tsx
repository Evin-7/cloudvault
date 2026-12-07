import { useCallback, useRef, useState, type ReactNode } from 'react'
import { tx } from '../i18n'
import { AlertTriangle, Info } from 'lucide-react'
import { ConfirmationContext, type ConfirmationOptions } from './confirmationContext'
import { Button } from './Button'
import { Dialog } from './Dialog'

type PendingConfirmation = ConfirmationOptions & { resolve: (confirmed: boolean) => void }

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirmation | null>(null)
  const pendingRef = useRef<PendingConfirmation | null>(null)
  const submittingRef = useRef(false)
  const [submitting, setSubmitting] = useState(false)

  const confirm = useCallback((options: ConfirmationOptions) => new Promise<boolean>((resolve) => {
    // This provider intentionally owns one modal. Never replace an open request
    // and leave its caller waiting forever if two actions fire at once.
    if (pendingRef.current) {
      resolve(false)
      return
    }
    const request = { ...options, resolve }
    pendingRef.current = request
    submittingRef.current = false
    setSubmitting(false)
    setPending(request)
  }), [])

  const finish = useCallback((accepted: boolean) => {
    const request = pendingRef.current
    if (!request || submittingRef.current) return
    pendingRef.current = null
    request.resolve(accepted)
    setPending(null)
    setSubmitting(false)
  }, [])

  const accept = useCallback(async () => {
    const request = pendingRef.current
    if (!request || request.disabled || submittingRef.current) return
    if (!request.onConfirm) {
      finish(true)
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    try {
      await request.onConfirm()
      submittingRef.current = false
      finish(true)
    } catch {
      // The operation's caller owns user-facing error reporting (normally the
      // global snackbar). Keep the dialog open and allow a retry.
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [finish])

  const variant = pending?.variant ?? (pending?.destructive ? 'danger' : 'warning')
  const hasIcon = pending?.icon !== null
  const contextualIcon = pending?.icon === undefined
    ? (variant === 'info' ? <Info size={19} aria-hidden="true" /> : <AlertTriangle size={19} aria-hidden="true" />)
    : pending.icon

  return <ConfirmationContext.Provider value={confirm}>
    {children}
    <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) finish(false) }} title={pending?.title ?? ''} description={pending?.description} headingIcon={hasIcon ? <span className={`cv-confirmation-icon is-${variant}`} aria-hidden="true">{contextualIcon}</span> : undefined} size="sm" alertDialog preventClose={submitting} className={`cv-confirmation-dialog is-${variant}${hasIcon ? ' has-context-icon' : ''}`}>
      <footer className="cv-dialog__footer cv-confirmation-footer">
        <Button variant="secondary" size="md" disabled={submitting} onClick={() => finish(false)}>{pending?.cancelLabel || tx("Cancel")}</Button>
        <Button variant={variant === 'danger' ? 'destructive' : 'primary'} size="md" autoFocus disabled={pending?.disabled} loading={submitting} onClick={() => void accept()}>{pending?.confirmLabel || 'Continue'}</Button>
      </footer>
    </Dialog>
  </ConfirmationContext.Provider>
}
