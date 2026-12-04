import { createContext, type ReactNode } from 'react'

export type ConfirmationVariant = 'warning' | 'danger' | 'info'

export type ConfirmationOptions = {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  /** Prefer `variant: 'danger'` for new callers; kept for existing call sites. */
  destructive?: boolean
  variant?: ConfirmationVariant
  /** Pass null to omit the icon; omitted options use a variant icon. */
  icon?: ReactNode | null
  disabled?: boolean
  /** Optional async work that should complete before the dialog resolves true. */
  onConfirm?: () => void | Promise<void>
}

export const ConfirmationContext = createContext<(options: ConfirmationOptions) => Promise<boolean>>(() => Promise.resolve(false))
