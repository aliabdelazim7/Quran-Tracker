# DevOps, Infrastructure & Site Reliability Engineering (SRE) Audit Report
# 'رحلتي مع القرآن' (Quran Tracker)

---

## 1. Executive Summary & Audit Overview

This document presents a comprehensive DevOps, Infrastructure, and Site Reliability Engineering (SRE) audit of **"رحلتي مع القرآن" (Quran Tracker)**. The audit evaluates the application's source code, CI/CD pipelines, production deployment topology on Vercel, database infrastructure on Supabase, disaster recovery plans, observability systems, migration strategies, and fault tolerance.

| Attribute | Audit Metric / Value |
|---|---|
| **Audit Date** | November 25, 2026 |
| **Audited Codebase** | `c:\Users\Administrator\Desktop\Ali_Unfiltered_Nvidia_Video\Ali_Unfiltered_Nvidia_Video\quran-app` |
| **Live Production Endpoint** | [https://quran-tracker-gamma.vercel.app](https://quran-tracker-gamma.vercel.app) |
| **GitHub Repository** | [https://github.com/aliabdelazim7/Quran-Tracker.git](https://github.com/aliabdelazim7/Quran-Tracker.git) |
| **Hosting Platform** | Vercel Serverless & Edge Network (Project: `quran-tracker` / `prj_RBRV6HshdC2hGOZCzNrHMMhfoXA3`) |
| **Database Platform** | Supabase Managed PostgreSQL 17.12 (`ycdaunpbtwxofbnakeek`, AWS `eu-west-1`) |
| **Backend Compute** | Serverless Architecture (Render service not deployed / not configured) |
| **Overall SRE Readiness Grade** | **C+ (Operational for MVP, Critical Vulnerabilities for Production Scale)** |

### Severity Distribution Summary

| Severity Level | Definition | Finding Count |
|---|---|:---:|
| **P0 (Critical)** | Immediate risk of deployment outage, data loss, unauthorized production push, or infrastructure suspension. | **4** |
| **P1 (High)** | Significant latency penalty, edge caching bypass, lack of rate limiting, or silent sync failures. | **5** |
| **P2 (Medium)** | Missing test compilation in build, CI/runtime environment drift, or performance saturation under load. | **5** |
| **P3 (Low)** | Environment variable documentation drift, hardcoded project domains in CSP, or external CDN dependency. | **3** |
| **Total Findings** | | **17** |

---

## 2. Infrastructure Architecture & Topology

```mermaid
flowchart TD
    subgraph ClientLayer["Clients & End Users (MENA / Global)"]
        Browser["Desktop & Mobile Browsers\nPWA Service Worker (Cache First)"]
        AudioWasm["OnnxRuntime WebAssembly\nIn-Browser Speech Inference"]
    end

    subgraph GitHubLayer["Version Control & CI (GitHub)"]
        Repo["aliabdelazim7/Quran-Tracker:main\n⚠️ NO BRANCH PROTECTION"]
        GHA["GitHub Actions Runner\nNode 22 (npm test, lint, build)\n⚠️ No DB Tests, No Env Vars"]
    end

    subgraph VercelEdge["Vercel Global Edge & Hosting"]
        EdgeCDN["Vercel Anycast Edge (e.g. FRA1)"]
        ProxyLayer["src/proxy.ts (Proxy / Middleware)\n- Security Headers\n⚠️ No Rate Limiting\n⚠️ Forces no-store on /api/*"]
        ServerlessFunc["Vercel Serverless Functions\n⚠️ Deployed in IAD1 (Washington DC)\n- /api/health\n- /api/quran/passage"]
    end

    subgraph SupabaseCloud["Supabase Managed Cloud (AWS eu-west-1 - Ireland)"]
        PostgREST["PostgREST HTTPS API & GoTrue Auth"]
        PgPooler["PgBouncer Pooler (Port 6543)"]
        PGPrimary["PostgreSQL 17.12 (Nano Tier)\n⚠️ 7-Day Inactivity Auto-Pause\n⚠️ Daily Snapshots Only (No PITR)"]
    end

    Browser -->|Direct HTTPS REST/Auth| PostgREST
    Browser -->|Static HTML/JS/CSS/WASM| EdgeCDN
    EdgeCDN --> ProxyLayer
    ProxyLayer --> ServerlessFunc
    ServerlessFunc -->|Transatlantic Latency (~800ms)| PostgREST
    PostgREST --> PgPooler
    PgPooler --> PGPrimary

    Repo -->|Automated CD on Push| VercelEdge
    Repo -->|Trigger CI| GHA
```

---

## 3. Comprehensive Finding Catalog

### 3.1 P0: Critical Findings

#### Finding DEVOPS-P0-01: Zero Branch Protection on Production Branch (`main`) Permitting Force-Pushes and Broken Commits
- **Severity**: **P0 (Critical)**
- **Component**: GitHub Repository / Release Governance
- **Evidence**:
  1. GitHub API query `gh api repos/aliabdelazim7/Quran-Tracker/branches/main/protection` returned:
     ```json
     {"message":"Branch not protected","status":"404"}
     ```
  2. GitHub Repository Rulesets query `gh api repos/aliabdelazim7/Quran-Tracker/rulesets` returned empty array `[]`.
  3. Git log verification confirms that 100% of commits were pushed directly to `main` without Pull Requests or Code Reviews.
  4. Inspection of GitHub Actions run history revealed **7 consecutive CI workflow failures** on `main` (Runs `45439438541` through `45498898235`). Because no branch protection existed, broken code was merged directly into `main`.
- **Reliability Impact**: Vercel triggers automatic production deployments on every push to `main`. When unverified code or broken commits land directly on `main`, Vercel immediately deploys them to production, risking user-facing 500 errors, broken routing, and service degradation. Furthermore, any contributor can force-push (`git push --force`) or delete the `main` branch.
- **Recommended Solution**:
  1. Enforce strict GitHub Branch Protection or Ruleset on `main`:
     - Require Pull Request before merging (minimum 1 approval).
     - Require status checks to pass before merging (`build-and-test` in `.github/workflows/ci.yml`).
     - Require branches to be up to date before merging.
     - Block force pushes (`allow_force_pushes: false`) and branch deletions (`allow_deletions: false`).
     - Restrict direct pushes to administrative override only.
- **Implementation Risk**: Low. Standardizes git workflow and prevents accidental production breaks.

---

#### Finding DEVOPS-P0-02: Decoupled, Manual-Only Database Migrations in CI/CD Causing Schema-Code Race Conditions
- **Severity**: **P0 (Critical)**
- **Component**: Database Migrations / CI/CD Lifecycle
- **Evidence**:
  1. Directory `supabase/migrations/` contains 4 forward-only migration files (`20261124_schema.sql`, `20261124_ayahs_population.sql`, `20261124_rbac_multi_role.sql`, `20261124_ai_recitation.sql`).
  2. Workflow `.github/workflows/ci.yml` contains zero database steps:
     ```yaml
     # ci.yml lines 25-32
     - name: Run unit & integration tests
       run: npm test
     - name: Run linter
       run: npm run lint
     - name: Build production bundle
       run: npm run build
     ```
  3. No migration runner, Supabase CLI integration, or automated deployment hook exists.
  4. There are NO rollback scripts (`down.sql`) in the repository.
- **Reliability Impact**: Application code and database schemas are completely decoupled in the delivery pipeline. If a developer pushes code that references a newly added column or table (e.g. `ai_recitation_sessions` or `can_view_ai_recitation_reports` added in commit `78e0dbf`), Vercel automatically deploys the frontend within 60 seconds. If an operator has not manually applied the SQL file via Supabase web SQL editor beforehand, all production queries to that endpoint instantly fail with PostgreSQL 42703 (undefined column) or 42P01 (undefined table).
- **Recommended Solution**:
  1. Incorporate Supabase CLI into GitHub Actions to validate migrations on every Pull Request:
     ```yaml
     - name: Start Supabase Local Engine
       uses: supabase/setup-cli@v1
     - name: Verify Migrations Apply Cleanly
       run: supabase db lint
     ```
  2. Implement an automated migration deployment pipeline using Supabase Management API or GitHub Actions with environment secrets (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`) triggered on release tags.
  3. Enforce the **Expand/Contract (Parallel Run)** database migration pattern: schema expansions must always be applied and backward-compatible before frontend code deployments.
  4. Author corresponding rollback scripts (`down.sql`) for every schema alteration.
- **Implementation Risk**: Medium. Requires managing database credentials in GitHub Action secrets.

---

#### Finding DEVOPS-P0-03: Absence of Offsite Backups and Non-Existent Automated Disaster Recovery Script
- **Severity**: **P0 (Critical)**
- **Component**: Disaster Recovery / Business Continuity
- **Evidence**:
  1. Documentation in [DISASTER_RECOVERY.md](file:///c:/Users/Administrator/Desktop/Ali_Unfiltered_Nvidia_Video/Ali_Unfiltered_Nvidia_Video/quran-app/DISASTER_RECOVERY.md#L70-L76) instructs operators to run:
     ```bash
     node scripts/disaster_recovery_runner.js --target-ref <NEW_PROJECT_REF> --token <SUPABASE_ACCESS_TOKEN>
     ```
  2. Filesystem verification of `scripts/` reveals that `scripts/disaster_recovery_runner.js` **does not exist**:
     ```
     scripts/
     ├── generate_ayahs_seed.py
     ├── generate_rubs.py
     ├── generate_seed.py
     └── load-test.ts
     ```
  3. Step 3 of `DISASTER_RECOVERY.md` specifies `pg_restore ... backup_latest.dump`, but there is no automated backup dump mechanism, no S3 backup bucket, and no scheduled export.
  4. File `tests/dr_drill_results.json` reflects a synthetic test that measured restoring static canonical Quran seed data into a staging ref (`dbqkorvlfvbxxiscomrg`), but dynamic user data (student memorization records, sheikh relationships, audit logs) was never tested or backed up offsite.
- **Reliability Impact**: If the primary Supabase project (`ycdaunpbtwxofbnakeek`) is deleted, corrupted, or compromised, the documented DR procedure cannot be executed because the runner script is missing. User memorization progress, teacher assignments, and evaluations would suffer permanent, irrecoverable data loss.
- **Recommended Solution**:
  1. Create the missing automated disaster recovery runner script `scripts/disaster_recovery_runner.ts` using the Supabase Management API to apply DDL and restore data.
  2. Implement an automated daily/weekly offsite backup export pipeline (e.g. GitHub Action cron or AWS Lambda) that executes `pg_dump` and uploads encrypted archives to an independent, multi-cloud cold storage bucket (e.g. AWS S3 or Cloudflare R2).
  3. Validate automated database restore drills quarterly with automated data verification assertions.
- **Implementation Risk**: Low. Greatly improves compliance and enterprise data safety.

---

#### Finding DEVOPS-P0-04: Supabase Free Tier Inactivity Auto-Pause & Resource Saturation Risk
- **Severity**: **P0 (Critical)**
- **Component**: Database Hosting / Availability
- **Evidence**:
  1. Configuration in `DEPLOYMENT.md` specifies Supabase Free Tier configuration with 24-Hour RPO snapshots and no Point-in-Time Recovery.
  2. Supabase Free Tier projects are automatically paused after **7 days of consecutive inactivity**.
  3. Compute specifications on Free Tier: 2 Shared vCPUs, 1 GB RAM, 500 MB database storage limit, 5 GB monthly egress limit, and ~60 direct connection pool limit.
  4. Load testing results in `tests/load_test_results.json` demonstrate that at just 50 concurrent virtual users, p50 latency surged to **4,628 ms (4.6 seconds)** and maximum latency hit **5,970 ms (6.0 seconds)**, with throughput plateauing at 10.6 req/s.
- **Reliability Impact**: If seasonal traffic drops (e.g., between academic or Ramadan cycles) and the project pauses, the live application will instantly fail for all returning users with database connection timeouts. Additionally, any viral influx of students will exhaust the 60-connection pool and 5 GB egress limit within days, crashing the app.
- **Recommended Solution**:
  1. Upgrade the production Supabase database to the **Supabase Pro Tier**:
     - Eliminates auto-pausing permanently.
     - Unlocks continuous Write-Ahead Log (WAL) archiving with **7-day Point-in-Time Recovery (PITR)**, reducing RPO from 24 hours to < 1 minute.
     - Increases connection pooler limits, storage to 8 GB+ auto-scaling, and egress to 250 GB/month.
  2. In the interim, establish an automated synthetic health probe pinging `/api/health` every 6 hours to prevent inactivity pause.
- **Implementation Risk**: Low. Pro tier cost is $25/month.

---

### 3.2 P1: High Severity Findings

#### Finding DEVOPS-P1-01: Severe Transatlantic Network Latency (~800ms) Due to Geographic Misalignment of Vercel Functions and Supabase
- **Severity**: **P1 (High)**
- **Component**: Hosting / Edge Routing / Serverless Execution
- **Evidence**:
  1. Live HTTP response header from `https://quran-tracker-gamma.vercel.app/api/health`:
     ```http
     HTTP/1.1 200 OK
     Server: Vercel
     X-Vercel-Id: fra1::iad1::4scsh-1795607340767-86e360789be3
     {"checks":{"latencyMs":828}}
     ```
  2. Header analysis: The request enters Vercel Edge at `fra1` (Frankfurt, Germany) or EMEA edge, but executes in `iad1` (Washington DC, USA) because no `vercel.json` exists to configure serverless regions.
  3. Supabase database is provisioned in `eu-west-1` (Ireland, Europe).
  4. Every serverless API route execution incurs a round-trip across the Atlantic Ocean: Frankfurt Edge → Washington DC Serverless Function → Ireland Supabase DB → Washington DC Function → Frankfurt Edge.
- **Reliability Impact**: Unnecessary 600ms–800ms baseline latency overhead added to all serverless function executions (`/api/health`, `/api/quran/passage`). Under load or degraded transatlantic undersea cable transit, API requests experience high jitter and timeout risks.
- **Recommended Solution**:
  1. Add a `vercel.json` configuration file at repository root pinning serverless function execution to Western Europe, adjacent to `eu-west-1`:
     ```json
     {
       "$schema": "https://openapi.vercel.sh/vercel.json",
       "regions": ["dub1", "lhr1", "fra1", "cdg1"]
     }
     ```
  2. Pinning execution to Dublin (`dub1`) co-locates the serverless compute with AWS `eu-west-1`, reducing function-to-database latency from ~800ms down to < 20ms.
- **Implementation Risk**: Low. Immediate 90%+ latency reduction on serverless API calls.

---

#### Finding DEVOPS-P1-02: Edge Caching Bypassed on Immutable Static Quran Text API (`/api/quran/passage`)
- **Severity**: **P1 (High)**
- **Component**: Edge Routing / Caching Headers / Vercel Edge
- **Evidence**:
  1. In `src/proxy.ts` lines 14-22:
     ```ts
     const pathname = request.nextUrl.pathname;
     if (
       pathname.startsWith('/student') ||
       pathname.startsWith('/sheikh') ||
       pathname.startsWith('/api') ||
       pathname.startsWith('/login')
     ) {
       response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
     }
     ```
  2. Live curl test against `https://quran-tracker-gamma.vercel.app/api/quran/passage?surah=1&from=1&to=7`:
     ```http
     HTTP/1.1 200 OK
     Cache-Control: no-store, no-cache, must-revalidate, private
     X-Vercel-Cache: MISS
     X-Vercel-Id: fra1::iad1::gd9qn-1795607480803-4620872f4771
     ```
- **Reliability Impact**: The Quran text (Surahs, Ayahs, words) is canonical and immutable. However, because `pathname.startsWith('/api')` forces `no-store`, Vercel Edge CDN is instructed **never to cache** passage queries (`X-Vercel-Cache: MISS`). Every student opening a recitation or reading session forces a cold/warm Serverless Function invocation in `iad1`, reading and parsing `ref-v2.json` repeatedly. Under peak classroom usage (e.g. 10,000 students simultaneously practicing), this creates massive serverless invocation costs, execution delays, and 429 rate limit errors from Vercel concurrency caps.
- **Recommended Solution**:
  1. Exclude `/api/quran/passage` from the global `no-store` override in `src/proxy.ts`.
  2. Set aggressive edge caching headers directly within `src/app/api/quran/passage/route.ts`:
     ```ts
     return NextResponse.json(payload, {
       status: 200,
       headers: {
         'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
         'CDN-Cache-Control': 'public, s-maxage=31536000, immutable',
         'Vercel-CDN-Cache-Control': 'public, s-maxage=31536000, immutable',
       },
     });
     ```
- **Implementation Risk**: Very Low. Reduces function invocations for Quran text to near zero after edge cache warming.

---

#### Finding DEVOPS-P1-03: Complete Absence of Rate Limiting and DDoS Protection on API Routes & PostgREST
- **Severity**: **P1 (High)**
- **Component**: Traffic Management / Application Security
- **Evidence**:
  1. Neither `src/proxy.ts` nor route handlers (`/api/health`, `/api/quran/passage`) contain any rate limiting logic, IP throttling, or token bucket algorithms.
  2. No external rate limiter (e.g. `@upstash/ratelimit`, Redis, Cloudflare Turnstile, or Vercel WAF rate limiting rules) is integrated.
  3. Direct client-to-Supabase PostgREST endpoints (`https://ycdaunpbtwxofbnakeek.supabase.co/rest/v1/*`) are queried directly from the browser without an intermediate gateway.
- **Reliability Impact**: A single malicious actor or a misconfigured monitoring bot can flood `/api/health`, `/api/quran/passage`, or Supabase authentication endpoints with hundreds of requests per second. This can exhaust Vercel serverless execution limits, exhaust Supabase PostgREST connections, and degrade service for all legitimate users.
- **Recommended Solution**:
  1. Integrate `@upstash/ratelimit` into `src/proxy.ts` using Upstash Redis (free tier available):
     - Limit unauthenticated endpoints (e.g. `/api/health`, `/api/quran/passage`): 60 requests/minute per IP.
     - Limit auth actions (login/register/invite): 10 requests/minute per IP.
  2. Configure Vercel Attack Challenge Mode / Web Application Firewall (WAF) rules in the Vercel dashboard.
- **Implementation Risk**: Low. Protects infrastructure from abusive traffic spikes.

---

#### Finding DEVOPS-P1-04: Silent Error Swallowing of Cloud Synchronization Failures in User Session Context
- **Severity**: **P1 (High)**
- **Component**: Observability / Data Reliability / Client State
- **Evidence**:
  1. In `src/context/QuranAppContext.tsx` (lines 310, 362, 442, 504, 615, 710, 772, 822):
     ```ts
     console.warn('Supabase fetch notice:', err);
     console.warn('Supabase achievement sync error:', e);
     console.warn('Supabase progress sync error:', e);
     console.warn('Supabase add assignment sync error:', e);
     console.warn('Error syncing lesson update to Supabase:', err);
     ```
  2. Errors communicating with Supabase are caught and merely logged to browser `console.warn`. The application silently degrades to LocalStorage state without notifying the user or telemetry.
- **Reliability Impact**: When Supabase experiences network hiccups, schema mismatch, or expired auth tokens, data sync silently fails. The user believes their Ayah memorization, reading session, or Sheikh assignment is saved in the cloud. If they switch devices or clear their browser cache, **all unsynced progress is permanently lost**. Furthermore, the SRE team receives zero alerts or metrics indicating that cloud synchronization is failing.
- **Recommended Solution**:
  1. Implement a visible "Offline / Sync Warning" banner or toast in the UI whenever a background Supabase sync mutation rejects.
  2. Maintain a persistent failed-mutation queue in IndexedDB via Service Worker / Workbox Background Sync that retries synchronization automatically with exponential backoff once connectivity or auth recovers.
  3. Emit structured error events to a centralized client telemetry service (e.g. Sentry / Datadog RUM).
- **Implementation Risk**: Medium. Improves user trust and prevents silent data loss.

---

#### Finding DEVOPS-P1-05: Lack of Centralized Logging, Error Tracking (Sentry), and Automated Alerting
- **Severity**: **P1 (High)**
- **Component**: Observability / Monitoring / SRE Incident Response
- **Evidence**:
  1. Inspection of `package.json` confirms no observability SDK is installed (no `@sentry/nextjs`, no `@opentelemetry/api`, no `pino`, no `axiom`).
  2. Grep search across `src/` revealed 46 instances of unstructured `console.log`, `console.warn`, and `console.error`.
  3. No alerting hooks (PagerDuty, Slack Webhook, Opsgenie, or email notifications) are configured in GitHub Actions or Vercel.
- **Reliability Impact**: The SRE team operates with zero real-time visibility into production exceptions. If an edge function crashes, a runtime error occurs in the AI recitation WebAssembly worker, or database latency exceeds 10 seconds, engineers only discover the issue when end-users manually complain.
- **Recommended Solution**:
  1. Install and configure `@sentry/nextjs` for full-stack error tracking, performance tracing, and sourcemap uploading during CI builds.
  2. Enable Vercel Log Drains to a structured logging provider (Axiom, Better Stack, or Datadog).
  3. Configure alert webhooks on Vercel and Sentry to page engineers via Slack or Discord on any 5xx error rate spike (> 1%).
- **Implementation Risk**: Low. Standard industry practice for production SaaS.

---

### 3.3 P2: Medium Severity Findings

#### Finding DEVOPS-P2-01: CI Pipeline Missing Environment Variables and Vulnerability Scans
- **Severity**: **P2 (Medium)**
- **Component**: CI/CD Pipeline / GitHub Actions
- **Evidence**:
  1. In `.github/workflows/ci.yml`, the `npm run build` step executes without supplying test environment variables:
     ```yaml
     - name: Build production bundle
       run: npm run build
     ```
  2. No automated security scanning step (`npm audit --audit-level=high`, Trivy, or CodeQL) is present in CI.
  3. The build succeeds only because `isSupabaseConfigured()` falls back to mock strings (`https://mock-rehlaty-quran.supabase.co`).
- **Reliability Impact**: If future build-time code relies on real Next.js Server Components connecting to Supabase during Static Site Generation (SSG), the CI build will unexpectedly fail or silently bake mock placeholders into production output. Additionally, known vulnerable npm dependencies can be introduced unnoticed.
- **Recommended Solution**:
  1. Provide mock/test environment variables in `ci.yml`:
     ```yaml
     env:
       NEXT_PUBLIC_SUPABASE_URL: "https://test-project.supabase.co"
       NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key"
     ```
  2. Add dependency vulnerability auditing to CI:
     ```yaml
     - name: Audit dependencies
       run: npm audit --audit-level=high
     ```
- **Implementation Risk**: Low.

---

#### Finding DEVOPS-P2-02: Test Directory Excluded from TypeScript Compilation & Relaxed Linter Settings
- **Severity**: **P2 (Medium)**
- **Component**: Type Safety / Code Quality Enforcement
- **Evidence**:
  1. In `tsconfig.json` line 34:
     ```json
     "exclude": ["node_modules", "tests"]
     ```
  2. In `eslint.config.mjs` lines 15-17:
     ```js
     globalIgnores([
       ".next/**",
       "out/**",
       "build/**",
       "next-env.d.ts",
       "tests/**",
       "QA_EVIDENCE/**",
       "public/**",
     ])
     ```
  3. In `eslint.config.mjs` lines 21-26, rules `@typescript-eslint/no-explicit-any` and `react-hooks/set-state-in-effect` are turned `"off"`, and `@typescript-eslint/no-unused-vars` is set to `"warn"`.
- **Reliability Impact**: `next build` completely skips typechecking files under `tests/`. If an engineer refactors core types or services in `src/`, TypeScript compilation during build will NOT catch broken test types. Test regressions will only be detected if `npm test` runs, but broken types in test helpers will escape build gates.
- **Recommended Solution**:
  1. Create a `tsconfig.test.json` or include `tests/**/*.ts` in `tsconfig.json` so test files are typechecked during `npm test` or via a dedicated `tsc --noEmit` CI step.
  2. Gradually tighten ESLint rules to prevent unchecked `any` leakage across API boundaries.
- **Implementation Risk**: Low.

---

#### Finding DEVOPS-P2-03: Missing Engine Version Enforcement (`.nvmrc` / `engines` in `package.json`)
- **Severity**: **P2 (Medium)**
- **Component**: Runtime Environment Consistency
- **Evidence**:
  1. `package.json` contains no `"engines"` field.
  2. Repository contains neither `.nvmrc` nor `.node-version`.
  3. CI pipeline specifies `node-version: 22` in `ci.yml`, while `package.json` specifies `"@types/node": "^20"`.
  4. Vercel default Node.js version is currently Node 20.x or 22.x depending on project settings.
- **Reliability Impact**: Environment drift between developer local machines (Node 18/20/22), GitHub Actions (Node 22), and Vercel production hosting can lead to "works on my machine" bugs, differences in crypto or native fetch behavior, and build inconsistencies.
- **Recommended Solution**:
  1. Add an `.nvmrc` file at repository root:
     ```
     22.11.0
     ```
  2. Add the `"engines"` field to `package.json`:
     ```json
     "engines": {
       "node": ">=20.9.0 <=22.x",
       "npm": ">=10.0.0"
     }
     ```
- **Implementation Risk**: Low.

---

#### Finding DEVOPS-P2-04: High Concurrency Saturation & Latency Degradation (> 4.6s at 50 VU)
- **Severity**: **P2 (Medium)**
- **Component**: Capacity Planning / Scalability / Load Testing
- **Evidence**:
  1. Analysis of `tests/load_test_results.json`:
     - **5 Virtual Users**: Throughput 7.35 req/s, p50 = 498 ms, p95 = 1,763 ms, max = 2,153 ms.
     - **10 Virtual Users**: Throughput 9.69 req/s, p50 = 1,008 ms, p95 = 1,190 ms, max = 1,356 ms.
     - **25 Virtual Users**: Throughput 9.31 req/s, p50 = 2,550 ms, p95 = 3,369 ms, max = 3,643 ms.
     - **50 Virtual Users**: Throughput 10.61 req/s, p50 = **4,628 ms**, p95 = **5,744 ms**, max = **5,970 ms**.
  2. Notice that throughput plateaued at ~10 requests per second across 10, 25, and 50 users, while latency increased linearly with concurrency.
- **Reliability Impact**: The system experiences significant connection queuing and CPU bottlenecks on the Supabase Nano instance under modest load. At 50 concurrent students actively navigating dashboards or submitting recitation records, response times exceed acceptable thresholds (> 5 seconds), leading to client timeouts and perceived application freezing.
- **Recommended Solution**:
  1. Implement client-side SWR / React Query caching for read queries (surahs, assignments, student lists) to avoid repeated roundtrips.
  2. Ensure all high-volume queries utilize Supabase transaction pooler port 6543 rather than direct session connections.
  3. Cache canonical Quran data permanently in browser IndexedDB / Service Worker.
- **Implementation Risk**: Medium. Improves user experience significantly under classroom concurrency.

---

#### Finding DEVOPS-P2-05: Ephemeral Serverless `uptimeSeconds` Metric and Uncached DB Hits on `/api/health`
- **Severity**: **P2 (Medium)**
- **Component**: Observability / Monitoring / Health Probes
- **Evidence**:
  1. In `src/app/api/health/route.ts` line 46:
     ```ts
     uptimeSeconds: Math.floor(process.uptime()),
     ```
  2. Live output of `https://quran-tracker-gamma.vercel.app/api/health`:
     ```json
     {"status":"healthy","uptimeSeconds":1,"checks":{"database":"pass","latencyMs":828}}
     ```
  3. Every single call to `/api/health` triggers an unthrottled live query to `quran_surahs` table with a 5-second timeout:
     ```ts
     const dbCheckPromise = supabase
       .from('quran_surahs')
       .select('surah_number', { head: true, count: 'exact' });
     ```
- **Reliability Impact**:
  - `process.uptime()` in Vercel Serverless reflects the lifespan of that single ephemeral micro-container (often 1 or 2 seconds), falsely indicating to external SRE dashboards that the entire backend is restarting continuously.
  - If an external synthetic monitor polls `/api/health` every 10 seconds, it generates 8,640 unnecessary database queries every day, consuming Supabase connection slots and incurring transatlantic latency.
- **Recommended Solution**:
  1. Separate liveness (lightweight, zero DB dependency) from readiness/deep health checks.
  2. Cache the database health check result in memory within the serverless container with a 30-second TTL: if called within 30 seconds of a successful DB check, return cached `dbStatus: 'pass'` without executing a fresh query.
  3. Replace ephemeral `process.uptime()` with a fixed deployment timestamp (`process.env.VERCEL_DEPLOYMENT_ID` or Git commit timestamp).
- **Implementation Risk**: Low.

---

### 3.4 P3: Low Severity Findings

#### Finding DEVOPS-P3-01: Environment Variable Parity Drift Between `.env.example` and `.env.local`
- **Severity**: **P3 (Low)**
- **Component**: Developer Experience / Configuration Management
- **Evidence**:
  1. `.env.example` contains:
     ```bash
     NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
     NEXT_PUBLIC_APP_NAME="رحلتي مع القرآن"
     NEXT_PUBLIC_SITE_URL=http://localhost:3000
     ```
  2. `.env.local` contains:
     ```bash
     NEXT_PUBLIC_SUPABASE_URL=https://ycdaunpbtwxofbnakeek.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJI...
     NEXT_PUBLIC_APP_NAME="رحلتي مع القرآن"
     NEXT_PUBLIC_ENABLE_AI_RECITATION=true
     ```
  3. Discrepancies: `NEXT_PUBLIC_SITE_URL` is present in `.env.example` but omitted from `.env.local`. Conversely, `NEXT_PUBLIC_ENABLE_AI_RECITATION` is defined in `.env.local` but missing from `.env.example`.
- **Reliability Impact**: Onboarding developers or automated environments using `.env.example` may miss necessary feature flags, leading to configuration confusion.
- **Recommended Solution**: Update `.env.example` to include all supported configuration variables with clear documentation comments.
- **Implementation Risk**: Negligible.

---

#### Finding DEVOPS-P3-02: Hardcoded Production Supabase Project Domain in Content Security Policy (`next.config.ts`)
- **Severity**: **P3 (Low)**
- **Component**: Configuration Management / Security Headers
- **Evidence**:
  1. In `next.config.ts` line 61:
     ```ts
     "connect-src 'self' https://ycdaunpbtwxofbnakeek.supabase.co https://*.supabase.co wss://*.supabase.co https://tilawa.dev https://*.tilawa.dev https://cdn.jsdelivr.net",
     ```
- **Reliability Impact**: The specific production project reference (`ycdaunpbtwxofbnakeek`) is hardcoded in `next.config.ts`. If the project is migrated or restored to a new Supabase project ID (as in a disaster recovery drill, e.g. `dbqkorvlfvbxxiscomrg`), the CSP policy will block API connections to the new instance unless code is modified and redeployed.
- **Recommended Solution**: Dynamically inject `process.env.NEXT_PUBLIC_SUPABASE_URL` into the CSP header inside `next.config.ts`, retaining `https://*.supabase.co` as a generic fallback.
- **Implementation Risk**: Low.

---

#### Finding DEVOPS-P3-03: External CDN Single-Point Dependencies (JSDelivr, Tilawa, Google Fonts)
- **Severity**: **P3 (Low)**
- **Component**: Asset Delivery / Regional Availability
- **Evidence**:
  1. Content Security Policy permits external CDNs `cdn.jsdelivr.net` and `tilawa.dev` for ONNX WebAssembly model fallbacks.
  2. Arabic typography relies on `fonts.googleapis.com` and `fonts.gstatic.com`.
- **Reliability Impact**: In certain target Middle Eastern and North African countries, public CDNs such as `jsdelivr.net` or third-party AI repos occasionally suffer from DNS blocking, throttling, or local ISP censorship. If external CDNs fail, speech recognition models or Arabic typography fail to render properly.
- **Recommended Solution**:
  1. Bundle essential web fonts locally in `public/fonts/` rather than streaming from Google Fonts.
  2. Ensure all ONNX runtime binaries and model weights are served directly from the application's local origin `/ort/*` or self-hosted Vercel Blob storage.
- **Implementation Risk**: Low.

---

## 4. Single Points of Failure (SPOF) & Dependency Matrix

| Component | Provider / Dependency | Redundancy Level | Failure Mode | Mitigation / Recovery Mechanism |
|---|---|:---:|---|---|
| **Frontend CDN** | Vercel Anycast Network | Multi-Region Active-Active | Regional PoP outage | Transparent DNS Anycast failover to alternate PoP (< 30s) |
| **Serverless Compute** | Vercel Functions (`iad1`) | Single Region Active | US-East datacenter partition | None configured; requires manual region change in `vercel.json` |
| **Primary Database** | Supabase PostgreSQL (`eu-west-1`) | Single Instance (No Replica) | AWS `eu-west-1` outage / DB crash | Manual DR restore to new project ref (~15-30 mins) |
| **Authentication** | Supabase GoTrue Auth | Single Instance | Auth service downtime | Existing client sessions valid until JWT expiry (1 hour) |
| **Speech AI Engine** | Client-Side ONNX / Tilawa SDK | In-Browser WebAssembly | Browser tab memory crash | Graceful fallback to manual audio playback or text logging |
| **External Typography** | Google Fonts API | Third-Party CDN | ISP blocking / CDN downtime | Fallback to system Arabic font stack (`system-ui, Cairo, sans-serif`) |
| **DNS Resolution** | `*.vercel.app` Domain | Vercel Shared DNS | Subdomain revocation / DNS DDOS | Add custom domain (e.g. `rehlaty-quran.com`) with Cloudflare DNS proxy |

---

## 5. Recovery Time & Recovery Point Objectives (RTO / RPO) Analysis

### Current vs. Target SRE Recovery Metrics

| Disaster Recovery Metric | Current Reality (Audited) | Documented Claim (`DISASTER_RECOVERY.md`) | Recommended Enterprise Target |
|---|---|---|---|
| **Recovery Point Objective (RPO)** | **24 Hours** (Automated daily snapshot at 00:00 UTC on Free Tier; no WAL archive) | 24 Hours (Free) / 1 Min (Pro) | **1 Minute** (via Continuous WAL Archiving / PITR) |
| **Recovery Time Objective (RTO)** | **25 – 45 Minutes** (Manual project provisioning, schema import, env var update, Vercel redeployment) | 2.0 Seconds (Measured for canonical seed data only) | **< 10 Minutes** (Automated DR script + DNS cutover) |
| **Disaster Recovery Automation** | **0% Automated** (`scripts/disaster_recovery_runner.js` is missing) | Fully automated via node script | **100% Automated** via GitHub Actions / Terraform / CLI |
| **Offsite Backup Redundancy** | **None** (Data resides solely inside Supabase AWS `eu-west-1`) | Multi-AZ S3 claimed | Daily encrypted `pg_dump` exported to Cloudflare R2 |
| **Zero-Downtime Deployments** | **Unsafe** (Risk of schema-code race conditions) | Zero-Downtime Claimed | **Guaranteed** via Expand/Contract migrations |

---

## 6. SRE Production Hardening Action Plan

```mermaid
flowchart LR
    subgraph Phase1["Phase 1: Immediate Triage (0 - 48 Hours)"]
        T1["Enforce GitHub Branch Protection on main\n(Require PR + passing CI)"]
        T2["Add vercel.json with regions: ['dub1', 'fra1']\n(Co-locate compute with DB)"]
        T3["Fix Cache-Control on /api/quran/passage\n(Enable public s-maxage edge cache)"]
        T4["Create scripts/disaster_recovery_runner.ts\n(Implement working DR runner)"]
    end

    subgraph Phase2["Phase 2: Short-Term Hardening (1 - 2 Weeks)"]
        S1["Upgrade to Supabase Pro Tier\n(Enable PITR + disable auto-pause)"]
        S2["Install @sentry/nextjs\n(Centralized error & performance tracking)"]
        S3["Integrate @upstash/ratelimit in proxy.ts\n(DDoS & API abuse prevention)"]
        S4["Automate Supabase DB Lint & Test in CI"]
    end

    subgraph Phase3["Phase 3: Resiliency & Scale (1 Month)"]
        R1["Automate Offsite Backups to Cloudflare R2"]
        R2["Configure Custom Domain with Cloudflare Multi-DNS"]
        R3["Implement Client Offline Sync Queue in IndexedDB"]
    end

    Phase1 --> Phase2
    Phase2 --> Phase3
```

---

## 7. Concrete Remediation Configurations

### 7.1 `vercel.json` (Eliminate Transatlantic Latency)
Create `quran-app/vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "regions": ["dub1", "lhr1", "fra1"],
  "cleanUrls": true,
  "framework": "nextjs"
}
```

### 7.2 Cache Header Correction in `src/proxy.ts`
Modify `src/proxy.ts` to allow edge caching on immutable static Quran API routes:
```ts
// Exclude static Quran reference endpoints from no-store
if (
  pathname.startsWith('/student') ||
  pathname.startsWith('/sheikh') ||
  (pathname.startsWith('/api') && !pathname.startsWith('/api/quran/passage')) ||
  pathname.startsWith('/login')
) {
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}
```

### 7.3 Cache Headers in `src/app/api/quran/passage/route.ts`
Add edge caching headers:
```ts
return NextResponse.json(
  {
    surah,
    from,
    to,
    count: matched.length,
    ayahs: matched,
  },
  {
    status: 200,
    headers: {
      'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
      'CDN-Cache-Control': 'public, s-maxage=31536000, immutable',
      'Vercel-CDN-Cache-Control': 'public, s-maxage=31536000, immutable',
    },
  }
);
```

### 7.4 `.github/workflows/ci.yml` Production Hardening
Enhance CI pipeline with environment variables, security audits, and typechecking:
```yaml
name: CI Pipeline

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    env:
      NEXT_PUBLIC_SUPABASE_URL: "https://mock-test.supabase.co"
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock-test-key"
      NEXT_PUBLIC_APP_NAME: "رحلتي مع القرآن"
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run unit & integration tests
        run: npm test

      - name: Run linter
        run: npm run lint

      - name: Dependency vulnerability audit
        run: npm audit --audit-level=high

      - name: Build production bundle
        run: npm run build
```

---

## 8. Conclusion

The "رحلتي مع القرآن" application benefits from a clean frontend serverless architecture, solid core unit tests (55 tests passing in < 700ms), and excellent client-side security policies (RLS). However, from a DevOps and SRE standpoint, the platform exhibits critical vulnerabilities: zero branch protection on `main`, manual and decoupled database migrations, non-existent automated disaster recovery runners, severe transatlantic function latency, and complete absence of rate limiting and centralized error monitoring.

Executing the prioritized 3-phase SRE hardening plan outlined above will elevate the platform from an MVP deployment to an enterprise-grade, high-availability Quranic learning system capable of securely scaling to hundreds of thousands of students and teachers.
