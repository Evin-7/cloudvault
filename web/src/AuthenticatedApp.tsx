import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { formatAuditAction, formatCount, formatDate, formatDateTime, formatNumber, formatRole, tx } from './i18n'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { Archive, ArrowDownToLine, Bell, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Command, Copy, File, FileArchive, FileCheck2, FileImage, FileText, Folder, FolderPlus, HardDrive, Home, LayoutGrid, Link2, ListFilter, MoreHorizontal, PanelLeftClose, Search, Settings, ShieldCheck, Star, Trash2, Upload, Users, X } from 'lucide-react'
import { api, formatBytes, initials, type Dashboard, type DocumentItem, type Folder as FolderRecord, type NotificationPage, type Page, type VersionItem, type WorkspaceSummary } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { ConfirmationProvider } from './ui/ConfirmationDialog'
import { useConfirmation } from './ui/useConfirmation'
import { StatusBadge } from './ui/StatusBadge'
import { LoadingState, PageLoadingBoundary } from './ui/LoadingState'
import { DatePicker } from './ui/DatePicker'
import { Dialog } from './ui/Dialog'
import { DropdownMenu, type DropdownMenuItem } from './ui/DropdownMenu'
import { FolderCreateDialog } from './ui/FolderCreateDialog'
import { Input } from './ui/Input'
import { Select } from './ui/Select'
import { FormField } from './ui/FormField'
import { applyAllowlistedFieldErrors } from './ui/fieldErrors'
import { documentMetadataSchema, renameFolderSchema, retentionSchema, versionUploadSchema, type DocumentMetadataValues, type RenameFolderValues, type RetentionValues, type VersionUploadValues } from './ui/formSchemas'
import { UploadFilesDialog } from './ui/UploadFilesDialog'
import { IconButton } from './ui/IconButton'
import { Button } from './ui/Button'
import { LanguageSwitcher } from './ui/LanguageSwitcher'
import { TagInput } from './ui/TagInput'
import { DocumentPreview } from './DocumentPreview'
import { UsersPage } from './UsersPage'
import { BrandLogo } from './ui/BrandLogo'
import { EmptyState, type EmptyStateProps } from './ui/EmptyState'
import SettingsPage from './SettingsPage'
import { applyPersonalThemePreference, getPersonalThemePreference } from './themePreference'
import { SapIntegrationPage } from './SapIntegrationPage'
import './document-form.css'
import './document-details.css'

const navItems = [
  { label: 'Overview', path: '/dashboard', icon: Home, group: 'Workspace' },
  { label: 'All documents', path: '/documents', icon: FileText, group: 'Workspace' },
  { label: 'Folders', path: '/folders', icon: Folder, group: 'Workspace' },
  { label: 'Favorites', path: '/favorites', icon: Star, group: 'Workspace' },
  { label: 'Recent', path: '/recent', icon: Clock3, group: 'Workspace' },
  { label: 'Notifications', path: '/notifications', icon: Bell, group: 'Workspace' },
  { label: 'Archive', path: '/archive', icon: Archive, group: 'Lifecycle' },
  { label: 'Trash', path: '/trash', icon: Trash2, group: 'Lifecycle' },
  { label: 'People', path: '/users', icon: Users, group: 'Administration' },
  { label: 'Audit trail', path: '/activity', icon: ShieldCheck, group: 'Administration' },
  { label: 'Retention', path: '/retention', icon: Clock3, group: 'Administration' },
  { label: 'Settings', path: '/settings', icon: Settings, group: 'Administration' },
  { label: 'SAP Integration', path: '/integrations/sap', icon: Link2, group: 'Integrations' },
]

function getCurrentNavPath(pathname: string, search: string) {
  const query = new URLSearchParams(search)
  if (pathname === '/documents' && query.get('folderId')) return '/folders'
  return navItems.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`))?.path
}

function getDocumentEmptyState(collection?: string, search = ''): EmptyStateProps {
  if (search.trim()) return { icon: Search, title: tx("No results found"), description: tx("Try a different search or adjust your filters.") }
  switch (collection) {
    case 'favorites': return { icon: Star, title: tx("No favorites yet"), description: tx("Star documents to find them quickly.") }
    case 'recent': return { icon: Clock3, title: tx("No recent documents"), description: tx("Recently opened documents will appear here.") }
    case 'archive': return { icon: Archive, title: tx("No archived documents"), description: tx("Archived documents will appear here.") }
    case 'trash': return { icon: Trash2, title: tx("Trash is empty"), description: tx("Deleted documents will appear here.") }
    default: return { icon: File, title: tx("No documents yet"), description: tx("Upload your first document to get started.") }
  }
}

const DashboardCharts = lazy(() => import('./DashboardCharts'))

function useWorkspaceSummary() {
  return useQuery({
    queryKey: ['workspace-summary'],
    queryFn: async () => (await api.get<WorkspaceSummary>('/workspace/summary')).data,
    staleTime: 60_000,
  })
}

function SettingsRoute() {
  const workspaceSummary = useWorkspaceSummary()
  return <SettingsPage workspaceTheme={workspaceSummary.data?.theme} />
}

function exclusiveDateEnd(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString()
}

export default function AuthenticatedApp() {
  useTranslation()
  const clear = useAuth((state) => state.clear)
  const queryClient = useQueryClient()
  function logout() {
    clear()
    queryClient.clear()
  }
  return <ConfirmationProvider><Routes>
    <Route path="/" element={<Workspace onLogout={logout} />}>
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="documents" element={<DocumentsPage />} />
      <Route path="documents/:id" element={<DocumentDetailsPage />} />
      <Route path="folders" element={<FoldersPage />} />
      <Route path="favorites" element={<DocumentsPage collection="favorites" />} />
      <Route path="recent" element={<DocumentsPage collection="recent" />} />
      <Route path="archive" element={<DocumentsPage collection="archive" />} />
      <Route path="trash" element={<DocumentsPage collection="trash" />} />
      <Route path="notifications" element={<NotificationsPage />} />
      <Route path="users" element={<RequireRoles roles={['ADMIN', 'MANAGER']}><UsersPage /></RequireRoles>} />
      <Route path="activity" element={<RequireRoles roles={['ADMIN', 'MANAGER']}><ActivityPage /></RequireRoles>} />
      <Route path="retention" element={<RequireRoles roles={['ADMIN', 'MANAGER']}><RetentionPage /></RequireRoles>} />
      <Route path="profile" element={<SettingsRoute />} />
      <Route path="settings" element={<SettingsRoute />} />
      <Route path="integrations/sap" element={<RequireRoles roles={['ADMIN', 'MANAGER']}><SapIntegrationPage /></RequireRoles>} />
      <Route path="unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes></ConfirmationProvider>
}

function Workspace({ onLogout }: { onLogout: () => void }) {
  useTranslation()
  const queryClient = useQueryClient()
  const user = useAuth((state) => state.user)
  const location = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeHeaderPopover, setActiveHeaderPopover] = useState<'notifications' | 'profile' | 'language' | null>(null)
  const languageWrapRef = useRef<HTMLDivElement>(null)
  const languageTriggerRef = useRef<HTMLButtonElement>(null)
  const notificationsWrapRef = useRef<HTMLDivElement>(null)
  const profileWrapRef = useRef<HTMLDivElement>(null)
  const notificationsTriggerRef = useRef<HTMLButtonElement>(null)
  const profileTriggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const currentNavPath = getCurrentNavPath(location.pathname, location.search)
  const current = navItems.find((item) => item.path === currentNavPath)
  const isFolderContents = location.pathname === '/documents' && Boolean(new URLSearchParams(location.search).get('folderId'))
  const isDocumentDetails = location.pathname.startsWith('/documents/')
  const breadcrumbParent = isFolderContents || isDocumentDetails ? current : undefined
  const breadcrumbCurrentLabel = tx(isFolderContents ? 'Folder contents' : isDocumentDetails ? 'Document details' : current?.label || 'CloudVault')
  const workspaceSummary = useWorkspaceSummary()
  const notifications = useQuery({ queryKey: ['notifications', 'header'], queryFn: async () => (await api.get<NotificationPage>('/notifications', { params: { page: 0, size: 8 } })).data, enabled: activeHeaderPopover === 'notifications' })
  const notificationRead = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }) })
  const notificationsReadAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }) })
  useEffect(() => {
    const personalPreference = getPersonalThemePreference(user?.id)
    if (personalPreference) applyPersonalThemePreference(personalPreference)
    else if (workspaceSummary.data?.theme) globalThis.document.documentElement.dataset.theme = workspaceSummary.data.theme.toLowerCase()

    const systemTheme = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!systemTheme) return
    const applySystemPreference = () => {
      if (getPersonalThemePreference(user?.id) === 'system') applyPersonalThemePreference('system')
    }
    systemTheme.addEventListener?.('change', applySystemPreference)
    return () => systemTheme.removeEventListener?.('change', applySystemPreference)
  }, [user?.id, workspaceSummary.data?.theme])
  useEffect(() => {
    function onKey(event: KeyboardEvent) { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 40) } }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!activeHeaderPopover) return
    function onPointerDown(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (notificationsWrapRef.current?.contains(event.target) || profileWrapRef.current?.contains(event.target) || languageWrapRef.current?.contains(event.target)) return
      setActiveHeaderPopover(null)
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      const trigger = activeHeaderPopover === 'notifications' ? notificationsTriggerRef.current : activeHeaderPopover === 'profile' ? profileTriggerRef.current : languageTriggerRef.current
      setActiveHeaderPopover(null)
      trigger?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onEscape) }
  }, [activeHeaderPopover])
  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link className="brand" to="/dashboard" aria-label={tx("CloudVault dashboard")}><BrandLogo size={collapsed && !mobileOpen ? 'compact' : 'sidebar'} /></Link>
      <div className="workspace-switch" aria-label={tx("Current workspace")}><span className="workspace-avatar">{initials(user?.organizationName || 'CV')}</span><span className="workspace-meta"><b>{user?.organizationName || tx("My workspace")}</b><small>{tx("Team workspace")}</small></span></div>
      <nav className="side-nav" aria-label={tx("Main navigation")}>
        {['Workspace', 'Integrations', 'Lifecycle', 'Administration'].map((group) => (
          <div className="nav-group" key={group}>
            <p className="nav-caption">{tx(group)}</p>
            {navItems.filter((item) => item.group === group && (item.path !== '/integrations/sap' || user?.role === 'ADMIN' || user?.role === 'MANAGER')).map(({ label, path, icon: Icon }) => {
              const active = path === currentNavPath
              return <Link key={path} to={path} title={collapsed ? tx(label) : undefined} onClick={() => { setMobileOpen(false); setActiveHeaderPopover(null) }} className={`nav-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.8} /><span>{tx(label)}</span>
                {label === 'Trash' && (workspaceSummary.data?.trashCount ?? 0) > 0 && <span className="nav-count">{formatNumber(workspaceSummary.data?.trashCount ?? 0)}</span>}
              </Link>
            })}
          </div>
        ))}
      </nav>
      <div className="storage-card"><div className="storage-heading"><span><HardDrive size={15} />{" "}{tx("Storage")}</span><span className="storage-percent">{workspaceSummary.data ? `${formatNumber(Math.min(100, Math.round(workspaceSummary.data.storageUsedBytes / Math.max(1, workspaceSummary.data.storageLimitBytes) * 100)))}%` : '—'}</span></div><div className="storage-track"><i style={{ width: `${workspaceSummary.data ? Math.min(100, Math.round(workspaceSummary.data.storageUsedBytes / Math.max(1, workspaceSummary.data.storageLimitBytes) * 100)) : 0}%` }} /></div><p>{workspaceSummary.data ? tx('{{used}} of {{limit}} used', { used: formatBytes(workspaceSummary.data.storageUsedBytes), limit: formatBytes(workspaceSummary.data.storageLimitBytes) }) : workspaceSummary.isLoading ? null : tx("Storage status unavailable")}</p><Link to="/settings#workspace" className="storage-link" onClick={() => setMobileOpen(false)}><span>{tx("Manage storage")}</span><ChevronRight size={14} aria-hidden="true" /></Link></div>
      <div className="sidebar-bottom">{import.meta.env.DEV && <a className="nav-link" href="/q/swagger-ui/" target="_blank" rel="noreferrer"><CircleHelp size={17} /><span>{tx("API documentation")}</span></a>}<button className="nav-link" onClick={() => setCollapsed((value) => !value)}><PanelLeftClose size={17} /><span>{tx("Collapse sidebar")}</span></button></div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label={tx("Close navigation")} onClick={() => setMobileOpen(false)} />}
    <section className="main-column">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label={tx("Open navigation")} onClick={() => setMobileOpen(true)}><LayoutGrid size={18} /></button><nav className="breadcrumbs" aria-label={tx("Breadcrumb")}><Link to="/dashboard" className="breadcrumb-link" onClick={() => setMobileOpen(false)}>{tx("Workspace")}</Link><ChevronRight size={14} aria-hidden="true" />{breadcrumbParent && <><Link to={breadcrumbParent.path} className="breadcrumb-link" onClick={() => setMobileOpen(false)}>{tx(breadcrumbParent.label)}</Link><ChevronRight size={14} aria-hidden="true" /></>}<strong aria-current="page">{breadcrumbCurrentLabel}</strong></nav><div className="topbar-actions"><button className="global-search" aria-label={tx("Search files and folders")} title={tx("Search files and folders")} onClick={() => setSearchOpen(true)}><Search size={16} /><span>{tx("Search files and folders")}</span><kbd><Command size={11} /> K</kbd></button><LanguageSwitcher open={activeHeaderPopover === 'language'} onOpenChange={(open) => setActiveHeaderPopover(open ? 'language' : null)} containerRef={languageWrapRef} triggerRef={languageTriggerRef} /><div ref={notificationsWrapRef} className="popover-wrap"><button ref={notificationsTriggerRef} className="icon-button notification-button" aria-label={tx("Notifications")} aria-controls="header-notifications-popover" aria-expanded={activeHeaderPopover === 'notifications'} onClick={() => setActiveHeaderPopover((value) => value === 'notifications' ? null : 'notifications')}><Bell size={17} />{(notifications.data?.unreadCount ?? 0) > 0 && <i />}</button>{activeHeaderPopover === 'notifications' && <div id="header-notifications-popover" className="header-popover notification-popover" role="region" aria-label={tx("Notifications")}><div className="popover-heading"><b>{tx("Notifications")}</b><button disabled={!notifications.data?.unreadCount || notificationsReadAll.isPending} onClick={() => { setActiveHeaderPopover(null); notificationsReadAll.mutate() }}>{tx("Mark all read")}</button></div>{notifications.isLoading ? <LoadingState label={tx("Loading notifications")} size={18} /> : notifications.isError ? <p className="popover-empty">{tx("Notifications could not be loaded.")}</p> : notifications.data?.page.items.length ? notifications.data.page.items.map((item) => <button className={`notification-item ${item.read ? '' : 'unread'}`} key={item.id} onClick={() => { setActiveHeaderPopover(null); if (!item.read) notificationRead.mutate(item.id) }}><span className="notification-dot" /><span><b>{tx(item.title)}</b><small>{tx(item.body)}</small><time>{formatDateTime(item.createdAt)}</time></span></button>) : <p className="popover-empty">{tx("You’re all caught up.")}</p>}</div>}</div><div className="topbar-divider" /><div ref={profileWrapRef} className="popover-wrap"><button ref={profileTriggerRef} className="profile-button" aria-label={tx("Account menu")} aria-controls="header-profile-popover" aria-expanded={activeHeaderPopover === 'profile'} onClick={() => setActiveHeaderPopover((value) => value === 'profile' ? null : 'profile')}><span className="avatar">{initials(user?.name || 'CV')}</span><span className="profile-text"><b>{user?.name || tx("CloudVault user")}</b><small>{formatRole(user?.role)}</small></span><ChevronDown size={14} /></button>{activeHeaderPopover === 'profile' && <div id="header-profile-popover" className="header-popover profile-popover" role="region" aria-label={tx("Account menu")}><div className="profile-popover-user"><span className="avatar">{initials(user?.name || 'CV')}</span><span><b>{user?.name}</b><small>{user?.email}</small></span></div><Link to="/settings" onClick={() => setActiveHeaderPopover(null)}><Users size={15} />{" "}{tx("Profile & settings")}</Link><button onClick={() => { setActiveHeaderPopover(null); onLogout() }}><X size={15} />{" "}{tx("Sign out")}</button></div>}</div></div></header>
      <main className="page-content"><PageLoadingBoundary><Outlet /></PageLoadingBoundary></main>
      <footer className="app-footer"><span>{tx("CloudVault")}{" "}<b>·</b>{" "}{tx("Private workspace")}</span><span>{tx("Secure document management")}</span></footer>
    </section>
    <Dialog open={searchOpen} onOpenChange={setSearchOpen} title={tx("Search your workspace")} size="md" className="command-modal">
      <div className="command-input"><Search size={19} /><input ref={searchRef} autoFocus placeholder={tx("Search your workspace…")} onKeyDown={(event) => { if (event.key === 'Enter') { const value = event.currentTarget.value; setSearchOpen(false); setActiveHeaderPopover(null); navigate('/documents?q=' + encodeURIComponent(value)) } }} /><kbd>ESC</kbd></div>
      <p className="command-label">{tx("Quick navigation")}</p>
      {navItems.slice(0, 7).map(({ label, path, icon: Icon }) => <Link key={path} to={path} className="command-item" onClick={() => { setSearchOpen(false); setActiveHeaderPopover(null) }}><Icon size={16} />{tx(label)}<ChevronRight size={14} /></Link>)}
    </Dialog>
  </div>
}

function DashboardPage() {
  const [months, setMonths] = useState(6)
  const user = useAuth((state) => state.user)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['dashboard', months], queryFn: async () => (await api.get<Dashboard>('/dashboard', { params: { months } })).data })
  const activity = useQuery({ queryKey: ['dashboard-activity'], queryFn: async () => (await api.get<Page<{ id: string; actorName: string; action: string; entityType: string; entityName?: string; outcome: string; createdAt: string }>>('/audit', { params: { page: 0, size: 5 } })).data, enabled: user?.role === 'ADMIN' || user?.role === 'MANAGER' })
  const stats = [
    { title: tx("All documents"), value: data?.totalDocuments ?? 0, note: formatCount(data?.activeDocuments ?? 0, 'active file', 'active files'), icon: FileText, tint: 'blue' },
    { title: tx("Archived"), value: data?.archivedDocuments ?? 0, icon: FileArchive, tint: 'violet' },
    { title: tx("Storage used"), value: formatBytes(data?.storageUsedBytes ?? 0), note: `${tx('of')} ${formatBytes(data?.storageLimitBytes ?? 1_073_741_824)} ${tx('available')}`, icon: HardDrive, tint: 'green' },
    { title: tx("Team members"), value: data?.totalUsers ?? 0, icon: Users, tint: 'amber' },
  ]
  return <div className="page-enter"><div className="page-heading"><div><h1>{tx("Overview")}</h1></div><Link className="button primary" to="/documents?upload=1"><Upload size={16} />{" "}{tx("Upload files")}</Link></div>
    {isError ? <div className="error-panel"><ShieldCheck size={22} /><div><b>{tx("Couldn’t load the workspace data")}</b><span>{tx("Check that the CloudVault API and database are running.")}</span></div><button className="button small" onClick={() => void refetch()}>{tx("Try again")}</button></div> : <>
    <div className="stat-grid">{stats.map(({ title, value, note, icon: Icon, tint }, index) => <motion.article className="stat-card" key={title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .055 }}><div className="stat-top"><span>{title}</span><span className={`stat-icon ${tint}`}><Icon size={17} /></span></div><strong>{isLoading ? <LoadingState label={tx("Loading statistics")} size={16} /> : value}</strong>{!isLoading && note && <small>{note}</small>}</motion.article>)}</div>
    <Suspense fallback={<div className="dashboard-grid"><section className="panel chart-panel"><LoadingState className="loading-state-chart-content" label={tx("Loading chart")} /></section><section className="panel breakdown-panel"><LoadingState className="loading-state-chart-content" label={tx("Loading chart")} /></section></div>}><DashboardCharts data={data} loading={isLoading} months={months} onMonthsChange={setMonths} /></Suspense>
    <div className="dashboard-lower-grid"><section className="panel file-types-panel"><div className="panel-heading"><div><h2>{tx("Files by type")}</h2></div></div>{isLoading ? <LoadingState className="loading-state-content" label={tx("Loading file types")} /> : data?.fileTypeCounts.length ? <div className="file-type-list">{data.fileTypeCounts.map((item) => <div key={item.name}><span>{item.name.split('/').at(-1)?.toUpperCase() || item.name}</span><b>{item.count}</b></div>)}</div> : <p className="empty-inline">{tx("File types appear as documents are uploaded.")}</p>}</section><section className="panel recent-panel"><div className="panel-heading"><div><h2>{tx("Recently added")}</h2></div><Link to="/recent" className="text-link">{tx("View all")}{" "}<ChevronRight size={14} /></Link></div><DocumentTable documents={data?.recentDocuments ?? []} loading={isLoading} compact /></section></div>
    {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && <section className="panel activity-preview"><div className="panel-heading"><div><h2>{tx("Recent activity")}</h2></div><Link to="/activity" className="text-link">{tx("Full audit trail")}{" "}<ChevronRight size={14} /></Link></div>{activity.isLoading ? <LoadingState className="loading-state-content" label={tx("Loading activity")} /> : activity.isError ? <p className="empty-inline">{tx("Audit activity could not be loaded.")}</p> : activity.data?.items.length ? activity.data.items.map((event) => <div className="activity-preview-row" key={event.id}><span className="event-mark"><ShieldCheck size={15} /></span><span><b>{formatAuditAction(event.action)}</b><small>{event.actorName} · {event.entityName || event.entityType}</small></span><time>{formatDateTime(event.createdAt)}</time></div>) : <p className="empty-inline">{tx("Workspace activity will appear here.")}</p>}</section>}
    </>}
  </div>
}

function DocumentsPage({ collection }: { collection?: string }) {
  const confirm = useConfirmation()
  const location = useLocation()
  const initialParams = new URLSearchParams(location.search)
  const initialQuery = initialParams.get('q') || ''
  const [search, setSearch] = useState(initialQuery)
  const [debounced, setDebounced] = useState(initialQuery)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [showFolder, setShowFolder] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [category, setCategory] = useState(initialParams.get('category') || '')
  const [fileType, setFileType] = useState('')
  const [status, setStatus] = useState('')
  const [createdAfter, setCreatedAfter] = useState('')
  const [createdBefore, setCreatedBefore] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortDirection, setSortDirection] = useState('desc')
  const [clearTrashPending, setClearTrashPending] = useState(false)
  const queryClient = useQueryClient()
  const currentUser = useAuth((state) => state.user)
  const canPurge = currentUser?.role === 'ADMIN'
  const storageSummary = useQuery({ queryKey: ['workspace-summary'], queryFn: async () => (await api.get<WorkspaceSummary>('/workspace/summary')).data, staleTime: 60_000 })
  const collectionConfig = {
    all: { title: tx("All documents"), description: tx("A secure, searchable home for your business files."), upload: true, createFolder: true, statusFilter: true },
    favorites: { title: tx("Favorites"), description: tx("Your starred documents, ready to find again."), upload: false, createFolder: false, statusFilter: false },
    recent: { title: tx("Recent documents"), description: tx("Documents you opened or updated recently."), upload: false, createFolder: false, statusFilter: false },
    archive: { title: tx("Archive"), description: tx("Browse documents preserved for long-term reference."), upload: false, createFolder: false, statusFilter: false },
    trash: { title: tx("Trash"), description: tx("Restore deleted files or permanently remove them."), upload: false, createFolder: false, statusFilter: false },
  } as const
  const viewConfig = collectionConfig[(collection || 'all') as keyof typeof collectionConfig] || collectionConfig.all
  const folderId = initialParams.get('folderId') || ''
  useEffect(() => {
    const timer = setTimeout(() => { setDebounced(search); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search])
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/categories')).data,
    enabled: showFilters,
  })
  const params = useMemo(() => ({
    page, size: 10, q: debounced, category: category || undefined, fileType: fileType || undefined,
    status: status || undefined, folderId: folderId || undefined,
    createdAfter: createdAfter ? createdAfter + 'T00:00:00Z' : undefined,
    createdBefore: createdBefore ? exclusiveDateEnd(createdBefore) : undefined,
    sortBy, sortDirection, ...(collection ? { collection } : {}),
  }), [category, collection, createdAfter, createdBefore, debounced, fileType, folderId, page, sortBy, sortDirection, status])
  const query = useQuery({
    queryKey: ['documents', params],
    queryFn: async () => (await api.get<Page<DocumentItem>>('/documents', { params })).data,
    placeholderData: (previous) => previous,
  })
  const trashSummaryQuery = useQuery({
    queryKey: ['documents', 'trash-clear-summary'],
    queryFn: async () => (await api.get<Page<DocumentItem>>('/documents', { params: { page: 0, size: 1, collection: 'trash' } })).data,
    enabled: collection === 'trash' && canPurge,
  })
  const mutation = useMutation({
    mutationFn: async ({ action, ids }: { action: string; ids: string[] }) => api.post('/documents/bulk/' + action, ids),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      void queryClient.invalidateQueries({ queryKey: ['folders'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      setSelected([])
      feedback.success(tx("Documents updated"))
    },
    onError: (error) => feedback.error(error, tx("Could not update the documents")),
  })

  async function clearTrash() {
    const count = trashSummaryQuery.data?.total ?? 0
    if (!canPurge || collection !== 'trash' || count < 1 || clearTrashPending) return
    await confirm({
      title: tx('Clear trash permanently?'),
      description: tx('Permanently delete all {{count}} items currently in Trash? This cannot be undone. Items under legal hold will remain.', { count }),
      confirmLabel: tx('Clear trash'),
      variant: 'danger',
      onConfirm: async () => {
        setClearTrashPending(true)
        try {
          const { data: result } = await api.delete<{ permanentlyDeleted: number; retainedOnLegalHold: number }>('/documents/trash')
          void queryClient.invalidateQueries({ queryKey: ['documents'] })
          void queryClient.invalidateQueries({ queryKey: ['folders'] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
          void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
          setSelected([])
          feedback.success(tx('Trash cleanup complete: {{deleted}} deleted, {{held}} on legal hold remain.', { deleted: result.permanentlyDeleted, held: result.retainedOnLegalHold }))
        } catch (error) {
          feedback.error(error, tx('Trash could not be cleared'))
          throw error
        } finally {
          setClearTrashPending(false)
        }
      },
    })
  }

  async function runAction(action: string, documents: DocumentItem[]) {
    if (!documents.length) return
    if (action === 'trash' && documents.some((document) => document.legalHold)) {
      feedback.warning(tx("Some selected documents are protected by a legal hold. Release their holds before moving them to trash."))
      return
    }
    if (action === 'purge') {
      const document = documents[0]
      if (!document || !canPurge || document.legalHold) return
      await confirm({
        title: tx("Delete permanently?"),
        description: `Permanently delete “${document.name}”? This action cannot be undone.`,
        confirmLabel: tx("Delete permanently"),
        variant: 'danger',
        onConfirm: async () => {
          try {
            await api.delete('/documents/' + document.id + '/purge')
            void queryClient.invalidateQueries({ queryKey: ['documents'] })
            void queryClient.invalidateQueries({ queryKey: ['folders'] })
            void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
            void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
            setSelected([])
            feedback.success(tx("Document permanently deleted"))
          } catch (error) {
            feedback.error(error, tx("Document could not be permanently deleted"))
            throw error
          }
        },
      })
      return
    }
    if (['archive', 'trash', 'restore', 'restore-trash'].includes(action)) {
      const count = documents.length
      const singleDocumentName = documents[0]?.name
      const subject = count === 1 ? `“${singleDocumentName}”` : `${count} documents`
      const title = action === 'trash'
        ? count === 1 ? 'Move to trash?' : 'Move documents to trash?'
        : action === 'archive'
          ? count === 1 ? 'Archive document?' : 'Archive documents?'
          : count === 1 ? 'Restore document?' : 'Restore documents?'
      const description = action === 'trash'
        ? count === 1 ? `Move ${subject} to trash? You can restore it later.` : `Move ${subject} to trash? You can restore them later.`
        : action === 'archive'
          ? count === 1 ? `Archive ${subject}? You can restore it later.` : `Archive ${subject}? You can restore them later.`
          : action === 'restore-trash'
            ? count === 1 ? `Restore ${subject} from trash? It will return to active documents.` : `Restore ${subject} from trash? They will return to active documents.`
            : count === 1 ? `Restore ${subject} from the archive?` : `Restore ${subject} from the archive?`
      await confirm({
        title,
        description,
        confirmLabel: action === 'trash' ? 'Move to trash' : action === 'archive' ? 'Archive' : 'Restore',
        variant: action === 'trash' ? 'danger' : 'info',
        onConfirm: async () => { await mutation.mutateAsync({ action, ids: documents.map((document) => document.id) }) },
      })
      return
    }
    if (action === 'copy') {
      const document = documents[0]
      if (!document) return
      try {
        await api.post('/documents/' + document.id + '/copy', { name: 'Copy of ' + document.name, folderId: document.folderId || null })
        void queryClient.invalidateQueries({ queryKey: ['documents'] })
        void queryClient.invalidateQueries({ queryKey: ['folders'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
        feedback.success(tx("Document copied"))
      } catch (error) {
        feedback.error(error, tx("Document could not be copied"))
      }
      return
    }
    if (action === 'favorite' || action === 'unfavorite') {
      try {
        await Promise.all(documents.map((document) => api.post(`/documents/${document.id}/${action}`)))
        void queryClient.invalidateQueries({ queryKey: ['documents'] })
        feedback.success(action === 'favorite' ? tx("Added to favorites") : tx("Removed from favorites"))
      } catch (error) {
        feedback.error(error, action === 'favorite' ? tx("Could not add to favorites") : tx("Could not remove from favorites"))
      }
      return
    }
    mutation.mutate({ action, ids: documents.map((document) => document.id) })
  }

  async function upload(files: File[]): Promise<File[]> {
    const filesToRetry: File[] = []
    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) {
        feedback.error(undefined, tx('{{name}} is larger than the 25 MB upload limit', { name: file.name }))
        filesToRetry.push(file)
        continue
      }
      const body = new FormData()
      body.append('file', file)
      if (folderId) body.append('folderId', folderId)
      setUploadProgress(0)
      const notificationId = feedback.loading(tx('Uploading {{name}}…', { name: file.name }))
      try {
        await api.post('/documents', body, {
          timeout: 120_000,
          onUploadProgress: (event) => { if (event.total) setUploadProgress(Math.round(event.loaded * 100 / event.total)) },
        })
        feedback.success(tx('{{name}} uploaded', { name: file.name }), notificationId)
      } catch (error) {
        feedback.error(error, tx('Could not upload {{name}}. Please try again.', { name: file.name }), notificationId)
        filesToRetry.push(file)
      }
    }
    setUploadProgress(null)
    void queryClient.invalidateQueries({ queryKey: ['documents'] })
    void queryClient.invalidateQueries({ queryKey: ['folders'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
    return filesToRetry
  }

  function changeFrom(value: string) {
    if (value && createdBefore && value > createdBefore) {
      feedback.error(undefined, tx("From date cannot be later than To date"))
      return
    }
    setCreatedAfter(value)
  }

  function changeTo(value: string) {
    if (value && createdAfter && value < createdAfter) {
      feedback.error(undefined, tx("To date cannot be earlier than From date"))
      return
    }
    setCreatedBefore(value)
  }

  const documents = query.data?.items ?? []
  const selectedDocuments = documents.filter((document) => selected.includes(document.id))
  const selectedHasLegalHold = selectedDocuments.some((document) => document.legalHold)
  const emptyState = folderId
    ? debounced.trim()
      ? getDocumentEmptyState(collection, debounced)
      : { icon: Folder, title: tx("This folder is empty"), description: tx("Upload files here or choose this folder in a document’s details to move it here.") }
    : getDocumentEmptyState(collection, debounced)
  const isSearchPending = search !== debounced
  const showEmptyState = !query.isFetching && !isSearchPending && !query.isError && documents.length === 0
  return <div className="page-enter">
    <div className="page-heading">
      <div><span className="eyebrow">{folderId ? tx("Folder") : tx("Document library")}</span><h1>{folderId ? tx("Folder contents") : viewConfig.title}</h1><p>{folderId ? tx("Files in this folder. Uploads from here will be saved to this folder.") : viewConfig.description}</p></div>
      <div className="page-heading-actions">
        {collection === 'trash' && canPurge && (trashSummaryQuery.data?.total ?? 0) > 0 && <button className="button danger-button" disabled={clearTrashPending} onClick={() => void clearTrash()}><Trash2 size={15} />{" "}{tx('Clear trash')}</button>}
        {viewConfig.upload && <button className="button primary" onClick={() => setShowUpload(true)}><Upload size={16} />{" "}{tx("Upload files")}</button>}
      </div>
    </div>
    <div className="library-toolbar">
      <div className="library-search"><Search size={16} /><input aria-label={tx("Search documents")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tx("Search by name, description or tag…")} /><kbd>/</kbd></div>
      <div className="toolbar-right">
        {viewConfig.createFolder && <button className="button secondary" onClick={() => setShowFolder(true)}><FolderPlus size={15} />{" "}{tx("New folder")}</button>}
        <button className={'icon-button bordered ' + (showFilters ? 'active' : '')} aria-label={tx("Filter documents")} aria-expanded={showFilters} onClick={() => setShowFilters((value) => !value)}><ListFilter size={16} /></button>
        <button className={'view-switch ' + (view === 'list' ? 'active' : '')} aria-label={tx("List view")} aria-pressed={view === 'list'} onClick={() => setView('list')}><ListFilter size={15} /></button>
        <button className={'view-switch ' + (view === 'grid' ? 'active' : '')} aria-label={tx("Grid view")} aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid size={15} /></button>
      </div>
    </div>
    {showFilters && <div className="filter-panel">
      <label>{tx("Category")}<Select value={category || '__all__'} onValueChange={(value) => setCategory(value === '__all__' ? '' : value)} disabled={categories.isLoading} options={[{ value: '__all__', label: tx("All categories") }, ...(categories.data ?? []).map((item) => ({ value: item.name, label: item.name }))]} /></label>
      <label>{tx("Type")}<Select value={fileType || '__all__'} onValueChange={(value) => setFileType(value === '__all__' ? '' : value)} options={[
        { value: '__all__', label: tx("All file types") }, { value: 'application/pdf', label: 'PDF' }, { value: 'image/', label: tx("Images") },
        { value: 'text/', label: tx("Text & CSV") }, { value: 'application/vnd.openxmlformats-officedocument', label: tx("Office") },
      ]} /></label>
      {viewConfig.statusFilter && <label>{tx("Status")}<Select value={status || '__all__'} onValueChange={(value) => setStatus(value === '__all__' ? '' : value)} options={[
        { value: '__all__', label: tx("All statuses") }, { value: 'ACTIVE', label: tx("Active") }, { value: 'ARCHIVED', label: tx("Archived") }, { value: 'TRASHED', label: tx("Trash") },
      ]} /></label>}
      <label>{tx("From")}<DatePicker value={createdAfter} maxDate={createdBefore || undefined} onChange={changeFrom} ariaLabel="From date" /></label>
      <label>{tx("To")}<DatePicker value={createdBefore} minDate={createdAfter || undefined} onChange={changeTo} ariaLabel="To date" /></label>
      <label>{tx("Sort")}<Select value={sortBy + ':' + sortDirection} onValueChange={(value) => { const parts = value.split(':'); setSortBy(parts[0]); setSortDirection(parts[1]) }} options={[
        { value: 'createdAt:desc', label: tx("Newest first") }, { value: 'createdAt:asc', label: tx("Oldest first") },
        { value: 'name:asc', label: tx("Name A–Z") }, { value: 'name:desc', label: tx("Name Z–A") },
        { value: 'size:desc', label: tx("Largest first") }, { value: 'size:asc', label: tx("Smallest first") },
      ]} /></label>
      <button className="text-link" onClick={() => { setCategory(''); setFileType(''); setStatus(''); setCreatedAfter(''); setCreatedBefore(''); setSortBy('createdAt'); setSortDirection('desc') }}>{tx("Clear filters")}</button>
    </div>}
    <FolderCreateDialog open={showFolder} onOpenChange={setShowFolder} />
      <UploadFilesDialog open={showUpload} onOpenChange={setShowUpload} onUpload={upload} availableBytes={storageSummary.data ? Math.max(0, storageSummary.data.storageLimitBytes - storageSummary.data.storageUsedBytes) : undefined} />
    {uploadProgress !== null && <div className="upload-progress"><div><Upload size={15} /><span>{tx("Uploading files")}</span><b>{uploadProgress}%</b></div><div className="progress-track"><i style={{ width: uploadProgress + '%' }} /></div></div>}
    {selected.length > 0 && <div className="bulk-bar">
      <b>{selected.length}{" "}{tx("selected")}</b>
      {collection === 'archive' ? <button onClick={() => mutation.mutate({ action: 'restore', ids: selected })}><FileArchive size={15} />{" "}{tx("Restore")}</button>
        : collection === 'trash' ? <button onClick={() => mutation.mutate({ action: 'restore-trash', ids: selected })}><Check size={15} />{" "}{tx("Restore from trash")}</button>
          : <><button onClick={() => void runAction('archive', selectedDocuments)}><Archive size={15} />{" "}{tx("Archive")}</button><button disabled={selectedHasLegalHold} title={selectedHasLegalHold ? tx("Some selected documents are protected by a legal hold. Release their holds before moving them to trash.") : undefined} onClick={() => void runAction('trash', selectedDocuments)}><Trash2 size={15} />{" "}{tx("Move to trash")}</button>{selectedHasLegalHold && <span className="bulk-protection-note">{tx("Some selected documents are protected by a legal hold. Release their holds before moving them to trash.")}</span>}</>}
      <button className="bulk-clear" onClick={() => setSelected([])}>{tx("Clear selection")}</button>
    </div>}
    {showEmptyState ? <EmptyState {...emptyState} /> : <div className="panel document-panel">
      {view === 'list'
        ? <DocumentTable documents={documents} loading={query.isFetching || isSearchPending} error={query.isError} selected={selected} onSelectionChange={setSelected} collection={collection} canPurge={canPurge} onAction={(action, document) => void runAction(action, [document])} onRetry={() => void query.refetch()} />
        : <DocumentGrid documents={documents} loading={query.isFetching || isSearchPending} error={query.isError} selected={selected} onSelectionChange={setSelected} collection={collection} canPurge={canPurge} onAction={(action, document) => void runAction(action, [document])} onRetry={() => void query.refetch()} />}
    </div>}
    {!query.isError && (documents.length > 0 || (query.data?.total ?? 0) > 0) && <div className="pagination"><span>{tx("Showing")}{" "}{documents.length}{" "}{tx("of")}{" "}{query.data?.total ?? 0}{" "}{tx("documents")}</span><div>
      <button className="button small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={15} />{" "}{tx("Previous")}</button>
      <span className="page-number">{page + 1}</span>
      <button className="button small" disabled={((documents.length) + page * 10) >= (query.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>{tx("Next")}{" "}<ChevronRight size={15} /></button>
    </div></div>}
  </div>
}

function DocumentTable({ documents, loading, error = false, selected = [], onSelectionChange, collection, canPurge = false, onAction, onRetry, compact = false }: {
  documents: DocumentItem[]
  loading: boolean
  error?: boolean
  selected?: string[]
  onSelectionChange?: (ids: string[]) => void
  collection?: string
  canPurge?: boolean
  onAction?: (action: string, document: DocumentItem) => void
  onRetry?: () => void
  compact?: boolean
}) {
  const toggle = (id: string) => onSelectionChange?.(selected.includes(id) ? selected.filter((selectedId) => selectedId !== id) : [...selected, id])
  const allSelected = documents.length > 0 && documents.every(({ id }) => selected.includes(id))
  if (error) return <div className="table-state"><ShieldCheck size={24} /><b>{tx("We couldn’t load these files")}</b><p>{tx("The API might be unavailable. Your existing files are safe.")}</p><button className="button small" onClick={onRetry}>{tx("Try again")}</button></div>
  if (!loading && !documents.length) return <EmptyState {...getDocumentEmptyState(collection ?? (compact ? 'recent' : undefined))} embedded />
  return <div className="table-scroll"><table className="document-table">
    <thead><tr>{!compact && onSelectionChange && <th className="check-cell"><input type="checkbox" aria-label={tx("Select all documents")} checked={allSelected} onChange={() => onSelectionChange(allSelected ? [] : documents.map(({ id }) => id))} /></th>}<th>{tx('NAME')}</th><th>{tx('OWNER')}</th><th>{tx("LAST MODIFIED")}</th><th>{tx("FILE SIZE")}</th><th>{tx('STATUS')}</th><th aria-label={tx("Actions")} /></tr></thead>
    <tbody>{loading ? <tr className="loading-row"><td colSpan={compact || !onSelectionChange ? 6 : 7}><LoadingState label={tx("Loading documents")} /></td></tr> : documents.map((doc) => <DocumentRow key={doc.id} document={doc} selected={selected.includes(doc.id)} onSelect={() => toggle(doc.id)} canSelect={!compact && Boolean(onSelectionChange)} canPurge={canPurge} onAction={onAction} />)}</tbody>
  </table></div>
}

function DocumentGrid({ documents, loading, error, selected, onSelectionChange, collection, canPurge, onAction, onRetry }: {
  documents: DocumentItem[]
  loading: boolean
  error: boolean
  selected: string[]
  onSelectionChange: (ids: string[]) => void
  collection?: string
  canPurge: boolean
  onAction: (action: string, document: DocumentItem) => void
  onRetry: () => void
}) {
  if (error) return <div className="table-state"><ShieldCheck size={24} /><b>{tx("We couldn’t load these files")}</b><p>{tx("The API might be unavailable. Your existing files are safe.")}</p><button className="button small" onClick={onRetry}>{tx("Try again")}</button></div>
  if (!loading && documents.length === 0) return <EmptyState {...getDocumentEmptyState(collection)} embedded />
  if (loading) return <div className="document-grid"><LoadingState className="loading-state-grid" label={tx("Loading documents")} /></div>
  return <div className="document-grid">{documents.map((item) => <DocumentCard key={item.id} item={item} selected={selected.includes(item.id)} onSelect={() => onSelectionChange(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])} canPurge={canPurge} onAction={onAction} />)}</div>
}

function DocumentCard({ item, selected, onSelect, canPurge, onAction }: {
  item: DocumentItem
  selected: boolean
  onSelect: () => void
  canPurge: boolean
  onAction: (action: string, document: DocumentItem) => void
}) {
  const navigate = useNavigate()
  const Icon = item.contentType.startsWith('image/') ? FileImage : item.contentType === 'application/pdf' ? FileCheck2 : FileText
  async function download() {
    try {
      const response = await api.get('/documents/' + item.id + '/content', { responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const anchor = globalThis.document.createElement('a')
      anchor.href = url
      anchor.download = item.name
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) { feedback.error(error, tx("The document could not be downloaded")) }
  }
  const actions = documentActions(item, canPurge, onAction)
  return <article className={'document-card ' + (selected ? 'selected' : '')}>
    <div className="document-card-top"><input type="checkbox" aria-label={'Select ' + item.name} checked={selected} onChange={onSelect} /><span className={'file-type-icon ' + (item.contentType.startsWith('image/') ? 'image' : item.contentType === 'application/pdf' ? 'pdf' : '')}><Icon size={19} /></span><StatusBadge status={item.status} /></div>
    <button className="document-card-name" onClick={() => navigate('/documents/' + item.id)}>{item.name}</button>
    <p>{item.description || item.category || tx("No description")}</p>
    <div className="document-card-meta"><span>{formatBytes(item.size)}</span><span>{formatDate(item.createdAt)}</span></div>
    <div className="document-card-actions"><button className="button small" onClick={() => navigate('/documents/' + item.id)}>{tx("Open details")}</button><button className="icon-button bordered" aria-label={'Download ' + item.name} onClick={() => void download()}><ArrowDownToLine size={15} /></button><DropdownMenu label={'Actions for ' + item.name} trigger={<IconButton label={'Actions for ' + item.name} className="bordered"><MoreHorizontal size={17} /></IconButton>} items={actions} /></div>
  </article>
}

function documentActions(document: DocumentItem, canPurge: boolean, onAction?: (action: string, document: DocumentItem) => void) {
  const items = []
  if (document.status !== 'TRASHED') items.push({ label: tx("Make a copy"), icon: <Copy size={14} />, onSelect: () => onAction?.('copy', document) })
  if (document.status === 'ACTIVE') items.push({ label: tx("Archive"), icon: <Archive size={14} />, onSelect: () => onAction?.('archive', document) })
  if (document.status === 'ARCHIVED') items.push({ label: tx("Restore to active"), icon: <FileArchive size={14} />, onSelect: () => onAction?.('restore', document) })
  if (document.status === 'TRASHED') items.push({ label: tx("Restore from trash"), icon: <Check size={14} />, onSelect: () => onAction?.('restore-trash', document) })
  if (document.status === 'TRASHED' && canPurge && !document.legalHold) items.push({ label: tx("Delete permanently"), icon: <Trash2 size={14} />, onSelect: () => onAction?.('purge', document), destructive: true })
  if (document.legalHold) items.push({ label: tx("Protected by legal hold"), icon: <ShieldCheck size={14} />, onSelect: () => undefined, disabled: true })
  else if (document.status !== 'TRASHED') items.push({ label: tx("Move to trash"), icon: <Trash2 size={14} />, onSelect: () => onAction?.('trash', document), destructive: true })
  if (document.status !== 'TRASHED') items.push({ label: document.starred ? 'Remove favorite' : 'Add to favorites', icon: <Star size={14} />, onSelect: () => onAction?.(document.starred ? 'unfavorite' : 'favorite', document) })
  return items
}

function DocumentRow({ document, selected, onSelect, canSelect, canPurge = false, onAction }: {
  document: DocumentItem
  selected: boolean
  onSelect: () => void
  canSelect: boolean
  canPurge?: boolean
  onAction?: (action: string, document: DocumentItem) => void
}) {
  const Icon = document.contentType.startsWith('image/') ? FileImage : document.contentType === 'application/pdf' ? FileCheck2 : FileText
  const navigate = useNavigate()
  async function download() {
    try {
      const response = await api.get('/documents/' + document.id + '/content', { responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const anchor = globalThis.document.createElement('a')
      anchor.href = url
      anchor.download = document.name
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) { feedback.error(error, tx("The document could not be opened")) }
  }
  return <tr className={selected ? 'row-selected' : ''}>
    {canSelect && <td className="check-cell"><input type="checkbox" aria-label={'Select ' + document.name} checked={selected} onChange={onSelect} /></td>}
    <td><div className="file-name-cell"><span className={'file-type-icon ' + (document.contentType.startsWith('image/') ? 'image' : document.contentType === 'application/pdf' ? 'pdf' : '')}><Icon size={17} /></span><div className="file-title-wrap"><button className="file-name" onClick={() => navigate('/documents/' + document.id)}>{document.name}</button><small>{document.category || 'General'}{document.version && document.version > 1 ? ' · v' + document.version : ''}</small></div></div></td>
    <td><div className="owner-cell"><span className="owner-avatar">{initials(document.createdBy || 'CV')}</span><span>{document.createdBy || 'You'}</span></div></td>
    <td className="date-cell">{formatDate(document.createdAt, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
    <td className="size-cell">{formatBytes(document.size)}</td>
    <td><StatusBadge status={document.status} /></td>
    <td className="actions-cell"><div className="row-actions"><button className="icon-button row-action" aria-label={'Download ' + document.name} onClick={() => void download()}><ArrowDownToLine size={15} /></button><DropdownMenu label={'Actions for ' + document.name} trigger={<IconButton label={'More actions for ' + document.name} className="row-action"><MoreHorizontal size={17} /></IconButton>} items={documentActions(document, canPurge, onAction)} /></div></td>
  </tr>
}

function DocumentDetailsPage() {
  const confirm = useConfirmation()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const user = useAuth((state) => state.user)
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const documentQuery = useQuery({ queryKey: ['document', id], queryFn: async () => (await api.get<DocumentItem>(`/documents/${id}`)).data, enabled: Boolean(id) })
  const versionQuery = useQuery({ queryKey: ['versions', id], queryFn: async () => (await api.get<VersionItem[]>(`/documents/${id}/versions`)).data, enabled: Boolean(id) })
  const folders = useQuery({ queryKey: ['folders'], queryFn: async () => (await api.get<Page<FolderRecord>>('/folders', { params: { page: 0, size: 100 } })).data })
  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await api.get<{ id: string; name: string }[]>('/categories')).data })
  const document = documentQuery.data
  const metadataForm = useForm<DocumentMetadataValues>({
    resolver: zodResolver(documentMetadataSchema), mode: 'onChange', reValidateMode: 'onChange',
    defaultValues: { name: '', description: '', category: 'General', folderId: '__unfiled__', tags: [] },
  })
  const versionForm = useForm<VersionUploadValues>({
    resolver: zodResolver(versionUploadSchema), mode: 'onChange', reValidateMode: 'onChange',
  })
  const storageSummary = useWorkspaceSummary()
  const remainingBytes = storageSummary.data ? Math.max(0, storageSummary.data.storageLimitBytes - storageSummary.data.storageUsedBytes) : undefined
  const selectedVersionFile = versionForm.watch('file')
  const versionExceedsAvailable = Boolean(selectedVersionFile && remainingBytes !== undefined && selectedVersionFile.size > remainingBytes)
  const metadataSubmission = useRef(false)
  const versionSubmission = useRef(false)
  const initializedDocumentId = useRef('')
  const resetMetadata = metadataForm.reset
  useEffect(() => {
    if (!document || initializedDocumentId.current === document.id) return
    initializedDocumentId.current = document.id
    resetMetadata({ name: document.name, description: document.description || '', category: document.category || 'General', folderId: document.folderId || '__unfiled__', tags: document.tags })
  }, [document, resetMetadata])
  const update = useMutation({ mutationFn: (body: Record<string, unknown>) => api.patch(`/documents/${id}`, body), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['folders'] }); feedback.success(tx("Document details saved")) }, onError: (error) => feedback.error(error, tx("Document details could not be saved")) })
  const lifecycle = useMutation({ mutationFn: (action: string) => api.post(`/documents/${id}/${action}`), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['folders'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success(tx("Document status updated")) }, onError: (error) => feedback.error(error, tx("Document status could not be changed")) })
  const hold = useMutation({ mutationFn: (held: boolean) => api.post(`/documents/${id}/legal-hold`, { held }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); feedback.success(tx("Legal hold updated")) }, onError: (error) => feedback.error(error, tx("Legal hold could not be updated")) })
  const addVersion = useMutation({ mutationFn: (form: FormData) => api.post(`/documents/${id}/versions`, form), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['versions', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success(tx("New version uploaded")); if (fileInput.current) fileInput.current.value = '' }, onError: (error) => feedback.error(error, tx("New version could not be uploaded")) })
  const restoreVersion = useMutation({ mutationFn: (versionNumber: number) => api.post(`/documents/${id}/versions/${versionNumber}/restore`), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['versions', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success(tx("Version restored as the latest version")) }, onError: (error) => feedback.error(error, tx("This version could not be restored")) })
  async function download() { try { const { data } = await api.get(`/documents/${id}/content`, { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = document?.name || 'cloudvault-file'; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, tx("Download failed")) } }
  async function downloadVersion(version: VersionItem) { try { const { data } = await api.get(`/documents/${id}/versions/${version.versionNumber}/content`, { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = version.name; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, tx("This version could not be downloaded")) } }
  async function saveMetadata(values: DocumentMetadataValues) {
    if (metadataSubmission.current || !canEdit) return
    metadataSubmission.current = true
    const selectedFolder = values.folderId === '__unfiled__' ? '' : values.folderId
    const tags = values.tags.map((tag) => tag.trim()).filter(Boolean)
    try {
      await update.mutateAsync({ name: values.name.trim(), description: values.description, category: values.category, folderId: selectedFolder || null, clearFolder: !selectedFolder, tags })
      metadataForm.reset(values)
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        name: { field: 'name', message: 'Enter a file name between 1 and 240 characters.' },
        description: { field: 'description', message: 'Description must be 2,000 characters or fewer.' },
        category: { field: 'category', message: 'Choose a valid category.' },
        folderId: { field: 'folderId', message: 'Choose a valid folder.' },
        tags: { field: 'tags', message: 'Use no more than 20 tags, each 50 characters or fewer.' },
      }, metadataForm.setError)
    } finally { metadataSubmission.current = false }
  }
  async function uploadVersion(values: VersionUploadValues) {
    if (versionSubmission.current) return
    versionSubmission.current = true
    const body = new FormData()
    body.append('file', values.file)
    try {
      await addVersion.mutateAsync(body)
      versionForm.reset()
    } catch (error) {
      applyAllowlistedFieldErrors(error, { file: { field: 'file', message: 'Choose a supported file within the 25 MB limit.' } }, versionForm.setError)
    } finally {
      versionSubmission.current = false
      if (fileInput.current) fileInput.current.value = ''
    }
  }
  async function confirmLifecycleAction(action: 'archive' | 'restore' | 'trash' | 'restore-trash') {
    if (!document || lifecycle.isPending) return
    if (action === 'trash' && document.legalHold) {
      feedback.warning(tx("This document is protected by a legal hold. Release the hold before moving it to trash."))
      return
    }
    const subject = `“${document.name}”`
    const prompt = action === 'trash'
      ? { title: tx("Move to trash?"), description: `Move ${subject} to trash? You can restore it later.`, confirmLabel: tx("Move to trash"), variant: 'danger' as const }
      : action === 'archive'
        ? { title: tx("Archive document?"), description: `Archive ${subject}? You can restore it later.`, confirmLabel: tx("Archive"), variant: 'info' as const }
        : action === 'restore-trash'
          ? { title: tx("Restore document?"), description: `Restore ${subject} from trash? It will return to active documents.`, confirmLabel: tx("Restore"), variant: 'info' as const }
          : { title: tx("Restore document?"), description: `Restore ${subject} from the archive?`, confirmLabel: tx("Restore"), variant: 'info' as const }
    await confirm({ ...prompt, onConfirm: async () => { await lifecycle.mutateAsync(action) } })
  }
  async function confirmLegalHoldChange() {
    if (!document || hold.isPending) return
    const held = !document.legalHold
    await confirm({
      title: held ? 'Apply legal hold?' : 'Remove legal hold?',
      description: held ? `Prevent “${document.name}” from being changed or deleted?` : `Allow “${document.name}” to follow normal retention and deletion rules?`,
      confirmLabel: held ? 'Apply hold' : 'Remove hold',
      variant: held ? 'warning' : 'danger',
      onConfirm: async () => { await hold.mutateAsync(held) },
    })
  }
  async function confirmVersionRestore(version: VersionItem) {
    if (restoreVersion.isPending) return
    await confirm({
      title: `Restore version ${version.versionNumber}?`,
      description: `Make “${version.name}” the current version? The existing version will remain in history.`,
      confirmLabel: tx("Restore version"),
      variant: 'info',
      onConfirm: async () => { await restoreVersion.mutateAsync(version.versionNumber) },
    })
  }
  async function permanentlyDelete() {
    if (!document || !canEdit || user?.role !== 'ADMIN' || document.legalHold) return
    await confirm({
      title: tx("Delete permanently?"),
      description: `Permanently delete “${document.name}”? This action cannot be undone.`,
      confirmLabel: tx("Delete permanently"),
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/documents/${id}/purge`)
          void queryClient.invalidateQueries({ queryKey: ['folders'] })
          void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
          feedback.success(tx("Permanent deletion queued"))
          navigate('/trash')
        } catch (error) {
          feedback.error(error, tx("This document cannot be permanently deleted"))
          throw error
        }
      },
    })
  }
  if (documentQuery.isLoading) return <div className="page-enter"><div className="panel detail-loading"><LoadingState className="loading-state-panel" label={tx("Loading document")} /></div></div>
  if (documentQuery.isError || !document) return <div className="page-enter"><div className="error-panel"><ShieldCheck size={22} /><div><b>{tx("Document not found")}</b><span>{tx("It may have been removed or you may not have access.")}</span></div><Link className="button small" to="/documents">{tx("Back to documents")}</Link></div></div>
  const canEdit = user?.role !== 'VIEWER'
  const protectionAllowed = user?.role === 'ADMIN' || user?.role === 'MANAGER'
  const actionItems: DropdownMenuItem[] = [
    { label: tx("Download"), icon: <ArrowDownToLine size={15} />, onSelect: () => void download() },
    ...(canEdit && document.status === 'ACTIVE' ? [{ label: tx("Archive"), icon: <Archive size={15} />, disabled: lifecycle.isPending, onSelect: () => void confirmLifecycleAction('archive') }] : []),
    ...(canEdit && document.status === 'ARCHIVED' ? [{ label: tx("Restore"), icon: <FileArchive size={15} />, disabled: lifecycle.isPending, onSelect: () => void confirmLifecycleAction('restore') }] : []),
    ...(document.legalHold ? [{ label: tx("Protected by legal hold"), icon: <ShieldCheck size={15} />, disabled: true, onSelect: () => undefined }] : []),
    ...(canEdit && document.status !== 'TRASHED' && !document.legalHold ? [{ label: tx("Move to trash"), icon: <Trash2 size={15} />, disabled: lifecycle.isPending, destructive: true, onSelect: () => void confirmLifecycleAction('trash') }] : []),
    ...(document.status === 'TRASHED' ? [{ label: tx("Restore"), icon: <Check size={15} />, onSelect: () => void confirmLifecycleAction('restore-trash') }] : []),
    ...(document.status === 'TRASHED' && user?.role === 'ADMIN' && !document.legalHold ? [{ label: tx("Delete permanently"), icon: <Trash2 size={15} />, destructive: true, onSelect: () => void permanentlyDelete() }] : []),
  ]
  return <div className="page-enter document-details-page">
    <header className="document-details-header">
      <div className="document-details-heading">
        <nav className="document-detail-breadcrumbs" aria-label={tx("Breadcrumb")}>
          <Link to="/documents">{tx("Documents")}</Link><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{tx("Details")}</span>
        </nav>
        <div className="document-title-row"><h1 title={document.name}>{document.name}</h1><div className="document-details-mobile-actions"><DropdownMenu label={tx("Document actions")} trigger={<IconButton label={tx("Document actions")} className="detail-action-trigger"><MoreHorizontal size={18} /></IconButton>} items={actionItems} /></div></div>
        <div className="document-meta-line"><span>{formatBytes(document.size)}</span><i aria-hidden="true" /><span>{document.contentType}</span><i aria-hidden="true" /><span>{tx("Version")}{" "}{document.version ?? 1}</span><i aria-hidden="true" /><StatusBadge status={document.status} /></div>
      </div>
      <div className="detail-actions detail-actions-desktop">
        <button className="button secondary" onClick={() => void download()}><ArrowDownToLine size={15} />{" "}{tx("Download")}</button>
        {canEdit && document.status === 'ACTIVE' && <button className="button secondary" disabled={lifecycle.isPending} onClick={() => void confirmLifecycleAction('archive')}><Archive size={15} />{" "}{tx("Archive")}</button>}
        {canEdit && document.status === 'ARCHIVED' && <button className="button secondary" disabled={lifecycle.isPending} onClick={() => void confirmLifecycleAction('restore')}><FileArchive size={15} />{" "}{tx("Restore")}</button>}
        {canEdit && document.status !== 'TRASHED' && !document.legalHold && <button className="button danger-button" disabled={lifecycle.isPending} onClick={() => void confirmLifecycleAction('trash')}><Trash2 size={15} />{" "}{tx("Move to trash")}</button>}
        {document.legalHold && <span className="detail-legal-hold-note" role="note" title={tx("This document is protected by a legal hold. Release the hold before moving it to trash.")}><ShieldCheck size={15} />{tx("Protected by legal hold")}</span>}
        {document.status === 'TRASHED' && <button className="button secondary" onClick={() => void confirmLifecycleAction('restore-trash')}><Check size={15} />{" "}{tx("Restore")}</button>}
        {document.status === 'TRASHED' && user?.role === 'ADMIN' && !document.legalHold && <button className="button danger-button" onClick={() => void permanentlyDelete()}><Trash2 size={15} />{" "}{tx("Delete permanently")}</button>}
      </div>
    </header>
    <div className="document-detail-layout">
      <DocumentPreview key={`${document.id}:${document.version ?? 1}`} document={document} onDownload={() => void download()} />
      <aside className="detail-side">
        <FormProvider {...metadataForm}><form className="panel detail-form" noValidate onSubmit={metadataForm.handleSubmit(saveMetadata)}>
          <div className="detail-card-heading"><span className="eyebrow">{tx("Metadata")}</span><h2>{tx("File information")}</h2><p>{tx("Update the file name, description and organization.")}</p></div>
          <FormField name="name" label={tx("File name")}>{({ id: fieldId, invalid, describedBy }) => <Input id={fieldId} {...metadataForm.register('name')} maxLength={240} required disabled={!canEdit} aria-invalid={invalid || undefined} aria-describedby={describedBy} />}</FormField>
          <FormField name="description" label={tx("Description")}>{({ id: fieldId, invalid, describedBy }) => <textarea id={fieldId} {...metadataForm.register('description')} maxLength={2000} rows={3} disabled={!canEdit} aria-invalid={invalid || undefined} aria-describedby={describedBy} />}</FormField>
          <FormField name="category" label={tx("Category")}>{({ id: fieldId, invalid, describedBy }) => <Controller control={metadataForm.control} name="category" render={({ field }) => <Select id={fieldId} name={field.name} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} disabled={!canEdit} required aria-invalid={invalid || undefined} aria-describedby={describedBy} options={[...(document.category && !categories.data?.some((value) => value.name === document.category) ? [{ value: document.category, label: document.category }] : []), ...(categories.data ?? []).map((value) => ({ value: value.name, label: value.name }))]} />} />}</FormField>
          <FormField name="folderId" label={tx("Folder")}>{({ id: fieldId, invalid, describedBy }) => <Controller control={metadataForm.control} name="folderId" render={({ field }) => <Select id={fieldId} name={field.name} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} disabled={!canEdit} aria-invalid={invalid || undefined} aria-describedby={describedBy} options={[{ value: '__unfiled__', label: tx("Unfiled") }, ...(folders.data?.items ?? []).map((folder) => ({ value: folder.id, label: folder.name }))]} />} />}</FormField>
          <FormField name="tags" label={tx("Tags")} description={tx("Press Enter or comma to add a tag. Up to 20 tags, 50 characters each.")}>{({ id: fieldId, invalid, describedBy }) => <Controller control={metadataForm.control} name="tags" render={({ field }) => <TagInput id={fieldId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} disabled={!canEdit} invalid={invalid} describedBy={describedBy} />} />}</FormField>
          {canEdit && <div className="detail-form-footer"><Button type="submit" disabled={!metadataForm.formState.isValid || !metadataForm.formState.isDirty || update.isPending || metadataForm.formState.isSubmitting} loading={update.isPending || metadataForm.formState.isSubmitting} loadingLabel="Saving details">{tx("Save details")}</Button></div>}
        </form></FormProvider>
        <section className="panel document-facts-panel">
          <div className="detail-card-heading"><span className="eyebrow">{tx("File record")}</span><h2>{tx("Document details")}</h2></div>
          <dl className="document-facts-grid">
            <div><dt>{tx("Uploaded by")}</dt><dd>{document.createdBy || '—'}</dd></div>
            <div><dt>{tx("Created")}</dt><dd>{formatDateTime(document.createdAt)}</dd></div>
            <div><dt>{tx("Last modified")}</dt><dd>{formatDateTime(document.updatedAt || document.createdAt)}</dd></div>
            <div><dt>{tx("File size")}</dt><dd>{formatBytes(document.size)}</dd></div>
            <div><dt>{tx("MIME type")}</dt><dd title={document.contentType}>{document.contentType}</dd></div>
            <div><dt>{tx("Current version")}</dt><dd>{document.version ?? 1}</dd></div>
            <div><dt>{tx("Status")}</dt><dd><StatusBadge status={document.status} /></dd></div>
            {document.retentionUntil && <div><dt>{tx("Retention until")}</dt><dd>{formatDate(document.retentionUntil)}</dd></div>}
          </dl>
        </section>
        <section className="panel protection-panel">
          <div className="detail-card-heading"><span className="eyebrow">{tx("Protection")}</span><h2>{tx("Legal hold")}</h2><p>{document.legalHold ? tx("This document is protected from normal retention and deletion.") : tx("A legal hold prevents changes and deletion while an investigation or legal matter is active.")}</p></div>
          <div className="protection-status"><ShieldCheck size={17} /><span>{document.legalHold ? tx("Legal hold applied") : tx("No legal hold")}</span></div>
          {protectionAllowed && <button type="button" className={`button ${document.legalHold ? 'secondary' : 'primary'}`} disabled={hold.isPending} onClick={() => void confirmLegalHoldChange()}>{hold.isPending ? 'Updating…' : document.legalHold ? tx("Release legal hold") : tx("Apply legal hold")}</button>}
        </section>
        <section className="panel version-panel">
          <div className="detail-card-heading"><span className="eyebrow">{tx("History")}</span><h2>{tx("Version history")}</h2><p>{tx("Earlier versions remain available for audit and recovery.")}</p></div>
          {canEdit && document.status !== 'TRASHED' && <FormProvider {...versionForm}><form className="version-upload-form" noValidate onSubmit={versionForm.handleSubmit(uploadVersion)}>
            <FormField name="file" label={tx("Upload a new version")} description={tx("PDF, images, text and Office documents · up to 25 MB.")}>{({ id: fieldId, invalid, describedBy }) => <Controller control={versionForm.control} name="file" render={({ field }) => <div className="version-upload-controls">
              <input ref={(element) => { field.ref(element); fileInput.current = element }} id={fieldId} className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.md,.csv,.log,.docx,.xlsx,.pptx" required disabled={addVersion.isPending} aria-invalid={invalid || undefined} aria-describedby={describedBy} onBlur={field.onBlur} onChange={(event) => { const file = event.target.files?.[0]; if (file) { versionForm.clearErrors('file'); field.onChange(file) } event.target.value = '' }} />
              <Button type="button" variant="secondary" disabled={addVersion.isPending} onClick={() => fileInput.current?.click()}>{tx("Choose file")}</Button>
              <span className="version-selected-file">{field.value?.name ?? tx("No file selected")}</span>
            </div>} />}</FormField>
            {versionExceedsAvailable && <p className="cv-form-advisory" role="status">{tx("This file exceeds the last reported available storage. You can still try; the server will check the current quota.")}</p>}
            <Button type="submit" disabled={!versionForm.formState.isValid || addVersion.isPending || versionForm.formState.isSubmitting} loading={addVersion.isPending || versionForm.formState.isSubmitting} loadingLabel="Uploading version">{tx("Upload new version")}</Button>
          </form></FormProvider>}
          {versionQuery.isError ? <div className="detail-inline-state" role="alert"><span>{tx("Version history could not be loaded.")}</span><button type="button" className="text-link" onClick={() => void versionQuery.refetch()}>{tx("Retry")}</button></div> : versionQuery.isLoading ? <div className="detail-version-loading"><LoadingState label={tx("Loading versions")} size={18} /></div> : <ol className="version-list">{versionQuery.data?.map((version) => <li key={version.id}><span className="version-number">v{version.versionNumber}</span><span><b>{version.name}</b><small>{version.createdBy} · {formatDateTime(version.createdAt)}</small></span><span>{formatBytes(version.size)}</span><button className="icon-button bordered" aria-label={tx('Download version {{version}}', { version: version.versionNumber })} onClick={() => void downloadVersion(version)}><ArrowDownToLine size={14} /></button>{canEdit && document.status !== 'TRASHED' && version.versionNumber !== document.version && <button className="button small" disabled={restoreVersion.isPending} onClick={() => void confirmVersionRestore(version)}>{tx("Restore")}</button>}</li>)}{!versionQuery.data?.length && <li>{tx("No earlier versions.")}</li>}</ol>}
        </section>
      </aside>
    </div>
  </div>
}

function FoldersPage() {
  const [creating, setCreating] = useState(false)
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['folders'],
    queryFn: async () => (await api.get<Page<FolderRecord>>('/folders')).data,
    placeholderData: (previous) => previous,
  })
  function refreshFolders() { void queryClient.invalidateQueries({ queryKey: ['folders'] }) }
  return <div className="page-enter">
    <div className="page-heading"><div><span className="eyebrow">{tx("Workspace organization")}</span><h1>{tx("Folders")}</h1><p>{tx("Keep related files together.")}</p></div><button className="button primary" onClick={() => setCreating(true)}><FolderPlus size={16} />{" "}{tx("New folder")}</button></div>
    <FolderCreateDialog open={creating} onOpenChange={setCreating} />
    {query.isError ? <div className="error-panel"><span>{tx("Folders could not be loaded.")}</span><button className="button small" onClick={() => void query.refetch()}>{tx("Retry")}</button></div>
      : query.isFetching ? <div className="folder-grid"><LoadingState className="loading-state-grid" label={tx("Loading folders")} /></div>
        : query.data?.items.length ? <div className="folder-grid">{query.data.items.map((folder) => <FolderCard key={folder.id} folder={folder} onChanged={refreshFolders} />)}</div>
          : <EmptyState icon={Folder} title={tx("No folders yet")} description={tx("Create a folder to organize your documents.")} />}
  </div>
}

function FolderCard({ folder, onChanged }: { folder: FolderRecord; onChanged: () => void }) {
  const confirm = useConfirmation()
  const user = useAuth((state) => state.user)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const renaming = useRef(false)
  const form = useForm<RenameFolderValues>({
    resolver: zodResolver(renameFolderSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: { name: folder.name },
  })
  const resetRename = form.reset
  useEffect(() => {
    if (!editing) resetRename({ name: folder.name })
  }, [editing, folder.name, resetRename])
  const canDelete = user?.role === 'ADMIN' || user?.role === 'MANAGER'

  async function rename(values: RenameFolderValues) {
    if (renaming.current || busy) return
    if (values.name.trim() === folder.name) { setEditing(false); return }
    renaming.current = true
    setBusy(true)
    try {
      await api.patch('/folders/' + folder.id, { name: values.name })
      setEditing(false)
      onChanged()
      form.reset(values)
      feedback.success(tx("Folder renamed"))
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        name: {
          field: 'name',
          message: 'Enter a folder name between 1 and 140 characters.',
          alternateMessages: { 'A folder with that name already exists here.': 'A folder with this name already exists in that location.' },
        },
      }, form.setError)
      feedback.error(error, tx("Folder could not be renamed"))
    } finally { renaming.current = false; setBusy(false) }
  }

  async function remove() {
    await confirm({
      title: tx("Delete folder?"),
      description: `Delete “${folder.name}”? The folder must be empty first.`,
      confirmLabel: tx("Delete folder"),
      variant: 'danger',
      onConfirm: async () => {
        setBusy(true)
        try {
          await api.delete('/folders/' + folder.id)
          onChanged()
          feedback.success(tx("Folder deleted"))
        } catch (error) {
          feedback.error(error, tx("Folder could not be deleted"))
          throw error
        } finally {
          setBusy(false)
        }
      },
    })
  }

  const actions: DropdownMenuItem[] = [{ label: tx("Rename"), icon: <FileText size={14} />, onSelect: () => { form.reset({ name: folder.name }); setEditing(true) } }]
  if (canDelete) actions.push({ label: tx("Delete folder"), icon: <Trash2 size={14} />, onSelect: () => void remove(), destructive: true })

  return <article className="folder-card">
    <Link to={'/documents?folderId=' + folder.id} className="folder-card-open"><span className="folder-card-icon"><Folder size={20} /></span><span className="folder-name">{folder.name}</span><span className="folder-count">{folder.documentCount}{" "}{tx("files")}</span></Link>
    <DropdownMenu label={'Actions for ' + folder.name} trigger={<IconButton label={'Folder actions for ' + folder.name} className="folder-more-button" disabled={busy}><MoreHorizontal size={17} /></IconButton>} items={actions} />
    <Dialog open={editing} onOpenChange={(nextOpen) => { if (!busy) setEditing(nextOpen) }} preventClose={busy} title={tx("Rename folder")} description={tx("Choose a clear name for this folder.")} size="sm">
      <FormProvider {...form}><form className="cv-dialog-form" noValidate onSubmit={form.handleSubmit(rename)}><FormField name="name" label={tx("Folder name")}>{({ id, invalid, describedBy }) => <Input id={id} {...form.register('name')} aria-invalid={invalid || undefined} aria-describedby={describedBy} autoFocus required maxLength={140} />}</FormField><footer className="cv-dialog__footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => setEditing(false)}>{tx("Cancel")}</Button><Button type="submit" loading={busy || form.formState.isSubmitting} loadingLabel="Saving changes" disabled={!form.formState.isValid || !form.formState.isDirty || busy}>{tx("Save changes")}</Button></footer></form></FormProvider>
    </Dialog>
  </article>
}

function NotificationsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['notifications', 'page'], queryFn: async () => (await api.get<NotificationPage>('/notifications', { params: { page: 0, size: 50 } })).data })
  const mark = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }), onError: (error) => feedback.error(error, tx("Notification could not be updated")) })
  const markAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['notifications'] }); feedback.success(tx("Notifications marked as read")) }, onError: (error) => feedback.error(error, tx("Notifications could not be updated")) })
  const notifications = query.data?.page.items ?? []
  return <div className="page-enter">
    <div className="page-heading"><div><span className="eyebrow">{tx("Workspace updates")}</span><h1>{tx("Notifications")}</h1><p>{tx("Updates about files and workspace activity.")}</p></div><button className="button secondary" disabled={!query.data?.unreadCount || markAll.isPending} onClick={() => markAll.mutate()}><Check size={15} />{" "}{tx("Mark all read")}</button></div>
    {query.isError ? <section className="panel notification-list-panel"><div className="table-state">{tx("Notifications could not be loaded.")}</div></section>
      : query.isFetching ? <section className="panel notification-list-panel"><div className="table-state"><LoadingState className="loading-state-table" label={tx("Loading notifications")} /></div></section>
        : notifications.length ? <section className="panel notification-list-panel">{notifications.map((item) => <article className={`notification-row ${item.read ? '' : 'unread'}`} key={item.id}><span className="notification-row-icon"><Bell size={16} /></span><div><b>{tx(item.title)}</b><p>{tx(item.body)}</p><time>{formatDateTime(item.createdAt)}</time></div>{!item.read && <button className="button small" disabled={mark.isPending} onClick={() => mark.mutate(item.id)}>{tx("Mark read")}</button>}</article>)}</section>
          : <EmptyState icon={Bell} title={tx("No notifications")} description={tx("You're all caught up.")} />}
  </div>
}

function RetentionPage() {
  const queryClient = useQueryClient()
  const policies = useQuery({ queryKey: ['retention'], queryFn: async () => (await api.get<Page<{ id: string; category: string; retentionDays: number; enabled: boolean; updatedAt: string }>>('/retention', { params: { page: 0, size: 100 } })).data })
  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await api.get<{ id: string; name: string }[]>('/categories')).data })
  const save = useMutation({ mutationFn: ({ category, retentionDays, enabled }: { category: string; retentionDays: number; enabled: boolean }) => api.put(`/retention/${encodeURIComponent(category)}`, { retentionDays, enabled }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['retention'] }); feedback.success(tx("Retention policy saved")) }, onError: (error) => feedback.error(error, tx("Retention policy could not be saved")) })
  return <div className="page-enter retention-page"><div className="page-heading"><div><span className="eyebrow">{tx("Document lifecycle")}</span><h1>{tx("Retention policies")}</h1><p>{tx("Automatically archive active files after their category’s retention period.")}</p></div></div>{policies.isError || categories.isError ? <div className="error-panel"><ShieldCheck size={20} /><div><b>{tx("Retention settings unavailable")}</b><span>{tx("Check your administrator access and API connection.")}</span></div></div> : <div className="retention-grid">{categories.isLoading || policies.isLoading ? <LoadingState className="loading-state-grid" label={tx("Loading retention policies")} /> : (categories.data ?? []).map((category) => { const existing = policies.data?.items.find((policy) => policy.category === category.name); return <RetentionEditor key={`${category.id}-${existing?.updatedAt || 'new'}`} category={category.name} existing={existing} busy={save.isPending} onSave={async (value) => { await save.mutateAsync({ category: category.name, ...value }) }} /> })}</div>}</div>
}

function RetentionEditor({ category, existing, busy, onSave }: { category: string; existing?: { retentionDays: number; enabled: boolean }; busy: boolean; onSave: (value: { retentionDays: number; enabled: boolean }) => Promise<void> }) {
  const form = useForm<RetentionValues>({
    resolver: zodResolver(retentionSchema), mode: 'onChange', reValidateMode: 'onChange',
    defaultValues: { days: existing?.retentionDays ?? 365, enabled: existing?.enabled ?? false },
  })
  const saving = useRef(false)
  async function submit(values: RetentionValues) {
    if (saving.current || busy) return
    saving.current = true
    try {
      await onSave({ retentionDays: values.days, enabled: values.enabled })
      form.reset(values)
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        retentionDays: { field: 'days', message: 'Retention must be between 1 and 36,500 days.' },
        enabled: { field: 'enabled', message: 'Choose whether automatic archiving is enabled.' },
      }, form.setError)
    } finally { saving.current = false }
  }
  return <FormProvider {...form}><form className="panel retention-card" noValidate onSubmit={form.handleSubmit(submit)}>
    <div className="retention-card-header"><div className="retention-icon"><Clock3 size={18} /></div><div className="retention-title"><h2>{category}</h2></div></div>
    <FormField name="days" label={tx("Archive after")} className="retention-field">{({ id, invalid, describedBy }) => <span className="retention-input-row"><Input id={id} {...form.register('days', { valueAsNumber: true })} className="retention-days-input" type="number" min={1} max={36500} required aria-invalid={invalid || undefined} aria-describedby={describedBy} /><span>{tx("days")}</span></span>}</FormField>
    <label className="switch-label"><input {...form.register('enabled')} type="checkbox" /><span>{tx("Enable automatic archiving")}</span></label>
    <div className="retention-card-footer"><Button type="submit" variant="secondary" className="retention-save-button" disabled={busy || !form.formState.isValid || !form.formState.isDirty || form.formState.isSubmitting} loading={busy || form.formState.isSubmitting} loadingLabel="Saving policy"><Check size={14} />{" "}{tx("Save policy")}</Button></div>
  </form></FormProvider>
}

function ActivityPage() {
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(0)
  const query = useQuery({ queryKey: ['audit', search, action, page], queryFn: async () => (await api.get<Page<{ id: string; actorName: string; action: string; entityType: string; entityName?: string; outcome: string; createdAt: string }>>('/audit', { params: { q: search || undefined, action: action || undefined, page, size: 25 } })).data })
  async function exportCsv() { try { const { data } = await api.get('/audit/export', { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = 'cloudvault-audit.csv'; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, tx("Audit export failed")) } }
  return <div className="page-enter"><div className="page-heading"><div><span className="eyebrow">{tx("Security & compliance")}</span><h1>{tx("Audit trail")}</h1><p>{tx("A record of important events across your workspace.")}</p></div><button className="button secondary" onClick={() => void exportCsv()}><ArrowDownToLine size={15} />{" "}{tx("Export all CSV")}</button></div><section className="panel document-panel"><div className="panel-heading table-title"><div><h2>{tx("Recent activity")}</h2><p>{tx("Events are scoped to your organization.")}</p></div></div><div className="user-filters"><input aria-label={tx("Search activity")} placeholder={tx("Search actor or record")} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} /><input aria-label={tx("Filter event type")} placeholder={tx("Exact event type")} value={action} onChange={(event) => { setAction(event.target.value.toUpperCase()); setPage(0) }} /><button className="button small" onClick={() => { setSearch(''); setAction(''); setPage(0) }}>{tx("Clear filters")}</button></div>{query.isError ? <div className="table-state">{tx("Audit records could not be loaded. Admin access may be required.")}</div> : <div className="table-scroll"><table className="document-table"><thead><tr><th>{tx('ACTOR')}</th><th>{tx('EVENT')}</th><th>{tx('RECORD')}</th><th>{tx('RESULT')}</th><th>{tx('TIME')}</th></tr></thead><tbody>{query.isLoading ? <tr className="loading-row"><td colSpan={5}><LoadingState label={tx("Loading records")} /></td></tr> : query.data?.items.map((record) => <tr key={record.id}><td>{record.actorName}</td><td><span className="event-name">{formatAuditAction(record.action)}</span></td><td>{record.entityName || record.entityType || '—'}</td><td><StatusBadge status={record.outcome === 'SUCCESS' ? 'completed' : 'failed'}>{record.outcome}</StatusBadge></td><td>{formatDateTime(record.createdAt)}</td></tr>)}</tbody></table></div>}<div className="pagination"><span>{tx("Page")}{" "}{formatNumber(page + 1)} · {formatCount(query.data?.total ?? 0, 'event', 'events')}</span><div><button className="button small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={14} />{" "}{tx("Previous")}</button><button className="button small" disabled={(page + 1) * 25 >= (query.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>{tx("Next")}{" "}<ChevronRight size={14} /></button></div></div></section></div>
}

function RequireRoles({ roles, children }: { roles: string[]; children: ReactNode }) { const user = useAuth((state) => state.user); return user && roles.includes(user.role) ? children : <UnauthorizedPage /> }
function UnauthorizedPage() { return <div className="empty-state full-page"><span className="empty-icon"><ShieldCheck size={22} /></span><h3>{tx("Access restricted")}</h3><p>{tx("Your workspace role does not have permission to view this page.")}</p><Link className="button primary" to="/dashboard">{tx("Return to overview")}</Link></div> }
function NotFound() { return <div className="empty-state full-page"><span className="empty-icon"><FileText size={22} /></span><h3>{tx("Page not found")}</h3><p>{tx("The link may be outdated or you may not have access.")}</p><Link className="button primary" to="/dashboard">{tx("Go to overview")}</Link></div> }

