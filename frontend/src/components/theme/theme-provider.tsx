import { useEffect } from "react"

import { useResolvedTheme } from "@/hooks/use-resolved-theme"
import { useThemeStore } from "@/stores/theme-store"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const resolved = useResolvedTheme()
  const palette = useThemeStore((state) => state.palette)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", resolved === "dark")
    root.style.colorScheme = resolved
  }, [resolved])

  useEffect(() => {
    document.documentElement.dataset.palette = palette
  }, [palette])

  return children
}
