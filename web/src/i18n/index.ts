import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { translationKeys, type TranslationKey } from './keys'
import { nl } from './locales/nl'
import { de } from './locales/de'
import { fi } from './locales/fi'
import { supplemental } from './supplemental'

export const languageOptions = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'nl', label: 'Nederlands', shortLabel: 'NL' },
  { code: 'de', label: 'Deutsch', shortLabel: 'DE' },
  { code: 'fi', label: 'Suomi', shortLabel: 'FI' },
] as const

export type LanguageCode = (typeof languageOptions)[number]['code']
export const LANGUAGE_STORAGE_KEY = 'cloudvault.language'
export const en: Record<TranslationKey, string> = Object.fromEntries(
  translationKeys.map((key) => [key, key]),
) as Record<TranslationKey, string>
export { translationKeys }
export const translationResources: Record<LanguageCode, Record<string, string>> = {
  en: { ...en, ...supplemental.en },
  nl: { ...nl, ...supplemental.nl },
  de: { ...de, ...supplemental.de },
  fi: { ...fi, ...supplemental.fi },
}

export function resolveInitialLanguage(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (languageOptions.some((language) => language.code === stored)) return stored as LanguageCode
  } catch {
    // Storage can be unavailable in a privacy-restricted browser. English remains the default.
  }
  return 'en'
}

void i18n.use(initReactI18next).init({
  lng: resolveInitialLanguage(),
  fallbackLng: 'en',
  supportedLngs: languageOptions.map((language) => language.code),
  resources: Object.fromEntries(Object.entries(translationResources).map(([code, translation]) => [code, { translation }])),
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  returnNull: false,
})

function persistLanguage(language: string) {
  const supported = languageOptions.some((option) => option.code === language)
  const code = supported ? language : 'en'
  if (typeof document !== 'undefined') document.documentElement.lang = code
  try { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code) } catch { /* Keep the active language for this session. */ }
}

i18n.on('initialized', () => persistLanguage(i18n.resolvedLanguage || 'en'))
i18n.on('languageChanged', persistLanguage)
if (typeof document !== 'undefined') document.documentElement.lang = i18n.resolvedLanguage || 'en'

export async function setLanguage(language: LanguageCode) {
  await i18n.changeLanguage(language)
}

export function tx(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key as TranslationKey, { defaultValue: key, ...options })
}

export function currentLanguage(): LanguageCode {
  const language = i18n.resolvedLanguage || 'en'
  return languageOptions.some((option) => option.code === language) ? language as LanguageCode : 'en'
}

export function formatDate(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value)
  // The date picker and its user-facing placeholder use day-first dates. Use
  // an explicit English region so the generic `en` locale cannot switch to
  // month-first formatting in CI browsers or other US-default environments.
  const locale = currentLanguage() === 'en' ? 'en-GB' : currentLanguage()
  return new Intl.DateTimeFormat(locale, options).format(date)
}

export function formatDateTime(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  return formatDate(value, { dateStyle: 'medium', timeStyle: 'short', ...options })
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(currentLanguage(), options).format(value)
}

export function formatCount(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${tx(count === 1 ? singular : plural)}`
}

export function formatRole(role?: string): string {
  if (!role) return tx('Member')
  const labels: Record<string, string> = { ADMIN: 'Administrator', MANAGER: 'Manager', EMPLOYEE: 'Employee', VIEWER: 'Viewer', MEMBER: 'Member' }
  return tx(labels[role.toUpperCase()] ?? role)
}

const auditActionKeys: Record<string, string> = {
  USER_CREATED: 'EVENT_ACTION_USER_CREATED', ROLE_CHANGED: 'EVENT_ACTION_ROLE_CHANGED', USER_ACTIVATED: 'EVENT_ACTION_USER_ACTIVATED',
  USER_DEACTIVATED: 'EVENT_ACTION_USER_DEACTIVATED', PROFILE_UPDATED: 'EVENT_ACTION_PROFILE_UPDATED', WORKSPACE_SETTINGS_CHANGED: 'EVENT_ACTION_WORKSPACE_SETTINGS_CHANGED',
  FOLDER_CREATED: 'EVENT_ACTION_FOLDER_CREATED', FOLDER_RENAMED: 'EVENT_ACTION_FOLDER_RENAMED', FOLDER_DELETED: 'EVENT_ACTION_FOLDER_DELETED',
  RETENTION_POLICY_CHANGED: 'EVENT_ACTION_RETENTION_POLICY_CHANGED', DOCUMENT_ARCHIVED: 'EVENT_ACTION_DOCUMENT_ARCHIVED', USER_REGISTERED: 'EVENT_ACTION_USER_REGISTERED',
  LOGIN: 'EVENT_ACTION_LOGIN', LOGOUT: 'EVENT_ACTION_LOGOUT', PASSWORD_CHANGED: 'EVENT_ACTION_PASSWORD_CHANGED', CATEGORY_CREATED: 'EVENT_ACTION_CATEGORY_CREATED',
  DOCUMENT_UPLOAD: 'EVENT_ACTION_DOCUMENT_UPLOAD', DOCUMENT_IMPORTED_FROM_SAP: 'EVENT_ACTION_DOCUMENT_IMPORTED_FROM_SAP', SAP_DOCUMENT_IMPORT_COMPLETED: 'EVENT_ACTION_SAP_DOCUMENT_IMPORT_COMPLETED',
  DOCUMENT_UPDATED: 'EVENT_ACTION_DOCUMENT_UPDATED', LEGAL_HOLD_APPLIED: 'EVENT_ACTION_LEGAL_HOLD_APPLIED', LEGAL_HOLD_RELEASED: 'EVENT_ACTION_LEGAL_HOLD_RELEASED',
  DOCUMENT_FAVORITED: 'EVENT_ACTION_DOCUMENT_FAVORITED', DOCUMENT_UNFAVORITED: 'EVENT_ACTION_DOCUMENT_UNFAVORITED', DOCUMENT_VERSION_DOWNLOADED: 'EVENT_ACTION_DOCUMENT_VERSION_DOWNLOADED',
  DOCUMENT_VERSION_RESTORED: 'EVENT_ACTION_DOCUMENT_VERSION_RESTORED', DOCUMENT_COPIED: 'EVENT_ACTION_DOCUMENT_COPIED', DOCUMENT_VERSION_ADDED: 'EVENT_ACTION_DOCUMENT_VERSION_ADDED',
  DOCUMENT_PERMANENTLY_DELETED: 'EVENT_ACTION_DOCUMENT_PERMANENTLY_DELETED', SAP_CONNECTION_UPDATED: 'EVENT_ACTION_SAP_CONNECTION_UPDATED', SAP_CONNECTION_TESTED: 'EVENT_ACTION_SAP_CONNECTION_TESTED',
  SAP_IMPORT_SKIPPED: 'EVENT_ACTION_SAP_IMPORT_SKIPPED', SAP_DOCUMENT_IMPORT_FAILED: 'EVENT_ACTION_SAP_DOCUMENT_IMPORT_FAILED', REFRESH_REUSE_BLOCKED: 'EVENT_ACTION_REFRESH_REUSE_BLOCKED',
}

export function formatAuditAction(action: string): string {
  const key = auditActionKeys[action]
  return key ? tx(key) : action.replaceAll('_', ' ').toLocaleLowerCase(currentLanguage())
}

export default i18n
