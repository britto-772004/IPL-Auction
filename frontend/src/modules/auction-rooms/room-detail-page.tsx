import { useState } from "react"
import {
  BarChart3Icon,
  DoorOpenIcon,
  LockIcon,
  PlayIcon,
  RadioIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { StatusBadge } from "@/components/shared/identity"
import { PageHeader } from "@/components/shared/page-header"
import { ErrorState, LoadingState } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { errorMessage } from "@/lib/api"
import { formatINR } from "@/lib/format"
import { useDeleteRoom, useRoom, useRoomAction } from "@/modules/auction-rooms/api"
import { AccessTab } from "@/modules/auction-rooms/tabs/access-tab"
import { LineupsTab } from "@/modules/auction-rooms/tabs/lineups-tab"
import { ParticipantsTab } from "@/modules/auction-rooms/tabs/participants-tab"
import { PlayersTab } from "@/modules/auction-rooms/tabs/players-tab"
import { SettingsTab } from "@/modules/auction-rooms/tabs/settings-tab"
import { TeamsTab } from "@/modules/auction-rooms/tabs/teams-tab"

type Confirm = "open" | "start" | "cancel" | "delete" | null

const CONFIRM_COPY = {
  open: {
    title: "Open the lobby?",
    description: "Participants can join with the room link or invites. You can still edit rules, teams and players.",
    label: "Open lobby",
  },
  start: {
    title: "Start the auction?",
    description: "The player order is finalised and auction rules are locked. The auctioneer then brings up players one by one.",
    label: "Start auction",
  },
  cancel: {
    title: "Cancel this auction?",
    description: "The room is closed for good. Purchases so far are kept but nothing else can happen.",
    label: "Cancel auction",
  },
  delete: {
    title: "Delete this room?",
    description: "All teams, players, participants and history in this room are removed permanently.",
    label: "Delete room",
  },
} as const

export function RoomDetailPage() {
  const { roomId = "" } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const room = useRoom(roomId)
  const action = useRoomAction(roomId)
  const remove = useDeleteRoom(roomId)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const tab = params.get("tab") ?? "teams"

  if (room.isPending) return <LoadingState />
  if (room.isError) return <ErrorState error={room.error} onRetry={() => room.refetch()} />

  const status = room.data.auction_state.status
  const inSetup = status === "draft" || status === "waiting"
  const closed = status === "completed" || status === "cancelled"

  const runConfirm = () => {
    if (!confirm) return
    if (confirm === "delete") {
      remove.mutate(undefined, {
        onSuccess: () => {
          toast.success("Room deleted")
          navigate("/rooms", { replace: true })
        },
        onError: (error) => toast.error(errorMessage(error)),
        onSettled: () => setConfirm(null),
      })
      return
    }
    action.mutate(confirm, {
      onSuccess: () => {
        toast.success(CONFIRM_COPY[confirm].label + " done")
        if (confirm === "start") navigate(`/auction/${roomId}`)
      },
      onError: (error) => toast.error(errorMessage(error)),
      onSettled: () => setConfirm(null),
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {room.data.access.is_private && <LockIcon className="size-4 text-muted-foreground" />}
            {room.data.room_name}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            <span className="font-mono">{room.data.room_code}</span>
            <span>·</span>
            <span>{formatINR(room.data.settings.total_purse)} purse</span>
            <span>·</span>
            <span>
              {room.data.counts.teams} teams, {room.data.counts.players} players, {room.data.counts.participants} joined
            </span>
          </span>
        }
        actions={
          <>
            {status === "draft" && (
              <Button onClick={() => setConfirm("open")}>
                <DoorOpenIcon /> Open lobby
              </Button>
            )}
            {status === "waiting" && (
              <Button onClick={() => setConfirm("start")}>
                <PlayIcon /> Start auction
              </Button>
            )}
            {status !== "draft" && status !== "cancelled" && (
              <ButtonLink to={`/auction/${roomId}`} variant={status === "waiting" ? "outline" : "default"}>
                <RadioIcon /> {status === "completed" ? "Auction view" : "Live auction"}
              </ButtonLink>
            )}
            {status === "completed" && (
              <ButtonLink to={`/results/${roomId}`} variant="outline" target="_blank">
                <BarChart3Icon /> Public results
              </ButtonLink>
            )}
            {!closed && (
              <Button variant="outline" onClick={() => setConfirm("cancel")}>
                <XCircleIcon /> Cancel
              </Button>
            )}
            {(status === "draft" || status === "cancelled") && (
              <Button variant="destructive" onClick={() => setConfirm("delete")}>
                <Trash2Icon /> Delete
              </Button>
            )}
          </>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setParams({ tab: String(value) }, { replace: true })}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="access">Access</TabsTrigger>
          <TabsTrigger value="participants">Participants</TabsTrigger>
          <TabsTrigger value="settings">Rules</TabsTrigger>
          {status === "completed" && <TabsTrigger value="lineups">Lineups</TabsTrigger>}
        </TabsList>
        <TabsContent value="teams" className="pt-4">
          <TeamsTab room={room.data} editable={inSetup} />
        </TabsContent>
        <TabsContent value="players" className="pt-4">
          <PlayersTab room={room.data} />
        </TabsContent>
        <TabsContent value="access" className="pt-4">
          <AccessTab room={room.data} />
        </TabsContent>
        <TabsContent value="participants" className="pt-4">
          <ParticipantsTab room={room.data} />
        </TabsContent>
        <TabsContent value="settings" className="pt-4">
          <SettingsTab room={room.data} />
        </TabsContent>
        {status === "completed" && (
          <TabsContent value="lineups" className="pt-4">
            <LineupsTab room={room.data} />
          </TabsContent>
        )}
      </Tabs>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm ? CONFIRM_COPY[confirm].title : ""}
        description={confirm ? CONFIRM_COPY[confirm].description : ""}
        confirmLabel={confirm ? CONFIRM_COPY[confirm].label : ""}
        destructive={confirm === "cancel" || confirm === "delete"}
        pending={action.isPending || remove.isPending}
        onConfirm={runConfirm}
      />
    </div>
  )
}
