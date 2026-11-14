import argparse
import asyncio
import getpass
import sys

from backend.core.config import settings
from backend.core.database import ensure_indexes, get_db_client
from backend.core.exceptions import ConflictError
from backend.modules.auth.service import create_admin as create_admin_user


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
