"""Observer Pattern: Decoupled side-effect pipeline for content lifecycle events."""

from __future__ import annotations

import logging
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

from src.patterns.factory import utc_now_iso
from src.patterns.singleton import AppConfig, CloudClientManager

logger = logging.getLogger("cloud_club_cms.observer")


@dataclass(frozen=True)
class ContentLifecycleEvent:
    """Immutable event payload emitted when content is created, published, or deleted."""

    event_type: str  # CREATED | UPDATED | PUBLISHED | UNPUBLISHED | DELETED
    content: dict[str, Any]
    actor_email: str
    timestamp: str


class PublishObserver(ABC):
    """Abstract Observer reacting to CMS lifecycle transitions."""

    @abstractmethod
    def update(self, event: ContentLifecycleEvent) -> None:
        """Handle a content lifecycle notification."""


class ContentEventPublisher:
    """Subject maintaining observers and isolating per-observer errors."""

    def __init__(self) -> None:
        self._observers: list[PublishObserver] = []

    def attach(self, observer: PublishObserver) -> None:
        if observer not in self._observers:
            self._observers.append(observer)

    def detach(self, observer: PublishObserver) -> None:
        if observer in self._observers:
            self._observers.remove(observer)

    def notify(self, event: ContentLifecycleEvent) -> list[str]:
        """Notify all attached observers; return any non-fatal warning messages."""
        warnings: list[str] = []
        for observer in list(self._observers):
            try:
                observer.update(event)
            except Exception as exc:  # Fault isolation: non-critical observer failures never break CRUD
                msg = f"{observer.__class__.__name__} failed: {exc}"
                logger.warning(msg)
                warnings.append(msg)
        return warnings


class AuditLogObserver(PublishObserver):
    """Persists an immutable audit trail entry to ClubAuditTable / local JSON."""

    def __init__(self, repository: Any) -> None:
        self._repository = repository

    def update(self, event: ContentLifecycleEvent) -> None:
        entry = {
            "audit_id": str(uuid.uuid4()),
            "entity_type": "CONTENT",
            "action": event.event_type,
            "content_id": str(event.content.get("id", "")),
            "content_title": str(event.content.get("title", "")),
            "content_type": str(event.content.get("content_type", "")),
            "actor_email": event.actor_email,
            "timestamp": event.timestamp or utc_now_iso(),
        }
        self._repository.save_audit(entry)


class SnsSubscriberObserver(PublishObserver):
    """Sends an Amazon SNS email notification whenever a post transitions to PUBLISHED."""

    def __init__(self, client_manager: CloudClientManager, config: AppConfig) -> None:
        self._clients = client_manager
        self._config = config

    def update(self, event: ContentLifecycleEvent) -> None:
        if event.event_type != "PUBLISHED":
            return
        title = event.content.get("title", "New Club Update")
        ctype = str(event.content.get("content_type", "news")).upper()
        slug = event.content.get("slug", "")
        summary = event.content.get("summary") or str(event.content.get("body_markdown", ""))[:180]

        if self._config.cms_storage_mode != "dynamodb" or not self._config.sns_topic_arn:
            logger.info("[LOCAL SNS] Would notify subscribers: [%s] %s", ctype, title)
            return

        self._clients.sns_client().publish(
            TopicArn=self._config.sns_topic_arn,
            Subject=f"[Nova Campus Club] New {ctype}: {title}"[:100],
            Message=(
                f"A new {ctype.lower()} is live on the Nova Campus Club portal:\n\n"
                f"Title: {title}\n"
                f"Preview: {summary}\n"
                f"Link path: /content/{slug}\n"
                f"Published by: {event.actor_email}\n"
            ),
        )


class CloudFrontInvalidationObserver(PublishObserver):
    """Invalidates CloudFront edge cache paths when public content changes."""

    def __init__(self, client_manager: CloudClientManager, config: AppConfig) -> None:
        self._clients = client_manager
        self._config = config
        self._cached_dist_id: str | None = None

    def _resolve_distribution_id(self) -> str:
        if self._config.cloudfront_distribution_id:
            return self._config.cloudfront_distribution_id
        if self._cached_dist_id:
            return self._cached_dist_id
        if self._config.cloudfront_ssm_param:
            resp = self._clients.ssm_client().get_parameter(Name=self._config.cloudfront_ssm_param)
            self._cached_dist_id = str(resp.get("Parameter", {}).get("Value", ""))
            return self._cached_dist_id
        return ""

    def update(self, event: ContentLifecycleEvent) -> None:
        is_public_change = event.event_type in {"PUBLISHED", "UNPUBLISHED", "DELETED"} or (
            event.event_type == "UPDATED" and event.content.get("status") == "PUBLISHED"
        )
        if not is_public_change:
            return

        if self._config.cms_storage_mode != "dynamodb":
            logger.info("[LOCAL CloudFront] Cache invalidation simulated for %s", event.content.get("slug"))
            return

        dist_id = self._resolve_distribution_id()
        if not dist_id:
            return

        self._clients.cloudfront_client().create_invalidation(
            DistributionId=dist_id,
            InvalidationBatch={
                "Paths": {"Quantity": 3, "Items": ["/", "/index.html", "/media/*"]},
                "CallerReference": f"cms-{event.content.get('id', 'item')}-{uuid.uuid4().hex[:8]}",
            },
        )


class CloudWatchMetricObserver(PublishObserver):
    """Emits custom operational metrics to Amazon CloudWatch for dashboards/alarms."""

    def __init__(self, client_manager: CloudClientManager, config: AppConfig) -> None:
        self._clients = client_manager
        self._config = config

    def update(self, event: ContentLifecycleEvent) -> None:
        if self._config.cms_storage_mode != "dynamodb":
            return
        self._clients.cloudwatch_client().put_metric_data(
            Namespace="CloudClubCMS",
            MetricData=[
                {
                    "MetricName": "ContentLifecycleEvents",
                    "Dimensions": [{"Name": "Action", "Value": event.event_type}],
                    "Value": 1.0,
                    "Unit": "Count",
                }
            ],
        )
