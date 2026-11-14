import { ArrowLeftIcon, MapPinIcon, SparklesIcon } from "lucide-react"
import { useParams } from "react-router"

import { ButtonLink } from "@/components/shared/button-link"
import { CategoryBadge, TeamLogo } from "@/components/shared/identity"
import { ErrorState, LoadingState } from "@/components/shared/states"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { usePublicSummary, usePublicTeam } from "@/modules/public-results/api"
import { EligibilityNote, SquadByCategory, TeamSummaryStats } from "@/modules/squads/squad-view"

export function TeamResultsPage() {
  const { roomId = "", teamId = "" } = useParams()
  const team = usePublicTeam(roomId, teamId)
  const summary = usePublicSummary(roomId)

  if (team.isPending || summary.isPending) return <LoadingState />
  if (team.isError) return <ErrorState error={team.error} className="mx-auto max-w-lg" />
  if (summary.isError) return <ErrorState error={summary.error} className="mx-auto max-w-lg" />

  const { team: info, lineup } = team.data

  return (
    <div className="space-y-5">
      <ButtonLink to={`/results/${roomId}`} variant="ghost" size="sm">
        <ArrowLeftIcon /> All teams
      </ButtonLink>

      <Card className="overflow-hidden">
        <div className="h-2" style={{ background: `linear-gradient(90deg, ${info.primary_color}, ${info.secondary_color})` }} />
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <TeamLogo name={info.name} shortName={info.short_name} logoUrl={info.logo_url} color={info.primary_color} size="xl" />
          <div className="flex-1">
            <h1 className="font-heading text-2xl font-bold">{info.name}</h1>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPinIcon className="size-3.5" />
              {info.home_ground.stadium}, {info.home_ground.city}, {info.home_ground.state}, {info.home_ground.country}
            </p>
          </div>
          <div className="sm:w-72">
            <EligibilityNote team={info} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Squad ({team.data.players.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <SquadByCategory byCategory={team.data.by_category} />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Auction summary</CardTitle>
            </CardHeader>
            <CardContent>
              <TeamSummaryStats team={info} settings={summary.data.room.settings} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Proposed playing XI</CardTitle>
              <CardDescription>{lineup ? (lineup.status === "locked" ? "Locked by the admin" : "Submitted by the team") : "Not submitted yet"}</CardDescription>
            </CardHeader>
            <CardContent>
              {lineup ? (
                <div className="space-y-3">
                  <ol className="space-y-1.5">
                    {lineup.playing_xi.map((player, index) => (
                      <li key={player.id} className="flex items-center gap-2 text-sm">
                        <span className="w-5 text-right text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                        <span className="min-w-0 flex-1 truncate">{player.player_snapshot.full_name}</span>
                        <CategoryBadge category={player.player_snapshot.category} short />
                      </li>
                    ))}
                  </ol>
                  {lineup.impact_player && (
                    <div className="flex items-center gap-2 rounded-lg bg-gold/15 px-3 py-2 text-sm">
                      <SparklesIcon className="size-4 text-gold-foreground dark:text-gold" />
                      <span className="text-xs text-muted-foreground">Impact player</span>
                      <span className="ml-auto font-medium">{lineup.impact_player.player_snapshot.full_name}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">The team hasn't submitted its playing XI.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
