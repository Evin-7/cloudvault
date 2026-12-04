import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, Eye, EyeOff, HardDrive, Laptop, LoaderCircle, Monitor, Moon, ShieldCheck, Sun, Users } from 'lucide-react'
import { api, formatBytes, initials, type AuthResponse, type WorkspaceSettings, type WorkspaceSummary } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import './settings-page.css'
import { applyPersonalThemePreference, getPersonalThemePreference, setPersonalThemePreference, type PersonalThemePreference } from './themePreference'

type SettingsSection = 'profile' | 'appearance' | 'security' | 'workspace'

const sectionLabels: Record<SettingsSection, string> = {
  profile: 'Profile',
  appearance: 'Appearance',
  security: 'Security',
  workspace: 'Workspace',
}

function normalizeSection(hash: string, isAdmin: boolean): SettingsSection {
  const section = hash.replace(/^#/, '') as SettingsSection
  if (section === 'profile' || section === 'appearance' || section === 'security' || (section === 'workspace' && isAdmin)) return section
  return 'profile'
}

function initialThemePreference(userId?: string, workspaceTheme?: string): PersonalThemePreference {
  const savedPreference = getPersonalThemePreference(userId)
  if (savedPreference) return savedPreference
  const initialTheme = workspaceTheme?.toLowerCase() ?? document.documentElement.dataset.theme
  return initialTheme === 'dark' ? 'dark' : 'light'
}

function ThemePreview({ theme }: { theme: PersonalThemePreference }) {
  return <span className={`settings-theme-preview settings-theme-preview-${theme}`} aria-hidden="true">
    <span className="settings-preview-sidebar" />
    <span className="settings-preview-main"><i /><i /><i /></span>
  </span>
}

export default function SettingsPage({ workspaceTheme }: { workspaceTheme?: string }) {
  const user = useAuth((state) => state.user)
  const setSession = useAuth((state) => state.setSession)
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'
  const section = normalizeSection(location.hash, isAdmin)
  const [name, setName] = useState(user?.name ?? '')
  const [themeSelection, setThemeSelection] = useState<{ userId: string | undefined; preference: PersonalThemePreference } | null>(null)
  const savedThemePreference = getPersonalThemePreference(user?.id)
  const themePreference = themeSelection && themeSelection.userId === user?.id
    ? themeSelection.preference
    : savedThemePreference ?? initialThemePreference(user?.id, workspaceTheme)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [passwordMismatch, setPasswordMismatch] = useState(false)

  function chooseTheme(preference: PersonalThemePreference) {
    setThemeSelection({ userId: user?.id, preference })
    applyPersonalThemePreference(preference)
    setPersonalThemePreference(user?.id, preference)
  }

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<WorkspaceSettings>('/settings')).data,
    enabled: Boolean(isAdmin && section === 'workspace'),
    staleTime: 60_000,
  })
  const workspaceSummary = useQuery({
    queryKey: ['workspace-summary'],
    queryFn: async () => (await api.get<WorkspaceSummary>('/workspace/summary')).data,
    enabled: Boolean(isAdmin && section === 'workspace'),
    staleTime: 60_000,
  })

  useEffect(() => {
    if (settings.isError) feedback.error(settings.error, 'Workspace settings could not be loaded')
  }, [settings.error, settings.isError])

  const profileMutation = useMutation({
    mutationFn: async (value: string) => (await api.patch<AuthResponse>('/users/me', { name: value })).data,
    onSuccess: (session) => {
      setSession(session)
      setName(session.user.name)
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      feedback.success('Profile updated')
    },
    onError: (error) => feedback.error(error, 'Profile update failed'),
  })
  const passwordMutation = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMismatch(false)
      feedback.success('Password changed')
    },
    onError: (error) => feedback.error(error, 'Password could not be changed'),
  })
  const workspaceMutation = useMutation({
    mutationFn: (value: WorkspaceSettings) => api.put('/settings', value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      feedback.success('Workspace settings saved')
    },
    onError: (error) => feedback.error(error, 'Workspace settings could not be saved'),
  })

  const currentUsage = workspaceSummary.data?.storageUsedBytes ?? 0
  const currentUsageLabel = workspaceSummary.data ? formatBytes(currentUsage) : workspaceSummary.isError ? 'unavailable' : '—'
  const storageMinimumGiB = useMemo(() => Math.max(0.1, currentUsage / (1024 ** 3)), [currentUsage])

  function selectSection(next: SettingsSection) {
    if (next === 'workspace' && !isAdmin) return
    navigate({ pathname: location.pathname, hash: `#${next}` })
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (trimmedName.length < 2) {
      feedback.error(new Error('Enter a name with at least 2 characters.'), 'Profile update failed')
      return
    }
    profileMutation.mutate(trimmedName)
  }

  function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      setPasswordMismatch(true)
      feedback.error(new Error('The new password fields do not match.'), 'Password could not be changed')
      return
    }
    setPasswordMismatch(false)
    passwordMutation.mutate()
  }

  function saveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings.data) return
    const data = new FormData(event.currentTarget)
    const limitGiB = Number(data.get('storageLimitGiB'))
    workspaceMutation.mutate({
      organizationName: settings.data.organizationName,
      theme: settings.data.theme,
      storageLimitBytes: Math.round(limitGiB * (1024 ** 3)),
      notificationsEnabled: data.get('notificationsEnabled') === 'on',
    })
  }

  const sections: SettingsSection[] = isAdmin ? ['profile', 'appearance', 'security', 'workspace'] : ['profile', 'appearance', 'security']

  return <div className="page-enter settings-page">
    <div className="page-heading settings-page-heading">
      <div><span className="eyebrow">Your account</span><h1>Settings</h1><p>Manage your profile, personal appearance and sign-in security.</p></div>
    </div>

    <div className="settings-layout-v2">
      <nav className="settings-nav-v2" aria-label="Settings sections" role="tablist" aria-orientation="vertical" onKeyDown={(event) => {
        if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
        const activeTab = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]')
        const currentIndex = Math.max(0, tabs.indexOf(activeTab ?? tabs[0]!))
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (currentIndex + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length
        tabs[nextIndex]?.focus()
        tabs[nextIndex]?.click()
      }}>
        {sections.map((id) => {
          const Icon = id === 'profile' ? Users : id === 'appearance' ? Sun : id === 'security' ? ShieldCheck : BriefcaseBusiness
          return <button key={id} type="button" role="tab" id={`settings-tab-${id}`} aria-selected={section === id} aria-controls={`settings-panel-${id}`} className={`settings-nav-item ${section === id ? 'is-active' : ''}`} onClick={() => selectSection(id)}>
            <Icon size={17} aria-hidden="true" /><span>{sectionLabels[id]}</span>
          </button>
        })}
      </nav>

      <div className="settings-content-v2">
        {section === 'profile' && <section className="settings-card-v2" id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile">
          <div className="settings-card-heading"><span className="settings-avatar" aria-hidden="true">{initials(user?.name || 'CV')}</span><div><h2>Profile information</h2><p>Your account details for this workspace.</p></div></div>
          <form className="settings-form-v2" onSubmit={saveProfile}>
            <label className="settings-field-v2"><span>Full name</span><Input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required autoComplete="name" /></label>
            <label className="settings-field-v2"><span>Email address</span><Input type="email" value={user?.email || ''} disabled autoComplete="email" /></label>
            <div className="settings-readonly-v2"><span>Account role</span><strong>{user?.role || 'Member'}</strong></div>
            <div className="settings-actions-v2"><Button type="submit" loading={profileMutation.isPending} loadingLabel="Saving" disabled={!name.trim() || name.trim() === user?.name}>Save changes</Button></div>
          </form>
        </section>}

        {section === 'appearance' && <section className="settings-card-v2" id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance">
          <div className="settings-card-heading"><span className="settings-heading-icon"><Monitor size={18} aria-hidden="true" /></span><div><h2>Appearance</h2><p>Choose how CloudVault looks for your account on this browser.</p></div></div>
          <div className="settings-theme-options" role="radiogroup" aria-label="Personal appearance" onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
            const activeOption = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="radio"]')
            const currentIndex = Math.max(0, options.indexOf(activeOption ?? options[0]!))
            const nextIndex = (currentIndex + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length
            options[nextIndex]?.focus()
            options[nextIndex]?.click()
          }}>
            {([ 
              { id: 'light', label: 'Light', Icon: Sun, description: 'Bright surfaces' },
              { id: 'dark', label: 'Dark', Icon: Moon, description: 'Dim surfaces' },
              { id: 'system', label: 'System', Icon: Laptop, description: 'Follow device' },
            ] as const).map(({ id, label, Icon, description }) => <button key={id} type="button" role="radio" aria-checked={themePreference === id} className={`settings-theme-option ${themePreference === id ? 'is-selected' : ''}`} onClick={() => chooseTheme(id)}>
              <ThemePreview theme={id} />
              <span className="settings-theme-option-meta"><span><Icon size={15} aria-hidden="true" />{label}</span><small>{description}</small></span>
              <span className="settings-theme-radio" aria-hidden="true">{themePreference === id && <i />}</span>
            </button>)}
          </div>
          <p className="settings-footnote">This preference is saved for your account on this browser and does not change the workspace default.</p>
        </section>}

        {section === 'security' && <section className="settings-card-v2" id="settings-panel-security" role="tabpanel" aria-labelledby="settings-tab-security">
          <div className="settings-card-heading"><span className="settings-heading-icon settings-heading-icon-violet"><ShieldCheck size={18} aria-hidden="true" /></span><div><h2>Change password</h2><p>Update the password you use to sign in.</p></div></div>
          <form className="settings-form-v2 settings-form-single" onSubmit={savePassword}>
            <label className="settings-field-v2"><span>Current password</span><span className="settings-password-control"><Input type={showCurrent ? 'text' : 'password'} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" /><button type="button" className="settings-password-toggle" onClick={() => setShowCurrent((show) => !show)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} aria-pressed={showCurrent}>{showCurrent ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <label className="settings-field-v2"><span>New password</span><span className="settings-password-control"><Input type={showNew ? 'text' : 'password'} value={newPassword} onChange={(event) => { setNewPassword(event.target.value); if (passwordMismatch && event.target.value === confirmPassword) setPasswordMismatch(false) }} minLength={12} maxLength={100} required autoComplete="new-password" aria-describedby="settings-password-requirements" /><button type="button" className="settings-password-toggle" onClick={() => setShowNew((show) => !show)} aria-label={showNew ? 'Hide new password' : 'Show new password'} aria-pressed={showNew}>{showNew ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <label className="settings-field-v2"><span>Confirm new password</span><span className={`settings-password-control ${passwordMismatch ? 'has-error' : ''}`}><Input type={showConfirm ? 'text' : 'password'} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); if (event.target.value === newPassword) setPasswordMismatch(false) }} minLength={12} maxLength={100} required autoComplete="new-password" aria-invalid={passwordMismatch} /><button type="button" className="settings-password-toggle" onClick={() => setShowConfirm((show) => !show)} aria-label={showConfirm ? 'Hide password confirmation' : 'Show password confirmation'} aria-pressed={showConfirm}>{showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <p className="settings-password-requirements" id="settings-password-requirements">Use at least 12 characters and choose a password different from your current one.</p>
            <div className="settings-actions-v2"><Button type="submit" variant="secondary" loading={passwordMutation.isPending} loadingLabel="Updating" disabled={!currentPassword || newPassword.length < 12 || !confirmPassword}>Update password</Button></div>
          </form>
        </section>}

        {section === 'workspace' && isAdmin && <section className="settings-card-v2" id="settings-panel-workspace" role="tabpanel" aria-labelledby="settings-tab-workspace">
          <div className="settings-card-heading"><span className="settings-heading-icon"><HardDrive size={18} aria-hidden="true" /></span><div><h2>Workspace settings</h2><p>Manage the shared storage and notification defaults.</p></div></div>
          {settings.isLoading ? <div className="settings-local-loading" role="status" aria-label="Loading workspace settings"><LoaderCircle className="spin" size={22} aria-hidden="true" /></div>
            : settings.isError ? <div className="settings-inline-state"><Button type="button" variant="outline" onClick={() => void settings.refetch()}>Try again</Button></div>
              : settings.data && <form className="settings-form-v2" onSubmit={saveWorkspace}>
                <div className="settings-readonly-v2 settings-workspace-name"><span>Workspace</span><strong>{settings.data.organizationName}</strong></div>
                <label className="settings-field-v2"><span>Storage limit (GiB)</span><Input name="storageLimitGiB" type="number" min={storageMinimumGiB} max={10240} step="any" defaultValue={settings.data.storageLimitBytes / (1024 ** 3)} required /><small>Current usage: {currentUsageLabel}. Limit can be set between 0.1 GiB and 10 TiB, and cannot be below current usage.</small></label>
                <label className="settings-toggle-v2"><input name="notificationsEnabled" type="checkbox" defaultChecked={settings.data.notificationsEnabled} /><span><strong>Workspace notifications</strong><small>Allow workspace activity notifications.</small></span></label>
                <div className="settings-actions-v2"><Button type="submit" loading={workspaceMutation.isPending} loadingLabel="Saving">Save workspace settings</Button></div>
              </form>}
        </section>}
      </div>
    </div>
  </div>
}
