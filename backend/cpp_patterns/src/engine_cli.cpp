#include "decorator.hpp"
#include "factory.hpp"
#include "observer.hpp"
#include "singleton.hpp"
#include "strategy.hpp"

#include <iostream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

using namespace club_cms;

namespace {

mini_json::Object makeErrorResponse(int statusCode, const std::string& code, const std::string& message) {
    mini_json::Object err;
    err["code"] = code;
    err["message"] = message;
    mini_json::Object out;
    out["ok"] = false;
    out["status_code"] = statusCode;
    out["error"] = err;
    return out;
}

class PassThroughHandler final : public RequestHandler {
public:
    ApiResponse handle(ApiRequest& request) override {
        mini_json::Object body;
        body["ok"] = true;
        body["actor"] = request.authClaims.count("email") ? request.authClaims.at("email") : "anonymous";
        body["json_body"] = request.jsonBody;
        return ApiResponse{200, body, {}};
    }
};

}  // namespace

int main() {
    std::ostringstream ss;
    ss << std::cin.rdbuf();
    std::string rawInput = ss.str();

    try {
        mini_json::Value rootVal = mini_json::parse(rawInput);
        if (!rootVal.isObject()) {
            std::cout << mini_json::stringify(
                mini_json::Value(makeErrorResponse(400, "VALIDATION_ERROR", "Input must be a JSON object.")));
            return 0;
        }
        const auto& req = rootVal.asObject();
        std::string action = detail::optStr(req, "action");

        if (action == "health") {
            const auto& cfg = AppConfig::getInstance();
            mini_json::Object out;
            out["ok"] = true;
            out["engine"] = "cpp17-native";
            out["cms_env"] = cfg.cmsEnv();
            std::cout << mini_json::stringify(mini_json::Value(out));
            return 0;
        }

        if (action == "factory_create") {
            std::string contentType = detail::optStr(req, "content_type");
            std::string createdBy = detail::optStr(req, "created_by", "admin@novaclub.edu");
            std::string nowIso = detail::optStr(req, "now_iso", "2026-12-01T00:00:00Z");
            const auto& payload = req.count("payload") ? req.at("payload").asObject() : mini_json::Object{};

            auto item = ContentFactory::create(contentType, payload, createdBy, nowIso);
            mini_json::Object out;
            out["ok"] = true;
            out["item"] = item->toJsonObject();
            std::cout << mini_json::stringify(mini_json::Value(out));
            return 0;
        }

        if (action == "strategy_sort") {
            std::string sortKey = detail::optStr(req, "sort_key", "newest");
            std::string nowIso = detail::optStr(req, "now_iso", "2026-12-01T00:00:00Z");
            const auto& rawItems = req.count("items") ? req.at("items").asArray() : mini_json::Array{};

            std::vector<std::shared_ptr<ContentItem>> items;
            items.reserve(rawItems.size());
            for (const auto& entry : rawItems) {
                items.push_back(std::shared_ptr<ContentItem>(ContentFactory::fromRecord(entry.asObject())));
            }

            ContentFeedService feedService(StrategyRegistry::get(sortKey));
            auto ranked = feedService.rank(items, nowIso);

            mini_json::Array outArr;
            outArr.reserve(ranked.size());
            for (const auto& item : ranked) {
                outArr.emplace_back(item->toJsonObject());
            }
            mini_json::Object out;
            out["ok"] = true;
            out["items"] = outArr;
            std::cout << mini_json::stringify(mini_json::Value(out));
            return 0;
        }

        if (action == "observer_dispatch") {
            ContentLifecycleEvent event{
                detail::optStr(req, "event_type", "UPDATED"),
                req.count("content") ? req.at("content").asObject() : mini_json::Object{},
                detail::optStr(req, "actor_email", "admin@novaclub.edu"),
                detail::optStr(req, "timestamp", "2026-12-01T00:00:00Z")};

            auto report = std::make_shared<ObserverDispatchReport>();
            ContentEventPublisher publisher;
            publisher.attach(std::make_shared<AuditLogObserver>(report));
            publisher.attach(std::make_shared<SnsSubscriberObserver>(report));
            publisher.attach(std::make_shared<CloudFrontInvalidationObserver>(report));
            publisher.attach(std::make_shared<CloudWatchMetricObserver>(report));
            auto warnings = publisher.notify(event);

            mini_json::Array cfPaths;
            for (const auto& p : report->cloudfrontPaths) cfPaths.emplace_back(p);
            mini_json::Array warnArr;
            for (const auto& w : warnings) warnArr.emplace_back(w);

            mini_json::Object out;
            out["ok"] = true;
            out["audit_entry"] = report->auditEntry;
            out["sns_should_notify"] = report->snsShouldNotify;
            out["sns_subject"] = report->snsSubject;
            out["sns_message"] = report->snsMessage;
            out["cloudfront_should_invalidate"] = report->cloudfrontShouldInvalidate;
            out["cloudfront_paths"] = cfPaths;
            out["cloudwatch_metric_name"] = report->cloudwatchMetricName;
            out["cloudwatch_action_dimension"] = report->cloudwatchActionDimension;
            out["warnings"] = warnArr;
            std::cout << mini_json::stringify(mini_json::Value(out));
            return 0;
        }

        if (action == "decorator_check") {
            ApiRequest apiReq;
            apiReq.method = detail::optStr(req, "method", "GET");
            apiReq.path = detail::optStr(req, "path", "/");
            apiReq.rawBody = detail::optStr(req, "raw_body");

            if (req.count("headers") && req.at("headers").isObject()) {
                for (const auto& [k, v] : req.at("headers").asObject()) {
                    apiReq.headers[k] = v.asString();
                }
            }
            if (req.count("auth_claims") && req.at("auth_claims").isObject()) {
                for (const auto& [k, v] : req.at("auth_claims").asObject()) {
                    apiReq.authClaims[k] = v.asString();
                }
            }

            std::vector<std::string> requiredFields;
            if (req.count("required_fields") && req.at("required_fields").isArray()) {
                for (const auto& f : req.at("required_fields").asArray()) {
                    requiredFields.push_back(f.asString());
                }
            }

            bool requireAuth = req.count("require_auth") ? req.at("require_auth").asBool(false) : false;

            std::unique_ptr<RequestHandler> chain = std::make_unique<PassThroughHandler>();
            if (!requiredFields.empty()) {
                chain = std::make_unique<SchemaValidationDecorator>(std::move(chain), requiredFields);
            }
            if (requireAuth) {
                chain = std::make_unique<CognitoAuthDecorator>(std::move(chain));
            }
            chain = std::make_unique<StructuredLoggingDecorator>(
                std::make_unique<ErrorBoundaryDecorator>(std::move(chain)));

            ApiResponse resp = chain->handle(apiReq);
            mini_json::Object out = resp.body;
            out["ok"] = (resp.statusCode >= 200 && resp.statusCode < 300);
            out["status_code"] = resp.statusCode;
            mini_json::Array logsArr;
            for (const auto& l : resp.logs) logsArr.emplace_back(l);
            out["logs"] = logsArr;
            std::cout << mini_json::stringify(mini_json::Value(out));
            return 0;
        }

        std::cout << mini_json::stringify(
            mini_json::Value(makeErrorResponse(400, "UNKNOWN_ACTION", "Unknown action: " + action)));
    } catch (const CmsException& err) {
        std::cout << mini_json::stringify(
            mini_json::Value(makeErrorResponse(err.statusCode(), err.errorCode(), err.what())));
    } catch (const std::exception& exc) {
        std::cout << mini_json::stringify(
            mini_json::Value(makeErrorResponse(500, "INTERNAL_ERROR", exc.what())));
    }
    return 0;
}
