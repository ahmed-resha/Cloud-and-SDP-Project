#pragma once

#include "exceptions.hpp"
#include "factory.hpp"

#include <algorithm>
#include <memory>
#include <string>
#include <tuple>
#include <vector>

namespace club_cms {

namespace strategy_detail {

inline const std::string& recencyKey(const ContentItem& item) {
    return item.publishedAt.empty() ? item.createdAt : item.publishedAt;
}

}  // namespace strategy_detail

class FeedSortStrategy {
public:
    virtual ~FeedSortStrategy() = default;
    virtual std::vector<std::shared_ptr<ContentItem>> sort(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& nowIso
    ) const = 0;
};

class NewestFirstStrategy final : public FeedSortStrategy {
public:
    std::vector<std::shared_ptr<ContentItem>> sort(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& /*nowIso*/
    ) const override {
        auto result = items;
        std::sort(result.begin(), result.end(), [](const auto& a, const auto& b) {
            return strategy_detail::recencyKey(*a) > strategy_detail::recencyKey(*b);
        });
        return result;
    }
};

class FeaturedPriorityStrategy final : public FeedSortStrategy {
public:
    std::vector<std::shared_ptr<ContentItem>> sort(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& nowIso
    ) const override {
        auto priorityWeight = [](const std::string& prio) {
            if (prio == "URGENT") return 3;
            if (prio == "IMPORTANT") return 2;
            if (prio == "INFO") return 1;
            return 0;
        };

        auto score = [&](const ContentItem& item) {
            int pinned = 0;
            int urgent = 0;
            if (const auto* ann = dynamic_cast<const Announcement*>(&item)) {
                bool active = ann->expiresAt.empty() || ann->expiresAt >= nowIso;
                if (active) {
                    pinned = ann->isPinned ? 1 : 0;
                    urgent = priorityWeight(ann->priority);
                }
            }
            int feat = item.featured ? 1 : 0;
            return std::make_tuple(pinned, urgent, feat, strategy_detail::recencyKey(item));
        };

        auto result = items;
        std::sort(result.begin(), result.end(), [&](const auto& a, const auto& b) {
            return score(*a) > score(*b);
        });
        return result;
    }
};

class UpcomingEventStrategy final : public FeedSortStrategy {
public:
    std::vector<std::shared_ptr<ContentItem>> sort(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& nowIso
    ) const override {
        std::vector<std::shared_ptr<ContentItem>> upcoming;
        std::vector<std::shared_ptr<ContentItem>> past;
        std::vector<std::shared_ptr<ContentItem>> others;

        for (const auto& item : items) {
            if (const auto* evt = dynamic_cast<const ClubEvent*>(item.get())) {
                if (evt->eventDate >= nowIso) {
                    upcoming.push_back(item);
                } else {
                    past.push_back(item);
                }
            } else {
                others.push_back(item);
            }
        }

        std::sort(upcoming.begin(), upcoming.end(), [](const auto& a, const auto& b) {
            return static_cast<const ClubEvent*>(a.get())->eventDate <
                   static_cast<const ClubEvent*>(b.get())->eventDate;
        });
        std::sort(past.begin(), past.end(), [](const auto& a, const auto& b) {
            return static_cast<const ClubEvent*>(a.get())->eventDate >
                   static_cast<const ClubEvent*>(b.get())->eventDate;
        });
        std::sort(others.begin(), others.end(), [](const auto& a, const auto& b) {
            return strategy_detail::recencyKey(*a) > strategy_detail::recencyKey(*b);
        });

        upcoming.insert(upcoming.end(), others.begin(), others.end());
        upcoming.insert(upcoming.end(), past.begin(), past.end());
        return upcoming;
    }
};

class PopularViewsStrategy final : public FeedSortStrategy {
public:
    std::vector<std::shared_ptr<ContentItem>> sort(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& 
    ) const override {
        auto result = items;
        std::sort(result.begin(), result.end(), [](const auto& a, const auto& b) {
            return std::make_tuple(a->views, strategy_detail::recencyKey(*a)) >
                   std::make_tuple(b->views, strategy_detail::recencyKey(*b));
        });
        return result;
    }
};

class StrategyRegistry {
public:
    static std::unique_ptr<FeedSortStrategy> get(const std::string& sortKey) {
        std::string key = detail::toLower(detail::trim(sortKey.empty() ? "newest" : sortKey));
        if (key == "newest") return std::make_unique<NewestFirstStrategy>();
        if (key == "featured") return std::make_unique<FeaturedPriorityStrategy>();
        if (key == "upcoming") return std::make_unique<UpcomingEventStrategy>();
        if (key == "popular") return std::make_unique<PopularViewsStrategy>();
        throw ValidationException("Invalid sort strategy '" + sortKey + "'.");
    }
};


class ContentFeedService {
public:
    explicit ContentFeedService(std::unique_ptr<FeedSortStrategy> strategy = nullptr)
        : strategy_(strategy ? std::move(strategy) : std::make_unique<NewestFirstStrategy>()) {}

    void setStrategy(std::unique_ptr<FeedSortStrategy> strategy) {
        if (strategy) strategy_ = std::move(strategy);
    }

    std::vector<std::shared_ptr<ContentItem>> rank(
        const std::vector<std::shared_ptr<ContentItem>>& items,
        const std::string& nowIso
    ) const {
        return strategy_->sort(items, nowIso);
    }

private:
    std::unique_ptr<FeedSortStrategy> strategy_;
};

}  // namespace club_cms
