# Nova Campus Club — University Website & Serverless CMS

**SET 472 Cloud Computing (Project No. 1)** integrated with **Software Design Patterns**.

A colorful, image-rich university club portal and serverless CMS built with:
- **Static Frontend + Edge CDN:** React 18 + TypeScript + Vite + Tailwind CSS hosted in a private, encrypted **Amazon S3** bucket behind **Amazon CloudFront (OAC + SPA Router + HTTPS)**.
- **Serverless OOP Backend:** Python 3.12 on **AWS Lambda** behind throttled **API Gateway HTTP API**, persisting content & audit logs in **Amazon DynamoDB** (`SlugIndex` + `StatusCreatedAtIndex` GSIs), issuing **S3 Presigned PUT URLs** for cover images, authenticating officers with **Amazon Cognito**, sending subscriber alerts via **Amazon SNS**, and monitoring health via **Amazon CloudWatch**.
- **5 Pragmatic GoF Design Patterns:** **Singleton**, **Factory**, **Strategy**, **Observer**, and **Decorator** implemented cleanly in `backend/src/patterns/`.
- **IaC + CI/CD + Load Testing:** Provisioned via **AWS SAM** (`infra/template.yaml`), automatically tested & deployed via **GitHub Actions** (`.github/workflows/deploy.yml`), and scalability-tested with **Locust** (`loadtest/locustfile.py`).

---

## Documentation Index

- **Brainstorming Specification:** [docs/specs/cloud-club-cms-spec.md](docs/specs/cloud-club-cms-spec.md)
- **Design Patterns Defense Guide (UML + Code Map):** [docs/architecture/design-patterns-guide.md](docs/architecture/design-patterns-guide.md)
- **Cloud Rubric Alignment & Monthly Cost Estimate:** [docs/architecture/cloud-rubric-and-cost.md](docs/architecture/cloud-rubric-and-cost.md)
- **UI/UX Design System:** [design-system/cloud-ai-builders-club/MASTER.md](design-system/cloud-ai-builders-club/MASTER.md)

---

## Quickstart: Run Locally (Zero AWS Account Required)

The repository runs completely offline out of the box using a local API Gateway bridge (`backend/local_server.py`) and seeded JSON persistence.

### 1. Start the Serverless Backend Bridge
```powershell
python backend/local_server.py
```
Runs at `http://127.0.0.1:8000` (with local cover image uploads saved to `backend/data/uploads/`).

### 2. Start the Frontend Dev Server
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

**Demo Officer Credentials (Local Dev Mode):**
- **URL:** `http://localhost:5173/admin/login`
- **Email:** `admin@novaclub.edu`
- **Password:** `Admin123!`

---

## Automated Tests

```powershell
# Backend GoF Patterns, Security & DynamoDB Tests
python -m unittest discover -s backend/tests -v

# Frontend TypeScript & Vite Static Bundle Build
cd frontend
npm run build
```

---

## Deploying to AWS (Manual SAM or GitHub Actions CI/CD)

### Option A: Automated CI/CD on Every Push (`main`)
1. Push this repository to GitHub.
2. In **GitHub Repository Settings -> Secrets and variables -> Actions**:
   - **Secrets:**
     - `AWS_ACCESS_KEY_ID`
     - `AWS_SECRET_ACCESS_KEY`
     - `AWS_REGION` (e.g., `us-east-1`)
     - `ALERT_EMAIL` (optional email for CloudWatch Operational Alarms)
   - **Variables:**
     - `ENABLE_AWS_DEPLOY` = `true`
3. Every push to `main` automatically runs tests, deploys the AWS SAM stack, builds `frontend/dist` with your live Cognito client ID, syncs S3, and invalidates CloudFront.

### Option B: Manual Deploy via AWS SAM CLI
```powershell
sam build -t infra/template.yaml
sam deploy --guided --capabilities CAPABILITY_IAM
```

### Post-Deploy Step: Create Your First Cognito Admin User
Replace `<USER_POOL_ID>` with the `CognitoUserPoolId` stack output:
```powershell
aws cognito-idp admin-create-user --user-pool-id <USER_POOL_ID> --username admin@novaclub.edu --user-attributes "Name=email,Value=admin@novaclub.edu" "Name=email_verified,Value=true"
aws cognito-idp admin-set-user-password --user-pool-id <USER_POOL_ID> --username admin@novaclub.edu --password "YourStrongPassword123!" --permanent
```

---

## Running the Scalability Load Test (SET 472 Rubric)

```powershell
pip install locust
locust -f loadtest/locustfile.py --headless -u 50 -r 10 -t 2m --host https://<your-cloudfront-domain> --csv=loadtest/results
```
Then open **CloudWatch -> Dashboards -> `nova-club-cms-prod-operations`** in the AWS Console to capture live Invocation, Latency p95, Error, and Custom Metric screenshots for your report.
