import { useState } from "react"
import {
  BanIcon,
  FlagIcon,
  GavelIcon,
  ListRestartIcon,
  PauseIcon,
  PlayIcon,
  SkipForwardIcon,
} from "lucide-react"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { apiRequest, errorMessage } from "@/lib/api"
import { newRequestId } from "@/lib/ids"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"

type Confirm = "complete" | "withdraw" | "settle" | null

export function AuctioneerControls() {
  const { roomId, send } = useLiveAuction()
  const state = useLiveAuctionStore((store) => store.state)
  const connection = useLiveAuctionStore((store) => store.connection)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const requeue = useMutation({
    mutationFn: () => apiRequest(`/auction-rooms/${roomId}/players/requeue-unsold`, { method: "POST", auth: { roomId } }),
    onSuccess: () => toast.success("Unsold players are back in the queue"),
    onError: (error) => toast.error(errorMessage(error)),
  })
  const withdraw = useMutation({
    mutationFn: (roomPlayerId: string) =>
      apiRequest(`/auction-rooms/${roomId}/players/${roomPlayerId}/withdraw`, { method: "POST", auth: { roomId } }),
    onSuccess: () => toast.success("Player withdrawn"),
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (!state) return null
  const status = state.auction_state.status
  const current = state.current_player
  const offline = connection !== "open"

  const action = (type: string) => {
    if (!send({ type, request_id: newRequestId() })) toast.error("Not connected")
  }

  if (status === "completed" || status === "cancelled") return null

  return (
    <Card size="sm" className="bg-gradient-to-br from-gold/20 via-card to-card ring-2 ring-gold/40">
      <CardContent className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <GavelIcon className="size-3.5" /> Auctioneer controls
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {(status === "waiting" || status === "draft") && (
            <Button size="lg" className="col-span-2" disabled={offline} onClick={() => action("auctioneer_start")}>
              <PlayIcon /> Start auction
            </Button>
          )}
          {status === "live" && !current && (
            <Button
              size="lg"
              className="col-span-2"
              disabled={offline || state.player_counts.pending === 0}
              onClick={() => action("auctioneer_next_player")}
            >
              <SkipForwardIcon /> {state.auction_state.next_player_at ? "Skip wait, next player now" : "Bring up next player"}
            </Button>
          )}
          {status === "live" && current && (
            <Button size="lg" disabled={offline} onClick={() => setConfirm("settle")}>
              <GavelIcon /> {state.auction_state.current_bid ? "Sell now" : "Close bidding"}
            </Button>
          )}
          {status === "live" && (
            <Button size="lg" variant="outline" disabled={offline} onClick={() => action("auctioneer_pause")}>
              <PauseIcon /> Pause
            </Button>
          )}
          {status === "paused" && (
            <Button size="lg" disabled={offline} onClick={() => action("auctioneer_resume")}>
              <PlayIcon /> Resume
            </Button>
          )}
          {current && (status === "live" || status === "paused") && (
            <Button size="lg" variant="outline" onClick={() => setConfirm("withdraw")}>
              <BanIcon /> Withdraw player
            </Button>
          )}
          {!current && (status === "live" || status === "paused") && state.player_counts.unsold > 0 && (
            <Button size="lg" variant="outline" disabled={requeue.isPending} onClick={() => requeue.mutate()}>
              <ListRestartIcon /> Requeue unsold ({state.player_counts.unsold})
            </Button>
          )}
          {!current && (status === "live" || status === "paused") && (
            <Button size="lg" variant="outline" onClick={() => setConfirm("complete")}>
              <FlagIcon /> Complete auction
            </Button>
          )}
        </div>
        {status === "live" && !current && state.player_counts.pending > 0 && (
          <p className="text-xs text-muted-foreground">Players come up automatically after each result.</p>
        )}
        {status === "live" && !current && state.player_counts.pending === 0 && (
          <p className="text-xs text-muted-foreground">All players have been auctioned. Requeue unsold players or complete the auction.</p>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm === "complete"
            ? "Complete the auction?"
            : confirm === "withdraw"
              ? `Withdraw ${current?.player_snapshot.full_name}?`
              : state.auction_state.current_bid
                ? "Sell to the highest bidder now?"
                : "Close bidding with no bids?"
        }
        description={
          confirm === "complete"
            ? `${state.player_counts.pending} player(s) never auctioned will be marked unsold. Teams can then submit their playing XI.`
            : confirm === "withdraw"
              ? "Bidding on this player stops and they leave the auction. Bids so far stay in the history."
              : state.auction_state.current_bid
                ? "The hammer falls immediately instead of waiting for the countdown."
                : "The player will be marked unsold."
        }
        confirmLabel={confirm === "complete" ? "Complete" : confirm === "withdraw" ? "Withdraw" : "Confirm"}
        destructive={confirm === "withdraw"}
        onConfirm={() => {
          if (confirm === "complete") action("auctioneer_complete")
          else if (confirm === "settle") action("auctioneer_settle")
          else if (confirm === "withdraw" && current) withdraw.mutate(current.id)
          setConfirm(null)
        }}
      />
    </Card>
  )
}
