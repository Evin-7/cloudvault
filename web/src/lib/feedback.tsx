import { CircleCheck, CircleX, Info, LoaderCircle, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { normalizeApiError } from './apiErrors'
import { tx } from '../i18n'

const recentErrors = new Map<string, number>()

function dedupeKey(message: string) {
  return `cloudvault:${message}`
}

export const feedback = {
  success(message: string, id?: string | number) {
    toast.success(tx(message), { id, duration: 3600 })
  },
  error(error: unknown, fallback?: string, id?: string | number) {
    const message = tx(normalizeApiError(error, fallback))
    const key = dedupeKey(message)
    const now = Date.now()
    const lastShown = recentErrors.get(key)
    if (!id && lastShown && now - lastShown < 1400) return
    if (!id) {
      recentErrors.set(key, now)
      window.setTimeout(() => {
        if (recentErrors.get(key) === now) recentErrors.delete(key)
      }, 1500)
    }
    toast.error(message, { id: id ?? key, duration: 7000 })
  },
  warning(message: string) {
    toast.warning(tx(message), { duration: 5000 })
  },
  info(message: string) {
    toast.info(tx(message), { duration: 4000 })
  },
  loading(message: string, id?: string | number) {
    return toast.loading(tx(message), { id })
  },
  dismiss(id?: string | number) {
    toast.dismiss(id)
  },
}

export const snackbarIcons = {
  success: <CircleCheck size={17} aria-hidden="true" />,
  error: <CircleX size={17} aria-hidden="true" />,
  warning: <TriangleAlert size={17} aria-hidden="true" />,
  info: <Info size={17} aria-hidden="true" />,
  loading: <LoaderCircle size={17} className="spin" aria-hidden="true" />,
}
