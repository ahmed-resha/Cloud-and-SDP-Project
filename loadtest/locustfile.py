"""Locust scalability load test for SET 472 Cloud Computing verification.

Run headless against your deployed CloudFront URL:
    locust -f loadtest/locustfile.py --headless -u 50 -r 10 -t 2m --host https://<your-cloudfront-domain> --csv=loadtest/results
"""

from __future__ import annotations

import random
from locust import HttpUser, between, task

SORT_MODES = ["newest", "featured", "popular"]


class ClubVisitorUser(HttpUser):
    """Simulates realistic 60% / 25% / 15% campus traffic hitting CloudFront + Lambda APIs."""

    wait_time = between(0.5, 2.0)

    def on_start(self) -> None:
        self.slugs: list[str] = []
        with self.client.get("/api/content", name="Bootstrap /api/content", catch_response=True) as resp:
            if resp.status_code == 200 and "application/json" in resp.headers.get("Content-Type", ""):
                items = resp.json().get("items", [])
                self.slugs = [item["slug"] for item in items if item.get("slug")]
                resp.success()
            else:
                resp.failure(f"Bootstrap failed: {resp.status_code}")

    @task(12)
    def load_static_home_and_feed(self) -> None:
        self.client.get("/", name="CDN Static SPA /")
        sort_mode = random.choice(SORT_MODES)
        with self.client.get(
            f"/api/content?sort={sort_mode}",
            name="GET /api/content?sort=[mode]",
            catch_response=True,
        ) as resp:
            if resp.status_code == 200 and "items" in resp.json():
                resp.success()
            else:
                resp.failure(f"Unexpected feed response: {resp.status_code}")

    @task(5)
    def read_article_detail(self) -> None:
        if not self.slugs:
            return
        slug = random.choice(self.slugs)
        with self.client.get(
            f"/api/content/{slug}?track_view=false",
            name="GET /api/content/[slug]",
            catch_response=True,
        ) as resp:
            if resp.status_code == 200 and "item" in resp.json():
                resp.success()
            else:
                resp.failure(f"Detail lookup failed ({resp.status_code}) for slug={slug}")

    @task(3)
    def browse_upcoming_events(self) -> None:
        with self.client.get(
            "/api/content?type=event&sort=upcoming",
            name="GET /api/content?type=event",
            catch_response=True,
        ) as resp:
            if resp.status_code == 200 and "items" in resp.json():
                resp.success()
            else:
                resp.failure(f"Events query failed: {resp.status_code}")
