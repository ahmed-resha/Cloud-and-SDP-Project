"""AWS Lambda HTTP API v2 entrypoint wiring outer StructuredLogging + ErrorBoundary Decorator chains."""

from __future__ import annotations

import base64
import sys
from pathlib import Path
from typing import Any
from urllib.parse import unquote

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from src.handlers.api_handlers import (
    AdminCreateContentHandler,
    AdminDeleteContentHandler,
    AdminListDashboardHandler,
    AdminPresignUploadHandler,
    AdminUpdateContentHandler,
    GetPublicContentHandler,
    HealthCheckHandler,
    ListPublicContentHandler,
    LocalLoginHandler,
    SubscribeHandler,
)
from src.patterns.decorator import (
    ApiRequest,
    ApiResponse,
    CognitoAuthDecorator,
    ErrorBoundaryDecorator,
    RequestHandler,
    SchemaValidationDecorator,
    StructuredLoggingDecorator,
    build_cors_headers,
)
from src.patterns.singleton import AppConfig
from src.services.cms_service import CmsService

_CACHED_SERVICE: tuple[int, CmsService] | None = None


def _service_factory() -> CmsService:
    """Reuse CmsService per active AppConfig singleton instance across warm requests."""
    global _CACHED_SERVICE
    cfg = AppConfig.get_instance()
    cfg_id = id(cfg)
    if _CACHED_SERVICE is None or _CACHED_SERVICE[0] != cfg_id:
        _CACHED_SERVICE = (cfg_id, CmsService(config=cfg))
    return _CACHED_SERVICE[1]


def _wrap_public(handler: RequestHandler, required_fields: list[str] | None = None) -> RequestHandler:
    inner = SchemaValidationDecorator(handler, required_fields) if required_fields is not None else handler
    return StructuredLoggingDecorator(ErrorBoundaryDecorator(inner))


def _wrap_admin(handler: RequestHandler, required_fields: list[str] | None = None) -> RequestHandler:
    inner: RequestHandler = handler
    if required_fields is not None:
        inner = SchemaValidationDecorator(inner, required_fields)
    authed = CognitoAuthDecorator(inner)
    return StructuredLoggingDecorator(ErrorBoundaryDecorator(authed))


_ROUTES: list[tuple[str, str, RequestHandler]] = [
    ("GET", "/api/health", _wrap_public(HealthCheckHandler())),
    ("GET", "/api/content", _wrap_public(ListPublicContentHandler(_service_factory))),
    ("GET", "/api/content/{identifier}", _wrap_public(GetPublicContentHandler(_service_factory))),
    ("POST", "/api/subscribe", _wrap_public(SubscribeHandler(_service_factory), ["email"])),
    ("POST", "/api/auth/local-login", _wrap_public(LocalLoginHandler(_service_factory), ["email", "password"])),
    ("GET", "/api/admin/content", _wrap_admin(AdminListDashboardHandler(_service_factory))),
    (
        "POST",
        "/api/admin/content",
        _wrap_admin(AdminCreateContentHandler(_service_factory), ["content_type", "title", "body_markdown"]),
    ),
    ("PUT", "/api/admin/content/{id}", _wrap_admin(AdminUpdateContentHandler(_service_factory), [])),
    ("DELETE", "/api/admin/content/{id}", _wrap_admin(AdminDeleteContentHandler(_service_factory))),
    (
        "POST",
        "/api/admin/uploads/presign",
        _wrap_admin(AdminPresignUploadHandler(_service_factory), ["filename", "content_type"]),
    ),
]


def _match_route(method: str, path: str) -> tuple[RequestHandler | None, dict[str, str]]:
    clean_path = path.rstrip("/") or "/"
    for route_method, template, handler in _ROUTES:
        if route_method != method:
            continue
        template_parts = template.strip("/").split("/")
        path_parts = clean_path.strip("/").split("/")
        if len(template_parts) != len(path_parts):
            continue
        params: dict[str, str] = {}
        matched = True
        for t_part, p_part in zip(template_parts, path_parts):
            if t_part.startswith("{") and t_part.endswith("}"):
                params[t_part[1:-1]] = unquote(p_part)
            elif t_part != p_part:
                matched = False
                break
        if matched:
            return handler, params
    return None, {}


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """AWS API Gateway HTTP API v2 Lambda entrypoint."""
    http_info = event.get("requestContext", {}).get("http", {})
    method = str(http_info.get("method") or event.get("httpMethod") or "GET").upper()
    path = str(event.get("rawPath") or http_info.get("path") or event.get("path") or "/")

    if method == "OPTIONS":
        return {"statusCode": 204, "headers": build_cors_headers(), "body": ""}

    raw_body = event.get("body") or ""
    if event.get("isBase64Encoded") and raw_body:
        try:
            raw_body = base64.b64decode(raw_body).decode("utf-8")
        except (ValueError, UnicodeDecodeError):
            return ApiResponse(
                status_code=400,
                body={"error": {"code": "INVALID_BODY", "message": "Invalid base64 UTF-8 request body."}},
            ).to_lambda_dict()

    handler, path_params = _match_route(method, path)
    if handler is None:
        return ApiResponse(
            status_code=404,
            body={"error": {"code": "ROUTE_NOT_FOUND", "message": f"No route for {method} {path}"}},
        ).to_lambda_dict()

    request = ApiRequest(
        method=method,
        path=path,
        path_params=path_params,
        query_params=dict(event.get("queryStringParameters") or {}),
        headers=dict(event.get("headers") or {}),
        raw_body=raw_body,
        request_context=dict(event.get("requestContext") or {}),
    )
    response = handler.handle(request)
    return response.to_lambda_dict()
