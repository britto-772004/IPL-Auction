import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

interface VoicePreferences {
  enabled: boolean
  rate: number
  volume: number
  voiceURI: string | null
  setEnabled: (enabled: boolean) => void
  setRate: (rate: number) => void
  setVolume: (volume: number) => void
  setVoiceURI: (voiceURI: string | null) => void
}

export const useVoiceStore = create<VoicePreferences>()(
  persist(
    (set) => ({
      enabled: false,
      rate: 1,
      volume: 1,
      voiceURI: null,
      setEnabled: (enabled) => set({ enabled }),
      setRate: (rate) => set({ rate }),
      setVolume: (volume) => set({ volume }),
      setVoiceURI: (voiceURI) => set({ voiceURI }),
    }),
    {
      name: "auction-voice",
      storage: createJSONStorage(() => {
        try {
          return window.localStorage
        } catch {
          return sessionStorage
        }
      }),
    },
  ),
)
