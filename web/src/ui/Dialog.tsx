import * as DialogPrimitive from '@radix-ui/react-dialog'
import { tx } from '../i18n'
import { X } from 'lucide-react'
import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import './Dialog.css'

export type DialogSize = 'sm' | 'md' | 'lg'

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  headingIcon,
  size = 'md',
  alertDialog = false,
  preventClose = false,
  children,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  headingIcon?: ReactNode
  size?: DialogSize
  alertDialog?: boolean
  preventClose?: boolean
  children: ReactNode
  className?: string
}) {
  return <DialogPrimitive.Root open={open} onOpenChange={(nextOpen) => { if (preventClose && !nextOpen) return; onOpenChange(nextOpen) }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="cv-dialog__overlay" />
      <DialogPrimitive.Content role={alertDialog ? 'alertdialog' : 'dialog'} className={clsx('cv-dialog__content', `cv-dialog__content--${size}`, className)}>
        <header className="cv-dialog__header">
          <div className={clsx('cv-dialog__heading-row', headingIcon && 'has-heading-icon')}>
            {headingIcon}
            <div className="cv-dialog__heading">
              <DialogPrimitive.Title className="cv-dialog__title">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="cv-dialog__description">{description}</DialogPrimitive.Description>}
            </div>
          </div>
          <DialogPrimitive.Close asChild>
            <button type="button" className="cv-dialog__close" aria-label={tx("Close dialog")} disabled={preventClose}><X size={17} aria-hidden="true" /></button>
          </DialogPrimitive.Close>
        </header>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}
