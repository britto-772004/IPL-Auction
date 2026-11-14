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

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card size="sm">
      <CardContent className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
      </CardContent>
    </Card>
  )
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
            <StatCard label="Teams" value={summary.data.teams.active} hint={`${summary.data.teams.total} total`} icon={ShieldIcon} />
            <StatCard label="Active players" value={summary.data.players.active} hint={`${summary.data.players.total} total`} icon={UsersIcon} />
            <StatCard label="Overseas players" value={summary.data.overseas_players} hint="active, outside India" icon={GlobeIcon} />
            <StatCard
              label="Live auctions"
              value={summary.data.rooms_by_status.live + summary.data.rooms_by_status.paused}
              hint={`${summary.data.rooms_by_status.completed} completed`}
              icon={GavelIcon}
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
                          className="flex items-center gap-3 py-3 transition-colors hover:text-primary"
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
                          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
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
                    <div key={status} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2">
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
