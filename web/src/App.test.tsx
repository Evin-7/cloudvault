import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import App from './App'
import { api } from './api'
import { useAuth } from './auth'
import { ConfirmationProvider } from './ui/ConfirmationDialog'
import { useConfirmation } from './ui/useConfirmation'

function renderApp(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter><Toaster position="bottom-right" /></QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  useAuth.getState().clear()
  vi.restoreAllMocks()
})

describe('CloudVault application entry and authentication', () => {
  it('keeps the public sign-in form available while session refresh is pending', async () => {
    vi.spyOn(api, 'post').mockReturnValue(new Promise(() => {}) as never)
    renderApp('/login')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Work email')).toBeVisible()
  })

  it('sends unauthenticated visitors from a protected route to sign in', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('No active session'))
    renderApp('/documents')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/refresh')
  })

  it('shows a safe snackbar login error without leaving the sign-in form', async () => {
    const post = vi.spyOn(api, 'post')
      .mockRejectedValueOnce(new Error('No active session'))
      .mockRejectedValueOnce({ response: { data: { message: 'Email or password is incorrect' } } })
    renderApp('/login')

    await screen.findByRole('heading', { name: 'Sign in' })
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'person@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'incorrect-password' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('We could not verify those details. Check your email and password, then try again.')).toBeInTheDocument()
    expect(document.querySelector('.form-error')).not.toBeInTheDocument()
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/auth/login', expect.any(Object))
  })

  it('uses one snackbar and focuses an invalid field without browser validation copy', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('No active session'))
    renderApp('/login')
    await screen.findByRole('heading', { name: 'Sign in' })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    const email = screen.getByLabelText('Work email')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveFocus()
    expect(await screen.findByText('Please complete the required fields and try again.')).toBeInTheDocument()
    expect(document.querySelector('.form-error')).not.toBeInTheDocument()
  })
})

function ConfirmationHarness() {
  const confirm = useConfirmation()
  const [result, setResult] = useState('')
  return <><button onClick={async () => setResult(await confirm({ title: 'Delete item?', description: 'This cannot be undone.', destructive: true }) ? 'confirmed' : 'cancelled')}>Open confirmation</button><span>{result}</span></>
}

function AsyncConfirmationHarness({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const confirm = useConfirmation()
  const [result, setResult] = useState('')
  return <><button onClick={async () => setResult(await confirm({ title: 'Move to trash?', description: 'Move report.pdf to trash? You can restore it later.', variant: 'danger', onConfirm }) ? 'confirmed' : 'cancelled')}>Open async confirmation</button><span>{result}</span></>
}

describe('shared confirmation dialog', () => {
  it('confirms through the accessible dialog instead of a browser prompt', async () => {
    render(<ConfirmationProvider><ConfirmationHarness /></ConfirmationProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Open confirmation' }))
    expect(await screen.findByRole('alertdialog', { name: 'Delete item?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('confirmed')).toBeInTheDocument()
  })

  it('keeps the icon beside the heading and prevents duplicate submits while saving', async () => {
    let finishAction: (() => void) | undefined
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { finishAction = resolve }))
    render(<ConfirmationProvider><AsyncConfirmationHarness onConfirm={onConfirm} /></ConfirmationProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Open async confirmation' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Move to trash?' })
    const heading = dialog.querySelector('.cv-dialog__heading-row')
    expect(heading?.querySelector('.cv-confirmation-icon')).toBeInTheDocument()
    expect(heading?.querySelector('.cv-dialog__heading')).toBeInTheDocument()
    const confirmButton = screen.getByRole('button', { name: 'Continue' })
    fireEvent.click(confirmButton)
    expect(confirmButton).toBeDisabled()
    expect(onConfirm).toHaveBeenCalledTimes(1)
    finishAction?.()
    expect(await screen.findByText('confirmed')).toBeInTheDocument()
  })
})
