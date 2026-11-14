import { useSyncExternalStore } from "react"

import { resolveTheme, useThemeStore } from "@/stores/theme-store"

function subscribeToSystemTheme(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  media.addEventListener("change", callback)
  return () => media.removeEventListener("change", callback)
}

export function useResolvedTheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.preference)
  return useSyncExternalStore(subscribeToSystemTheme, () => resolveTheme(preference))
}
