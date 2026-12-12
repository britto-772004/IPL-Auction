import { useState } from "react"
import { GavelIcon, Loader2Icon, WalletIcon } from "lucide-react"
import { toast } from "sonner"

import { MoneyInput } from "@/components/shared/money-input"
import { TeamLogo } from "@/components/shared/identity"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { formatINR } from "@/lib/format"
import { newRequestId } from "@/lib/ids"
import { cn } from "@/lib/utils"
import { useCountdown } from "@/modules/live-auction/hooks/use-countdown"
import { useRoomList } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { nextMinimumBid, useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"

export function BidPanel({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { roomId, send } = useLiveAuction()
  const state = useLiveAuctionStore((store) => store.state)
  const me = useLiveAuctionStore((store) => store.me)
  const offset = useLiveAuctionStore((store) => store.clockOffsetMs)
  const connection = useLiveAuctionStore((store) => store.connection)
  const pendingBid = useLiveAuctionStore((store) => store.pendingBid)
  const setPendingBid = useLiveAuctionStore((store) => store.setPendingBid)
  const [custom, setCustom] = useState<number | null>(null)
  const upcoming = useRoomList(roomId, "upcoming", Boolean(me?.team_id))
  const remaining = useCountdown(state?.auction_state.timer_deadline_at ?? null, offset)

  if (!state || !me || me.role !== "team_manager" || !me.team_id) return null

  const myTeam = state.teams.find((team) => team.team_id === me.team_id)
  if (!myTeam) return null
  const auction = state.auction_state
  const player = state.current_player
  const settings = state.room.settings
  const increment = settings.minimum_bid_increment
  const minimum = nextMinimumBid(state)
  const purse = myTeam.purse.remaining_amount

  const slotsNeeded = Math.max(0, settings.minimum_players - (myTeam.squad.total_players + 1))
  const cheapestUpcoming = (upcoming.data ?? []).reduce<number | null>(
    (min, item) => (min === null || item.player_snapshot.base_price < min ? item.player_snapshot.base_price : min),
    null,
  )
  const reserve = slotsNeeded * (cheapestUpcoming ?? 0)
  const maxAffordable = purse - reserve

  let blocker: string | null = null
  if (!me.is_approved) blocker = "Waiting for admin approval of your team."
  else if (connection !== "open") blocker = "Reconnecting…"
  else if (auction.status !== "live") blocker = auction.status === "paused" ? "Auction is paused." : "Bidding is closed."
  else if (!player) blocker = "Waiting for the next player."
  else if (remaining <= 0) blocker = "Time's up for this player."
  else if (auction.current_bid_team_id === me.team_id) blocker = "You hold the highest bid."
  else if (myTeam.squad.total_players >= settings.maximum_players) blocker = "Your squad is full."
  else if (player.player_snapshot.is_overseas && myTeam.squad.foreign_players >= settings.maximum_foreign_players)
    blocker = "Your overseas quota is full."
  else if (minimum !== null && minimum > maxAffordable)
    blocker = reserve ? `You must keep ${formatINR(reserve)} for ${slotsNeeded} more player(s).` : "Not enough purse left."

  const placeBid = (amount: number) => {
    if (blocker || pendingBid) return
    if (minimum !== null && amount < minimum) {
      toast.error(`Bid at least ${formatINR(minimum)}`)
      return
    }
    if (player && (amount - player.player_snapshot.base_price) % increment !== 0) {
      toast.error(`Bids rise in steps of ${formatINR(increment)} from the base price`)
      return
    }
    if (amount > maxAffordable) {
      toast.error(`That exceeds what you can spend (${formatINR(maxAffordable)})`)
      return
    }
    const requestId = newRequestId()
    setPendingBid({ requestId, amount })
    const sent = send({ type: "place_bid", amount, room_player_id: player?.id, request_id: requestId })
    if (!sent) {
      setPendingBid(null)
      toast.error("Not connected. Retrying connection…")
      return
    }
    setTimeout(() => {
      if (useLiveAuctionStore.getState().pendingBid?.requestId === requestId) setPendingBid(null)
    }, 6000)
  }

  const quick = minimum === null ? [] : [minimum, minimum + increment, minimum + 2 * increment, minimum + 4 * increment]

  return (
    <Card className={cn("bg-gradient-to-br from-primary/10 via-card to-pink/10 ring-2 ring-primary/30", className)} size="sm">
      <CardContent className="space-y-3">
        <div className={cn("flex items-center gap-3", compact && "hidden")}>
          <TeamLogo name={myTeam.name} shortName={myTeam.short_name} logoUrl={myTeam.logo_url} color={myTeam.primary_color} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{myTeam.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <WalletIcon className="size-3" /> {formatINR(purse)} left · {myTeam.squad.total_players}/{settings.maximum_players} players ·{" "}
              {myTeam.squad.foreign_players}/{settings.maximum_foreign_players} overseas
            </p>
          </div>
        </div>

        {blocker ? (
          <p className="rounded-lg bg-muted px-3 py-2.5 text-center text-sm text-muted-foreground">{blocker}</p>
        ) : (
          <>
            <Button
              size="lg"
              className={cn("w-full font-bold", compact ? "h-12 text-base" : "h-14 text-lg")}
              disabled={Boolean(pendingBid)}
              onClick={() => minimum !== null && placeBid(minimum)}
            >
              {pendingBid ? <Loader2Icon className="size-5 animate-spin" /> : <GavelIcon className="size-5" />}
              Bid {formatINR(minimum)}
            </Button>
            <div className="grid grid-cols-3 gap-2">
              {quick.slice(1).map((amount) => (
                <Button
                  key={amount}
                  variant="outline"
                  className="h-11"
                  disabled={Boolean(pendingBid) || amount > maxAffordable}
                  onClick={() => placeBid(amount)}
                >
                  {formatINR(amount)}
                </Button>
              ))}
            </div>
            <div className={cn("flex items-start gap-2", compact && "hidden")}>
              <MoneyInput value={custom} onChange={setCustom} className="flex-1" placeholder="Custom amount" />
              <Button
                variant="secondary"
                disabled={custom === null || Boolean(pendingBid)}
                onClick={() => custom !== null && placeBid(custom)}
              >
                Bid
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
