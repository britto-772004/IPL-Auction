import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon, CheckIcon, LockIcon, SaveIcon, SendIcon, SparklesIcon, StarIcon } from "lucide-react"
import { useParams } from "react-router"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CategoryBadge, OverseasBadge, PlayerAvatar, TeamLogo } from "@/components/shared/identity"
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/states"
import { ThemeToggle } from "@/components/theme/theme-toggle"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { apiRequest, errorMessage } from "@/lib/api"
import { CATEGORIES, CATEGORY_LABELS, CATEGORY_SHORT, formatINR } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { FullState, Lineup, LineupStatus, RoomPlayer, Squad } from "@/types/api"

const XI_SIZE = 11
const STATUS_LABELS: Record<LineupStatus, string> = {
  not_started: "Not started",
  draft: "Draft",
  submitted: "Submitted",
  locked: "Locked",
}

function useLineupData(roomId: string, teamId: string) {
  const auth = { roomId }
  const state = useQuery({
    queryKey: ["lineup-page", roomId, "state"],
    queryFn: () => apiRequest<FullState>(`/auction-rooms/${roomId}/state`, { auth }),
  })
  const squad = useQuery({
    queryKey: ["lineup-page", roomId, teamId, "squad"],
    queryFn: () => apiRequest<Squad>(`/auction-rooms/${roomId}/teams/${teamId}/squad`, { auth }),
  })
  const lineup = useQuery({
    queryKey: ["lineup-page", roomId, teamId, "lineup"],
    queryFn: () => apiRequest<Lineup>(`/auction-rooms/${roomId}/teams/${teamId}/lineup`, { auth }),
  })
  return { state, squad, lineup }
}

export function LineupPage() {
  const { roomId = "", teamId = "" } = useParams()
  const { state, squad, lineup } = useLineupData(roomId, teamId)

  const query = [state, squad, lineup].find((item) => item.isError)
  if (query) return <ErrorState error={query.error} className="m-4" />
  if (!state.data || !squad.data || !lineup.data) return <LoadingState className="min-h-svh" />

  return (
    <LineupBuilder
      key={lineup.data.updated_at ?? "new"}
      roomId={roomId}
      teamId={teamId}
      state={state.data}
      squad={squad.data}
      lineup={lineup.data}
    />
  )
}

function LineupBuilder({
  roomId,
  teamId,
  state,
  squad,
  lineup,
}: {
  roomId: string
  teamId: string
  state: FullState
  squad: Squad
  lineup: Lineup
}) {
  const client = useQueryClient()
  const [xi, setXi] = useState<string[]>(lineup.playing_xi)
  const [impact, setImpact] = useState<string | null>(lineup.impact_player_id)
  const [confirmSubmit, setConfirmSubmit] = useState(false)

  const isAdmin = state.is_admin
  const isManager = state.me?.role === "team_manager" && state.me.team_id === teamId && state.me.is_approved
  const completed = state.room.status === "completed"
  const editable =
    completed && (isAdmin || isManager) && lineup.status !== "locked" && (lineup.status !== "submitted" || isAdmin)

  const save = useMutation({
    mutationFn: (submit: boolean) =>
      apiRequest<Lineup>(`/auction-rooms/${roomId}/teams/${teamId}/lineup${submit ? "/submit" : ""}`, {
        method: submit ? "POST" : "PUT",
        auth: { roomId },
        body: { playing_xi: xi, impact_player_id: impact },
      }),
    onSuccess: (result, submit) => {
      client.setQueryData(["lineup-page", roomId, teamId, "lineup"], result)
      toast.success(submit ? "Lineup submitted" : "Draft saved")
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const byId = new Map(squad.players.map((player) => [player.id, player]))
  const selectedXi = xi.map((id) => byId.get(id)).filter((player): player is RoomPlayer => Boolean(player))
  const xiOverseas = selectedXi.filter((player) => player.player_snapshot.is_overseas).length
  const composition = CATEGORIES.map((category) => ({
    category,
    count: selectedXi.filter((player) => player.player_snapshot.category === category).length,
  }))
  const problems: string[] = []
  if (xi.length !== XI_SIZE) problems.push(`Pick ${XI_SIZE - xi.length > 0 ? XI_SIZE - xi.length + " more" : "only 11"} for the XI`)
  if (!impact) problems.push("Choose an impact player")
  if (squad.players.length < XI_SIZE + 1) problems.push("Your squad needs at least 12 players")

  const toggleXi = (id: string) => {
    if (!editable) return
    if (xi.includes(id)) setXi(xi.filter((item) => item !== id))
    else if (xi.length >= XI_SIZE) toast.error("The playing XI already has 11 players")
    else {
      setXi([...xi, id])
      if (impact === id) setImpact(null)
    }
  }
  const chooseImpact = (id: string) => {
    if (!editable) return
    setImpact(impact === id ? null : id)
    if (xi.includes(id)) setXi(xi.filter((item) => item !== id))
  }

  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <ButtonLink to={isAdmin ? `/rooms/${roomId}?tab=lineups` : `/auction/${roomId}`} variant="ghost" size="icon" aria-label="Back">
            <ArrowLeftIcon />
          </ButtonLink>
          <TeamLogo name={squad.team.name} shortName={squad.team.short_name} logoUrl={squad.team.logo_url} color={squad.team.primary_color} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading font-semibold">{squad.team.name}</p>
            <p className="text-xs text-muted-foreground">Playing XI & impact player</p>
          </div>
          <Badge variant={lineup.status === "submitted" || lineup.status === "locked" ? "default" : "secondary"}>
            {lineup.status === "locked" && <LockIcon />}
            {STATUS_LABELS[lineup.status]}
          </Badge>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-4 pb-28">
        {!completed && (
          <Alert>
            <AlertDescription>Lineups open once the auction is completed.</AlertDescription>
          </Alert>
        )}
        {completed && !editable && (
          <Alert>
            <AlertDescription>
              {lineup.status === "locked"
                ? "The admin locked this lineup."
                : lineup.status === "submitted"
                  ? "Submitted. Ask the admin to reopen it if you need changes."
                  : "Only this team's approved manager or an admin can edit the lineup."}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
          <Card>
            <CardHeader>
              <CardTitle>Squad ({squad.players.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {squad.players.length === 0 ? (
                <EmptyState title="This team bought no players" />
              ) : (
                <div className="space-y-4">
                  {CATEGORIES.filter((category) => squad.by_category[category].length > 0).map((category) => (
                    <section key={category}>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {CATEGORY_LABELS[category]}
                      </h3>
                      <div className="divide-y rounded-lg border">
                        {squad.by_category[category].map((player) => {
                          const inXi = xi.includes(player.id)
                          const isImpact = impact === player.id
                          return (
                            <div
                              key={player.id}
                              className={cn("flex items-center gap-3 px-3 py-2", inXi && "bg-primary/5", isImpact && "bg-gold/10")}
                            >
                              <PlayerAvatar name={player.player_snapshot.full_name} imageUrl={player.player_snapshot.profile_image} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">{player.player_snapshot.full_name}</p>
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  {player.player_snapshot.is_overseas && <OverseasBadge />}
                                  <span>{formatINR(player.sale?.sold_price)}</span>
                                </div>
                              </div>
                              <Button
                                size="sm"
                                variant={inXi ? "default" : "outline"}
                                disabled={!editable}
                                aria-pressed={inXi}
                                onClick={() => toggleXi(player.id)}
                              >
                                {inXi ? <CheckIcon /> : null} XI
                              </Button>
                              <Button
                                size="sm"
                                variant={isImpact ? "secondary" : "ghost"}
                                className={cn(isImpact && "bg-gold text-gold-foreground hover:bg-gold/80")}
                                disabled={!editable}
                                aria-pressed={isImpact}
                                aria-label="Impact player"
                                onClick={() => chooseImpact(player.id)}
                              >
                                <SparklesIcon />
                                <span className="hidden sm:inline">Impact</span>
                              </Button>
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4 md:sticky md:top-18 md:self-start">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Playing XI
                  <span className={cn("tabular-nums", xi.length === XI_SIZE ? "text-success" : "text-muted-foreground")}>
                    {xi.length}/{XI_SIZE}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-4 gap-1 text-center text-xs">
                  {composition.map(({ category, count }) => (
                    <div key={category} className="rounded-md bg-muted/60 py-1">
                      <p className="text-muted-foreground">{CATEGORY_SHORT[category]}</p>
                      <p className="font-semibold tabular-nums">{count}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{xiOverseas} overseas in the XI</p>
                <ol className="space-y-1">
                  {selectedXi.map((player, index) => (
                    <li key={player.id} className="flex items-center gap-2 text-sm">
                      <span className="w-5 text-right text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{player.player_snapshot.full_name}</span>
                      <CategoryBadge category={player.player_snapshot.category} short />
                    </li>
                  ))}
                </ol>
                <div className="rounded-lg border border-dashed p-2 text-sm">
                  <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <StarIcon className="size-3" /> Impact player
                  </p>
                  <p className="font-medium">{impact ? byId.get(impact)?.player_snapshot.full_name : "Not chosen"}</p>
                </div>
                {problems.length > 0 && editable && (
                  <ul className="list-disc pl-4 text-xs text-muted-foreground">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-5xl gap-2">
            <Button variant="outline" size="lg" className="flex-1 sm:flex-none" disabled={save.isPending} onClick={() => save.mutate(false)}>
              <SaveIcon /> Save draft
            </Button>
            <Button
              size="lg"
              className="flex-1 sm:ml-auto sm:flex-none"
              disabled={save.isPending || problems.length > 0}
              onClick={() => setConfirmSubmit(true)}
            >
              <SendIcon /> Submit lineup
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title="Submit this lineup?"
        description="It becomes visible on the public results page. You can't change it unless the admin reopens it."
        confirmLabel="Submit"
        pending={save.isPending}
        onConfirm={() => save.mutate(true, { onSettled: () => setConfirmSubmit(false) })}
      />
    </div>
  )
}
