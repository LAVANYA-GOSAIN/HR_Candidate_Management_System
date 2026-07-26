import { create } from 'zustand'

interface ConfigState {
  useTempPasswordOnboarding: boolean
  loading: boolean
  fetchConfig: () => Promise<void>
}

export const useConfigStore = create<ConfigState>((set) => ({
  useTempPasswordOnboarding: false,
  loading: true,
  fetchConfig: async () => {
    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/config`)
      const data = await response.json()
      set({ useTempPasswordOnboarding: !!data.useTempPasswordOnboarding, loading: false })
    } catch (err) {
      console.error('Failed to fetch config:', err)
      set({ loading: false })
    }
  }
}))
