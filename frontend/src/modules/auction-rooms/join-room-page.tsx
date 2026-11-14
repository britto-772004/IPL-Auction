import { useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { EyeIcon, GavelIcon, Loader2Icon, LockIcon, ShieldIcon } from "lucide-react"
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router"
import { toast } from "sonner"

import { StatusBadge, TeamLogo } from "@/components/shared/identity"
import { ErrorState, LoadingState } from "@/components/shared/states"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiError, apiRequest, errorMessage } from "@/lib/api"
import { ROLE_LABELS } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useRoomSessionStore } from "@/stores/room-session-store"
import type { JoinResponse, RoomLookup } from "@/types/api"

type Choice = { role: "spectator" } | { role: "team_manager"; teamId: string }

export function JoinRoomPage() {
  const { roomCode = "" } = useParams()
  const [params] = useSearchParams()
  const invite = params.get("invite")
  const navigate = useNavigate()
  const sessions = useRoomSessionStore((state) => state.sessions)
  const saveSession = useRoomSessionStore((state) => state.save)
  const [displayName, setDisplayName] = useState("")
  const [secret, setSecret] = useState("")
  const [choice, setChoice] = useState<Choice>({ role: "spectator" })
  const [touched, setTouched] = useState(false)

  const lookup = useQuery({
    queryKey: ["room-lookup", roomCode, invite],
    queryFn: () =>
      apiRequest<RoomLookup>(`/auction-rooms/lookup/${encodeURIComponent(roomCode)}`, {
        auth: "none",
        query: { invite },
      }),
  })

  const join = useMutation({
    mutationFn: (room: RoomLookup) =>
      apiRequest<JoinResponse>(`/auction-rooms/${room.id}/join`, {
        method: "POST",
        auth: "none",
        body: {
          display_name: displayName.trim(),
          room_secret: secret || null,
          invite_token: invite,
          role: invite ? undefined : choice.role,
          team_id: !invite && choice.role === "team_manager" ? choice.teamId : null,
        },
      }),
    onSuccess: (result, room) => {
      saveSession(room.id, {
        token: result.session_token,
        participantId: result.participant.id,
        displayName: result.participant.display_name,
        role: result.participant.role,
        teamId: result.participant.team_id,
      })
      if (!result.participant.is_approved) toast.info("Joined. An admin must approve your team before you can bid.")
      else toast.success(`Welcome, ${result.participant.display_name}`)
      navigate(`/auction/${room.id}`, { replace: true })
    },
  })

  if (lookup.isPending) return <LoadingState label="Finding the room…" />
  if (lookup.isError) {
    return (
      <div className="mx-auto max-w-md">
        <ErrorState error={lookup.error} />
      </div>
    )
  }

  const room = lookup.data
  if (sessions[room.id] && !invite) return <Navigate to={`/auction/${room.id}`} replace />

  const inviteTeam = room.teams.find((team) => team.team_id === room.invite_team_id)
  const invalidInvite = Boolean(invite) && !room.invite_role
  const nameError = touched && displayName.trim().length < 2 ? "Enter at least 2 characters" : null
  const needsSecret = room.is_private && !room.invite_role
  const secretError = touched && needsSecret && !secret ? "Enter the room secret" : null
  const joinError = join.error instanceof ApiError ? join.error.message : join.error ? errorMessage(join.error) : null

  return (
    <div className="mx-auto max-w-lg">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <StatusBadge status={room.status} />
            {room.is_private && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <LockIcon className="size-3" /> Private
              </span>
            )}
          </div>
          <CardTitle className="text-xl">{room.room_name}</CardTitle>
          <CardDescription>Room code {room.room_code}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              setTouched(true)
              if (displayName.trim().length < 2 || (needsSecret && !secret) || invalidInvite) return
              join.mutate(room)
            }}
          >
            <FieldGroup>
              {invalidInvite && (
                <Alert variant="destructive">
                  <AlertDescription>This invite link is invalid or has been replaced. Ask the admin for a new one.</AlertDescription>
                </Alert>
              )}
              {room.invite_role && (
                <Alert>
                  {room.invite_role === "auctioneer" ? <GavelIcon /> : <ShieldIcon />}
                  <AlertDescription>
                    You're joining as <strong>{ROLE_LABELS[room.invite_role]}</strong>
                    {inviteTeam && (
                      <>
                        {" "}
                        for <strong>{inviteTeam.name}</strong>
                      </>
                    )}
                    .
                  </AlertDescription>
                </Alert>
              )}
              <Field data-invalid={Boolean(nameError)}>
                <FieldLabel htmlFor="display_name">Your name</FieldLabel>
                <Input
                  id="display_name"
                  autoFocus
                  maxLength={40}
                  value={displayName}
                  aria-invalid={Boolean(nameError)}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
                <FieldDescription>Shown to others in the room.</FieldDescription>
                {nameError && <FieldError>{nameError}</FieldError>}
              </Field>
              {needsSecret && (
                <Field data-invalid={Boolean(secretError)}>
                  <FieldLabel htmlFor="secret">Room secret</FieldLabel>
                  <Input
                    id="secret"
                    type="password"
                    autoComplete="off"
                    value={secret}
                    aria-invalid={Boolean(secretError)}
                    onChange={(event) => setSecret(event.target.value)}
                  />
                  {secretError && <FieldError>{secretError}</FieldError>}
                </Field>
              )}
              {!room.invite_role && (
                <Field>
                  <FieldLabel>Join as</FieldLabel>
                  <div className="grid gap-2">
                    <button
                      type="button"
                      onClick={() => setChoice({ role: "spectator" })}
                      className={cn(
                        "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                        choice.role === "spectator" ? "border-primary bg-primary/5" : "hover:bg-muted",
                      )}
                    >
                      <EyeIcon className="size-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">Spectator</p>
                        <p className="text-xs text-muted-foreground">Watch the auction live.</p>
                      </div>
                    </button>
                    {room.teams.map((team) => {
                      const active = choice.role === "team_manager" && choice.teamId === team.team_id
                      return (
                        <button
                          key={team.team_id}
                          type="button"
                          onClick={() => setChoice({ role: "team_manager", teamId: team.team_id })}
                          className={cn(
                            "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                            active ? "border-primary bg-primary/5" : "hover:bg-muted",
                          )}
                        >
                          <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} />
                          <div>
                            <p className="text-sm font-medium">Manage {team.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {room.require_approval ? "Bid after an admin approves you." : "Bid for this team."}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </Field>
              )}
              {joinError && (
                <Alert variant="destructive">
                  <AlertDescription>{joinError}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" size="lg" disabled={join.isPending || invalidInvite}>
                {join.isPending && <Loader2Icon className="animate-spin" />}
                Join room
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
