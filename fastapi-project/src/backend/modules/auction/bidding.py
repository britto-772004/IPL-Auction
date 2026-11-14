from typing import Any

from bson import ObjectId
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionEventType, AuctionStatus, Collection
from backend.core.exceptions import AppError
from backend.core.time import utc_now
from backend.core.transactions import run_in_transaction
from backend.modules.auction.common import state_payload, update_auction_state
from backend.modules.auction.events import record_event
from backend.modules.auction.queries import get_room, min_pending_base_price
from backend.modules.auction.schemas import BidOut
from backend.modules.auction.timer import deadline_after
from backend.modules.participants.dependencies import RoomActor
from backend.utils.formatting import format_inr


class BidRejectedError(AppError):
    status_code = 422
    code = "bid_rejected"


async def _validate_purse_rules(
    db: AsyncDatabase,
    session: AsyncClientSession,
    room: dict[str, Any],
    room_team: dict[str, Any],
    room_player: dict[str, Any],
    amount: int,
) -> None:
    settings = room["settings"]
    squad = room_team["squad"]
    remaining = room_team["purse"]["remaining_amount"]

    if amount > remaining:
        raise BidRejectedError(f"Insufficient purse: {format_inr(remaining)} remaining")
    if squad["total_players"] >= settings["maximum_players"]:
        raise BidRejectedError(
            f"Squad is full ({settings['maximum_players']} players maximum)"
        )
    if (
        room_player["player_snapshot"]["is_overseas"]
        and squad["foreign_players"] >= settings["maximum_foreign_players"]
    ):
        raise BidRejectedError(
            f"Overseas limit reached ({settings['maximum_foreign_players']} maximum)"
        )

    slots_still_needed = max(
        0, settings["minimum_players"] - (squad["total_players"] + 1)
    )
    if slots_still_needed:
        cheapest = await min_pending_base_price(db, room["_id"], session)
        reserve = slots_still_needed * (cheapest or 0)
        if remaining - amount < reserve:
            raise BidRejectedError(
                f"Bid too high: keep {format_inr(reserve)} to buy "
                f"{slots_still_needed} more player(s) for the minimum squad"
            )


async def place_bid(
    db: AsyncDatabase,
    actor: RoomActor,
    amount: int,
    room_player_id: ObjectId | None = None,
    request_id: str | None = None,
) -> list[dict[str, Any]]:
    team_id = actor.bidding_team_id
    if actor.participant is None or actor.participant.get("role") != "team_manager":
        raise BidRejectedError("Only team managers can bid")
    if not actor.is_approved:
        raise BidRejectedError("Your team assignment is waiting for admin approval")
    if team_id is None:
        raise BidRejectedError("You are not assigned to a team")

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        state = room["auction_state"]
        settings = room["settings"]

        if state["status"] != AuctionStatus.LIVE:
            raise BidRejectedError("The auction is not live")
        current_id = state.get("current_player_id")
        if not current_id:
            raise BidRejectedError("No player is up for bidding")
        if room_player_id and room_player_id != current_id:
            raise BidRejectedError("That player is no longer up for bidding")

        now = utc_now()
        deadline = state.get("timer_deadline_at")
        if deadline is None or now >= deadline:
            raise BidRejectedError("Bidding for this player has closed")
        if state.get("current_bid_team_id") == team_id:
            raise BidRejectedError("Your team already holds the highest bid")

        participant = await db[Collection.ROOM_PARTICIPANTS].find_one(
            {"_id": actor.participant_id}, session=session
        )
        if (
            not participant
            or participant.get("role") != "team_manager"
            or participant.get("team_id") != team_id
        ):
            raise BidRejectedError("Your team assignment has changed")
        if not participant.get("is_approved"):
            raise BidRejectedError("Your team assignment is waiting for admin approval")

        room_player = await db[Collection.ROOM_PLAYERS].find_one(
            {"_id": current_id}, session=session
        )
        if not room_player:
            raise BidRejectedError("No player is up for bidding")

        base_price = room_player["player_snapshot"]["base_price"]
        increment = settings["minimum_bid_increment"]
        current_bid = state.get("current_bid")
        minimum = base_price if current_bid is None else current_bid + increment
        if amount < minimum:
            raise BidRejectedError(f"Bid must be at least {format_inr(minimum)}")
        if (amount - base_price) % increment:
            raise BidRejectedError(
                f"Bids rise in steps of {format_inr(increment)} from the base price"
            )

        room_team = await db[Collection.ROOM_TEAMS].find_one(
            {"room_id": room["_id"], "team_id": team_id}, session=session
        )
        if not room_team:
            raise BidRejectedError("Your team is not part of this auction")
        await _validate_purse_rules(db, session, room, room_team, room_player, amount)

        sequence = state.get("bid_count", 0) + 1
        updated = await update_auction_state(
            db,
            session,
            room,
            {
                "current_bid": amount,
                "current_bid_team_id": team_id,
                "current_bid_participant_id": actor.participant_id,
                "bid_count": sequence,
                "timer_started_at": now,
                "timer_deadline_at": deadline_after(
                    now, settings["bidding_timer_seconds"]
                ),
            },
            {
                "auction_state.status": AuctionStatus.LIVE.value,
                "auction_state.current_player_id": current_id,
            },
        )

        bid = {
            "room_id": room["_id"],
            "room_player_id": current_id,
            "player_id": room_player["player_id"],
            "team_id": team_id,
            "participant_id": actor.participant_id,
            "bid_amount": amount,
            "bid_sequence": sequence,
            "created_at": now,
        }
        result = await db[Collection.BIDS].insert_one(bid, session=session)
        bid["_id"] = result.inserted_id

        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.BID_PLACED,
            actor.participant_id,
            {
                "bid": BidOut.model_validate(bid).model_dump(mode="json"),
                "participant_name": participant["display_name"],
                "request_id": request_id,
                "auction_state": state_payload(updated),
            },
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)
