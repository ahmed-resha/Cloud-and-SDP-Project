<div align="center">

![Egyptian Chinese University Logo](../assets/ecu-logo-new-era.png)

# EGYPTIAN CHINESE UNIVERSITY (ECU)
### Faculty of Engineering & Technology — Software Design Patterns

# Software Design Patterns Project Report
## Nova Campus Club CMS — C++17 Object-Oriented Design Patterns Core

**Course:** Software Design Patterns  
**Date:** December 2026

</div>

---

### Project Team (5 Members)

| # | Student Name | University ID |
| :- | :--- | :--- |
| 1 | **Yousef Badawy** | `192200387` |
| 2 | **Ahmed Essam** | `192200358` |
| 3 | **Abdelrahman Wahid** | `192200397` |
| 4 | **Mohamed Ali** | `122300001` |
| 5 | **Mohamed Khaled** | `122300017` |

---

## Table of Contents
1. [Problem Description](#1-problem-description)
2. [Application Overview](#2-application-overview)
3. [Selected Design Patterns](#3-selected-design-patterns)
4. [Design Problem](#4-design-problem)
5. [Pattern Components and Roles](#5-pattern-components-and-roles)
6. [UML Class Diagram](#6-uml-class-diagram)
7. [Implementation](#7-implementation)
8. [Component Interaction](#8-component-interaction)
9. [Benefits of Using the Pattern](#9-benefits-of-using-the-pattern)
10. [Conclusion](#10-conclusion)

---

## 1. Problem Description

University student clubs frequently rely on scattered social media posts, group chats, and static flyers to share news, announcements, and upcoming events. As a result, students miss important deadlines and event details, while club officers lack a centralized, structured publishing portal with draft/publish workflows, searchable archives, and automated subscriber alerts.

From a software engineering standpoint, building a Content Management System (CMS) for a university club introduces recurring structural and behavioral challenges:
- Managing multiple content types (**News Articles**, **Announcements**, and **Club Events**) without duplicating validation or serialization logic.
- Supporting multiple feed sorting modes (**Newest**, **Featured**, **Upcoming**, **Popular**) without cluttering service code with `if/else` branches.
- Triggering side effects on publish/update/delete (audit logging, subscriber notifications, CDN cache invalidation, and operational metrics) without coupling the core CMS service to external infrastructure.
- Applying cross-cutting request concerns (logging, error handling, authentication, and schema validation) consistently across endpoints.
- Sharing runtime configuration safely across all modules without duplicating environment reads.

The **Nova Campus Club CMS** solves both the student communication problem and these software architecture challenges by implementing a **C++17 Design Patterns Core** (`backend/cpp_patterns/`) integrated via a hybrid JSON bridge (`backend/src/cpp_bridge.py`).

---

## 2. Application Overview

The **Nova Campus Club CMS** is a full-stack university club portal and administrative publishing platform with the following main features and functionalities:

- **Public Student Portal (React + Vite):**
  - **Club Showcase & Gallery:** Displays club identity, activity tracks, executive board highlights, and campus photography.
  - **Searchable Content Feed:** Students browse published **News Articles**, **Announcements**, and **Club Events**, filter by category or keyword, and switch feed ranking modes (`newest`, `featured`, `upcoming`, `popular`).
  - **Article & Event Detail Pages:** Renders Markdown content, event locations/capacities/registration links, and tracks article view counts.
  - **Email Subscription:** Visitors subscribe with email validation to receive alerts whenever new club updates are published.
- **Authenticated Admin Dashboard:**
  - **Admin Login:** Authenticates club officers (AWS Cognito JWT in production or HMAC-signed bearer tokens locally).
  - **Draft & Publish Workflow:** Officers create, edit, publish, unpublish, and delete News Articles, Announcements, and Club Events with live Markdown preview.
  - **Media Uploads:** Generates presigned upload URLs for cover images.
- **C++17 Design Patterns Core (`backend/cpp_patterns/`):**
  - Implements all **5 Gang of Four (GoF) Design Patterns** in standard C++17 (`singleton.hpp`, `factory.hpp`, `strategy.hpp`, `observer.hpp`, `decorator.hpp`), compiled into `cms_patterns_engine.exe` and verified by `test_patterns.exe`.

---

## 3. Selected Design Patterns

To achieve clean object-oriented separation of concerns across creational, behavioral, and structural layers, **five Gang of Four (GoF) Design Patterns** were selected and implemented in **C++17**:

| # | Pattern | Category | Purpose in Nova Campus Club CMS |
| :- | :--- | :--- | :--- |
| 1 | **Singleton** | Creational | Guarantees a single, thread-safe `AppConfig` instance holding environment, AWS, and local auth settings. |
| 2 | **Factory Method / Simple Factory** | Creational | Centralizes creation, normalization, slug generation, and validation of `NewsArticle`, `Announcement`, and `ClubEvent` objects via `ContentFactory`. |
| 3 | **Strategy** | Behavioral | Encapsulates interchangeable feed-ranking algorithms (`NewestFirstStrategy`, `FeaturedPriorityStrategy`, `UpcomingEventStrategy`, `PopularViewsStrategy`). |
| 4 | **Observer** | Behavioral | Decouples lifecycle events (`PUBLISHED`, `UPDATED`, `DELETED`) from independent subscribers (`AuditLogObserver`, `SnsSubscriberObserver`, `CloudFrontInvalidationObserver`, `CloudWatchMetricObserver`). |
| 5 | **Decorator** | Structural | Composes layered HTTP middleware (`StructuredLoggingDecorator`, `ErrorBoundaryDecorator`, `CognitoAuthDecorator`, `SchemaValidationDecorator`) around `RequestHandler` endpoints. |

---

## 4. Design Problem

Each selected pattern addresses a specific programming and software design problem:

1. **Singleton (`AppConfig`):**
   - *Design Problem:* Reading environment variables repeatedly in every handler and decorator creates inconsistent state, extra overhead, and makes deterministic unit testing difficult. Multiple mutable copies of configuration could diverge during runtime.
   - *Solution:* Restrict instantiation to a single thread-safe instance protected by `std::mutex`, delete copy/move constructors and assignment operators, and provide `resetForTesting()`.

2. **Factory (`ContentFactory` & `ContentItem`):**
   - *Design Problem:* Hardcoding `new NewsArticle()` / `new Announcement()` / `new ClubEvent()` across API handlers tightly couples callers to concrete classes and scatters field validation, slug generation, and XSS URL checks across multiple files.
   - *Solution:* `ContentFactory::create(...)` hides concrete instantiation behind a unified `std::unique_ptr<ContentItem>` interface and automatically calls virtual `validate()`.

3. **Strategy (`FeedSortStrategy` & `ContentFeedService`):**
   - *Design Problem:* Implementing multiple sorting criteria inside `CmsService` using nested `if/else` conditionals violates the Open/Closed Principle and makes adding new sort modes risky and hard to test.
   - *Solution:* Extract each ranking algorithm into its own `FeedSortStrategy` subclass and resolve them dynamically through `StrategyRegistry::get(sortKey)`.

4. **Observer (`ContentEventPublisher` & `PublishObserver`):**
   - *Design Problem:* Directly calling audit logging, SNS email publishing, CloudFront cache invalidation, and CloudWatch metric recording inside `create_content` / `update_content` creates tight coupling—and if one side effect throws an error, the entire publish action could crash.
   - *Solution:* Publish a `ContentLifecycleEvent` to `ContentEventPublisher::notify()`, which notifies attached `PublishObserver`s independently inside fault-isolated `try/catch` blocks.

5. **Decorator (`RequestHandler` & `HandlerDecorator`):**
   - *Design Problem:* Inheriting combinations of logging, error catching, authentication, and JSON schema validation would cause a combinatorial explosion of subclasses (e.g., `AuthedValidatedLoggedHandler`, `PublicValidatedLoggedHandler`), while copy-pasting checks into every handler duplicates code.
   - *Solution:* Wrap a `RequestHandler` dynamically with composable `HandlerDecorator` layers using `std::unique_ptr<RequestHandler>`.

---

## 5. Pattern Components and Roles

### 5.1 Singleton Pattern (`include/singleton.hpp`)
| Component | Role | Responsibility |
| :--- | :--- | :--- |
| `AppConfig` | Singleton | Holds `cmsEnv_`, `storageMode_`, `awsRegion_`, `snsTopicArn_`, `cloudfrontDistId_`, `localAdminEmail_`, `localAdminToken_`. Exposes `getInstance()` guarded by `std::mutex`, deletes copy/move operations, and provides `resetForTesting()`. |

### 5.2 Factory Pattern (`include/factory.hpp`)
| Component | Role | Responsibility |
| :--- | :--- | :--- |
| `ContentItem` | Abstract Product | Declares common fields (`id`, `title`, `slug`, `status`, `featured`, `views`, timestamps) and pure virtual methods `validate()`, `typeMetadata()`, and `searchableText()`, plus `validateCommon()` and `toJsonObject()`. |
| `NewsArticle` | Concrete Product | Adds `summary`, `authorName`, `tags`, `readingTimeMin`; enforces summary length >= 10 and non-empty author. |
| `Announcement` | Concrete Product | Adds `priority` (`INFO`, `IMPORTANT`, `URGENT`), `expiresAt`, `isPinned`; validates allowed priorities. |
| `ClubEvent` | Concrete Product | Adds `eventDate`, `location`, `capacity`, `registrationUrl`; enforces ISO date, location, capacity >= 1, and safe URL. |
| `ContentFactory` | Creator / Factory | `create(...)` normalizes input, instantiates the matching `final` product, and runs `validate()`; `fromRecord(...)` rehydrates stored JSON objects. |

### 5.3 Strategy Pattern (`include/strategy.hpp`)
| Component | Role | Responsibility |
| :--- | :--- | :--- |
| `FeedSortStrategy` | Strategy Interface | Declares `virtual std::vector<std::shared_ptr<ContentItem>> sort(items, nowIso) const = 0`. |
| `NewestFirstStrategy` | Concrete Strategy | Sorts items descending by `publishedAt` (falling back to `createdAt`). |
| `FeaturedPriorityStrategy` | Concrete Strategy | Ranks active pinned/urgent announcements first, then `featured` items, then recency. |
| `UpcomingEventStrategy` | Concrete Strategy | Places upcoming `ClubEvent` items soonest-first, followed by non-events, then past events. |
| `PopularViewsStrategy` | Concrete Strategy | Sorts items descending by `views`, breaking ties by recency. |
| `StrategyRegistry` | Strategy Lookup | Maps `"newest"`, `"featured"`, `"upcoming"`, `"popular"` to the matching `std::unique_ptr<FeedSortStrategy>`. |
| `ContentFeedService` | Context | Holds a `std::unique_ptr<FeedSortStrategy>`, allows runtime switching via `setStrategy()`, and delegates ranking in `rank()`. |

### 5.4 Observer Pattern (`include/observer.hpp`)
| Component | Role | Responsibility |
| :--- | :--- | :--- |
| `ContentLifecycleEvent` | Event Payload | Carries `eventType` (`CREATED`, `UPDATED`, `PUBLISHED`, `UNPUBLISHED`, `DELETED`), `content`, `actorEmail`, and `timestamp`. |
| `PublishObserver` | Observer Interface | Declares `virtual void update(const ContentLifecycleEvent& event) = 0`. |
| `AuditLogObserver` | Concrete Observer | Populates `report_->auditEntry` with an `aud-...` audit record for every lifecycle action. |
| `SnsSubscriberObserver` | Concrete Observer | Prepares `snsSubject` and `snsMessage` when `eventType == "PUBLISHED"`. |
| `CloudFrontInvalidationObserver` | Concrete Observer | Flags `/`, `/index.html`, and `/media/*` for CDN cache invalidation when public content changes. |
| `CloudWatchMetricObserver` | Concrete Observer | Records `cloudwatchMetricName = "ContentLifecycleEvents"` and `cloudwatchActionDimension`. |
| `ContentEventPublisher` | Subject | Manages observer list (`attach`, `detach`) and runs `notify()` with per-observer exception isolation. |

### 5.5 Decorator Pattern (`include/decorator.hpp`)
| Component | Role | Responsibility |
| :--- | :--- | :--- |
| `RequestHandler` | Component Interface | Declares `virtual ApiResponse handle(ApiRequest& request) = 0`. |
| `HandlerDecorator` | Base Decorator | Stores `std::unique_ptr<RequestHandler> wrapped_` and forwards `handle(request)` by default. |
| `StructuredLoggingDecorator` | Concrete Decorator | Measures execution time in microseconds and appends structured JSON logs (`method`, `path`, `status`, `duration_ms`, `actor`). |
| `ErrorBoundaryDecorator` | Concrete Decorator | Catches `CmsException` (returning `400`/`401`/`404` JSON) and masks unexpected `std::exception` behind `500 INTERNAL_ERROR`. |
| `CognitoAuthDecorator` | Concrete Decorator | Verifies `authClaims["email"]` or validates the local bearer token against `AppConfig::getInstance().localAdminToken()`. |
| `SchemaValidationDecorator` | Concrete Decorator | Parses `rawBody` JSON and verifies all `requiredFields_` are present and non-empty before calling `wrapped_->handle()`. |

---

## 6. UML Class Diagram

The diagram below illustrates the C++17 class hierarchy, pure virtual interfaces (`= 0`), ownership (`unique_ptr` / `shared_ptr`), and relationships across all five design patterns:

```mermaid
classDiagram
    %% 1. Singleton
    class AppConfig {
        -unique_ptr~AppConfig~ instance_
        -mutex mutex_
        -AppConfig()
        +getInstance() AppConfig&
        +resetForTesting() void
        +cmsEnv() string
        +localAdminToken() string
    }

    %% 2. Factory
    class ContentItem {
        <<abstract>>
        +string id
        +string title
        +string status
        +validate()* void
        +typeMetadata()* Object
        +searchableText()* string
        +toJsonObject() Object
    }
    class NewsArticle {
        +string summary
        +string authorName
        +validate() void
    }
    class Announcement {
        +string priority
        +bool isPinned
        +validate() void
    }
    class ClubEvent {
        +string eventDate
        +string location
        +validate() void
    }
    class ContentFactory {
        +create(type, payload, actor, nowIso)$ unique_ptr~ContentItem~
        +fromRecord(record)$ unique_ptr~ContentItem~
    }
    ContentItem <|-- NewsArticle
    ContentItem <|-- Announcement
    ContentItem <|-- ClubEvent
    ContentFactory ..> ContentItem : creates

    %% 3. Strategy
    class FeedSortStrategy {
        <<interface>>
        +sort(items, nowIso)* vector~shared_ptr~ContentItem~~
    }
    class NewestFirstStrategy {
        +sort(items, nowIso) vector
    }
    class FeaturedPriorityStrategy {
        +sort(items, nowIso) vector
    }
    class UpcomingEventStrategy {
        +sort(items, nowIso) vector
    }
    class PopularViewsStrategy {
        +sort(items, nowIso) vector
    }
    class ContentFeedService {
        -unique_ptr~FeedSortStrategy~ strategy_
        +setStrategy(strategy) void
        +rank(items, nowIso) vector
    }
    FeedSortStrategy <|.. NewestFirstStrategy
    FeedSortStrategy <|.. FeaturedPriorityStrategy
    FeedSortStrategy <|.. UpcomingEventStrategy
    FeedSortStrategy <|.. PopularViewsStrategy
    ContentFeedService o--> FeedSortStrategy

    %% 4. Observer
    class PublishObserver {
        <<interface>>
        +update(event)* void
    }
    class ContentEventPublisher {
        -vector~shared_ptr~PublishObserver~~ observers_
        +attach(observer) void
        +detach(observer) void
        +notify(event) vector~string~
    }
    class AuditLogObserver {
        +update(event) void
    }
    class SnsSubscriberObserver {
        +update(event) void
    }
    class CloudFrontInvalidationObserver {
        +update(event) void
    }
    class CloudWatchMetricObserver {
        +update(event) void
    }
    PublishObserver <|.. AuditLogObserver
    PublishObserver <|.. SnsSubscriberObserver
    PublishObserver <|.. CloudFrontInvalidationObserver
    PublishObserver <|.. CloudWatchMetricObserver
    ContentEventPublisher o--> PublishObserver

    %% 5. Decorator
    class RequestHandler {
        <<interface>>
        +handle(request)* ApiResponse
    }
    class HandlerDecorator {
        #unique_ptr~RequestHandler~ wrapped_
        +handle(request) ApiResponse
    }
    class StructuredLoggingDecorator {
        +handle(request) ApiResponse
    }
    class ErrorBoundaryDecorator {
        +handle(request) ApiResponse
    }
    class CognitoAuthDecorator {
        +handle(request) ApiResponse
    }
    class SchemaValidationDecorator {
        +handle(request) ApiResponse
    }
    RequestHandler <|.. HandlerDecorator
    HandlerDecorator o--> RequestHandler : wraps
    HandlerDecorator <|-- StructuredLoggingDecorator
    HandlerDecorator <|-- ErrorBoundaryDecorator
    HandlerDecorator <|-- CognitoAuthDecorator
    HandlerDecorator <|-- SchemaValidationDecorator
    CognitoAuthDecorator ..> AppConfig : reads token
```

---

## 7. Implementation

All five patterns are implemented in standard **C++17** headers under `backend/cpp_patterns/include/` and exposed through `backend/cpp_patterns/src/engine_cli.cpp`.

### 7.1 Singleton (`backend/cpp_patterns/include/singleton.hpp`)
`AppConfig` deletes copy/move semantics, uses `std::lock_guard<std::mutex>` inside `getInstance()`, and loads configuration from environment variables once:

```cpp
class AppConfig {
public:
    AppConfig(const AppConfig&) = delete;
    AppConfig& operator=(const AppConfig&) = delete;
    AppConfig(AppConfig&&) = delete;
    AppConfig& operator=(AppConfig&&) = delete;

    static AppConfig& getInstance() {
        std::lock_guard<std::mutex> guard(mutex_);
        if (!instance_) {
            instance_.reset(new AppConfig());
        }
        return *instance_;
    }

    static void resetForTesting() {
        std::lock_guard<std::mutex> guard(mutex_);
        instance_.reset();
    }
private:
    inline static std::unique_ptr<AppConfig> instance_{};
    inline static std::mutex mutex_{};
};
```

### 7.2 Factory (`backend/cpp_patterns/include/factory.hpp`)
`ContentFactory::create()` normalizes input types, constructs `NewsArticle`, `Announcement`, or `ClubEvent`, and invokes virtual `item->validate()` (which also checks for `javascript:`/`data:` XSS URLs):

```cpp
std::unique_ptr<ContentItem> item;
if (normType == "news") {
    auto article = std::make_unique<NewsArticle>();
    assignCommon(*article);
    article->summary = detail::optStr(payload, "summary");
    article->authorName = detail::optStr(payload, "author_name", "Club Editorial");
    item = std::move(article);
} else if (normType == "announcement") {
    auto ann = std::make_unique<Announcement>();
    assignCommon(*ann);
    ann->priority = detail::toUpper(detail::optStr(payload, "priority", "INFO"));
    ann->isPinned = payload.count("is_pinned") ? payload.at("is_pinned").asBool(false) : false;
    item = std::move(ann);
} else if (normType == "event") {
    auto evt = std::make_unique<ClubEvent>();
    assignCommon(*evt);
    evt->eventDate = detail::optStr(payload, "event_date");
    evt->location = detail::optStr(payload, "location");
    evt->capacity = detail::safeInt(payload, "capacity", 50);
    item = std::move(evt);
} else {
    throw ValidationException("Unsupported content_type '" + contentType + "'.");
}
item->validate();
return item;
```

### 7.3 Strategy (`backend/cpp_patterns/include/strategy.hpp`)
`StrategyRegistry::get()` selects the requested `FeedSortStrategy` implementation at runtime, and `ContentFeedService` delegates sorting to it:

```cpp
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
```

### 7.4 Observer (`backend/cpp_patterns/include/observer.hpp`)
`ContentEventPublisher::notify()` iterates over a snapshot of attached `PublishObserver`s and isolates exceptions so a failing observer records a warning without aborting the others:

```cpp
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
```

### 7.5 Decorator (`backend/cpp_patterns/include/decorator.hpp`)
Each middleware class inherits `HandlerDecorator` and wraps an inner `std::unique_ptr<RequestHandler>`. For example, `ErrorBoundaryDecorator` translates `CmsException` into structured HTTP error JSON:

```cpp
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
```

### 7.6 Hybrid Integration (`engine_cli.cpp` & `cpp_bridge.py`)
`CmsService` invokes `CppPatternsBridge` (`backend/src/cpp_bridge.py`), which executes `cms_patterns_engine.exe` via `subprocess.run(...)` with JSON over stdin/stdout for `health`, `factory_create`, `strategy_sort`, `observer_dispatch`, and `decorator_check`.

---

## 8. Component Interaction

When a club administrator publishes a new article (`POST /api/admin/content`), all five patterns collaborate in sequence:

```mermaid
sequenceDiagram
    participant Admin as Admin Dashboard
    participant Chain as Decorator Chain
    participant Cfg as AppConfig (Singleton)
    participant Fac as ContentFactory (Factory)
    participant Pub as ContentEventPublisher (Observer)
    participant Feed as ContentFeedService (Strategy)

    Admin->>Chain: POST /api/admin/content (Bearer Token + JSON)
    Chain->>Cfg: CognitoAuthDecorator reads localAdminToken()
    Chain->>Chain: SchemaValidationDecorator checks required fields
    Chain->>Fac: ContentFactory::create("news", payload)
    Fac-->>Chain: validated NewsArticle (unique_ptr<ContentItem>)
    Chain->>Pub: notify(PUBLISHED event)
    Pub->>Pub: AuditLog + SNS + CloudFront + CloudWatch observers
    Chain-->>Admin: 201 Created (StructuredLoggingDecorator records ms)

    Note over Admin,Feed: Later, a student opens the portal feed
    Admin->>Feed: GET /api/content?sort=featured
    Feed->>Feed: StrategyRegistry::get("featured")->sort(items)
    Feed-->>Admin: Ranked JSON feed
```

1. **Decorator** (`StructuredLoggingDecorator` -> `ErrorBoundaryDecorator` -> `CognitoAuthDecorator` -> `SchemaValidationDecorator`) logs, guards, authenticates (consulting **Singleton** `AppConfig`), and validates the JSON body.
2. **Factory** (`ContentFactory::create`) builds and validates the concrete `NewsArticle`, `Announcement`, or `ClubEvent` instance.
3. **Observer** (`ContentEventPublisher::notify`) fans out the lifecycle event to `AuditLogObserver`, `SnsSubscriberObserver`, `CloudFrontInvalidationObserver`, and `CloudWatchMetricObserver`.
4. **Strategy** (`StrategyRegistry::get` + `ContentFeedService::rank`) dynamically ranks the public feed whenever students switch between `newest`, `featured`, `upcoming`, and `popular`.

---

## 9. Benefits of Using the Pattern

| Pattern | Flexibility | Reusability | Maintainability | Extensibility |
| :--- | :--- | :--- | :--- | :--- |
| **Singleton** | Single consistent configuration across all modules. | Shared `AppConfig` reused by CLI, decorators, and tests. | Environment defaults updated in one constructor. | New config keys added without changing caller signatures. |
| **Factory** | Callers depend only on `ContentItem`, not concrete classes. | `validateCommon()` and `toJsonObject()` reused by all 3 types. | Validation and XSS URL guards live in one place. | Adding a 4th content type (e.g., `Workshop`) only adds one subclass and branch. |
| **Strategy** | Sorting rules swap dynamically via `?sort=` query param. | Same `FeedSortStrategy` classes power both public and admin feeds. | Each algorithm is small, isolated, and unit-tested separately. | Adding a new sort mode (e.g., `trending`) requires zero changes to `ContentFeedService`. |
| **Observer** | Side effects attach/detach without editing core CMS logic. | Observers share a uniform `PublishObserver` contract. | Fault isolation prevents one failing observer from breaking saves. | New reactions (e.g., Discord webhook) can be attached cleanly. |
| **Decorator** | Public vs. admin routes compose different middleware stacks. | Auth, logging, error boundary, and schema checks are reusable wrappers. | Cross-cutting concerns stay out of business handlers. | Adding a rate-limit decorator wraps existing routes with zero handler edits. |

---

## 10. Conclusion

The **Nova Campus Club CMS** demonstrates how classic **Gang of Four Design Patterns** solve real-world architectural problems cleanly in **C++17**. By combining **Singleton** (`AppConfig`), **Factory** (`ContentFactory`), **Strategy** (`FeedSortStrategy`), **Observer** (`ContentEventPublisher`), and **Decorator** (`HandlerDecorator`), the system separates object creation, ranking algorithms, event side effects, and HTTP middleware into cohesive, loosely coupled components. Both the native C++17 test binary (`test_patterns.exe`, 5/5 pattern suites) and the Python/HTTP integration suite (`13/13` unit tests and `12/12` smoke assertions) verify that every pattern behaves reliably end-to-end.
