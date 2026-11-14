import { ArrowRightIcon, BanknoteIcon, ShieldIcon, TrophyIcon, UsersIcon, XCircleIcon } from "lucide-react"
import { Link, useParams } from "react-router"

import { CopyButton } from "@/components/shared/copy-button"
import { TeamLogo } from "@/components/shared/identity"
import { EmptyState, ErrorState, ListSkeleton, LoadingState } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CATEGORIES, CATEGORY_LABELS, formatDateTime, formatINR } from "@/lib/format"
import { LeaderboardTable } from "@/modules/leaderboard/leaderboard-table"
import { usePublicLeaderboard, usePublicSummary, usePublicTeams } from "@/modules/public-results/api"
import { PlayerRow } from "@/modules/squads/squad-view"

function Stat({ label, value, icon: Icon }: { label: string; value: React.ReactNode; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card size="sm">
      <CardContent className="flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-heading text-lg font-semibold tabular-nums">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function TeamsGrid({ roomId }: { roomId: string }) {
  const teams = usePublicTeams(roomId)
  if (teams.isPending) return <ListSkeleton rows={4} />
  if (teams.isError) return <ErrorState error={teams.error} onRetry={() => teams.refetch()} />
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {teams.data.map(({ team, lineup }) => (
        <Link key={team.team_id} to={`/results/${roomId}/teams/${team.team_id}`} className="group">
          <Card size="sm" className="h-full overflow-hidden transition-shadow group-hover:ring-primary/40">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${team.primary_color}, ${team.secondary_color})` }} />
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold group-hover:text-primary">{team.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {team.squad.total_players} players · {team.squad.foreign_players} overseas
                  </p>
                </div>
                <ArrowRightIcon className="size-4 text-muted-foreground" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted/60 p-2">
                  <p className="text-muted-foreground">Spent</p>
                  <p className="font-semibold tabular-nums">{formatINR(team.purse.spent_amount)}</p>
                </div>
                <div className="rounded-lg bg-muted/60 p-2">
                  <p className="text-muted-foreground">Remaining</p>
                  <p className="font-semibold tabular-nums">{formatINR(team.purse.remaining_amount)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {team.eligibility.is_eligible ? (
                  <Badge variant="secondary" className="bg-success/15 text-success">
                    Eligible squad
                  </Badge>
                ) : (
                  <Badge variant="destructive" title={team.eligibility.issues.join("; ")}>
                    {team.eligibility.issues[0]}
                  </Badge>
                )}
                <Badge variant="outline">{lineup ? "Playing XI submitted" : "No playing XI yet"}</Badge>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  )
}

export function ResultsPage() {
  const { roomId = "" } = useParams()
  const summary = usePublicSummary(roomId)
  const leaderboard = usePublicLeaderboard(roomId)

  if (summary.isPending) return <LoadingState label="Loading results…" />
  if (summary.isError) return <ErrorState error={summary.error} className="mx-auto max-w-lg" />

  const { room, totals, category_distribution: distribution } = summary.data
  const maxCategory = Math.max(1, ...CATEGORIES.map((category) => distribution[category]))

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Auction results</p>
          <h1 className="font-heading text-2xl font-bold">{room.room_name}</h1>
          <p className="text-sm text-muted-foreground">Completed {formatDateTime(room.completed_at)}</p>
        </div>
        <CopyButton value={window.location.href} label="Share link" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Teams" value={totals.teams} icon={ShieldIcon} />
        <Stat label="Players sold" value={totals.players_sold} icon={UsersIcon} />
        <Stat label="Unsold" value={totals.players_unsold} icon={XCircleIcon} />
        <Stat label="Total spent" value={formatINR(totals.total_spent)} icon={BanknoteIcon} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Tabs defaultValue="teams">
          <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
            <TabsTrigger value="teams">Teams</TabsTrigger>
            <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
            <TabsTrigger value="sold">Sold ({totals.players_sold})</TabsTrigger>
            <TabsTrigger value="unsold">Unsold ({totals.players_unsold})</TabsTrigger>
          </TabsList>
          <TabsContent value="teams" className="pt-3">
            <TeamsGrid roomId={roomId} />
          </TabsContent>
          <TabsContent value="leaderboard" className="pt-3">
            <Card>
              <CardContent>
                {leaderboard.isPending ? <ListSkeleton /> : <LeaderboardTable entries={leaderboard.data ?? []} />}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="sold" className="pt-3">
            <Card>
              <CardContent className="divide-y">
                {summary.data.sold.length === 0 ? (
                  <EmptyState title="No players were sold" />
                ) : (
                  summary.data.sold.map((player) => <PlayerRow key={player.id} player={player} />)
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="unsold" className="pt-3">
            <Card>
              <CardContent className="divide-y">
                {summary.data.unsold.length === 0 ? (
                  <EmptyState title="Every player was sold" />
                ) : (
                  summary.data.unsold.map((player) => (
                    <PlayerRow
                      key={player.id}
                      player={player}
                      trailing={<span className="text-xs text-muted-foreground">Base {formatINR(player.player_snapshot.base_price)}</span>}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrophyIcon className="size-4 text-gold" /> Highest-priced players
              </CardTitle>
              <CardDescription>Top {Math.min(5, summary.data.top_buys.length)} buys</CardDescription>
            </CardHeader>
            <CardContent>
              <LeaderboardTable entries={summary.data.top_buys} limit={5} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Players bought by category</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {CATEGORIES.map((category) => (
                <div key={category} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{CATEGORY_LABELS[category]}</span>
                    <span className="tabular-nums text-muted-foreground">{distribution[category]}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(distribution[category] / maxCategory) * 100}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
