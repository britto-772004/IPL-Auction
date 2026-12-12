from enum import StrEnum

API_PREFIX = "/api/v1"
CRORE = 10_000_000
LAKH = 100_000


class Collection(StrEnum):
    USERS = "users"
    PASSWORD_RESETS = "password_resets"
    TEAMS = "teams"
    PLAYERS = "players"
    AUCTION_ROOMS = "auction_rooms"
    ROOM_PARTICIPANTS = "room_participants"
    ROOM_TEAMS = "room_teams"
    ROOM_PLAYERS = "room_players"
    BIDS = "bids"
    AUCTION_EVENTS = "auction_events"
    TEAM_LINEUPS = "team_lineups"
    CHAT_MESSAGES = "chat_messages"


class UserRole(StrEnum):
    ADMIN = "admin"


class PlayerCategory(StrEnum):
    BATSMAN = "batsman"
    WICKET_KEEPER = "wicket_keeper"
    ALL_ROUNDER = "all_rounder"
    BOWLER = "bowler"


class AuctionStatus(StrEnum):
    DRAFT = "draft"
    WAITING = "waiting"
    LIVE = "live"
    PAUSED = "paused"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class PlayerOrderMode(StrEnum):
    SEQUENTIAL = "sequential"
    SHUFFLED = "shuffled"
    MANUAL = "manual"


class ParticipantRole(StrEnum):
    AUCTIONEER = "auctioneer"
    TEAM_MANAGER = "team_manager"
    SPECTATOR = "spectator"


class RoomPlayerStatus(StrEnum):
    PENDING = "pending"
    CURRENT = "current"
    SOLD = "sold"
    UNSOLD = "unsold"
    WITHDRAWN = "withdrawn"


class LineupStatus(StrEnum):
    NOT_STARTED = "not_started"
    DRAFT = "draft"
    SUBMITTED = "submitted"
    LOCKED = "locked"


class AuctionEventType(StrEnum):
    ROOM_CREATED = "room_created"
    PARTICIPANT_JOINED = "participant_joined"
    AUCTION_STARTED = "auction_started"
    AUCTION_PAUSED = "auction_paused"
    AUCTION_RESUMED = "auction_resumed"
    PLAYER_SELECTED = "player_selected"
    BID_PLACED = "bid_placed"
    PLAYER_SOLD = "player_sold"
    PLAYER_UNSOLD = "player_unsold"
    PLAYER_WITHDRAWN = "player_withdrawn"
    AUCTION_COMPLETED = "auction_completed"
