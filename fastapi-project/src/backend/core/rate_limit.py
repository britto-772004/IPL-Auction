import time
from collections import defaultdict, deque

from backend.core.exceptions import AppError


class TooManyAttemptsError(AppError):
    status_code = 429
    code = "too_many_attempts"


class FailureRateLimiter:
    """Blocks a key after too many failures inside a sliding window (per process)."""

    def __init__(self, max_failures: int, window_seconds: int, message: str) -> None:
        self._max_failures = max_failures
        self._window = window_seconds
        self._message = message
        self._failures: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        failures = self._failures[key]
        cutoff = time.monotonic() - self._window
        while failures and failures[0] < cutoff:
            failures.popleft()
        if len(failures) >= self._max_failures:
            raise TooManyAttemptsError(self._message)

    def record_failure(self, key: str) -> None:
        self._failures[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)
