"""Strategy Pattern: Interchangeable feed-ranking algorithms for ContentFeedService."""

from __future__ import annotations

from abc import ABC, abstractmethod

from src.exceptions import ValidationError
from src.patterns.factory import Announcement, ClubEvent, ContentItem, utc_now_iso


def _recency_key(item: ContentItem) -> str:
    return item.published_at or item.created_at


class FeedSortStrategy(ABC):
    """Strategy interface defining how a collection of ContentItem is ranked."""

    @abstractmethod
    def sort(self, items: list[ContentItem]) -> list[ContentItem]:
        """Return a newly sorted list of ContentItem objects."""


class NewestFirstStrategy(FeedSortStrategy):
    """Sort descending by published_at (falling back to created_at)."""

    def sort(self, items: list[ContentItem]) -> list[ContentItem]:
        return sorted(items, key=_recency_key, reverse=True)


class FeaturedPriorityStrategy(FeedSortStrategy):
    """Prioritize active pinned/urgent announcements and featured content, then recency."""

    _PRIORITY_WEIGHT = {"URGENT": 3, "IMPORTANT": 2, "INFO": 1}

    def sort(self, items: list[ContentItem]) -> list[ContentItem]:
        now_iso = utc_now_iso()

        def score(item: ContentItem) -> tuple[int, int, int, str]:
            is_active_ann = isinstance(item, Announcement) and (
                not item.expires_at or item.expires_at >= now_iso
            )
            pinned = 1 if is_active_ann and isinstance(item, Announcement) and item.is_pinned else 0
            urgent = (
                self._PRIORITY_WEIGHT.get(item.priority, 0)
                if is_active_ann and isinstance(item, Announcement)
                else 0
            )
            featured = 1 if item.featured else 0
            return (pinned, urgent, featured, _recency_key(item))

        return sorted(items, key=score, reverse=True)


class UpcomingEventStrategy(FeedSortStrategy):
    """Order upcoming ClubEvents ascending first, then non-events, then past events descending."""

    def sort(self, items: list[ContentItem]) -> list[ContentItem]:
        now_iso = utc_now_iso()
        events = [item for item in items if isinstance(item, ClubEvent)]
        others = [item for item in items if not isinstance(item, ClubEvent)]

        upcoming = sorted([e for e in events if e.event_date >= now_iso], key=lambda e: e.event_date)
        past = sorted([e for e in events if e.event_date < now_iso], key=lambda e: e.event_date, reverse=True)
        others_sorted = sorted(others, key=_recency_key, reverse=True)
        return upcoming + others_sorted + past


class PopularViewsStrategy(FeedSortStrategy):
    """Sort descending by view count, breaking ties by recency."""

    def sort(self, items: list[ContentItem]) -> list[ContentItem]:
        return sorted(items, key=lambda item: (item.views, _recency_key(item)), reverse=True)


class StrategyRegistry:
    """Maps query-string sort keys to concrete FeedSortStrategy instances."""

    _STRATEGIES: dict[str, type[FeedSortStrategy]] = {
        "newest": NewestFirstStrategy,
        "featured": FeaturedPriorityStrategy,
        "upcoming": UpcomingEventStrategy,
        "popular": PopularViewsStrategy,
    }

    @classmethod
    def get(cls, sort_key: str | None) -> FeedSortStrategy:
        key = (sort_key or "newest").strip().lower()
        strategy_cls = cls._STRATEGIES.get(key)
        if strategy_cls is None:
            raise ValidationError(
                f"Invalid sort strategy '{sort_key}'. Supported: {sorted(cls._STRATEGIES)}."
            )
        return strategy_cls()


class ContentFeedService:
    """Context class that delegates feed ordering to its configured FeedSortStrategy."""

    def __init__(self, strategy: FeedSortStrategy | None = None) -> None:
        self._strategy: FeedSortStrategy = strategy or NewestFirstStrategy()

    @property
    def strategy(self) -> FeedSortStrategy:
        return self._strategy

    def set_strategy(self, strategy: FeedSortStrategy) -> None:
        self._strategy = strategy

    def rank(self, items: list[ContentItem]) -> list[ContentItem]:
        return self._strategy.sort(items)
