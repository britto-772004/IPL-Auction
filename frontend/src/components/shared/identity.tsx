import { GlobeIcon } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { CATEGORY_LABELS, CATEGORY_SHORT, STATUS_LABELS, initials } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AuctionStatus, PlayerCategory } from "@/types/api"

interface TeamLogoProps {
  name: string
  shortName?: string
  logoUrl?: string | null
  color?: string
  size?: "sm" | "default" | "lg" | "xl"
  className?: string
}

const LOGO_SIZES = { sm: "size-6 text-[10px]", default: "size-8 text-xs", lg: "size-10 text-sm", xl: "size-16 text-lg" }

export function TeamLogo({ name, shortName, logoUrl, color, size = "default", className }: TeamLogoProps) {
  return (
    <Avatar className={cn(LOGO_SIZES[size], "rounded-lg after:rounded-lg", className)}>
      {logoUrl && <AvatarImage src={logoUrl} alt={name} className="rounded-lg object-contain" />}
      <AvatarFallback
        className="rounded-lg font-semibold text-white"
        style={{ backgroundColor: color ?? "var(--primary)" }}
      >
        {(shortName ?? initials(name)).slice(0, 4)}
      </AvatarFallback>
    </Avatar>
  )
}

export function PlayerAvatar({
  name,
  imageUrl,
  size = "default",
  className,
}: {
  name: string
  imageUrl?: string | null
  size?: "sm" | "default" | "lg" | "xl"
  className?: string
}) {
  const sizes = { sm: "size-6", default: "size-8", lg: "size-10", xl: "size-24 sm:size-28 text-2xl" }
  return (
    <Avatar className={cn(sizes[size], className)}>
      {imageUrl && <AvatarImage src={imageUrl} alt={name} />}
      <AvatarFallback className="font-semibold">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

const CATEGORY_COLORS: Record<PlayerCategory, string> = {
  batsman: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  wicket_keeper: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  all_rounder: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  bowler: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
}

export function CategoryBadge({ category, short = false }: { category: PlayerCategory; short?: boolean }) {
  return (
    <Badge variant="secondary" className={CATEGORY_COLORS[category]}>
      {short ? CATEGORY_SHORT[category] : CATEGORY_LABELS[category]}
    </Badge>
  )
}

export function OverseasBadge() {
  return (
    <Badge variant="outline" className="gap-1" title="Overseas player">
      <GlobeIcon /> Overseas
    </Badge>
  )
}

const STATUS_STYLES: Record<AuctionStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  waiting: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  live: "bg-success/15 text-success",
  paused: "bg-warning/20 text-amber-700 dark:text-warning",
  completed: "bg-primary/15 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
}

export function StatusBadge({ status }: { status: AuctionStatus }) {
  return (
    <Badge variant="secondary" className={cn("gap-1.5", STATUS_STYLES[status])}>
      {status === "live" && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
      {STATUS_LABELS[status]}
    </Badge>
  )
}
