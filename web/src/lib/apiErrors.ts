import axios from 'axios'

const statusMessages: Record<number, string> = {
  400: 'That request could not be completed. Check the information and try again.',
  401: 'Your session expired. Sign in again to continue.',
  403: 'You do not have permission to do that.',
  404: 'That item could not be found. Refresh the page and try again.',
  409: 'That change conflicts with an existing item.',
  413: 'This file is too large to upload.',
  415: 'This file type is not supported.',
  422: 'Some information needs attention. Review the form and try again.',
  429: 'Too many requests. Wait a moment and try again.',
  500: 'CloudVault ran into an unexpected problem. Please try again.',
  502: 'CloudVault is temporarily unavailable. Please try again shortly.',
  503: 'CloudVault is temporarily unavailable. Please try again shortly.',
}

/** Convert network and HTTP failures to short, safe messages without exposing server details. */
export function normalizeApiError(error: unknown, fallback?: string): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'The request timed out. Please try again.'
    const status = error.response?.status
    if (status === 401 && error.config?.url?.includes('/auth/login')) return 'Email or password is incorrect. Check your details and try again.'
    if (status) return statusMessages[status] ?? (status >= 500 ? statusMessages[500] : 'The request could not be completed. Please try again.')
    return 'Unable to reach CloudVault. Check your connection and try again.'
  }

  if (error instanceof Error && /network|fetch failed/i.test(error.message)) {
    return 'Unable to reach CloudVault. Check your connection and try again.'
  }
  // A rejected string can contain raw API response text. Never surface it directly.
  return fallback ?? 'The request could not be completed. Please try again.'
}
