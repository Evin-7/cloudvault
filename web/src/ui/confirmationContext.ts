import { createContext } from 'react'

export type ConfirmationOptions = {
  title: string
  description: string
  confirmLabel?: string
  destructive?: boolean
}

export const ConfirmationContext = createContext<(options: ConfirmationOptions) => Promise<boolean>>(() => Promise.resolve(false))
