import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingState } from './LoadingState'

describe('LoadingState', () => {
  it('provides a labeled status with the shared spinner', () => {
    render(<LoadingState label="Loading documents" />)

    expect(screen.getByRole('status', { name: 'Loading documents' })).toBeInTheDocument()
    expect(document.querySelector('.loading-state .spin')).toBeInTheDocument()
  })
})
