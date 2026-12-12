import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError

from backend.core.config import settings
from backend.core.constants import API_PREFIX
from backend.core.database import ensure_indexes, get_db_client
from backend.core.exceptions import register_exception_handlers
from backend.core.logging import setup_logging
from backend.modules.auction.router import router as auction_router
from backend.modules.auction_rooms.router import router as auction_rooms_router
from backend.modules.auth.router import router as auth_router
from backend.modules.chat.router import router as chat_router
from backend.modules.dashboard.router import router as dashboard_router
from backend.modules.imports.router import router as imports_router
from backend.modules.lineups.router import router as lineups_router
from backend.modules.participants.router import router as participants_router
from backend.modules.players.router import router as players_router
from backend.modules.public_results.router import router as public_results_router
from backend.modules.teams.router import router as teams_router
from backend.modules.uploads.router import router as uploads_router
from backend.utils.storage import ensure_bucket
from backend.websocket.handlers import router as websocket_router
from backend.workers.auction_recovery import AuctionWorkers

setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    db_client: AsyncMongoClient = get_db_client()
    db = db_client[settings.mongodb_db_name]

    app.state.db_client = db_client
    app.state.db = db

    await ensure_indexes(db)
    await ensure_bucket()
    workers = AuctionWorkers(db)
    await workers.start()
    logger.info("Application startup complete")

    try:
        yield
    finally:
        await workers.stop()
        await db_client.close()
        logger.info("Application shutdown complete")


app = FastAPI(
    title="IPL Auction API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_exception_handlers(app)

# Order matters: literal paths (/players/template, /auction-rooms/lookup/...) must be
# registered before routers that declare /{id} on the same prefix.
for api_router in (
    auth_router,
    dashboard_router,
    uploads_router,
    teams_router,
    imports_router,
    chat_router,
    players_router,
    participants_router,
    auction_rooms_router,
    auction_router,
    lineups_router,
    public_results_router,
):
    app.include_router(api_router, prefix=API_PREFIX)
app.include_router(websocket_router)


class HealthResponse(BaseModel):
    status: Literal["healthy", "unhealthy"]
    database: Literal["connected", "disconnected"]


@app.get(f"{API_PREFIX}/health", response_model=HealthResponse, tags=["Health"])
async def health_check(request: Request) -> JSONResponse:
    db_client: AsyncMongoClient = request.app.state.db_client

    try:
        await db_client.admin.command("ping")
        db_status: Literal["connected", "disconnected"] = "connected"
    except PyMongoError:
        logger.warning("Database health check failed", exc_info=True)
        db_status = "disconnected"

    healthy = db_status == "connected"
    logger.info(
        "Health check result: database=%s healthy=%s",
        db_status,
        healthy,
    )

    return JSONResponse(
        status_code=200 if healthy else 503,
        content={
            "status": "healthy" if healthy else "unhealthy",
            "database": db_status,
        },
    )
