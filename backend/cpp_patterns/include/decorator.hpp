#pragma once

#include "exceptions.hpp"
#include "factory.hpp"
#include "mini_json.hpp"
#include "singleton.hpp"

#include <chrono>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace club_cms {

struct ApiRequest {
    std::string method = "GET";
    std::string path = "/";
    std::map<std::string, std::string> headers;
    std::string rawBody;
    mini_json::Object jsonBody;
    std::map<std::string, std::string> authClaims;
};

struct ApiResponse {
    int statusCode = 200;
    mini_json::Object body;
    std::vector<std::string> logs;
};


class RequestHandler {
public:
    virtual ~RequestHandler() = default;
    virtual ApiResponse handle(ApiRequest& request) = 0;
};


class HandlerDecorator : public RequestHandler {
public:
    explicit HandlerDecorator(std::unique_ptr<RequestHandler> wrapped)
        : wrapped_(std::move(wrapped)) {}

    ApiResponse handle(ApiRequest& request) override {
        return wrapped_->handle(request);
    }

protected:
    std::unique_ptr<RequestHandler> wrapped_;
};


class StructuredLoggingDecorator final : public HandlerDecorator {
public:
    using HandlerDecorator::HandlerDecorator;

    ApiResponse handle(ApiRequest& request) override {
        auto start = std::chrono::steady_clock::now();
        ApiResponse response = wrapped_->handle(request);
        auto elapsedUs = std::chrono::duration_cast<std::chrono::microseconds>(
                             std::chrono::steady_clock::now() - start)
                             .count();
        double durationMs = static_cast<double>(elapsedUs) / 1000.0;
        mini_json::Object logObj;
        logObj["method"] = request.method;
        logObj["path"] = request.path;
        logObj["status"] = response.statusCode;
        logObj["duration_ms"] = durationMs;
        logObj["actor"] = request.authClaims.count("email") ? request.authClaims.at("email") : "anonymous";
        response.logs.push_back(mini_json::stringify(mini_json::Value(logObj)));
        return response;
    }
};

class ErrorBoundaryDecorator final : public HandlerDecorator {
public:
    using HandlerDecorator::HandlerDecorator;

    ApiResponse handle(ApiRequest& request) override {
        try {
            return wrapped_->handle(request);
        } catch (const CmsException& err) {
            mini_json::Object errDetail;
            errDetail["code"] = err.errorCode();
            errDetail["message"] = err.what();
            mini_json::Object body;
            body["error"] = errDetail;
            return ApiResponse{err.statusCode(), body, {}};
        } catch (const std::exception&) {
            mini_json::Object errDetail;
            errDetail["code"] = "INTERNAL_ERROR";
            errDetail["message"] = "An unexpected server error occurred.";
            mini_json::Object body;
            body["error"] = errDetail;
            return ApiResponse{500, body, {}};
        }
    }
};


class CognitoAuthDecorator final : public HandlerDecorator {
public:
    using HandlerDecorator::HandlerDecorator;

    ApiResponse handle(ApiRequest& request) override {
        if (request.authClaims.count("email") && !request.authClaims.at("email").empty()) {
            return wrapped_->handle(request);
        }
        const auto& cfg = AppConfig::getInstance();
        if (cfg.cmsEnv() == "local") {
            for (const auto& [k, v] : request.headers) {
                if (detail::toLower(k) == "authorization") {
                    std::string trimmed = detail::trim(v);
                    if (trimmed.rfind("Bearer ", 0) == 0) {
                        std::string token = detail::trim(trimmed.substr(7));
                        if (token == cfg.localAdminToken()) {
                            request.authClaims["email"] = cfg.localAdminEmail();
                            request.authClaims["mode"] = "local";
                            return wrapped_->handle(request);
                        }
                    }
                }
            }
        }
        throw UnauthorizedException("Valid Cognito admin JWT token is required.");
    }
};


class SchemaValidationDecorator final : public HandlerDecorator {
public:
    SchemaValidationDecorator(std::unique_ptr<RequestHandler> wrapped, std::vector<std::string> requiredFields)
        : HandlerDecorator(std::move(wrapped)), requiredFields_(std::move(requiredFields)) {}

    ApiResponse handle(ApiRequest& request) override {
        if (!request.rawBody.empty()) {
            mini_json::Value parsed = mini_json::parse(request.rawBody);
            if (!parsed.isObject()) {
                throw ValidationException("JSON request body must be an object.");
            }
            request.jsonBody = parsed.asObject();
        }
        for (const auto& field : requiredFields_) {
            auto it = request.jsonBody.find(field);
            if (it == request.jsonBody.end() || it->second.isNull() ||
                (it->second.isString() && detail::trim(it->second.asString()).empty())) {
                throw ValidationException("Missing required field: " + field + ".");
            }
        }
        return wrapped_->handle(request);
    }

private:
    std::vector<std::string> requiredFields_;
};

}  // namespace club_cms
