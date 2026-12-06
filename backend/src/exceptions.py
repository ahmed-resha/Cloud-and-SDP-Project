"""Domain and HTTP exception hierarchy for the CMS backend."""


class CmsError(Exception):
    """Base application error carrying an HTTP status code and machine-readable code."""

    status_code: int = 500
    error_code: str = "INTERNAL_ERROR"

    def __init__(self, message: str, status_code: int | None = None, error_code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code
        if error_code is not None:
            self.error_code = error_code


class ValidationError(CmsError):
    """Raised when incoming payload or domain entity validation fails."""

    status_code = 400
    error_code = "VALIDATION_ERROR"


class UnauthorizedError(CmsError):
    """Raised when an admin endpoint lacks valid Cognito/local credentials."""

    status_code = 401
    error_code = "UNAUTHORIZED"


class NotFoundError(CmsError):
    """Raised when the requested content item does not exist."""

    status_code = 404
    error_code = "NOT_FOUND"
