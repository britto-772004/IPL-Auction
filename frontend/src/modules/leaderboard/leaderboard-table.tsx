import { TrophyIcon } from "lucide-react"

import { CategoryBadge, PlayerAvatar } from "@/components/shared/identity"
import { EmptyState } from "@/components/shared/states"
import { formatINR } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { LeaderboardEntry } from "@/types/api"

const MEDALS = ["text-gold", "text-slate-400", "text-amber-700"]

export function LeaderboardTable({ entries, limit }: { entries: LeaderboardEntry[]; limit?: number }) {
  const rows = limit ? entries.slice(0, limit) : entries
  if (rows.length === 0) return <EmptyState icon={TrophyIcon} title="No sales yet" description="The most expensive buys appear here." />
  return (
    <ol className="divide-y">
      {rows.map((entry) => (
        <li key={entry.room_player_id} className="flex items-center gap-3 py-2">
          <span className={cn("w-7 text-center font-heading text-sm font-bold tabular-nums", MEDALS[entry.rank - 1])}>
            {entry.rank <= 3 ? <TrophyIcon className="mx-auto size-4" /> : entry.rank}
          </span>
          <PlayerAvatar name={entry.player_name} imageUrl={entry.profile_image} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{entry.player_name}</p>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CategoryBadge category={entry.category} short />
              <span className="truncate">{entry.team_name}</span>
            </div>
          </div>
          <span className="text-sm font-bold tabular-nums">{formatINR(entry.sold_price)}</span>
        </li>
      ))}
    </ol>
  )
}
