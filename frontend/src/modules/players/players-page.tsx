import { useState } from "react"
import { FileSpreadsheetIcon, MoreVerticalIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon, UsersIcon } from "lucide-react"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CategoryBadge, OverseasBadge, PlayerAvatar } from "@/components/shared/identity"
import { PageHeader } from "@/components/shared/page-header"
import { Pagination } from "@/components/shared/pagination"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { errorMessage } from "@/lib/api"
import { CATEGORIES, CATEGORY_LABELS, formatINR } from "@/lib/format"
import { useDeletePlayer, usePlayers, type PlayerFilters } from "@/modules/players/api"
import { PlayerFormDialog } from "@/modules/players/player-form-dialog"
import type { Player, PlayerCategory } from "@/types/api"

const ALL = "all"
const SORTS = {
  "full_name:asc": "Name A–Z",
  "base_price:desc": "Base price (high → low)",
  "base_price:asc": "Base price (low → high)",
  "created_at:desc": "Recently added",
} as const
type SortKey = keyof typeof SORTS
const ORIGIN = { all: "All origins", indian: "Indian", overseas: "Overseas" } as const
type Origin = keyof typeof ORIGIN

function statLine(player: Player): string {
  const stats = player.stats
  const parts: string[] = []
  if (stats.matches != null) parts.push(`${stats.matches} M`)
  if (stats.runs != null) parts.push(`${stats.runs} runs`)
  if (stats.wickets != null) parts.push(`${stats.wickets} wkts`)
  if (stats.strike_rate != null) parts.push(`SR ${stats.strike_rate}`)
  if (stats.economy != null) parts.push(`Econ ${stats.economy}`)
  return parts.join(" · ") || "No stats"
}

function PlayerActions({ onEdit, onDelete, name }: { onEdit: () => void; onDelete: () => void; name: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} />}>
        <MoreVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <PencilIcon /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2Icon /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PlayersPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState<PlayerCategory | typeof ALL>(ALL)
  const [origin, setOrigin] = useState<Origin>("all")
  const [sort, setSort] = useState<SortKey>("full_name:asc")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Player | null>(null)
  const [deleting, setDeleting] = useState<Player | null>(null)
  const q = useDebouncedValue(search, 300)
  const [sortField, sortOrder] = sort.split(":") as [PlayerFilters["sort"], PlayerFilters["order"]]

  const players = usePlayers({
    page,
    pageSize: 20,
    q: q || undefined,
    category: category === ALL ? undefined : category,
    overseas: origin === "all" ? undefined : origin === "overseas",
    sort: sortField,
    order: sortOrder,
  })
  const remove = useDeletePlayer()

  const openForm = (player: Player | null) => {
    setEditing(player)
    setFormOpen(true)
  }
  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Players"
        description="The master player pool. Rooms take a snapshot when players are added."
        actions={
          <>
            <ButtonLink to="/players/import" variant="outline">
              <FileSpreadsheetIcon /> Import Excel
            </ButtonLink>
            <Button onClick={() => openForm(null)}>
              <PlusIcon /> New player
            </Button>
          </>
        }
      />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search players"
            value={search}
            onChange={(event) => resetPage(setSearch)(event.target.value)}
          />
        </div>
        <Select value={category} onValueChange={(value) => resetPage(setCategory)(value as PlayerCategory | typeof ALL)}>
          <SelectTrigger className="w-full lg:w-44">
            <SelectValue>{(value: string) => (value === ALL ? "All categories" : CATEGORY_LABELS[value as PlayerCategory])}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All categories</SelectItem>
            {CATEGORIES.map((option) => (
              <SelectItem key={option} value={option}>
                {CATEGORY_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={origin} onValueChange={(value) => resetPage(setOrigin)(value as Origin)}>
          <SelectTrigger className="w-full lg:w-36">
            <SelectValue>{(value: Origin) => ORIGIN[value]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ORIGIN) as Origin[]).map((key) => (
              <SelectItem key={key} value={key}>
                {ORIGIN[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(value) => resetPage(setSort)(value as SortKey)}>
          <SelectTrigger className="w-full sm:col-span-2 lg:col-span-1 lg:w-52">
            <SelectValue>{(value: SortKey) => SORTS[value]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORTS) as SortKey[]).map((key) => (
              <SelectItem key={key} value={key}>
                {SORTS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {players.isError ? (
        <ErrorState error={players.error} onRetry={() => players.refetch()} />
      ) : players.isPending ? (
        <ListSkeleton rows={6} />
      ) : players.data.items.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title={q || category !== ALL || origin !== "all" ? "No players match these filters" : "No players yet"}
          description="Add players one by one or import a whole list from Excel."
          action={
            <ButtonLink to="/players/import" size="sm">
              <FileSpreadsheetIcon /> Import from Excel
            </ButtonLink>
          }
        />
      ) : (
        <>
          <Card className="hidden p-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Player</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Stats</TableHead>
                  <TableHead className="text-right">Base price</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {players.data.items.map((player) => (
                  <TableRow key={player.id} className={player.is_active ? undefined : "opacity-60"}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar name={player.full_name} imageUrl={player.profile_image} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{player.full_name}</p>
                          {!player.is_active && <Badge variant="outline">Inactive</Badge>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <CategoryBadge category={player.category} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {player.country}
                        {player.is_overseas && <OverseasBadge />}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{statLine(player)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatINR(player.base_price)}</TableCell>
                    <TableCell>
                      <PlayerActions name={player.full_name} onEdit={() => openForm(player)} onDelete={() => setDeleting(player)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-2 md:hidden">
            {players.data.items.map((player) => (
              <Card key={player.id} size="sm" className={player.is_active ? undefined : "opacity-60"}>
                <div className="flex items-center gap-3 px-3">
                  <PlayerAvatar name={player.full_name} imageUrl={player.profile_image} size="lg" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-medium">{player.full_name}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={player.category} short />
                      <span className="text-xs text-muted-foreground">{player.country}</span>
                      {player.is_overseas && <OverseasBadge />}
                    </div>
                    <p className="text-xs text-muted-foreground">{statLine(player)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <PlayerActions name={player.full_name} onEdit={() => openForm(player)} onDelete={() => setDeleting(player)} />
                    <span className="text-sm font-semibold tabular-nums">{formatINR(player.base_price)}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {players.data && (
        <Pagination page={page} pageSize={players.data.page_size} total={players.data.total} onPageChange={setPage} />
      )}

      <PlayerFormDialog open={formOpen} onOpenChange={setFormOpen} player={editing} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.full_name}?`}
        description="Players used in an auction room cannot be deleted; deactivate them instead."
        confirmLabel="Delete player"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Player deleted")
              setDeleting(null)
            },
            onError: (error) => {
              toast.error(errorMessage(error))
              setDeleting(null)
            },
          })
        }
      />
    </div>
  )
}
