<div align="center">

![Egyptian Chinese University Logo](../assets/ecu-logo.png)

# EGYPTIAN CHINESE UNIVERSITY (ECU)
### Faculty of Engineering & Technology — Software Design Patterns

# Software Requirements Specification (SRS)
## Nova Campus Club CMS — Object-Oriented Design Patterns Core

**Standard:** IEEE Std 830-1998 / ISO/IEC/IEEE 29148  
**Version:** 1.0  
**Date:** December 2026

</div>

---

### Team Roster (Software Design Patterns)

| # | Student Name | University ID |
| :- | :--- | :--- |
| 1 | **Yousef Badawy** | `192200387` |
| 2 | **Ahmed Essam** | `192200358` |
| 3 | **Abdelrahman Wahid** | `192200397` |
| 4 | **Osama Mohamed** | `192200111` |
| 5 | **Mohamed Ali** | `122300001` |
| 6 | **Mohamed Khaled** | `122300017` |

---

## Table of Contents
1. [Introduction](#1-introduction)
2. [Overall Object-Oriented Description](#2-overall-object-oriented-description)
3. [Design-Pattern Functional Requirements](#3-design-pattern-functional-requirements)
4. [Class & Interface Contracts](#4-class--interface-contracts)
5. [Non-Functional Quality Requirements](#5-non-functional-quality-requirements)
6. [Pattern-to-Code & Test Traceability Matrix](#6-pattern-to-code--test-traceability-matrix)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the object-oriented software requirements, Gang of Four (GoF) design pattern contracts, SOLID compliance goals, and verification criteria for the **Nova Campus Club Serverless CMS** backend (`backend/src/`), developed for the **Software Design Patterns** course at the **Egyptian Chinese University (ECU)**.

### 1.2 Scope
The OOP core powers a multi-entity university club CMS (`news`, `announcement`, `event`) executing on Python 3.12. Instead of scattering procedural conditionals and SDK boilerplate across request handlers, the system enforces **5 pragmatic GoF Design Patterns** across all three classical GoF categories:
- **Creational:** **Singleton** (`AppConfig`, `CloudClientManager`) and **Factory** (`ContentItem(ABC)`, `ContentFactory`)
- **Behavioral:** **Strategy** (`FeedSortStrategy(ABC)`, `ContentFeedService`) and **Observer** (`PublishObserver(ABC)`, `ContentEventPublisher`)
- **Structural:** **Decorator** (`RequestHandler(ABC)`, `HandlerDecorator(ABC)`)

### 1.3 References
- Pattern Implementations: `backend/src/patterns/` (`singleton.py`, `factory.py`, `strategy.py`, `observer.py`, `decorator.py`)
- Pattern Defense Guide: `docs/architecture/design-patterns-guide.md`
- Automated Test Suite: `backend/tests/test_patterns.py`, `backend/tests/test_cms_api.py`

---

## 2. Overall Object-Oriented Description

### 2.1 Architectural Context
Every incoming HTTP request enters `lambda_handler(event)` and flows through a **Decorator** pipeline before invoking `CmsService`, which delegates entity creation/validation to **Factory**, feed ordering to **Strategy**, side-effect broadcasting to **Observer**, and AWS/config access to **Singleton**.

```mermaid
classDiagram
    class CloudClientManager {
        <<Singleton>>
        -_instance: CloudClientManager
        +get_instance()$ CloudClientManager
        +dynamodb_resource()
        +s3_client()
        +sns_client()
        +cloudfront_client()
        +cloudwatch_client()
        +ssm_client()
    }

    class ContentItem {
        <<abstract>>
        +id: str
        +title: str
        +slug: str
        +status: str
        +validate()* void
        +type_metadata()* dict
        +searchable_text()* str
        +to_dict() dict
    }
    class NewsArticle
    class Announcement
    class ClubEvent
    class ContentFactory {
        <<Factory>>
        +create(content_type, payload, created_by)$ ContentItem
        +from_record(record)$ ContentItem
    }
    ContentItem <|-- NewsArticle
    ContentItem <|-- Announcement
    ContentItem <|-- ClubEvent
    ContentFactory ..> ContentItem : creates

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

### 2.2 SOLID Design Principles Applied
- **Single Responsibility (SRP):** Each pattern module handles one axis of change (connection pooling, entity validation, sorting, event fan-out, or HTTP middleware).
- **Open/Closed (OCP):** New content types (`ContentFactory._REGISTRY`), sort algorithms (`StrategyRegistry._STRATEGIES`), or publish side effects (`ContentEventPublisher.attach`) can be added without modifying existing core services.
- **Liskov Substitution (LSP):** All concrete `ContentItem`, `FeedSortStrategy`, `PublishObserver`, and `HandlerDecorator` subclasses are safely substitutable for their abstract base classes.
- **Dependency Inversion (DIP):** `CmsService` depends on `ContentRepository(ABC)`, `FeedSortStrategy(ABC)`, and `PublishObserver(ABC)` abstractions rather than concrete database or notification implementations.

---

## 3. Design-Pattern Functional Requirements

### `FR-SDP-01`: Singleton Pattern — Warm Configuration & Client Pooling
- **Classes:** `AppConfig`, `CloudClientManager` (`backend/src/patterns/singleton.py`).
- **Requirements:**
  - `get_instance()` shall return the exact same object identity across repeated calls within a process using double-checked `threading.Lock()` synchronization.
  - `CloudClientManager` shall lazily construct and cache `boto3` clients (`dynamodb_resource`, `s3_client`, `sns_client`, `cloudfront_client`, `cloudwatch_client`, `ssm_client`) and expose `override_client()` + `reset_for_testing()` for deterministic test isolation.

### `FR-SDP-02`: Factory Pattern — Polymorphic Content Creation & Validation
- **Classes:** `ContentItem(ABC)`, `NewsArticle`, `Announcement`, `ClubEvent`, `ContentFactory` (`backend/src/patterns/factory.py`).
- **Requirements:**
  - `ContentFactory.create()` and `ContentFactory.from_record()` shall instantiate the matching concrete `ContentItem` subclass from `content_type` (`news`, `announcement`, `event`).
  - Each subclass shall enforce its own `validate()`, `type_metadata()`, and `searchable_text()` implementations, rejecting invalid integers, malformed ISO dates, and unsafe (`javascript:` / `data:`) URLs with `ValidationError`.

### `FR-SDP-03`: Strategy Pattern — Interchangeable Feed Ranking
- **Classes:** `FeedSortStrategy(ABC)`, `NewestFirstStrategy`, `FeaturedPriorityStrategy`, `UpcomingEventStrategy`, `PopularViewsStrategy`, `StrategyRegistry`, `ContentFeedService` (`backend/src/patterns/strategy.py`).
- **Requirements:**
  - `ContentFeedService` shall delegate sorting to its active `FeedSortStrategy` and support runtime replacement via `set_strategy()`.
  - `FeaturedPriorityStrategy` shall rank active (unexpired) pinned/urgent announcements and featured posts first; `UpcomingEventStrategy` shall order future events ascending before past events.

### `FR-SDP-04`: Observer Pattern — Fault-Isolated Lifecycle Broadcasting
- **Classes:** `ContentLifecycleEvent`, `PublishObserver(ABC)`, `ContentEventPublisher`, `AuditLogObserver`, `SnsSubscriberObserver`, `CloudFrontInvalidationObserver`, `CloudWatchMetricObserver` (`backend/src/patterns/observer.py`).
- **Requirements:**
  - `ContentEventPublisher` shall support `attach()`, `detach()`, and `notify(event)`.
  - `notify(event)` shall wrap each observer's `update(event)` call in an isolated `try/except` block so a transient failure in one observer (e.g., SNS timeout) returns a non-fatal warning without blocking sibling observers or rolling back persisted content.

### `FR-SDP-05`: Decorator Pattern — Composable Request Middleware
- **Classes:** `RequestHandler(ABC)`, `HandlerDecorator(ABC)`, `StructuredLoggingDecorator`, `ErrorBoundaryDecorator`, `CognitoAuthDecorator`, `SchemaValidationDecorator` (`backend/src/patterns/decorator.py`).
- **Requirements:**
  - Concrete handlers shall be wrappable in arbitrary GoF decorator chains (`StructuredLogging -> ErrorBoundary -> CognitoAuth -> SchemaValidation -> Handler`).
  - `StructuredLoggingDecorator` shall sit outermost to log accurate `4xx`/`5xx` and `2xx` status codes and latencies; `ErrorBoundaryDecorator` shall mask unhandled 500 tracebacks; `CognitoAuthDecorator` shall validate Cognito JWTs or HMAC-signed local tokens.

---

## 4. Class & Interface Contracts

| Pattern | Abstract Base Class | Concrete Implementations | Key Contract Methods |
| :--- | :--- | :--- | :--- |
| **Singleton** | `AppConfig`, `CloudClientManager` | Single shared instances | `get_instance()`, `reset_for_testing()` |
| **Factory** | `ContentItem(ABC)` | `NewsArticle`, `Announcement`, `ClubEvent` | `validate()`, `type_metadata()`, `searchable_text()`, `to_dict()` |
| **Strategy** | `FeedSortStrategy(ABC)` | `NewestFirst`, `FeaturedPriority`, `UpcomingEvent`, `PopularViews` | `sort(items: list[ContentItem]) -> list[ContentItem]` |
| **Observer** | `PublishObserver(ABC)` | `AuditLog`, `SnsSubscriber`, `CloudFrontInvalidation`, `CloudWatchMetric` | `update(event: ContentLifecycleEvent) -> None` |
| **Decorator** | `RequestHandler(ABC)`, `HandlerDecorator(ABC)` | `StructuredLogging`, `ErrorBoundary`, `CognitoAuth`, `SchemaValidation` | `handle(request: ApiRequest) -> ApiResponse` |

---

## 5. Non-Functional Quality Requirements

| ID | Quality Attribute | Requirement |
| :--- | :--- | :--- |
| `NFR-MOD-01` | Modularity & Coupling | Business handlers in `api_handlers.py` shall contain zero `try/except`, auth parsing, or `boto3` import logic. |
| `NFR-THR-01` | Thread Safety | Singleton initialization and local JSON repository reads/writes (`threading.RLock` + atomic `os.replace`) shall be thread-safe. |
| `NFR-SEC-01` | Input & Token Safety | Local admin tokens shall use HMAC-SHA256 + `hmac.compare_digest()`; URLs shall reject non-`http(s)` schemes. |
| `NFR-TST-01` | Automated Testability | Every pattern shall be independently testable via `unittest` / `pytest` with zero live AWS network calls required. |

---

## 6. Pattern-to-Code & Test Traceability Matrix

| Requirement | Source Module | Automated Test Verification |
| :--- | :--- | :--- |
| `FR-SDP-01` (Singleton) | `backend/src/patterns/singleton.py` | `TestSingletonPattern.test_single_instance_identity_and_client_override` |
| `FR-SDP-02` (Factory) | `backend/src/patterns/factory.py` | `TestFactoryPattern.test_create_polymorphic_content_types_and_null_coercion`, `test_factory_rejects_invalid_fields_and_unsafe_urls` |
| `FR-SDP-03` (Strategy) | `backend/src/patterns/strategy.py` | `TestStrategyPattern.test_interchangeable_sorting_strategies` |
| `FR-SDP-04` (Observer) | `backend/src/patterns/observer.py` | `TestObserverPattern.test_observer_fanout_and_fault_isolation`, `test_cloudfront_observer_resolves_ssm_parameter_in_aws_mode` |
| `FR-SDP-05` (Decorator) | `backend/src/patterns/decorator.py` | `TestDecoratorPattern.test_decorator_chain_blocks_forged_tokens_and_masks_500_errors` |
