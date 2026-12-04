export type PersonalThemePreference = 'light' | 'dark' | 'system'

function personalThemeKey(userId: string) {
  return `cloudvault:theme:${userId}`
}

export function getPersonalThemePreference(userId?: string): PersonalThemePreference | null {
  if (!userId) return null
  try {
    const preference = localStorage.getItem(personalThemeKey(userId))
    return preference === 'light' || preference === 'dark' || preference === 'system' ? preference : null
  } catch {
    return null
  }
}

export function setPersonalThemePreference(userId: string | undefined, preference: PersonalThemePreference) {
  if (!userId) return
  try { localStorage.setItem(personalThemeKey(userId), preference) } catch { /* Theme still applies for this session. */ }
}

export function applyPersonalThemePreference(preference: PersonalThemePreference, root: HTMLElement = document.documentElement) {
  const isDark = preference === 'system'
    ? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    : preference === 'dark'
  root.dataset.theme = isDark ? 'dark' : 'light'
}
