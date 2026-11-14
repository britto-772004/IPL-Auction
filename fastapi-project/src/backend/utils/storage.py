import json
import logging
import uuid
from functools import lru_cache

import boto3
from botocore.client import BaseClient
from botocore.exceptions import BotoCoreError, ClientError
from starlette.concurrency import run_in_threadpool

from backend.core.config import settings
from backend.core.exceptions import AppError

logger = logging.getLogger(__name__)

IMAGE_PREFIX = "images/"


class StorageUnavailableError(AppError):
    status_code = 503
    code = "storage_unavailable"


@lru_cache(maxsize=1)
def _client() -> BaseClient:
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
        region_name=settings.s3_region,
    )


def _ensure_bucket_sync() -> None:
    client = _client()
    try:
        client.head_bucket(Bucket=settings.s3_bucket)
    except ClientError:
        client.create_bucket(Bucket=settings.s3_bucket)
    policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Effect": "Allow",
                "Principal": {"AWS": ["*"]},
                "Action": ["s3:GetObject"],
                "Resource": [f"arn:aws:s3:::{settings.s3_bucket}/{IMAGE_PREFIX}*"],
            }
        ],
    }
    try:
        client.put_bucket_policy(Bucket=settings.s3_bucket, Policy=json.dumps(policy))
    except ClientError:
        # Some S3-compatible servers grant public reads through their own config.
        logger.info("Bucket policy not supported; relying on provider read access")


async def ensure_bucket() -> None:
    if not settings.storage_enabled:
        logger.warning("S3 storage is not configured; image uploads are disabled")
        return
    try:
        await run_in_threadpool(_ensure_bucket_sync)
    except (BotoCoreError, ClientError):
        logger.exception("Could not prepare S3 bucket '%s'", settings.s3_bucket)


async def upload_image(data: bytes, content_type: str, extension: str) -> str:
    if not settings.storage_enabled:
        raise StorageUnavailableError("Image storage is not configured")
    key = f"{IMAGE_PREFIX}{uuid.uuid4().hex}.{extension}"
    try:
        await run_in_threadpool(
            _client().put_object,
            Bucket=settings.s3_bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
    except (BotoCoreError, ClientError) as exc:
        logger.exception("Image upload failed")
        raise StorageUnavailableError("Image upload failed") from exc
    base = (settings.s3_public_base_url or "").rstrip("/")
    return f"{base}/{settings.s3_bucket}/{key}"
