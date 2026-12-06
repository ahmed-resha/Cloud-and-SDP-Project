"""Decorator Pattern: Composable GoF middleware wrappers around RequestHandler."""

from __future__ import annotations

import json
import logging
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from src.exceptions import CmsError, UnauthorizedError, ValidationError
from src.patterns.singleton import AppConfig, verify_local_admin_token

logger = logging.getLogger("cloud_club_cms.api")


def build_cors_headers() -> dict[str, str]:
    config = AppConfig.get_instance()
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": config.cors_allow_origin,
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    }


@dataclass
class ApiRequest:
    """Normalized HTTP request passed through the Decorator pipeline."""

    method: str
    path: str
    path_params: dict[str, str] = field(default_factory=dict)
    query_params: dict[str, str] = field(default_factory=dict)
    headers: dict[str, str] = field(default_factory=dict)
    raw_body: str = ""
    json_body: dict[str, Any] = field(default_factory=dict)
    auth_claims: dict[str, Any] = field(default_factory=dict)
    request_context: dict[str, Any] = field(default_factory=dict)


@dataclass
class ApiResponse:
    """Normalized HTTP response convertible to API Gateway HTTP API v2 format."""

    status_code: int
    body: dict[str, Any]
    headers: dict[str, str] = field(default_factory=dict)

    def to_lambda_dict(self) -> dict[str, Any]:
        merged_headers = build_cors_headers()
        merged_headers.update(self.headers)
        return {
            "statusCode": self.status_code,
            "headers": merged_headers,
            "body": json.dumps(self.body),
        }


class RequestHandler(ABC):
    """Component interface for all HTTP endpoint handlers and decorators."""

    @abstractmethod
    def handle(self, request: ApiRequest) -> ApiResponse:
        """Process an ApiRequest and return an ApiResponse."""


class HandlerDecorator(RequestHandler, ABC):
    """Base Decorator holding a wrapped RequestHandler component."""

    def __init__(self, wrapped: RequestHandler) -> None:
        self._wrapped = wrapped

    def handle(self, request: ApiRequest) -> ApiResponse:
        return self._wrapped.handle(request)


class ErrorBoundaryDecorator(HandlerDecorator):
    """Converts CmsError and unexpected exceptions into safe JSON error responses."""

    def handle(self, request: ApiRequest) -> ApiResponse:
        try:
            return self._wrapped.handle(request)
        except CmsError as err:
            return ApiResponse(
                status_code=err.status_code,
                body={"error": {"code": err.error_code, "message": err.message}},
            )
        except Exception:
            logger.exception("Unhandled error while serving %s %s", request.method, request.path)
            return ApiResponse(
                status_code=500,
                body={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected server error occurred."}},
            )


class StructuredLoggingDecorator(HandlerDecorator):
    """Logs HTTP method, path, status, and duration in JSON for CloudWatch Logs Insights."""

    def handle(self, request: ApiRequest) -> ApiResponse:
        start = time.perf_counter()
        response = self._wrapped.handle(request)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            json.dumps(
                {
                    "method": request.method,
                    "path": request.path,
                    "status": response.status_code,
                    "duration_ms": elapsed_ms,
                    "actor": request.auth_claims.get("email", "anonymous"),
                }
            )
        )
        return response


class CognitoAuthDecorator(HandlerDecorator):
    """Verifies API Gateway Cognito JWT claims in AWS or HMAC-signed tokens in local mode."""

    def handle(self, request: ApiRequest) -> ApiResponse:
        jwt_claims = (
            request.request_context.get("authorizer", {})
            .get("jwt", {})
            .get("claims", {})
        )
        if jwt_claims:
            request.auth_claims = dict(jwt_claims)
            return self._wrapped.handle(request)

        config = AppConfig.get_instance()
        if config.cms_env == "local":
            auth_header = ""
            for key, value in request.headers.items():
                if key.lower() == "authorization":
                    auth_header = value.strip()
                    break

            if auth_header.startswith("Bearer "):
                token = auth_header.removeprefix("Bearer ").strip()
                claims = verify_local_admin_token(token, config)
                if claims is not None:
                    request.auth_claims = claims
                    return self._wrapped.handle(request)

        raise UnauthorizedError("Valid Cognito admin JWT token is required.")


class SchemaValidationDecorator(HandlerDecorator):
    """Parses JSON body and validates required non-empty fields before handler execution."""

    def __init__(self, wrapped: RequestHandler, required_fields: list[str] | None = None) -> None:
        super().__init__(wrapped)
        self._required_fields = required_fields or []

    def handle(self, request: ApiRequest) -> ApiResponse:
        if request.raw_body:
            try:
                parsed = json.loads(request.raw_body)
            except json.JSONDecodeError as exc:
                raise ValidationError(f"Malformed JSON request body: {exc.msg}") from exc
            if not isinstance(parsed, dict):
                raise ValidationError("JSON request body must be an object.")
            request.json_body = parsed
        elif not request.json_body:
            request.json_body = {}

        missing = [
            field
            for field in self._required_fields
            if request.json_body.get(field) is None
            or (isinstance(request.json_body.get(field), str) and not request.json_body[field].strip())
        ]
        if missing:
            raise ValidationError(f"Missing required field(s): {', '.join(missing)}.")

        return self._wrapped.handle(request)
