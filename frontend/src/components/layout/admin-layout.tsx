import { LogOutIcon, UserIcon } from "lucide-react"
import { NavLink, Outlet, useNavigate } from "react-router"
import { toast } from "sonner"

import { Brand } from "@/components/navigation/brand"
import { NAV_ITEMS } from "@/components/navigation/nav-items"
import { ThemeToggle } from "@/components/theme/theme-toggle"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useLogout } from "@/modules/auth/api"
import { useAuthStore } from "@/stores/auth-store"

function UserMenu() {
  const user = useAuthStore((state) => state.user)
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account" />}>
        <UserIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Signed in as {user?.username}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            logout.mutate(undefined, {
              onSettled: () => {
                toast.success("Signed out")
                navigate("/login", { replace: true })
              },
            })
          }
        >
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AdminLayout() {
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-gradient-to-b from-sidebar via-sidebar to-[color-mix(in_oklch,var(--sidebar),var(--pink)_14%)] px-3 py-5 text-sidebar-foreground md:flex">
        <div className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-primary/40 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 size-60 rounded-full bg-pink/25 blur-3xl" />
        <Brand className="relative px-2 text-white" />
        <nav className="relative mt-8 flex flex-col gap-1.5" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-all hover:bg-white/10 hover:text-white",
                  isActive &&
                    "bg-gradient-to-r from-primary to-[color-mix(in_oklch,var(--primary),var(--pink)_45%)] text-white shadow-lg shadow-primary/40 hover:bg-transparent",
                )
              }
            >
              <item.icon className="size-4.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-primary/10 bg-background/75 px-4 backdrop-blur-md supports-backdrop-filter:bg-background/60">
          <Brand className="md:hidden" compact />
          <span className="font-heading font-bold md:hidden">IPL Auction</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 md:px-6 md:pb-10">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-primary/15 bg-background/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px] shadow-primary/30 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.filter((item) => item.mobile).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
                isActive && "text-primary [&>svg]:drop-shadow-[0_0_8px_var(--primary)]",
              )
            }
          >
            <item.icon className="size-5" />
            {item.label.split(" ").pop()}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
