<div align="center">

![Egyptian Chinese University Logo](../assets/ecu-logo.png)

# EGYPTIAN CHINESE UNIVERSITY (ECU)
### Faculty of Engineering & Technology — Software Design Patterns

# Software Requirements Specification (SRS)
## Nova Campus Club CMS — C++17 Object-Oriented Design Patterns Core

**Standard:** IEEE Std 830-1998 / ISO/IEC/IEEE 29148  
**Version:** 2.0 (C++17 Core Edition)  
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
This Software Requirements Specification (SRS) defines the object-oriented software requirements, Gang of Four (GoF) design pattern contracts, RAII memory-safety guarantees, SOLID compliance goals, and verification criteria for the **Nova Campus Club Serverless CMS** **C++17 Design Patterns Core** (`backend/cpp_patterns/`), developed for the **Software Design Patterns** course at the **Egyptian Chinese University (ECU)**.

### 1.2 Scope
The C++17 OOP core powers all polymorphic domain logic, feed-ranking strategies, event-driven side-effect broadcasting, and request middleware for the university club CMS (`news`, `announcement`, `event`). Built strictly with the **C++17 Standard Library** (zero external third-party C++ dependencies), the core compiles into `cms_patterns_engine.exe` and integrates cleanly with the AWS/Python persistence adapter via `backend/src/cpp_bridge.py`:
- **Creational:** **Singleton** (`AppConfig`) and **Factory** (`ContentItem`, `ContentFactory`)
- **Behavioral:** **Strategy** (`FeedSortStrategy`, `ContentFeedService`) and **Observer** (`PublishObserver`, `ContentEventPublisher`)
- **Structural:** **Decorator** (`RequestHandler`, `HandlerDecorator`)

### 1.3 References
- C++17 Pattern Headers: `backend/cpp_patterns/include/` (`singleton.hpp`, `factory.hpp`, `strategy.hpp`, `observer.hpp`, `decorator.hpp`)
- C++17 Engine CLI & Bridge: `backend/cpp_patterns/src/engine_cli.cpp`, `backend/src/cpp_bridge.py`
- C++17 Unit Tests & Bridge Tests: `backend/cpp_patterns/tests/test_patterns.cpp`, `backend/tests/test_cpp_bridge.py`

---

## 2. Overall Object-Oriented Description

### 2.1 Architectural Context
Every CMS operation invokes the C++17 OOP layer: incoming requests pass through a composable **Decorator** stack (`StructuredLoggingDecorator` -> `ErrorBoundaryDecorator` -> `CognitoAuthDecorator` -> `SchemaValidationDecorator`), entity creation/hydration delegates to **Factory** (`ContentFactory`), feed sorting delegates to **Strategy** (`ContentFeedService`), lifecycle transitions broadcast through **Observer** (`ContentEventPublisher`), and shared configuration is provided by **Singleton** (`AppConfig`).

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

### 2.2 SOLID Design Principles Applied
- **Single Responsibility (SRP):** Each C++ header encapsulates one distinct architectural responsibility (configuration singleton, entity factory, ranking strategy, event observer, or middleware decorator).
- **Open/Closed (OCP):** Adding a new content subtype, feed sort strategy, or publish observer requires only implementing the abstract base class (`= 0`) without modifying `ContentFeedService` or `ContentEventPublisher`.
- **Liskov Substitution (LSP):** All concrete `ContentItem`, `FeedSortStrategy`, `PublishObserver`, and `HandlerDecorator` classes cleanly uphold their base virtual contracts.
- **Dependency Inversion (DIP):** High-level pipelines depend exclusively on abstract C++ interfaces (`FeedSortStrategy`, `PublishObserver`, `RequestHandler`) managed via smart pointers (`std::unique_ptr`, `std::shared_ptr`).

---

## 3. Design-Pattern Functional Requirements

### `FR-SDP-01`: Singleton Pattern — Thread-Safe Configuration (`singleton.hpp`)
- **Class:** `club_cms::AppConfig` (`backend/cpp_patterns/include/singleton.hpp`).
- **Requirements:**
  - Copy and move constructors/assignment operators shall be explicitly deleted (`= delete`).
  - `AppConfig::getInstance()` shall protect lazy initialization with `std::mutex` (`std::lock_guard<std::mutex>`) and return a reference to the single instance, plus provide `resetForTesting()` for unit test isolation.

### `FR-SDP-02`: Factory Pattern — Polymorphic Content Hierarchy (`factory.hpp`)
- **Classes:** `ContentItem`, `NewsArticle`, `Announcement`, `ClubEvent`, `ContentFactory`.
- **Requirements:**
  - `ContentFactory::create()` and `ContentFactory::fromRecord()` shall return `std::unique_ptr<ContentItem>` bound to the matching `final` concrete product (`NewsArticle`, `Announcement`, or `ClubEvent`).
  - Pure virtual `validate()`, `typeMetadata()`, and `searchableText()` shall enforce subtype rules, reject unsafe (`javascript:` / `data:`) URLs, and reject malformed integer/date fields by throwing `ValidationException` (`400`).

### `FR-SDP-03`: Strategy Pattern — Interchangeable Feed Ranking (`strategy.hpp`)
- **Classes:** `FeedSortStrategy`, `NewestFirstStrategy`, `FeaturedPriorityStrategy`, `UpcomingEventStrategy`, `PopularViewsStrategy`, `StrategyRegistry`, `ContentFeedService`.
- **Requirements:**
  - `ContentFeedService` shall hold `std::unique_ptr<FeedSortStrategy>` and support runtime strategy swapping via `setStrategy()`.
  - `FeaturedPriorityStrategy` shall ignore expired announcements (`expiresAt < nowIso`), and `UpcomingEventStrategy` shall sort upcoming events ascending ahead of non-events and past events.

### `FR-SDP-04`: Observer Pattern — Fault-Isolated Event Broadcasting (`observer.hpp`)
- **Classes:** `ContentLifecycleEvent`, `PublishObserver`, `ContentEventPublisher`, `AuditLogObserver`, `SnsSubscriberObserver`, `CloudFrontInvalidationObserver`, `CloudWatchMetricObserver`.
- **Requirements:**
  - `ContentEventPublisher` shall support `attach()`, `detach()`, and `notify(const ContentLifecycleEvent&)`.
  - `notify()` shall catch `const std::exception&` per observer so one observer failure records a non-fatal warning without aborting remaining observers.

### `FR-SDP-05`: Decorator Pattern — Composable Middleware Pipeline (`decorator.hpp`)
- **Classes:** `RequestHandler`, `HandlerDecorator`, `StructuredLoggingDecorator`, `ErrorBoundaryDecorator`, `CognitoAuthDecorator`, `SchemaValidationDecorator`.
- **Requirements:**
  - `HandlerDecorator` shall inherit from `RequestHandler` and compose `std::unique_ptr<RequestHandler> wrapped_`.
  - `StructuredLoggingDecorator` shall measure latency via `std::chrono::steady_clock` outside `ErrorBoundaryDecorator`, while `CognitoAuthDecorator` and `SchemaValidationDecorator` enforce authentication and required JSON keys.

---

## 4. Class & Interface Contracts

| Pattern | Abstract Interface (`= 0`) | Concrete Subclasses | Key Smart-Pointer / Contract Signatures |
| :--- | :--- | :--- | :--- |
| **Singleton** | `AppConfig` | Single shared instance | `static AppConfig& getInstance()` |
| **Factory** | `ContentItem` | `NewsArticle`, `Announcement`, `ClubEvent` | `static std::unique_ptr<ContentItem> create(...)` |
| **Strategy** | `FeedSortStrategy` | `NewestFirst`, `FeaturedPriority`, `UpcomingEvent`, `PopularViews` | `virtual vector<shared_ptr<ContentItem>> sort(...) const = 0` |
| **Observer** | `PublishObserver` | `AuditLog`, `SnsSubscriber`, `CloudFrontInvalidation`, `CloudWatchMetric` | `virtual void update(const ContentLifecycleEvent&) = 0` |
| **Decorator** | `RequestHandler`, `HandlerDecorator` | `StructuredLogging`, `ErrorBoundary`, `CognitoAuth`, `SchemaValidation` | `virtual ApiResponse handle(ApiRequest&) = 0` |

---

## 5. Non-Functional Quality Requirements

| ID | Quality Attribute | Requirement |
| :--- | :--- | :--- |
| `NFR-MEM-01` | RAII Memory Safety | The C++17 codebase shall use `std::unique_ptr` and `std::shared_ptr` exclusively for dynamic ownership with **zero** manual `new`/`delete` leaks. |
| `NFR-THR-01` | Thread Safety | `AppConfig::getInstance()` shall synchronize initialization via `std::mutex`, and ID generation shall use `thread_local std::mt19937_64`. |
| `NFR-SEC-01` | Input & URL Safety | `ContentFactory` shall reject `javascript:` / `data:` URLs and malformed integers/dates with `ValidationException`; `ErrorBoundaryDecorator` shall mask unexpected 500 messages. |
| `NFR-TST-01` | Standalone Compilation | All 5 patterns shall compile cleanly with `-std=c++17 -Wall -Wextra` and zero external C++ libraries. |

---

## 6. Pattern-to-Code & Test Traceability Matrix

| Requirement | C++17 Implementation Header | C++17 & Bridge Verification |
| :--- | :--- | :--- |
| `FR-SDP-01` (Singleton) | `backend/cpp_patterns/include/singleton.hpp` | `test_patterns.cpp::testSingleton()` |
| `FR-SDP-02` (Factory) | `backend/cpp_patterns/include/factory.hpp` | `test_patterns.cpp::testFactory()` + `test_cpp_bridge.py` |
| `FR-SDP-03` (Strategy) | `backend/cpp_patterns/include/strategy.hpp` | `test_patterns.cpp::testStrategy()` + `test_cpp_bridge.py` |
| `FR-SDP-04` (Observer) | `backend/cpp_patterns/include/observer.hpp` | `test_patterns.cpp::testObserver()` + `test_cpp_bridge.py` |
| `FR-SDP-05` (Decorator) | `backend/cpp_patterns/include/decorator.hpp` | `test_patterns.cpp::testDecorator()` + `test_cpp_bridge.py` |
