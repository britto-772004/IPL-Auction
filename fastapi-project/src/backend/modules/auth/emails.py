from html import escape

from backend.core.config import settings
from backend.core.email import send_email


async def send_password_reset_email(to: str, token: str) -> bool:
    link = f"{settings.frontend_base_url.rstrip('/')}/reset-password?token={token}"
    minutes = settings.password_reset_ttl_minutes
    text = (
        "We received a request to reset the admin password for IPL Auction.\n\n"
        f"Open this link to choose a new password (valid for {minutes} minutes, "
        f"single use):\n{link}\n\n"
        "If you didn't ask for this, you can ignore this email; "
        "your password has not changed."
    )
    safe_link = escape(link, quote=True)
    html = f"""\
<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#111">
  <h2 style="margin-bottom:4px">Reset your admin password</h2>
  <p>We received a request to reset the admin password for IPL Auction.</p>
  <p style="margin:24px 0">
    <a href="{safe_link}"
       style="background:#3b4fd8;color:#fff;padding:12px 20px;border-radius:8px;
              text-decoration:none;font-weight:600">Choose a new password</a>
  </p>
  <p style="font-size:13px;color:#555">
    This link works once and expires in {minutes} minutes.
    If the button doesn't work, paste this address into your browser:<br>
    <span style="word-break:break-all">{safe_link}</span>
  </p>
  <p style="font-size:13px;color:#555">
    If you didn't ask for this, ignore this email; your password has not changed.
  </p>
</div>"""
    return await send_email(to, "Reset your IPL Auction admin password", text, html)
