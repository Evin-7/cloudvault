import { create } from 'zustand'
import type { AuthResponse, User } from './api'

type AuthState = {
  accessToken: string | null
  user: User | null
  setSession: (session: AuthResponse) => void
  clear: () => void
}
export const useAuth = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  setSession: (session) => set({ accessToken: session.accessToken, user: session.user }),
  clear: () => set({ accessToken: null, user: null }),
}))
