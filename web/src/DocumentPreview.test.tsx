import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type DocumentItem } from './api'
import { DocumentPreview } from './DocumentPreview'

vi.mock('./api', () => ({ api: { get: vi.fn() } }))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DocumentPreview', () => {
  it('creates a fresh object URL when revisiting cached preview bytes', async () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementationOnce(() => 'blob:preview-1').mockImplementationOnce(() => 'blob:preview-2')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const blob = new Blob(['image bytes'], { type: 'image/png' })
    vi.mocked(api.get).mockResolvedValue({ data: blob } as never)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const document: DocumentItem = {
      id: 'doc-1', name: 'sample.png', contentType: 'image/png', size: blob.size, status: 'ACTIVE',
      createdAt: '2026-12-05T00:00:00Z', starred: false, legalHold: false, tags: [], version: 1,
    }
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>

    const firstVisit = render(<DocumentPreview document={document} onDownload={() => undefined} />, { wrapper })
    expect(await screen.findByRole('img', { name: 'sample.png' })).toHaveAttribute('src', 'blob:preview-1')
    firstVisit.unmount()
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:preview-1'))

    render(<DocumentPreview document={document} onDownload={() => undefined} />, { wrapper })
    expect(await screen.findByRole('img', { name: 'sample.png' })).toHaveAttribute('src', 'blob:preview-2')
    expect(createUrl).toHaveBeenCalledTimes(2)
    expect(api.get).toHaveBeenCalledTimes(1)
    cleanup()
    queryClient.clear()
  })
})
