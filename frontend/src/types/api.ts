export type PlayerCategory = "batsman" | "wicket_keeper" | "all_rounder" | "bowler"
export type BattingStyle = "right_handed" | "left_handed"
export type AuctionStatus = "draft" | "waiting" | "live" | "paused" | "completed" | "cancelled"
export type PlayerOrderMode = "sequential" | "shuffled" | "manual"
export type ParticipantRole = "auctioneer" | "team_manager" | "spectator"
export type RoomPlayerStatus = "pending" | "current" | "sold" | "unsold" | "withdrawn"
export type LineupStatus = "not_started" | "draft" | "submitted" | "locked"

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown }
}

export interface User {
  id: string
  username: string
  email?: string | null
  role: "admin"
  is_active: boolean
  created_at: string
  last_login_at: string | null
}

export interface TokenResponse {
  access_token: string
  token_type: "bearer"
  expires_at: string
}

export interface HomeGround {
  stadium: string
  city: string
  state: string
  country: string
}

export interface Team {
  id: string
  name: string
  short_name: string
  logo_url: string | null
  home_ground: HomeGround
  primary_color: string
  secondary_color: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type TeamInput = Omit<Team, "id" | "created_at" | "updated_at">

export interface PlayerStats {
  matches?: number | null
  runs?: number | null
  batting_average?: number | null
  strike_rate?: number | null
  centuries?: number | null
  half_centuries?: number | null
  wickets?: number | null
  bowling_average?: number | null
  economy?: number | null
  best_bowling?: string | null
  catches?: number | null
  stumpings?: number | null
}

export interface Player {
  id: string
  full_name: string
  short_name: string | null
  country: string
  is_overseas: boolean
  category: PlayerCategory
  date_of_birth: string | null
  batting_style: BattingStyle | null
  bowling_style: string | null
  base_price: number
  stats: PlayerStats
  profile_image: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface PlayerInput {
  full_name: string
  short_name: string | null
  country: string
  category: PlayerCategory
  date_of_birth: string | null
  batting_style: BattingStyle | null
  bowling_style: string | null
  base_price: number
  stats: PlayerStats
  profile_image: string | null
  is_active: boolean
}

export interface PlayerOptions {
  countries: string[]
  categories: PlayerCategory[]
  batting_styles: BattingStyle[]
  min_base_price: number
  max_base_price: number
}

export type ImportCell = string | number | null

export type ImportRecord = Record<
  | "full_name"
  | "short_name"
  | "country"
  | "category"
  | "date_of_birth"
  | "batting_style"
  | "bowling_style"
  | "base_price"
  | "matches"
  | "runs"
  | "batting_average"
  | "strike_rate"
  | "centuries"
  | "half_centuries"
  | "wickets"
  | "bowling_average"
  | "economy"
  | "best_bowling"
  | "catches"
  | "stumpings"
  | "profile_image",
  ImportCell
>

export interface FieldError {
  field: string
  message: string
}

export interface ImportRow {
  row_number: number
  data: ImportRecord
  errors: FieldError[]
  is_valid: boolean
}

export interface ImportPreview {
  rows: ImportRow[]
  total_rows: number
  valid_rows: number
  invalid_rows: number
}

export interface RoomSettings {
  total_purse: number
  minimum_players: number
  maximum_players: number
  maximum_foreign_players: number
  bidding_timer_seconds: number
  minimum_bid_increment: number
}

export interface LastResult {
  room_player_id: string
  outcome: "sold" | "unsold"
  team_id: string | null
  price: number | null
}

export interface AuctionState {
  status: AuctionStatus
  current_player_id: string | null
  current_bid: number | null
  current_bid_team_id: string | null
  current_bid_participant_id: string | null
  bid_count: number
  timer_started_at: string | null
  timer_deadline_at: string | null
  paused_remaining_ms: number | null
  next_player_at: string | null
  last_result: LastResult | null
  version: number
}

export interface Room {
  id: string
  room_name: string
  room_code: string
  created_by: string
  access: { is_private: boolean; require_approval: boolean }
  settings: RoomSettings
  auction_state: AuctionState
  player_order_mode: PlayerOrderMode
  counts: { teams: number; players: number; participants: number }
  created_at: string
  updated_at: string
}

export interface RoomCreateInput {
  room_name: string
  is_private: boolean
  room_secret: string | null
  require_approval: boolean
  settings: RoomSettings
  player_order_mode: PlayerOrderMode
}

export interface Eligibility {
  is_eligible: boolean
  issues: string[]
}

export interface CategoryCounts {
  batsman: number
  wicket_keeper: number
  all_rounder: number
  bowler: number
}

export interface RoomTeam {
  id: string
  team_id: string
  name: string
  short_name: string
  logo_url: string | null
  home_ground: HomeGround
  primary_color: string
  secondary_color: string
  purse: { initial_amount: number; remaining_amount: number; spent_amount: number }
  squad: { total_players: number; indian_players: number; foreign_players: number }
  category_counts: CategoryCounts
  status: string
  eligibility: Eligibility
}

export interface PlayerSnapshot {
  full_name: string
  short_name: string | null
  country: string
  is_overseas: boolean
  category: PlayerCategory
  date_of_birth: string | null
  batting_style: string | null
  bowling_style: string | null
  base_price: number
  stats: PlayerStats
  profile_image: string | null
}

export interface RoomPlayer {
  id: string
  player_id: string
  player_snapshot: PlayerSnapshot
  auction_order: number
  status: RoomPlayerStatus
  sale: { team_id: string; sold_price: number; sold_at: string } | null
}

export interface Participant {
  id: string
  room_id: string
  display_name: string
  role: ParticipantRole
  team_id: string | null
  is_approved: boolean
  is_connected: boolean
  joined_at: string
  last_seen_at: string | null
}

export interface Invite {
  team_id: string | null
  team_name: string | null
  role: ParticipantRole
  token: string
}

export interface Invites {
  room_code: string
  invites: Invite[]
}

export interface RoomLookup {
  id: string
  room_name: string
  room_code: string
  status: AuctionStatus
  is_private: boolean
  require_approval: boolean
  teams: { team_id: string; name: string; short_name: string; logo_url: string | null; primary_color: string }[]
  invite_role: ParticipantRole | null
  invite_team_id: string | null
}

export interface JoinResponse {
  participant: Participant
  session_token: string
}

export interface Bid {
  id: string
  room_player_id: string
  player_id: string
  team_id: string
  participant_id: string | null
  bid_amount: number
  bid_sequence: number
  created_at: string
}

export interface LeaderboardEntry {
  rank: number
  room_player_id: string
  player_name: string
  category: PlayerCategory
  country: string
  is_overseas: boolean
  profile_image: string | null
  team_id: string
  team_name: string
  team_short_name: string
  sold_price: number
}

export interface PlayerStatusCounts {
  total: number
  pending: number
  current: number
  sold: number
  unsold: number
  withdrawn: number
}

export interface FullState {
  room: {
    id: string
    room_name: string
    room_code: string
    status: AuctionStatus
    is_private: boolean
    settings: RoomSettings
    player_order_mode: PlayerOrderMode
  }
  auction_state: AuctionState
  current_player: RoomPlayer | null
  current_bids: Bid[]
  teams: RoomTeam[]
  player_counts: PlayerStatusCounts
  me: Participant | null
  is_admin: boolean
  server_time: string
}

export interface AuctionEvent {
  id: string
  event_type: string
  actor_id: string | null
  data: Record<string, unknown>
  created_at: string
}

export interface Squad {
  team: RoomTeam
  players: RoomPlayer[]
  by_category: Record<PlayerCategory, RoomPlayer[]>
}

export interface Lineup {
  room_team_id: string
  team_id: string
  playing_xi: string[]
  impact_player_id: string | null
  status: LineupStatus
  submitted_by: string | null
  submitted_at: string | null
  updated_at: string | null
}

export interface DashboardSummary {
  teams: { total: number; active: number }
  players: { total: number; active: number }
  players_by_category: Record<PlayerCategory, number>
  overseas_players: number
  rooms_by_status: Record<AuctionStatus, number>
  recent_rooms: Room[]
}

export interface PublicSummary {
  room: { id: string; room_name: string; status: AuctionStatus; settings: RoomSettings; completed_at: string | null }
  totals: { teams: number; players_sold: number; players_unsold: number; total_spent: number; highest_sale: number | null }
  category_distribution: Record<PlayerCategory, number>
  top_buys: LeaderboardEntry[]
  sold: RoomPlayer[]
  unsold: RoomPlayer[]
}

export interface PublicLineup {
  status: LineupStatus
  playing_xi: RoomPlayer[]
  impact_player: RoomPlayer | null
}

export interface PublicTeam {
  team: RoomTeam
  lineup: PublicLineup | null
}

export interface PublicTeamDetail extends PublicTeam {
  players: RoomPlayer[]
  by_category: Record<PlayerCategory, RoomPlayer[]>
}
