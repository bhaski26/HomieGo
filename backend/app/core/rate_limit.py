import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request

from .config import AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_SECONDS, RATE_LIMIT_ENABLED

_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    _BUCKETS.clear()


def check_rate_limit(
    key: str,
    max_requests: int = AUTH_RATE_LIMIT_MAX,
    window_seconds: int = AUTH_RATE_LIMIT_WINDOW_SECONDS,
) -> None:
    if not RATE_LIMIT_ENABLED:
        return
    now = time.monotonic()
    bucket = _BUCKETS[key]
    cutoff = now - window_seconds
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= max_requests:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a few minutes and try again.",
        )
    bucket.append(now)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
