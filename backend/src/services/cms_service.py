"""CmsService orchestrating Factory, Strategy, Observer, and Repository components."""

from __future__ import annotations

import hmac
import re
import uuid
from typing import Any

from src.exceptions import NotFoundError, UnauthorizedError, ValidationError
from src.patterns.factory import Announcement, ClubEvent, ContentFactory, ContentItem, utc_now_iso
from src.patterns.observer import (
    AuditLogObserver,
    CloudFrontInvalidationObserver,
    CloudWatchMetricObserver,
    ContentEventPublisher,
    ContentLifecycleEvent,
    SnsSubscriberObserver,
)
from src.patterns.singleton import AppConfig, CloudClientManager, create_local_admin_token
from src.patterns.strategy import ContentFeedService, StrategyRegistry
from src.repositories.content_repository import (
    ContentRepository,
    DynamoDbContentRepository,
    LocalJsonContentRepository,
)

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


class CmsService:
    """High-level application service wiring the 5 GoF patterns together cleanly."""

    def __init__(
        self,
        repository: ContentRepository | None = None,
        publisher: ContentEventPublisher | None = None,
        config: AppConfig | None = None,
        client_manager: CloudClientManager | None = None,
    ) -> None:
        self._config = config or AppConfig.get_instance()
        self._clients = client_manager or CloudClientManager.get_instance()

        if repository is not None:
            self._repo = repository
        elif self._config.cms_storage_mode == "dynamodb":
            self._repo = DynamoDbContentRepository(self._clients, self._config)
        else:
            self._repo = LocalJsonContentRepository(self._config.local_data_path)

        if publisher is not None:
            self._publisher = publisher
        else:
            self._publisher = ContentEventPublisher()
            self._publisher.attach(AuditLogObserver(self._repo))
            self._publisher.attach(SnsSubscriberObserver(self._clients, self._config))
            self._publisher.attach(CloudFrontInvalidationObserver(self._clients, self._config))
            self._publisher.attach(CloudWatchMetricObserver(self._clients, self._config))

    def list_public_content(
        self,
        content_type: str = "all",
        sort_key: str = "newest",
        query: str = "",
    ) -> list[dict[str, Any]]:
        now_iso = utc_now_iso()
        items = self._repo.list_items(status="PUBLISHED")
        # Hide expired announcements from public feeds
        items = [
            item
            for item in items
            if not (isinstance(item, Announcement) and item.expires_at and item.expires_at < now_iso)
        ]
        items = self._filter_items(items, content_type=content_type, query=query)
        strategy = StrategyRegistry.get(sort_key)
        feed_service = ContentFeedService(strategy)
        ranked = feed_service.rank(items)
        return [item.to_dict() for item in ranked]

    def get_public_item(self, identifier: str, track_view: bool = True) -> dict[str, Any]:
        item = self._repo.get_by_id_or_slug(identifier)
        if item is None or item.status != "PUBLISHED":
            raise NotFoundError(f"Published content '{identifier}' was not found.")
        if track_view:
            updated = self._repo.increment_views(item.id)
            if updated is not None:
                item = updated
        return item.to_dict()

    def subscribe_email(self, email: str) -> dict[str, Any]:
        cleaned = email.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValidationError("Please enter a valid email address.")

        if self._config.cms_storage_mode == "dynamodb" and self._config.sns_topic_arn:
            resp = self._clients.sns_client().subscribe(
                TopicArn=self._config.sns_topic_arn,
                Protocol="email",
                Endpoint=cleaned,
                ReturnSubscriptionArn=True,
            )
            return {
                "email": cleaned,
                "status": "PENDING_CONFIRMATION",
                "message": "Confirmation email sent! Please check your inbox to confirm club alerts.",
                "subscription_arn": resp.get("SubscriptionArn", "pending confirmation"),
            }

        local_result = self._repo.add_subscriber(cleaned)
        return {
            "email": cleaned,
            "status": "SUBSCRIBED_LOCAL",
            "message": (
                "You are already subscribed to Nova Campus Club alerts."
                if local_result["already_subscribed"]
                else "Subscribed! You'll be first to hear about workshops, demo nights, and recaps."
            ),
            "subscriber_count": local_result["subscriber_count"],
        }

    def local_login(self, email: str, password: str) -> dict[str, Any]:
        if self._config.cms_env != "local":
            raise UnauthorizedError("Local login is disabled in cloud production mode. Use Amazon Cognito.")
        email_ok = hmac.compare_digest(email.strip().lower(), self._config.local_admin_email.lower())
        pass_ok = hmac.compare_digest(password, self._config.local_admin_password)
        if not (email_ok and pass_ok):
            raise UnauthorizedError("Invalid admin email or password.")

        signed = create_local_admin_token(self._config.local_admin_email, self._config.local_token_secret)
        return {
            "token": signed["token"],
            "expires_at": signed["expires_at"],
            "user": {
                "email": self._config.local_admin_email,
                "name": "Club Officer (Local Dev)",
            },
        }

    def list_admin_dashboard(self, sort_key: str = "newest", status_filter: str = "all") -> dict[str, Any]:
        all_items = self._repo.list_items(status=None)
        now_iso = utc_now_iso()

        published_count = sum(1 for i in all_items if i.status == "PUBLISHED")
        draft_count = sum(1 for i in all_items if i.status == "DRAFT")
        upcoming_events_count = sum(
            1
            for i in all_items
            if isinstance(i, ClubEvent) and i.status == "PUBLISHED" and i.event_date >= now_iso
        )
        total_views = sum(i.views for i in all_items)

        filtered = all_items
        if status_filter.upper() in {"DRAFT", "PUBLISHED"}:
            filtered = [i for i in all_items if i.status == status_filter.upper()]

        feed_service = ContentFeedService(StrategyRegistry.get(sort_key))
        ranked = feed_service.rank(filtered)

        return {
            "items": [item.to_dict() for item in ranked],
            "stats": {
                "published_count": published_count,
                "draft_count": draft_count,
                "upcoming_events_count": upcoming_events_count,
                "total_views": total_views,
                "subscriber_count": self._repo.count_subscribers(),
            },
            "recent_audits": self._repo.list_audits(limit=20),
        }

    def create_content(self, payload: dict[str, Any], actor_email: str) -> dict[str, Any]:
        content_type = str(payload.get("content_type", "")).strip().lower()
        item = ContentFactory.create(content_type, payload, created_by=actor_email)
        existing_slug = self._repo.get_by_id_or_slug(item.slug)
        if existing_slug is not None:
            raise ValidationError(f"Slug '{item.slug}' is already used by another post.")

        self._repo.save_item(item)
        event_type = "PUBLISHED" if item.status == "PUBLISHED" else "CREATED"
        warnings = self._publisher.notify(
            ContentLifecycleEvent(
                event_type=event_type,
                content=item.to_dict(),
                actor_email=actor_email,
                timestamp=utc_now_iso(),
            )
        )
        return {"item": item.to_dict(), "warnings": warnings}

    def update_content(self, item_id: str, payload: dict[str, Any], actor_email: str) -> dict[str, Any]:
        existing = self._repo.get_by_id_or_slug(item_id)
        if existing is None:
            raise NotFoundError(f"Content '{item_id}' not found.")

        target_type = str(payload.get("content_type", existing.content_type)).strip().lower()
        updated = ContentFactory.create(target_type, payload, created_by=existing.created_by, existing=existing)
        if updated.slug != existing.slug:
            collision = self._repo.get_by_id_or_slug(updated.slug)
            if collision is not None and collision.id != existing.id:
                raise ValidationError(f"Slug '{updated.slug}' is already used by another post.")

        self._repo.save_item(updated)

        if existing.status != "PUBLISHED" and updated.status == "PUBLISHED":
            event_type = "PUBLISHED"
        elif existing.status == "PUBLISHED" and updated.status == "DRAFT":
            event_type = "UNPUBLISHED"
        else:
            event_type = "UPDATED"

        warnings = self._publisher.notify(
            ContentLifecycleEvent(
                event_type=event_type,
                content=updated.to_dict(),
                actor_email=actor_email,
                timestamp=utc_now_iso(),
            )
        )
        return {"item": updated.to_dict(), "warnings": warnings}

    def delete_content(self, item_id: str, actor_email: str) -> dict[str, Any]:
        deleted = self._repo.delete_item(item_id)
        if deleted is None:
            raise NotFoundError(f"Content '{item_id}' not found.")

        warnings = self._publisher.notify(
            ContentLifecycleEvent(
                event_type="DELETED",
                content=deleted.to_dict(),
                actor_email=actor_email,
                timestamp=utc_now_iso(),
            )
        )
        return {"deleted_id": deleted.id, "warnings": warnings}

    def create_presigned_upload(self, filename: str, content_type: str) -> dict[str, Any]:
        allowed_types = {"image/jpeg", "image/png", "image/webp", "image/gif"}
        if content_type not in allowed_types:
            raise ValidationError(
                f"Unsupported image content_type '{content_type}'. Allowed: {sorted(allowed_types)}."
            )

        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "-", filename.strip()) or "cover.png"
        object_key = f"media/{uuid.uuid4().hex[:12]}-{safe_name}"

        if self._config.cms_storage_mode == "dynamodb" and self._config.media_bucket_name:
            upload_url = self._clients.s3_client().generate_presigned_url(
                ClientMethod="put_object",
                Params={
                    "Bucket": self._config.media_bucket_name,
                    "Key": object_key,
                    "ContentType": content_type,
                },
                ExpiresIn=300,
            )
            return {
                "upload_url": upload_url,
                "public_url": f"/{object_key}",
                "object_key": object_key,
                "mode": "s3",
            }

        return {
            "upload_url": f"/api/local-upload/{object_key}",
            "public_url": f"/local-media/{object_key}",
            "object_key": object_key,
            "mode": "local",
        }

    @staticmethod
    def _filter_items(items: list[ContentItem], content_type: str, query: str) -> list[ContentItem]:
        normalized_type = (content_type or "all").strip().lower()
        result = items
        if normalized_type != "all":
            types = {t.strip() for t in normalized_type.split(",") if t.strip()}
            result = [item for item in result if item.content_type in types]

        q = (query or "").strip().lower()
        if q:
            result = [item for item in result if q in item.searchable_text()]
        return result
