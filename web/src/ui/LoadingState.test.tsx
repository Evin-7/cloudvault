import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingState, PageLoadingBoundary } from './LoadingState'

describe('LoadingState', () => {
  it('provides a labeled status with the shared spinner', () => {
    render(<LoadingState label="Loading documents" />)

    expect(screen.getByRole('status', { name: 'Loading documents' })).toBeInTheDocument()
    expect(document.querySelector('.loading-state .spin')).toBeInTheDocument()
    expect(document.querySelector('.loading-state-sr')).toHaveTextContent('Loading documents')
  })

  it('shows one page spinner when multiple sections are loading', () => {
    const { container } = render(<PageLoadingBoundary><LoadingState label="Loading documents" /><LoadingState label="Loading folders" /></PageLoadingBoundary>)

    expect(container.querySelectorAll('[role="status"][aria-label="Loading page"]')).toHaveLength(1)
    expect(container.querySelectorAll('.page-loading-overlay .spin')).toHaveLength(1)
    expect(container.querySelector('[role="status"][aria-label="Loading documents"]')).not.toBeInTheDocument()
  })
})
