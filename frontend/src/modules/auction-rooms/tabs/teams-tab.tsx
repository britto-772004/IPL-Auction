import { useState } from "react"
import { ImageIcon, Loader2Icon, PlusIcon, ShieldIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { ImageUpload } from "@/components/shared/image-upload"
import { TeamLogo } from "@/components/shared/identity"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { errorMessage } from "@/lib/api"
import { formatINR } from "@/lib/format"
import { useAddTeams, useRemoveTeam, useRoomTeams, useUpdateRoomTeam } from "@/modules/auction-rooms/api"
import { useAllActiveTeams } from "@/modules/teams/api"
import type { Room, RoomTeam } from "@/types/api"

function AddTeamsDialog({
  open,
  onOpenChange,
  roomId,
  existing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  roomId: string
  existing: Set<string>
}) {
  const teams = useAllActiveTeams()
  const add = useAddTeams(roomId)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const available = (teams.data ?? []).filter((team) => !existing.has(team.id))

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add teams</DialogTitle>
          <DialogDescription>Each team starts with the room's full purse.</DialogDescription>
        </DialogHeader>
        {teams.isPending ? (
          <ListSkeleton rows={3} />
        ) : available.length === 0 ? (
          <EmptyState title="No more active teams" description="Create or reactivate teams on the Teams page." />
        ) : (
          <div className="space-y-1">
            {available.map((team) => (
              <label
                key={team.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted"
              >
                <Checkbox checked={selected.has(team.id)} onCheckedChange={() => toggle(team.id)} />
                <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} />
                <span className="font-medium">{team.name}</span>
              </label>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setSelected(new Set(available.map((team) => team.id)))}
            disabled={available.length === 0}
          >
            Select all
          </Button>
          <Button
            disabled={selected.size === 0 || add.isPending}
            onClick={() =>
              add.mutate([...selected], {
                onSuccess: (result) => {
                  toast.success(`Added ${result.added} team(s)`)
                  setSelected(new Set())
                  onOpenChange(false)
                },
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
          >
            {add.isPending && <Loader2Icon className="animate-spin" />}
            Add {selected.size || ""} team{selected.size === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LogoDialog({ team, roomId, onClose }: { team: RoomTeam | null; roomId: string; onClose: () => void }) {
  return (
    <Dialog open={team !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {team && <LogoForm key={team.id} team={team} roomId={roomId} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function LogoForm({ team, roomId, onClose }: { team: RoomTeam; roomId: string; onClose: () => void }) {
  const update = useUpdateRoomTeam(roomId)
  const [logo, setLogo] = useState<string | null>(team.logo_url)

  const save = (value: string | null, message: string) =>
    update.mutate(
      { teamId: team.team_id, logo: value },
      {
        onSuccess: () => {
          toast.success(message)
          onClose()
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    )

  return (
    <>
      <DialogHeader>
        <DialogTitle>Room logo for {team.name}</DialogTitle>
        <DialogDescription>Overrides the team's master logo in this room only.</DialogDescription>
      </DialogHeader>
      <ImageUpload value={logo} onChange={setLogo} label="Logo" />
      <DialogFooter>
        <Button variant="outline" disabled={update.isPending} onClick={() => save(null, "Using the master logo")}>
          Use master logo
        </Button>
        <Button disabled={update.isPending} onClick={() => save(logo, "Logo updated")}>
          Save logo
        </Button>
      </DialogFooter>
    </>
  )
}

export function TeamsTab({ room, editable }: { room: Room; editable: boolean }) {
  const teams = useRoomTeams(room.id)
  const remove = useRemoveTeam(room.id)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<RoomTeam | null>(null)
  const [logoTeam, setLogoTeam] = useState<RoomTeam | null>(null)

  if (teams.isError) return <ErrorState error={teams.error} onRetry={() => teams.refetch()} />
  if (teams.isPending) return <ListSkeleton rows={3} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {teams.data.length} team{teams.data.length === 1 ? "" : "s"} · at least 2 needed to start
        </p>
        {editable && (
          <Button onClick={() => setAdding(true)}>
            <PlusIcon /> Add teams
          </Button>
        )}
      </div>

      {teams.data.length === 0 ? (
        <EmptyState icon={ShieldIcon} title="No teams in this room" description="Add the franchises that will bid." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {teams.data.map((team) => (
            <Card key={team.id} size="sm">
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{team.name}</p>
                    <p className="text-xs text-muted-foreground">{team.home_ground.city}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label="Room logo" onClick={() => setLogoTeam(team)}>
                    <ImageIcon />
                  </Button>
                  {editable && (
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${team.name}`} onClick={() => setRemoving(team)}>
                      <Trash2Icon />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-muted/60 p-2">
                    <p className="text-muted-foreground">Remaining</p>
                    <p className="font-semibold tabular-nums">{formatINR(team.purse.remaining_amount)}</p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2">
                    <p className="text-muted-foreground">Squad</p>
                    <p className="font-semibold tabular-nums">
                      {team.squad.total_players}/{room.settings.maximum_players}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2">
                    <p className="text-muted-foreground">Overseas</p>
                    <p className="font-semibold tabular-nums">
                      {team.squad.foreign_players}/{room.settings.maximum_foreign_players}
                    </p>
                  </div>
                </div>
                {room.auction_state.status === "completed" && (
                  <Badge variant={team.eligibility.is_eligible ? "secondary" : "destructive"}>
                    {team.eligibility.is_eligible ? "Squad eligible" : team.eligibility.issues.join("; ")}
                  </Badge>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AddTeamsDialog
        open={adding}
        onOpenChange={setAdding}
        roomId={room.id}
        existing={new Set(teams.data.map((team) => team.team_id))}
      />
      <LogoDialog team={logoTeam} roomId={room.id} onClose={() => setLogoTeam(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.name}?`}
        description="Participants assigned to this team become spectators."
        confirmLabel="Remove team"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.team_id, {
            onSuccess: () => toast.success("Team removed"),
            onError: (error) => toast.error(errorMessage(error)),
            onSettled: () => setRemoving(null),
          })
        }
      />
    </div>
  )
}
