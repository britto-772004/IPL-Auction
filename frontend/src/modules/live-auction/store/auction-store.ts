import { create } from "zustand"

import { CATEGORY_LABELS, formatINR, speakableAmount } from "@/lib/format"
import type {
  ActivityItem,
  BidAcceptedData,
  ChatMessage,
  ConnectionStatus,
  Effect,
  LastSettled,
  LeaderboardData,
  ParticipantData,
  PlayerAnnouncedData,
  PlayerSoldData,
  PlayerUnsoldData,
  ServerMessage,
  TimerData,
} from "@/modules/live-auction/types"
import { useAuthStore } from "@/stores/auth-store"
import type { AuctionState, Bid, FullState, LeaderboardEntry, Participant, RoomTeam } from "@/types/api"

export const NO_TEAMS: RoomTeam[] = []

const MAX_ACTIVITY = 100
const MAX_SEEN = 500

interface LiveAuctionState {
  connection: ConnectionStatus
  state: FullState | null
  me: Participant | null
  isAdmin: boolean
  bids: Bid[]
  activity: ActivityItem[]
  leaderboard: LeaderboardEntry[] | null
  lastSettled: LastSettled | null
  chat: ChatMessage[]
  unreadChat: number
  /** How many chat panels are on screen right now; unread only counts while it's 0. */
  chatViewers: number
  clockOffsetMs: number
  seen: string[]
  pendingBid: { requestId: string; amount: number } | null
  setConnection: (status: ConnectionStatus) => void
  mergeChat: (messages: ChatMessage[]) => void
  setChatViewer: (delta: 1 | -1) => void
  markChatRead: () => void
  setPendingBid: (pending: { requestId: string; amount: number } | null) => void
  receive: (message: ServerMessage) => Effect[]
  reset: () => void
}

const initial = {
  connection: "idle" as ConnectionStatus,
  state: null,
  me: null,
  isAdmin: false,
  bids: [],
  activity: [],
  leaderboard: null,
  lastSettled: null,
  chat: [],
  unreadChat: 0,
  chatViewers: 0,
  clockOffsetMs: 0,
  seen: [],
  pendingBid: null,
}

function teamName(teams: RoomTeam[], teamId: string | null | undefined): string {
  return teams.find((team) => team.team_id === teamId)?.name ?? "A team"
}

function pushActivity(list: ActivityItem[], item: ActivityItem): ActivityItem[] {
  if (list.some((existing) => existing.id === item.id)) return list
  return [item, ...list].slice(0, MAX_ACTIVITY)
}

function withAuctionState(state: FullState, auctionState: AuctionState): FullState {
  return { ...state, auction_state: auctionState, room: { ...state.room, status: auctionState.status } }
}

const MAX_CHAT = 300

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(existing.map((message) => [message.id, message]))
  for (const message of incoming) byId.set(message.id, message)
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-MAX_CHAT)
}

export const useLiveAuctionStore = create<LiveAuctionState>()((set, get) => ({
  ...initial,
  setConnection: (connection) => set({ connection }),
  setPendingBid: (pendingBid) => set({ pendingBid }),
  reset: () => set((current) => ({ ...initial, chatViewers: current.chatViewers })),
  mergeChat: (messages) =>
    set((current) => ({ chat: mergeMessages(current.chat, messages) })),
  setChatViewer: (delta) => set((current) => ({ chatViewers: Math.max(0, current.chatViewers + delta) })),
  markChatRead: () => set({ unreadChat: 0 }),

  receive: (message) => {
    const effects: Effect[] = []
    const current = get()
    const offset = new Date(message.server_time).getTime() - Date.now()

    if (message.event_id) {
      if (current.seen.includes(message.event_id + message.type)) return effects
    }
    const seen = message.event_id
      ? [...current.seen, message.event_id + message.type].slice(-MAX_SEEN)
      : current.seen

    if (message.type === "auction_state") {
      const full = message.data as unknown as FullState
      set({
        state: full,
        me: full.me ?? current.me,
        isAdmin: full.me ? false : full.is_admin || current.isAdmin,
        bids: full.current_bids,
        clockOffsetMs: offset,
        seen,
      })
      effects.push({ kind: "invalidate", scopes: ["upcoming", "sold", "unsold", "leaderboard", "events"] })
      return effects
    }

    if (message.type === "chat_message") {
      const incoming = (message.data as unknown as { message: ChatMessage }).message
      const selfId = current.me?.id ?? useAuthStore.getState().user?.id
      const unread = incoming.author_id !== selfId && current.chatViewers === 0
      set({
        chat: mergeMessages(current.chat, [incoming]),
        unreadChat: unread && !current.chat.some((item) => item.id === incoming.id) ? current.unreadChat + 1 : current.unreadChat,
      })
      return effects
    }
    if (message.type === "chat_reaction") {
      const data = message.data as unknown as { message_id: string; reactions: Record<string, string[]> }
      set({
        chat: current.chat.map((item) => (item.id === data.message_id ? { ...item, reactions: data.reactions } : item)),
      })
      return effects
    }

    const state = current.state
    if (!state) return effects
    const stale = message.version !== null && message.version < state.auction_state.version
    const teams = state.teams
    const at = message.server_time

    switch (message.type) {
      case "player_announced": {
        if (stale) break
        const data = message.data as unknown as PlayerAnnouncedData
        const snapshot = data.room_player.player_snapshot
        set({
          state: {
            ...withAuctionState(state, data.auction_state),
            current_player: data.room_player,
            current_bids: [],
            player_counts: {
              ...state.player_counts,
              pending: Math.max(0, state.player_counts.pending - 1),
              current: 1,
            },
          },
          bids: [],
          lastSettled: null,
          activity: pushActivity(current.activity, {
            id: message.event_id ?? at,
            kind: "announced",
            title: `${snapshot.full_name} is up`,
            detail: `${CATEGORY_LABELS[snapshot.category]} · base ${formatINR(snapshot.base_price)}`,
            amount: snapshot.base_price,
            at,
          }),
        })
        effects.push({
          kind: "announce",
          key: `${message.event_id}:announced`,
          priority: "high",
          text: `Next player, ${snapshot.full_name}, ${CATEGORY_LABELS[snapshot.category]}, base price ${speakableAmount(snapshot.base_price)}.`,
        })
        effects.push({ kind: "sound", sound: "next" })
        effects.push({ kind: "invalidate", scopes: ["upcoming"] })
        break
      }

      case "bid_accepted": {
        const data = message.data as unknown as BidAcceptedData
        const name = teamName(teams, data.bid.team_id)
        if (!stale) {
          set({
            state: withAuctionState(state, data.auction_state),
            bids: [data.bid, ...current.bids.filter((bid) => bid.id !== data.bid.id)].slice(0, 50),
          })
        }
        set((latest) => ({
          activity: pushActivity(latest.activity, {
            id: message.event_id ?? data.bid.id,
            kind: "bid",
            title: `${name} bid ${formatINR(data.bid.bid_amount)}`,
            detail: data.participant_name,
            teamId: data.bid.team_id,
            amount: data.bid.bid_amount,
            at: data.bid.created_at,
          }),
        }))
        if (data.request_id && current.pendingBid?.requestId === data.request_id) {
          effects.push({ kind: "bid-settled", requestId: data.request_id })
        }
        effects.push({
          kind: "announce",
          key: `${message.event_id}:bid`,
          priority: "bid",
          text: `${name}, ${speakableAmount(data.bid.bid_amount)}.`,
        })
        break
      }

      case "timer_updated": {
        if (stale) break
        const data = message.data as unknown as TimerData
        set({
          state: { ...state, auction_state: { ...state.auction_state, ...data } },
          clockOffsetMs: offset,
        })
        break
      }

      case "player_sold": {
        const data = message.data as unknown as PlayerSoldData
        const name = data.room_player.player_snapshot.full_name
        if (!stale) {
          set({
            state: {
              ...withAuctionState(state, data.auction_state),
              current_player: null,
              current_bids: [],
              teams: teams.map((team) => (team.team_id === data.team.team_id ? data.team : team)),
              player_counts: {
                ...state.player_counts,
                current: 0,
                sold: state.player_counts.sold + 1,
              },
            },
            bids: [],
            lastSettled: { player: data.room_player, outcome: "sold", team: data.team, price: data.sold_price },
          })
        }
        set((latest) => ({
          activity: pushActivity(latest.activity, {
            id: message.event_id ?? at,
            kind: "sold",
            title: `${name} SOLD to ${data.team.name}`,
            detail: formatINR(data.sold_price),
            teamId: data.team.team_id,
            amount: data.sold_price,
            at,
          }),
        }))
        effects.push({
          kind: "announce",
          key: `${message.event_id}:sold`,
          priority: "high",
          text: `Sold! ${name} goes to ${data.team.name} for ${speakableAmount(data.sold_price)}.`,
        })
        effects.push({ kind: "sound", sound: "sold" })
        effects.push({ kind: "invalidate", scopes: ["sold", "squads"] })
        break
      }

      case "player_unsold": {
        const data = message.data as unknown as PlayerUnsoldData
        const name = data.room_player.player_snapshot.full_name
        if (!stale) {
          set({
            state: {
              ...withAuctionState(state, data.auction_state),
              current_player: null,
              current_bids: [],
              player_counts: {
                ...state.player_counts,
                current: 0,
                unsold: state.player_counts.unsold + 1,
              },
            },
            bids: [],
            lastSettled: { player: data.room_player, outcome: "unsold", team: null, price: null },
          })
        }
        set((latest) => ({
          activity: pushActivity(latest.activity, {
            id: message.event_id ?? at,
            kind: "unsold",
            title: `${name} is UNSOLD`,
            at,
          }),
        }))
        effects.push({
          kind: "announce",
          key: `${message.event_id}:unsold`,
          priority: "high",
          text: `${name} is unsold.`,
        })
        effects.push({ kind: "sound", sound: "unsold" })
        effects.push({ kind: "invalidate", scopes: ["unsold"] })
        break
      }

      case "team_updated": {
        const data = message.data as unknown as { team: RoomTeam }
        const latest = get().state
        if (latest) {
          set({
            state: {
              ...latest,
              teams: latest.teams.map((team) => (team.team_id === data.team.team_id ? data.team : team)),
            },
          })
        }
        break
      }

      case "leaderboard_updated": {
        set({ leaderboard: (message.data as unknown as LeaderboardData).leaderboard })
        effects.push({ kind: "invalidate", scopes: ["leaderboard"] })
        break
      }

      case "auction_paused":
      case "auction_resumed":
      case "auction_completed": {
        const data = message.data as unknown as { auction_state: AuctionState }
        if (!stale) set({ state: withAuctionState(state, data.auction_state) })
        const kind = message.type === "auction_paused" ? "paused" : message.type === "auction_resumed" ? "resumed" : "completed"
        const title =
          kind === "paused" ? "Auction paused" : kind === "resumed" ? "Auction resumed" : "Auction completed"
        set((latest) => ({ activity: pushActivity(latest.activity, { id: message.event_id ?? at, kind, title, at }) }))
        effects.push({ kind: "announce", key: `${message.event_id}:${kind}`, priority: "high", text: `${title}.` })
        if (kind === "completed") effects.push({ kind: "invalidate", scopes: ["upcoming", "sold", "unsold", "leaderboard"] })
        break
      }

      case "participant_updated": {
        const data = message.data as unknown as ParticipantData
        if (current.me && data.participant.id === current.me.id) {
          if (data.removed) effects.push({ kind: "kicked" })
          else {
            const changedApproval = data.participant.is_approved && !current.me.is_approved
            set({ me: { ...current.me, ...data.participant } })
            if (changedApproval) effects.push({ kind: "toast", level: "success", message: "You're approved to bid." })
          }
        }
        break
      }

      case "bid_rejected": {
        const data = message.data as unknown as { request_id: string | null; reason: string }
        effects.push({ kind: "toast", level: "error", message: data.reason })
        effects.push({ kind: "bid-settled", requestId: data.request_id })
        break
      }

      case "error": {
        const data = message.data as unknown as { message: string; request_id?: string | null }
        effects.push({ kind: "toast", level: "error", message: data.message })
        break
      }
    }

    set({ seen, clockOffsetMs: get().clockOffsetMs || offset })
    return effects
  },
}))

export function nextMinimumBid(state: FullState | null): number | null {
  if (!state?.current_player) return null
  const base = state.current_player.player_snapshot.base_price
  const current = state.auction_state.current_bid
  return current === null ? base : current + state.room.settings.minimum_bid_increment
}
