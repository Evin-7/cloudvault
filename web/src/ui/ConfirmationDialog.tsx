import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { ConfirmationContext, type ConfirmationOptions } from './confirmationContext'
import { Button } from './Button'
import { IconButton } from './IconButton'

type PendingConfirmation = ConfirmationOptions & { resolve: (confirmed: boolean) => void }

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirmation | null>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef<HTMLElement | null>(null)

  const confirm = useCallback((options: ConfirmationOptions) => new Promise<boolean>((resolve) => {
    restoreFocus.current = globalThis.document.activeElement instanceof HTMLElement ? globalThis.document.activeElement : null
    setPending({ ...options, resolve })
  }), [])

  const finish = useCallback((accepted: boolean) => {
    if (!pending) return
    pending.resolve(accepted)
    setPending(null)
    requestAnimationFrame(() => restoreFocus.current?.focus())
  }, [pending])

  useEffect(() => {
    if (!pending) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    confirmButton.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        finish(false)
      }
      if (event.key === 'Tab') {
        const controls = document.querySelectorAll<HTMLElement>('.confirmation-dialog button:not(:disabled)')
        const first = controls.item(0)
        const last = controls.item(controls.length - 1)
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [finish, pending])

  return <ConfirmationContext.Provider value={confirm}>
    {children}
    {pending && <div className="confirmation-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) finish(false) }}>
      <section className="confirmation-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirmation-title" aria-describedby="confirmation-description">
        <div className={`confirmation-icon ${pending.destructive ? 'destructive' : ''}`}><AlertTriangle size={19} aria-hidden="true" /></div>
        <IconButton className="confirmation-close" label="Close confirmation" onClick={() => finish(false)}><X size={17} /></IconButton>
        <h2 id="confirmation-title">{pending.title}</h2>
        <p id="confirmation-description">{pending.description}</p>
        <div className="confirmation-actions">
          <Button variant="secondary" size="md" onClick={() => finish(false)}>Cancel</Button>
          <Button ref={confirmButton} variant={pending.destructive ? 'destructive' : 'primary'} size="md" onClick={() => finish(true)}>{pending.confirmLabel || 'Continue'}</Button>
        </div>
      </section>
    </div>}
  </ConfirmationContext.Provider>
}
