import { CategoryBadge, OverseasBadge, PlayerAvatar, TeamLogo } from "@/components/shared/identity"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { formatINR } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useLeaderboard, useRoomList } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { NO_TEAMS, useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import { LeaderboardTable } from "@/modules/leaderboard/leaderboard-table"
import type { RoomPlayer } from "@/types/api"

function Row({
  player,
  lead,
  trailing,
  accent,
  className,
}: {
  player: RoomPlayer
  lead?: React.ReactNode
  trailing?: React.ReactNode
  accent?: string
  className?: string
}) {
  const snapshot = player.player_snapshot
  return (
    <li
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-2xl border border-primary/10 bg-card/70 p-3 pl-4 shadow-xs transition-colors hover:border-primary/30 hover:bg-primary/5 sm:gap-4",
        className,
      )}
    >
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: accent ?? "linear-gradient(var(--primary), var(--pink))" }} />
      {lead}
      <PlayerAvatar name={snapshot.full_name} imageUrl={snapshot.profile_image} size="lg" className="ring-2 ring-primary/20" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-heading font-semibold">{snapshot.full_name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <CategoryBadge category={snapshot.category} short />
          {snapshot.is_overseas && <OverseasBadge />}
          <span className="text-xs text-muted-foreground">{snapshot.country}</span>
        </div>
      </div>
      {trailing}
    </li>
  )
}

function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/12 font-heading text-sm font-bold text-primary tabular-nums", className)}>
      {children}
    </span>
  )
}

export function UpcomingList() {
  const { roomId } = useLiveAuction()
  const list = useRoomList(roomId, "upcoming")
  if (list.isPending) return <ListSkeleton rows={6} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No players waiting" />
  return (
    <ul className="space-y-2.5">
      {list.data.map((player, index) => (
        <Row
          key={player.id}
          player={player}
          lead={
            <Chip className={index === 0 ? "bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-md shadow-amber-500/40" : undefined}>
              {index + 1}
            </Chip>
          }
          trailing={
            <div className="text-right">
              <p className="font-heading font-bold tabular-nums">{formatINR(player.player_snapshot.base_price)}</p>
              <p className={cn("text-[11px]", index === 0 ? "font-semibold text-amber-600 dark:text-amber-300" : "text-muted-foreground")}>
                {index === 0 ? "Up next" : "Base price"}
              </p>
            </div>
          }
        />
      ))}
    </ul>
  )
}

export function SoldList() {
  const { roomId } = useLiveAuction()
  const teams = useLiveAuctionStore((store) => store.state?.teams ?? NO_TEAMS)
  const list = useRoomList(roomId, "sold")
  if (list.isPending) return <ListSkeleton rows={6} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No players sold yet" />
  return (
    <ul className="space-y-2.5">
      {list.data.map((player) => {
        const team = teams.find((item) => item.team_id === player.sale?.team_id)
        return (
          <Row
            key={player.id}
            player={player}
            accent={team ? `linear-gradient(${team.primary_color}, ${team.secondary_color})` : undefined}
            trailing={
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="font-heading text-lg font-bold text-emerald-600 tabular-nums dark:text-emerald-300">
                    {formatINR(player.sale?.sold_price)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{team?.name ?? "Sold"}</p>
                </div>
                {team && <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />}
              </div>
            }
          />
        )
      })}
    </ul>
  )
}

export function UnsoldList() {
  const { roomId } = useLiveAuction()
  const list = useRoomList(roomId, "unsold")
  if (list.isPending) return <ListSkeleton rows={6} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No unsold players" />
  return (
    <ul className="space-y-2.5">
      {list.data.map((player) => (
        <Row
          key={player.id}
          player={player}
          accent="linear-gradient(#fb7185, #f97316)"
          trailing={
            <div className="text-right">
              <p className="font-heading font-bold text-rose-600 tabular-nums dark:text-rose-300">{formatINR(player.player_snapshot.base_price)}</p>
              <p className="text-[11px] text-muted-foreground">Base price</p>
            </div>
          }
        />
      ))}
    </ul>
  )
}

export function LiveLeaderboard() {
  const { roomId } = useLiveAuction()
  const live = useLiveAuctionStore((store) => store.leaderboard)
  const query = useLeaderboard(roomId)
  const entries = live ?? query.data
  if (!entries && query.isPending) return <ListSkeleton rows={6} />
  if (!entries && query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <LeaderboardTable entries={entries ?? []} />
}
