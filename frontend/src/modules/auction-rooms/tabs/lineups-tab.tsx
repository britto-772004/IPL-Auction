import { LockIcon, PencilIcon, UnlockIcon } from "lucide-react"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { TeamLogo } from "@/components/shared/identity"
import { ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { errorMessage } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import { useLineupAdminAction, useRoomTeams, useTeamLineups } from "@/modules/auction-rooms/api"
import type { LineupStatus, Room } from "@/types/api"

const LINEUP_LABELS: Record<LineupStatus, string> = {
  not_started: "Not started",
  draft: "Draft",
  submitted: "Submitted",
  locked: "Locked",
}

export function LineupsTab({ room }: { room: Room }) {
  const teams = useRoomTeams(room.id)
  const teamIds = (teams.data ?? []).map((team) => team.team_id)
  const lineups = useTeamLineups(room.id, teamIds, teams.isSuccess)
  const action = useLineupAdminAction(room.id)

  if (teams.isError || lineups.isError) return <ErrorState error={teams.error ?? lineups.error} />
  if (teams.isPending || lineups.isPending) return <ListSkeleton rows={4} />

  const byTeam = new Map(lineups.data.map((lineup) => [lineup.team_id, lineup]))

  return (
    <Card className="divide-y p-0">
      {teams.data.map((team) => {
        const lineup = byTeam.get(team.team_id)
        const status = lineup?.status ?? "not_started"
        return (
          <div key={team.team_id} className="flex flex-wrap items-center gap-3 px-3 py-3">
            <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{team.name}</p>
              <p className="text-xs text-muted-foreground">
                {team.squad.total_players} players
                {lineup?.submitted_at && ` · submitted ${formatDateTime(lineup.submitted_at)}`}
              </p>
            </div>
            <Badge variant={status === "submitted" || status === "locked" ? "default" : "secondary"}>
              {LINEUP_LABELS[status]}
            </Badge>
            <div className="flex gap-1">
              <ButtonLink to={`/auction/${room.id}/lineup/${team.team_id}`} variant="outline" size="sm">
                <PencilIcon /> {status === "locked" ? "View" : "Edit"}
              </ButtonLink>
              {status === "submitted" && (
                <Button
                  size="sm"
                  onClick={() =>
                    action.mutate(
                      { teamId: team.team_id, action: "lock" },
                      { onSuccess: () => toast.success("Lineup locked"), onError: (error) => toast.error(errorMessage(error)) },
                    )
                  }
                >
                  <LockIcon /> Lock
                </Button>
              )}
              {(status === "submitted" || status === "locked") && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    action.mutate(
                      { teamId: team.team_id, action: "reopen" },
                      { onSuccess: () => toast.success("Lineup reopened"), onError: (error) => toast.error(errorMessage(error)) },
                    )
                  }
                >
                  <UnlockIcon /> Reopen
                </Button>
              )}
            </div>
          </div>
        )
      })}
    </Card>
  )
}
