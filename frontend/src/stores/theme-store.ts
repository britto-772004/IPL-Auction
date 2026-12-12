import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

export type ThemePreference = "light" | "dark" | "system"

export const PALETTES = [
  { id: "violet", label: "Violet", swatch: ["#6d4bf0", "#e0489b"] },
  { id: "ocean", label: "Ocean", swatch: ["#1f7ae0", "#1fb5c9"] },
  { id: "sunset", label: "Sunset", swatch: ["#e8742a", "#e5484d"] },
  { id: "forest", label: "Forest", swatch: ["#1f9d63", "#7bbf3a"] },
  { id: "rose", label: "Rose", swatch: ["#e0455e", "#c83fb5"] },
  { id: "graphite", label: "Graphite", swatch: ["#5b6478", "#8b93a7"] },
] as const

export type PaletteId = (typeof PALETTES)[number]["id"]

export const DEFAULT_PALETTE: PaletteId = "violet"

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((palette) => palette.id === value)
}

interface ThemeState {
  preference: ThemePreference
  palette: PaletteId
  setPreference: (preference: ThemePreference) => void
  setPalette: (palette: PaletteId) => void
}

// Stored only in this browser's localStorage; nothing is sent to the server.
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      preference: "system",
      palette: DEFAULT_PALETTE,
      setPreference: (preference) => set({ preference }),
      setPalette: (palette) => set({ palette }),
    }),
    {
      name: "auction-theme",
      storage: createJSONStorage(() => {
        try {
          return window.localStorage
        } catch {
          return sessionStorage
        }
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<ThemeState>
        return { ...current, ...saved, palette: isPaletteId(saved.palette) ? saved.palette : DEFAULT_PALETTE }
      },
    },
  ),
)

export function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}
