import { useCallback, useEffect, useMemo } from "react"
import {
  ArrowLeftIcon,
  BarChart3Icon,
  ClipboardListIcon,
  LogOutIcon,
  ShieldAlertIcon,
  Volume2Icon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react"
import { useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { StatusBadge } from "@/components/shared/identity"
import { EmptyState, LoadingState } from "@/components/shared/states"
import { ThemeToggle } from "@/components/theme/theme-toggle"
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useMediaQuery } from "@/hooks/use-media-query"
import { apiRequest } from "@/lib/api"
import { ROLE_LABELS } from "@/lib/format"
import { cn } from "@/lib/utils"
import { loadCurrentUser } from "@/modules/auth/api"
import { ActivityFeed } from "@/modules/live-auction/components/activity-feed"
import { AuctioneerControls } from "@/modules/live-auction/components/auctioneer-controls"
import { BidPanel } from "@/modules/live-auction/components/bid-panel"
import { CurrentPlayerCard } from "@/modules/live-auction/components/current-player-card"
import { LiveLeaderboard, SoldList, UnsoldList, UpcomingList } from "@/modules/live-auction/components/player-lists"
import { TeamsPanel } from "@/modules/live-auction/components/teams-panel"
import { useAuctionConnection, type ConnectionMode } from "@/modules/live-auction/hooks/use-auction-connection"
import { LiveAuctionContext } from "@/modules/live-auction/live-context"
import { useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import { announcer } from "@/modules/live-auction/voice/announcer"
import { useVoiceUnlocked } from "@/modules/live-auction/voice/use-voice-unlocked"
import { VoiceSettings } from "@/modules/live-auction/voice/voice-settings"
import { useVoiceStore } from "@/modules/live-auction/voice/voice-store"
import { useAuthStore } from "@/stores/auth-store"
import { useRoomSessionStore } from "@/stores/room-session-store"

function ConnectionIndicator() {
  const connection = useLiveAuctionStore((store) => store.connection)
  const online = connection === "open"
  return (
    <span
      className={cn(
        "flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        online ? "bg-success/15 text-success" : "bg-warning/20 text-amber-700 dark:text-warning",
      )}
      role="status"
    >
      {online ? <WifiIcon className="size-3" /> : <WifiOffIcon className="size-3" />}
      <span className="hidden sm:inline">{online ? "Live" : connection === "connecting" ? "Connecting" : "Reconnecting"}</span>
    </span>
  )
}

function VoicePrompt() {
  const enabled = useVoiceStore((store) => store.enabled)
  const unlocked = useVoiceUnlocked()
  if (!enabled || unlocked) return null
  return (
    <Alert>
      <Volume2Icon />
      <AlertDescription>Voice announcements are on. Your browser needs one tap to allow audio.</AlertDescription>
      <AlertAction>
        <Button size="sm" onClick={() => announcer.unlock()}>
          Enable voice
        </Button>
      </AlertAction>
    </Alert>
  )
}

function CompletedPanel({ roomId }: { roomId: string }) {
  const me = useLiveAuctionStore((store) => store.me)
  const isAdmin = useLiveAuctionStore((store) => store.isAdmin)
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-heading font-semibold">The auction is over</p>
          <p className="text-sm text-muted-foreground">
            {me?.role === "team_manager"
              ? "Pick your playing XI and impact player from your squad."
              : "Teams are now submitting their playing XI."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {me?.role === "team_manager" && me.team_id && (
            <ButtonLink to={`/auction/${roomId}/lineup/${me.team_id}`}>
              <ClipboardListIcon /> Build playing XI
            </ButtonLink>
          )}
          {isAdmin && (
            <ButtonLink to={`/rooms/${roomId}?tab=lineups`} variant="outline">
              <ClipboardListIcon /> Review lineups
            </ButtonLink>
          )}
          <ButtonLink to={`/results/${roomId}`} variant="outline">
            <BarChart3Icon /> Results
          </ButtonLink>
        </div>
      </CardContent>
    </Card>
  )
}

function LiveAuctionView({ roomId, onLeave }: { roomId: string; onLeave: () => void }) {
  const state = useLiveAuctionStore((store) => store.state)
  const me = useLiveAuctionStore((store) => store.me)
  const isAdmin = useLiveAuctionStore((store) => store.isAdmin)
  const connection = useLiveAuctionStore((store) => store.connection)
  const isDesktop = useMediaQuery("(min-width: 1024px)")

  if (connection === "unauthorized") {
    return (
      <EmptyState
        icon={ShieldAlertIcon}
        title="You can't access this room"
        description="Your session ended or you were removed. Use the room link or your invite to join again."
        className="mx-auto mt-10 max-w-md"
      />
    )
  }
  if (!state) return <LoadingState label="Connecting to the auction…" className="min-h-[50svh]" />

  const canControl = isAdmin || (me?.role === "auctioneer" && me.is_approved)
  const isManager = me?.role === "team_manager"
  const completed = state.room.status === "completed"

  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
          {isAdmin && (
            <ButtonLink to={`/rooms/${roomId}`} variant="ghost" size="icon" aria-label="Back to room console">
              <ArrowLeftIcon />
            </ButtonLink>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-sm font-semibold sm:text-base">{state.room.room_name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {isAdmin ? "Admin" : me ? `${me.display_name} · ${ROLE_LABELS[me.role]}` : ""}
            </p>
          </div>
          <StatusBadge status={state.room.status} />
          <ConnectionIndicator />
          <VoiceSettings />
          <ThemeToggle />
          {!isAdmin && (
            <Button variant="ghost" size="icon" aria-label="Leave room" onClick={onLeave}>
              <LogOutIcon />
            </Button>
          )}
        </div>
      </header>

      <main className={cn("mx-auto w-full max-w-7xl space-y-4 px-4 py-4", isManager && !completed && "pb-48 lg:pb-6")}>
        <VoicePrompt />
        {me?.role === "team_manager" && !me.is_approved && (
          <Alert>
            <ShieldAlertIcon />
            <AlertDescription>An admin needs to approve you as manager of your team before you can bid.</AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            <CurrentPlayerCard />
            {canControl && <AuctioneerControls />}
            {isManager && !completed && isDesktop && <BidPanel />}
            {completed && <CompletedPanel roomId={roomId} />}
            <Card>
              <CardContent>
                <Tabs defaultValue="upcoming">
                  <TabsList className="w-full justify-start overflow-x-auto">
                    <TabsTrigger value="upcoming">
                      Upcoming <Badge variant="secondary">{state.player_counts.pending}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="sold">
                      Sold <Badge variant="secondary">{state.player_counts.sold}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="unsold">
                      Unsold <Badge variant="secondary">{state.player_counts.unsold}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="leaderboard">Top buys</TabsTrigger>
                    <TabsTrigger value="teams" className="lg:hidden">
                      Teams
                    </TabsTrigger>
                    <TabsTrigger value="activity" className="lg:hidden">
                      Activity
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="upcoming" className="pt-2">
                    <UpcomingList />
                  </TabsContent>
                  <TabsContent value="sold" className="pt-2">
                    <SoldList />
                  </TabsContent>
                  <TabsContent value="unsold" className="pt-2">
                    <UnsoldList />
                  </TabsContent>
                  <TabsContent value="leaderboard" className="pt-2">
                    <LiveLeaderboard />
                  </TabsContent>
                  <TabsContent value="teams" className="pt-2 lg:hidden">
                    <TeamsPanel className="border-0 p-0 shadow-none ring-0" />
                  </TabsContent>
                  <TabsContent value="activity" className="max-h-[60svh] overflow-y-auto pt-2 lg:hidden">
                    <ActivityFeed />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>

          <aside className="hidden space-y-4 lg:block">
            <TeamsPanel />
            <Card>
              <CardHeader>
                <CardTitle>Live activity</CardTitle>
              </CardHeader>
              <CardContent className="max-h-[28rem] overflow-y-auto">
                <ActivityFeed />
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>

      {isManager && !completed && !isDesktop && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <BidPanel compact className="border-0 bg-transparent p-0 shadow-none ring-0" />
        </div>
      )}
    </>
  )
}

export function LiveAuctionPage() {
  const { roomId = "" } = useParams()
  const navigate = useNavigate()
  const session = useRoomSessionStore((store) => store.sessions[roomId])
  const removeSession = useRoomSessionStore((store) => store.remove)
  const authStatus = useAuthStore((store) => store.status)
  const user = useAuthStore((store) => store.user)

  useEffect(() => {
    if (!session && authStatus === "unknown") void loadCurrentUser()
  }, [session, authStatus])

  const mode: ConnectionMode | null = session ? "participant" : user ? "admin" : null
  const roomCode = useLiveAuctionStore((store) => store.state?.room.room_code)
  const exitPath = roomCode ? `/join/${roomCode}` : "/"

  const onKicked = useCallback(() => {
    removeSession(roomId)
    toast.error("You were removed from this room")
    navigate(exitPath, { replace: true })
  }, [navigate, removeSession, roomId, exitPath])

  const { send, requestState } = useAuctionConnection(roomId, mode, onKicked)
  const contextValue = useMemo(() => ({ roomId, send, requestState }), [roomId, send, requestState])

  const connection = useLiveAuctionStore((store) => store.connection)
  useEffect(() => {
    if (connection === "unauthorized" && session) {
      removeSession(roomId)
      toast.error("Your session in this room has ended")
      if (roomCode) navigate(exitPath, { replace: true })
    }
  }, [connection, session, removeSession, roomId, roomCode, exitPath, navigate])

  const leave = async () => {
    try {
      await apiRequest(`/auction-rooms/${roomId}/leave`, { method: "POST", auth: { roomId } })
    } catch {
      // the session may already be gone; leaving locally is enough
    }
    removeSession(roomId)
    toast.success("You left the room")
    navigate(exitPath, { replace: true })
  }

  if (!mode) {
    if (!session && authStatus === "unknown") return <LoadingState label="Checking access…" className="min-h-svh" />
    return (
      <div className="flex min-h-svh items-center justify-center px-4">
        <EmptyState
          icon={ShieldAlertIcon}
          title="Join this room first"
          description="Open the room link or invite link you were given to join, then come back to this page."
          className="max-w-md"
        />
      </div>
    )
  }

  return (
    <LiveAuctionContext.Provider value={contextValue}>
      <div className="min-h-svh bg-background">
        <LiveAuctionView roomId={roomId} onLeave={leave} />
      </div>
    </LiveAuctionContext.Provider>
  )
}
