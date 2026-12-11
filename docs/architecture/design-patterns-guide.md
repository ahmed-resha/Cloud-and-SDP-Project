# Software Design Patterns Guide (C++17) — Nova Campus Club CMS

This guide maps all **5 GoF Design Patterns** implemented in **C++17** (`backend/cpp_patterns/include/`) to their exact cloud/CMS motivation, class participants, RAII ownership model, and code locations for your **Software Design Patterns** assessment and Q&A defense.

---

## Summary Matrix

| # | Pattern | Category | C++17 Header | Real Problem Solved |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Singleton** | Creational | `backend/cpp_patterns/include/singleton.hpp` | Thread-safe single `AppConfig` instance (`std::mutex`) loaded once and shared across requests. |
| 2 | **Factory** | Creational | `backend/cpp_patterns/include/factory.hpp` | Instantiates & validates polymorphic `NewsArticle`, `Announcement`, and `ClubEvent` via `std::unique_ptr<ContentItem>`. |
| 3 | **Strategy** | Behavioral | `backend/cpp_patterns/include/strategy.hpp` | Swaps feed ranking algorithms (`newest`, `featured`, `upcoming`, `popular`) via `FeedSortStrategy` polymorphism. |
| 4 | **Observer** | Behavioral | `backend/cpp_patterns/include/observer.hpp` | Fans out publish/delete events to `AuditLogObserver`, `SnsSubscriberObserver`, `CloudFrontInvalidationObserver`, and `CloudWatchMetricObserver` with fault isolation. |
| 5 | **Decorator** | Structural | `backend/cpp_patterns/include/decorator.hpp` | Composes OOP middleware (`StructuredLogging` -> `ErrorBoundary` -> `CognitoAuth` -> `SchemaValidation`) via `std::unique_ptr<RequestHandler>`. |

---

## Hybrid Integration Architecture

To keep the live AWS serverless stack (`AWS Lambda Python 3.13 + boto3`) lightweight while executing genuine **C++17 Design Patterns**:
- `backend/cpp_patterns/` implements all 5 patterns in pure standard C++17 (zero third-party dependencies).
- `backend/src/cpp_bridge.py` invokes the compiled C++17 binary (`cms_patterns_engine.exe`) from `CmsService` for Factory validation, Strategy sorting, Observer event fan-out, and Decorator middleware checks.

---

## UML Class Diagram

```mermaid
classDiagram
    class AppConfig {
        <<Singleton>>
        -instance_: unique_ptr~AppConfig~
        -mutex_: mutex
        +getInstance()$ AppConfig&
        +resetForTesting()$ void
        +cmsEnv() string
    }

    class ContentItem {
        <<abstract>>
        +id: string
        +title: string
        +slug: string
        +status: string
        +validate()* void
        +typeMetadata()* Object
        +searchableText()* string
        +toJsonObject() Object
    }
    class NewsArticle
    class Announcement
    class ClubEvent
    class ContentFactory {
        <<Factory>>
        +create(contentType, payload, createdBy, nowIso)$ unique_ptr~ContentItem~
        +fromRecord(record)$ unique_ptr~ContentItem~
    }
    ContentItem <|-- NewsArticle
    ContentItem <|-- Announcement
    ContentItem <|-- ClubEvent
    ContentFactory ..> ContentItem : creates

    class FeedSortStrategy {
        <<abstract>>
        +sort(items, nowIso)* vector
    }
    class NewestFirstStrategy
    class FeaturedPriorityStrategy
    class UpcomingEventStrategy
    class PopularViewsStrategy
    class ContentFeedService {
        -strategy_: unique_ptr~FeedSortStrategy~
        +setStrategy(strategy)
        +rank(items, nowIso) vector
    }
    FeedSortStrategy <|-- NewestFirstStrategy
    FeedSortStrategy <|-- FeaturedPriorityStrategy
    FeedSortStrategy <|-- UpcomingEventStrategy
    FeedSortStrategy <|-- PopularViewsStrategy
    ContentFeedService --> FeedSortStrategy

    class PublishObserver {
        <<abstract>>
        +update(event)* void
    }
    class AuditLogObserver
    class SnsSubscriberObserver
    class CloudFrontInvalidationObserver
    class CloudWatchMetricObserver
    class ContentEventPublisher {
        -observers_: vector~shared_ptr~
        +attach(observer)
        +detach(observer)
        +notify(event) vector~string~
    }
    PublishObserver <|-- AuditLogObserver
    PublishObserver <|-- SnsSubscriberObserver
    PublishObserver <|-- CloudFrontInvalidationObserver
    PublishObserver <|-- CloudWatchMetricObserver
    ContentEventPublisher --> PublishObserver

    class RequestHandler {
        <<abstract>>
        +handle(request)* ApiResponse
    }
    class HandlerDecorator {
        <<abstract>>
        #wrapped_: unique_ptr~RequestHandler~
        +handle(request) ApiResponse
    }
    class StructuredLoggingDecorator
    class ErrorBoundaryDecorator
    class CognitoAuthDecorator
    class SchemaValidationDecorator
    RequestHandler <|-- HandlerDecorator
    HandlerDecorator o-- RequestHandler
    HandlerDecorator <|-- StructuredLoggingDecorator
    HandlerDecorator <|-- ErrorBoundaryDecorator
    HandlerDecorator <|-- CognitoAuthDecorator
    HandlerDecorator <|-- SchemaValidationDecorator
```
