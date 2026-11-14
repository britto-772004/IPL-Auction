import { useState } from "react"
import { MapPinIcon, MoreVerticalIcon, PencilIcon, PlusIcon, SearchIcon, ShieldIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { TeamLogo } from "@/components/shared/identity"
import { PageHeader } from "@/components/shared/page-header"
import { Pagination } from "@/components/shared/pagination"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { errorMessage } from "@/lib/api"
import { useDeleteTeam, useTeams } from "@/modules/teams/api"
import { TeamFormDialog } from "@/modules/teams/team-form-dialog"
import type { Team } from "@/types/api"

const ACTIVE_OPTIONS = { all: "All teams", active: "Active", inactive: "Inactive" } as const
type ActiveFilter = keyof typeof ACTIVE_OPTIONS

export function TeamsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [active, setActive] = useState<ActiveFilter>("all")
  const [editing, setEditing] = useState<Team | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Team | null>(null)
  const q = useDebouncedValue(search, 300)

  const teams = useTeams({
    page,
    pageSize: 12,
    q: q || undefined,
    isActive: active === "all" ? undefined : active === "active",
  })
  const remove = useDeleteTeam()

  const openForm = (team: Team | null) => {
    setEditing(team)
    setFormOpen(true)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Teams"
        description="Franchises available to auction rooms."
        actions={
          <Button onClick={() => openForm(null)}>
            <PlusIcon /> New team
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search teams"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <Select
          value={active}
          onValueChange={(value) => {
            setActive(value as ActiveFilter)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue>{(value: ActiveFilter) => ACTIVE_OPTIONS[value]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ACTIVE_OPTIONS) as ActiveFilter[]).map((key) => (
              <SelectItem key={key} value={key}>
                {ACTIVE_OPTIONS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {teams.isError ? (
        <ErrorState error={teams.error} onRetry={() => teams.refetch()} />
      ) : teams.isPending ? (
        <ListSkeleton rows={4} />
      ) : teams.data.items.length === 0 ? (
        <EmptyState
          icon={ShieldIcon}
          title={q ? "No teams match your search" : "No teams yet"}
          description="Teams are reusable across every auction room."
          action={
            !q && (
              <Button size="sm" onClick={() => openForm(null)}>
                <PlusIcon /> Add your first team
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {teams.data.items.map((team) => (
            <Card key={team.id} size="sm" className="overflow-hidden">
              <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${team.primary_color}, ${team.secondary_color})` }} />
              <CardContent className="flex items-start gap-3">
                <TeamLogo name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium">{team.name}</p>
                    {!team.is_active && <Badge variant="outline">Inactive</Badge>}
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground">{team.short_name}</p>
                  <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                    <MapPinIcon className="mt-0.5 size-3 shrink-0" />
                    <span>
                      {team.home_ground.stadium}, {team.home_ground.city}, {team.home_ground.state}, {team.home_ground.country}
                    </span>
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${team.name}`} />}>
                    <MoreVerticalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openForm(team)}>
                      <PencilIcon /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(team)}>
                      <Trash2Icon /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {teams.data && (
        <Pagination page={page} pageSize={teams.data.page_size} total={teams.data.total} onPageChange={setPage} />
      )}

      <TeamFormDialog open={formOpen} onOpenChange={setFormOpen} team={editing} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Teams used in an auction room cannot be deleted; deactivate them instead."
        confirmLabel="Delete team"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Team deleted")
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
