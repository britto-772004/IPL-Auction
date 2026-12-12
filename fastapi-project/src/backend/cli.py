import argparse
import asyncio
import getpass
import re
import sys

from backend.core.config import settings
from backend.core.database import ensure_indexes, get_db_client
from backend.core.exceptions import ConflictError
from backend.modules.auth.schemas import EMAIL_PATTERN
from backend.modules.auth.service import create_admin as create_admin_user
from backend.modules.auth.service import upsert_admin


async def _create_admin(username: str, password: str) -> None:
    client = get_db_client()
    try:
        db = client[settings.mongodb_db_name]
        await ensure_indexes(db)
        user_id = await create_admin_user(db, username, password)
        print(f"Admin '{username}' created (id {user_id})")
    except ConflictError as exc:
        print(exc.message, file=sys.stderr)
        raise SystemExit(1) from exc
    finally:
        await client.close()


def create_admin() -> None:
    parser = argparse.ArgumentParser(description="Create an administrator account")
    parser.add_argument("--username", required=True)
    parser.add_argument(
        "--password",
        help="Password (prompted securely when omitted)",
    )
    args = parser.parse_args()

    password = args.password or getpass.getpass("Password: ")
    if len(password) < 8:
        print("Password must be at least 8 characters", file=sys.stderr)
        raise SystemExit(1)
    if not args.password and getpass.getpass("Confirm password: ") != password:
        print("Passwords do not match", file=sys.stderr)
        raise SystemExit(1)

    asyncio.run(_create_admin(args.username, password))


async def _seed(email: str, password: str) -> None:
    client = get_db_client()
    try:
        db = client[settings.mongodb_db_name]
        await ensure_indexes(db)
        user_id, created = await upsert_admin(db, email, password)
        verb = "created" if created else "updated (password reset)"
        print(f"Admin '{email}' {verb} (id {user_id})")
    finally:
        await client.close()


def db_seed() -> None:
    """Seed the database: indexes plus the admin account.

    Credentials come from --email/--password, then ADMIN_EMAIL/ADMIN_PASSWORD
    in .env (or the environment), then an interactive prompt. Safe to run again:
    an existing admin with the same email just gets the new password.
    """
    parser = argparse.ArgumentParser(description="Seed the database with the admin")
    parser.add_argument("--email", help="Admin email (default: ADMIN_EMAIL from .env)")
    parser.add_argument(
        "--password",
        help="Admin password (default: ADMIN_PASSWORD from .env, else prompted)",
    )
    args = parser.parse_args()

    email = (args.email or settings.admin_email or "").strip().lower()
    if not email:
        email = input("Admin email: ").strip().lower()
    if not re.match(EMAIL_PATTERN, email):
        print("Enter a valid email address", file=sys.stderr)
        raise SystemExit(1)

    password = args.password or settings.admin_password
    prompted = password is None
    if prompted:
        password = getpass.getpass("Admin password: ")
    if len(password) < 8:
        print("Password must be at least 8 characters", file=sys.stderr)
        raise SystemExit(1)
    if prompted and getpass.getpass("Confirm password: ") != password:
        print("Passwords do not match", file=sys.stderr)
        raise SystemExit(1)

    asyncio.run(_seed(email, password))
