import { useContext } from 'react'
import { ConfirmationContext } from './confirmationContext'

export function useConfirmation() {
  return useContext(ConfirmationContext)
}
