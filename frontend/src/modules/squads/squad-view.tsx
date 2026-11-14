import { CategoryBadge, OverseasBadge, PlayerAvatar } from "@/components/shared/identity"
import { EmptyState } from "@/components/shared/states"
import { Badge } from "@/components/ui/badge"
import { CATEGORIES, CATEGORY_LABELS, formatINR } from "@/lib/format"
import type { PlayerCategory, RoomPlayer, RoomSettings, RoomTeam } from "@/types/api"

export function TeamSummaryStats({ team, settings }: { team: RoomTeam; settings: RoomSettings }) {
  const spentPercent = team.purse.initial_amount ? (team.purse.spent_amount / team.purse.initial_amount) * 100 : 0
  return (
    <div className="space-y-3">
      <div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Spent {formatINR(team.purse.spent_amount)}</span>
          <span>Left {formatINR(team.purse.remaining_amount)}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full" style={{ width: `${spentPercent}%`, backgroundColor: team.primary_color }} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Players</p>
          <p className="font-semibold tabular-nums">
            {team.squad.total_players}/{settings.maximum_players}
          </p>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Indian</p>
          <p className="font-semibold tabular-nums">{team.squad.indian_players}</p>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Overseas</p>
          <p className="font-semibold tabular-nums">
            {team.squad.foreign_players}/{settings.maximum_foreign_players}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 text-center text-[11px]">
        {CATEGORIES.map((category) => (
          <div key={category} className="rounded-md border px-1 py-1">
            <p className="truncate text-muted-foreground">{CATEGORY_LABELS[category]}</p>
            <p className="font-semibold tabular-nums">{team.category_counts[category]}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export function EligibilityNote({ team }: { team: RoomTeam }) {
  if (team.eligibility.is_eligible) return <Badge className="bg-success/15 text-success" variant="secondary">Squad requirements met</Badge>
  return (
    <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
      <p className="font-medium">Not eligible yet</p>
      <ul className="mt-0.5 list-disc pl-4 text-muted-foreground">
        {team.eligibility.issues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </div>
  )
}

export function PlayerRow({ player, trailing }: { player: RoomPlayer; trailing?: React.ReactNode }) {
  const snapshot = player.player_snapshot
  return (
    <div className="flex items-center gap-3 py-2">
      <PlayerAvatar name={snapshot.full_name} imageUrl={snapshot.profile_image} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{snapshot.full_name}</p>
        <div className="flex flex-wrap items-center gap-1">
          <CategoryBadge category={snapshot.category} short />
          {snapshot.is_overseas && <OverseasBadge />}
        </div>
      </div>
      {trailing ?? (player.sale && <span className="text-sm font-semibold tabular-nums">{formatINR(player.sale.sold_price)}</span>)}
    </div>
  )
}

export function SquadByCategory({ byCategory }: { byCategory: Record<PlayerCategory, RoomPlayer[]> }) {
  const total = CATEGORIES.reduce((sum, category) => sum + byCategory[category].length, 0)
  if (total === 0) return <EmptyState title="No players bought yet" />
  return (
    <div className="space-y-4">
      {CATEGORIES.filter((category) => byCategory[category].length > 0).map((category) => (
        <section key={category}>
          <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {CATEGORY_LABELS[category]} ({byCategory[category].length})
          </h4>
          <div className="divide-y">
            {byCategory[category].map((player) => (
              <PlayerRow key={player.id} player={player} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
