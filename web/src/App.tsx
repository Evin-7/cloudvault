import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { api, AUTH_REQUEST_TIMEOUT_MS, prepareAuthService, refreshSession, type AuthResponse } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { BrandLogo } from './ui/BrandLogo'
import { FormField } from './ui/FormField'
import { applyAllowlistedFieldErrors } from './ui/fieldErrors'
import { createAuthSchema, type AuthValues } from './ui/formSchemas'
import { LanguageSwitcher } from './ui/LanguageSwitcher'
import { tx } from './i18n'
import './index.css'
import './loading.css'
import './brand-logo.css'

const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'))
const registrationEnabled = import.meta.env.DEV || import.meta.env.VITE_REGISTRATION_ENABLED === 'true'

function App() {
  useTranslation()
  const [sessionCheckComplete, setSessionCheckComplete] = useState(false)
  const location = useLocation()
  const accessToken = useAuth((state) => state.accessToken)
  const routePath = location.pathname.replace(/\/+$/, '') || '/'
  const isPublicEntry = routePath === '/login' || routePath === '/register'
  const isReady = sessionCheckComplete || isPublicEntry
  useEffect(() => {
    if (sessionCheckComplete || isPublicEntry) return
    let active = true
    void prepareAuthService()
    void refreshSession().finally(() => { if (active) setSessionCheckComplete(true) })
    return () => { active = false }
  }, [isPublicEntry, sessionCheckComplete])
  if (!isReady) return <div className="boot-screen" role="status" aria-label={tx("Opening your workspace")}><LoaderCircle className="spin" size={24} aria-hidden="true" /><span className="loading-state-sr">{tx("Opening your workspace")}</span></div>
  const fallback = <div className="boot-screen" role="status" aria-label={tx("Loading workspace")}><LoaderCircle className="spin" size={24} aria-hidden="true" /><span className="loading-state-sr">{tx("Loading workspace")}</span></div>
  return <><Routes>
    <Route path="/login" element={accessToken ? <Navigate to="/dashboard" replace /> : <AuthPage onAuthenticated={() => setSessionCheckComplete(true)} />} />
    <Route path="/register" element={!registrationEnabled ? <Navigate to="/login" replace /> : accessToken ? <Navigate to="/dashboard" replace /> : <AuthPage register onAuthenticated={() => setSessionCheckComplete(true)} />} />
    <Route path="/*" element={accessToken ? <Suspense fallback={fallback}><AuthenticatedApp /></Suspense> : <Navigate to="/login" replace />} />
  </Routes></>
}

function AuthPage({ register = false, onAuthenticated }: { register?: boolean; onAuthenticated: () => void }) {
  useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const submitting = useRef(false)
  const setSession = useAuth((state) => state.setSession)
  const navigate = useNavigate()
  const form = useForm<AuthValues>({
    resolver: zodResolver(createAuthSchema(register)),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: { organizationName: '', name: '', email: '', password: '' },
  })
  useEffect(() => { void prepareAuthService() }, [])

  async function submit(values: AuthValues) {
    if (submitting.current) return
    submitting.current = true
    const payload = register
      ? { organizationName: values.organizationName.trim(), name: values.name.trim(), email: values.email.trim(), password: values.password }
      : { email: values.email.trim(), password: values.password }
    try {
      const { data } = await api.post<AuthResponse>(register ? '/auth/register' : '/auth/login', payload, { timeout: AUTH_REQUEST_TIMEOUT_MS })
      setSession(data); onAuthenticated(); navigate('/dashboard', { replace: true }); feedback.success(register ? tx("Workspace created") : tx("Welcome back"))
    } catch (cause) {
      applyAllowlistedFieldErrors(cause, {
        organizationName: { field: 'organizationName', message: 'Enter a workspace name between 2 and 140 characters.' },
        name: { field: 'name', message: 'Enter a name between 2 and 120 characters.' },
        email: { field: 'email', message: 'Enter a valid work email address.', alternateMessages: { 'An account with this email already exists.': 'An account with this email already exists.' } },
        password: { field: 'password', message: 'Use a password that meets the length requirements.' },
      }, form.setError)
      feedback.error(cause, tx("We could not verify those details. Check your email and password, then try again."))
    } finally { submitting.current = false }
  }
  return <main className="auth-shell"><div className="auth-language"><LanguageSwitcher /></div>
    <section className="auth-brand"><div className="auth-brand-lockup"><BrandLogo size="auth" tagline onDark /></div>
    </section>
    <section className="auth-form-wrap"><FormProvider {...form}><form className="auth-form" noValidate onSubmit={form.handleSubmit(submit)}>
      <div className="mobile-brand"><BrandLogo size="mobile" /></div>
      <h2>{register ? tx("Create your workspace") : tx("Sign in")}</h2>
      {register && <FormField name="organizationName" label={tx("Workspace name")}>{({ id, invalid, describedBy }) => <input id={id} {...form.register('organizationName')} aria-invalid={invalid || undefined} aria-describedby={describedBy} placeholder={tx("Acme Studio")} autoComplete="organization" required maxLength={140} />}</FormField>}
      {register && <FormField name="name" label={tx("Your name")}>{({ id, invalid, describedBy }) => <input id={id} {...form.register('name')} aria-invalid={invalid || undefined} aria-describedby={describedBy} placeholder={tx("Alex Morgan")} autoComplete="name" required maxLength={120} />}</FormField>}
      <FormField name="email" label={tx("Work email")}>{({ id, invalid, describedBy }) => <input id={id} {...form.register('email')} aria-invalid={invalid || undefined} aria-describedby={describedBy} type="email" placeholder={tx("you@company.com")} autoComplete="email" required maxLength={254} />}</FormField>
      <FormField name="password" label={tx("Password")} description={register ? tx('Use at least 12 characters and no more than 72 UTF-8 bytes.') : undefined}>{({ id, invalid, describedBy }) => <div className="password-control"><input id={id} {...form.register('password')} aria-invalid={invalid || undefined} aria-describedby={describedBy} type={showPassword ? 'text' : 'password'} placeholder={register ? tx('At least 12 characters') : tx('Enter your password')} autoComplete={register ? 'new-password' : 'current-password'} required /> <button className="password-visibility-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={tx(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button></div>}</FormField>
      <button type="submit" className="button primary full" disabled={!form.formState.isValid || form.formState.isSubmitting}>{form.formState.isSubmitting ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : register ? tx("Create workspace") : tx("Sign in")}<ChevronRight size={16} aria-hidden="true" /></button>
      {registrationEnabled && <p className="switch-auth">{register ? tx("Already have an account?") : tx("New to CloudVault?")} <Link to={register ? '/login' : '/register'}>{register ? tx("Sign in") : tx("Create a workspace")}</Link></p>}
    </form></FormProvider></section>
  </main>
}

export default App
