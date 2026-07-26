import { create } from 'zustand'
import type { User } from '@supabase/supabase-js'

interface AuthState {
  user: User | null
  role: string | null
  profileId: string | null
  isPasswordChangeRequired: boolean
  loading: boolean
  setAuth: (user: User | null, role: string | null, profileId: string | null, isPasswordChangeRequired?: boolean) => void
  setPasswordChangeRequired: (required: boolean) => void
  clearAuth: () => void
  setLoading: (loading: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  role: null,
  profileId: null,
  isPasswordChangeRequired: false,
  loading: true,
  setAuth: (user, role, profileId, isPasswordChangeRequired = false) => 
    set({ user, role, profileId, isPasswordChangeRequired, loading: false }),
  setPasswordChangeRequired: (required) => set({ isPasswordChangeRequired: required }),
  clearAuth: () => set({ user: null, role: null, profileId: null, isPasswordChangeRequired: false, loading: false }),
  setLoading: (loading) => set({ loading }),
}))
