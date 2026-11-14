import { CheckCircle2Icon, CoffeeIcon, FlagIcon, GavelIcon, HourglassIcon, XCircleIcon } from "lucide-react"

import { CategoryBadge, OverseasBadge, PlayerAvatar, TeamLogo } from "@/components/shared/identity"
import { Card, CardContent } from "@/components/ui/card"
import { age, formatINR } from "@/lib/format"
import { cn } from "@/lib/utils"
import { CountdownRing } from "@/modules/live-auction/components/countdown-ring"
import { useCountdown } from "@/modules/live-auction/hooks/use-countdown"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import type { PlayerSnapshot, PlayerStats } from "@/types/api"

const STAT_LABELS: [keyof PlayerStats, string][] = [
  ["matches", "Matches"],
  ["runs", "Runs"],
  ["batting_average", "Bat avg"],
  ["strike_rate", "SR"],
  ["centuries", "100s"],
  ["half_centuries", "50s"],
  ["wickets", "Wkts"],
  ["bowling_average", "Bowl avg"],
  ["economy", "Econ"],
  ["best_bowling", "Best"],
  ["catches", "Catches"],
  ["stumpings", "Stumpings"],
]

function StatGrid({ stats }: { stats: PlayerStats }) {
  const entries = STAT_LABELS.filter(([key]) => stats[key] !== null && stats[key] !== undefined)
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">No statistics recorded.</p>
  return (
    <dl className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {entries.map(([key, label]) => (
        <div key={key} className="rounded-lg bg-muted/60 px-2 py-1.5 text-center">
          <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</dt>
          <dd className="font-semibold tabular-nums">{String(stats[key])}</dd>
        </div>
      ))}
    </dl>
  )
}

function PlayerMeta({ snapshot }: { snapshot: PlayerSnapshot }) {
  const years = age(snapshot.date_of_birth)
  const styles = [
    snapshot.batting_style === "left_handed" ? "Left-hand bat" : snapshot.batting_style ? "Right-hand bat" : null,
    snapshot.bowling_style,
  ].filter(Boolean)
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      <CategoryBadge category={snapshot.category} />
      {snapshot.is_overseas && <OverseasBadge />}
      <span>{snapshot.country}</span>
      {years !== null && <span>· {years} yrs</span>}
      {styles.length > 0 && <span>· {styles.join(", ")}</span>}
    </div>
  )
}

function IdleState() {
  const state = useLiveAuctionStore((store) => store.state)
  if (!state) return null
  const status = state.auction_state.status
  const last = state.auction_state.last_result
  const lastTeam = state.teams.find((team) => team.team_id === last?.team_id)

  let icon = <HourglassIcon className="size-8 text-muted-foreground" />
  let title = "Waiting for the next player"
  let detail = state.player_counts.pending ? `${state.player_counts.pending} players still to come` : "No players left in the queue"

  if (status === "waiting" || status === "draft") {
    title = "The auction hasn't started yet"
    detail = "Stay on this page; it updates automatically when the auctioneer begins."
  } else if (status === "completed") {
    icon = <FlagIcon className="size-8 text-primary" />
    title = "Auction completed"
    detail = `${state.player_counts.sold} players sold, ${state.player_counts.unsold} unsold`
  } else if (status === "cancelled") {
    icon = <XCircleIcon className="size-8 text-destructive" />
    title = "This auction was cancelled"
    detail = ""
  } else if (status === "paused") {
    icon = <CoffeeIcon className="size-8 text-warning" />
    title = "Auction paused"
    detail = "Bidding resumes when the auctioneer continues."
  }

  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      {last && status !== "completed" && (
        <div
          className={cn(
            "mb-2 flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold",
            last.outcome === "sold" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive",
          )}
        >
          {last.outcome === "sold" ? <CheckCircle2Icon className="size-4" /> : <XCircleIcon className="size-4" />}
          {last.outcome === "sold" ? `Last: sold to ${lastTeam?.name ?? "a team"} for ${formatINR(last.price)}` : "Last player went unsold"}
        </div>
      )}
      {icon}
      <p className="font-heading text-lg font-semibold">{title}</p>
      {detail && <p className="max-w-sm text-sm text-muted-foreground">{detail}</p>}
    </div>
  )
}

export function CurrentPlayerCard() {
  const state = useLiveAuctionStore((store) => store.state)
  const offset = useLiveAuctionStore((store) => store.clockOffsetMs)
  const myTeamId = useLiveAuctionStore((store) => store.me?.team_id ?? null)
  const auction = state?.auction_state
  const paused = auction?.status === "paused"
  const remaining = useCountdown(
    auction?.timer_deadline_at ?? null,
    offset,
    paused ? (auction?.paused_remaining_ms ?? 0) : null,
  )

  if (!state || !auction) return null
  const player = state.current_player
  if (!player) {
    return (
      <Card>
        <CardContent>
          <IdleState />
        </CardContent>
      </Card>
    )
  }

  const snapshot = player.player_snapshot
  const leader = state.teams.find((team) => team.team_id === auction.current_bid_team_id)
  const leaderIsMe = leader && leader.team_id === myTeamId

  return (
    <Card className="overflow-hidden">
      <div
        className="h-1.5"
        style={{ background: leader ? `linear-gradient(90deg, ${leader.primary_color}, ${leader.secondary_color})` : "var(--muted)" }}
      />
      <CardContent className="space-y-4">
        <div className="flex items-start gap-4">
          <PlayerAvatar name={snapshot.full_name} imageUrl={snapshot.profile_image} size="xl" className="ring-4 ring-primary/15" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Lot #{player.auction_order} · Base {formatINR(snapshot.base_price)}
            </p>
            <h2 className="font-heading text-2xl leading-tight font-bold sm:text-3xl">{snapshot.full_name}</h2>
            <PlayerMeta snapshot={snapshot} />
          </div>
          <div className="hidden sm:block">
            <CountdownRing remainingMs={remaining} totalSeconds={state.room.settings.bidding_timer_seconds} paused={paused} />
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-4 rounded-xl border p-4",
            leaderIsMe ? "border-success/50 bg-success/10" : "bg-muted/40",
          )}
        >
          <div className="sm:hidden">
            <CountdownRing
              remainingMs={remaining}
              totalSeconds={state.room.settings.bidding_timer_seconds}
              paused={paused}
              size={72}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {auction.current_bid ? "Current bid" : "Opening bid"}
            </p>
            <p className="font-heading text-3xl font-bold tabular-nums sm:text-4xl" aria-live="polite">
              {formatINR(auction.current_bid ?? snapshot.base_price)}
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-2 text-right">
            {leader ? (
              <>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{leaderIsMe ? "You lead" : "Leading"}</p>
                  <p className="truncate font-semibold">{leader.short_name}</p>
                </div>
                <TeamLogo name={leader.name} shortName={leader.short_name} logoUrl={leader.logo_url} color={leader.primary_color} size="lg" />
              </>
            ) : (
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <GavelIcon className="size-4" /> No bids yet
              </p>
            )}
          </div>
        </div>

        <StatGrid stats={snapshot.stats} />
      </CardContent>
    </Card>
  )
}
