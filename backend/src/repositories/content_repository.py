"""Repository Pattern abstraction with DynamoDB (AWS) and seeded JSON (local) backends."""

from __future__ import annotations

import json
import os
import threading
from abc import ABC, abstractmethod
from decimal import Decimal
from pathlib import Path
from typing import Any

from src.patterns.factory import ContentFactory, ContentItem
from src.patterns.singleton import AppConfig, CloudClientManager


def _build_default_seed() -> dict[str, Any]:
    return {
        "items": [
            {
                "id": "ann-001",
                "content_type": "announcement",
                "title": "Spring 2027 Innovation Fellowship & Project Pod Applications Close Friday!",
                "slug": "spring-2027-innovation-fellowship-applications",
                "body_markdown": (
                    "### Join a Student Builder Pod This Semester\n\n"
                    "Applications for our **Spring 2027 Innovation Fellowship** close this Friday at 11:59 PM! "
                    "Whether you love mobile UI design, AI agents, robotics, or full-stack web engineering, we match every accepted student with a 4-person build pod and an alumni mentor.\n\n"
                    "- **Kickoff Mixer:** Next Thursday at 5:00 PM in Student Innovation Center Room 302\n"
                    "- **Open to All Majors:** Computer Science, Design, Business, and Engineering welcome\n"
                    "- **Hardware & Cloud Stipends:** Up to $250 in prototyping grants per team"
                ),
                "cover_image_url": "/images/hero-campus-club.jpg",
                "status": "PUBLISHED",
                "featured": True,
                "views": 248,
                "created_at": "2026-11-24T10:00:00Z",
                "updated_at": "2026-11-24T10:00:00Z",
                "published_at": "2026-11-24T10:00:00Z",
                "created_by": "maya.lin@novaclub.edu",
                "priority": "URGENT",
                "expires_at": "2027-06-01T23:59:00Z",
                "is_pinned": True,
            },
            {
                "id": "news-001",
                "content_type": "news",
                "title": "Nova Builders Sweep 1st Place at the National Inter-University Hackathon",
                "slug": "nova-builders-sweep-first-place-national-hackathon",
                "summary": (
                    "Four sophomore and senior club members built an AI-assisted campus accessibility navigator "
                    "and took home the Grand Trophy out of 64 university teams."
                ),
                "body_markdown": (
                    "## 36 Hours of Energy, Teamwork & Live Demos\n\n"
                    "This past weekend, our **Nova Campus Club** delegation traveled with 16 students and brought home "
                    "**1st Place Overall** plus the **Best Social Impact Award**!\n\n"
                    "### What the Winning Team Built\n"
                    "- **Real-Time Campus Pathfinding:** Combines live elevator/ramp status alerts with accessible step-free routing.\n"
                    "- **Voice & Multilingual Companion:** Helps new international students navigate campus buildings effortlessly.\n"
                    "- **Community Tested:** Demoed live with 40+ student volunteers before the final judges' round.\n\n"
                    "> \"Having designers, hardware tinkerers, and cloud developers on the same club team made all the difference.\""
                ),
                "cover_image_url": "/images/news-hackathon-win.jpg",
                "status": "PUBLISHED",
                "featured": True,
                "views": 412,
                "created_at": "2026-11-22T14:30:00Z",
                "updated_at": "2026-11-22T14:30:00Z",
                "published_at": "2026-11-22T14:30:00Z",
                "created_by": "editorial@novaclub.edu",
                "author_name": "Tariq Mansour & Hackathon Squad",
                "tags": ["Hackathon", "Campus Life", "Accessibility"],
                "reading_time_min": 4,
            },
            {
                "id": "news-002",
                "content_type": "news",
                "title": "Inside Campus Rover: How 12 Undergrads Built an Autonomous Quad Delivery Bot",
                "slug": "inside-campus-rover-autonomous-quad-bot",
                "summary": (
                    "Meet the robotics and computer vision pod turning recycled electric skateboard motors "
                    "into an autonomous library book courier on the main quad."
                ),
                "body_markdown": (
                    "## From Sketchbook to Sunny Quad Trials\n\n"
                    "Every Tuesday evening in the Makerspace, our **Robotics & AI Pod** tests sensors, 3D-printed chassis mounts, "
                    "and obstacle-avoidance vision models.\n\n"
                    "### Key Milestones So Far\n"
                    "1. **Custom Carbon & Recycled Aluminum Frame:** Designed in CAD by sophomore mechanical leads.\n"
                    "2. **Edge Vision Pipeline:** Distinguishes crosswalks, bikes, and campus squirrels at 30 FPS.\n"
                    "3. **Open Showcase:** Catch live test drives on the Main Quad every Friday afternoon!"
                ),
                "cover_image_url": "/images/news-robotics-showcase.jpg",
                "status": "PUBLISHED",
                "featured": True,
                "views": 295,
                "created_at": "2026-11-18T11:15:00Z",
                "updated_at": "2026-11-18T11:15:00Z",
                "published_at": "2026-11-18T11:15:00Z",
                "created_by": "robotics@novaclub.edu",
                "author_name": "Sofia Alvarez",
                "tags": ["Robotics", "AI Vision", "Student Projects"],
                "reading_time_min": 5,
            },
            {
                "id": "news-003",
                "content_type": "news",
                "title": "48 Hours of Figma & Prototypes: Highlights from Our Autumn Design Jam",
                "slug": "autumn-ui-ux-design-jam-highlights",
                "summary": (
                    "Over 70 students teamed up for sticky-note sprints, rapid usability testing, "
                    "and colorful interactive mobile prototypes."
                ),
                "body_markdown": (
                    "## Design Isn't Just Pixels — It's People\n\n"
                    "Our creative design track hosted its biggest **UI/UX Design Jam** of the semester with iced coffee, "
                    "mentors from local product studios, and non-stop critiques.\n\n"
                    "- **14 Clickable Prototypes** shipped in one weekend\n"
                    "- **Best Visual Craft:** *StudySpot*, a live library quiet-seat finder\n"
                    "- **Next Jam:** Watch the Events tab for February's Creative Coding Night!"
                ),
                "cover_image_url": "/images/news-design-jam.jpg",
                "status": "PUBLISHED",
                "featured": False,
                "views": 189,
                "created_at": "2026-11-14T09:00:00Z",
                "updated_at": "2026-11-14T09:00:00Z",
                "published_at": "2026-11-14T09:00:00Z",
                "created_by": "design@novaclub.edu",
                "author_name": "Nadia Kim",
                "tags": ["Design Jam", "UI/UX", "Creative"],
                "reading_time_min": 3,
            },
            {
                "id": "evt-001",
                "content_type": "event",
                "title": "Campus Startup & AI Demo Night — Live Pitches, Pizza & Networking",
                "slug": "campus-startup-ai-demo-night",
                "body_markdown": (
                    "### Watch 8 Student Teams Pitch Live on Stage\n\n"
                    "Join founders, engineers, designers, and faculty judges for our flagship semester showcase! "
                    "Every attending student gets to vote for the **Audience Favorite Award**.\n\n"
                    "- **5:30 PM:** Doors open + free pizza & club stickers\n"
                    "- **6:00 PM:** Live 4-minute lightning demos\n"
                    "- **7:30 PM:** Open networking & spring team recruitment"
                ),
                "cover_image_url": "/images/event-demo-night.jpg",
                "status": "PUBLISHED",
                "featured": True,
                "views": 274,
                "created_at": "2026-11-26T12:00:00Z",
                "updated_at": "2026-11-26T12:00:00Z",
                "published_at": "2026-11-26T12:00:00Z",
                "created_by": "events@novaclub.edu",
                "event_date": "2027-03-18T17:30:00Z",
                "location": "Founders Hall Amphitheater",
                "capacity": 180,
                "registration_url": "https://example.edu/novaclub/demo-night",
            },
            {
                "id": "evt-002",
                "content_type": "event",
                "title": "Zero-to-Cloud Studio: Ship Your First Live Web App in 90 Minutes",
                "slug": "zero-to-cloud-studio-workshop",
                "body_markdown": (
                    "### Beginner-Friendly Hands-On Workshop\n\n"
                    "No prior cloud experience needed! Bring your laptop and leave with a live, HTTPS-secured "
                    "portfolio or club micro-app deployed on modern cloud infrastructure.\n\n"
                    "- Pair programming with senior club mentors\n"
                    "- Free iced matcha & snacks provided in the Maker Lab"
                ),
                "cover_image_url": "/images/event-cloud-workshop.jpg",
                "status": "PUBLISHED",
                "featured": False,
                "views": 146,
                "created_at": "2026-11-28T08:00:00Z",
                "updated_at": "2026-11-28T08:00:00Z",
                "published_at": "2026-11-28T08:00:00Z",
                "created_by": "events@novaclub.edu",
                "event_date": "2027-04-02T15:00:00Z",
                "location": "Student Innovation Center — Lab 302",
                "capacity": 60,
                "registration_url": "https://example.edu/novaclub/cloud-studio",
            },
            {
                "id": "news-draft-001",
                "content_type": "news",
                "title": "Summer 2027 Alumni Mentorship Pairing Guide",
                "slug": "summer-2027-alumni-mentorship-guide",
                "summary": "Internal officer draft outlining alumni mentor pairings, office hours, and portfolio reviews.",
                "body_markdown": (
                    "### Mentorship Program Draft\n\n"
                    "- Track 1: Product Design & Frontend Engineering\n"
                    "- Track 2: Cloud Systems & AI Product Launch\n\n"
                    "Pending final sign-off from alumni relations before publishing."
                ),
                "cover_image_url": "/images/hero-campus-club.jpg",
                "status": "DRAFT",
                "featured": False,
                "views": 0,
                "created_at": "2026-11-29T18:00:00Z",
                "updated_at": "2026-11-29T18:00:00Z",
                "published_at": None,
                "created_by": "admin@novaclub.edu",
                "author_name": "Executive Board",
                "tags": ["Mentorship", "Careers"],
                "reading_time_min": 2,
            },
        ],
        "audits": [
            {
                "audit_id": "aud-001",
                "entity_type": "CONTENT",
                "action": "PUBLISHED",
                "content_id": "ann-001",
                "content_title": "Spring 2027 Innovation Fellowship & Project Pod Applications Close Friday!",
                "content_type": "announcement",
                "actor_email": "maya.lin@novaclub.edu",
                "timestamp": "2026-11-24T10:00:00Z",
            },
            {
                "audit_id": "aud-002",
                "entity_type": "CONTENT",
                "action": "PUBLISHED",
                "content_id": "evt-001",
                "content_title": "Campus Startup & AI Demo Night — Live Pitches, Pizza & Networking",
                "content_type": "event",
                "actor_email": "events@novaclub.edu",
                "timestamp": "2026-11-26T12:00:00Z",
            },
            {
                "audit_id": "aud-003",
                "entity_type": "CONTENT",
                "action": "CREATED",
                "content_id": "news-draft-001",
                "content_title": "Summer 2027 Alumni Mentorship Pairing Guide",
                "content_type": "news",
                "actor_email": "admin@novaclub.edu",
                "timestamp": "2026-11-29T18:00:00Z",
            },
        ],
        "subscribers": ["student.demo@university.edu"],
    }


def _to_ddb_safe(value: Any) -> Any:
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_ddb_safe(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_to_ddb_safe(v) for v in value]
    return value


def _from_ddb_safe(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, dict):
        return {k: _from_ddb_safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_ddb_safe(v) for v in value]
    return value


class ContentRepository(ABC):
    """Repository abstraction separating CMS business services from storage engine details."""

    @abstractmethod
    def list_items(self, status: str | None = None) -> list[ContentItem]:
        """List content items optionally filtered by DRAFT or PUBLISHED."""

    @abstractmethod
    def get_by_id_or_slug(self, identifier: str) -> ContentItem | None:
        """Fetch a single item by its UUID id or URL slug."""

    @abstractmethod
    def save_item(self, item: ContentItem) -> ContentItem:
        """Insert or update a ContentItem."""

    @abstractmethod
    def delete_item(self, item_id: str) -> ContentItem | None:
        """Delete a ContentItem by id and return the deleted entity if present."""

    @abstractmethod
    def increment_views(self, item_id: str) -> ContentItem | None:
        """Atomically increment the view counter for a content item."""

    @abstractmethod
    def save_audit(self, entry: dict[str, Any]) -> None:
        """Persist an audit trail entry."""

    @abstractmethod
    def list_audits(self, limit: int = 25) -> list[dict[str, Any]]:
        """Return newest audit trail entries."""

    @abstractmethod
    def add_subscriber(self, email: str) -> dict[str, Any]:
        """Record a subscriber locally (used in local dev mode)."""

    @abstractmethod
    def count_subscribers(self) -> int:
        """Return recorded subscriber count."""


class LocalJsonContentRepository(ContentRepository):
    """Thread-safe atomic local JSON repository pre-seeded for offline development & testing."""

    _file_lock = threading.RLock()

    def __init__(self, data_path: str | Path) -> None:
        self._path = Path(data_path)
        self._ensure_initialized()

    def _ensure_initialized(self) -> None:
        with self._file_lock:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            if not self._path.exists():
                self._write(_build_default_seed())

    def _read(self) -> dict[str, Any]:
        self._ensure_initialized()
        raw = self._path.read_text(encoding="utf-8")
        return json.loads(raw)

    def _write(self, data: dict[str, Any]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self._path.with_suffix(".json.tmp")
        tmp_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        os.replace(tmp_path, self._path)

    def list_items(self, status: str | None = None) -> list[ContentItem]:
        with self._file_lock:
            data = self._read()
            items = [ContentFactory.from_record(rec) for rec in data.get("items", [])]
            if status:
                target = status.upper()
                items = [item for item in items if item.status == target]
            return items

    def get_by_id_or_slug(self, identifier: str) -> ContentItem | None:
        with self._file_lock:
            data = self._read()
            for rec in data.get("items", []):
                if rec.get("id") == identifier or rec.get("slug") == identifier:
                    return ContentFactory.from_record(rec)
            return None

    def save_item(self, item: ContentItem) -> ContentItem:
        with self._file_lock:
            data = self._read()
            records = data.setdefault("items", [])
            payload = item.to_dict()
            for idx, rec in enumerate(records):
                if rec.get("id") == item.id:
                    records[idx] = payload
                    break
            else:
                records.append(payload)
            self._write(data)
            return item

    def delete_item(self, item_id: str) -> ContentItem | None:
        with self._file_lock:
            data = self._read()
            records = data.get("items", [])
            removed: ContentItem | None = None
            remaining: list[dict[str, Any]] = []
            for rec in records:
                if rec.get("id") == item_id and removed is None:
                    removed = ContentFactory.from_record(rec)
                else:
                    remaining.append(rec)
            if removed is not None:
                data["items"] = remaining
                self._write(data)
            return removed

    def increment_views(self, item_id: str) -> ContentItem | None:
        with self._file_lock:
            data = self._read()
            for rec in data.get("items", []):
                if rec.get("id") == item_id:
                    rec["views"] = int(rec.get("views", 0)) + 1
                    self._write(data)
                    return ContentFactory.from_record(rec)
            return None

    def save_audit(self, entry: dict[str, Any]) -> None:
        with self._file_lock:
            data = self._read()
            audits = data.setdefault("audits", [])
            audits.append(entry)
            self._write(data)

    def list_audits(self, limit: int = 25) -> list[dict[str, Any]]:
        with self._file_lock:
            data = self._read()
            audits = list(data.get("audits", []))
            audits.sort(key=lambda a: a.get("timestamp", ""), reverse=True)
            return audits[:limit]

    def add_subscriber(self, email: str) -> dict[str, Any]:
        with self._file_lock:
            data = self._read()
            subs = data.setdefault("subscribers", [])
            normalized = email.strip().lower()
            already_subscribed = normalized in subs
            if not already_subscribed:
                subs.append(normalized)
                self._write(data)
            return {
                "email": normalized,
                "already_subscribed": already_subscribed,
                "subscriber_count": len(subs),
            }

    def count_subscribers(self) -> int:
        with self._file_lock:
            data = self._read()
            return len(data.get("subscribers", []))


class DynamoDbContentRepository(ContentRepository):
    """Amazon DynamoDB repository using ClubContentTable (with SlugIndex GSI) and ClubAuditTable."""

    def __init__(self, client_manager: CloudClientManager, config: AppConfig) -> None:
        self._clients = client_manager
        self._config = config
        ddb = client_manager.dynamodb_resource()
        self._content_table = ddb.Table(config.content_table_name)
        self._audit_table = ddb.Table(config.audit_table_name)

    def list_items(self, status: str | None = None) -> list[ContentItem]:
        raw_items: list[dict[str, Any]] = []
        if status:
            params: dict[str, Any] = {
                "IndexName": "StatusCreatedAtIndex",
                "KeyConditionExpression": "#st = :status_val",
                "ExpressionAttributeNames": {"#st": "status"},
                "ExpressionAttributeValues": {":status_val": status.upper()},
                "ScanIndexForward": False,
            }
            while True:
                resp = self._content_table.query(**params)
                raw_items.extend(resp.get("Items", []))
                last_key = resp.get("LastEvaluatedKey")
                if not last_key:
                    break
                params["ExclusiveStartKey"] = last_key
        else:
            params = {}
            while True:
                resp = self._content_table.scan(**params)
                raw_items.extend(resp.get("Items", []))
                last_key = resp.get("LastEvaluatedKey")
                if not last_key:
                    break
                params["ExclusiveStartKey"] = last_key
        return [ContentFactory.from_record(_from_ddb_safe(rec)) for rec in raw_items]

    def get_by_id_or_slug(self, identifier: str) -> ContentItem | None:
        resp = self._content_table.get_item(Key={"id": identifier})
        item = resp.get("Item")
        if item:
            return ContentFactory.from_record(_from_ddb_safe(item))

        query_resp = self._content_table.query(
            IndexName="SlugIndex",
            KeyConditionExpression="slug = :slug_val",
            ExpressionAttributeValues={":slug_val": identifier},
            Limit=1,
        )
        items = query_resp.get("Items", [])
        if items:
            return ContentFactory.from_record(_from_ddb_safe(items[0]))
        return None

    def save_item(self, item: ContentItem) -> ContentItem:
        self._content_table.put_item(Item=_to_ddb_safe(item.to_dict()))
        return item

    def delete_item(self, item_id: str) -> ContentItem | None:
        existing = self.get_by_id_or_slug(item_id)
        if existing is None:
            return None
        self._content_table.delete_item(Key={"id": existing.id})
        return existing

    def increment_views(self, item_id: str) -> ContentItem | None:
        try:
            resp = self._content_table.update_item(
                Key={"id": item_id},
                UpdateExpression="ADD #views :inc",
                ConditionExpression="attribute_exists(id)",
                ExpressionAttributeNames={"#views": "views"},
                ExpressionAttributeValues={":inc": 1},
                ReturnValues="ALL_NEW",
            )
        except Exception as exc:
            if "ConditionalCheckFailedException" in str(exc):
                return None
            raise
        attrs = resp.get("Attributes")
        return ContentFactory.from_record(_from_ddb_safe(attrs)) if attrs else None

    def save_audit(self, entry: dict[str, Any]) -> None:
        self._audit_table.put_item(Item=_to_ddb_safe(entry))

    def list_audits(self, limit: int = 25) -> list[dict[str, Any]]:
        resp = self._audit_table.query(
            IndexName="EntityTimestampIndex",
            KeyConditionExpression="entity_type = :et",
            ExpressionAttributeValues={":et": "CONTENT"},
            ScanIndexForward=False,
            Limit=limit,
        )
        return [_from_ddb_safe(rec) for rec in resp.get("Items", [])]

    def add_subscriber(self, email: str) -> dict[str, Any]:
        return {"email": email.strip().lower(), "already_subscribed": False, "subscriber_count": 0}

    def count_subscribers(self) -> int:
        if not self._config.sns_topic_arn:
            return 0
        try:
            attrs = self._clients.sns_client().get_topic_attributes(
                TopicArn=self._config.sns_topic_arn
            ).get("Attributes", {})
            return int(attrs.get("SubscriptionsConfirmed", "0"))
        except Exception:
            return 0
