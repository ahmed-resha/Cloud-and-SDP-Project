"""Integration tests verifying the Python <-> C++17 Design Patterns Engine bridge."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from src.cpp_bridge import CppPatternsBridge
from src.exceptions import UnauthorizedError, ValidationError
from src.lambda_handler import lambda_handler


class TestCppPatternsBridge(unittest.TestCase):
    def test_cpp_engine_binary_is_compiled_and_active(self) -> None:
        self.assertTrue(
            CppPatternsBridge.is_available(),
            "Expected compiled C++17 binary at backend/cpp_patterns/bin/cms_patterns_engine(.exe)",
        )
        health = json.loads(
            lambda_handler({"rawPath": "/api/health", "requestContext": {"http": {"method": "GET"}}})["body"]
        )
        self.assertEqual(health["patterns_engine"], "cpp17-native")

    def test_cpp_factory_strategy_observer_and_decorator(self) -> None:
        # 1. Factory
        item = CppPatternsBridge.factory_create(
            "news",
            {
                "title": "C++ Powered Club Portal",
                "summary": "Migrated all 5 GoF patterns cleanly into C++17.",
                "body_markdown": "Using pure C++17 headers with RAII and STL.",
                "tags": ["C++17", "GoF"],
                "status": "PUBLISHED",
            },
            created_by="osama@novaclub.edu",
            now_iso="2026-12-11T18:00:00Z",
        )
        self.assertEqual(item["content_type"], "news")
        self.assertEqual(item["tags"], ["C++17", "GoF"])

        with self.assertRaises(ValidationError):
            CppPatternsBridge.factory_create(
                "event",
                {
                    "title": "Bad Url",
                    "body_markdown": "Testing C++ Factory URL guard.",
                    "event_date": "2027-01-10T12:00:00Z",
                    "location": "Lab 1",
                    "registration_url": "javascript:alert(1)",
                },
                created_by="admin@novaclub.edu",
                now_iso="2026-12-11T18:00:00Z",
            )

        # 2. Strategy
        ranked = CppPatternsBridge.strategy_sort(
            [
                {
                    "id": "low",
                    "content_type": "news",
                    "title": "Low Views",
                    "slug": "low",
                    "summary": "Summary long enough.",
                    "body_markdown": "Body long enough.",
                    "status": "PUBLISHED",
                    "views": 10,
                },
                {
                    "id": "high",
                    "content_type": "news",
                    "title": "High Views",
                    "slug": "high",
                    "summary": "Summary long enough.",
                    "body_markdown": "Body long enough.",
                    "status": "PUBLISHED",
                    "views": 999,
                },
            ],
            sort_key="popular",
            now_iso="2026-12-11T18:00:00Z",
        )
        self.assertEqual(ranked[0]["id"], "high")

        # 3. Observer
        obs = CppPatternsBridge.observer_dispatch(
            "PUBLISHED",
            item,
            actor_email="yousef@novaclub.edu",
            timestamp="2026-12-11T18:00:00Z",
        )
        self.assertTrue(obs["sns_should_notify"])
        self.assertTrue(obs["cloudfront_should_invalidate"])
        self.assertEqual(obs["audit_entry"]["action"], "PUBLISHED")

        # 4. Decorator
        with self.assertRaises(UnauthorizedError):
            CppPatternsBridge.decorator_check(
                method="POST",
                path="/api/admin/content",
                headers={},
                raw_body='{"title":"Test"}',
                required_fields=["title"],
                require_auth=True,
            )

        dec_ok = CppPatternsBridge.decorator_check(
            method="POST",
            path="/api/admin/content",
            headers={"Authorization": "Bearer dev-admin-token"},
            raw_body='{"title":"Verified"}',
            required_fields=["title"],
            require_auth=True,
        )
        self.assertTrue(dec_ok["ok"])
        self.assertEqual(len(dec_ok["logs"]), 1)


if __name__ == "__main__":
    unittest.main()
