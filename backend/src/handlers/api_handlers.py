"""Concrete RequestHandler endpoints composed via the Decorator Pattern."""

from __future__ import annotations

from collections.abc import Callable

from src.cpp_bridge import CppPatternsBridge
from src.patterns.decorator import ApiRequest, ApiResponse, RequestHandler
from src.patterns.singleton import AppConfig
from src.services.cms_service import CmsService


class HealthCheckHandler(RequestHandler):
    def handle(self, request: ApiRequest) -> ApiResponse:
        config = AppConfig.get_instance()
        return ApiResponse(
            status_code=200,
            body={
                "status": "ok",
                "service": "cloud-club-cms",
                "env": config.cms_env,
                "storage_mode": config.cms_storage_mode,
                "patterns_engine": "cpp17-native" if CppPatternsBridge.is_available() else "python-fallback",
            },
        )


class ListPublicContentHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        content_type = request.query_params.get("type", "all")
        sort_key = request.query_params.get("sort", "newest")
        query = request.query_params.get("q", "")
        items = self._service_factory().list_public_content(
            content_type=content_type,
            sort_key=sort_key,
            query=query,
        )
        return ApiResponse(status_code=200, body={"items": items, "count": len(items), "sort": sort_key})


class GetPublicContentHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        identifier = request.path_params.get("identifier", "")
        track_view = request.query_params.get("track_view", "true").lower() != "false"
        item = self._service_factory().get_public_item(identifier, track_view=track_view)
        return ApiResponse(status_code=200, body={"item": item})


class SubscribeHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        result = self._service_factory().subscribe_email(str(request.json_body["email"]))
        return ApiResponse(status_code=201, body=result)


class LocalLoginHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        result = self._service_factory().local_login(
            email=str(request.json_body["email"]),
            password=str(request.json_body["password"]),
        )
        return ApiResponse(status_code=200, body=result)


class AdminListDashboardHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        sort_key = request.query_params.get("sort", "newest")
        status_filter = request.query_params.get("status", "all")
        data = self._service_factory().list_admin_dashboard(sort_key=sort_key, status_filter=status_filter)
        return ApiResponse(status_code=200, body=data)


class AdminCreateContentHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        actor = str(request.auth_claims.get("email", "admin@cloudclub.edu"))
        result = self._service_factory().create_content(request.json_body, actor_email=actor)
        return ApiResponse(status_code=201, body=result)


class AdminUpdateContentHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        item_id = request.path_params.get("id", "")
        actor = str(request.auth_claims.get("email", "admin@cloudclub.edu"))
        result = self._service_factory().update_content(item_id, request.json_body, actor_email=actor)
        return ApiResponse(status_code=200, body=result)


class AdminDeleteContentHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        item_id = request.path_params.get("id", "")
        actor = str(request.auth_claims.get("email", "admin@cloudclub.edu"))
        result = self._service_factory().delete_content(item_id, actor_email=actor)
        return ApiResponse(status_code=200, body=result)


class AdminPresignUploadHandler(RequestHandler):
    def __init__(self, service_factory: Callable[[], CmsService]) -> None:
        self._service_factory = service_factory

    def handle(self, request: ApiRequest) -> ApiResponse:
        result = self._service_factory().create_presigned_upload(
            filename=str(request.json_body["filename"]),
            content_type=str(request.json_body["content_type"]),
        )
        return ApiResponse(status_code=200, body=result)
