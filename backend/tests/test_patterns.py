"""Unit tests verifying all 5 GoF Design Patterns, security invariants, and DynamoDB repo logic."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from src.exceptions import UnauthorizedError, ValidationError
from src.patterns.decorator import (
    ApiRequest,
    ApiResponse,
    CognitoAuthDecorator,
    ErrorBoundaryDecorator,
    RequestHandler,
    SchemaValidationDecorator,
    StructuredLoggingDecorator,
)
from src.patterns.factory import Announcement, ClubEvent, ContentFactory, NewsArticle
from src.patterns.observer import (
    CloudFrontInvalidationObserver,
    ContentEventPublisher,
    ContentLifecycleEvent,
    PublishObserver,
)
from src.patterns.singleton import AppConfig, CloudClientManager, create_local_admin_token
from src.patterns.strategy import (
    ContentFeedService,
    FeaturedPriorityStrategy,
    NewestFirstStrategy,
    PopularViewsStrategy,
    StrategyRegistry,
    UpcomingEventStrategy,
)
from src.repositories.content_repository import DynamoDbContentRepository


class TestSingletonPattern(unittest.TestCase):
    def setUp(self) -> None:
        AppConfig.reset_for_testing()
        CloudClientManager.reset_for_testing()

    def test_single_instance_identity_and_client_override(self) -> None:
        cfg1 = AppConfig.get_instance()
        cfg2 = AppConfig.get_instance()
        self.assertIs(cfg1, cfg2)

        mgr1 = CloudClientManager.get_instance()
        mgr2 = CloudClientManager.get_instance()
        self.assertIs(mgr1, mgr2)

        fake_s3 = MagicMock()
        mgr1.override_client("s3", fake_s3)
        self.assertIs(mgr2.s3_client(), fake_s3)


class TestFactoryPattern(unittest.TestCase):
    def test_create_polymorphic_content_types_and_null_coercion(self) -> None:
        news = ContentFactory.create(
            "news",
            {
                "title": "Serverless Launch",
                "summary": "Launching the new university club portal on AWS.",
                "body_markdown": "Full architecture guide for students.",
                "tags": ["AWS", "Lambda"],
                "cover_image_url": None,
            },
            created_by="editor@novaclub.edu",
        )
        self.assertIsInstance(news, NewsArticle)
        self.assertEqual(news.cover_image_url, "")
        self.assertEqual(news.to_dict()["tags"], ["AWS", "Lambda"])

        ann = ContentFactory.create(
            "announcement",
            {
                "title": "Maintenance Notice",
                "body_markdown": "Planned workshop room change to Lab 302.",
                "priority": "URGENT",
                "is_pinned": True,
                "expires_at": "2027-06-01T23:59:00Z",
            },
        )
        self.assertIsInstance(ann, Announcement)
        self.assertEqual(ann.priority, "URGENT")

        evt = ContentFactory.create(
            "event",
            {
                "title": "Robotics Bootcamp",
                "body_markdown": "Hands-on robotics lab for beginners.",
                "event_date": "2027-04-10T15:00:00Z",
                "location": "Room 104",
                "capacity": 45,
                "registration_url": "https://example.edu/rsvp",
            },
        )
        self.assertIsInstance(evt, ClubEvent)
        self.assertEqual(evt.capacity, 45)

    def test_factory_rejects_invalid_fields_and_unsafe_urls(self) -> None:
        with self.assertRaises(ValidationError):
            ContentFactory.create("podcast", {"title": "Bad", "body_markdown": "Some long text"})

        with self.assertRaises(ValidationError):
            ContentFactory.create(
                "event",
                {"title": "Bad Cap", "body_markdown": "Long enough markdown body", "event_date": "2027-05-01T10:00:00Z", "location": "Lab", "capacity": "fifty"},
            )

        with self.assertRaises(ValidationError):
            ContentFactory.create(
                "event",
                {"title": "Bad Date", "body_markdown": "Long enough markdown body", "event_date": ":00Z", "location": "Lab"},
            )

        with self.assertRaises(ValidationError):
            ContentFactory.create(
                "event",
                {
                    "title": "XSS Url",
                    "body_markdown": "Long enough markdown body",
                    "event_date": "2027-05-01T10:00:00Z",
                    "location": "Lab",
                    "registration_url": "javascript:alert(1)",
                },
            )

        with self.assertRaises(ValidationError):
            ContentFactory.create(
                "announcement",
                {
                    "title": "XSS Img",
                    "body_markdown": "Long enough markdown body",
                    "cover_image_url": "javascript:alert(1)",
                },
            )


class TestStrategyPattern(unittest.TestCase):
    def setUp(self) -> None:
        self.older_popular = ContentFactory.create(
            "news",
            {
                "title": "Older Popular Post",
                "summary": "High traffic tutorial on robotics.",
                "body_markdown": "Detailed tutorial markdown body.",
                "status": "PUBLISHED",
                "views": 500,
                "featured": False,
            },
        )
        self.older_popular.published_at = "2026-10-01T10:00:00Z"

        self.newest_regular = ContentFactory.create(
            "news",
            {
                "title": "Newest Regular Post",
                "summary": "Latest update from the steering committee.",
                "body_markdown": "Detailed update markdown body.",
                "status": "PUBLISHED",
                "views": 12,
                "featured": False,
            },
        )
        self.newest_regular.published_at = "2026-11-29T10:00:00Z"

        self.expired_urgent = ContentFactory.create(
            "announcement",
            {
                "title": "Expired Lab Notice",
                "body_markdown": "Old urgent announcement from last year.",
                "status": "PUBLISHED",
                "priority": "URGENT",
                "is_pinned": True,
                "featured": False,
                "expires_at": "2020-01-01T00:00:00Z",
                "views": 10,
            },
        )
        self.expired_urgent.published_at = "2020-01-01T00:00:00Z"

        self.active_urgent = ContentFactory.create(
            "announcement",
            {
                "title": "Active Urgent Notice",
                "body_markdown": "Important lab access notice for teams.",
                "status": "PUBLISHED",
                "priority": "URGENT",
                "is_pinned": True,
                "featured": True,
                "expires_at": "2028-01-01T00:00:00Z",
                "views": 80,
            },
        )
        self.active_urgent.published_at = "2026-11-10T10:00:00Z"

        self.past_event = ContentFactory.create(
            "event",
            {
                "title": "Past Event",
                "body_markdown": "Old workshop that already happened.",
                "status": "PUBLISHED",
                "event_date": "2020-05-01T14:00:00Z",
                "location": "Lab 0",
                "views": 20,
            },
        )
        self.past_event.published_at = "2020-04-01T10:00:00Z"

        self.event_soon = ContentFactory.create(
            "event",
            {
                "title": "Soon Event",
                "body_markdown": "Hands-on cloud workshop soon.",
                "status": "PUBLISHED",
                "event_date": "2027-01-15T14:00:00Z",
                "location": "Lab 1",
                "views": 40,
            },
        )
        self.event_soon.published_at = "2026-11-05T10:00:00Z"

        self.event_later = ContentFactory.create(
            "event",
            {
                "title": "Later Event",
                "body_markdown": "Hands-on cloud workshop later.",
                "status": "PUBLISHED",
                "event_date": "2027-05-20T14:00:00Z",
                "location": "Lab 2",
                "views": 90,
            },
        )
        self.event_later.published_at = "2026-11-06T10:00:00Z"

    def test_interchangeable_sorting_strategies(self) -> None:
        items = [
            self.older_popular,
            self.newest_regular,
            self.expired_urgent,
            self.active_urgent,
            self.past_event,
            self.event_later,
            self.event_soon,
        ]

        feed = ContentFeedService(NewestFirstStrategy())
        self.assertEqual(feed.rank(items)[0].id, self.newest_regular.id)

        feed.set_strategy(FeaturedPriorityStrategy())
        ranked_featured = feed.rank(items)
        self.assertEqual(ranked_featured[0].id, self.active_urgent.id)
        # Expired pinned announcement must NOT outrank active/featured items
        self.assertEqual(ranked_featured[-1].id, self.expired_urgent.id)

        feed.set_strategy(PopularViewsStrategy())
        self.assertEqual(feed.rank(items)[0].id, self.older_popular.id)

        feed.set_strategy(UpcomingEventStrategy())
        ranked_upcoming = feed.rank(items)
        self.assertEqual(ranked_upcoming[0].id, self.event_soon.id)
        self.assertEqual(ranked_upcoming[1].id, self.event_later.id)
        self.assertEqual(ranked_upcoming[-1].id, self.past_event.id)

        self.assertIsInstance(StrategyRegistry.get("featured"), FeaturedPriorityStrategy)
        with self.assertRaises(ValidationError):
            StrategyRegistry.get("unknown-sort")


class TestObserverPattern(unittest.TestCase):
    def test_observer_fanout_and_fault_isolation(self) -> None:
        recorded: list[str] = []

        class FailingObserver(PublishObserver):
            def update(self, event: ContentLifecycleEvent) -> None:
                raise RuntimeError("Transient SNS timeout")

        class RecordingObserver(PublishObserver):
            def update(self, event: ContentLifecycleEvent) -> None:
                recorded.append(f"{event.event_type}:{event.content['id']}")

        publisher = ContentEventPublisher()
        publisher.attach(FailingObserver())
        publisher.attach(RecordingObserver())

        warnings = publisher.notify(
            ContentLifecycleEvent(
                event_type="PUBLISHED",
                content={"id": "post-123", "title": "Test"},
                actor_email="admin@novaclub.edu",
                timestamp="2026-11-30T10:00:00Z",
            )
        )

        self.assertEqual(len(warnings), 1)
        self.assertIn("FailingObserver", warnings[0])
        self.assertEqual(recorded, ["PUBLISHED:post-123"])

    def test_cloudfront_observer_resolves_ssm_parameter_in_aws_mode(self) -> None:
        AppConfig.reset_for_testing()
        CloudClientManager.reset_for_testing()
        cfg = AppConfig.get_instance()
        cfg.cms_storage_mode = "dynamodb"
        cfg.cloudfront_ssm_param = "/stack/cloudfront-distribution-id"

        mgr = CloudClientManager.get_instance()
        fake_ssm = MagicMock()
        fake_ssm.get_parameter.return_value = {"Parameter": {"Value": "EDIST123"}}
        fake_cf = MagicMock()
        mgr.override_client("ssm", fake_ssm)
        mgr.override_client("cloudfront", fake_cf)

        observer = CloudFrontInvalidationObserver(mgr, cfg)
        observer.update(
            ContentLifecycleEvent(
                event_type="PUBLISHED",
                content={"id": "post-1", "slug": "test-post", "status": "PUBLISHED"},
                actor_email="admin@novaclub.edu",
                timestamp="2026-11-30T10:00:00Z",
            )
        )
        fake_ssm.get_parameter.assert_called_once_with(Name="/stack/cloudfront-distribution-id")
        fake_cf.create_invalidation.assert_called_once()
        invalidated_items = fake_cf.create_invalidation.call_args.kwargs["InvalidationBatch"]["Paths"]["Items"]
        self.assertIn("/index.html", invalidated_items)
        self.assertIn("/media/*", invalidated_items)


class TestDecoratorPattern(unittest.TestCase):
    def setUp(self) -> None:
        AppConfig.reset_for_testing()

    def test_decorator_chain_blocks_forged_tokens_and_masks_500_errors(self) -> None:
        class EchoHandler(RequestHandler):
            def handle(self, request: ApiRequest) -> ApiResponse:
                if request.json_body.get("title") == "BOOM":
                    raise RuntimeError("secret_internal_arn:aws:secret")
                return ApiResponse(
                    status_code=200,
                    body={"actor": request.auth_claims.get("email"), "title": request.json_body["title"]},
                )

        pipeline = StructuredLoggingDecorator(
            ErrorBoundaryDecorator(
                CognitoAuthDecorator(
                    SchemaValidationDecorator(EchoHandler(), required_fields=["title"])
                )
            )
        )

        # Forged unsigned local-admin token must be rejected (401)
        forged_resp = pipeline.handle(
            ApiRequest(
                method="POST",
                path="/api/admin/content",
                headers={"Authorization": "Bearer local-admin:hacker@evil.com"},
                raw_body='{"title":"Hello"}',
            )
        )
        self.assertEqual(forged_resp.status_code, 401)

        # Missing required field -> 400
        bad_body_resp = pipeline.handle(
            ApiRequest(
                method="POST",
                path="/api/admin/content",
                headers={"Authorization": "Bearer dev-admin-token"},
                raw_body="{}",
            )
        )
        self.assertEqual(bad_body_resp.status_code, 400)

        # Valid HMAC-signed local token -> 200
        cfg = AppConfig.get_instance()
        signed = create_local_admin_token("lead@novaclub.edu", cfg.local_token_secret)["token"]
        ok_resp = pipeline.handle(
            ApiRequest(
                method="POST",
                path="/api/admin/content",
                headers={"Authorization": f"Bearer {signed}"},
                raw_body='{"title":"Campus AI"}',
            )
        )
        self.assertEqual(ok_resp.status_code, 200)
        self.assertEqual(ok_resp.body["actor"], "lead@novaclub.edu")

        # Unhandled 500 error must NOT leak internal exception text
        err_resp = pipeline.handle(
            ApiRequest(
                method="POST",
                path="/api/admin/content",
                headers={"Authorization": f"Bearer {signed}"},
                raw_body='{"title":"BOOM"}',
            )
        )
        self.assertEqual(err_resp.status_code, 500)
        self.assertNotIn("secret_internal_arn", err_resp.body["error"]["message"])

        with self.assertRaises(UnauthorizedError):
            CognitoAuthDecorator(EchoHandler()).handle(ApiRequest(method="GET", path="/api/admin/content"))


class TestDynamoDbRepository(unittest.TestCase):
    def setUp(self) -> None:
        AppConfig.reset_for_testing()
        CloudClientManager.reset_for_testing()

    def test_slug_index_query_pagination_and_conditional_increment(self) -> None:
        cfg = AppConfig.get_instance()
        mgr = CloudClientManager.get_instance()

        mock_content_table = MagicMock()
        mock_audit_table = MagicMock()
        mock_ddb = MagicMock()
        mock_ddb.Table.side_effect = lambda name: (
            mock_content_table if name == cfg.content_table_name else mock_audit_table
        )
        mgr.override_client("dynamodb_resource", mock_ddb)

        sample_record = {
            "id": "id-1",
            "content_type": "news",
            "title": "Sample Club Post",
            "slug": "sample-club-post",
            "body_markdown": "Body content long enough.",
            "summary": "Summary long enough.",
            "status": "PUBLISHED",
            "views": 10,
        }
        mock_content_table.get_item.return_value = {}
        mock_content_table.query.side_effect = [
            {"Items": [sample_record]},  # SlugIndex query
            {"Items": [sample_record], "LastEvaluatedKey": {"id": "id-1"}},  # list_items page 1
            {"Items": [sample_record]},  # list_items page 2
        ]

        repo = DynamoDbContentRepository(mgr, cfg)
        found = repo.get_by_id_or_slug("sample-club-post")
        self.assertIsNotNone(found)
        self.assertEqual(found.id, "id-1")
        self.assertEqual(mock_content_table.query.call_args_list[0].kwargs["IndexName"], "SlugIndex")

        listed = repo.list_items(status="PUBLISHED")
        self.assertEqual(len(listed), 2)

        mock_content_table.update_item.side_effect = Exception("ConditionalCheckFailedException")
        self.assertIsNone(repo.increment_views("missing-id"))


if __name__ == "__main__":
    unittest.main()
