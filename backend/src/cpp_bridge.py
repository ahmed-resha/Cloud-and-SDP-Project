"""Hybrid bridge invoking the compiled C++17 GoF Design Patterns engine."""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from typing import Any

from src.exceptions import NotFoundError, UnauthorizedError, ValidationError


class CppPatternsBridge:
    """Invokes `cms_patterns_engine(.exe)` for Factory, Strategy, Observer, and Decorator logic."""

    _BIN_DIR = Path(__file__).resolve().parents[1] / "cpp_patterns" / "bin"

    @classmethod
    def binary_path(cls) -> Path | None:
        if os.getenv("DISABLE_CPP_ENGINE", "").lower() in {"1", "true", "yes"}:
            return None
        for name in ("cms_patterns_engine.exe", "cms_patterns_engine"):
            candidate = cls._BIN_DIR / name
            if candidate.is_file():
                return candidate
        return None

    @classmethod
    def is_available(cls) -> bool:
        return cls.binary_path() is not None

    @classmethod
    def invoke(cls, payload: dict[str, Any]) -> dict[str, Any]:
        exe = cls.binary_path()
        if exe is None:
            raise RuntimeError("C++17 patterns engine binary is not compiled.")

        proc = subprocess.run(
            [str(exe)],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            timeout=10,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"C++ patterns engine crashed ({proc.returncode}): {proc.stderr.strip()}")

        try:
            resp = json.loads(proc.stdout)
        except json.JSONDecodeError as exc:
            raise RuntimeError(f"Invalid JSON from C++ patterns engine: {proc.stdout}") from exc

        if not resp.get("ok", False):
            err = resp.get("error", {})
            status_code = int(resp.get("status_code", 400))
            msg = str(err.get("message", "C++ patterns engine validation failed."))
            if status_code == 401:
                raise UnauthorizedError(msg)
            if status_code == 404:
                raise NotFoundError(msg)
            if status_code == 400:
                raise ValidationError(msg)
            raise RuntimeError(msg)

        return resp

    @classmethod
    def factory_create(
        cls,
        content_type: str,
        payload: dict[str, Any],
        created_by: str,
        now_iso: str,
    ) -> dict[str, Any]:
        resp = cls.invoke(
            {
                "action": "factory_create",
                "content_type": content_type,
                "payload": payload,
                "created_by": created_by,
                "now_iso": now_iso,
            }
        )
        return dict(resp["item"])

    @classmethod
    def strategy_sort(cls, items: list[dict[str, Any]], sort_key: str, now_iso: str) -> list[dict[str, Any]]:
        resp = cls.invoke(
            {
                "action": "strategy_sort",
                "sort_key": sort_key,
                "now_iso": now_iso,
                "items": items,
            }
        )
        return list(resp["items"])

    @classmethod
    def observer_dispatch(
        cls,
        event_type: str,
        content: dict[str, Any],
        actor_email: str,
        timestamp: str,
    ) -> dict[str, Any]:
        return cls.invoke(
            {
                "action": "observer_dispatch",
                "event_type": event_type,
                "content": content,
                "actor_email": actor_email,
                "timestamp": timestamp,
            }
        )

    @classmethod
    def decorator_check(
        cls,
        method: str,
        path: str,
        headers: dict[str, str],
        raw_body: str,
        required_fields: list[str],
        require_auth: bool,
        auth_claims: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        return cls.invoke(
            {
                "action": "decorator_check",
                "method": method,
                "path": path,
                "headers": headers,
                "raw_body": raw_body,
                "required_fields": required_fields,
                "require_auth": require_auth,
                "auth_claims": auth_claims or {},
            }
        )
