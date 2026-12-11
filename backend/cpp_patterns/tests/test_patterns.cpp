#include "decorator.hpp"
#include "factory.hpp"
#include "observer.hpp"
#include "singleton.hpp"
#include "strategy.hpp"

#include <cassert>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

using namespace club_cms;

void testSingleton() {
    AppConfig::resetForTesting();
    AppConfig& a = AppConfig::getInstance();
    AppConfig& b = AppConfig::getInstance();
    assert(&a == &b);
    a.setCmsEnv("prod");
    assert(b.cmsEnv() == "prod");
    AppConfig::resetForTesting();
    std::cout << "[PASS] Singleton Pattern (AppConfig identity & reset)\n";
}

void testFactory() {
    mini_json::Object newsPayload;
    newsPayload["title"] = "Hackathon Champions";
    newsPayload["summary"] = "Club team sweeps 1st place at national competition.";
    newsPayload["body_markdown"] = "Full story covering teamwork and design.";
    newsPayload["cover_image_url"] = "/images/news-hackathon-win.jpg";
    newsPayload["tags"] = mini_json::Array{"Hackathon", "Campus"};

    auto item = ContentFactory::create("news", newsPayload, "admin@novaclub.edu", "2026-12-01T10:00:00Z");
    auto* article = dynamic_cast<NewsArticle*>(item.get());
    assert(article != nullptr);
    assert(article->tags.size() == 2);

    bool threwInvalidType = false;
    try {
        ContentFactory::create("podcast", newsPayload, "admin@novaclub.edu", "2026-12-01T10:00:00Z");
    } catch (const ValidationException&) {
        threwInvalidType = true;
    }
    assert(threwInvalidType);

    bool threwXssUrl = false;
    try {
        mini_json::Object badEvt;
        badEvt["title"] = "Unsafe Event";
        badEvt["body_markdown"] = "Testing URL scheme validation.";
        badEvt["event_date"] = "2027-04-10T15:00:00Z";
        badEvt["location"] = "Lab 302";
        badEvt["registration_url"] = "javascript:alert(1)";
        ContentFactory::create("event", badEvt, "admin@novaclub.edu", "2026-12-01T10:00:00Z");
    } catch (const ValidationException&) {
        threwXssUrl = true;
    }
    assert(threwXssUrl);

    std::cout << "[PASS] Factory Pattern (Polymorphic creation, validation & XSS URL guard)\n";
}

void testStrategy() {
    const std::string nowIso = "2026-12-01T12:00:00Z";

    mini_json::Object p1;
    p1["id"] = "news-old-popular";
    p1["content_type"] = "news";
    p1["title"] = "Popular Story";
    p1["summary"] = "High traffic post across campus.";
    p1["body_markdown"] = "Detailed walkthrough body.";
    p1["status"] = "PUBLISHED";
    p1["published_at"] = "2026-10-01T10:00:00Z";
    p1["views"] = 500;

    mini_json::Object p2;
    p2["id"] = "ann-active-urgent";
    p2["content_type"] = "announcement";
    p2["title"] = "Urgent Fellowship";
    p2["body_markdown"] = "Applications close this Friday!";
    p2["status"] = "PUBLISHED";
    p2["published_at"] = "2026-11-10T10:00:00Z";
    p2["priority"] = "URGENT";
    p2["is_pinned"] = true;
    p2["expires_at"] = "2028-01-01T00:00:00Z";
    p2["views"] = 90;

    mini_json::Object p3;
    p3["id"] = "evt-soon";
    p3["content_type"] = "event";
    p3["title"] = "Demo Night";
    p3["body_markdown"] = "Live student demos in amphitheater.";
    p3["status"] = "PUBLISHED";
    p3["published_at"] = "2026-11-28T10:00:00Z";
    p3["event_date"] = "2027-02-01T17:00:00Z";
    p3["location"] = "Hall A";
    p3["views"] = 45;

    std::vector<std::shared_ptr<ContentItem>> items{
        std::shared_ptr<ContentItem>(ContentFactory::fromRecord(p1)),
        std::shared_ptr<ContentItem>(ContentFactory::fromRecord(p2)),
        std::shared_ptr<ContentItem>(ContentFactory::fromRecord(p3)),
    };

    ContentFeedService feed(StrategyRegistry::get("newest"));
    assert(feed.rank(items, nowIso)[0]->id == "evt-soon");

    feed.setStrategy(StrategyRegistry::get("featured"));
    assert(feed.rank(items, nowIso)[0]->id == "ann-active-urgent");

    feed.setStrategy(StrategyRegistry::get("popular"));
    assert(feed.rank(items, nowIso)[0]->id == "news-old-popular");

    feed.setStrategy(StrategyRegistry::get("upcoming"));
    assert(feed.rank(items, nowIso)[0]->id == "evt-soon");

    std::cout << "[PASS] Strategy Pattern (Newest, Featured, Popular, Upcoming)\n";
}

void testObserver() {
    class FailingObserver final : public PublishObserver {
    public:
        void update(const ContentLifecycleEvent&) override {
            throw std::runtime_error("Transient SNS error");
        }
    };

    auto report = std::make_shared<ObserverDispatchReport>();
    ContentEventPublisher publisher;
    publisher.attach(std::make_shared<FailingObserver>());
    publisher.attach(std::make_shared<AuditLogObserver>(report));
    publisher.attach(std::make_shared<SnsSubscriberObserver>(report));
    publisher.attach(std::make_shared<CloudFrontInvalidationObserver>(report));
    publisher.attach(std::make_shared<CloudWatchMetricObserver>(report));

    mini_json::Object content;
    content["id"] = "evt-100";
    content["content_type"] = "event";
    content["title"] = "Spring Expo";
    content["slug"] = "spring-expo";
    content["status"] = "PUBLISHED";

    auto warnings = publisher.notify({"PUBLISHED", content, "maya@novaclub.edu", "2026-12-01T12:00:00Z"});
    assert(warnings.size() == 1);
    assert(report->snsShouldNotify == true);
    assert(report->cloudfrontShouldInvalidate == true);
    assert(report->auditEntry.at("action").asString() == "PUBLISHED");
    assert(report->cloudwatchActionDimension == "PUBLISHED");

    std::cout << "[PASS] Observer Pattern (Fan-out & Fault Isolation)\n";
}

void testDecorator() {
    class EchoHandler final : public RequestHandler {
    public:
        ApiResponse handle(ApiRequest& request) override {
            mini_json::Object body;
            body["actor"] = request.authClaims["email"];
            body["title"] = request.jsonBody["title"];
            return ApiResponse{200, body, {}};
        }
    };

    AppConfig::resetForTesting();
    auto pipeline = std::make_unique<StructuredLoggingDecorator>(
        std::make_unique<ErrorBoundaryDecorator>(
            std::make_unique<CognitoAuthDecorator>(
                std::make_unique<SchemaValidationDecorator>(
                    std::make_unique<EchoHandler>(), std::vector<std::string>{"title"}))));

    ApiRequest unauthReq{"POST", "/api/admin/content", {}, R"({"title":"Hi"})", {}, {}};
    ApiResponse unauthResp = pipeline->handle(unauthReq);
    assert(unauthResp.statusCode == 401);
    assert(unauthResp.logs.size() == 1);

    ApiRequest validReq{
        "POST",
        "/api/admin/content",
        {{"Authorization", "Bearer dev-admin-token"}},
        R"({"title":"C++ Patterns"})",
        {},
        {}};
    ApiResponse validResp = pipeline->handle(validReq);
    assert(validResp.statusCode == 200);
    assert(validResp.body.at("actor").asString() == "admin@novaclub.edu");
    assert(validResp.body.at("title").asString() == "C++ Patterns");

    std::cout << "[PASS] Decorator Pattern (Logging, ErrorBoundary, Auth, SchemaValidation)\n";
}

int main() {
    testSingleton();
    testFactory();
    testStrategy();
    testObserver();
    testDecorator();
    std::cout << "ALL 5 C++17 DESIGN PATTERN SUITES PASSED!\n";
    return 0;
}
