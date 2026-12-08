import axios from 'axios'
import { useAuth } from './auth'
import { currentLanguage } from './i18n'

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api/v1', withCredentials: true, timeout: 30_000 })
export const AUTH_REQUEST_TIMEOUT_MS = 120_000
let authWarmup: Promise<void> | null = null

/** Best-effort wake-up for a sleeping API/database while the sign-in form is open. */
export function prepareAuthService(): Promise<void> {
  if (authWarmup) return authWarmup

  authWarmup = api.get('/health/ready', { timeout: AUTH_REQUEST_TIMEOUT_MS })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => { authWarmup = null })

  return authWarmup
}

let refreshInFlight: Promise<AuthResponse | null> | null = null

export function refreshSession(): Promise<AuthResponse | null> {
  refreshInFlight ??= api.post<AuthResponse>('/auth/refresh', undefined, { timeout: AUTH_REQUEST_TIMEOUT_MS }).then(({ data }) => {
    useAuth.getState().setSession(data)
    return data
  }).catch(() => {
    useAuth.getState().clear()
    return null
  }).finally(() => { refreshInFlight = null })
  return refreshInFlight
}

api.interceptors.request.use((config) => {
  const token = useAuth.getState().accessToken
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
api.interceptors.response.use((response) => response, async (error: unknown) => {
  if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error
  const original = error.config
  if (!original || original.url?.includes('/auth/')) throw error
  if (original.headers?.['x-cloudvault-retried']) throw error
  original.headers['x-cloudvault-retried'] = 'true'
  const session = await refreshSession()
  if (!session) throw error
  original.headers.Authorization = `Bearer ${session.accessToken}`
  return api(original)
})

export type User = { id: string; name: string; email: string; role: string; organizationName: string }
export type AuthResponse = { accessToken: string; expiresIn: number; user: User }
export type DocumentItem = {
  id: string; name: string; description?: string; contentType: string; size: number; status: 'ACTIVE' | 'ARCHIVED' | 'TRASHED'
  category?: string; folderId?: string; createdAt: string; updatedAt?: string; createdBy?: string; starred: boolean; legalHold: boolean; retentionUntil?: string; tags: string[]; version?: number
}
export type VersionItem = { id: string; versionNumber: number; name: string; contentType: string; size: number; checksum: string; createdBy: string; createdAt: string }
export type Page<T> = { items: T[]; total: number; page: number; size: number }
export type Folder = { id: string; name: string; parentId?: string; documentCount: number; updatedAt: string }
export type Dashboard = {
  totalDocuments: number; activeDocuments: number; archivedDocuments: number; storageUsedBytes: number; storageLimitBytes: number
  totalUsers: number; recentDocuments: DocumentItem[]; monthlyUploads: { yearMonth?: string; month?: string; count: number }[]; categoryCounts: { name: string; count: number }[]; fileTypeCounts: { name: string; count: number }[]
}
export type Notification = { id: string; title: string; body: string; type: string; read: boolean; createdAt: string }
export type NotificationPage = { page: Page<Notification>; unreadCount: number }
export type WorkspaceSettings = { organizationName: string; theme: 'LIGHT' | 'DARK'; storageLimitBytes: number; notificationsEnabled: boolean }
export type WorkspaceSummary = { storageUsedBytes: number; storageLimitBytes: number; trashCount: number; theme: 'LIGHT' | 'DARK' }
export type SapConnection = {
  mode: 'DEMO' | 'SAP_API_HUB' | 'S4HANA'; endpoint?: string; authType: 'NONE' | 'API_KEY' | 'BASIC' | 'OAUTH_CLIENT_CREDENTIALS'
  credentialsConfigured: boolean; status: string; lastTestedAt?: string; lastError?: string
}
export type SapDocumentType = { type: 'PURCHASE_ORDERS' | 'SUPPLIER_INVOICES' | 'BUSINESS_PARTNERS'; label: string; api: string }
export type SapOverview = { connection: SapConnection; documentTypes: SapDocumentType[] }
export type SapBusinessRecord = {
  type: string; externalId: string; displayName: string; createdAt?: string; fields: Record<string, unknown>
  imported: boolean; cloudvaultDocumentId?: string; documentStatus?: string
}
export type SapBusinessPage = { items: SapBusinessRecord[]; nextCursor?: string; total: number }
export type SapSyncHistory = {
  id: string; type: string; externalId?: string; displayName?: string; status: 'RUNNING' | 'IMPORTED' | 'SKIPPED' | 'FAILED'
  documentId?: string; startedAt: string; completedAt?: string; errorMessage?: string
}
export const formatBytes = (value: number) => {
  if (!value) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  const amount = new Intl.NumberFormat(currentLanguage(), { minimumFractionDigits: index ? 1 : 0, maximumFractionDigits: index ? 1 : 0 }).format(value / 1024 ** index)
  return `${amount} ${units[index]}`
}
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
