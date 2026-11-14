import { useState } from "react"
import { GavelIcon, KeyRoundIcon, LinkIcon, RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CopyButton } from "@/components/shared/copy-button"
import { ErrorState, ListSkeleton } from "@/components/shared/states"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { errorMessage } from "@/lib/api"
import { useInvites, useRotateInvites } from "@/modules/auction-rooms/api"
import type { Room } from "@/types/api"

function LinkRow({ label, url, icon: Icon }: { label: string; url: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">{label}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{url}</p>
        </div>
      </div>
      <CopyButton value={url} label="Copy link" />
    </div>
  )
}

export function AccessTab({ room }: { room: Room }) {
  const closed = room.auction_state.status === "cancelled"
  const invites = useInvites(room.id, !closed)
  const rotate = useRotateInvites(room.id)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const origin = window.location.origin
  const joinUrl = `${origin}/join/${room.room_code}`

  return (
    <div className="space-y-4">
      {room.auction_state.status === "draft" && (
        <Alert>
          <AlertDescription>Links work once you open the lobby. Until then, people see "room not open yet".</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Room link</CardTitle>
          <CardDescription>
            {room.access.is_private
              ? "Anyone with this link and the room secret can join as a spectator or request a team."
              : "Anyone with this link can join as a spectator or pick a team."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <LinkRow label={`Room code ${room.room_code}`} url={joinUrl} icon={LinkIcon} />
          {room.auction_state.status === "completed" && (
            <LinkRow label="Public results" url={`${origin}/results/${room.id}`} icon={LinkIcon} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle>Invite links</CardTitle>
            <CardDescription>
              Each link joins straight into a role and team without the room secret. Share them privately.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" disabled={closed} onClick={() => setConfirmRotate(true)}>
            <RefreshCwIcon /> Replace links
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {invites.isPending ? (
            <ListSkeleton rows={3} />
          ) : invites.isError ? (
            <ErrorState error={invites.error} onRetry={() => invites.refetch()} />
          ) : (
            invites.data.invites.map((invite) => (
              <LinkRow
                key={invite.token}
                label={invite.role === "auctioneer" ? "Auctioneer" : `Team manager · ${invite.team_name}`}
                url={`${joinUrl}?invite=${encodeURIComponent(invite.token)}`}
                icon={invite.role === "auctioneer" ? GavelIcon : KeyRoundIcon}
              />
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmRotate}
        onOpenChange={setConfirmRotate}
        title="Replace all invite links?"
        description="Old links stop working for new joins. People who already joined keep their access."
        confirmLabel="Replace links"
        pending={rotate.isPending}
        onConfirm={() =>
          rotate.mutate(undefined, {
            onSuccess: () => toast.success("New invite links generated"),
            onError: (error) => toast.error(errorMessage(error)),
            onSettled: () => setConfirmRotate(false),
          })
        }
      />
    </div>
  )
}
