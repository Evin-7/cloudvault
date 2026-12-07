import { createContext, useCallback, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react'
import { tx } from '../i18n'
import { LoaderCircle } from 'lucide-react'

type LoadingStateProps = {
  label: string
  size?: number
  className?: string
}

type LoadingReporter = (id: string, loading: boolean) => void

const PageLoadingContext = createContext<LoadingReporter | null>(null)

export function PageLoadingBoundary({ children }: { children: ReactNode }) {
  const [activeLoaders, setActiveLoaders] = useState<Set<string>>(() => new Set())
  const reportLoading = useCallback<LoadingReporter>((id, loading) => {
    setActiveLoaders((current) => {
      if (current.has(id) === loading) return current
      const next = new Set(current)
      if (loading) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  return <PageLoadingContext.Provider value={reportLoading}>
    {children}
    {activeLoaders.size > 0 && <div className="page-loading-overlay">
      <span className="loading-state page-loading-indicator" role="status" aria-label={tx("Loading page")} aria-live="polite">
        <LoaderCircle className="spin" size={24} aria-hidden="true" />
        <span className="loading-state-sr">{tx("Loading page")}</span>
      </span>
    </div>}
  </PageLoadingContext.Provider>
}

export function LoadingState({ label, size = 18, className = '' }: LoadingStateProps) {
  const reportLoading = useContext(PageLoadingContext)
  const id = useId()

  useLayoutEffect(() => {
    if (!reportLoading) return
    reportLoading(id, true)
    return () => reportLoading(id, false)
  }, [id, reportLoading])

  if (reportLoading) return null

  return <span className={`loading-state ${className}`} role="status" aria-label={label} aria-live="polite">
    <LoaderCircle className="spin" size={size} aria-hidden="true" />
    <span className="loading-state-sr">{label}</span>
  </span>
}
