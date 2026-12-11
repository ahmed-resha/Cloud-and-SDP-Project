#pragma once

#include "factory.hpp"
#include "mini_json.hpp"

#include <algorithm>
#include <memory>
#include <string>
#include <vector>

namespace club_cms {

struct ContentLifecycleEvent {
    std::string eventType;  // CREATED | UPDATED | PUBLISHED | UNPUBLISHED | DELETED
    mini_json::Object content;
    std::string actorEmail;
    std::string timestamp;
};

struct ObserverDispatchReport {
    mini_json::Object auditEntry;
    bool snsShouldNotify = false;
    std::string snsSubject;
    std::string snsMessage;
    bool cloudfrontShouldInvalidate = false;
    std::vector<std::string> cloudfrontPaths;
    std::string cloudwatchMetricName;
    std::string cloudwatchActionDimension;
};


class PublishObserver {
public:
    virtual ~PublishObserver() = default;
    virtual void update(const ContentLifecycleEvent& event) = 0;
};

class AuditLogObserver final : public PublishObserver {
public:
    explicit AuditLogObserver(std::shared_ptr<ObserverDispatchReport> report)
        : report_(std::move(report)) {}

    void update(const ContentLifecycleEvent& event) override {
        mini_json::Object entry;
        entry["audit_id"] = "aud-" + detail::generateHexId(12);
        entry["entity_type"] = "CONTENT";
        entry["action"] = event.eventType;
        entry["content_id"] = detail::optStr(event.content, "id");
        entry["content_title"] = detail::optStr(event.content, "title");
        entry["content_type"] = detail::optStr(event.content, "content_type");
        entry["actor_email"] = event.actorEmail;
        entry["timestamp"] = event.timestamp;
        report_->auditEntry = std::move(entry);
    }

private:
    std::shared_ptr<ObserverDispatchReport> report_;
};

class SnsSubscriberObserver final : public PublishObserver {
public:
    explicit SnsSubscriberObserver(std::shared_ptr<ObserverDispatchReport> report)
        : report_(std::move(report)) {}

    void update(const ContentLifecycleEvent& event) override {
        if (event.eventType != "PUBLISHED") return;
        std::string title = detail::optStr(event.content, "title", "New Club Update");
        std::string ctype = detail::toUpper(detail::optStr(event.content, "content_type", "news"));
        std::string slug = detail::optStr(event.content, "slug");
        std::string summary = detail::optStr(event.content, "summary");
        if (summary.empty()) {
            summary = detail::optStr(event.content, "body_markdown").substr(0, 180);
        }

        report_->snsShouldNotify = true;
        report_->snsSubject = ("[Nova Campus Club] New " + ctype + ": " + title).substr(0, 100);
        report_->snsMessage =
            "A new " + detail::toLower(ctype) + " is live on the Nova Campus Club portal:\n\n" +
            "Title: " + title + "\nPreview: " + summary + "\nLink path: /content/" + slug +
            "\nPublished by: " + event.actorEmail + "\n";
    }

private:
    std::shared_ptr<ObserverDispatchReport> report_;
};

class CloudFrontInvalidationObserver final : public PublishObserver {
public:
    explicit CloudFrontInvalidationObserver(std::shared_ptr<ObserverDispatchReport> report)
        : report_(std::move(report)) {}

    void update(const ContentLifecycleEvent& event) override {
        std::string status = detail::optStr(event.content, "status");
        bool publicChange = (event.eventType == "PUBLISHED" || event.eventType == "UNPUBLISHED" ||
                             event.eventType == "DELETED") ||
                            (event.eventType == "UPDATED" && status == "PUBLISHED");
        if (!publicChange) return;

        report_->cloudfrontShouldInvalidate = true;
        report_->cloudfrontPaths = {"/", "/index.html", "/media/*"};
    }

private:
    std::shared_ptr<ObserverDispatchReport> report_;
};

class CloudWatchMetricObserver final : public PublishObserver {
public:
    explicit CloudWatchMetricObserver(std::shared_ptr<ObserverDispatchReport> report)
        : report_(std::move(report)) {}

    void update(const ContentLifecycleEvent& event) override {
        report_->cloudwatchMetricName = "ContentLifecycleEvents";
        report_->cloudwatchActionDimension = event.eventType;
    }

private:
    std::shared_ptr<ObserverDispatchReport> report_;
};


class ContentEventPublisher {
public:
    void attach(const std::shared_ptr<PublishObserver>& observer) {
        if (std::find(observers_.begin(), observers_.end(), observer) == observers_.end()) {
            observers_.push_back(observer);
        }
    }

    void detach(const std::shared_ptr<PublishObserver>& observer) {
        observers_.erase(std::remove(observers_.begin(), observers_.end(), observer), observers_.end());
    }

    std::vector<std::string> notify(const ContentLifecycleEvent& event) const {
        std::vector<std::string> warnings;
        auto snapshot = observers_;
        for (const auto& observer : snapshot) {
            try {
                observer->update(event);
            } catch (const std::exception& exc) {
                warnings.push_back(std::string("Observer failed: ") + exc.what());
            }
        }
        return warnings;
    }

private:
    std::vector<std::shared_ptr<PublishObserver>> observers_;
};

}  // namespace club_cms
