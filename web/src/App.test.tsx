import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { api } from './api'
import { useAuth } from './auth'

function renderApp(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  useAuth.getState().clear()
  vi.restoreAllMocks()
})

describe('CloudVault application entry and authentication', () => {
  it('sends unauthenticated visitors from a protected route to sign in', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('No active session'))
    renderApp('/documents')

    expect(await screen.findByRole('heading', { name: 'Sign in to CloudVault' })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/refresh')
  })

  it('shows a server supplied login error without leaving the sign-in form', async () => {
    const post = vi.spyOn(api, 'post')
      .mockRejectedValueOnce(new Error('No active session'))
      .mockRejectedValueOnce({ response: { data: { message: 'Email or password is incorrect' } } })
    renderApp('/login')

    await screen.findByRole('heading', { name: 'Sign in to CloudVault' })
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'person@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'incorrect-password' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect')
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
  })
})
