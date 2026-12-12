import { useMemo } from "react"
import {
  ActivityIcon,
  BanIcon,
  CheckCircle2Icon,
  FlagIcon,
  GavelIcon,
  PauseIcon,
  PlayIcon,
  UserPlusIcon,
  UserRoundIcon,
  XCircleIcon,
} from "lucide-react"

import { EmptyState } from "@/components/shared/states"
import { CATEGORY_LABELS, formatINR, formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useRoomEvents } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { NO_TEAMS, useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import type { ActivityItem, ActivityKind } from "@/modules/live-auction/types"
import type { AuctionEvent, PlayerCategory, RoomPlayer, RoomTeam } from "@/types/api"

const ICONS: Record<ActivityKind, React.ComponentType<{ className?: string }>> = {
  announced: UserRoundIcon,
  bid: GavelIcon,
  sold: CheckCircle2Icon,
  unsold: XCircleIcon,
  paused: PauseIcon,
  resumed: PlayIcon,
  started: PlayIcon,
  completed: FlagIcon,
  joined: UserPlusIcon,
  withdrawn: BanIcon,
}

const TONES: Partial<Record<ActivityKind, string>> = {
  sold: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  unsold: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
  bid: "bg-primary/15 text-primary",
  announced: "bg-amber-400/20 text-amber-600 dark:text-amber-300",
  started: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  completed: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
}

function fromEvent(event: AuctionEvent, teams: RoomTeam[]): ActivityItem | null {
  const data = event.data as Record<string, unknown>
  const team = (id: unknown) => teams.find((item) => item.team_id === id)?.name ?? "A team"
  const player = data.room_player as RoomPlayer | undefined
  const base = { id: event.id, at: event.created_at }
  switch (event.event_type) {
    case "bid_placed": {
      const bid = data.bid as { team_id: string; bid_amount: number }
      return { ...base, kind: "bid", title: `${team(bid.team_id)} bid ${formatINR(bid.bid_amount)}`, detail: String(data.participant_name ?? ""), teamId: bid.team_id, amount: bid.bid_amount }
    }
    case "player_selected":
      return player
        ? {
            ...base,
            kind: "announced",
            title: `${player.player_snapshot.full_name} is up`,
            detail: `${CATEGORY_LABELS[player.player_snapshot.category as PlayerCategory]} · base ${formatINR(player.player_snapshot.base_price)}`,
          }
        : null
    case "player_sold":
      return player
        ? {
            ...base,
            kind: "sold",
            title: `${player.player_snapshot.full_name} SOLD to ${team(player.sale?.team_id)}`,
            detail: formatINR(Number(data.sold_price)),
          }
        : null
    case "player_unsold":
      return player ? { ...base, kind: "unsold", title: `${player.player_snapshot.full_name} is UNSOLD` } : null
    case "player_withdrawn":
      return { ...base, kind: "withdrawn", title: `${String(data.player_name ?? "A player")} withdrawn` }
    case "auction_started":
      return { ...base, kind: "started", title: "Auction started" }
    case "auction_paused":
      return { ...base, kind: "paused", title: "Auction paused" }
    case "auction_resumed":
      return { ...base, kind: "resumed", title: "Auction resumed" }
    case "auction_completed":
      return { ...base, kind: "completed", title: "Auction completed" }
    case "participant_joined": {
      const participant = data.participant as { display_name: string } | undefined
      return participant ? { ...base, kind: "joined", title: `${participant.display_name} joined` } : null
    }
    default:
      return null
  }
}

export function ActivityFeed({ className }: { className?: string }) {
  const { roomId } = useLiveAuction()
  const live = useLiveAuctionStore((store) => store.activity)
  const teams = useLiveAuctionStore((store) => store.state?.teams ?? NO_TEAMS)
  const history = useRoomEvents(roomId)

  const items = useMemo(() => {
    const merged = new Map<string, ActivityItem>()
    for (const item of live) merged.set(item.id, item)
    for (const event of history.data ?? []) {
      if (!merged.has(event.id)) {
        const item = fromEvent(event, teams)
        if (item) merged.set(item.id, item)
      }
    }
    return [...merged.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60)
  }, [live, history.data, teams])

  if (items.length === 0) return <EmptyState icon={ActivityIcon} title="No activity yet" className={className} />

  return (
    <ol className={cn("space-y-1", className)} aria-live="polite" aria-relevant="additions">
      {items.map((item) => {
        const Icon = ICONS[item.kind]
        return (
          <li key={item.id} className="flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-primary/8">
            <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground", TONES[item.kind])}>
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug">{item.title}</p>
              {item.detail && <p className="truncate text-xs text-muted-foreground">{item.detail}</p>}
            </div>
            <time className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{formatTime(item.at)}</time>
          </li>
        )
      })}
    </ol>
  )
}
