import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Folder } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EmptyState } from './EmptyState'

afterEach(cleanup)

describe('EmptyState', () => {
  it('renders page copy and invokes its optional action', () => {
    const onAction = vi.fn()
    render(<EmptyState icon={Folder} title="No folders yet" description="Create a folder to organize your documents." actionLabel="Create folder" onAction={onAction} />)

    expect(screen.getByRole('heading', { name: 'No folders yet' })).toBeInTheDocument()
    expect(screen.getByText('Create a folder to organize your documents.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Create folder' }))
    expect(onAction).toHaveBeenCalledOnce()
  })

  it('does not render an inert action when no handler is provided', () => {
    render(<EmptyState icon={Folder} title="No folders yet" description="Create a folder to organize your documents." actionLabel="Create folder" />)
    expect(screen.queryByRole('button', { name: 'Create folder' })).not.toBeInTheDocument()
  })
})
