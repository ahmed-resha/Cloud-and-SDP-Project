#pragma once

#include "exceptions.hpp"
#include "mini_json.hpp"

#include <algorithm>
#include <cctype>
#include <memory>
#include <random>
#include <sstream>
#include <string>
#include <vector>

namespace club_cms {

namespace detail {

inline std::string trim(const std::string& s) {
    size_t start = 0;
    while (start < s.size() && std::isspace(static_cast<unsigned char>(s[start]))) ++start;
    size_t end = s.size();
    while (end > start && std::isspace(static_cast<unsigned char>(s[end - 1]))) --end;
    return s.substr(start, end - start);
}

inline std::string toLower(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) {
        return static_cast<char>(std::tolower(c));
    });
    return s;
}

inline std::string toUpper(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) {
        return static_cast<char>(std::toupper(c));
    });
    return s;
}

inline std::string generateHexId(size_t len = 12) {
    static thread_local std::mt19937_64 rng{std::random_device{}()};
    static constexpr char hexChars[] = "0123456789abcdef";
    std::string out;
    out.reserve(len);
    for (size_t i = 0; i < len; ++i) {
        out.push_back(hexChars[rng() % 16]);
    }
    return out;
}

inline std::string slugify(const std::string& title) {
    std::string out;
    bool prevDash = false;
    for (unsigned char ch : title) {
        if (std::isalnum(ch)) {
            out.push_back(static_cast<char>(std::tolower(ch)));
            prevDash = false;
        } else if (!prevDash && !out.empty()) {
            out.push_back('-');
            prevDash = true;
        }
    }
    while (!out.empty() && out.back() == '-') out.pop_back();
    if (out.empty()) out = "post";
    return out + "-" + generateHexId(6);
}

inline void validateSafeUrl(const std::string& rawUrl, const std::string& fieldName, bool allowRelative) {
    std::string url = trim(rawUrl);
    if (url.empty()) return;
    if (allowRelative &&
        (url.rfind("/images/", 0) == 0 || url.rfind("/media/", 0) == 0 || url.rfind("/local-media/", 0) == 0)) {
        return;
    }
    std::string lower = toLower(url);
    if (lower.rfind("https://", 0) == 0 || lower.rfind("http://", 0) == 0) {
        if (lower.size() > 8) return;
    }
    throw ValidationException("Field '" + fieldName + "' uses an invalid or unsafe URL scheme.");
}

inline std::string optStr(const mini_json::Object& obj, const std::string& key, const std::string& fallback = "") {
    auto it = obj.find(key);
    if (it == obj.end() || it->second.isNull()) return fallback;
    if (it->second.isString()) return it->second.asString();
    throw ValidationException("Field '" + key + "' must be a string.");
}

inline int64_t safeInt(const mini_json::Object& obj, const std::string& key, int64_t fallback) {
    auto it = obj.find(key);
    if (it == obj.end() || it->second.isNull()) return fallback;
    if (it->second.isInt()) return it->second.asInt();
    if (it->second.isString()) {
        std::string s = trim(it->second.asString());
        if (s.empty()) return fallback;
        try {
            size_t parsedLen = 0;
            int64_t val = std::stoll(s, &parsedLen);
            if (parsedLen == s.size()) return val;
        } catch (...) {
        }
    }
    throw ValidationException("Field '" + key + "' must be a valid integer.");
}

}  // namespace detail


class ContentItem {
public:
    std::string id;
    std::string contentType;
    std::string title;
    std::string slug;
    std::string bodyMarkdown;
    std::string coverImageUrl;
    std::string status = "DRAFT";
    bool featured = false;
    int64_t views = 0;
    std::string createdAt;
    std::string updatedAt;
    std::string publishedAt;
    std::string createdBy = "admin@novaclub.edu";

    virtual ~ContentItem() = default;

    void validateCommon() const {
        if (detail::trim(title).size() < 3) {
            throw ValidationException("Title must be at least 3 characters long.");
        }
        if (detail::trim(bodyMarkdown).size() < 10) {
            throw ValidationException("Body markdown must be at least 10 characters long.");
        }
        if (status != "DRAFT" && status != "PUBLISHED") {
            throw ValidationException("Status must be DRAFT or PUBLISHED.");
        }
        detail::validateSafeUrl(coverImageUrl, "cover_image_url", true);
    }

    virtual void validate() const = 0;
    virtual mini_json::Object typeMetadata() const = 0;
    virtual std::string searchableText() const = 0;

    mini_json::Object toJsonObject() const {
        mini_json::Object obj;
        obj["id"] = id;
        obj["content_type"] = contentType;
        obj["title"] = detail::trim(title);
        obj["slug"] = slug;
        obj["body_markdown"] = detail::trim(bodyMarkdown);
        obj["cover_image_url"] = detail::trim(coverImageUrl);
        obj["status"] = status;
        obj["featured"] = featured;
        obj["views"] = views;
        obj["created_at"] = createdAt;
        obj["updated_at"] = updatedAt;
        obj["published_at"] = publishedAt.empty() ? mini_json::Value(nullptr) : mini_json::Value(publishedAt);
        obj["created_by"] = createdBy;
        for (const auto& [k, v] : typeMetadata()) {
            obj[k] = v;
        }
        return obj;
    }
};


class NewsArticle final : public ContentItem {
public:
    std::string summary;
    std::string authorName = "Club Editorial";
    std::vector<std::string> tags;
    int64_t readingTimeMin = 3;

    void validate() const override {
        validateCommon();
        if (detail::trim(summary).size() < 10) {
            throw ValidationException("News articles require a summary of at least 10 characters.");
        }
        if (detail::trim(authorName).empty()) {
            throw ValidationException("News articles require an author_name.");
        }
        if (readingTimeMin < 1) {
            throw ValidationException("reading_time_min must be >= 1.");
        }
    }

    mini_json::Object typeMetadata() const override {
        mini_json::Array tagArr;
        for (const auto& t : tags) {
            std::string trimmed = detail::trim(t);
            if (!trimmed.empty()) tagArr.emplace_back(trimmed);
        }
        mini_json::Object meta;
        meta["summary"] = detail::trim(summary);
        meta["author_name"] = detail::trim(authorName);
        meta["tags"] = tagArr;
        meta["reading_time_min"] = readingTimeMin;
        return meta;
    }

    std::string searchableText() const override {
        std::string combined = title + " " + bodyMarkdown + " " + summary + " " + authorName;
        for (const auto& t : tags) combined += " " + t;
        return detail::toLower(combined);
    }
};


class Announcement final : public ContentItem {
public:
    std::string priority = "INFO";
    std::string expiresAt;
    bool isPinned = false;

    void validate() const override {
        validateCommon();
        if (priority != "INFO" && priority != "IMPORTANT" && priority != "URGENT") {
            throw ValidationException("Announcement priority must be INFO, IMPORTANT, or URGENT.");
        }
    }

    mini_json::Object typeMetadata() const override {
        mini_json::Object meta;
        meta["priority"] = priority;
        meta["expires_at"] = expiresAt.empty() ? mini_json::Value(nullptr) : mini_json::Value(expiresAt);
        meta["is_pinned"] = isPinned;
        return meta;
    }

    std::string searchableText() const override {
        return detail::toLower(title + " " + bodyMarkdown + " " + priority);
    }
};


class ClubEvent final : public ContentItem {
public:
    std::string eventDate;
    std::string location;
    int64_t capacity = 50;
    std::string registrationUrl;

    void validate() const override {
        validateCommon();
        if (detail::trim(eventDate).size() < 10 || detail::trim(eventDate)[0] == ':') {
            throw ValidationException("Events require a valid ISO-8601 event_date.");
        }
        if (detail::trim(location).empty()) {
            throw ValidationException("Events require a location.");
        }
        if (capacity < 1) {
            throw ValidationException("Event capacity must be >= 1.");
        }
        detail::validateSafeUrl(registrationUrl, "registration_url", false);
    }

    mini_json::Object typeMetadata() const override {
        mini_json::Object meta;
        meta["event_date"] = detail::trim(eventDate);
        meta["location"] = detail::trim(location);
        meta["capacity"] = capacity;
        meta["registration_url"] = detail::trim(registrationUrl);
        return meta;
    }

    std::string searchableText() const override {
        return detail::toLower(title + " " + bodyMarkdown + " " + location);
    }
};


class ContentFactory {
public:
    static std::unique_ptr<ContentItem> create(
        const std::string& contentType,
        const mini_json::Object& payload,
        const std::string& createdBy,
        const std::string& nowIso
    ) {
        std::string normType = detail::toLower(detail::trim(contentType));
        std::string title = detail::optStr(payload, "title");
        std::string rawSlug = detail::trim(detail::optStr(payload, "slug"));
        std::string slug = rawSlug.empty() ? detail::slugify(title) : rawSlug;
        std::string status = detail::toUpper(detail::optStr(payload, "status", "DRAFT"));
        std::string body = detail::optStr(payload, "body_markdown");
        std::string cover = detail::optStr(payload, "cover_image_url");
        bool featured = payload.count("featured") ? payload.at("featured").asBool(false) : false;
        int64_t views = detail::safeInt(payload, "views", 0);
        std::string id = detail::optStr(payload, "id");
        if (id.empty()) id = "cpp-" + detail::generateHexId(12);

        auto assignCommon = [&](ContentItem& item) {
            item.id = id;
            item.contentType = normType;
            item.title = title;
            item.slug = slug;
            item.bodyMarkdown = body;
            item.coverImageUrl = cover;
            item.status = status;
            item.featured = featured;
            item.views = views;
            item.createdAt = detail::optStr(payload, "created_at", nowIso);
            item.updatedAt = nowIso;
            item.publishedAt = (status == "PUBLISHED") ? detail::optStr(payload, "published_at", nowIso) : "";
            item.createdBy = createdBy;
        };

        std::unique_ptr<ContentItem> item;
        if (normType == "news") {
            auto article = std::make_unique<NewsArticle>();
            assignCommon(*article);
            article->summary = detail::optStr(payload, "summary");
            article->authorName = detail::optStr(payload, "author_name", "Club Editorial");
            if (payload.count("tags") && payload.at("tags").isArray()) {
                for (const auto& t : payload.at("tags").asArray()) {
                    article->tags.push_back(t.asString());
                }
            }
            article->readingTimeMin = detail::safeInt(payload, "reading_time_min", 3);
            item = std::move(article);
        } else if (normType == "announcement") {
            auto ann = std::make_unique<Announcement>();
            assignCommon(*ann);
            ann->priority = detail::toUpper(detail::optStr(payload, "priority", "INFO"));
            ann->expiresAt = detail::optStr(payload, "expires_at");
            ann->isPinned = payload.count("is_pinned") ? payload.at("is_pinned").asBool(false) : false;
            item = std::move(ann);
        } else if (normType == "event") {
            auto evt = std::make_unique<ClubEvent>();
            assignCommon(*evt);
            evt->eventDate = detail::optStr(payload, "event_date");
            evt->location = detail::optStr(payload, "location");
            evt->capacity = detail::safeInt(payload, "capacity", 50);
            evt->registrationUrl = detail::optStr(payload, "registration_url");
            item = std::move(evt);
        } else {
            throw ValidationException("Unsupported content_type '" + contentType + "'.");
        }

        item->validate();
        return item;
    }

    static std::unique_ptr<ContentItem> fromRecord(const mini_json::Object& record) {
        std::string ctype = detail::optStr(record, "content_type");
        std::string createdBy = detail::optStr(record, "created_by", "admin@novaclub.edu");
        std::string updatedAt = detail::optStr(record, "updated_at", "2026-12-01T00:00:00Z");
        return create(ctype, record, createdBy, updatedAt);
    }
};

}  // namespace club_cms
