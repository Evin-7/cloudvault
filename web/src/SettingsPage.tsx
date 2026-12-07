import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRole, tx } from './i18n'
import { useTranslation } from 'react-i18next'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, Eye, EyeOff, HardDrive, Laptop, LoaderCircle, Monitor, Moon, ShieldCheck, Sun, Users } from 'lucide-react'
import { api, formatBytes, initials, type AuthResponse, type WorkspaceSettings, type WorkspaceSummary } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { FormField } from './ui/FormField'
import { applyAllowlistedFieldErrors } from './ui/fieldErrors'
import { changePasswordSchema, createWorkspaceSettingsSchema, profileSchema, type ChangePasswordValues, type ProfileValues, type WorkspaceSettingsValues } from './ui/formSchemas'
import './settings-page.css'
import { applyPersonalThemePreference, getPersonalThemePreference, setPersonalThemePreference, type PersonalThemePreference } from './themePreference'

type SettingsSection = 'profile' | 'appearance' | 'security' | 'workspace'
const GIB = 1024 ** 3
const MIN_STORAGE_BYTES = 100 * 1024 * 1024

const sectionLabels: Record<SettingsSection, string> = {
  profile: 'Profile', appearance: 'Appearance', security: 'Security', workspace: 'Workspace',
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
  return <span className={`settings-theme-preview settings-theme-preview-${theme}`} aria-hidden="true"><span className="settings-preview-sidebar" /><span className="settings-preview-main"><i /><i /><i /></span></span>
}

export default function SettingsPage({ workspaceTheme }: { workspaceTheme?: string }) {
  useTranslation()
  useTranslation()
  const user = useAuth((state) => state.user)
  const setSession = useAuth((state) => state.setSession)
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'
  const section = normalizeSection(location.hash, isAdmin)
  const [themeSelection, setThemeSelection] = useState<{ userId: string | undefined; preference: PersonalThemePreference } | null>(null)
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const profileSubmitting = useRef(false)
  const passwordSubmitting = useRef(false)
  const workspaceSubmitting = useRef(false)
  const savedThemePreference = getPersonalThemePreference(user?.id)
  const themePreference = themeSelection && themeSelection.userId === user?.id
    ? themeSelection.preference
    : savedThemePreference ?? initialThemePreference(user?.id, workspaceTheme)
  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema), mode: 'onChange', reValidateMode: 'onChange',
    defaultValues: { name: user?.name ?? '' },
  })
  const passwordForm = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema), mode: 'onChange', reValidateMode: 'onChange',
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })
  const { isDirty: passwordIsDirty, isSubmitting: passwordIsSubmitting, isValid: passwordIsValid } = passwordForm.formState
  const profileName = profileForm.watch('name') ?? ''

  function chooseTheme(preference: PersonalThemePreference) {
    setThemeSelection({ userId: user?.id, preference })
    applyPersonalThemePreference(preference)
    setPersonalThemePreference(user?.id, preference)
  }

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<WorkspaceSettings>('/settings')).data,
    enabled: Boolean(isAdmin && section === 'workspace'), staleTime: 60_000,
  })
  const workspaceSummary = useQuery({
    queryKey: ['workspace-summary'],
    queryFn: async () => (await api.get<WorkspaceSummary>('/workspace/summary')).data,
    enabled: Boolean(isAdmin && section === 'workspace'), staleTime: 60_000,
  })
  const currentUsage = workspaceSummary.data?.storageUsedBytes ?? 0
  const minimumStorageBytes = Math.max(MIN_STORAGE_BYTES, currentUsage)
  const storageMinimumGiB = useMemo(() => minimumStorageBytes / GIB, [minimumStorageBytes])
  const workspaceForm = useForm<WorkspaceSettingsValues>({
    resolver: zodResolver(createWorkspaceSettingsSchema(storageMinimumGiB)),
    mode: 'onChange', reValidateMode: 'onChange',
    defaultValues: { storageLimitGiB: MIN_STORAGE_BYTES / GIB, notificationsEnabled: false },
  })
  const resetProfile = profileForm.reset
  const resetWorkspace = workspaceForm.reset

  useEffect(() => {
    if (user?.name !== undefined) resetProfile({ name: user.name })
  }, [resetProfile, user?.id, user?.name])
  useEffect(() => {
    if (!settings.data) return
    resetWorkspace({
      storageLimitGiB: settings.data.storageLimitBytes / GIB,
      notificationsEnabled: settings.data.notificationsEnabled,
    })
  }, [resetWorkspace, settings.data])
  useEffect(() => {
    if (settings.isError) feedback.error(settings.error, tx("Workspace settings could not be loaded"))
  }, [settings.error, settings.isError])

  const profileMutation = useMutation({
    mutationFn: async (value: string) => (await api.patch<AuthResponse>('/users/me', { name: value })).data,
    onSuccess: (session) => {
      setSession(session)
      profileForm.reset({ name: session.user.name })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      feedback.success(tx("Profile updated"))
    },
    onError: (error) => feedback.error(error, tx("Profile update failed")),
  })
  const passwordMutation = useMutation({
    mutationFn: (values: ChangePasswordValues) => api.post('/auth/change-password', { currentPassword: values.currentPassword, newPassword: values.newPassword }),
    onSuccess: () => { passwordForm.reset(); feedback.success(tx("Password changed")) },
    onError: (error) => feedback.error(error, tx("Password could not be changed")),
  })
  const workspaceMutation = useMutation({
    mutationFn: (value: WorkspaceSettings) => api.put('/settings', value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings'] })
      void queryClient.invalidateQueries({ queryKey: ['workspace-summary'] })
      feedback.success(tx("Workspace settings saved"))
    },
    onError: (error) => feedback.error(error, tx("Workspace settings could not be saved")),
  })

  async function saveProfile(values: ProfileValues) {
    if (profileSubmitting.current) return
    profileSubmitting.current = true
    try {
      await profileMutation.mutateAsync(values.name.trim())
    } catch (error) {
      applyAllowlistedFieldErrors(error, { name: { field: 'name', message: 'Enter a valid full name.' } }, profileForm.setError)
    } finally { profileSubmitting.current = false }
  }

  async function savePassword(values: ChangePasswordValues) {
    if (passwordSubmitting.current) return
    passwordSubmitting.current = true
    try {
      await passwordMutation.mutateAsync(values)
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        currentPassword: { field: 'currentPassword', message: 'Check your current password.' },
        newPassword: { field: 'newPassword', message: 'Choose a password that meets the requirements.' },
      }, passwordForm.setError)
    } finally { passwordSubmitting.current = false }
  }

  async function saveWorkspace(values: WorkspaceSettingsValues) {
    if (!settings.data || workspaceSubmitting.current) return
    workspaceSubmitting.current = true
    const payload: WorkspaceSettings = {
      organizationName: settings.data.organizationName,
      theme: settings.data.theme,
      storageLimitBytes: Math.round(values.storageLimitGiB * GIB),
      notificationsEnabled: values.notificationsEnabled,
    }
    try {
      await workspaceMutation.mutateAsync(payload)
      workspaceForm.reset(values)
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        storageLimitBytes: { field: 'storageLimitGiB', message: 'The storage limit must be between 100 MiB and 10 TiB and cannot be below current usage.' },
        notificationsEnabled: { field: 'notificationsEnabled', message: 'Choose a valid notification setting.' },
      }, workspaceForm.setError)
    } finally { workspaceSubmitting.current = false }
  }

  const currentUsageLabel = workspaceSummary.data ? formatBytes(currentUsage) : workspaceSummary.isError ? 'unavailable' : '—'
  function selectSection(next: SettingsSection) {
    if (next === 'workspace' && !isAdmin) return
    navigate({ pathname: location.pathname, hash: `#${next}` })
  }
  const sections: SettingsSection[] = isAdmin ? ['profile', 'appearance', 'security', 'workspace'] : ['profile', 'appearance', 'security']

  return <div className="page-enter settings-page">
    <div className="page-heading settings-page-heading"><div><span className="eyebrow">{tx("Your account")}</span><h1>{tx("Settings")}</h1><p>{tx("Manage your profile, personal appearance and sign-in security.")}</p></div></div>
    <div className="settings-layout-v2">
      <nav className="settings-nav-v2" aria-label={tx("Settings sections")} role="tablist" aria-orientation="vertical" onKeyDown={(event) => {
        if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
        const activeTab = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]')
        const currentIndex = Math.max(0, tabs.indexOf(activeTab ?? tabs[0]!))
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (currentIndex + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length
        tabs[nextIndex]?.focus(); tabs[nextIndex]?.click()
      }}>
        {sections.map((id) => {
          const Icon = id === 'profile' ? Users : id === 'appearance' ? Sun : id === 'security' ? ShieldCheck : BriefcaseBusiness
          return <button key={id} type="button" role="tab" id={`settings-tab-${id}`} aria-selected={section === id} aria-controls={`settings-panel-${id}`} className={`settings-nav-item ${section === id ? 'is-active' : ''}`} onClick={() => selectSection(id)}><Icon size={17} aria-hidden="true" /><span>{tx(sectionLabels[id])}</span></button>
        })}
      </nav>
      <div className="settings-content-v2">
        {section === 'profile' && <section className="settings-card-v2" id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile">
          <div className="settings-card-heading"><span className="settings-avatar" aria-hidden="true">{initials(user?.name || 'CV')}</span><div><h2>{tx("Profile information")}</h2><p>{tx("Your account details for this workspace.")}</p></div></div>
          <FormProvider {...profileForm}><form className="settings-form-v2" noValidate onSubmit={profileForm.handleSubmit(saveProfile)}>
            <FormField name="name" label={tx("Full name")} className="settings-field-v2">{({ id, invalid, describedBy }) => <Input id={id} {...profileForm.register('name')} aria-invalid={invalid || undefined} aria-describedby={describedBy} autoComplete="name" required maxLength={120} />}</FormField>
            <label className="settings-field-v2"><span>{tx("Email address")}</span><Input type="email" value={user?.email || ''} disabled autoComplete="email" /></label>
            <div className="settings-readonly-v2"><span>{tx("Account role")}</span><strong>{formatRole(user?.role)}</strong></div>
            <div className="settings-actions-v2"><Button type="submit" loading={profileMutation.isPending || profileForm.formState.isSubmitting} loadingLabel="Saving" disabled={!profileForm.formState.isValid || !profileForm.formState.isDirty || profileName.trim() === user?.name || profileMutation.isPending}>{tx("Save changes")}</Button></div>
          </form></FormProvider>
        </section>}

        {section === 'appearance' && <section className="settings-card-v2" id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance">
          <div className="settings-card-heading"><span className="settings-heading-icon"><Monitor size={18} aria-hidden="true" /></span><div><h2>{tx("Appearance")}</h2><p>{tx("Choose how CloudVault looks for your account on this browser.")}</p></div></div>
          <div className="settings-theme-options" role="radiogroup" aria-label={tx("Personal appearance")} onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return
            event.preventDefault(); const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
            const activeOption = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="radio"]')
            const currentIndex = Math.max(0, options.indexOf(activeOption ?? options[0]!))
            const nextIndex = (currentIndex + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length
            options[nextIndex]?.focus(); options[nextIndex]?.click()
          }}>
            {([
              { id: 'light', label: tx("Light"), Icon: Sun, description: tx("Bright surfaces") },
              { id: 'dark', label: tx("Dark"), Icon: Moon, description: tx("Dim surfaces") },
              { id: 'system', label: tx("System"), Icon: Laptop, description: tx("Follow device") },
            ] as const).map(({ id, label, Icon, description }) => <button key={id} type="button" role="radio" aria-checked={themePreference === id} className={`settings-theme-option ${themePreference === id ? 'is-selected' : ''}`} onClick={() => chooseTheme(id)}><ThemePreview theme={id} /><span className="settings-theme-option-meta"><span><Icon size={15} aria-hidden="true" />{tx(label)}</span><small>{tx(description)}</small></span><span className="settings-theme-radio" aria-hidden="true">{themePreference === id && <i />}</span></button>)}
          </div>
          <p className="settings-footnote">{tx("This preference is saved for your account on this browser and does not change the workspace default.")}</p>
        </section>}

        {section === 'security' && <section className="settings-card-v2" id="settings-panel-security" role="tabpanel" aria-labelledby="settings-tab-security">
          <div className="settings-card-heading"><span className="settings-heading-icon settings-heading-icon-violet"><ShieldCheck size={18} aria-hidden="true" /></span><div><h2>{tx("Change password")}</h2><p>{tx("Update the password you use to sign in.")}</p></div></div>
          <FormProvider {...passwordForm}><form className="settings-form-v2 settings-form-single" noValidate onSubmit={passwordForm.handleSubmit(savePassword)}>
            <FormField name="currentPassword" label={tx("Current password")} className="settings-field-v2">{({ id, invalid, describedBy }) => <span className="settings-password-control"><Input id={id} {...passwordForm.register('currentPassword')} type={showCurrent ? 'text' : 'password'} aria-invalid={invalid || undefined} aria-describedby={describedBy} required autoComplete="current-password" /><button type="button" className="settings-password-toggle" onClick={() => setShowCurrent((show) => !show)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} aria-pressed={showCurrent}>{showCurrent ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>}</FormField>
            <FormField name="newPassword" label={tx("New password")} className="settings-field-v2" description={tx("Use at least 12 characters and no more than 72 UTF-8 bytes.")}>{({ id, invalid, describedBy }) => <span className="settings-password-control"><Input id={id} {...passwordForm.register('newPassword')} type={showNew ? 'text' : 'password'} aria-invalid={invalid || undefined} aria-describedby={describedBy} required autoComplete="new-password" /><button type="button" className="settings-password-toggle" onClick={() => setShowNew((show) => !show)} aria-label={showNew ? 'Hide new password' : 'Show new password'} aria-pressed={showNew}>{showNew ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>}</FormField>
            <FormField name="confirmPassword" label={tx("Confirm new password")} className="settings-field-v2">{({ id, invalid, describedBy }) => <span className="settings-password-control"><Input id={id} {...passwordForm.register('confirmPassword')} type={showConfirm ? 'text' : 'password'} aria-invalid={invalid || undefined} aria-describedby={describedBy} required autoComplete="new-password" /><button type="button" className="settings-password-toggle" onClick={() => setShowConfirm((show) => !show)} aria-label={showConfirm ? 'Hide password confirmation' : 'Show password confirmation'} aria-pressed={showConfirm}>{showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>}</FormField>
            <div className="settings-actions-v2"><Button type="submit" variant="secondary" loading={passwordMutation.isPending || passwordIsSubmitting} loadingLabel="Updating" disabled={!passwordIsValid || !passwordIsDirty || passwordMutation.isPending}>{tx("Update password")}</Button></div>
          </form></FormProvider>
        </section>}

        {section === 'workspace' && isAdmin && <section className="settings-card-v2" id="settings-panel-workspace" role="tabpanel" aria-labelledby="settings-tab-workspace">
          <div className="settings-card-heading"><span className="settings-heading-icon"><HardDrive size={18} aria-hidden="true" /></span><div><h2>{tx("Workspace settings")}</h2><p>{tx("Manage the shared storage and notification defaults.")}</p></div></div>
          {settings.isLoading ? <div className="settings-local-loading" role="status" aria-label={tx("Loading workspace settings")}><LoaderCircle className="spin" size={22} aria-hidden="true" /></div>
            : settings.isError ? <div className="settings-inline-state"><Button type="button" variant="outline" onClick={() => void settings.refetch()}>{tx("Try again")}</Button></div>
              : settings.data && <FormProvider {...workspaceForm}><form className="settings-form-v2" noValidate onSubmit={workspaceForm.handleSubmit(saveWorkspace)}>
                <div className="settings-readonly-v2 settings-workspace-name"><span>{tx("Workspace")}</span><strong>{settings.data.organizationName}</strong></div>
                <FormField name="storageLimitGiB" label={tx("Storage limit (GiB)")} className="settings-field-v2" description={`Current usage: ${currentUsageLabel}. Minimum is 100 MiB or current usage; maximum is 10 TiB.`}>{({ id, invalid, describedBy }) => <Input id={id} {...workspaceForm.register('storageLimitGiB', { valueAsNumber: true })} type="number" min={storageMinimumGiB} max={10240} step="any" required aria-invalid={invalid || undefined} aria-describedby={describedBy} />}</FormField>
                <label className="settings-toggle-v2"><input {...workspaceForm.register('notificationsEnabled')} type="checkbox" /><span><strong>{tx("Workspace notifications")}</strong><small>{tx("Allow workspace activity notifications.")}</small></span></label>
                <div className="settings-actions-v2"><Button type="submit" loading={workspaceMutation.isPending || workspaceForm.formState.isSubmitting} loadingLabel="Saving" disabled={!workspaceForm.formState.isValid || !workspaceForm.formState.isDirty || workspaceMutation.isPending}>{tx("Save workspace settings")}</Button></div>
              </form></FormProvider>}
        </section>}
      </div>
    </div>
  </div>
}
