import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'
import { snackbarIcons } from '../lib/feedback'

export function ThemeAwareToaster() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  return <Toaster position="bottom-right" theme={theme} visibleToasts={3} expand gap={10} closeButton icons={snackbarIcons} toastOptions={{ duration: 4000 }} />
}
