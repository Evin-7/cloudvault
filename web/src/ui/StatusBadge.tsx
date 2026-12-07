import type { ReactNode } from 'react'
import { clsx } from 'clsx'
import { tx } from '../i18n'

export type StatusKind = 'active' | 'archived' | 'trashed' | 'pending' | 'processing' | 'failed' | 'completed' | 'draft' | 'inactive'
const labels: Record<StatusKind, string> = {
  active: 'Active', archived: 'Archived', trashed: 'In trash', pending: 'Pending', processing: 'Processing',
  failed: 'Failed', completed: 'Completed', draft: 'Draft', inactive: 'Inactive',
}

export function StatusBadge({ status, children, className }: { status: StatusKind | Uppercase<StatusKind>; children?: ReactNode; className?: string }) {
  const kind = status.toLowerCase() as StatusKind
  const label = typeof children === 'string' ? tx(labels[kind]) : children ?? tx(labels[kind])
  return <span className={clsx('status-pill', kind, className)}><i aria-hidden="true" />{label}</span>
}
