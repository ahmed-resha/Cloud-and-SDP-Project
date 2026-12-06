# Software Design Patterns Guide — Cloud & AI Builders Club CMS

This guide maps all **5 GoF Design Patterns** implemented in `backend/src/patterns/` to their exact cloud/CMS motivation, class participants, and code locations for your **Software Design Patterns** assessment and Q&A defense.

---

## Summary Matrix

| # | Pattern | Category | Module | Real Problem Solved |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Singleton** | Creational | `backend/src/patterns/singleton.py` | Reuses warm `boto3` TCP/TLS clients & parsed env config across Lambda container invocations. |
| 2 | **Factory** | Creational | `backend/src/patterns/factory.py` | Instantiates & validates polymorphic `NewsArticle`, `Announcement`, and `ClubEvent` records from a single DynamoDB table. |
| 3 | **Strategy** | Behavioral | `backend/src/patterns/strategy.py` | Swaps feed ranking algorithms (`newest`, `featured`, `upcoming`, `popular`) at runtime without `if/elif` chains. |
| 4 | **Observer** | Behavioral | `backend/src/patterns/observer.py` | Decouples `Publish`/`Delete` transitions from SNS subscriber emails, CloudFront invalidation, DynamoDB audit logs, and CloudWatch metrics with fault isolation. |
| 5 | **Decorator** | Structural | `backend/src/patterns/decorator.py` | Composes OOP request middleware (`ErrorBoundary` -> `Logging` -> `CognitoAuth` -> `SchemaValidation`) cleanly around endpoint handlers. |

---

## UML Class Diagram

```mermaid
classDiagram
    class CloudClientManager {
        -_instance: CloudClientManager
        +get_instance()$ CloudClientManager
        +dynamodb_resource()
        +s3_client()
        +sns_client()
        +cloudfront_client()
        +cloudwatch_client()
    }

    class ContentItem {
        <<abstract>>
        +id: str
        +title: str
        +slug: str
        +status: str
        +validate()* void
        +type_metadata()* dict
        +to_dict() dict
    }
    class NewsArticle
    class Announcement
    class ClubEvent
    class ContentFactory {
        +create(content_type, payload, created_by)$ ContentItem
        +from_record(record)$ ContentItem
    }
    ContentItem <|-- NewsArticle
    ContentItem <|-- Announcement
    ContentItem <|-- ClubEvent
    ContentFactory ..> ContentItem : instantiates

    class FeedSortStrategy {
        <<abstract>>
        +sort(items)* list
    }
    class NewestFirstStrategy
    class FeaturedPriorityStrategy
    class UpcomingEventStrategy
    class PopularViewsStrategy
    class ContentFeedService {
        -strategy: FeedSortStrategy
        +set_strategy(strategy)
        +rank(items) list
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
        -_observers: list
        +attach(observer)
        +detach(observer)
        +notify(event) list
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
        #_wrapped: RequestHandler
        +handle(request) ApiResponse
    }
    class ErrorBoundaryDecorator
    class StructuredLoggingDecorator
    class CognitoAuthDecorator
    class SchemaValidationDecorator
    RequestHandler <|-- HandlerDecorator
    HandlerDecorator o-- RequestHandler
    HandlerDecorator <|-- ErrorBoundaryDecorator
    HandlerDecorator <|-- StructuredLoggingDecorator
    HandlerDecorator <|-- CognitoAuthDecorator
    HandlerDecorator <|-- SchemaValidationDecorator
```

---

## Pattern-by-Pattern Defense Notes

### 1. Singleton (`AppConfig`, `CloudClientManager`)
- **Why here:** AWS Lambda freezes and thaws execution environments between requests. Initializing `boto3.client(...)` inside every invocation wastes ~80–150ms of network/botocore metadata overhead.
- **Thread-safety & Testability:** Protected by `threading.Lock()` (double-checked locking) and includes `reset_for_testing()` + `override_client(...)` so unit tests stay isolated.

### 2. Factory (`ContentItem`, `ContentFactory`)
- **Why here:** `ClubContentTable` uses a single-table NoSQL schema storing three polymorphic domain types (`news`, `announcement`, `event`).
- **Benefit:** Adding a 4th content type (e.g., `PodcastEpisode`) only requires subclassing `ContentItem` and registering it in `ContentFactory._REGISTRY` (Open/Closed Principle).

### 3. Strategy (`FeedSortStrategy`, `StrategyRegistry`, `ContentFeedService`)
- **Why here:** Different UI surfaces require different feed orderings (`?sort=newest`, `featured`, `upcoming`, `popular`).
- **Benefit:** Sorting rules are isolated into cohesive classes under 15 lines each and can be swapped dynamically on `ContentFeedService`.

### 4. Observer (`PublishObserver`, `ContentEventPublisher`)
- **Why here:** Publishing an article in a cloud CMS should notify subscribers (SNS), purge stale CDN edges (CloudFront), record an audit trail (DynamoDB), and emit operational telemetry (CloudWatch)—without coupling `CmsService.publish()` to 4 AWS SDKs.
- **Fault Isolation:** `ContentEventPublisher.notify()` wraps each observer call in `try/except`, returning any observer warnings without corrupting the primary content save.

### 5. Decorator (`RequestHandler`, `HandlerDecorator`)
- **Why here:** Rather than duplicating `try/except`, JSON logging, Cognito JWT checks, and JSON payload validation in every route handler, decorators wrap handlers like Russian nesting dolls (`ErrorBoundary -> StructuredLogging -> CognitoAuth -> SchemaValidation -> BusinessHandler`).
- **Note on Python vs. GoF:** This uses classic **GoF object composition** (`HandlerDecorator` implements `RequestHandler` and holds `_wrapped: RequestHandler`), making it directly representable in standard UML class diagrams.
