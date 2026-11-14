import { TeamLogo } from "@/components/shared/identity"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { formatINR } from "@/lib/format"
import { useLeaderboard, useRoomList } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { NO_TEAMS, useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import { LeaderboardTable } from "@/modules/leaderboard/leaderboard-table"
import { PlayerRow } from "@/modules/squads/squad-view"

export function UpcomingList() {
  const { roomId } = useLiveAuction()
  const list = useRoomList(roomId, "upcoming")
  if (list.isPending) return <ListSkeleton rows={4} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No players waiting" />
  return (
    <div className="divide-y">
      {list.data.map((player, index) => (
        <PlayerRow
          key={player.id}
          player={player}
          trailing={
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">{formatINR(player.player_snapshot.base_price)}</p>
              <p className="text-[11px] text-muted-foreground">{index === 0 ? "up next" : `#${index + 1}`}</p>
            </div>
          }
        />
      ))}
    </div>
  )
}

export function SoldList() {
  const { roomId } = useLiveAuction()
  const teams = useLiveAuctionStore((store) => store.state?.teams ?? NO_TEAMS)
  const list = useRoomList(roomId, "sold")
  if (list.isPending) return <ListSkeleton rows={4} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No players sold yet" />
  return (
    <div className="divide-y">
      {list.data.map((player) => {
        const team = teams.find((item) => item.team_id === player.sale?.team_id)
        return (
          <PlayerRow
            key={player.id}
            player={player}
            trailing={
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{formatINR(player.sale?.sold_price)}</p>
                  <p className="text-[11px] text-muted-foreground">{team?.short_name}</p>
                </div>
                {team && <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="sm" />}
              </div>
            }
          />
        )
      })}
    </div>
  )
}

export function UnsoldList() {
  const { roomId } = useLiveAuction()
  const list = useRoomList(roomId, "unsold")
  if (list.isPending) return <ListSkeleton rows={4} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  if (list.data.length === 0) return <EmptyState title="No unsold players" />
  return (
    <div className="divide-y">
      {list.data.map((player) => (
        <PlayerRow
          key={player.id}
          player={player}
          trailing={
            <p className="text-sm text-muted-foreground tabular-nums">Base {formatINR(player.player_snapshot.base_price)}</p>
          }
        />
      ))}
    </div>
  )
}

export function LiveLeaderboard() {
  const { roomId } = useLiveAuction()
  const live = useLiveAuctionStore((store) => store.leaderboard)
  const query = useLeaderboard(roomId)
  const entries = live ?? query.data
  if (!entries && query.isPending) return <ListSkeleton rows={4} />
  if (!entries && query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <LeaderboardTable entries={entries ?? []} />
}
