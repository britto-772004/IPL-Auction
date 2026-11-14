import { useState } from "react"
import { CheckIcon, MoreVerticalIcon, UserMinusIcon, UsersIcon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { errorMessage } from "@/lib/api"
import { ROLE_LABELS, formatDateTime } from "@/lib/format"
import { useParticipants, useRemoveParticipant, useRoomTeams, useUpdateParticipant } from "@/modules/auction-rooms/api"
import type { Participant, Room } from "@/types/api"

export function ParticipantsTab({ room }: { room: Room }) {
  const participants = useParticipants(room.id)
  const teams = useRoomTeams(room.id)
  const update = useUpdateParticipant(room.id)
  const remove = useRemoveParticipant(room.id)
  const [removing, setRemoving] = useState<Participant | null>(null)

  if (participants.isError) return <ErrorState error={participants.error} onRetry={() => participants.refetch()} />
  if (participants.isPending) return <ListSkeleton rows={4} />

  const teamName = (teamId: string | null) => teams.data?.find((team) => team.team_id === teamId)?.name
  const pending = participants.data.filter((participant) => !participant.is_approved)

  const change = (participant: Participant, changes: Parameters<typeof update.mutate>[0]["changes"], message: string) =>
    update.mutate(
      { id: participant.id, changes },
      { onSuccess: () => toast.success(message), onError: (error) => toast.error(errorMessage(error)) },
    )

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {participants.data.length} joined · {participants.data.filter((p) => p.is_connected).length} online
        {pending.length > 0 && ` · ${pending.length} awaiting approval`}
      </p>
      {participants.data.length === 0 ? (
        <EmptyState icon={UsersIcon} title="Nobody has joined yet" description="Share the room link or invite links from the Access tab." />
      ) : (
        <Card className="divide-y p-0">
          {participants.data.map((participant) => (
            <div key={participant.id} className="flex items-center gap-3 px-3 py-2.5">
              <span
                className={`size-2 shrink-0 rounded-full ${participant.is_connected ? "bg-success" : "bg-muted-foreground/40"}`}
                title={participant.is_connected ? "Online" : "Offline"}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{participant.display_name}</p>
                <p className="text-xs text-muted-foreground">
                  {ROLE_LABELS[participant.role]}
                  {participant.team_id && ` · ${teamName(participant.team_id) ?? "Team"}`} · joined {formatDateTime(participant.joined_at)}
                </p>
              </div>
              {!participant.is_approved && (
                <Button size="sm" onClick={() => change(participant, { is_approved: true }, `${participant.display_name} approved`)}>
                  <CheckIcon /> Approve
                </Button>
              )}
              {participant.is_approved && participant.role === "team_manager" && <Badge variant="secondary">Approved</Badge>}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Manage ${participant.display_name}`} />}>
                  <MoreVerticalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Assign</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => change(participant, { role: "spectator", team_id: null }, "Now a spectator")}>
                      Spectator
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => change(participant, { role: "auctioneer", team_id: null, is_approved: true }, "Now auctioneer")}>
                      Auctioneer
                    </DropdownMenuItem>
                    {(teams.data ?? []).map((team) => (
                      <DropdownMenuItem
                        key={team.team_id}
                        onClick={() =>
                          change(participant, { role: "team_manager", team_id: team.team_id, is_approved: true }, `Assigned to ${team.name}`)
                        }
                      >
                        Manager · {team.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  {participant.is_approved && participant.role === "team_manager" && (
                    <DropdownMenuItem onClick={() => change(participant, { is_approved: false }, "Approval revoked")}>
                      Revoke approval
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem variant="destructive" onClick={() => setRemoving(participant)}>
                    <UserMinusIcon /> Remove from room
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </Card>
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.display_name}?`}
        description="Their session ends immediately. They can rejoin only with a valid link or secret."
        confirmLabel="Remove"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => toast.success("Participant removed"),
            onError: (error) => toast.error(errorMessage(error)),
            onSettled: () => setRemoving(null),
          })
        }
      />
    </div>
  )
}
