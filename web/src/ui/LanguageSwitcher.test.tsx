import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { languageOptions, resolveInitialLanguage, setLanguage, translationKeys, translationResources } from '../i18n'
import { LanguageSwitcher } from './LanguageSwitcher'

beforeEach(async () => {
  localStorage.clear()
  await setLanguage('en')
})

afterEach(async () => {
  cleanup()
  await setLanguage('en')
  localStorage.clear()
})

describe('CloudVault language support', () => {
  it('defaults to English even when the browser prefers another language', () => {
    Object.defineProperty(navigator, 'language', { configurable: true, value: 'fi-FI' })
    localStorage.clear()
    expect(resolveInitialLanguage()).toBe('en')
    localStorage.setItem('cloudvault.language', 'de')
    expect(resolveInitialLanguage()).toBe('de')
  })

  it('ships complete resources for every supported language', () => {
    expect(languageOptions.map(({ code }) => code)).toEqual(['en', 'nl', 'de', 'fi'])
    for (const { code } of languageOptions) {
      for (const key of translationKeys) expect(translationResources[code][key]).toBeTruthy()
    }
  })

  it('switches instantly, persists the selection and updates the HTML language', async () => {
    render(<LanguageSwitcher />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('menu')).toBeVisible()
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Deutsch' })).toBeInTheDocument())
    expect(localStorage.getItem('cloudvault.language')).toBe('de')
    expect(document.documentElement.lang).toBe('de')
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument(), { timeout: 1000 })
  })

  it('closes on Escape and outside clicks', async () => {
    render(<LanguageSwitcher />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    fireEvent.pointerDown(document.body)
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })
})
