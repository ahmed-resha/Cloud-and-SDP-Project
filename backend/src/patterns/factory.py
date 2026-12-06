"""Factory Pattern: Polymorphic ContentItem hierarchy, safe validation, and ContentFactory."""

from __future__ import annotations

import re
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from src.exceptions import ValidationError

VALID_STATUSES = {"DRAFT", "PUBLISHED"}
VALID_PRIORITIES = {"INFO", "IMPORTANT", "URGENT"}
_SAFE_RELATIVE_PREFIXES = ("/images/", "/media/", "/local-media/")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", text.lower().strip()).strip("-")
    return cleaned or f"post-{uuid.uuid4().hex[:8]}"


def _opt_str(value: Any, default: str = "") -> str:
    """Return string value without converting None into literal 'None'."""
    if value is None:
        return default
    return str(value)


def _safe_int(value: Any, field_name: str, default: int = 0) -> int:
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        raise ValidationError(f"Field '{field_name}' must be an integer.")
    try:
        return int(value)
    except (ValueError, TypeError) as exc:
        raise ValidationError(f"Field '{field_name}' must be a valid integer.") from exc


def _validate_safe_url(url: str, field_name: str, allow_relative: bool = False) -> None:
    cleaned = url.strip()
    if not cleaned:
        return
    if allow_relative and cleaned.startswith(_SAFE_RELATIVE_PREFIXES):
        return
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        allowed_desc = "https://, http://, or /images/, /media/, /local-media/" if allow_relative else "https:// or http://"
        raise ValidationError(f"Field '{field_name}' must use a valid {allowed_desc} URL.")


def _normalize_iso_datetime(raw: str, field_name: str) -> str:
    cleaned = raw.strip()
    if not cleaned:
        return ""
    candidate = cleaned[:-1] + "+00:00" if cleaned.endswith("Z") else cleaned
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError as exc:
        raise ValidationError(f"Field '{field_name}' must be a valid ISO-8601 date/time.") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    else:
        parsed = parsed.astimezone(timezone.utc)
    return parsed.replace(microsecond=0).isoformat().replace("+00:00", "Z")


@dataclass
class ContentItem(ABC):
    """Abstract Product representing any publishable item stored in ClubContentTable."""

    id: str
    content_type: str
    title: str
    slug: str
    body_markdown: str
    cover_image_url: str = ""
    status: str = "DRAFT"
    featured: bool = False
    views: int = 0
    created_at: str = field(default_factory=utc_now_iso)
    updated_at: str = field(default_factory=utc_now_iso)
    published_at: str | None = None
    created_by: str = "admin@novaclub.edu"

    def validate_common(self) -> None:
        if not self.title or len(self.title.strip()) < 3:
            raise ValidationError("Title must be at least 3 characters long.")
        if not self.body_markdown or len(self.body_markdown.strip()) < 10:
            raise ValidationError("Body markdown must be at least 10 characters long.")
        if self.status not in VALID_STATUSES:
            raise ValidationError(f"Status must be one of {sorted(VALID_STATUSES)}.")
        _validate_safe_url(self.cover_image_url, "cover_image_url", allow_relative=True)

    @abstractmethod
    def validate(self) -> None:
        """Run common and subtype-specific validation rules."""

    @abstractmethod
    def type_metadata(self) -> dict[str, Any]:
        """Return fields specific to this concrete content subtype."""

    @abstractmethod
    def searchable_text(self) -> str:
        """Return lowercase searchable text without allocating full serialization dicts."""

    def to_dict(self) -> dict[str, Any]:
        base: dict[str, Any] = {
            "id": self.id,
            "content_type": self.content_type,
            "title": self.title.strip(),
            "slug": self.slug,
            "body_markdown": self.body_markdown.strip(),
            "cover_image_url": self.cover_image_url.strip(),
            "status": self.status,
            "featured": bool(self.featured),
            "views": int(self.views),
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "published_at": self.published_at,
            "created_by": self.created_by,
        }
        base.update(self.type_metadata())
        return base


@dataclass
class NewsArticle(ContentItem):
    """Concrete Product for club stories, hackathon recaps, and member spotlights."""

    summary: str = ""
    author_name: str = "Club Editorial"
    tags: list[str] = field(default_factory=list)
    reading_time_min: int = 3

    def validate(self) -> None:
        self.validate_common()
        if not self.summary or len(self.summary.strip()) < 10:
            raise ValidationError("News articles require a summary of at least 10 characters.")
        if not self.author_name or not self.author_name.strip():
            raise ValidationError("News articles require an author_name.")
        if int(self.reading_time_min) < 1:
            raise ValidationError("reading_time_min must be >= 1.")

    def type_metadata(self) -> dict[str, Any]:
        return {
            "summary": self.summary.strip(),
            "author_name": self.author_name.strip(),
            "tags": [str(t).strip() for t in self.tags if str(t).strip()],
            "reading_time_min": int(self.reading_time_min),
        }

    def searchable_text(self) -> str:
        return " ".join([self.title, self.body_markdown, self.summary, self.author_name, *self.tags]).lower()


@dataclass
class Announcement(ContentItem):
    """Concrete Product for club notices, deadlines, and urgent banners."""

    priority: str = "INFO"
    expires_at: str | None = None
    is_pinned: bool = False

    def validate(self) -> None:
        self.validate_common()
        if self.priority not in VALID_PRIORITIES:
            raise ValidationError(f"Announcement priority must be one of {sorted(VALID_PRIORITIES)}.")
        if self.expires_at:
            self.expires_at = _normalize_iso_datetime(self.expires_at, "expires_at")

    def type_metadata(self) -> dict[str, Any]:
        return {
            "priority": self.priority,
            "expires_at": self.expires_at or None,
            "is_pinned": bool(self.is_pinned),
        }

    def searchable_text(self) -> str:
        return f"{self.title} {self.body_markdown} {self.priority}".lower()


@dataclass
class ClubEvent(ContentItem):
    """Concrete Product for workshops, demo nights, hackathons, and socials."""

    event_date: str = ""
    location: str = ""
    capacity: int = 50
    registration_url: str = ""

    def validate(self) -> None:
        self.validate_common()
        if not self.event_date or not self.event_date.strip():
            raise ValidationError("Events require an event_date (ISO-8601 date/time).")
        self.event_date = _normalize_iso_datetime(self.event_date, "event_date")
        if not self.location or not self.location.strip():
            raise ValidationError("Events require a location.")
        if int(self.capacity) < 1:
            raise ValidationError("Event capacity must be >= 1.")
        _validate_safe_url(self.registration_url, "registration_url", allow_relative=False)

    def type_metadata(self) -> dict[str, Any]:
        return {
            "event_date": self.event_date.strip(),
            "location": self.location.strip(),
            "capacity": int(self.capacity),
            "registration_url": self.registration_url.strip(),
        }

    def searchable_text(self) -> str:
        return f"{self.title} {self.body_markdown} {self.location}".lower()


class ContentFactory:
    """Factory creating and hydrating polymorphic ContentItem instances."""

    _REGISTRY: dict[str, type[ContentItem]] = {
        "news": NewsArticle,
        "announcement": Announcement,
        "event": ClubEvent,
    }

    @classmethod
    def create(
        cls,
        content_type: str,
        payload: dict[str, Any],
        created_by: str = "admin@novaclub.edu",
        existing: ContentItem | None = None,
    ) -> ContentItem:
        normalized_type = _opt_str(content_type).strip().lower()
        item_cls = cls._REGISTRY.get(normalized_type)
        if item_cls is None:
            raise ValidationError(
                f"Unsupported content_type '{content_type}'. Choose from {sorted(cls._REGISTRY)}."
            )

        now = utc_now_iso()
        title = _opt_str(payload.get("title"), existing.title if existing else "").strip()
        raw_slug = _opt_str(payload.get("slug")).strip()
        slug = slugify(raw_slug) if raw_slug else (existing.slug if existing else f"{slugify(title)}-{uuid.uuid4().hex[:6]}")
        status = _opt_str(payload.get("status"), existing.status if existing else "DRAFT").upper()
        body = _opt_str(payload.get("body_markdown"), existing.body_markdown if existing else "")
        published_at = existing.published_at if existing else None
        if status == "PUBLISHED" and not published_at:
            published_at = now
        elif status == "DRAFT":
            published_at = None

        common_kwargs: dict[str, Any] = {
            "id": existing.id if existing else str(uuid.uuid4()),
            "content_type": normalized_type,
            "title": title,
            "slug": slug,
            "body_markdown": body,
            "cover_image_url": _opt_str(
                payload.get("cover_image_url"), existing.cover_image_url if existing else ""
            ),
            "status": status,
            "featured": bool(
                payload["featured"]
                if "featured" in payload and payload["featured"] is not None
                else (existing.featured if existing else False)
            ),
            "views": existing.views if existing else _safe_int(payload.get("views"), "views", 0),
            "created_at": existing.created_at if existing else now,
            "updated_at": now,
            "published_at": published_at,
            "created_by": existing.created_by if existing else created_by,
        }

        if item_cls is NewsArticle:
            words = max(1, len(body.split()))
            computed_read_time = max(1, round(words / 180))
            raw_tags = (
                payload["tags"]
                if "tags" in payload and payload["tags"] is not None
                else (existing.tags if isinstance(existing, NewsArticle) else [])
            )
            if isinstance(raw_tags, str):
                tags = [t.strip() for t in raw_tags.split(",") if t.strip()]
            elif isinstance(raw_tags, list):
                tags = [str(t).strip() for t in raw_tags if str(t).strip()]
            else:
                raise ValidationError("Field 'tags' must be a list or comma-separated string.")
            item: ContentItem = NewsArticle(
                **common_kwargs,
                summary=_opt_str(
                    payload.get("summary"), existing.summary if isinstance(existing, NewsArticle) else ""
                ),
                author_name=_opt_str(
                    payload.get("author_name"),
                    existing.author_name if isinstance(existing, NewsArticle) else "Club Editorial",
                ),
                tags=tags,
                reading_time_min=_safe_int(
                    payload.get("reading_time_min"),
                    "reading_time_min",
                    existing.reading_time_min if isinstance(existing, NewsArticle) else computed_read_time,
                ),
            )
        elif item_cls is Announcement:
            raw_exp = (
                payload["expires_at"]
                if "expires_at" in payload
                else (existing.expires_at if isinstance(existing, Announcement) else None)
            )
            expires_at = _opt_str(raw_exp).strip() or None
            item = Announcement(
                **common_kwargs,
                priority=_opt_str(
                    payload.get("priority"),
                    existing.priority if isinstance(existing, Announcement) else "INFO",
                ).upper(),
                expires_at=expires_at,
                is_pinned=bool(
                    payload["is_pinned"]
                    if "is_pinned" in payload and payload["is_pinned"] is not None
                    else (existing.is_pinned if isinstance(existing, Announcement) else False)
                ),
            )
        else:
            item = ClubEvent(
                **common_kwargs,
                event_date=_opt_str(
                    payload.get("event_date"),
                    existing.event_date if isinstance(existing, ClubEvent) else "",
                ),
                location=_opt_str(
                    payload.get("location"),
                    existing.location if isinstance(existing, ClubEvent) else "",
                ),
                capacity=_safe_int(
                    payload.get("capacity"),
                    "capacity",
                    existing.capacity if isinstance(existing, ClubEvent) else 50,
                ),
                registration_url=_opt_str(
                    payload.get("registration_url"),
                    existing.registration_url if isinstance(existing, ClubEvent) else "",
                ),
            )

        item.validate()
        return item

    @classmethod
    def from_record(cls, record: dict[str, Any]) -> ContentItem:
        """Rehydrate a stored DynamoDB/JSON dict back into its concrete ContentItem class."""
        normalized_type = _opt_str(record.get("content_type")).strip().lower()
        item_cls = cls._REGISTRY.get(normalized_type)
        if item_cls is None:
            raise ValidationError(f"Stored record has unknown content_type '{normalized_type}'.")

        base_kwargs: dict[str, Any] = {
            "id": str(record["id"]),
            "content_type": normalized_type,
            "title": str(record["title"]),
            "slug": str(record["slug"]),
            "body_markdown": str(record["body_markdown"]),
            "cover_image_url": _opt_str(record.get("cover_image_url")),
            "status": _opt_str(record.get("status"), "DRAFT"),
            "featured": bool(record.get("featured", False)),
            "views": int(record.get("views", 0)),
            "created_at": _opt_str(record.get("created_at"), utc_now_iso()),
            "updated_at": _opt_str(record.get("updated_at"), utc_now_iso()),
            "published_at": record.get("published_at"),
            "created_by": _opt_str(record.get("created_by"), "admin@novaclub.edu"),
        }

        if item_cls is NewsArticle:
            return NewsArticle(
                **base_kwargs,
                summary=_opt_str(record.get("summary")),
                author_name=_opt_str(record.get("author_name"), "Club Editorial"),
                tags=list(record.get("tags", [])),
                reading_time_min=int(record.get("reading_time_min", 3)),
            )
        if item_cls is Announcement:
            return Announcement(
                **base_kwargs,
                priority=_opt_str(record.get("priority"), "INFO"),
                expires_at=record.get("expires_at"),
                is_pinned=bool(record.get("is_pinned", False)),
            )
        return ClubEvent(
            **base_kwargs,
            event_date=_opt_str(record.get("event_date")),
            location=_opt_str(record.get("location")),
            capacity=int(record.get("capacity", 50)),
            registration_url=_opt_str(record.get("registration_url")),
        )
