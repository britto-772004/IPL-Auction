import { useEffect } from "react"

import { useResolvedTheme } from "@/hooks/use-resolved-theme"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const resolved = useResolvedTheme()

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", resolved === "dark")
    root.style.colorScheme = resolved
  }, [resolved])

  return children
}
