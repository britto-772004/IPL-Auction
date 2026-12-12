import { useState } from "react"
import { ActivityIcon, ListOrderedIcon, MessageCircleIcon, ShieldIcon, TrophyIcon, UserCheckIcon, UserXIcon, UsersIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { ActivityFeed } from "@/modules/live-auction/components/activity-feed"
import { ChatPanel } from "@/modules/live-auction/components/chat-panel"
import { LiveLeaderboard, SoldList, UnsoldList, UpcomingList } from "@/modules/live-auction/components/player-lists"
import { TeamsPanel } from "@/modules/live-auction/components/teams-panel"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"

type PlayerTab = "upcoming" | "sold" | "unsold" | "top"
type Panel = "players" | "teams" | "activity" | "chat"

interface TabConfig {
  key: PlayerTab
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  gradient: string
}

const TABS: TabConfig[] = [
  { key: "upcoming", label: "Upcoming", description: "Players still to come, in auction order.", icon: ListOrderedIcon, gradient: "from-primary to-[color-mix(in_oklch,var(--primary),var(--teal)_50%)]" },
  { key: "sold", label: "Sold", description: "Everyone who has found a team.", icon: UserCheckIcon, gradient: "from-emerald-400 to-teal-600" },
  { key: "unsold", label: "Unsold", description: "Players nobody bid on. They can be requeued.", icon: UserXIcon, gradient: "from-rose-500 to-orange-500" },
  { key: "top", label: "Top buys", description: "The most expensive players so far.", icon: TrophyIcon, gradient: "from-gold to-orange-500" },
]

const SIDE_PANELS: Record<Exclude<Panel, "players">, { title: string; description: string; icon: React.ComponentType<{ className?: string }>; gradient: string }> = {
  chat: { title: "Live chat", description: "Talk to everyone in the room. Reply to a message or react with an emoji.", icon: MessageCircleIcon, gradient: "from-fuchsia-500 to-primary" },
  teams: { title: "Teams", description: "Purses and squads. Tap a team for its full squad.", icon: ShieldIcon, gradient: "from-pink to-primary" },
  activity: { title: "Activity", description: "Every bid and result as it happens.", icon: ActivityIcon, gradient: "from-teal to-primary" },
}

function TabBody({ tab }: { tab: PlayerTab }) {
  switch (tab) {
    case "upcoming":
      return <UpcomingList />
    case "sold":
      return <SoldList />
    case "unsold":
      return <UnsoldList />
    case "top":
      return <LiveLeaderboard />
  }
}

/**
 * One "Players" button opens a large popup with Upcoming / Sold / Unsold / Top buys as tabs
 * (Upcoming first). Teams and Activity get their own buttons on small screens, where the
 * side column that normally shows them is hidden.
 */
export function ListLauncher() {
  const counts = useLiveAuctionStore((store) => store.state?.player_counts)
  const unreadChat = useLiveAuctionStore((store) => store.unreadChat)
  const [open, setOpen] = useState(false)
  // Kept after closing so the popup doesn't change content while it fades out.
  const [panel, setPanel] = useState<Panel>("players")
  const [tab, setTab] = useState<PlayerTab>("upcoming")
  if (!counts) return null

  const countFor = (key: PlayerTab): number | null =>
    key === "upcoming" ? counts.pending : key === "sold" ? counts.sold : key === "unsold" ? counts.unsold : null
  const activeTab = TABS.find((item) => item.key === tab) ?? TABS[0]
  const side = panel === "players" ? null : SIDE_PANELS[panel]

  const show = (next: Panel) => {
    setPanel(next)
    if (next === "players") setTab("upcoming")
    setOpen(true)
  }

  const HeaderIcon = side ? side.icon : activeTab.icon
  const gradient = side ? side.gradient : activeTab.gradient

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => show("players")}
          className="group relative col-span-2 flex items-center gap-4 overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),var(--pink)_55%)] p-4 text-left text-white shadow-lg shadow-primary/35 transition-all hover:-translate-y-0.5 hover:shadow-xl focus-visible:ring-4 focus-visible:ring-ring/50 focus-visible:outline-none active:translate-y-0"
        >
          <UsersIcon className="absolute -right-4 -bottom-5 size-24 rotate-12 opacity-20 transition-transform group-hover:scale-110 group-hover:rotate-6" />
          <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30">
            <UsersIcon className="size-6" />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="block font-heading text-lg leading-tight font-black">Players</span>
            <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-medium opacity-90">
              <span>{counts.pending} upcoming</span>
              <span>{counts.sold} sold</span>
              <span>{counts.unsold} unsold</span>
            </span>
          </span>
          <span className="relative hidden rounded-full bg-white/20 px-3 py-1 text-xs font-semibold sm:block">Open lists</span>
        </button>

        <button
          type="button"
          onClick={() => show("chat")}
          className="group relative col-span-2 flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-fuchsia-500 to-primary p-3.5 text-left text-white shadow-md shadow-fuchsia-500/30 transition-all hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
        >
          <MessageCircleIcon className="absolute -right-2 -bottom-4 size-16 rotate-12 opacity-20" />
          <MessageCircleIcon className="relative size-5 shrink-0" />
          <span className="relative flex-1 font-heading font-bold">Live chat</span>
          {unreadChat > 0 && (
            <span className="relative flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-xs font-black text-fuchsia-600 tabular-nums shadow">
              {unreadChat > 99 ? "99+" : unreadChat}
            </span>
          )}
        </button>

        {(["teams", "activity"] as const).map((key) => {
          const item = SIDE_PANELS[key]
          return (
            <button
              key={key}
              type="button"
              onClick={() => show(key)}
              className={cn(
                "group relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br p-3.5 text-left text-white shadow-md transition-all hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden",
                item.gradient,
              )}
            >
              <item.icon className="absolute -right-2 -bottom-3 size-14 rotate-12 opacity-20" />
              <item.icon className="relative size-5 shrink-0" />
              <span className="relative font-heading font-bold">{item.title}</span>
            </button>
          )
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="h-[90svh] max-h-[90svh] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:max-w-4xl"
        >
          <div className={cn("relative flex items-center gap-3 overflow-hidden bg-gradient-to-br px-4 py-4 text-white transition-colors sm:gap-4 sm:px-7 sm:py-5", gradient)}>
            <HeaderIcon className="absolute -top-4 right-16 size-32 rotate-12 opacity-15" />
            <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur-sm">
              <HeaderIcon className="size-5" />
            </span>
            <div className="relative min-w-0 flex-1">
              <DialogTitle className="font-heading text-xl leading-tight font-black text-white sm:text-2xl">
                {side ? side.title : "Players"}
              </DialogTitle>
              <DialogDescription className="text-white/80">{side ? side.description : activeTab.description}</DialogDescription>
            </div>
            <DialogClose render={<Button variant="ghost" size="icon-lg" className="relative text-white hover:bg-white/20 hover:text-white" />}>
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogClose>
          </div>

          {panel === "chat" ? (
            <ChatPanel className="h-full bg-gradient-to-b from-primary/5 to-transparent" />
          ) : side ? (
            <div className="overflow-y-auto bg-gradient-to-b from-primary/5 to-transparent p-4 sm:p-6">
              {panel === "teams" ? <TeamsPanel className="border-0 bg-transparent p-0 shadow-none ring-0" /> : <ActivityFeed />}
            </div>
          ) : (
            <Tabs value={tab} onValueChange={(value) => setTab(value as PlayerTab)} className="flex min-h-0 flex-col">
              <div className="border-b border-primary/10 bg-card/60 px-3 py-2.5 sm:px-6">
                <TabsList className="grid h-auto w-full grid-cols-4 gap-1 p-1">
                  {TABS.map((item) => {
                    const count = countFor(item.key)
                    return (
                      <TabsTrigger key={item.key} value={item.key} className="h-auto flex-col gap-0.5 py-1.5 text-xs sm:flex-row sm:gap-2 sm:py-2 sm:text-sm">
                        <item.icon className="hidden size-4 sm:block" />
                        <span>{item.label}</span>
                        {count !== null && (
                          <span className="rounded-full bg-primary/15 px-1.5 text-[11px] font-bold tabular-nums">{count}</span>
                        )}
                      </TabsTrigger>
                    )
                  })}
                </TabsList>
              </div>
              {TABS.map((item) => (
                <TabsContent key={item.key} value={item.key} className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-b from-primary/5 to-transparent p-4 sm:p-6">
                  <TabBody tab={item.key} />
                </TabsContent>
              ))}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
