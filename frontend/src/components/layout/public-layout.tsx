import { Outlet } from "react-router"

import { Brand } from "@/components/navigation/brand"
import { ThemeToggle } from "@/components/theme/theme-toggle"

export function PublicLayout() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
        <Brand to={null} compact />
        <span className="font-heading font-semibold">IPL Auction</span>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
        <Outlet />
      </main>
    </div>
  )
}
