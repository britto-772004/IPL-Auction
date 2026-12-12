import { useState } from "react"
import { GavelIcon, LockIcon, PlusIcon, ShieldIcon, UsersIcon } from "lucide-react"
import { Link } from "react-router"

import { ButtonLink } from "@/components/shared/button-link"
import { StatusBadge } from "@/components/shared/identity"
import { PageHeader } from "@/components/shared/page-header"
import { Pagination } from "@/components/shared/pagination"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { STATUS_LABELS, formatDateTime, formatINR } from "@/lib/format"
import { useRooms } from "@/modules/auction-rooms/api"
import type { AuctionStatus } from "@/types/api"

const FILTERS: (AuctionStatus | "all")[] = ["all", "live", "waiting", "draft", "completed"]

export function RoomsPage() {
  const [filter, setFilter] = useState<AuctionStatus | "all">("all")
  const [page, setPage] = useState(1)
  const rooms = useRooms(filter === "all" ? undefined : filter, page)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Auction rooms"
        description="Each room has its own teams, purses, players and rules."
        actions={
          <ButtonLink to="/rooms/new">
            <PlusIcon /> New room
          </ButtonLink>
        }
      />
      <Tabs
        value={filter}
        onValueChange={(value) => {
          setFilter(value as AuctionStatus | "all")
          setPage(1)
        }}
      >
        <TabsList className="max-w-full overflow-x-auto">
          {FILTERS.map((status) => (
            <TabsTrigger key={status} value={status}>
              {status === "all" ? "All" : STATUS_LABELS[status]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {rooms.isError ? (
        <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />
      ) : rooms.isPending ? (
        <ListSkeleton rows={4} />
      ) : rooms.data.items.length === 0 ? (
        <EmptyState
          icon={GavelIcon}
          title="No rooms here"
          description="Create a room to configure purses, squad limits and the bidding timer."
          action={
            <ButtonLink to="/rooms/new" size="sm">
              <PlusIcon /> New room
            </ButtonLink>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.data.items.map((room) => (
            <Link key={room.id} to={`/rooms/${room.id}`} className="group">
              <Card size="sm" className="h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-lg group-hover:shadow-primary/15 group-hover:ring-primary/40">
                <div className={`-mt-(--card-spacing) h-1.5 bg-gradient-to-r ${room.auction_state.status === "live" ? "from-emerald-400 to-teal-500" : room.auction_state.status === "completed" ? "from-indigo-400 to-violet-500" : room.auction_state.status === "cancelled" ? "from-rose-400 to-orange-400" : "from-sky-400 to-pink"}`} />
                <CardContent className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-medium group-hover:text-primary">
                        {room.access.is_private && <LockIcon className="size-3.5 shrink-0 text-muted-foreground" />}
                        {room.room_name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">{room.room_code}</p>
                    </div>
                    <StatusBadge status={room.auction_state.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <ShieldIcon className="size-3.5" /> {room.counts.teams} teams
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <UsersIcon className="size-3.5" /> {room.counts.players} players
                    </div>
                    <div className="text-right font-medium">{formatINR(room.settings.total_purse)}</div>
                  </div>
                  <p className="text-xs text-muted-foreground">Created {formatDateTime(room.created_at)}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {rooms.data && (
        <Pagination page={page} pageSize={rooms.data.page_size} total={rooms.data.total} onPageChange={setPage} />
      )}
    </div>
  )
}
