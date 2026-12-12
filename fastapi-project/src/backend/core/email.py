import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage

from backend.core.config import settings

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 15


def _credentials() -> tuple[str, str]:
    # Google shows app passwords in groups ("abcd efgh ..."); spaces aren't part of it.
    username = (settings.smtp_username or "").strip()
    password = (settings.smtp_password or "").replace(" ", "")
    return username, password


def _send(message: EmailMessage) -> None:
    context = ssl.create_default_context()
    username, password = _credentials()
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(
            settings.smtp_host,
            settings.smtp_port,
            timeout=SMTP_TIMEOUT_SECONDS,
            context=context,
        ) as server:
            server.login(username, password)
            server.send_message(message)
        return
    with smtplib.SMTP(
        settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS
    ) as server:
        server.starttls(context=context)
        server.login(username, password)
        server.send_message(message)


async def send_email(to: str, subject: str, text: str, html: str | None = None) -> bool:
    """Send a message through the configured SMTP server.

    Never raises: callers (e.g. forgot-password) must not reveal whether mail
    could be delivered. Returns whether the message was handed to the server.
    """
    if not settings.smtp_enabled:
        logger.warning("SMTP is not configured; email %r was not sent", subject)
        return False

    if "gmail" in settings.smtp_host and "@" not in (settings.smtp_username or ""):
        logger.error(
            "SMTP_USERNAME must be your full Gmail address (e.g. you@gmail.com), "
            "not %r; Gmail drops the connection otherwise",
            settings.smtp_username,
        )
        return False

    sender = settings.smtp_from_email or settings.smtp_username or ""
    message = EmailMessage()
    message["From"] = f"{settings.smtp_from_name} <{sender}>"
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    if html:
        message.add_alternative(html, subtype="html")

    try:
        await asyncio.to_thread(_send, message)
    except Exception:
        logger.exception("Could not send email %r", subject)
        return False
    return True
