"""In-memory sliding-window rate limiter protecting AI and upload endpoints."""

from __future__ import annotations

import time
from collections import deque

from app.core.errors import RateLimitError


class SlidingWindowRateLimiter:
    def __init__(self, *, max_requests: int = 30, window_seconds: float = 60.0) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self._window_seconds
        bucket = self._buckets.setdefault(key, deque())
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self._max_requests:
            win_s = int(self._window_seconds)
            raise RateLimitError(
                f"Rate limit exceeded for '{key}' ({self._max_requests} requests per {win_s}s)."
            )
        bucket.append(now)
