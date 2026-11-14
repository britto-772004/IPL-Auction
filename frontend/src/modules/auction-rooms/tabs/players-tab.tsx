import { useMemo, useState } from "react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BanIcon,
  Loader2Icon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"

import { CategoryBadge, OverseasBadge, PlayerAvatar } from "@/components/shared/identity"
import { Pagination } from "@/components/shared/pagination"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { errorMessage } from "@/lib/api"
import { formatINR } from "@/lib/format"
import {
  useAddPlayers,
  useRemoveRoomPlayer,
  useRoomPlayers,
  useRoomTeams,
  useSetPlayerOrder,
  useWithdrawPlayer,
} from "@/modules/auction-rooms/api"
import { usePlayers } from "@/modules/players/api"
import type { Room, RoomPlayer, RoomPlayerStatus } from "@/types/api"

const STATUS_STYLE: Record<RoomPlayerStatus, string> = {
  pending: "bg-muted text-muted-foreground",
  current: "bg-gold/25 text-gold-foreground dark:text-gold",
  sold: "bg-success/15 text-success",
  unsold: "bg-destructive/10 text-destructive",
  withdrawn: "bg-muted text-muted-foreground line-through",
}

function AddPlayersDialog({
  open,
  onOpenChange,
  roomId,
  existing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  roomId: string
  existing: Set<string>
}) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const q = useDebouncedValue(search, 300)
  const players = usePlayers({ page, pageSize: 20, q: q || undefined, isActive: true }, open)
  const add = useAddPlayers(roomId)

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const submit = (input: { player_ids: string[]; all_active?: boolean }) =>
    add.mutate(input, {
      onSuccess: (result) => {
        toast.success(result.added ? `Added ${result.added} player(s)` : "Those players are already in the room")
        setSelected(new Set())
        onOpenChange(false)
      },
      onError: (error) => toast.error(errorMessage(error)),
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90svh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add players</DialogTitle>
          <DialogDescription>Each player's details and stats are snapshotted into this room.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search active players"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {players.isPending ? (
            <ListSkeleton rows={5} />
          ) : players.isError ? (
            <ErrorState error={players.error} />
          ) : players.data.items.length === 0 ? (
            <EmptyState title="No players found" />
          ) : (
            <div className="space-y-1">
              {players.data.items.map((player) => {
                const inRoom = existing.has(player.id)
                return (
                  <label
                    key={player.id}
                    className={`flex items-center gap-3 rounded-lg px-2 py-1.5 ${inRoom ? "opacity-50" : "cursor-pointer hover:bg-muted"}`}
                  >
                    <Checkbox
                      disabled={inRoom}
                      checked={inRoom || selected.has(player.id)}
                      onCheckedChange={() => toggle(player.id)}
                    />
                    <PlayerAvatar name={player.full_name} imageUrl={player.profile_image} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm">{player.full_name}</span>
                    <CategoryBadge category={player.category} short />
                    <span className="w-16 text-right text-xs tabular-nums">{formatINR(player.base_price)}</span>
                  </label>
                )
              })}
            </div>
          )}
        </div>
        {players.data && (
          <Pagination page={page} pageSize={20} total={players.data.total} onPageChange={setPage} />
        )}
        <DialogFooter>
          <Button variant="outline" disabled={add.isPending} onClick={() => submit({ player_ids: [], all_active: true })}>
            Add all active players
          </Button>
          <Button disabled={selected.size === 0 || add.isPending} onClick={() => submit({ player_ids: [...selected] })}>
            {add.isPending && <Loader2Icon className="animate-spin" />}
            Add {selected.size || ""} selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PlayersTab({ room }: { room: Room }) {
  const players = useRoomPlayers(room.id)
  const teams = useRoomTeams(room.id)
  const remove = useRemoveRoomPlayer(room.id)
  const withdraw = useWithdrawPlayer(room.id)
  const saveOrder = useSetPlayerOrder(room.id)
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState<RoomPlayerStatus | "all">("all")
  const [order, setOrder] = useState<string[] | null>(null)

  const status = room.auction_state.status
  const inSetup = status === "draft" || status === "waiting"
  const running = status === "live" || status === "paused"
  const canReorder = inSetup || running

  const teamNames = useMemo(
    () => new Map((teams.data ?? []).map((team) => [team.team_id, team.short_name])),
    [teams.data],
  )

  const sorted = useMemo(() => {
    const list = players.data ?? []
    if (!order) return list
    const position = new Map(order.map((id, index) => [id, index]))
    const settled = list.filter((player) => !position.has(player.id))
    const pending = list.filter((player) => position.has(player.id)).sort((a, b) => position.get(a.id)! - position.get(b.id)!)
    return [...settled, ...pending]
  }, [players.data, order])

  if (players.isError) return <ErrorState error={players.error} onRetry={() => players.refetch()} />
  if (players.isPending) return <ListSkeleton rows={6} />

  const counts = players.data.reduce<Record<string, number>>((acc, player) => {
    acc[player.status] = (acc[player.status] ?? 0) + 1
    return acc
  }, {})
  const visible = filter === "all" ? sorted : sorted.filter((player) => player.status === filter)
  const pendingIds = sorted.filter((player) => player.status === "pending").map((player) => player.id)

  const move = (id: string, delta: -1 | 1) => {
    const ids = [...pendingIds]
    const index = ids.indexOf(id)
    const target = index + delta
    if (index < 0 || target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    setOrder(ids)
  }

  const describeSale = (player: RoomPlayer) =>
    player.sale ? `${teamNames.get(player.sale.team_id) ?? "Team"} · ${formatINR(player.sale.sold_price)}` : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={filter} onValueChange={(value) => setFilter(value as RoomPlayerStatus | "all")}>
          <TabsList className="max-w-full overflow-x-auto">
            <TabsTrigger value="all">All ({players.data.length})</TabsTrigger>
            <TabsTrigger value="pending">Pending ({counts.pending ?? 0})</TabsTrigger>
            <TabsTrigger value="sold">Sold ({counts.sold ?? 0})</TabsTrigger>
            <TabsTrigger value="unsold">Unsold ({counts.unsold ?? 0})</TabsTrigger>
            <TabsTrigger value="withdrawn">Withdrawn ({counts.withdrawn ?? 0})</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex gap-2">
          {order && (
            <>
              <Button variant="outline" onClick={() => setOrder(null)}>
                Reset
              </Button>
              <Button
                disabled={saveOrder.isPending}
                onClick={() =>
                  saveOrder.mutate(order, {
                    onSuccess: () => {
                      toast.success("Order saved; the room now uses manual order")
                      setOrder(null)
                    },
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
              >
                <SaveIcon /> Save order
              </Button>
            </>
          )}
          {inSetup && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon /> Add players
            </Button>
          )}
        </div>
      </div>

      {canReorder && room.player_order_mode !== "manual" && pendingIds.length > 1 && (
        <p className="text-xs text-muted-foreground">
          This room uses {room.player_order_mode} order, finalised when the auction starts. Moving players switches it to
          manual order.
        </p>
      )}

      {visible.length === 0 ? (
        <EmptyState icon={UsersIcon} title="No players here" description={inSetup ? "Add players from the master pool." : undefined} />
      ) : (
        <Card className="divide-y p-0">
          {visible.map((player) => {
            const pendingIndex = pendingIds.indexOf(player.id)
            return (
              <div key={player.id} className="flex items-center gap-3 px-3 py-2">
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {player.status === "pending" ? pendingIndex + 1 : "·"}
                </span>
                <PlayerAvatar name={player.player_snapshot.full_name} imageUrl={player.player_snapshot.profile_image} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{player.player_snapshot.full_name}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CategoryBadge category={player.player_snapshot.category} short />
                    {player.player_snapshot.is_overseas && <OverseasBadge />}
                    <span className="text-xs text-muted-foreground">Base {formatINR(player.player_snapshot.base_price)}</span>
                  </div>
                </div>
                <div className="hidden flex-col items-end gap-1 sm:flex">
                  <Badge variant="secondary" className={STATUS_STYLE[player.status]}>
                    {player.status}
                  </Badge>
                  {describeSale(player) && <span className="text-xs font-medium">{describeSale(player)}</span>}
                </div>
                {player.status === "pending" && canReorder && (
                  <div className="flex">
                    <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={pendingIndex === 0} onClick={() => move(player.id, -1)}>
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Move down"
                      disabled={pendingIndex === pendingIds.length - 1}
                      onClick={() => move(player.id, 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </div>
                )}
                {player.status === "pending" && inSetup && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${player.player_snapshot.full_name}`}
                    onClick={() =>
                      remove.mutate(player.id, {
                        onSuccess: () => toast.success("Player removed from room"),
                        onError: (error) => toast.error(errorMessage(error)),
                      })
                    }
                  >
                    <Trash2Icon />
                  </Button>
                )}
                {player.status === "pending" && running && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Withdraw ${player.player_snapshot.full_name}`}
                    title="Withdraw from auction"
                    onClick={() =>
                      withdraw.mutate(player.id, {
                        onSuccess: () => toast.success("Player withdrawn"),
                        onError: (error) => toast.error(errorMessage(error)),
                      })
                    }
                  >
                    <BanIcon />
                  </Button>
                )}
              </div>
            )
          })}
        </Card>
      )}

      <AddPlayersDialog
        open={adding}
        onOpenChange={setAdding}
        roomId={room.id}
        existing={new Set(players.data.map((player) => player.player_id))}
      />
    </div>
  )
}
