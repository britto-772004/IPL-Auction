import { useState } from "react"
import { ActivityIcon, ListOrderedIcon, ShieldIcon, TrophyIcon, UserCheckIcon, UserXIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { ActivityFeed } from "@/modules/live-auction/components/activity-feed"
import { LiveLeaderboard, SoldList, UnsoldList, UpcomingList } from "@/modules/live-auction/components/player-lists"
import { TeamsPanel } from "@/modules/live-auction/components/teams-panel"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"

type PanelKey = "upcoming" | "sold" | "unsold" | "top" | "teams" | "activity"

interface PanelConfig {
  key: PanelKey
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  gradient: string
  glow: string
  /** Hidden on large screens, where the side column already shows it. */
  mobileOnly?: boolean
}

const PANELS: PanelConfig[] = [
  { key: "upcoming", title: "Upcoming", description: "Players still to come, in auction order.", icon: ListOrderedIcon, gradient: "from-primary to-[color-mix(in_oklch,var(--primary),var(--teal)_50%)]", glow: "shadow-primary/35" },
  { key: "sold", title: "Sold", description: "Everyone who has found a team.", icon: UserCheckIcon, gradient: "from-emerald-400 to-teal-600", glow: "shadow-emerald-500/35" },
  { key: "unsold", title: "Unsold", description: "Players nobody bid on. They can be requeued.", icon: UserXIcon, gradient: "from-rose-500 to-orange-500", glow: "shadow-rose-500/35" },
  { key: "top", title: "Top buys", description: "The most expensive players so far.", icon: TrophyIcon, gradient: "from-gold to-orange-500", glow: "shadow-gold/35" },
  { key: "teams", title: "Teams", description: "Purses and squads. Tap a team for its full squad.", icon: ShieldIcon, gradient: "from-pink to-primary", glow: "shadow-pink/35", mobileOnly: true },
  { key: "activity", title: "Activity", description: "Every bid and result as it happens.", icon: ActivityIcon, gradient: "from-teal to-primary", glow: "shadow-teal/35", mobileOnly: true },
]

function PanelBody({ panel }: { panel: PanelKey }) {
  switch (panel) {
    case "upcoming":
      return <UpcomingList />
    case "sold":
      return <SoldList />
    case "unsold":
      return <UnsoldList />
    case "top":
      return <LiveLeaderboard />
    case "teams":
      return <TeamsPanel className="border-0 bg-transparent p-0 shadow-none ring-0" />
    case "activity":
      return <ActivityFeed />
  }
}

/** Row of colourful buttons; each opens its list in a large popup. */
export function ListLauncher() {
  const counts = useLiveAuctionStore((store) => store.state?.player_counts)
  const [open, setOpen] = useState(false)
  // Kept after closing so the popup doesn't change content while it fades out.
  const [active, setActive] = useState<PanelKey>("upcoming")
  if (!counts) return null

  const countFor = (key: PanelKey): number | null =>
    key === "upcoming" ? counts.pending : key === "sold" ? counts.sold : key === "unsold" ? counts.unsold : null
  const current = PANELS.find((panel) => panel.key === active) ?? PANELS[0]

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {PANELS.map((panel) => {
          const count = countFor(panel.key)
          return (
            <button
              key={panel.key}
              type="button"
              onClick={() => {
                setActive(panel.key)
                setOpen(true)
              }}
              className={cn(
                "group relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-left text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl focus-visible:ring-4 focus-visible:ring-ring/50 focus-visible:outline-none active:translate-y-0",
                panel.gradient,
                panel.glow,
                panel.mobileOnly && "lg:hidden",
              )}
            >
              <panel.icon className="absolute -right-3 -bottom-3 size-20 rotate-12 opacity-20 transition-transform group-hover:scale-110 group-hover:rotate-6" />
              <panel.icon className="size-5 opacity-90" />
              <p className="mt-3 text-xs font-medium tracking-wider uppercase opacity-85">{panel.title}</p>
              <p className="font-heading text-3xl leading-none font-black tabular-nums">{count ?? "View"}</p>
            </button>
          )
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="h-[90svh] max-h-[90svh] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:max-w-4xl"
        >
          <div className={cn("relative flex items-center gap-4 overflow-hidden bg-gradient-to-br px-5 py-5 text-white sm:px-7", current.gradient)}>
            <current.icon className="absolute -top-4 right-16 size-32 rotate-12 opacity-15" />
            <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur-sm">
              <current.icon className="size-6" />
            </span>
            <div className="relative min-w-0 flex-1">
              <DialogTitle className="font-heading text-2xl leading-tight font-black text-white">
                {current.title}
                {countFor(current.key) !== null && <span className="ml-2 rounded-full bg-white/20 px-2.5 py-0.5 align-middle text-sm font-bold tabular-nums">{countFor(current.key)}</span>}
              </DialogTitle>
              <DialogDescription className="text-white/80">{current.description}</DialogDescription>
            </div>
            <DialogClose render={<Button variant="ghost" size="icon-lg" className="relative text-white hover:bg-white/20 hover:text-white" />}>
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogClose>
          </div>
          <div className="overflow-y-auto bg-gradient-to-b from-primary/5 to-transparent p-4 sm:p-6">
            <PanelBody panel={active} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
