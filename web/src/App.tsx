import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { api, refreshSession, type AuthResponse } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { FormValidation } from './ui/FormValidation'
import './index.css'
import './loading.css'
import './brand-logo.css'

const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'))
const registrationEnabled = import.meta.env.DEV || import.meta.env.VITE_REGISTRATION_ENABLED === 'true'

function App() {
  const [sessionCheckComplete, setSessionCheckComplete] = useState(false)
  const location = useLocation()
  const accessToken = useAuth((state) => state.accessToken)
  const routePath = location.pathname.replace(/\/+$/, '') || '/'
  const isPublicEntry = routePath === '/login' || routePath === '/register'
  const isReady = sessionCheckComplete || isPublicEntry
  useEffect(() => {
    if (sessionCheckComplete || isPublicEntry) return
    let active = true
    void refreshSession().finally(() => { if (active) setSessionCheckComplete(true) })
    return () => { active = false }
  }, [isPublicEntry, sessionCheckComplete])
  if (!isReady) return <div className="boot-screen" role="status" aria-label="Opening your workspace"><LoaderCircle className="spin" size={24} aria-hidden="true" /><span className="loading-state-sr">Opening your workspace</span></div>
  const fallback = <div className="boot-screen" role="status" aria-label="Loading workspace"><LoaderCircle className="spin" size={24} aria-hidden="true" /><span className="loading-state-sr">Loading workspace</span></div>
  return <><FormValidation /><Routes>
    <Route path="/login" element={accessToken ? <Navigate to="/dashboard" replace /> : <AuthPage onAuthenticated={() => setSessionCheckComplete(true)} />} />
    <Route path="/register" element={!registrationEnabled ? <Navigate to="/login" replace /> : accessToken ? <Navigate to="/dashboard" replace /> : <AuthPage register onAuthenticated={() => setSessionCheckComplete(true)} />} />
    <Route path="/*" element={accessToken ? <Suspense fallback={fallback}><AuthenticatedApp /></Suspense> : <Navigate to="/login" replace />} />
  </Routes></>
}

function AuthPage({ register = false, onAuthenticated }: { register?: boolean; onAuthenticated: () => void }) {
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const setSession = useAuth((state) => state.setSession)
  const navigate = useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true)
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    try {
      const { data } = await api.post<AuthResponse>(register ? '/auth/register' : '/auth/login', payload)
      setSession(data); onAuthenticated(); navigate('/dashboard', { replace: true }); feedback.success(register ? 'Workspace created' : 'Welcome back')
    } catch (cause) {
      feedback.error(cause, 'We could not verify those details. Check your email and password, then try again.')
    } finally { setBusy(false) }
  }
  return <main className="auth-shell">
    <section className="auth-brand"><div className="auth-brand-lockup"><img className="auth-brand-mark" src="/cloudvault-mark.png" alt="" /><div className="auth-brand-label"><span className="auth-brand-wordmark">CloudVault</span><div className="auth-brand-tagline">DOCUMENT WORKSPACE</div></div></div>
    </section>
    <section className="auth-form-wrap"><form className="auth-form" onSubmit={submit}>
      <div className="mobile-brand"><img className="mobile-brand-logo" src="/cloudvault-mark.png" alt="" /><strong>CloudVault</strong></div>
      <h2>{register ? 'Create your workspace' : 'Sign in'}</h2>
      {register && <label>Workspace name<input name="organizationName" required placeholder="Acme Studio" minLength={2} autoComplete="organization" /></label>}
      {register && <label>Your name<input name="name" required placeholder="Alex Morgan" minLength={2} autoComplete="name" /></label>}
      <label>Work email<input name="email" type="email" required placeholder="you@company.com" autoComplete="email" /></label>
      <div className="auth-password-field"><label htmlFor="auth-password">Password</label><div className="password-control"><input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} required minLength={register ? 12 : undefined} placeholder={register ? 'At least 12 characters' : 'Enter your password'} autoComplete={register ? 'new-password' : 'current-password'} /><button className="password-visibility-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button></div></div>
      <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : register ? 'Create workspace' : 'Sign in'}<ChevronRight size={16} /></button>
      {registrationEnabled && <p className="switch-auth">{register ? 'Already have an account?' : 'New to CloudVault?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create a workspace'}</Link></p>}
    </form></section>
  </main>
}

export default App
