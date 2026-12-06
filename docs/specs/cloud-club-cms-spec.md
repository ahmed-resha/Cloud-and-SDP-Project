# Cloud & AI Builders Club — Serverless CMS Specification

## 1. Goal & Project Scope

**Project Name:** Cloud & AI Builders Club — Serverless Website & CMS  
**Courses Integrated:**
1. **Cloud Computing (SET 472)** — Project No. 1: *Club Website with a CMS* (Static front end on object storage + CDN, serverless admin panel, NoSQL database, CI/CD redeploy on every push, security/IAM, scalability/load testing, observability, and cost estimation).
2. **Software Design Patterns** — Pragmatic application of **5 GoF Design Patterns** (*Singleton, Factory, Strategy, Observer, Decorator*) implemented in clean Python 3.12 OOP (`abc.ABC` interfaces), where each pattern directly solves a concrete cloud or CMS responsibility without artificial complexity.

**Target Audience:**
- **Public Visitors (Students, Faculty, Sponsors):** Read club news, check urgent announcements, discover upcoming workshops/events, and subscribe to email alerts.
- **Club Administrators (President, Content Leads):** Authenticate securely, upload cover images directly to S3, author/edit drafts, publish updates, monitor audit trails, and trigger automated subscriber notifications.

---

## 2. Functional & Non-Functional Requirements

### 2.1 Functional Requirements

#### Public Club Portal (Static SPA via CloudFront CDN)
- **Home (`/`):** Displays club overview, active urgent announcement banner (if `priority == "URGENT"` and unexpired), featured news card, next upcoming event spotlight, and an **Email Alert Subscription** widget connected to Amazon SNS.
- **News & Announcements (`/news`):** Lists all published `news` and `announcement` items with instant keyword search, type filtering, and a live **Sort Mode** selector (`newest`, `featured`, `popular`) backed by the backend Strategy Pattern.
- **Events & Workshops (`/events`):** Lists published `event` items with Upcoming/Past filtering, event date, location, seat capacity, and external RSVP/registration links, supporting `upcoming` sorting.
- **Content Detail (`/content/:slug`):** Renders full Markdown body, CloudFront-served cover image, author/date/tag metadata (or priority/event metadata), and increments view count via `GET /api/content/{id_or_slug}`.
- **About & Subscribe (`/about`):** Presents club mission, leadership roles, and the SNS email subscription form.

#### Serverless Admin CMS (`/admin`)
- **Admin Sign-In (`/admin/login`):** Authenticates via Amazon Cognito User Pool JWT (with an explicit local development auth mode when running `local_server.py` offline).
- **CMS Dashboard (`/admin`):** Displays KPI cards (*Published Items*, *Drafts*, *Upcoming Events*, *Total Views*), a filterable content management table with quick Publish / Unpublish / Edit / Delete actions, and a chronological **Audit Trail** feed.
- **Polymorphic Content Studio (`/admin/editor/:id?`):** Adapts form fields dynamically based on `content_type`:
  - `news`: `summary`, `author_name`, `tags`, `reading_time_min`
  - `announcement`: `priority` (`INFO`, `IMPORTANT`, `URGENT`), `expires_at`, `is_pinned`
  - `event`: `event_date`, `location`, `capacity`, `registration_url`
  - Includes **Cover Image Upload** via S3 Presigned `PUT` URL, live Markdown preview, **Save as Draft**, and **Publish Now** (firing the Observer pipeline).

### 2.2 Non-Functional Requirements & SET 472 Rubric Alignment

| Rubric Criterion | Requirement & Implementation |
| :--- | :--- |
| **1. Publicly Accessible App** | Public HTTPS endpoint served globally via Amazon CloudFront (`https://<distribution-id>.cloudfront.net`). |
| **2. >= 3 Cloud Services** | Uses **8 managed AWS services**: S3, CloudFront, API Gateway HTTP API, Lambda, DynamoDB, Cognito, SNS, and CloudWatch. |
| **3. Auth, Encryption & IAM** | Cognito JWT authorizer on `/api/admin/*` + backend `CognitoAuthDecorator`; private S3 bucket accessed strictly via CloudFront Origin Access Control (OAC); SSE-S3 and DynamoDB server-side encryption at rest; HTTPS TLS 1.2+ in transit; least-privilege per-resource IAM role in SAM. |
| **4. Scalability & Load Test** | Serverless auto-scaling across CloudFront edge, Lambda concurrency, and DynamoDB `PAY_PER_REQUEST`, validated with `loadtest/locustfile.py`. |
| **5. Monitoring & Alerts** | AWS SAM provisions `ClubCmsOperationsDashboard` in CloudWatch (Lambda invocations, duration p95, errors, custom `ContentLifecycleEvents` metric) + CloudWatch Alarms (`Errors >= 3` or `Duration p95 > 2500ms`) notifying admins via dedicated `ClubOpsAlertsTopic`. |
| **6. CI/CD & IaC** | Full IaC in `infra/template.yaml` (AWS SAM) + GitHub Actions workflow (`.github/workflows/deploy.yml`) running tests, building static assets, deploying SAM, syncing S3, and invalidating CloudFront on every push to `main`. |
| **7. Architecture & Cost** | Architecture diagrams + itemized monthly cost estimate targeting **~$0.00/month** on AWS Free Tier (~$0.45/month after 12-month free tier). |

---

## 3. User Flow & Screen Specifications

```mermaid
flowchart LR
    subgraph Public["Public Club Portal (CDN Cached)"]
        Home["/ Home: Hero, Urgent Banner, Spotlight"]
        News["/news News and Announcements"]
        Events["/events Events and Workshops"]
        Detail["/content/:slug Article or Event Detail"]
        About["/about Club Info and SNS Subscribe"]
    end

    subgraph Admin["Serverless Admin CMS (/admin)"]
        Login["/admin/login Cognito Sign-In"]
        Dash["/admin Dashboard: KPIs, Table, Audit Feed"]
        Editor["/admin/editor/:id Polymorphic Studio"]
    end

    Home --> News
    Home --> Events
    Home --> Detail
    Home --> About
    News --> Detail
    Events --> Detail
    Login -->|"Valid JWT"| Dash
    Dash --> Editor
```

### Screen Breakdown
1. **Navbar & Urgent Banner (Shared Layout):** Responsive navigation (`Home`, `News`, `Events`, `About`, `Admin CMS`) plus a dismissible top alert bar whenever an unexpired `URGENT` announcement is published.
2. **HomePage:** Hero banner with club CTA, Featured News grid (top 3), Upcoming Event card, and inline SNS Newsletter Subscription card (`POST /api/subscribe`).
3. **NewsPage & EventsPage:** Search bar, type/status tabs, `SortSelector` dropdown (`Newest`, `Featured`, `Upcoming`, `Most Viewed`), and responsive `ContentCard` grid.
4. **ContentDetailPage:** Breadcrumb navigation, cover media (`cover_image_url`), metadata badges, sanitized Markdown viewer, and share/registration CTA.
5. **AdminLoginPage:** Cognito email/password sign-in form (plus one-click local demo credentials banner when `VITE_AUTH_MODE=local`).
6. **AdminDashboardPage:** 4 KPI summary cards, status filter (`ALL`, `PUBLISHED`, `DRAFT`), content table with inline Publish/Edit/Delete buttons, and recent `ClubAuditTable` entries.
7. **ContentEditorPage:** Content type switcher (`news | announcement | event`), shared fields (`title`, `body_markdown`, `featured`, `cover_image_url`), direct S3 presigned image uploader (`POST /api/admin/uploads/presign` followed by `PUT` to S3), type-specific inputs, split Markdown preview, and `Save Draft` / `Publish` actions.

---

## 4. Cloud Architecture & Tech Stack

```mermaid
flowchart LR
    Visitor["Visitor Browser"] -->|"HTTPS GET"| CF["Amazon CloudFront CDN"]
    Admin["Club Admin Browser"] -->|"HTTPS"| CF
    Admin -->|"Authenticate (JWT)"| Cog["Amazon Cognito User Pool"]

    CF -->|"Static SPA and /media/* (OAC)"| S3["Amazon S3 Bucket (Private, SSE)"]
    CF -->|"/api/* Requests"| APIGW["API Gateway HTTP API"]

    APIGW -->|"Invoke"| Lambda["AWS Lambda (Python 3.12 OOP CMS)"]
    Lambda -->|"CRUD and Audit"| DDB["Amazon DynamoDB (On-Demand, SSE)"]
    Lambda -->|"Presigned PUT URL"| S3
    Lambda -->|"Publish Alert"| SNS["Amazon SNS Topic"]
    Lambda -->|"Create Invalidation"| CF
    Lambda -->|"Logs and Custom Metrics"| CW["Amazon CloudWatch Dashboard"]
    CW -->|"Error or Latency Alarm"| SNS

    GH["GitHub Actions CI/CD"] -->|"sam deploy and s3 sync"| S3
    GH -->|"Deploy Function"| Lambda
```

### Selected Technology Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, `react-router-dom`, `react-markdown`, `lucide-react`.
- **Backend:** Python 3.12 on AWS Lambda (ARM64), standard library + runtime `boto3`, zero-dependency stdlib `ThreadingHTTPServer` adapter (`backend/local_server.py`) for local offline execution, `unittest` / `pytest` for automated testing.
- **Infrastructure & CI/CD:** AWS SAM (`infra/template.yaml`), GitHub Actions (`.github/workflows/deploy.yml`), Locust (`loadtest/locustfile.py`).

### Monthly Cloud Cost Estimate (10,000 Views / 50 Posts per Month)

| AWS Service | Estimated Monthly Usage | Free Tier Coverage | Estimated Cost |
| :--- | :--- | :--- | :--- |
| **Amazon S3** | 0.5 GB static + media, 5K requests | 5 GB, 20K GET, 2K PUT (12 months) | **$0.00 – $0.03** |
| **Amazon CloudFront** | 5 GB egress, 50K HTTPS requests | 1 TB egress + 10M requests/mo (Always Free) | **$0.00** |
| **API Gateway (HTTP API)** | 25K API invocations | 1M calls/mo (12 months), then $1.00/1M | **$0.00 – $0.03** |
| **AWS Lambda** | 25K invocations @ 256 MB, 150ms avg | 1M req + 400K GB-s/mo (Always Free) | **$0.00** |
| **Amazon DynamoDB** | < 0.1 GB storage, ~30K RCU/WCU | 25 GB + 25 RCU/WCU (Always Free) | **$0.00** |
| **Amazon Cognito** | 5–10 admin users | 10,000 MAUs (Always Free Lite tier) | **$0.00** |
| **Amazon SNS + CloudWatch** | ~500 emails, 1 dashboard, 2 alarms | 1,000 SNS emails, 3 dashboards, 10 alarms | **$0.00** |
| **Total Estimated Cost** | | | **~$0.00/mo** (Free Tier) / **~$0.45/mo** post-free-tier |

---

## 5. Pragmatic Software Design Patterns Architecture

Each of the 5 GoF patterns solves a specific cloud or CMS challenge cleanly in ~50–95 lines of Python:

1. **Singleton (`backend/src/patterns/singleton.py`) — `AppConfig` & `CloudClientManager`:**
   - **Problem Solved:** Re-creating `boto3` clients on every Lambda invocation wastes ~80–150ms of TLS/TCP handshake latency and memory.
   - **Design:** Thread-safe lazy singleton initialized once per warm Lambda container; provides `.dynamodb_resource()`, `.s3_client()`, `.sns_client()`, `.cloudfront_client()`, `.cloudwatch_client()`, `.ssm_client()` and `reset_for_testing()` for deterministic unit tests.
2. **Factory (`backend/src/patterns/factory.py`) — `ContentItem(ABC)` & `ContentFactory`:**
   - **Problem Solved:** Single-table DynamoDB stores 3 distinct entity types (`news`, `announcement`, `event`) with different required attributes and validation rules.
   - **Design:** `ContentFactory.create(content_type, payload)` and `ContentFactory.from_record(record)` instantiate `NewsArticle`, `Announcement`, or `ClubEvent`, running polymorphic `validate()` and `to_dict()` without scattered conditionals.
3. **Strategy (`backend/src/patterns/strategy.py`) — `FeedSortStrategy(ABC)` & `ContentFeedService`:**
   - **Problem Solved:** Visitors and admins need multiple interchangeable ranking rules (`newest`, `featured`, `upcoming`, `popular`).
   - **Design:** `ContentFeedService` delegates ordering to a `FeedSortStrategy` chosen via `StrategyRegistry.get(sort_key)` (`NewestFirstStrategy`, `FeaturedPriorityStrategy`, `UpcomingEventStrategy`, `PopularViewsStrategy`).
4. **Observer (`backend/src/patterns/observer.py`) — `PublishObserver(ABC)` & `ContentEventPublisher`:**
   - **Problem Solved:** Publishing or deleting content triggers 4 independent side effects (SNS subscriber email, CloudFront cache invalidation, DynamoDB audit logging, CloudWatch custom metrics) that must stay decoupled and fault-isolated.
   - **Design:** `ContentEventPublisher.notify(event)` fans out `ContentLifecycleEvent` notifications to attached observers, catching and logging observer errors individually so non-critical alerts never roll back a saved article.
5. **Decorator (`backend/src/patterns/decorator.py`) — `RequestHandler(ABC)` & `HandlerDecorator(ABC)`:**
   - **Problem Solved:** Public routes need uniform error handling and structured logging, while admin routes additionally require Cognito JWT verification and JSON body schema validation.
   - **Design:** Composable GoF object decorators (`ErrorBoundaryDecorator` → `StructuredLoggingDecorator` → `CognitoAuthDecorator` → `SchemaValidationDecorator`) wrap concrete `RequestHandler` endpoints cleanly.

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
        +ssm_client()
    }

    class ContentItem {
        <<abstract>>
        +id: str
        +title: str
        +slug: str
        +status: str
        +validate()* void
        +to_dict()* dict
    }
    class NewsArticle {
        +summary: str
        +author_name: str
        +tags: list
        +reading_time_min: int
    }
    class Announcement {
        +priority: str
        +expires_at: str
        +is_pinned: bool
    }
    class ClubEvent {
        +event_date: str
        +location: str
        +capacity: int
        +registration_url: str
    }
    class ContentFactory {
        +create(content_type: str, payload: dict)$ ContentItem
        +from_record(record: dict)$ ContentItem
    }
    ContentItem <|-- NewsArticle
    ContentItem <|-- Announcement
    ContentItem <|-- ClubEvent
    ContentFactory ..> ContentItem : creates

    class FeedSortStrategy {
        <<abstract>>
        +sort(items: list)* list
    }
    class NewestFirstStrategy
    class FeaturedPriorityStrategy
    class UpcomingEventStrategy
    class PopularViewsStrategy
    class ContentFeedService {
        -strategy: FeedSortStrategy
        +set_strategy(strategy: FeedSortStrategy)
        +rank(items: list) list
    }
    FeedSortStrategy <|-- NewestFirstStrategy
    FeedSortStrategy <|-- FeaturedPriorityStrategy
    FeedSortStrategy <|-- UpcomingEventStrategy
    FeedSortStrategy <|-- PopularViewsStrategy
    ContentFeedService --> FeedSortStrategy

    class PublishObserver {
        <<abstract>>
        +update(event: ContentLifecycleEvent)* void
    }
    class SnsSubscriberObserver
    class CloudFrontInvalidationObserver
    class AuditLogObserver
    class CloudWatchMetricObserver
    class ContentEventPublisher {
        -_observers: list
        +attach(observer: PublishObserver)
        +notify(event: ContentLifecycleEvent)
    }
    PublishObserver <|-- SnsSubscriberObserver
    PublishObserver <|-- CloudFrontInvalidationObserver
    PublishObserver <|-- AuditLogObserver
    PublishObserver <|-- CloudWatchMetricObserver
    ContentEventPublisher --> PublishObserver

    class RequestHandler {
        <<abstract>>
        +handle(request: ApiRequest)* ApiResponse
    }
    class HandlerDecorator {
        <<abstract>>
        #_wrapped: RequestHandler
        +handle(request: ApiRequest) ApiResponse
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

## 6. Data Model & REST API Contract

### 6.1 DynamoDB Tables

1. **`ClubContentTable`**
   - **Primary Key:** `id` (`S`, UUIDv4 string)
   - **Global Secondary Indexes:** `StatusCreatedAtIndex` (`PK = status`, `SK = created_at`) and `SlugIndex` (`PK = slug`) for O(1) public slug lookups.
   - **Shared Attributes:** `id`, `content_type` (`news` | `announcement` | `event`), `title`, `slug`, `body_markdown`, `cover_image_url`, `status` (`DRAFT` | `PUBLISHED`), `featured` (`BOOL`), `views` (`N`), `created_at` (ISO-8601), `updated_at` (ISO-8601), `published_at` (ISO-8601 | `null`), `created_by` (email).
   - **Type-Specific Attributes:**
     - `news`: `summary`, `author_name`, `tags` (`list[str]`), `reading_time_min` (`int`)
     - `announcement`: `priority` (`INFO` | `IMPORTANT` | `URGENT`), `expires_at` (ISO-8601 | `null`), `is_pinned` (`bool`)
     - `event`: `event_date` (ISO-8601), `location`, `capacity` (`int`), `registration_url`

2. **`ClubAuditTable`**
   - **Primary Key:** `audit_id` (`S`, UUIDv4 string)
   - **Global Secondary Index (`EntityTimestampIndex`):** `PK = entity_type` (`"CONTENT"`), `SK = timestamp` (`S`, ISO-8601)
   - **Attributes:** `audit_id`, `entity_type`, `action` (`CREATED` | `UPDATED` | `PUBLISHED` | `UNPUBLISHED` | `DELETED`), `content_id`, `content_title`, `content_type`, `actor_email`, `timestamp`.

### 6.2 REST API Endpoints (`/api/*`)

| Method & Endpoint | Auth | Patterns Exercised | Purpose |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | ErrorBoundary + Logging Decorator | Health check & mode indicator (`aws` vs `local`). |
| `GET /api/content` | Public | Decorator + Strategy + Factory + Singleton | List published content (`type`, `sort`, `q` filters). |
| `GET /api/content/{id_or_slug}` | Public | Decorator + Factory + Singleton | Fetch single published item and increment `views`. |
| `POST /api/subscribe` | Public | Decorator + Validation + Singleton | Subscribe visitor email to Amazon SNS club alerts topic. |
| `GET /api/admin/content` | Cognito JWT | AuthDecorator + Strategy + Factory | List all content (`DRAFT` + `PUBLISHED`), dashboard KPIs, and recent audit logs. |
| `POST /api/admin/content` | Cognito JWT | AuthDecorator + Validation + Factory + Observer | Create new content item as `DRAFT` or `PUBLISHED`. |
| `PUT /api/admin/content/{id}` | Cognito JWT | AuthDecorator + Validation + Factory + Observer | Update fields or transition `DRAFT` <-> `PUBLISHED` (fires observers on publish/update). |
| `DELETE /api/admin/content/{id}` | Cognito JWT | AuthDecorator + Observer | Delete item, write audit entry, and invalidate CloudFront edge cache. |
| `POST /api/admin/uploads/presign` | Cognito JWT | AuthDecorator + Validation + Singleton | Return S3 Presigned `PUT` URL + public CloudFront `/media/...` URL for cover image upload. |

---

## 7. Phased Implementation Roadmap

1. **Phase 1 — Backend OOP Core & Unit Tests (`backend/`):** Implement all 5 GoF patterns (`singleton.py`, `factory.py`, `strategy.py`, `observer.py`, `decorator.py`), `ContentRepository` (`DynamoDbContentRepository` + seeded `LocalJsonContentRepository`), `CmsService`, API handlers, `local_server.py`, and `pytest` tests.
2. **Phase 2 — Static React + TypeScript Frontend (`frontend/`):** Scaffold Vite + React + Tailwind SPA, typed API client, Cognito/local auth service, all 5 public pages, and all 3 admin CMS pages including S3 presigned image upload.
3. **Phase 3 — AWS SAM Infrastructure & Observability (`infra/`):** Author `infra/template.yaml` defining S3, CloudFront + OAC, Cognito User Pool, API Gateway HTTP API, ARM64 Python 3.12 Lambda, DynamoDB tables, SNS topic, and CloudWatch Dashboard + Alarms.
4. **Phase 4 — CI/CD, Load Testing & Report Documentation (`.github/`, `loadtest/`, `docs/`):** Create `.github/workflows/deploy.yml`, `loadtest/locustfile.py`, `docs/architecture/design-patterns-guide.md`, `docs/architecture/cloud-rubric-and-cost.md`, and `README.md`.
5. **Phase 5 — Verification:** Execute `pytest backend/tests -v`, `npm --prefix frontend run build`, and end-to-end local HTTP verification covering public reads, auth guards, Draft -> Publish observer execution, and frontend rendering.
