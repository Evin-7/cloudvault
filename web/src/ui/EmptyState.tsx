import { useId } from 'react'
import type { LucideIcon } from 'lucide-react'
import './EmptyState.css'

export type EmptyStateProps = {
  icon: LucideIcon
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  embedded?: boolean
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction, embedded = false }: EmptyStateProps) {
  const titleId = useId()
  return <section className={`empty-state-card${embedded ? ' empty-state-card--embedded' : ''}`} aria-labelledby={titleId}>
    <span className="empty-state-card__icon" aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span>
    <h2 id={titleId}>{title}</h2>
    <p>{description}</p>
    {actionLabel && onAction && <button className="button primary" type="button" onClick={onAction}>{actionLabel}</button>}
  </section>
}
