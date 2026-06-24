import { create } from 'zustand'
import type { User } from '@supabase/supabase-js'

interface AuthState {
  user: User | null
  role: string | null
  profileId: string | null
  loading: boolean
  setAuth: (user: User | null, role: string | null, profileId: string | null) => void
  clearAuth: () => void
  setLoading: (loading: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  role: null,
  profileId: null,
  loading: true,
  setAuth: (user, role, profileId) => set({ user, role, profileId, loading: false }),
  clearAuth: () => set({ user: null, role: null, profileId: null, loading: false }),
  setLoading: (loading) => set({ loading }),
}))
