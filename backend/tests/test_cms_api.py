"""Integration tests for AWS Lambda HTTP API v2 handler lifecycle."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from src.lambda_handler import lambda_handler
from src.patterns.singleton import AppConfig, CloudClientManager


def _api_event(
    method: str,
    path: str,
    body: dict | None = None,
    query: dict | None = None,
    headers: dict | None = None,
) -> dict:
    return {
        "rawPath": path,
        "queryStringParameters": query or {},
        "headers": headers or {},
        "body": json.dumps(body) if body is not None else "",
        "isBase64Encoded": False,
        "requestContext": {"http": {"method": method, "path": path}},
    }


class TestCmsLambdaApi(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._data_file = str(Path(self._tmpdir.name) / "cms_test_data.json")
        self._env_patch = patch.dict(
            os.environ,
            {
                "CMS_ENV": "local",
                "CMS_STORAGE_MODE": "local",
                "LOCAL_DATA_PATH": self._data_file,
            },
        )
        self._env_patch.start()
        AppConfig.reset_for_testing()
        CloudClientManager.reset_for_testing()

    def tearDown(self) -> None:
        self._env_patch.stop()
        AppConfig.reset_for_testing()
        CloudClientManager.reset_for_testing()
        self._tmpdir.cleanup()

    def test_public_endpoints_and_view_increment(self) -> None:
        health = lambda_handler(_api_event("GET", "/api/health"))
        self.assertEqual(health["statusCode"], 200)
        self.assertEqual(json.loads(health["body"])["status"], "ok")

        feed = lambda_handler(_api_event("GET", "/api/content", query={"sort": "featured"}))
        self.assertEqual(feed["statusCode"], 200)
        items = json.loads(feed["body"])["items"]
        self.assertGreaterEqual(len(items), 6)
        self.assertTrue(all(item["status"] == "PUBLISHED" for item in items))
        # Every seeded item has a real cover image URL
        self.assertTrue(all(item["cover_image_url"].startswith("/images/") for item in items))
        # Seeded urgent pinned announcement ranks first under FeaturedPriorityStrategy
        self.assertEqual(items[0]["id"], "ann-001")

        # Draft item must NOT be returned on public detail route
        draft_resp = lambda_handler(_api_event("GET", "/api/content/news-draft-001"))
        self.assertEqual(draft_resp["statusCode"], 404)

        # Published item view count increments
        before_views = next(i["views"] for i in items if i["id"] == "news-001")
        detail = lambda_handler(
            _api_event("GET", "/api/content/nova-builders-sweep-first-place-national-hackathon")
        )
        self.assertEqual(detail["statusCode"], 200)
        after_views = json.loads(detail["body"])["item"]["views"]
        self.assertEqual(after_views, before_views + 1)

    def test_admin_auth_draft_publish_slug_uniqueness_and_delete(self) -> None:
        # 1. Unauthenticated & forged admin call rejected
        self.assertEqual(lambda_handler(_api_event("GET", "/api/admin/content"))["statusCode"], 401)
        self.assertEqual(
            lambda_handler(
                _api_event("GET", "/api/admin/content", headers={"Authorization": "Bearer local-admin:spoof@evil.com"})
            )["statusCode"],
            401,
        )

        # 2. Local login succeeds with demo credentials and returns HMAC-signed token
        login = lambda_handler(
            _api_event("POST", "/api/auth/local-login", body={"email": "admin@novaclub.edu", "password": "Admin123!"})
        )
        self.assertEqual(login["statusCode"], 200)
        token = json.loads(login["body"])["token"]
        auth_headers = {"Authorization": f"Bearer {token}"}

        # 3. Create DRAFT event
        create_resp = lambda_handler(
            _api_event(
                "POST",
                "/api/admin/content",
                headers=auth_headers,
                body={
                    "content_type": "event",
                    "title": "Spring Robotics Showcase",
                    "slug": "spring-robotics-showcase",
                    "body_markdown": "Hands-on robotics showcase covering autonomous navigation.",
                    "status": "DRAFT",
                    "event_date": "2027-04-22T15:00:00Z",
                    "location": "Engineering Auditorium",
                    "capacity": 80,
                },
            )
        )
        self.assertEqual(create_resp["statusCode"], 201)
        created_item = json.loads(create_resp["body"])["item"]
        item_id = created_item["id"]
        self.assertEqual(created_item["status"], "DRAFT")

        # Duplicate slug rejected cleanly with 400
        dup_resp = lambda_handler(
            _api_event(
                "POST",
                "/api/admin/content",
                headers=auth_headers,
                body={
                    "content_type": "news",
                    "title": "Duplicate Slug Test",
                    "slug": "spring-robotics-showcase",
                    "summary": "Summary long enough for validation.",
                    "body_markdown": "Body markdown long enough for validation.",
                },
            )
        )
        self.assertEqual(dup_resp["statusCode"], 400)

        # 4. Transition DRAFT -> PUBLISHED (triggers Observers)
        pub_resp = lambda_handler(
            _api_event(
                "PUT",
                f"/api/admin/content/{item_id}",
                headers=auth_headers,
                body={"status": "PUBLISHED"},
            )
        )
        self.assertEqual(pub_resp["statusCode"], 200)
        published_item = json.loads(pub_resp["body"])["item"]
        self.assertEqual(published_item["status"], "PUBLISHED")
        self.assertIsNotNone(published_item["published_at"])

        dash = json.loads(lambda_handler(_api_event("GET", "/api/admin/content", headers=auth_headers))["body"])
        self.assertTrue(
            any(a["content_id"] == item_id and a["action"] == "PUBLISHED" for a in dash["recent_audits"])
        )

        # 5. Delete item
        del_resp = lambda_handler(_api_event("DELETE", f"/api/admin/content/{item_id}", headers=auth_headers))
        self.assertEqual(del_resp["statusCode"], 200)

    def test_subscribe_validation_and_success(self) -> None:
        bad = lambda_handler(_api_event("POST", "/api/subscribe", body={"email": "not-an-email"}))
        self.assertEqual(bad["statusCode"], 400)

        good = lambda_handler(_api_event("POST", "/api/subscribe", body={"email": "member@university.edu"}))
        self.assertEqual(good["statusCode"], 201)
        self.assertEqual(json.loads(good["body"])["email"], "member@university.edu")


if __name__ == "__main__":
    unittest.main()
