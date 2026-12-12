import { CoffeeIcon, FlagIcon, GavelIcon, HourglassIcon, SparklesIcon, XCircleIcon } from "lucide-react"

import { PlayerAvatar, TeamLogo } from "@/components/shared/identity"
import { CATEGORY_LABELS, age, formatINR } from "@/lib/format"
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

const CONFETTI_COLORS = ["#fbbf24", "#f87171", "#60a5fa", "#34d399", "#f472b6", "#fde68a"]

/** Deterministic pieces so the layout is stable between renders. */
const CONFETTI = Array.from({ length: 46 }, (_, index) => ({
  left: (index * 53) % 100,
  delay: ((index * 37) % 18) / 10,
  duration: 2.6 + ((index * 29) % 18) / 10,
  drift: ((index * 41) % 120) - 60,
  size: 6 + ((index * 13) % 7),
  color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  round: index % 3 === 0,
}))

function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {CONFETTI.map((piece, index) => (
        <span
          key={index}
          className="stage-motion absolute top-0 block"
          style={
            {
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.round ? piece.size : piece.size * 1.6,
              borderRadius: piece.round ? "9999px" : "2px",
              backgroundColor: piece.color,
              "--drift": `${piece.drift}px`,
              animation: `confetti-fall ${piece.duration}s ${piece.delay}s ease-in both`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}

/** Dark, glowing backdrop shared by every state of the stage. */
function Stage({
  glow,
  className,
  children,
}: {
  glow: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section
      className={cn(
        "relative isolate flex min-h-[50svh] flex-col justify-center overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[color-mix(in_oklch,var(--primary),black_80%)] via-[color-mix(in_oklch,var(--primary),black_87%)] to-[color-mix(in_oklch,var(--pink),black_92%)] text-white shadow-2xl shadow-primary/30 ring-1 ring-primary/30 sm:min-h-0",
        className,
      )}
    >
      <div
        className="stage-motion pointer-events-none absolute -top-32 left-1/2 -z-10 h-80 w-[120%] -translate-x-1/2 rounded-full blur-3xl"
        style={{ background: `radial-gradient(closest-side, ${glow}, transparent)`, animation: "stage-glow 4s ease-in-out infinite" }}
      />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(135deg,rgba(255,255,255,0.06),transparent_40%,rgba(255,255,255,0.03))]" />
      {children}
    </section>
  )
}

function StatGrid({ stats }: { stats: PlayerStats }) {
  const entries = STAT_LABELS.filter(([key]) => stats[key] !== null && stats[key] !== undefined)
  if (entries.length === 0) return <p className="text-xs text-white/50">No statistics recorded.</p>
  return (
    <dl className="grid grid-cols-3 gap-2 max-sm:[&>*:nth-child(n+7)]:hidden sm:grid-cols-4 lg:grid-cols-6">
      {entries.map(([key, label]) => (
        <div key={key} className="rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-center backdrop-blur-sm">
          <dt className="text-[10px] tracking-wider text-white/50 uppercase">{label}</dt>
          <dd className="font-heading text-lg font-bold tabular-nums">{String(stats[key])}</dd>
        </div>
      ))}
    </dl>
  )
}

function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-xs font-medium backdrop-blur-sm", className)}>
      {children}
    </span>
  )
}

function PlayerMeta({ snapshot }: { snapshot: PlayerSnapshot }) {
  const years = age(snapshot.date_of_birth)
  const styles = [
    snapshot.batting_style === "left_handed" ? "Left-hand bat" : snapshot.batting_style ? "Right-hand bat" : null,
    snapshot.bowling_style,
  ].filter(Boolean)
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm text-white/70">
      <Chip className="border-gold/40 bg-gold/15 text-gold">{CATEGORY_LABELS[snapshot.category]}</Chip>
      {snapshot.is_overseas && <Chip className="border-sky-300/40 bg-sky-400/15 text-sky-200">Overseas</Chip>}
      <span>{snapshot.country}</span>
      {years !== null && <span>· {years} yrs</span>}
      {styles.length > 0 && <span>· {styles.join(", ")}</span>}
    </div>
  )
}

/** Countdown to the automatic next player, shown while a result is on screen. */
function NextPlayerBar({ pending }: { pending: number }) {
  const state = useLiveAuctionStore((store) => store.state)
  const offset = useLiveAuctionStore((store) => store.clockOffsetMs)
  const at = state?.auction_state.next_player_at ?? null
  const remaining = useCountdown(at, offset)
  const status = state?.auction_state.status
  if (status !== "live") return null
  if (!at || pending === 0) {
    return (
      <p className="text-center text-sm text-white/60">
        {pending === 0 ? "That was the last player in the queue." : "Waiting for the next player…"}
      </p>
    )
  }
  const seconds = Math.ceil(remaining / 1000)
  const fraction = Math.min(1, remaining / 8000)
  return (
    <div className="mx-auto w-full max-w-sm space-y-1.5">
      <p className="text-center text-sm font-medium text-white/80">
        Next player in <span className="font-heading text-base font-bold text-gold tabular-nums">{seconds}s</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-gold to-amber-300 transition-[width] duration-100 ease-linear"
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
    </div>
  )
}

function ResultStage() {
  const state = useLiveAuctionStore((store) => store.state)
  const settled = useLiveAuctionStore((store) => store.lastSettled)
  if (!state || !settled) return null
  const snapshot = settled.player.player_snapshot
  const sold = settled.outcome === "sold" && settled.team
  const team = settled.team

  return (
    <Stage glow={sold ? (team?.primary_color ?? "#34d399") : "#ef4444"} className={cn(!sold && "animate-[shake-x_0.5s_ease-out_0.35s_both]")}>
      {sold && <Confetti />}
      <div className="flex flex-col items-center gap-5 px-4 py-6 text-center sm:py-10">
        <div
          className={cn(
            "stage-motion animate-[stamp-in_0.55s_cubic-bezier(0.2,0.9,0.3,1.2)_both] rounded-xl border-4 px-7 py-1.5 font-heading text-5xl font-black tracking-[0.12em] uppercase sm:text-6xl",
            sold ? "border-emerald-300 text-emerald-300" : "border-red-400 text-red-400",
          )}
        >
          {sold ? "Sold!" : "Unsold"}
        </div>

        <div className="flex items-center gap-4">
          <PlayerAvatar
            name={snapshot.full_name}
            imageUrl={snapshot.profile_image}
            size="xl"
            className={cn("ring-4", sold ? "ring-emerald-300/50" : "ring-red-400/40 grayscale")}
          />
          <div className="text-left">
            <h2 className="font-heading text-2xl leading-tight font-bold sm:text-3xl">{snapshot.full_name}</h2>
            <p className="text-sm text-white/60">{CATEGORY_LABELS[snapshot.category]}</p>
          </div>
        </div>

        {sold && team ? (
          <div className="stage-motion flex animate-[rise-in_0.5s_0.3s_ease-out_both] items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 backdrop-blur-sm">
            <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
            <div className="text-left">
              <p className="text-xs tracking-wider text-white/60 uppercase">Goes to</p>
              <p className="font-heading text-lg leading-tight font-bold">{team.name}</p>
            </div>
            <div className="ml-3 border-l border-white/15 pl-4 text-right">
              <p className="text-xs tracking-wider text-white/60 uppercase">For</p>
              <p className="font-heading text-2xl leading-tight font-black text-gold tabular-nums">{formatINR(settled.price ?? 0)}</p>
            </div>
          </div>
        ) : (
          <p className="stage-motion animate-[rise-in_0.5s_0.3s_ease-out_both] text-sm text-white/70">
            No team placed a bid. The player can be requeued later.
          </p>
        )}

        <NextPlayerBar pending={state.player_counts.pending} />
      </div>
    </Stage>
  )
}

function IdleStage() {
  const state = useLiveAuctionStore((store) => store.state)
  if (!state) return null
  const status = state.auction_state.status

  let icon = <HourglassIcon className="size-9 text-white/70" />
  let title = "Waiting for the next player"
  let detail = state.player_counts.pending ? `${state.player_counts.pending} players still to come` : "No players left in the queue"

  if (status === "waiting" || status === "draft") {
    icon = <SparklesIcon className="size-9 text-gold" />
    title = "The auction hasn't started yet"
    detail = "Stay on this page; the first player appears automatically once the auctioneer begins."
  } else if (status === "completed") {
    icon = <FlagIcon className="size-9 text-gold" />
    title = "Auction completed"
    detail = `${state.player_counts.sold} players sold, ${state.player_counts.unsold} unsold`
  } else if (status === "cancelled") {
    icon = <XCircleIcon className="size-9 text-red-400" />
    title = "This auction was cancelled"
    detail = ""
  } else if (status === "paused") {
    icon = <CoffeeIcon className="size-9 text-amber-300" />
    title = "Auction paused"
    detail = "Bidding resumes when the auctioneer continues."
  }

  return (
    <Stage glow={status === "paused" ? "#f59e0b" : "var(--primary)"}>
      <div className="flex flex-col items-center gap-3 px-4 py-8 text-center sm:py-12">
        <div className="flex size-16 items-center justify-center rounded-full border border-white/15 bg-white/10">{icon}</div>
        <p className="font-heading text-xl font-bold">{title}</p>
        {detail && <p className="max-w-sm text-sm text-white/60">{detail}</p>}
        {status === "live" && state.player_counts.pending > 0 && (
          <div className="pt-2">
            <NextPlayerBar pending={state.player_counts.pending} />
          </div>
        )}
      </div>
    </Stage>
  )
}

export function CurrentPlayerCard() {
  const state = useLiveAuctionStore((store) => store.state)
  const offset = useLiveAuctionStore((store) => store.clockOffsetMs)
  const myTeamId = useLiveAuctionStore((store) => store.me?.team_id ?? null)
  const settled = useLiveAuctionStore((store) => store.lastSettled)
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
    return settled && auction.status !== "completed" ? <ResultStage /> : <IdleStage />
  }

  const snapshot = player.player_snapshot
  const leader = state.teams.find((team) => team.team_id === auction.current_bid_team_id)
  const leaderIsMe = leader && leader.team_id === myTeamId
  const glow = leader?.primary_color ?? "#fbbf24"
  const totalSeconds = state.room.settings.bidding_timer_seconds

  return (
    <Stage glow={glow}>
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: leader ? `linear-gradient(90deg, ${leader.primary_color}, ${leader.secondary_color})` : "rgba(255,255,255,0.12)" }} />
      <div className="space-y-3 p-4 pt-5 sm:space-y-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-red-500/90 px-2.5 py-0.5 text-xs font-bold tracking-wider uppercase">
            <span className="size-1.5 animate-pulse rounded-full bg-white" /> {paused ? "Paused" : "Live"}
          </span>
          <Chip>Lot #{player.auction_order}</Chip>
          <Chip>Base {formatINR(snapshot.base_price)}</Chip>
        </div>

        <div key={player.id} className="stage-motion flex animate-[rise-in_0.5s_ease-out_both] items-center gap-4 sm:gap-6">
          <PlayerAvatar name={snapshot.full_name} imageUrl={snapshot.profile_image} size="xl" className="size-16 ring-4 ring-gold/60 shadow-[0_0_40px_-8px] shadow-gold/60 sm:size-28" />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="font-heading text-2xl leading-tight font-black tracking-tight sm:text-5xl">{snapshot.full_name}</h2>
            <PlayerMeta snapshot={snapshot} />
          </div>
          <div className="hidden sm:block">
            <CountdownRing remainingMs={remaining} totalSeconds={totalSeconds} paused={paused} size={112} onDark />
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4 backdrop-blur-sm sm:p-5",
            leaderIsMe ? "border-emerald-300/50 bg-emerald-400/15" : "border-white/15 bg-white/8",
          )}
        >
          <div className="sm:hidden">
            <CountdownRing remainingMs={remaining} totalSeconds={totalSeconds} paused={paused} size={76} onDark />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wider text-white/60 uppercase">{auction.current_bid ? "Current bid" : "Opening bid"}</p>
            <p
              key={auction.current_bid ?? "base"}
              className="stage-motion origin-left animate-[bid-bump_0.4s_ease-out] bg-gradient-to-r from-amber-200 via-gold to-amber-400 bg-clip-text font-heading text-3xl font-black tabular-nums text-transparent sm:text-6xl"
              aria-live="polite"
            >
              {formatINR(auction.current_bid ?? snapshot.base_price)}
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-3 text-right">
            {leader ? (
              <>
                <div className="min-w-0">
                  <p className="text-xs text-white/60">{leaderIsMe ? "You lead" : "Leading"}</p>
                  <p className="truncate font-heading text-lg font-bold">{leader.short_name}</p>
                </div>
                <TeamLogo name={leader.name} shortName={leader.short_name} logoUrl={leader.logo_url} color={leader.primary_color} size="xl" />
              </>
            ) : (
              <p className="flex items-center gap-1.5 text-sm text-white/60">
                <GavelIcon className="size-4" /> No bids yet
              </p>
            )}
          </div>
        </div>

        <StatGrid stats={snapshot.stats} />
      </div>
    </Stage>
  )
}
