from datetime import datetime, timedelta

MIN_RESUME_MS = 3_000
RECOVERY_GRACE_MS = 2_000
# Pause between a hammer falling and the next player coming up, so the sold /
# unsold result and its sound can play out before the next lot.
AUTO_ADVANCE_SECONDS = 8
AUTO_START_SECONDS = 3


def deadline_after(now: datetime, seconds: int) -> datetime:
    return now + timedelta(seconds=seconds)


def deadline_after_ms(now: datetime, milliseconds: int) -> datetime:
    return now + timedelta(milliseconds=milliseconds)


def remaining_ms(deadline: datetime | None, now: datetime) -> int:
    if deadline is None:
        return 0
    return max(0, int((deadline - now).total_seconds() * 1000))
