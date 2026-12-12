import { useQuery } from "@tanstack/react-query"
import { ArrowRightIcon, FileSpreadsheetIcon, GavelIcon, GlobeIcon, PlusIcon, ShieldIcon, UsersIcon } from "lucide-react"
import { Link } from "react-router"

import { ButtonLink } from "@/components/shared/button-link"
import { StatusBadge } from "@/components/shared/identity"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState, ErrorState } from "@/components/shared/states"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { apiRequest } from "@/lib/api"
import { CATEGORIES, CATEGORY_LABELS, STATUS_LABELS, formatDateTime } from "@/lib/format"
import type { AuctionStatus, DashboardSummary } from "@/types/api"

const TONES = {
  primary: { tile: "from-primary to-[color-mix(in_oklch,var(--primary),var(--pink)_45%)]", glow: "shadow-primary/30", wash: "from-primary/12" },
  pink: { tile: "from-pink to-[color-mix(in_oklch,var(--pink),var(--gold)_45%)]", glow: "shadow-pink/30", wash: "from-pink/12" },
  teal: { tile: "from-teal to-[color-mix(in_oklch,var(--teal),var(--primary)_45%)]", glow: "shadow-teal/30", wash: "from-teal/14" },
  gold: { tile: "from-gold to-orange-500", glow: "shadow-gold/35", wash: "from-gold/16" },
} as const

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  tone: keyof typeof TONES
}) {
  const colors = TONES[tone]
  return (
    <Card size="sm" className={`relative bg-gradient-to-br ${colors.wash} to-transparent transition-transform hover:-translate-y-0.5`}>
      <CardContent className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 font-heading text-3xl font-bold tabular-nums">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <span className={`flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br ${colors.tile} text-white shadow-lg ${colors.glow}`}>
          <Icon className="size-5" />
        </span>
      </CardContent>
    </Card>
  )
}

const CATEGORY_BARS: Record<string, string> = {
  batsman: "from-sky-400 to-blue-500",
  wicket_keeper: "from-violet-400 to-purple-600",
  all_rounder: "from-emerald-400 to-teal-500",
  bowler: "from-orange-400 to-rose-500",
}

const STATUS_ORDER: AuctionStatus[] = ["live", "paused", "waiting", "draft", "completed", "cancelled"]

export function DashboardPage() {
  const summary = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiRequest<DashboardSummary>("/dashboard/summary"),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your auction at a glance."
        actions={
          <ButtonLink to="/rooms/new">
            <PlusIcon /> New auction room
          </ButtonLink>
        }
      />

      {summary.isError && <ErrorState error={summary.error} onRetry={() => summary.refetch()} />}

      {summary.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : summary.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Teams" value={summary.data.teams.active} hint={`${summary.data.teams.total} total`} icon={ShieldIcon} tone="primary" />
            <StatCard label="Active players" value={summary.data.players.active} hint={`${summary.data.players.total} total`} icon={UsersIcon} tone="pink" />
            <StatCard label="Overseas players" value={summary.data.overseas_players} hint="active, outside India" icon={GlobeIcon} tone="teal" />
            <StatCard
              label="Live auctions"
              value={summary.data.rooms_by_status.live + summary.data.rooms_by_status.paused}
              hint={`${summary.data.rooms_by_status.completed} completed`}
              icon={GavelIcon}
              tone="gold"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent auction rooms</CardTitle>
                <CardDescription>Jump back into setup or a live auction.</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.data.recent_rooms.length === 0 ? (
                  <EmptyState
                    title="No auction rooms yet"
                    description="Create a room, add teams and players, then open the lobby."
                    action={
                      <ButtonLink size="sm" to="/rooms/new">
                        <PlusIcon /> Create room
                      </ButtonLink>
                    }
                  />
                ) : (
                  <ul className="divide-y">
                    {summary.data.recent_rooms.map((room) => (
                      <li key={room.id}>
                        <Link
                          to={`/rooms/${room.id}`}
                          className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-primary/8 hover:text-primary"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{room.room_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {room.counts.teams} teams · {room.counts.players} players · {formatDateTime(room.created_at)}
                            </p>
                          </div>
                          <StatusBadge status={room.auction_state.status} />
                          <ArrowRightIcon className="size-4 text-muted-foreground" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Players by category</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {CATEGORIES.map((category) => {
                    const count = summary.data.players_by_category[category]
                    const percent = summary.data.players.active ? (count / summary.data.players.active) * 100 : 0
                    return (
                      <div key={category} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span>{CATEGORY_LABELS[category]}</span>
                          <span className="tabular-nums text-muted-foreground">{count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_BARS[category] ?? "from-primary to-pink"}`} style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Rooms by status</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2 text-sm">
                  {STATUS_ORDER.map((status) => (
                    <div key={status} className="flex items-center justify-between rounded-xl bg-primary/8 px-3 py-2 ring-1 ring-primary/10">
                      <span className="text-muted-foreground">{STATUS_LABELS[status]}</span>
                      <span className="font-medium tabular-nums">{summary.data.rooms_by_status[status]}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <ButtonLink variant="outline" className="w-full" to="/players/import">
                <FileSpreadsheetIcon /> Import players from Excel
              </ButtonLink>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
