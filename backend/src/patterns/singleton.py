"""Singleton Pattern: Thread-safe configuration, HMAC local token helpers, and warm boto3 client pooling."""

from __future__ import annotations

import hashlib
import hmac
import os
import threading
import time
from pathlib import Path
from typing import Any


class AppConfig:
    """Thread-safe Singleton holding environment configuration for local and AWS modes."""

    _instance: AppConfig | None = None
    _lock = threading.Lock()

    def __init__(self) -> None:
        base_dir = Path(__file__).resolve().parents[2]
        default_data_path = str(base_dir / "data" / "seed_data.json")
        self.cms_env: str = os.getenv("CMS_ENV", "local").lower()
        self.cms_storage_mode: str = os.getenv("CMS_STORAGE_MODE", "local").lower()
        self.aws_region: str = os.getenv("AWS_REGION", "us-east-1")
        self.content_table_name: str = os.getenv("CONTENT_TABLE_NAME", "ClubContentTable")
        self.audit_table_name: str = os.getenv("AUDIT_TABLE_NAME", "ClubAuditTable")
        self.media_bucket_name: str = os.getenv("MEDIA_BUCKET_NAME", "")
        self.sns_topic_arn: str = os.getenv("SNS_TOPIC_ARN", "")
        self.cloudfront_distribution_id: str = os.getenv("CLOUDFRONT_DISTRIBUTION_ID", "")
        self.cloudfront_ssm_param: str = os.getenv("CLOUDFRONT_SSM_PARAM", "")
        self.cognito_user_pool_id: str = os.getenv("COGNITO_USER_POOL_ID", "")
        self.local_data_path: str = os.getenv("LOCAL_DATA_PATH", default_data_path)
        self.local_admin_token: str = os.getenv("LOCAL_ADMIN_TOKEN", "dev-admin-token")
        self.local_token_secret: str = os.getenv("LOCAL_TOKEN_SECRET", "nova-club-local-hmac-key-2027")
        self.local_admin_email: str = os.getenv("LOCAL_ADMIN_EMAIL", "admin@novaclub.edu")
        self.local_admin_password: str = os.getenv("LOCAL_ADMIN_PASSWORD", "Admin123!")
        self.cors_allow_origin: str = os.getenv("CORS_ALLOW_ORIGIN", "*")

    @classmethod
    def get_instance(cls) -> AppConfig:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    @classmethod
    def reset_for_testing(cls) -> None:
        with cls._lock:
            cls._instance = None


def create_local_admin_token(email: str, secret: str, ttl_seconds: int = 28800) -> dict[str, Any]:
    """Create an HMAC-SHA256 signed local admin token with explicit expiration timestamp."""
    cleaned_email = email.strip().lower()
    expires_at = int(time.time()) + ttl_seconds
    payload = f"{cleaned_email}:{expires_at}"
    signature = hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return {
        "token": f"local-admin:{cleaned_email}:{expires_at}:{signature}",
        "expires_at": expires_at,
    }


def verify_local_admin_token(token: str, config: AppConfig) -> dict[str, Any] | None:
    """Verify either the static local dev token or an HMAC-signed unexpired local-admin token."""
    if config.cms_env != "local" or not token:
        return None

    if hmac.compare_digest(token, config.local_admin_token):
        return {"email": config.local_admin_email, "mode": "local"}

    parts = token.split(":")
    if len(parts) == 4 and parts[0] == "local-admin":
        _, email, exp_str, signature = parts
        if not email:
            return None
        try:
            exp_ts = int(exp_str)
        except ValueError:
            return None
        if exp_ts <= int(time.time()):
            return None
        payload = f"{email}:{exp_ts}"
        expected = hmac.new(
            config.local_token_secret.encode("utf-8"),
            payload.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if hmac.compare_digest(signature, expected):
            return {"email": email, "mode": "local", "exp": exp_ts}
    return None


class CloudClientManager:
    """Thread-safe Singleton caching boto3 clients across warm AWS Lambda invocations."""

    _instance: CloudClientManager | None = None
    _lock = threading.Lock()

    def __init__(self) -> None:
        self._clients: dict[str, Any] = {}
        self._client_lock = threading.Lock()

    @classmethod
    def get_instance(cls) -> CloudClientManager:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    @classmethod
    def reset_for_testing(cls) -> None:
        with cls._lock:
            cls._instance = None

    def override_client(self, service_key: str, client: Any) -> None:
        """Inject a mock/fake client during unit testing."""
        with self._client_lock:
            self._clients[service_key] = client

    def _get_or_create(self, service_key: str, builder: Any) -> Any:
        if service_key not in self._clients:
            with self._client_lock:
                if service_key not in self._clients:
                    self._clients[service_key] = builder()
        return self._clients[service_key]

    @staticmethod
    def _import_boto3() -> Any:
        import boto3  # Lazy import so local offline mode needs zero third-party deps

        return boto3

    def dynamodb_resource(self) -> Any:
        config = AppConfig.get_instance()
        return self._get_or_create(
            "dynamodb_resource",
            lambda: self._import_boto3().resource("dynamodb", region_name=config.aws_region),
        )

    def s3_client(self) -> Any:
        config = AppConfig.get_instance()

        def _build_s3() -> Any:
            from botocore.config import Config

            return self._import_boto3().client(
                "s3",
                region_name=config.aws_region,
                endpoint_url=f"https://s3.{config.aws_region}.amazonaws.com",
                config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
            )

        return self._get_or_create("s3", _build_s3)

    def sns_client(self) -> Any:
        config = AppConfig.get_instance()
        return self._get_or_create(
            "sns",
            lambda: self._import_boto3().client("sns", region_name=config.aws_region),
        )

    def cloudfront_client(self) -> Any:
        config = AppConfig.get_instance()
        return self._get_or_create(
            "cloudfront",
            lambda: self._import_boto3().client("cloudfront", region_name=config.aws_region),
        )

    def cloudwatch_client(self) -> Any:
        config = AppConfig.get_instance()
        return self._get_or_create(
            "cloudwatch",
            lambda: self._import_boto3().client("cloudwatch", region_name=config.aws_region),
        )

    def ssm_client(self) -> Any:
        config = AppConfig.get_instance()
        return self._get_or_create(
            "ssm",
            lambda: self._import_boto3().client("ssm", region_name=config.aws_region),
        )
