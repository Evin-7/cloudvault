import axios from 'axios'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

type SafeFieldRule<T extends FieldValues> = {
  field: Path<T>
  message: string
  /** Exact, stable API messages mapped to trusted local copy; never echoed. */
  alternateMessages?: Record<string, string>
}

/** Apply local copy only for recognized API fields and never echo server text. */
export function applyAllowlistedFieldErrors<T extends FieldValues>(
  error: unknown,
  allowlist: Record<string, SafeFieldRule<T>>,
  setError: UseFormSetError<T>,
): { mapped: number; unknown: boolean } {
  const data: unknown = axios.isAxiosError(error) ? error.response?.data : undefined
  if (!data || typeof data !== 'object') return { mapped: 0, unknown: false }
  const rawFieldErrors = (data as Record<string, unknown>).fieldErrors
  if (!rawFieldErrors || typeof rawFieldErrors !== 'object' || Array.isArray(rawFieldErrors)) return { mapped: 0, unknown: false }

  let mapped = 0
  let unknown = false
  const values = rawFieldErrors as Record<string, unknown>
  for (const fieldName of Object.keys(values)) {
    const rule = allowlist[fieldName]
    if (!rule) {
      unknown = true
      continue
    }
    const apiMessage = values[fieldName]
    const message = typeof apiMessage === 'string' ? rule.alternateMessages?.[apiMessage] ?? rule.message : rule.message
    setError(rule.field, { type: 'server', message })
    mapped += 1
  }
  return { mapped, unknown }
}
