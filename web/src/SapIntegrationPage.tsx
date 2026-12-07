import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, AlertCircle, ArrowDownToLine, Check, ChevronRight, CircleHelp, Clock3, Cloud, Database, FileJson2, History, Link2, LoaderCircle, LockKeyhole, RefreshCw, Search, Settings2, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, type DocumentItem, type SapBusinessPage, type SapBusinessRecord, type SapConnection, type SapDocumentType, type SapOverview, type SapSyncHistory } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Select } from './ui/Select'
import { LoadingState } from './ui/LoadingState'
import './sap-integration.css'

type ConnectionForm = {
  mode: SapConnection['mode']; endpoint: string; authType: SapConnection['authType']; apiKey: string; username: string
  password: string; clientId: string; clientSecret: string; tokenUrl: string
}
const emptyForm: ConnectionForm = { mode: 'DEMO', endpoint: '', authType: 'NONE', apiKey: '', username: '', password: '', clientId: '', clientSecret: '', tokenUrl: '' }
const modes = [
  { value: 'DEMO', label: 'Demo environment' },
  { value: 'SAP_API_HUB', label: 'SAP API Business Hub sandbox' },
  { value: 'S4HANA', label: 'Customer S/4HANA system' },
] as const
const authTypes = [
  { value: 'API_KEY', label: 'API key' },
  { value: 'BASIC', label: 'Basic authentication' },
  { value: 'OAUTH_CLIENT_CREDENTIALS', label: 'OAuth client credentials' },
] as const

function typeName(type: string) { return type.replaceAll('_', ' ').toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()) }
function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
function getMetadata(record: SapBusinessRecord) {
  const preferred = ['SupplierName', 'Supplier', 'InvoicingParty', 'BusinessPartnerFullName', 'CompanyCode', 'PurchaseOrderDate', 'DocumentDate', 'DocumentCurrency', 'NetAmount', 'InvoiceGrossAmount', 'DocumentStatus', 'LifecycleStatus']
  return preferred.filter((key) => record.fields[key] !== undefined).slice(0, 3).map((key) => [key.replace(/([a-z])([A-Z])/g, '$1 $2'), displayValue(record.fields[key])] as const)
}
function connectionStatusLabel(connection: SapConnection) {
  if (connection.mode === 'DEMO') return 'Demo adapter ready'
  if (connection.status === 'CONNECTED') return 'Connected'
  if (connection.status === 'FAILED') return 'Connection failed'
  return connection.credentialsConfigured ? 'Not tested' : 'Credentials required'
}
function dateLabel(value?: string) { return value ? new Date(value).toLocaleString() : '—' }

export function SapIntegrationPage() {
  const user = useAuth((state) => state.user)
  const isAdmin = user?.role === 'ADMIN'
  const queryClient = useQueryClient()
  const [selectedType, setSelectedType] = useState<SapDocumentType['type']>('PURCHASE_ORDERS')
  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [formState, setFormState] = useState<ConnectionForm | null>(null)
  const [configurationOverride, setConfigurationOverride] = useState<boolean | null>(null)
  const overview = useQuery({ queryKey: ['sap-overview'], queryFn: async () => (await api.get<SapOverview>('/integrations/sap')).data, staleTime: 30_000 })
  const connection = overview.data?.connection
  const initialForm: ConnectionForm = connection
    ? { ...emptyForm, mode: connection.mode, endpoint: connection.endpoint || (connection.mode === 'SAP_API_HUB' ? 'https://sandbox.api.sap.com/s4hanacloud' : ''), authType: connection.authType }
    : emptyForm
  const form = formState ?? initialForm
  const showConfiguration = configurationOverride ?? (connection?.mode !== 'DEMO')
  useEffect(() => {
    const timeout = window.setTimeout(() => setSearchQuery(search.trim()), 250)
    return () => window.clearTimeout(timeout)
  }, [search])
  const savedCredentials = Boolean(connection && connection.mode === form.mode && connection.authType === form.authType && connection.credentialsConfigured)

  const documents = useInfiniteQuery({
    queryKey: ['sap-documents', selectedType, searchQuery],
    queryFn: async ({ pageParam }) => (await api.get<SapBusinessPage>('/integrations/sap/documents', { params: { type: selectedType, q: searchQuery || undefined, cursor: pageParam, limit: 20 } })).data,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor || undefined,
    enabled: Boolean(connection),
  })
  const history = useQuery({ queryKey: ['sap-history'], queryFn: async () => (await api.get<SapSyncHistory[]>('/integrations/sap/history', { params: { limit: 30 } })).data, enabled: Boolean(connection) })

  const save = useMutation({
    mutationFn: async (payload: ConnectionForm) => (await api.put<SapConnection>('/integrations/sap/connection', payload)).data,
    onSuccess: (saved) => {
      feedback.success(saved.mode === 'DEMO' ? 'SAP demo mode is ready' : 'SAP connection settings saved')
      queryClient.setQueryData(['sap-overview'], (current: SapOverview | undefined) => current ? { ...current, connection: saved } : current)
      void queryClient.invalidateQueries({ queryKey: ['sap-documents'] })
      setFormState((current) => ({ ...(current ?? initialForm), apiKey: '', password: '', clientSecret: '' }))
    },
    onError: (error) => feedback.error(error, 'SAP connection settings could not be saved'),
  })
  const test = useMutation({
    mutationFn: async () => (await api.post<{ connected: boolean; message: string; mode: string; testedAt: string }>('/integrations/sap/connection/test')).data,
    onSuccess: (result) => {
      feedback.success(result.message)
      void queryClient.invalidateQueries({ queryKey: ['sap-overview'] })
    },
    onError: (error) => { feedback.error(error, 'SAP connection test failed'); void queryClient.invalidateQueries({ queryKey: ['sap-overview'] }) },
  })
  const importDocument = useMutation({
    mutationFn: async (record: SapBusinessRecord) => (await api.post<{ status: string; message: string; documentId?: string }>('/integrations/sap/imports', { type: record.type, externalId: record.externalId })).data,
    onSuccess: (result) => {
      feedback.success(result.message)
      void queryClient.invalidateQueries({ queryKey: ['sap-documents'] })
      void queryClient.invalidateQueries({ queryKey: ['sap-history'] })
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (error) => { feedback.error(error, 'SAP document could not be imported'); void queryClient.invalidateQueries({ queryKey: ['sap-history'] }) },
  })
  const archiveDocument = useMutation({
    mutationFn: async (id: string) => (await api.post<DocumentItem>(`/documents/${id}/archive`)).data,
    onSuccess: () => {
      feedback.success('Document archived')
      void queryClient.invalidateQueries({ queryKey: ['sap-documents'] })
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (error) => feedback.error(error, 'Document could not be archived'),
  })

  const items = useMemo(() => documents.data?.pages.flatMap((page) => page.items) ?? [], [documents.data])
  const types = overview.data?.documentTypes ?? []
  const update = <K extends keyof ConnectionForm>(key: K, value: ConnectionForm[K]) => setFormState((current) => ({ ...(current ?? initialForm), [key]: value }))
  const handleSave = (event: FormEvent) => { event.preventDefault(); save.mutate(form) }

  if (overview.isLoading) return <div className="sap-page-loading"><LoadingState label="Loading SAP integration" size={24} /></div>
  if (overview.isError || !connection) return <section className="sap-error-panel"><AlertCircle size={21} /><div><b>SAP integration is unavailable</b><p>CloudVault couldn’t load integration settings. Try again in a moment.</p></div><Button variant="secondary" onClick={() => void overview.refetch()}>Retry</Button></section>

  return <div className="page-enter sap-page">
    <div className="page-heading sap-heading"><div><span className="eyebrow">Enterprise connectivity</span><h1>SAP Integration</h1><p>Bring SAP business records into your secure CloudVault archive.</p></div><div className="sap-heading-actions"><Button variant="secondary" onClick={() => void history.refetch()} disabled={history.isFetching}><RefreshCw size={15} className={history.isFetching ? 'sap-spin' : ''} /> Refresh history</Button></div></div>

    <section className="sap-connection-card panel">
      <div className="sap-connection-icon"><Database size={20} /></div>
      <div className="sap-connection-main"><div className="sap-connection-title"><h2>{connection.mode === 'DEMO' ? 'SAP demo environment' : connection.mode === 'SAP_API_HUB' ? 'SAP API Business Hub sandbox' : 'SAP S/4HANA connection'}</h2><span className={`sap-status ${connection.status === 'CONNECTED' || connection.mode === 'DEMO' ? 'is-ready' : connection.status === 'FAILED' ? 'is-failed' : 'is-pending'}`}><i />{connectionStatusLabel(connection)}</span></div>
        <p>{connection.mode === 'DEMO' ? 'Sample OData records are simulated locally. No live SAP system is connected.' : connection.endpoint || 'Endpoint not configured'}</p>
        <small>{connection.lastTestedAt ? `Last tested ${dateLabel(connection.lastTestedAt)}` : connection.mode === 'DEMO' ? 'Includes realistic sample supplier invoices, purchase orders and business partners.' : 'Credentials remain encrypted on the backend and are never returned to this page.'}</small>
      </div>
      <div className="sap-connection-actions">{isAdmin && <Button variant="secondary" onClick={() => setConfigurationOverride(!showConfiguration)}><Settings2 size={15} />{showConfiguration ? 'Hide settings' : 'Configure'}</Button>}<Button onClick={() => test.mutate()} loading={test.isPending} loadingLabel="Testing…"><Activity size={15} />Test connection</Button></div>
    </section>
    {connection.lastError && <div className="sap-connection-error" role="status"><AlertCircle size={16} /><span>{connection.lastError}</span></div>}

    {showConfiguration && isAdmin && <section className="sap-configuration panel">
      <div className="sap-section-heading"><div><span className="sap-kicker"><LockKeyhole size={13} /> Backend-only credentials</span><h2>Connection configuration</h2><p>Secrets are encrypted before storage and omitted from API responses.</p></div></div>
      <form onSubmit={handleSave} className="sap-config-form">
        <label className="sap-field"><span>Environment</span><Select options={modes} value={form.mode} onValueChange={(value) => { update('mode', value as ConnectionForm['mode']); if (value === 'DEMO') update('authType', 'NONE'); else if (form.authType === 'NONE') update('authType', value === 'SAP_API_HUB' ? 'API_KEY' : 'OAUTH_CLIENT_CREDENTIALS'); if (value === 'SAP_API_HUB') update('endpoint', 'https://sandbox.api.sap.com/s4hanacloud') }} /></label>
        {form.mode !== 'DEMO' && <>
          <label className="sap-field sap-field-wide"><span>SAP HTTPS endpoint</span><Input value={form.endpoint} onChange={(event) => update('endpoint', event.target.value)} required placeholder={form.mode === 'SAP_API_HUB' ? 'https://sandbox.api.sap.com/s4hanacloud' : 'https://sap.example.com'} readOnly={form.mode === 'SAP_API_HUB'} /><small>{form.mode === 'SAP_API_HUB' ? 'Fixed to the official SAP API Hub sandbox host.' : 'Host must be approved in the server SAP_ALLOWED_HOSTS setting.'}</small></label>
          <label className="sap-field"><span>Authentication</span><Select options={authTypes} value={form.authType === 'NONE' ? 'OAUTH_CLIENT_CREDENTIALS' : form.authType} onValueChange={(value) => update('authType', value as ConnectionForm['authType'])} /></label>
          {form.authType === 'API_KEY' && <label className="sap-field"><span>SAP API key</span><Input type="password" autoComplete="new-password" value={form.apiKey} onChange={(event) => update('apiKey', event.target.value)} placeholder={savedCredentials ? 'Saved securely · leave blank to keep' : 'Enter the SAP API key'} required={!savedCredentials} /></label>}
          {form.authType === 'BASIC' && <><label className="sap-field"><span>Username</span><Input autoComplete="username" value={form.username} onChange={(event) => update('username', event.target.value)} placeholder={savedCredentials ? 'Saved securely · leave blank to keep' : 'SAP service user'} required={!savedCredentials} /></label><label className="sap-field"><span>Password</span><Input type="password" autoComplete="new-password" value={form.password} onChange={(event) => update('password', event.target.value)} placeholder={savedCredentials ? 'Saved securely · leave blank to keep' : 'SAP password'} required={!savedCredentials} /></label></>}
          {form.authType === 'OAUTH_CLIENT_CREDENTIALS' && <><label className="sap-field"><span>OAuth client ID</span><Input value={form.clientId} onChange={(event) => update('clientId', event.target.value)} placeholder={savedCredentials ? 'Saved securely · leave blank to keep' : 'Client ID'} /></label><label className="sap-field"><span>OAuth client secret</span><Input type="password" autoComplete="new-password" value={form.clientSecret} onChange={(event) => update('clientSecret', event.target.value)} placeholder={savedCredentials ? 'Saved securely · leave blank to keep' : 'Client secret'} /></label><label className="sap-field sap-field-wide"><span>OAuth token URL</span><Input value={form.tokenUrl} onChange={(event) => update('tokenUrl', event.target.value)} placeholder="https://approved-host/oauth/token" /><small>Must use an allowlisted HTTPS SAP host.</small></label></>}
        </>}
        {form.mode === 'DEMO' && <div className="sap-demo-callout"><Cloud size={18} /><span><b>Safe demo mode</b><small>Displays simulated data clearly marked as demo. It does not call SAP or require credentials.</small></span></div>}
        <div className="sap-form-footer"><Button type="submit" loading={save.isPending} loadingLabel="Saving…">Save connection</Button></div>
      </form>
    </section>}

    <section className="sap-documents-section">
      <div className="sap-section-heading sap-document-heading"><div><span className="eyebrow">OData catalog</span><h2>Available SAP business documents</h2><p>Import a metadata snapshot into CloudVault. Source attachments are available only when exposed by your SAP API.</p></div><div className="sap-record-count"><FileJson2 size={16} /><span>{documents.data?.pages[0]?.total ?? 0} records</span></div></div>
      <div className="sap-document-toolbar"><div className="sap-type-tabs" role="tablist" aria-label="SAP document type">{types.map((item) => <button key={item.type} type="button" role="tab" aria-selected={selectedType === item.type} className={selectedType === item.type ? 'selected' : ''} onClick={() => setSelectedType(item.type)}>{item.label}</button>)}</div><label className="sap-search"><Search size={16} /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search SAP records" aria-label="Search SAP records" /></label></div>
      <div className="sap-api-caption"><Link2 size={14} /><span>{types.find((item) => item.type === selectedType)?.api || 'SAP OData'}</span>{connection.mode === 'DEMO' && <em>Simulated demo data</em>}</div>
      {documents.isLoading ? <section className="sap-record-state panel"><LoadingState label="Loading SAP business documents" size={22} /></section>
        : documents.isError ? <section className="sap-record-state panel sap-state-error"><AlertCircle size={20} /><b>Business documents could not be loaded</b><p>Check the SAP connection and retry.</p><Button variant="secondary" onClick={() => void documents.refetch()}>Retry</Button></section>
        : items.length ? <div className="sap-record-list">{items.map((record) => <SapRecordRow key={`${record.type}:${record.externalId}`} record={record} pending={importDocument.isPending && importDocument.variables?.externalId === record.externalId} archiving={archiveDocument.isPending && archiveDocument.variables === record.cloudvaultDocumentId} onImport={() => importDocument.mutate(record)} onArchive={() => record.cloudvaultDocumentId && archiveDocument.mutate(record.cloudvaultDocumentId)} />)}{documents.hasNextPage && <div className="sap-load-more"><Button variant="secondary" onClick={() => void documents.fetchNextPage()} loading={documents.isFetchingNextPage} loadingLabel="Loading…">Load more records</Button></div>}</div>
        : <section className="sap-record-state panel"><div className="sap-empty-icon"><Search size={20} /></div><b>{searchQuery ? 'No matching SAP records' : 'No business documents found'}</b><p>{searchQuery ? 'Try another identifier or search term.' : 'The selected OData service returned no records.'}</p></section>}
    </section>

    <section className="sap-history-section">
      <div className="sap-section-heading"><div><span className="eyebrow">Traceability</span><h2>Synchronization history</h2><p>Recent imports, retries and duplicate checks for this workspace.</p></div><History size={19} className="sap-heading-icon" /></div>
      {history.isLoading ? <section className="sap-history-state panel"><LoadingState label="Loading SAP synchronization history" size={22} /></section>
        : history.isError ? <section className="sap-record-state panel sap-state-error"><AlertCircle size={20} /><b>History could not be loaded</b><p>Try again to refresh SAP synchronization records.</p><Button variant="secondary" onClick={() => void history.refetch()}>Retry</Button></section>
        : history.data?.length ? <div className="sap-history-list panel">{history.data.map((item) => <HistoryRow item={item} key={item.id} />)}</div>
        : <section className="sap-history-state panel"><div className="sap-empty-icon"><Clock3 size={20} /></div><b>No SAP sync activity yet</b><p>Import attempts and duplicate checks will appear here.</p></section>}
    </section>

    <aside className="sap-security-note"><ShieldCheck size={17} /><p><b>Tenant-scoped and auditable</b> — SAP records are stored in this workspace’s private S3 bucket path. Import status and actions are recorded in CloudVault’s audit trail.</p><a href="https://help.sap.com/docs/business-accelerator-hub/sap-business-accelerator-hub/trying-out-apis-in-sandbox-environment" target="_blank" rel="noreferrer">SAP sandbox details <ChevronRight size={13} /></a></aside>
    <aside className="sap-limitation"><CircleHelp size={15} /><span>OData services commonly return business metadata rather than original file attachments. CloudVault archives the supported record as a JSON document snapshot unless your SAP API exposes a separate attachment endpoint.</span></aside>
  </div>
}

function SapRecordRow({ record, pending, archiving, onImport, onArchive }: { record: SapBusinessRecord; pending: boolean; archiving: boolean; onImport: () => void; onArchive: () => void }) {
  const metadata = getMetadata(record)
  return <article className="sap-record panel">
    <div className="sap-record-file-icon"><FileJson2 size={18} /></div>
    <div className="sap-record-content"><div className="sap-record-title"><div><h3>{record.displayName}</h3><span>{typeName(record.type)} · <code>{record.externalId}</code></span></div>{record.imported && <span className="sap-imported"><Check size={13} /> Imported</span>}</div>
      {metadata.length > 0 && <dl className="sap-metadata">{metadata.map(([key, value]) => <div key={key}><dt>{key}</dt><dd title={value}>{value}</dd></div>)}</dl>}
    </div>
    <div className="sap-record-action">{record.imported && record.cloudvaultDocumentId ? <><Link className="sap-open-link" to={`/documents/${record.cloudvaultDocumentId}`}>Open document <ChevronRight size={14} /></Link>{record.documentStatus === 'ACTIVE' ? <Button size="sm" variant="secondary" disabled={archiving} loading={archiving} loadingLabel="Archiving…" onClick={onArchive}>Archive</Button> : record.documentStatus === 'ARCHIVED' ? <span className="sap-archived">Archived</span> : null}</>
      : <Button size="sm" disabled={pending} loading={pending} loadingLabel="Importing…" onClick={onImport}><ArrowDownToLine size={14} /> Import to archive</Button>}</div>
  </article>
}

function HistoryRow({ item }: { item: SapSyncHistory }) {
  const status = item.status.toLowerCase()
  return <div className="sap-history-row"><span className={`sap-history-mark ${status}`} aria-hidden="true">{status === 'imported' ? <Check size={14} /> : status === 'failed' ? <AlertCircle size={14} /> : status === 'skipped' ? <ArrowDownToLine size={14} /> : <LoaderCircle size={14} />}</span>
    <div className="sap-history-item"><b>{item.displayName || item.externalId || typeName(item.type)}</b><small>{typeName(item.type)}{item.externalId ? ` · ${item.externalId}` : ''}</small>{item.errorMessage && <p>{item.errorMessage}</p>}</div>
    <span className={`sap-history-status ${status}`}>{typeName(item.status)}</span><time>{dateLabel(item.completedAt || item.startedAt)}</time>
    {item.documentId && <Link to={`/documents/${item.documentId}`} aria-label="Open imported document"><ChevronRight size={16} /></Link>}
  </div>
}
