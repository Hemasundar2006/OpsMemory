"""Lazy construction of the shared Hindsight SDK client."""

from functools import lru_cache
import os


@lru_cache(maxsize=1)
def get_hindsight_client():
    """Return a configured Hindsight client when the service first needs it."""
    from hindsight_client import Hindsight

    api_key = os.getenv("HINDSIGHT_API_KEY")
    if not api_key:
        raise RuntimeError("HINDSIGHT_API_KEY is not configured")

    return Hindsight(
        base_url=os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.ai"),
        api_key=api_key,
    )
