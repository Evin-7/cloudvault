import { LoaderCircle } from 'lucide-react'

type LoadingStateProps = {
  label: string
  size?: number
  className?: string
  showLabel?: boolean
}

export function LoadingState({ label, size = 18, className = '', showLabel = true }: LoadingStateProps) {
  return <span className={`loading-state ${className}`} role="status" aria-label={label} aria-live="polite">
    <LoaderCircle className="spin" size={size} aria-hidden="true" />
    <span className={showLabel ? undefined : 'loading-state-sr'}>{label}</span>
  </span>
}
