import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArrowDownToLine, Bell, BriefcaseBusiness, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Cloud, Command, Copy, FileArchive, FileCheck2, FileImage, FileText, Folder, FolderPlus, HardDrive, Home, LayoutGrid, ListFilter, MoreHorizontal, PanelLeftClose, Search, Settings, ShieldCheck, Star, Trash2, Upload, Users, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { api, formatBytes, initials, type AuthResponse, type Dashboard, type DocumentItem, type Folder as FolderRecord, type NotificationPage, type Page, type VersionItem, type WorkspaceSettings, type WorkspaceSummary } from './api'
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
import { UploadFilesDialog } from './ui/UploadFilesDialog'
import { IconButton } from './ui/IconButton'
import { Button } from './ui/Button'
import { UsersPage } from './UsersPage'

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
]
const DashboardCharts = lazy(() => import('./DashboardCharts'))

function useWorkspaceSummary() {
  return useQuery({
    queryKey: ['workspace-summary'],
    queryFn: async () => (await api.get<WorkspaceSummary>('/workspace/summary')).data,
    staleTime: 60_000,
  })
}

function exclusiveDateEnd(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString()
}

export default function AuthenticatedApp() {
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
      <Route path="profile" element={<SettingsPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes></ConfirmationProvider>
}

function Workspace({ onLogout }: { onLogout: () => void }) {
  const queryClient = useQueryClient()
  const user = useAuth((state) => state.user)
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const current = navItems.find((item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`))
  const workspaceSummary = useWorkspaceSummary()
  const notifications = useQuery({ queryKey: ['notifications', 'header'], queryFn: async () => (await api.get<NotificationPage>('/notifications', { params: { page: 0, size: 8 } })).data, enabled: notificationsOpen })
  const notificationRead = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }) })
  const notificationsReadAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }) })
  useEffect(() => {
    if (!workspaceSummary.data?.theme) return
    const theme = workspaceSummary.data.theme.toLowerCase()
    globalThis.document.documentElement.dataset.theme = theme
    try { localStorage.setItem('cloudvault-theme', theme) } catch { /* Theme still applies for this session. */ }
  }, [workspaceSummary.data?.theme])
  useEffect(() => {
    function onKey(event: KeyboardEvent) { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 40) } }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [])
  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link className="brand" to="/dashboard" aria-label="CloudVault dashboard"><img className="brand-logo" src="/cloudvault-logo.png" alt="CloudVault" /><span className="brand-mark brand-mark-compact" aria-hidden="true"><Cloud size={21} strokeWidth={2.2} /></span></Link>
      <div className="workspace-switch" aria-label="Current workspace"><span className="workspace-avatar">{initials(user?.organizationName || 'CV')}</span><span className="workspace-meta"><b>{user?.organizationName || 'My workspace'}</b><small>Team workspace</small></span></div>
      <nav className="side-nav" aria-label="Main navigation">
        {['Workspace', 'Lifecycle', 'Administration'].map((group) => <div className="nav-group" key={group}><p className="nav-caption">{group}</p>{navItems.filter((item) => item.group === group).map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'Trash' && (workspaceSummary.data?.trashCount ?? 0) > 0 && <span className="nav-count">{workspaceSummary.data?.trashCount}</span>}</NavLink>)}</div>)}
      </nav>
      <div className="storage-card"><div className="storage-heading"><span><HardDrive size={15} /> Storage</span><span className="storage-percent">{workspaceSummary.data ? `${Math.min(100, Math.round(workspaceSummary.data.storageUsedBytes / Math.max(1, workspaceSummary.data.storageLimitBytes) * 100))}%` : '—'}</span></div><div className="storage-track"><i style={{ width: `${workspaceSummary.data ? Math.min(100, Math.round(workspaceSummary.data.storageUsedBytes / Math.max(1, workspaceSummary.data.storageLimitBytes) * 100)) : 0}%` }} /></div><p>{workspaceSummary.data ? `${formatBytes(workspaceSummary.data.storageUsedBytes)} of ${formatBytes(workspaceSummary.data.storageLimitBytes)} used` : workspaceSummary.isLoading ? null : 'Storage status unavailable'}</p><Link to="/settings#workspace" className="storage-link" onClick={() => setMobileOpen(false)}>Manage storage <ChevronRight size={13} /></Link></div>
      <div className="sidebar-bottom">{import.meta.env.DEV && <a className="nav-link" href="/q/swagger-ui/" target="_blank" rel="noreferrer"><CircleHelp size={17} /><span>API documentation</span></a>}<button className="nav-link" onClick={() => setCollapsed((value) => !value)}><PanelLeftClose size={17} /><span>Collapse sidebar</span></button></div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <section className="main-column">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><LayoutGrid size={18} /></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{current?.label || 'CloudVault'}</strong></div><div className="topbar-actions"><button className="global-search" aria-label="Search files and folders" onClick={() => setSearchOpen(true)}><Search size={16} /><span>Search files and folders</span><kbd><Command size={11} /> K</kbd></button><div className="popover-wrap"><button className="icon-button notification-button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((value) => !value)}><Bell size={17} />{(notifications.data?.unreadCount ?? 0) > 0 && <i />}</button>{notificationsOpen && <div className="header-popover notification-popover"><div className="popover-heading"><b>Notifications</b><button disabled={!notifications.data?.unreadCount || notificationsReadAll.isPending} onClick={() => notificationsReadAll.mutate()}>Mark all read</button></div>{notifications.isLoading ? null : notifications.isError ? <p className="popover-empty">Notifications could not be loaded.</p> : notifications.data?.page.items.length ? notifications.data.page.items.map((item) => <button className={`notification-item ${item.read ? '' : 'unread'}`} key={item.id} onClick={() => { if (!item.read) notificationRead.mutate(item.id) }}><span className="notification-dot" /><span><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.createdAt).toLocaleString()}</time></span></button>) : <p className="popover-empty">You’re all caught up.</p>}</div>}</div><div className="topbar-divider" /><div className="popover-wrap"><button className="profile-button" aria-label="Account menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((value) => !value)}><span className="avatar">{initials(user?.name || 'CV')}</span><span className="profile-text"><b>{user?.name || 'CloudVault user'}</b><small>{user?.role || 'Member'}</small></span><ChevronDown size={14} /></button>{profileOpen && <div className="header-popover profile-popover"><div className="profile-popover-user"><span className="avatar">{initials(user?.name || 'CV')}</span><span><b>{user?.name}</b><small>{user?.email}</small></span></div><Link to="/settings" onClick={() => setProfileOpen(false)}><Users size={15} /> Profile & settings</Link><button onClick={() => { setProfileOpen(false); onLogout() }}><X size={15} /> Sign out</button></div>}</div></div></header>
      <main className="page-content"><PageLoadingBoundary><Outlet /></PageLoadingBoundary></main>
      <footer className="app-footer"><span>CloudVault <b>·</b> Private workspace</span><span>Secure document management</span></footer>
    </section>
    <AnimatePresence>{searchOpen && <motion.div className="modal-backdrop command-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false) }}><motion.div className="command-modal" initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}><div className="command-input"><Search size={19} /><input ref={searchRef} placeholder="Search your workspace…" onKeyDown={(event) => { if (event.key === 'Enter') { const value = event.currentTarget.value; setSearchOpen(false); window.location.href = `/documents?q=${encodeURIComponent(value)}` } if (event.key === 'Escape') setSearchOpen(false) }} /><kbd>ESC</kbd></div><p className="command-label">QUICK NAVIGATION</p>{navItems.slice(0, 7).map(({ label, path, icon: Icon }) => <Link key={path} to={path} className="command-item" onClick={() => setSearchOpen(false)}><Icon size={16} />{label}<ChevronRight size={14} /></Link>)}</motion.div></motion.div>}</AnimatePresence>
  </div>
}

function DashboardPage() {
  const [months, setMonths] = useState(6)
  const user = useAuth((state) => state.user)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['dashboard', months], queryFn: async () => (await api.get<Dashboard>('/dashboard', { params: { months } })).data })
  const activity = useQuery({ queryKey: ['dashboard-activity'], queryFn: async () => (await api.get<Page<{ id: string; actorName: string; action: string; entityType: string; entityName?: string; outcome: string; createdAt: string }>>('/audit', { params: { page: 0, size: 5 } })).data, enabled: user?.role === 'ADMIN' || user?.role === 'MANAGER' })
  const stats = [
    { title: 'All documents', value: data?.totalDocuments ?? 0, note: `${data?.activeDocuments ?? 0} active`, icon: FileText, tint: 'blue' },
    { title: 'Archived', value: data?.archivedDocuments ?? 0, icon: FileArchive, tint: 'violet' },
    { title: 'Storage used', value: formatBytes(data?.storageUsedBytes ?? 0), note: `of ${formatBytes(data?.storageLimitBytes ?? 1_073_741_824)} available`, icon: HardDrive, tint: 'green' },
    { title: 'Team members', value: data?.totalUsers ?? 0, icon: Users, tint: 'amber' },
  ]
  return <div className="page-enter"><div className="page-heading"><div><h1>Overview</h1></div><Link className="button primary" to="/documents?upload=1"><Upload size={16} /> Upload files</Link></div>
    {isError ? <div className="error-panel"><ShieldCheck size={22} /><div><b>Couldn’t load the workspace data</b><span>Check that the CloudVault API and database are running.</span></div><button className="button small" onClick={() => void refetch()}>Try again</button></div> : <>
    <div className="stat-grid">{stats.map(({ title, value, note, icon: Icon, tint }, index) => <motion.article className="stat-card" key={title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .055 }}><div className="stat-top"><span>{title}</span><span className={`stat-icon ${tint}`}><Icon size={17} /></span></div><strong>{isLoading ? <LoadingState label="Loading statistics" size={16} /> : value}</strong>{!isLoading && note && <small>{note}</small>}</motion.article>)}</div>
    <Suspense fallback={<div className="dashboard-grid"><section className="panel chart-panel"><LoadingState className="loading-state-chart-content" label="Loading chart" /></section><section className="panel breakdown-panel"><LoadingState className="loading-state-chart-content" label="Loading chart" /></section></div>}><DashboardCharts data={data} loading={isLoading} months={months} onMonthsChange={setMonths} /></Suspense>
    <div className="dashboard-lower-grid"><section className="panel file-types-panel"><div className="panel-heading"><div><h2>Files by type</h2></div></div>{isLoading ? <LoadingState className="loading-state-content" label="Loading file types" /> : data?.fileTypeCounts.length ? <div className="file-type-list">{data.fileTypeCounts.map((item) => <div key={item.name}><span>{item.name.split('/').at(-1)?.toUpperCase() || item.name}</span><b>{item.count}</b></div>)}</div> : <p className="empty-inline">File types appear as documents are uploaded.</p>}</section><section className="panel recent-panel"><div className="panel-heading"><div><h2>Recently added</h2></div><Link to="/recent" className="text-link">View all <ChevronRight size={14} /></Link></div><DocumentTable documents={data?.recentDocuments ?? []} loading={isLoading} compact /></section></div>
    {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && <section className="panel activity-preview"><div className="panel-heading"><div><h2>Recent activity</h2></div><Link to="/activity" className="text-link">Full audit trail <ChevronRight size={14} /></Link></div>{activity.isLoading ? <LoadingState className="loading-state-content" label="Loading activity" /> : activity.isError ? <p className="empty-inline">Audit activity could not be loaded.</p> : activity.data?.items.length ? activity.data.items.map((event) => <div className="activity-preview-row" key={event.id}><span className="event-mark"><ShieldCheck size={15} /></span><span><b>{event.action.replaceAll('_', ' ').toLowerCase()}</b><small>{event.actorName} · {event.entityName || event.entityType}</small></span><time>{new Date(event.createdAt).toLocaleString()}</time></div>) : <p className="empty-inline">Workspace activity will appear here.</p>}</section>}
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
  const queryClient = useQueryClient()
  const currentUser = useAuth((state) => state.user)
  const canPurge = currentUser?.role === 'ADMIN'
  const collectionConfig = {
    all: { title: 'All documents', description: 'A secure, searchable home for your business files.', upload: true, createFolder: true, statusFilter: true },
    favorites: { title: 'Favorites', description: 'Your starred documents, ready to find again.', upload: false, createFolder: false, statusFilter: false },
    recent: { title: 'Recent documents', description: 'Documents you opened or updated recently.', upload: false, createFolder: false, statusFilter: false },
    archive: { title: 'Archive', description: 'Browse documents preserved for long-term reference.', upload: false, createFolder: false, statusFilter: false },
    trash: { title: 'Trash', description: 'Restore deleted files or permanently remove them.', upload: false, createFolder: false, statusFilter: false },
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
  const mutation = useMutation({
    mutationFn: async ({ action, ids }: { action: string; ids: string[] }) => api.post('/documents/bulk/' + action, ids),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      setSelected([])
      feedback.success('Documents updated')
    },
    onError: (error) => feedback.error(error, 'Could not update the documents'),
  })

  async function runAction(action: string, documents: DocumentItem[]) {
    if (!documents.length) return
    if (action === 'purge') {
      const document = documents[0]
      if (!document || !canPurge || document.legalHold) return
      const accepted = await confirm({
        title: 'Permanently delete this document?',
        description: 'This permanently removes “' + document.name + '”. This action cannot be undone.',
        confirmLabel: 'Delete permanently',
        destructive: true,
      })
      if (!accepted) return
      try {
        await api.delete('/documents/' + document.id + '/purge')
        void queryClient.invalidateQueries({ queryKey: ['documents'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
        setSelected([])
        feedback.success('Document permanently deleted')
      } catch (error) {
        feedback.error(error, 'Document could not be permanently deleted')
      }
      return
    }
    if (action === 'copy') {
      const document = documents[0]
      if (!document) return
      try {
        await api.post('/documents/' + document.id + '/copy', { name: 'Copy of ' + document.name, folderId: document.folderId || null })
        void queryClient.invalidateQueries({ queryKey: ['documents'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
        feedback.success('Document copied')
      } catch (error) {
        feedback.error(error, 'Document could not be copied')
      }
      return
    }
    if (action === 'archive' || action === 'trash') {
      const subject = documents.length === 1 ? '“' + documents[0].name + '”' : documents.length + ' selected documents'
      const accepted = await confirm({
        title: action === 'archive' ? 'Archive documents?' : 'Move documents to trash?',
        description: (action === 'archive' ? 'Archive ' : 'Move to trash ') + subject + '? You can restore them later.',
        confirmLabel: action === 'archive' ? 'Archive' : 'Move to trash',
        destructive: action === 'trash',
      })
      if (!accepted) return
    }
    mutation.mutate({ action, ids: documents.map((document) => document.id) })
  }

  async function upload(files: File[]): Promise<File[]> {
    const filesToRetry: File[] = []
    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) {
        feedback.error(undefined, file.name + ' is larger than the 25 MB upload limit')
        filesToRetry.push(file)
        continue
      }
      const body = new FormData()
      body.append('file', file)
      setUploadProgress(0)
      const notificationId = feedback.loading('Uploading ' + file.name + '…')
      try {
        await api.post('/documents', body, {
          timeout: 120_000,
          onUploadProgress: (event) => { if (event.total) setUploadProgress(Math.round(event.loaded * 100 / event.total)) },
        })
        feedback.success(file.name + ' uploaded', notificationId)
      } catch (error) {
        feedback.error(error, 'Could not upload ' + file.name + '. Please try again.', notificationId)
        filesToRetry.push(file)
      }
    }
    setUploadProgress(null)
    void queryClient.invalidateQueries({ queryKey: ['documents'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
    return filesToRetry
  }

  function changeFrom(value: string) {
    if (value && createdBefore && value > createdBefore) {
      feedback.error(undefined, 'From date cannot be later than To date')
      return
    }
    setCreatedAfter(value)
  }

  function changeTo(value: string) {
    if (value && createdAfter && value < createdAfter) {
      feedback.error(undefined, 'To date cannot be earlier than From date')
      return
    }
    setCreatedBefore(value)
  }

  const documents = query.data?.items ?? []
  return <div className="page-enter">
    <div className="page-heading">
      <div><span className="eyebrow">DOCUMENT LIBRARY</span><h1>{viewConfig.title}</h1><p>{viewConfig.description}</p></div>
      {viewConfig.upload && <button className="button primary" onClick={() => setShowUpload(true)}><Upload size={16} /> Upload files</button>}
    </div>
    <div className="library-toolbar">
      <div className="library-search"><Search size={16} /><input aria-label="Search documents" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, description or tag…" /><kbd>/</kbd></div>
      <div className="toolbar-right">
        {viewConfig.createFolder && <button className="button secondary" onClick={() => setShowFolder(true)}><FolderPlus size={15} /> New folder</button>}
        <button className={'icon-button bordered ' + (showFilters ? 'active' : '')} aria-label="Filter documents" aria-expanded={showFilters} onClick={() => setShowFilters((value) => !value)}><ListFilter size={16} /></button>
        <button className={'view-switch ' + (view === 'list' ? 'active' : '')} aria-label="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><ListFilter size={15} /></button>
        <button className={'view-switch ' + (view === 'grid' ? 'active' : '')} aria-label="Grid view" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid size={15} /></button>
      </div>
    </div>
    {showFilters && <div className="filter-panel">
      <label>Category<Select value={category || '__all__'} onValueChange={(value) => setCategory(value === '__all__' ? '' : value)} disabled={categories.isLoading} options={[{ value: '__all__', label: 'All categories' }, ...(categories.data ?? []).map((item) => ({ value: item.name, label: item.name }))]} /></label>
      <label>Type<Select value={fileType || '__all__'} onValueChange={(value) => setFileType(value === '__all__' ? '' : value)} options={[
        { value: '__all__', label: 'All file types' }, { value: 'application/pdf', label: 'PDF' }, { value: 'image/', label: 'Images' },
        { value: 'text/', label: 'Text & CSV' }, { value: 'application/vnd.openxmlformats-officedocument', label: 'Office' },
      ]} /></label>
      {viewConfig.statusFilter && <label>Status<Select value={status || '__all__'} onValueChange={(value) => setStatus(value === '__all__' ? '' : value)} options={[
        { value: '__all__', label: 'All statuses' }, { value: 'ACTIVE', label: 'Active' }, { value: 'ARCHIVED', label: 'Archived' }, { value: 'TRASHED', label: 'Trash' },
      ]} /></label>}
      <label>From<DatePicker value={createdAfter} maxDate={createdBefore || undefined} onChange={changeFrom} ariaLabel="From date" /></label>
      <label>To<DatePicker value={createdBefore} minDate={createdAfter || undefined} onChange={changeTo} ariaLabel="To date" /></label>
      <label>Sort<Select value={sortBy + ':' + sortDirection} onValueChange={(value) => { const parts = value.split(':'); setSortBy(parts[0]); setSortDirection(parts[1]) }} options={[
        { value: 'createdAt:desc', label: 'Newest first' }, { value: 'createdAt:asc', label: 'Oldest first' },
        { value: 'name:asc', label: 'Name A–Z' }, { value: 'name:desc', label: 'Name Z–A' },
        { value: 'size:desc', label: 'Largest first' }, { value: 'size:asc', label: 'Smallest first' },
      ]} /></label>
      <button className="text-link" onClick={() => { setCategory(''); setFileType(''); setStatus(''); setCreatedAfter(''); setCreatedBefore(''); setSortBy('createdAt'); setSortDirection('desc') }}>Clear filters</button>
    </div>}
    <FolderCreateDialog open={showFolder} onOpenChange={setShowFolder} />
    <UploadFilesDialog open={showUpload} onOpenChange={setShowUpload} onUpload={upload} />
    {uploadProgress !== null && <div className="upload-progress"><div><Upload size={15} /><span>Uploading files</span><b>{uploadProgress}%</b></div><div className="progress-track"><i style={{ width: uploadProgress + '%' }} /></div></div>}
    {selected.length > 0 && <div className="bulk-bar">
      <b>{selected.length} selected</b>
      {collection === 'archive' ? <button onClick={() => mutation.mutate({ action: 'restore', ids: selected })}><FileArchive size={15} /> Restore</button>
        : collection === 'trash' ? <button onClick={() => mutation.mutate({ action: 'restore-trash', ids: selected })}><Check size={15} /> Restore from trash</button>
          : <><button onClick={() => void runAction('archive', documents.filter((doc) => selected.includes(doc.id)))}><Archive size={15} /> Archive</button><button onClick={() => void runAction('trash', documents.filter((doc) => selected.includes(doc.id)))}><Trash2 size={15} /> Move to trash</button></>}
      <button className="bulk-clear" onClick={() => setSelected([])}>Clear selection</button>
    </div>}
    <div className="panel document-panel">
      {view === 'list'
        ? <DocumentTable documents={documents} loading={query.isLoading} error={query.isError} selected={selected} onSelectionChange={setSelected} collection={collection} canPurge={canPurge} onAction={(action, document) => void runAction(action, [document])} onRetry={() => void query.refetch()} />
        : <DocumentGrid documents={documents} loading={query.isLoading} error={query.isError} selected={selected} onSelectionChange={setSelected} collection={collection} canPurge={canPurge} onAction={(action, document) => void runAction(action, [document])} onRetry={() => void query.refetch()} />}
    </div>
    <div className="pagination"><span>Showing {documents.length} of {query.data?.total ?? 0} documents</span><div>
      <button className="button small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={15} /> Previous</button>
      <span className="page-number">{page + 1}</span>
      <button className="button small" disabled={((documents.length) + page * 10) >= (query.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={15} /></button>
    </div></div>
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
  if (error) return <div className="table-state"><ShieldCheck size={24} /><b>We couldn’t load these files</b><p>The API might be unavailable. Your existing files are safe.</p><button className="button small" onClick={onRetry}>Try again</button></div>
  if (!loading && !documents.length) return <div className="empty-state"><span className="empty-icon"><Folder size={22} /></span><h3>{collection === 'trash' ? 'Your trash is empty' : 'Nothing here yet'}</h3><p>{collection === 'trash' ? 'Deleted documents will appear here.' : 'Documents uploaded to this workspace will appear here.'}</p></div>
  return <div className="table-scroll"><table className="document-table">
    <thead><tr>{!compact && onSelectionChange && <th className="check-cell"><input type="checkbox" aria-label="Select all documents" checked={allSelected} onChange={() => onSelectionChange(allSelected ? [] : documents.map(({ id }) => id))} /></th>}<th>NAME</th><th>OWNER</th><th>LAST MODIFIED</th><th>FILE SIZE</th><th>STATUS</th><th aria-label="Actions" /></tr></thead>
    <tbody>{loading ? <tr className="loading-row"><td colSpan={compact || !onSelectionChange ? 6 : 7}><LoadingState label="Loading documents" /></td></tr> : documents.map((doc) => <DocumentRow key={doc.id} document={doc} selected={selected.includes(doc.id)} onSelect={() => toggle(doc.id)} canSelect={!compact && Boolean(onSelectionChange)} canPurge={canPurge} onAction={onAction} />)}</tbody>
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
  if (error) return <div className="table-state"><ShieldCheck size={24} /><b>We couldn’t load these files</b><p>The API might be unavailable. Your existing files are safe.</p><button className="button small" onClick={onRetry}>Try again</button></div>
  if (!loading && documents.length === 0) return <div className="empty-state"><span className="empty-icon"><Folder size={22} /></span><h3>{collection === 'trash' ? 'Your trash is empty' : 'Nothing here yet'}</h3><p>{collection === 'trash' ? 'Deleted documents will appear here.' : 'Documents uploaded to this workspace will appear here.'}</p></div>
  if (loading) return <div className="document-grid"><LoadingState className="loading-state-grid" label="Loading documents" /></div>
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
    } catch (error) { feedback.error(error, 'The document could not be downloaded') }
  }
  const actions = documentActions(item, canPurge, onAction)
  return <article className={'document-card ' + (selected ? 'selected' : '')}>
    <div className="document-card-top"><input type="checkbox" aria-label={'Select ' + item.name} checked={selected} onChange={onSelect} /><span className={'file-type-icon ' + (item.contentType.startsWith('image/') ? 'image' : item.contentType === 'application/pdf' ? 'pdf' : '')}><Icon size={19} /></span><StatusBadge status={item.status} /></div>
    <button className="document-card-name" onClick={() => navigate('/documents/' + item.id)}>{item.name}</button>
    <p>{item.description || item.category || 'No description'}</p>
    <div className="document-card-meta"><span>{formatBytes(item.size)}</span><span>{new Date(item.createdAt).toLocaleDateString()}</span></div>
    <div className="document-card-actions"><button className="button small" onClick={() => navigate('/documents/' + item.id)}>Open details</button><button className="icon-button bordered" aria-label={'Download ' + item.name} onClick={() => void download()}><ArrowDownToLine size={15} /></button><DropdownMenu label={'Actions for ' + item.name} trigger={<IconButton label={'Actions for ' + item.name} className="bordered"><MoreHorizontal size={17} /></IconButton>} items={actions} /></div>
  </article>
}

function documentActions(document: DocumentItem, canPurge: boolean, onAction?: (action: string, document: DocumentItem) => void) {
  const items = []
  if (document.status !== 'TRASHED') items.push({ label: 'Make a copy', icon: <Copy size={14} />, onSelect: () => onAction?.('copy', document) })
  if (document.status === 'ACTIVE') items.push({ label: 'Archive', icon: <Archive size={14} />, onSelect: () => onAction?.('archive', document) })
  if (document.status === 'ARCHIVED') items.push({ label: 'Restore to active', icon: <FileArchive size={14} />, onSelect: () => onAction?.('restore', document) })
  if (document.status === 'TRASHED') items.push({ label: 'Restore from trash', icon: <Check size={14} />, onSelect: () => onAction?.('restore-trash', document) })
  if (document.status === 'TRASHED' && canPurge && !document.legalHold) items.push({ label: 'Delete permanently', icon: <Trash2 size={14} />, onSelect: () => onAction?.('purge', document), destructive: true })
  if (document.status !== 'TRASHED') items.push({ label: 'Move to trash', icon: <Trash2 size={14} />, onSelect: () => onAction?.('trash', document), destructive: true })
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
    } catch (error) { feedback.error(error, 'The document could not be opened') }
  }
  return <tr className={selected ? 'row-selected' : ''}>
    {canSelect && <td className="check-cell"><input type="checkbox" aria-label={'Select ' + document.name} checked={selected} onChange={onSelect} /></td>}
    <td><div className="file-name-cell"><span className={'file-type-icon ' + (document.contentType.startsWith('image/') ? 'image' : document.contentType === 'application/pdf' ? 'pdf' : '')}><Icon size={17} /></span><div className="file-title-wrap"><button className="file-name" onClick={() => navigate('/documents/' + document.id)}>{document.name}</button><small>{document.category || 'General'}{document.version && document.version > 1 ? ' · v' + document.version : ''}</small></div></div></td>
    <td><div className="owner-cell"><span className="owner-avatar">{initials(document.createdBy || 'CV')}</span><span>{document.createdBy || 'You'}</span></div></td>
    <td className="date-cell">{new Date(document.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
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
  const previewEnabled = Boolean(document && (document.contentType === 'application/pdf' || document.contentType.startsWith('image/') || document.contentType === 'text/plain'))
  const preview = useQuery({ queryKey: ['document-preview', id], queryFn: async () => { const { data } = await api.get<Blob>(`/documents/${id}/content?disposition=inline`, { responseType: 'blob' }); return URL.createObjectURL(data) }, enabled: previewEnabled, staleTime: Infinity })
  useEffect(() => () => { if (preview.data) URL.revokeObjectURL(preview.data) }, [preview.data])
  const update = useMutation({ mutationFn: (body: Record<string, unknown>) => api.patch(`/documents/${id}`, body), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); feedback.success('Document details saved') }, onError: (error) => feedback.error(error, 'Document details could not be saved') })
  const lifecycle = useMutation({ mutationFn: (action: string) => api.post(`/documents/${id}/${action}`), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success('Document status updated') }, onError: (error) => feedback.error(error, 'Document status could not be changed') })
  const hold = useMutation({ mutationFn: (held: boolean) => api.post(`/documents/${id}/legal-hold`, { held }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); feedback.success('Legal hold updated') }, onError: (error) => feedback.error(error, 'Legal hold could not be updated') })
  const addVersion = useMutation({ mutationFn: (form: FormData) => api.post(`/documents/${id}/versions`, form), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['versions', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success('New version uploaded'); if (fileInput.current) fileInput.current.value = '' }, onError: (error) => feedback.error(error, 'New version could not be uploaded') })
  const restoreVersion = useMutation({ mutationFn: (versionNumber: number) => api.post(`/documents/${id}/versions/${versionNumber}/restore`), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['document', id] }); void queryClient.invalidateQueries({ queryKey: ['versions', id] }); void queryClient.invalidateQueries({ queryKey: ['documents'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success('Version restored as the latest version') }, onError: (error) => feedback.error(error, 'This version could not be restored') })
  async function download() { try { const { data } = await api.get(`/documents/${id}/content`, { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = document?.name || 'cloudvault-file'; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, 'Download failed') } }
  async function downloadVersion(version: VersionItem) { try { const { data } = await api.get(`/documents/${id}/versions/${version.versionNumber}/content`, { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = version.name; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, 'This version could not be downloaded') } }
  function saveMetadata(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const values = new FormData(event.currentTarget); const rawFolder = String(values.get('folderId') || ''); const selectedFolder = rawFolder === '__unfiled__' ? '' : rawFolder; const tags = String(values.get('tags') || '').split(',').map((tag) => tag.trim()).filter(Boolean); update.mutate({ name: values.get('name'), description: values.get('description'), category: values.get('category'), folderId: selectedFolder || null, clearFolder: !selectedFolder, tags }) }
  function uploadVersion(files: FileList | null) { if (!files?.[0]) return; if (files[0].size > 25 * 1024 * 1024) { feedback.error('Files must be 25 MB or smaller'); if (fileInput.current) fileInput.current.value = ''; return } const form = new FormData(); form.append('file', files[0]); addVersion.mutate(form) }
  async function permanentlyDelete() { if (!await confirm({ title: 'Delete this document permanently?', description: `“${document?.name}” will be removed from workspace trash and cannot be recovered.`, confirmLabel: 'Delete permanently', destructive: true })) return; try { await api.delete(`/documents/${id}/purge`); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); void queryClient.invalidateQueries({ queryKey: ['dashboard'] }); feedback.success('Permanent deletion queued'); navigate('/trash') } catch (error) { feedback.error(error, 'This document cannot be permanently deleted') } }
  if (documentQuery.isLoading) return <div className="page-enter"><div className="panel detail-loading"><LoadingState className="loading-state-panel" label="Loading document" /></div></div>
  if (documentQuery.isError || !document) return <div className="page-enter"><div className="error-panel"><ShieldCheck size={22} /><div><b>Document not found</b><span>It may have been removed or you may not have access.</span></div><Link className="button small" to="/documents">Back to documents</Link></div></div>
  const canEdit = user?.role !== 'VIEWER'
  const isPreviewable = previewEnabled
  const Icon = document.contentType.startsWith('image/') ? FileImage : document.contentType === 'application/pdf' ? FileCheck2 : FileText
  return <div className="page-enter"><div className="page-heading"><div><button className="back-link" onClick={() => navigate(-1)}><ChevronLeft size={15} /> Documents</button><span className="eyebrow">DOCUMENT DETAILS</span><h1>{document.name}</h1><p>{document.description || `${document.category || 'General'} · ${formatBytes(document.size)} · version ${document.version ?? 1}`}</p></div><div className="detail-actions"><button className="button secondary" onClick={() => void download()}><ArrowDownToLine size={15} /> Download</button>{canEdit && document.status === 'ACTIVE' && <button className="button secondary" disabled={lifecycle.isPending} onClick={async () => { if (await confirm({ title: 'Archive this document?', description: `“${document.name}” will be moved to the archive and can be restored later.`, confirmLabel: 'Archive' })) lifecycle.mutate('archive') }}><Archive size={15} /> Archive</button>}{canEdit && document.status === 'ARCHIVED' && <button className="button secondary" disabled={lifecycle.isPending} onClick={() => lifecycle.mutate('restore')}><FileArchive size={15} /> Restore</button>}{canEdit && document.status !== 'TRASHED' && <button className="button danger-button" disabled={lifecycle.isPending} onClick={async () => { if (await confirm({ title: 'Move this document to trash?', description: `“${document.name}” can be restored from trash later.`, confirmLabel: 'Move to trash', destructive: true })) lifecycle.mutate('trash') }}><Trash2 size={15} /> Move to trash</button>}{document.status === 'TRASHED' && <button className="button secondary" onClick={() => lifecycle.mutate('restore-trash')}><Check size={15} /> Restore</button>}{document.status === 'TRASHED' && user?.role === 'ADMIN' && <button className="button danger-button" onClick={() => void permanentlyDelete()}><Trash2 size={15} /> Delete permanently</button>}</div></div>
    <div className="document-detail-layout"><section className="panel document-preview-panel"><div className="detail-panel-heading"><span className={`file-type-icon ${document.contentType.startsWith('image/') ? 'image' : document.contentType === 'application/pdf' ? 'pdf' : ''}`}><Icon size={18} /></span><div><b>Preview</b><small>{document.contentType}</small></div><StatusBadge status={document.status} /></div>{isPreviewable ? preview.isLoading ? <div className="preview-loading"><LoadingState label="Preparing secure preview" size={22} /></div> : preview.isError ? <div className="table-state">This file’s preview could not be loaded. <button className="text-link" onClick={() => void preview.refetch()}>Try again</button></div> : document.contentType.startsWith('image/') ? <img className="image-preview" src={preview.data} alt={document.name} /> : <iframe className="file-preview" src={preview.data} title={`Preview of ${document.name}`} sandbox="" referrerPolicy="no-referrer" /> : <div className="unsupported-preview"><FileText size={28} /><b>Preview is unavailable for this file type</b><span>Download the original file to open it.</span><button className="button primary" onClick={() => void download()}><ArrowDownToLine size={15} /> Download file</button></div>}</section>
      <aside className="detail-side"><form className="panel detail-form" onSubmit={(event) => saveMetadata(event)}><div><h2>File information</h2><p>Update metadata and organization.</p></div><label>File name<input name="name" key={`${document.id}-name-${document.name}`} defaultValue={document.name} minLength={1} maxLength={240} required disabled={!canEdit} /></label><label>Description<textarea name="description" key={`${document.id}-description-${document.description}`} defaultValue={document.description || ''} maxLength={2000} rows={3} disabled={!canEdit} /></label><label>Category<Select name="category" defaultValue={document.category || 'General'} aria-label="Category" disabled={!canEdit} options={(categories.data ?? []).map((value) => ({ value: value.name, label: value.name }))} /></label><label>Folder<Select name="folderId" defaultValue={document.folderId || '__unfiled__'} aria-label="Folder" disabled={!canEdit} options={[{ value: '__unfiled__', label: 'Unfiled' }, ...(folders.data?.items ?? []).map((folder) => ({ value: folder.id, label: folder.name }))]} /></label><label>Tags<input name="tags" key={`${document.id}-tags-${document.tags.join(',')}`} defaultValue={document.tags.join(', ')} placeholder="Comma-separated tags" disabled={!canEdit} /></label>{canEdit && <button className="button primary" disabled={update.isPending}><Check size={15} /> Save details</button>}{user?.role === 'ADMIN' || user?.role === 'MANAGER' ? <button type="button" className="button secondary" disabled={hold.isPending} onClick={() => hold.mutate(!document.legalHold)}><ShieldCheck size={15} /> {document.legalHold ? 'Release legal hold' : 'Apply legal hold'}</button> : null}</form><section className="panel version-panel"><div><h2>Version history</h2><p>Previous file versions stay available for audit and recovery.</p></div>{canEdit && document.status !== 'TRASHED' && <label className="button secondary version-upload"><Upload size={14} />{addVersion.isPending ? 'Uploading…' : 'Upload new version'}<input ref={fileInput} type="file" hidden onChange={(event) => uploadVersion(event.target.files)} disabled={addVersion.isPending} /></label>}{versionQuery.isError ? <p className="table-state">Version history could not be loaded.</p> : <ol className="version-list">{versionQuery.data?.map((version) => <li key={version.id}><span className="version-number">v{version.versionNumber}</span><span><b>{version.name}</b><small>{version.createdBy} · {new Date(version.createdAt).toLocaleString()}</small></span><span>{formatBytes(version.size)}</span><button className="icon-button bordered" aria-label={`Download version ${version.versionNumber}`} onClick={() => void downloadVersion(version)}><ArrowDownToLine size={14} /></button>{canEdit && document.status !== 'TRASHED' && version.versionNumber !== document.version && <button className="button small" disabled={restoreVersion.isPending} onClick={() => restoreVersion.mutate(version.versionNumber)}>Restore</button>}</li>)}{!versionQuery.isLoading && !versionQuery.data?.length && <li>No prior versions.</li>}</ol>}</section></aside></div>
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
    <div className="page-heading"><div><span className="eyebrow">WORKSPACE ORGANIZATION</span><h1>Folders</h1><p>Keep related files together.</p></div><button className="button primary" onClick={() => setCreating(true)}><FolderPlus size={16} /> New folder</button></div>
    <FolderCreateDialog open={creating} onOpenChange={setCreating} />
    {query.isError ? <div className="error-panel"><span>Folders could not be loaded.</span><button className="button small" onClick={() => void query.refetch()}>Retry</button></div>
      : <div className="folder-grid">{query.isLoading ? <LoadingState className="loading-state-grid" label="Loading folders" />
        : query.data?.items.length ? query.data.items.map((folder) => <FolderCard key={folder.id} folder={folder} onChanged={refreshFolders} />)
          : <div className="empty-state"><span className="empty-icon"><Folder size={22} /></span><h3>No folders created</h3><p>Create a folder to organize workspace documents.</p></div>}</div>}
  </div>
}

function FolderCard({ folder, onChanged }: { folder: FolderRecord; onChanged: () => void }) {
  const confirm = useConfirmation()
  const user = useAuth((state) => state.user)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(folder.name)
  const [busy, setBusy] = useState(false)
  const canDelete = user?.role === 'ADMIN' || user?.role === 'MANAGER'

  async function rename(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || name.trim() === folder.name) { setEditing(false); return }
    setBusy(true)
    try {
      await api.patch('/folders/' + folder.id, { name: name.trim() })
      setEditing(false)
      onChanged()
      feedback.success('Folder renamed')
    } catch (error) { feedback.error(error, 'Folder could not be renamed') }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!await confirm({ title: 'Delete this folder?', description: 'Delete “' + folder.name + '”? The folder must be empty first.', confirmLabel: 'Delete folder', destructive: true })) return
    setBusy(true)
    try {
      await api.delete('/folders/' + folder.id)
      onChanged()
      feedback.success('Folder deleted')
    } catch (error) { feedback.error(error, 'Folder could not be deleted') }
    finally { setBusy(false) }
  }

  const actions: DropdownMenuItem[] = [{ label: 'Rename', icon: <FileText size={14} />, onSelect: () => { setName(folder.name); setEditing(true) } }]
  if (canDelete) actions.push({ label: 'Delete folder', icon: <Trash2 size={14} />, onSelect: () => void remove(), destructive: true })

  return <article className="folder-card">
    <Link to={'/documents?folderId=' + folder.id} className="folder-card-open"><span className="folder-card-icon"><Folder size={20} /></span><span className="folder-name">{folder.name}</span><span className="folder-count">{folder.documentCount} files</span></Link>
    <DropdownMenu label={'Actions for ' + folder.name} trigger={<IconButton label={'Folder actions for ' + folder.name} className="folder-more-button" disabled={busy}><MoreHorizontal size={17} /></IconButton>} items={actions} />
    <Dialog open={editing} onOpenChange={setEditing} title="Rename folder" description="Choose a clear name for this folder." size="sm">
      <form className="cv-dialog-form" onSubmit={(event) => void rename(event)}><label className="cv-field"><span>Folder name</span><Input aria-label="Folder name" value={name} onChange={(event) => setName(event.target.value)} maxLength={140} required autoFocus /></label><footer className="cv-dialog__footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" loading={busy} loadingLabel="Saving changes">Save changes</Button></footer></form>
    </Dialog>
  </article>
}

function NotificationsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['notifications', 'page'], queryFn: async () => (await api.get<NotificationPage>('/notifications', { params: { page: 0, size: 50 } })).data })
  const mark = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }), onError: (error) => feedback.error(error, 'Notification could not be updated') })
  const markAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['notifications'] }); feedback.success('Notifications marked as read') }, onError: (error) => feedback.error(error, 'Notifications could not be updated') })
  return <div className="page-enter"><div className="page-heading"><div><span className="eyebrow">WORKSPACE UPDATES</span><h1>Notifications</h1><p>Updates about files and workspace activity.</p></div><button className="button secondary" disabled={!query.data?.unreadCount || markAll.isPending} onClick={() => markAll.mutate()}><Check size={15} /> Mark all read</button></div><section className="panel notification-list-panel">{query.isLoading ? <div className="table-state"><LoadingState className="loading-state-table" label="Loading notifications" /></div> : query.isError ? <div className="table-state">Notifications could not be loaded.</div> : query.data?.page.items.length ? query.data.page.items.map((item) => <article className={`notification-row ${item.read ? '' : 'unread'}`} key={item.id}><span className="notification-row-icon"><Bell size={16} /></span><div><b>{item.title}</b><p>{item.body}</p><time>{new Date(item.createdAt).toLocaleString()}</time></div>{!item.read && <button className="button small" disabled={mark.isPending} onClick={() => mark.mutate(item.id)}>Mark read</button>}</article>) : <div className="empty-state"><span className="empty-icon"><Bell size={22} /></span><h3>You’re all caught up</h3><p>New document and workspace updates will appear here.</p></div>}</section></div>
}

function RetentionPage() {
  const queryClient = useQueryClient()
  const policies = useQuery({ queryKey: ['retention'], queryFn: async () => (await api.get<Page<{ id: string; category: string; retentionDays: number; enabled: boolean; updatedAt: string }>>('/retention', { params: { page: 0, size: 100 } })).data })
  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await api.get<{ id: string; name: string }[]>('/categories')).data })
  const save = useMutation({ mutationFn: ({ category, retentionDays, enabled }: { category: string; retentionDays: number; enabled: boolean }) => api.put(`/retention/${encodeURIComponent(category)}`, { retentionDays, enabled }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['retention'] }); feedback.success('Retention policy saved') }, onError: (error) => feedback.error(error, 'Retention policy could not be saved') })
  return <div className="page-enter retention-page"><div className="page-heading"><div><span className="eyebrow">DOCUMENT LIFECYCLE</span><h1>Retention policies</h1><p>Automatically archive active files after their category’s retention period.</p></div></div>{policies.isError || categories.isError ? <div className="error-panel"><ShieldCheck size={20} /><div><b>Retention settings unavailable</b><span>Check your administrator access and API connection.</span></div></div> : <div className="retention-grid">{categories.isLoading || policies.isLoading ? <LoadingState className="loading-state-grid" label="Loading retention policies" /> : (categories.data ?? []).map((category) => { const existing = policies.data?.items.find((policy) => policy.category === category.name); return <RetentionEditor key={`${category.id}-${existing?.updatedAt || 'new'}`} category={category.name} existing={existing} busy={save.isPending} onSave={(value) => save.mutate({ category: category.name, ...value })} /> })}</div>}</div>
}

function RetentionEditor({ category, existing, busy, onSave }: { category: string; existing?: { retentionDays: number; enabled: boolean }; busy: boolean; onSave: (value: { retentionDays: number; enabled: boolean }) => void }) {
  return <form className="panel retention-card" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ retentionDays: Number(data.get('days')), enabled: data.get('enabled') === 'on' }) }}><div className="retention-card-header"><div className="retention-icon"><Clock3 size={18} /></div><div className="retention-title"><h2>{category}</h2></div></div><label className="retention-field">Archive after<span className="retention-input-row"><input className="retention-days-input" name="days" type="number" min={1} max={36500} defaultValue={existing?.retentionDays ?? 365} required /><small>days</small></span></label><label className="switch-label"><input name="enabled" type="checkbox" defaultChecked={existing?.enabled ?? false} /><span>Enable automatic archiving</span></label><div className="retention-card-footer"><button className="button secondary retention-save-button" disabled={busy}><Check size={14} /> Save policy</button></div></form>
}

function ActivityPage() {
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(0)
  const query = useQuery({ queryKey: ['audit', search, action, page], queryFn: async () => (await api.get<Page<{ id: string; actorName: string; action: string; entityType: string; entityName?: string; outcome: string; createdAt: string }>>('/audit', { params: { q: search || undefined, action: action || undefined, page, size: 25 } })).data })
  async function exportCsv() { try { const { data } = await api.get('/audit/export', { responseType: 'blob' }); const url = URL.createObjectURL(data); const anchor = globalThis.document.createElement('a'); anchor.href = url; anchor.download = 'cloudvault-audit.csv'; anchor.click(); URL.revokeObjectURL(url) } catch (error) { feedback.error(error, 'Audit export failed') } }
  return <div className="page-enter"><div className="page-heading"><div><span className="eyebrow">SECURITY & COMPLIANCE</span><h1>Audit trail</h1><p>A record of important events across your workspace.</p></div><button className="button secondary" onClick={() => void exportCsv()}><ArrowDownToLine size={15} /> Export all CSV</button></div><section className="panel document-panel"><div className="panel-heading table-title"><div><h2>Recent activity</h2><p>Events are scoped to your organization.</p></div></div><div className="user-filters"><input aria-label="Search activity" placeholder="Search actor or record" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} /><input aria-label="Filter event type" placeholder="Exact event type" value={action} onChange={(event) => { setAction(event.target.value.toUpperCase()); setPage(0) }} /><button className="button small" onClick={() => { setSearch(''); setAction(''); setPage(0) }}>Clear filters</button></div>{query.isError ? <div className="table-state">Audit records could not be loaded. Admin access may be required.</div> : <div className="table-scroll"><table className="document-table"><thead><tr><th>ACTOR</th><th>EVENT</th><th>RECORD</th><th>RESULT</th><th>TIME</th></tr></thead><tbody>{query.isLoading ? <tr className="loading-row"><td colSpan={5}><LoadingState label="Loading records" /></td></tr> : query.data?.items.map((record) => <tr key={record.id}><td>{record.actorName}</td><td><span className="event-name">{record.action}</span></td><td>{record.entityName || record.entityType || '—'}</td><td><StatusBadge status={record.outcome === 'SUCCESS' ? 'completed' : 'failed'}>{record.outcome}</StatusBadge></td><td>{new Date(record.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}<div className="pagination"><span>Page {page + 1} · {query.data?.total ?? 0} events</span><div><button className="button small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={14} /> Previous</button><button className="button small" disabled={(page + 1) * 25 >= (query.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={14} /></button></div></div></section></div>
}

function SettingsPage() {
  const user = useAuth((state) => state.user)
  const [name, setName] = useState(user?.name || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const setSession = useAuth((state) => state.setSession)
  const queryClient = useQueryClient()
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => (await api.get<WorkspaceSettings>('/settings')).data })
  const workspaceSummary = useWorkspaceSummary()
  async function saveProfile(event: FormEvent) { event.preventDefault(); setBusy(true); try { const { data } = await api.patch<AuthResponse>('/users/me', { name }); if (data.accessToken) setSession(data); feedback.success('Profile updated') } catch (error) { feedback.error(error, 'Profile update failed') } finally { setBusy(false) } }
  async function changePassword(event: FormEvent) { event.preventDefault(); setBusy(true); try { await api.post('/auth/change-password', { currentPassword, newPassword }); setCurrentPassword(''); setNewPassword(''); feedback.success('Password changed') } catch (error) { feedback.error(error, 'Password could not be changed') } finally { setBusy(false) } }
  const updateSettings = useMutation({ mutationFn: (value: WorkspaceSettings) => api.put('/settings', value), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['settings'] }); void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] }); feedback.success('Workspace settings saved') }, onError: (error) => feedback.error(error, 'Workspace settings could not be saved') })
  function saveWorkspace(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); updateSettings.mutate({ organizationName: settings.data?.organizationName || '', theme: String(data.get('theme')) as WorkspaceSettings['theme'], storageLimitBytes: Number(data.get('storageLimitBytes')), notificationsEnabled: data.get('notificationsEnabled') === 'on' }) }
  const isAdmin = user?.role === 'ADMIN'
  return <div className="page-enter"><div className="page-heading"><div><span className="eyebrow">PREFERENCES</span><h1>Settings</h1><p>Manage your profile, workspace defaults and sign-in security.</p></div></div><div className="settings-layout"><nav className="settings-nav"><a className="selected" href="#profile"><Users size={16} /> Profile</a><a href="#security"><ShieldCheck size={16} /> Security</a>{isAdmin && <a href="#workspace"><BriefcaseBusiness size={16} /> Workspace</a>}</nav><div className="settings-panels"><form id="profile" className="panel settings-panel" onSubmit={(event) => void saveProfile(event)}><span className="settings-icon"><Users size={18} /></span><div><h2>Profile information</h2><p>Update your personal details for this workspace.</p></div><label>Full name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} required /></label><label>Email address<input value={user?.email || ''} disabled /></label><button className="button primary" disabled={busy}><Check size={15} /> Save changes</button></form><form id="security" className="panel settings-panel" onSubmit={(event) => void changePassword(event)}><span className="settings-icon violet"><ShieldCheck size={18} /></span><div><h2>Change password</h2><p>Choose a long, unique password for your account.</p></div><label>Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" /></label><label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} required autoComplete="new-password" /><small>Use at least 12 characters.</small></label><button className="button secondary" disabled={busy}>Update password</button></form>{isAdmin && <form id="workspace" key={JSON.stringify(settings.data)} className="panel settings-panel workspace-settings-form" onSubmit={(event) => saveWorkspace(event)}><span className="settings-icon"><HardDrive size={18} /></span><div><h2>Workspace defaults</h2><p>Set the storage quota, theme and notification preference for this organization.</p></div>{settings.isLoading ? <div className="table-state"><LoadingState className="loading-state-table" label="Loading workspace settings" /></div> : settings.isError ? <div className="table-state">Workspace settings could not be loaded.</div> : <><label>Storage limit (bytes)<input name="storageLimitBytes" type="number" min={Math.max(104857600, workspaceSummary.data?.storageUsedBytes ?? 104857600)} max={10995116277760} defaultValue={settings.data?.storageLimitBytes} required /><small>Current usage: {workspaceSummary.data ? formatBytes(workspaceSummary.data.storageUsedBytes) : workspaceSummary.isLoading ? <LoadingState label="Loading storage usage" size={13} className="loading-state-inline" /> : 'Unavailable'}. The limit cannot be lower than current usage.</small></label><label>Appearance<Select name="theme" defaultValue={settings.data?.theme || 'LIGHT'} aria-label="Appearance" options={[{ value: 'LIGHT', label: 'Light' }, { value: 'DARK', label: 'Dark' }]} /></label><label className="switch-label"><input name="notificationsEnabled" type="checkbox" defaultChecked={settings.data?.notificationsEnabled ?? true} /> Allow workspace notifications</label><button className="button primary" disabled={updateSettings.isPending}><Check size={15} /> Save workspace settings</button></>}</form>}</div></div></div>
}

function RequireRoles({ roles, children }: { roles: string[]; children: ReactNode }) { const user = useAuth((state) => state.user); return user && roles.includes(user.role) ? children : <UnauthorizedPage /> }
function UnauthorizedPage() { return <div className="empty-state full-page"><span className="empty-icon"><ShieldCheck size={22} /></span><h3>Access restricted</h3><p>Your workspace role does not have permission to view this page.</p><Link className="button primary" to="/dashboard">Return to overview</Link></div> }
function NotFound() { return <div className="empty-state full-page"><span className="empty-icon"><FileText size={22} /></span><h3>Page not found</h3><p>The link may be outdated or you may not have access.</p><Link className="button primary" to="/dashboard">Go to overview</Link></div> }

