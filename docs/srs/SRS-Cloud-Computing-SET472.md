<div align="center">

![Egyptian Chinese University Logo](../assets/ecu-logo.png)

# EGYPTIAN CHINESE UNIVERSITY (ECU)
### Faculty of Engineering & Technology — Cloud Computing (SET 472)

# Software Requirements Specification (SRS)
## Project No. 1: Nova Campus Club Website & Serverless CMS

**Standard:** IEEE Std 830-1998 / ISO/IEC/IEEE 29148  
**Version:** 1.0  
**Date:** December 2026

</div>

---

### Team Roster (Cloud Computing — SET 472)

| # | Student Name | University ID |
| :- | :--- | :--- |
| 1 | **Yousef Badawy** | `192200387` |
| 2 | **Ahmed Essam** | `192200358` |
| 3 | **Abdelrahman Wahid** | `192200397` |
| 4 | **Mohamed Ali** | `122300001` |
| 5 | **Mohamed Khaled** | `122300017` |

---

## Table of Contents
1. [Introduction](#1-introduction)
2. [Overall Description](#2-overall-description)
3. [System Features & Functional Requirements](#3-system-features--functional-requirements)
4. [External Interface Requirements](#4-external-interface-requirements)
5. [Non-Functional Requirements](#5-non-functional-requirements)
6. [Cloud Rubric Compliance & Monthly Cost Estimate](#6-cloud-rubric-compliance--monthly-cost-estimate)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the cloud architecture, functional capabilities, security controls, observability targets, and automation pipelines for **Nova Campus Club — University Club Website & Serverless CMS**, fulfilling **Project No. 1** of the **SET 472 Cloud Computing** curriculum at the **Egyptian Chinese University (ECU)**.

### 1.2 Scope
The system provides a dual-interface cloud web application:
- **Public Club Portal:** A static Single-Page Application (SPA) hosted on private **Amazon S3** object storage and delivered globally over HTTPS via **Amazon CloudFront** with Origin Access Control (OAC). Visitors browse club news, urgent announcements, upcoming campus events, and subscribe to email alerts.
- **Serverless Admin CMS:** A protected officer studio (`/admin`) backed by **Amazon Cognito** authentication, **Amazon API Gateway (HTTP API)**, **AWS Lambda (Python 3.12 ARM64)**, **Amazon DynamoDB**, **S3 Presigned PUT URLs**, **Amazon SNS**, and **Amazon CloudWatch**, provisioned via **AWS SAM** (`infra/template.yaml`) and redeployed automatically via **GitHub Actions** on every push to `main`.

### 1.3 Definitions, Acronyms, and Abbreviations
- **CMS:** Content Management System
- **CDN:** Content Delivery Network (Amazon CloudFront)
- **OAC:** Origin Access Control (secures S3 origin so only CloudFront can read objects)
- **IaC:** Infrastructure as Code (AWS Serverless Application Model / CloudFormation)
- **JWT:** JSON Web Token (issued by Amazon Cognito)
- **SSE:** Server-Side Encryption (AES-256 on S3 and DynamoDB)
- **GSI:** Global Secondary Index (`StatusCreatedAtIndex`, `SlugIndex`, `EntityTimestampIndex`)

### 1.4 References
- Repository Infrastructure Template: `infra/template.yaml`
- CI/CD Pipeline Workflow: `.github/workflows/deploy.yml`
- Scalability Load Test Script: `loadtest/locustfile.py`
- Cloud Rubric & Cost Analysis: `docs/architecture/cloud-rubric-and-cost.md`

---

## 2. Overall Description

### 2.1 Product Perspective
The application operates as a 100% serverless, pay-per-use cloud-native system across **8 managed AWS services**:
1. **Amazon S3** — Private encrypted storage for static SPA assets (`index.html`, JS/CSS bundles, `/images/*`) and uploaded cover media (`/media/*`).
2. **Amazon CloudFront** — Global edge CDN enforcing HTTPS (`redirect-to-https`), caching static assets, running `SpaRoutingFunction` (`viewer-request`) for SPA navigation, and proxying `/api/*` with caching disabled.
3. **Amazon API Gateway (HTTP API v2)** — Throttled REST entrypoint (`25 RPS / 50 burst`) with Cognito JWT authorization on admin endpoints.
4. **AWS Lambda (Python 3.12 ARM64)** — Stateless serverless compute executing CMS business logic.
5. **Amazon DynamoDB** — On-Demand (`PAY_PER_REQUEST`) NoSQL database storing `ClubContentTable` and `ClubAuditTable`.
6. **Amazon Cognito** — Managed User Pool authenticating club officers.
7. **Amazon SNS** — Separated topics for public newsletter alerts (`ClubUpdatesTopic`) and internal operational alarms (`ClubOpsAlertsTopic`).
8. **Amazon CloudWatch** — Live operations dashboard (`ClubCmsOperationsDashboard`) and metric alarms (`LambdaErrorsAlarm`, `LambdaP95LatencyAlarm`).

```mermaid
flowchart LR
    Visitor["Public Visitor"] -->|"HTTPS GET"| CF["Amazon CloudFront CDN + SpaRoutingFunction"]
    Officer["Club Officer"] -->|"HTTPS"| CF
    Officer -->|"Cognito JWT"| Cog["Amazon Cognito User Pool"]
    CF -->|"OAC Private Read"| S3["Amazon S3 (Encrypted)"]
    CF -->|"/api/* (No Cache)"| APIGW["API Gateway HTTP API"]
    APIGW -->|"Invoke"| Lambda["AWS Lambda (Python 3.12 ARM64)"]
    Lambda -->|"CRUD + GSI Query"| DDB["Amazon DynamoDB (SSE)"]
    Lambda -->|"Presigned PUT"| S3
    Lambda -->|"Publish News"| SNS["SNS ClubUpdatesTopic"]
    Lambda -->|"Invalidate Edge"| CF
    Lambda -->|"Custom Metrics"| CW["CloudWatch Dashboard + Alarms"]
    CW -->|"Ops Alert"| OpsSNS["SNS ClubOpsAlertsTopic"]
```

### 2.2 Cloud Service Model & Deployment Model
- **Cloud Deployment Model — Public Cloud (AWS):** All compute, storage, CDN, authentication, database, and observability resources run on Amazon Web Services' multi-tenant public cloud infrastructure (`us-east-1` default), accessible globally via a public HTTPS CloudFront URL (`https://<distribution-id>.cloudfront.net`).
- **Cloud Service Model — Serverless / FaaS + Managed PaaS:**
  - **FaaS (Function-as-a-Service):** `AWS Lambda` (`CmsApiFunction`, Python 3.12 ARM64) executes event-driven backend API logic on demand with zero persistent VMs or OS patching.
  - **Managed PaaS / Cloud Services:** `Amazon S3` (object storage), `Amazon CloudFront` (CDN), `API Gateway HTTP API`, `Amazon DynamoDB` (managed NoSQL), `Amazon Cognito` (managed identity/auth), `Amazon SNS` (pub/sub messaging), and `Amazon CloudWatch` (telemetry & alerting).
  - **Rationale:** Combining FaaS + Managed PaaS eliminates idle server costs (**$0.00/mo** Free Tier), removes OS administration overhead, and provides automatic horizontal scaling under traffic spikes.

### 2.3 User Classes and Characteristics
| User Class | Authentication | Primary Responsibilities |
| :--- | :--- | :--- |
| **Public Visitor** | Unauthenticated (Public) | Browse homepage, news, events, view article details, sort feeds, subscribe email to club alerts. |
| **Club Officer (Admin)** | Cognito User Pool JWT | Sign in to `/admin`, upload cover images directly to S3, create/edit/publish/unpublish/delete posts, inspect activity audit log. |
| **Cloud / DevOps Maintainer** | AWS IAM + SAM CLI | Deploy stack via `sam build` & `sam deploy --guided`, sync static frontend to S3, monitor CloudWatch dashboards, run Locust load tests. |

### 2.4 Operating Environment & Constraints
- **Cloud Runtime:** AWS Region (default `us-east-1`), Python 3.12 on ARM64 Graviton2 Lambda (`256 MB` memory, `15s` timeout).
- **Client Browsers:** Modern evergreen desktop and mobile browsers (Chrome, Edge, Safari, Firefox) at `375px` to `1440px+` viewports.
- **Cost Constraint:** Must operate within **AWS Free Tier (~$0.00/month)** at university club scale (~10,000 views/month).

---

## 3. System Features & Functional Requirements

### `FR-CLD-01`: Static Frontend Hosting & Edge CDN Delivery
- **Description:** The React + TypeScript + Vite production bundle (`frontend/dist/`) shall be stored in a private Amazon S3 bucket (`FrontendAndMediaBucket`) and served exclusively via Amazon CloudFront (`ClubDistribution`).
- **Routing Rule:** `SpaRoutingFunction` (`cloudfront-js-2.0`) shall rewrite extensionless SPA paths (e.g., `/news`, `/events`, `/admin`) to `/index.html` without masking `/api/*`, `/media/*`, or `/images/*` HTTP status codes.

### `FR-CLD-02`: Public Club Portal & Dynamic Feed Retrieval
- **Description:** Visitors shall view published `news`, `announcement`, and `event` items via `GET /api/content` with optional `type`, `sort` (`newest`, `featured`, `upcoming`, `popular`), and keyword `q` query parameters.
- **Expiration & Draft Isolation:** Draft items (`status == "DRAFT"`) and expired announcements (`expires_at < now`) shall never be returned by public endpoints.

### `FR-CLD-03`: O(1) Content Lookup & Atomic View Tracking
- **Description:** `GET /api/content/{identifier}` shall resolve items by primary key `id` or via the DynamoDB `SlugIndex` GSI in O(1) time.
- **Atomicity:** View increments shall execute `ADD #views :inc` with `ConditionExpression="attribute_exists(id)"` to prevent phantom records on concurrent deletes.

### `FR-CLD-04`: Serverless Officer Authentication
- **Description:** All `/api/admin/*` routes shall require a valid Cognito `IdToken` verified at API Gateway (`CognitoAuthorizer`) and validated inside Lambda (`CognitoAuthDecorator`).
- **Local Development Mode:** When `CMS_ENV=local`, local logins (`POST /api/auth/local-login`) issue HMAC-SHA256 signed expiring tokens.

### `FR-CLD-05`: Content Management Lifecycle & Audit Trail
- **Description:** Authenticated officers shall create (`POST /api/admin/content`), edit or transition `DRAFT <-> PUBLISHED` (`PUT /api/admin/content/{id}`), and delete (`DELETE /api/admin/content/{id}`) items.
- **Auditability:** Every lifecycle mutation shall write an immutable record (`CREATED`, `UPDATED`, `PUBLISHED`, `UNPUBLISHED`, `DELETED`) into `ClubAuditTable`.

### `FR-CLD-06`: Direct Browser-to-S3 Media Uploads
- **Description:** `POST /api/admin/uploads/presign` shall validate allowed image MIME types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) and return a 300-second SigV4 Presigned `PUT` URL scoped to `media/<uuid>-<filename>` inside `FrontendAndMediaBucket`.

### `FR-CLD-07`: Subscriber Email Notifications & Cache Invalidation
- **Description:** Visitors subscribing via `POST /api/subscribe` shall be subscribed to `ClubUpdatesTopic` (`Protocol="email"`). Publishing an item shall broadcast an email notification to subscribers and trigger a CloudFront invalidation for `["/", "/index.html", "/media/*"]` (resolving the distribution ID via SSM Parameter `CloudFrontDistributionIdParam`).

### `FR-CLD-08`: Automated CI/CD Redeployment
- **Description:** Every push to `main` in GitHub shall execute `.github/workflows/deploy.yml` to run backend tests (`pytest`), build `frontend/dist`, deploy `infra/template.yaml` via `sam deploy`, sync static assets to S3 (`aws s3 sync --delete --exclude "media/*"`), and invalidate CloudFront (`/*`).

---

## 4. External Interface Requirements

### 4.1 REST API Interface (`/api/*`)
| Method & Path | Auth | Request / Query | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | None | `200 {status, service, env, storage_mode}` |
| `GET /api/content` | Public | `?type=&sort=&q=` | `200 {items, count, sort}` |
| `GET /api/content/{identifier}` | Public | `?track_view=true\|false` | `200 {item}` / `404` |
| `POST /api/subscribe` | Public | `{email}` | `201 {email, status, message}` / `400` |
| `GET /api/admin/content` | Cognito JWT | `?sort=&status=` | `200 {items, stats, recent_audits}` / `401` |
| `POST /api/admin/content` | Cognito JWT | Polymorphic JSON payload | `201 {item, warnings}` / `400` / `401` |
| `PUT /api/admin/content/{id}` | Cognito JWT | Partial or full update JSON | `200 {item, warnings}` / `400` / `404` |
| `DELETE /api/admin/content/{id}` | Cognito JWT | Path param `id` | `200 {deleted_id, warnings}` / `404` |
| `POST /api/admin/uploads/presign` | Cognito JWT | `{filename, content_type}` | `200 {upload_url, public_url, object_key}` |

### 4.2 Database Interface (DynamoDB)
- **`ClubContentTable`:** `PK = id (S)`; GSIs `StatusCreatedAtIndex (status, created_at)` and `SlugIndex (slug)`.
- **`ClubAuditTable`:** `PK = audit_id (S)`; GSI `EntityTimestampIndex (entity_type, timestamp)`.

---

## 5. Non-Functional Requirements

| ID | Category | Requirement |
| :--- | :--- | :--- |
| `NFR-SEC-01` | Transport Security | All HTTP traffic shall redirect to HTTPS (TLS 1.2+) at CloudFront (`ViewerProtocolPolicy: redirect-to-https`). |
| `NFR-SEC-02` | Encryption at Rest | `FrontendAndMediaBucket` shall enforce `AES256` SSE; `ClubContentTable` and `ClubAuditTable` shall enforce DynamoDB SSE (`SSEEnabled: true`). |
| `NFR-SEC-03` | Least-Privilege IAM | S3 public access shall be 100% blocked (`OAC` only); Lambda IAM policy shall restrict S3 writes to `media/*`, SSM reads to `/${StackName}/cloudfront-distribution-id`, and CloudWatch metrics to namespace `CloudClubCMS`. |
| `NFR-SEC-04` | Abuse & Topic Isolation | HTTP API shall enforce `ThrottlingRateLimit: 25` / `ThrottlingBurstLimit: 50`; operational CloudWatch alarms shall use `ClubOpsAlertsTopic`, isolated from public `ClubUpdatesTopic`. |
| `NFR-PERF-01` | Scalability | Static assets shall serve from CloudFront Edge Cache; Lambda and DynamoDB (`PAY_PER_REQUEST`) shall auto-scale under `loadtest/locustfile.py` (`50` concurrent users) with `0%` 5xx errors. |
| `NFR-OBS-01` | Monitoring & Alerting | CloudWatch Dashboard `*-operations` shall display Lambda Invocations, Errors, Duration `p50/p95`, and custom `ContentLifecycleEvents`; Alarms shall fire on `Errors >= 3` or `p95 > 2500ms`. |
| `NFR-COST-01` | Cost Efficiency | Total monthly operating cost at 10,000 views/month shall remain **$0.00/mo** within AWS Free Tier (~$0.46/mo post-12-month free tier). |

---

## 6. Cloud Rubric Compliance & Monthly Cost Estimate

| SET 472 Rubric Requirement | Verification Artifact |
| :--- | :--- |
| Publicly accessible application | CloudFront HTTPS URL (`Outputs.CloudFrontUrl`) |
| >= 3 cloud services | 8 AWS services (`S3`, `CloudFront`, `API Gateway`, `Lambda`, `DynamoDB`, `Cognito`, `SNS`, `CloudWatch`) |
| Auth, encryption & IAM | Cognito JWT, OAC private S3, TLS 1.2+, AES-256/SSE, least-privilege SAM IAM |
| Scalability & load test | `loadtest/locustfile.py` (60% home/feed, 25% detail, 15% events) |
| Monitoring dashboard & alert | `ClubCmsOperationsDashboard` + `LambdaErrorsAlarm` + `LambdaP95LatencyAlarm` |
| CI/CD or IaC | Both `infra/template.yaml` (SAM) and `.github/workflows/deploy.yml` |
| Architecture, service & deployment model, cost estimate | Architecture diagram + Public Cloud (AWS) + Serverless FaaS/Managed PaaS model + **$0.00/mo** Free Tier (~$0.46/mo post-free-tier) |
