import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type SapBusinessRecord, type SapOverview } from './api'
import { useAuth } from './auth'
import { SapIntegrationPage } from './SapIntegrationPage'

vi.mock('./api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))

const record: SapBusinessRecord = {
  type: 'PURCHASE_ORDERS', externalId: '4500008124', displayName: 'Office equipment · Northwind Supplies',
  createdAt: '2026-11-14T00:00:00Z', fields: { SupplierName: 'Northwind Supplies', CompanyCode: '1010', NetAmount: '4820.00' },
  imported: false,
}
const overview: SapOverview = {
  connection: { mode: 'DEMO', authType: 'NONE', credentialsConfigured: true, status: 'READY' },
  documentTypes: [
    { type: 'PURCHASE_ORDERS', label: 'Purchase orders', api: 'API_PURCHASEORDER_2 · OData V4' },
    { type: 'SUPPLIER_INVOICES', label: 'Supplier invoices', api: 'API_SUPPLIERINVOICE_PROCESS_SRV · OData V2' },
    { type: 'BUSINESS_PARTNERS', label: 'Business partners', api: 'API_BUSINESS_PARTNER · OData V2' },
  ],
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}><MemoryRouter><SapIntegrationPage /></MemoryRouter><Toaster position="bottom-right" /></QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  useAuth.getState().clear()
  vi.restoreAllMocks()
})

describe('SAP integration page', () => {
  it('clearly labels simulated data and imports a record through the authenticated API', async () => {
    let imported = false
    useAuth.getState().setSession({
      accessToken: 'test-token', expiresIn: 900,
      user: { id: 'admin-1', name: 'Workspace Admin', email: 'admin@example.test', role: 'ADMIN', organizationName: 'Demo Workspace' },
    })
    vi.mocked(api.get).mockImplementation((async (url: string) => {
      if (url.endsWith('/documents')) return { data: { items: [{ ...record, imported, cloudvaultDocumentId: imported ? 'doc-1' : undefined, documentStatus: imported ? 'ACTIVE' : undefined }], total: 1 } }
      if (url.endsWith('/history')) return { data: [] }
      return { data: overview }
    }) as never)
    vi.mocked(api.post).mockImplementation((async (url: string) => {
      if (url.endsWith('/imports')) {
        imported = true
        return { data: { status: 'IMPORTED', message: 'SAP metadata snapshot imported into CloudVault.', documentId: 'doc-1' } }
      }
      return { data: { connected: true, message: 'Demo adapter is ready. No SAP system was contacted.', mode: 'DEMO', testedAt: '2026-12-07T00:00:00Z' } }
    }) as never)

    renderPage()

    expect(await screen.findByRole('heading', { name: 'SAP Integration' })).toBeInTheDocument()
    expect(screen.getByText(/No live SAP system is connected\./)).toBeInTheDocument()
    expect(await screen.findByText(record.displayName)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /import to archive/i }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/integrations/sap/imports', {
      type: 'PURCHASE_ORDERS', externalId: '4500008124',
    }))
    expect(await screen.findByRole('link', { name: /open document/i })).toHaveAttribute('href', '/documents/doc-1')
  })
})
