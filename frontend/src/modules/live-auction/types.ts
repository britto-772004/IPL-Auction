import type { AuctionState, Bid, LeaderboardEntry, Participant, RoomPlayer, RoomTeam } from "@/types/api"

export interface ServerMessage<T = Record<string, unknown>> {
  type: string
  event_id: string | null
  version: number | null
  server_time: string
  data: T
}

export interface BidAcceptedData {
  bid: Bid
  participant_name: string
  request_id: string | null
  auction_state: AuctionState
}

export interface PlayerAnnouncedData {
  room_player: RoomPlayer
  auction_state: AuctionState
}

export interface PlayerSoldData {
  room_player: RoomPlayer
  team: RoomTeam
  sold_price: number
  auction_state: AuctionState
}

export interface PlayerUnsoldData {
  room_player: RoomPlayer
  auction_state: AuctionState
}

export interface TimerData {
  current_player_id: string | null
  timer_started_at: string | null
  timer_deadline_at: string | null
  paused_remaining_ms: number | null
}

export interface ParticipantData {
  participant: Participant
  removed?: boolean
}

export interface LeaderboardData {
  leaderboard: LeaderboardEntry[]
}

export type ActivityKind =
  | "announced"
  | "bid"
  | "sold"
  | "unsold"
  | "paused"
  | "resumed"
  | "started"
  | "completed"
  | "joined"
  | "withdrawn"

export interface ActivityItem {
  id: string
  kind: ActivityKind
  title: string
  detail?: string
  teamId?: string | null
  amount?: number | null
  at: string
}

export interface ChatMessage {
  id: string
  author_id: string
  author_name: string
  /** "admin", or the participant's role */
  author_role: string
  team_id: string | null
  text: string
  reply_to: { id: string; author_name: string; text: string } | null
  /** emoji -> ids of everyone who reacted with it */
  reactions: Record<string, string[]>
  created_at: string
}

export const CHAT_REACTIONS = ["👍", "👏", "🔥", "😂", "😮", "😢", "❤️", "🎉"] as const
export const CHAT_MAX_LENGTH = 500

export interface LastSettled {
  player: RoomPlayer
  outcome: "sold" | "unsold"
  team: RoomTeam | null
  price: number | null
}

export type ConnectionStatus = "idle" | "connecting" | "open" | "reconnecting" | "closed" | "unauthorized"

export type Effect =
  | { kind: "announce"; key: string; text: string; priority: "high" | "bid" }
  | { kind: "toast"; level: "success" | "error" | "info"; message: string }
  | { kind: "invalidate"; scopes: ("upcoming" | "sold" | "unsold" | "leaderboard" | "events" | "squads")[] }
  | { kind: "bid-settled"; requestId: string | null }
  | { kind: "sound"; sound: "sold" | "unsold" | "next" }
  | { kind: "kicked" }
