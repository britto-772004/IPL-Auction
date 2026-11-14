import { FileSpreadsheetIcon, GavelIcon, LayoutDashboardIcon, ShieldIcon, UsersIcon } from "lucide-react"

export interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  end?: boolean
  mobile?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboardIcon, end: true, mobile: true },
  { to: "/teams", label: "Teams", icon: ShieldIcon, mobile: true },
  { to: "/players", label: "Players", icon: UsersIcon, end: true, mobile: true },
  { to: "/players/import", label: "Excel import", icon: FileSpreadsheetIcon },
  { to: "/rooms", label: "Auction rooms", icon: GavelIcon, mobile: true },
]
