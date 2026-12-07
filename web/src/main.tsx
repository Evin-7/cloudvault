import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import axios from 'axios'
import { BrowserRouter } from 'react-router-dom'
import { feedback } from './lib/feedback'
import '@fontsource-variable/noto-sans/wght.css'
import './index.css'
import './loading.css'
import './brand-logo.css'
import './shell-stability.css'
import App from './App.tsx'
import { ThemeAwareToaster } from './ui/ThemeAwareToaster'

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => feedback.error(error) }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.options.onError) feedback.error(error)
    },
  }),
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (failureCount >= 1 || !axios.isAxiosError(error)) return false
        if (error.code === 'ECONNABORTED' || (error.response && error.response.status < 500)) return false
        return true
      },
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: 0 },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
      <ThemeAwareToaster />
    </QueryClientProvider>
  </StrictMode>,
)
