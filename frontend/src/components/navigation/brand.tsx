import { GavelIcon } from "lucide-react"
import { Link } from "react-router"

import { cn } from "@/lib/utils"

interface BrandProps {
  to?: string | null
  className?: string
  compact?: boolean
}

export function Brand({ to = "/", className, compact = false }: BrandProps) {
  const content = (
    <>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <GavelIcon className="size-4" />
      </span>
      {!compact && (
        <span className="leading-tight">
          IPL Auction
          <span className="block text-[11px] font-normal text-muted-foreground">Management Console</span>
        </span>
      )}
    </>
  )
  const classes = cn("flex items-center gap-2 font-heading font-semibold", className)
  if (to === null) return <span className={classes}>{content}</span>
  return (
    <Link to={to} className={classes}>
      {content}
    </Link>
  )
}
