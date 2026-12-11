#pragma once

#include <stdexcept>
#include <string>

namespace club_cms {


class CmsException : public std::runtime_error {
public:
    CmsException(int statusCode, std::string errorCode, const std::string& message)
        : std::runtime_error(message), statusCode_(statusCode), errorCode_(std::move(errorCode)) {}

    int statusCode() const noexcept { return statusCode_; }
    const std::string& errorCode() const noexcept { return errorCode_; }

private:
    int statusCode_;
    std::string errorCode_;
};

class ValidationException : public CmsException {
public:
    explicit ValidationException(const std::string& message)
        : CmsException(400, "VALIDATION_ERROR", message) {}
};

class UnauthorizedException : public CmsException {
public:
    explicit UnauthorizedException(const std::string& message)
        : CmsException(401, "UNAUTHORIZED", message) {}
};

class NotFoundException : public CmsException {
public:
    explicit NotFoundException(const std::string& message)
        : CmsException(404, "NOT_FOUND", message) {}
};

}  // namespace club_cms
