import { useState } from "react"
import { ChevronRightIcon } from "lucide-react"

import { TeamLogo } from "@/components/shared/identity"
import { ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { formatINR } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useSquad } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import { EligibilityNote, SquadByCategory, TeamSummaryStats } from "@/modules/squads/squad-view"
import type { RoomTeam } from "@/types/api"

function SquadSheet({ team, onClose }: { team: RoomTeam | null; onClose: () => void }) {
  const { roomId } = useLiveAuction()
  const state = useLiveAuctionStore((store) => store.state)
  const squad = useSquad(roomId, team?.team_id ?? null)
  const liveTeam = state?.teams.find((item) => item.team_id === team?.team_id) ?? team

  return (
    <Sheet open={team !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {liveTeam && state && (
          <>
            <SheetHeader>
              <div className="flex items-center gap-3">
                <TeamLogo name={liveTeam.name} shortName={liveTeam.short_name} logoUrl={liveTeam.logo_url} color={liveTeam.primary_color} size="lg" />
                <div>
                  <SheetTitle>{liveTeam.name}</SheetTitle>
                  <SheetDescription>{liveTeam.home_ground.stadium}</SheetDescription>
                </div>
              </div>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <TeamSummaryStats team={liveTeam} settings={state.room.settings} />
              {state.room.status === "completed" && <EligibilityNote team={liveTeam} />}
              {squad.isPending ? (
                <ListSkeleton rows={4} />
              ) : squad.isError ? (
                <ErrorState error={squad.error} onRetry={() => squad.refetch()} />
              ) : (
                <SquadByCategory byCategory={squad.data.by_category} />
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

export function TeamsPanel({ className }: { className?: string }) {
  const state = useLiveAuctionStore((store) => store.state)
  const myTeamId = useLiveAuctionStore((store) => store.me?.team_id ?? null)
  const [selected, setSelected] = useState<RoomTeam | null>(null)

  if (!state) return null
  const leaderId = state.auction_state.current_bid_team_id
  const teams = [...state.teams].sort((a, b) =>
    a.team_id === myTeamId ? -1 : b.team_id === myTeamId ? 1 : a.name.localeCompare(b.name),
  )
  const settings = state.room.settings

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="bg-gradient-to-r from-primary to-pink bg-clip-text text-lg font-bold text-transparent">Teams</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {teams.map((team) => {
          const spent = team.purse.initial_amount ? (team.purse.spent_amount / team.purse.initial_amount) * 100 : 0
          return (
            <button
              key={team.team_id}
              type="button"
              onClick={() => setSelected(team)}
              className={cn(
                "relative w-full overflow-hidden rounded-2xl border border-primary/10 bg-card/60 p-3 pl-4 text-left transition-all hover:-translate-y-px hover:border-primary/30 hover:shadow-md",
                team.team_id === leaderId && "border-primary/60 bg-primary/8 shadow-lg shadow-primary/20 ring-2 ring-primary/30",
                team.team_id === myTeamId && "bg-gradient-to-r from-primary/10 to-transparent",
              )}
            >
              <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(${team.primary_color}, ${team.secondary_color})` }} />
              <div className="flex items-center gap-2.5">
                <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {team.name}
                    {team.team_id === myTeamId && <Badge variant="secondary">You</Badge>}
                    {team.team_id === leaderId && <Badge>Leading</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {team.squad.total_players}/{settings.maximum_players} players · {team.squad.foreign_players}/
                    {settings.maximum_foreign_players} overseas
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold tabular-nums">{formatINR(team.purse.remaining_amount)}</p>
                  <p className="text-[11px] text-muted-foreground">left</p>
                </div>
                <ChevronRightIcon className="size-4 text-muted-foreground" />
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${spent}%`, background: `linear-gradient(90deg, ${team.primary_color}, ${team.secondary_color})` }} />
              </div>
              <div className="mt-1.5 flex gap-3 text-[11px] text-muted-foreground tabular-nums">
                <span>BAT {team.category_counts.batsman}</span>
                <span>WK {team.category_counts.wicket_keeper}</span>
                <span>AR {team.category_counts.all_rounder}</span>
                <span>BOWL {team.category_counts.bowler}</span>
                <span className="ml-auto">spent {formatINR(team.purse.spent_amount)}</span>
              </div>
            </button>
          )
        })}
      </CardContent>
      <SquadSheet team={selected} onClose={() => setSelected(null)} />
    </Card>
  )
}
