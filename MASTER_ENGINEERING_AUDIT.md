# MASTER ENGINEERING AUDIT & REMEDIATION ROADMAP
## Application: "رحلتي مع القرآن" (Quran Tracker)

**Document Version:** 1.0.0 (Production Engineering Audit Consolidation)  
**Date:** November 25, 2026  
**Auditing Swarm:** Multi-Agent Engineering Taskforce  
- **Lead Software Architect & Swarm Coordinator**
- **Worker 1:** Software Architect (`ARCHITECTURE_AUDIT.md`)
- **Worker 2:** Security Engineer (`SECURITY_AUDIT.md`)
- **Worker 3:** Database & Performance Engineer (`DATABASE_PERFORMANCE_AUDIT.md`)
- **Worker 4:** DevOps & Site Reliability Engineer (`DEVOPS_RELIABILITY_AUDIT.md`)
- **Worker 5:** QA & UX Engineer (`E2E_UX_AUDIT.md`)
- **Independent Verifier:** Claude Sonnet 4.6 (`INDEPENDENT_VERIFICATION.md`)

**Target Stack:** Next.js 16.4.6 (App Router, Turbopack), React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3, Supabase Managed PostgreSQL 17.12 (`eu-west-1`), Supabase GoTrue & PostgREST, Vercel Edge/Serverless, `@tilawa/core` 1.0.0-rc.1, `onnxruntime-web` 1.30.0.  
**Repository:** `https://github.com/aliabdelazim7/Quran-Tracker.git` (Branch `main`)  
**Production Endpoint:** `https://quran-tracker-gamma.vercel.app`

---

## 1. Executive Summary & Audit Synthesis

An exhaustive, non-destructive, evidence-based engineering audit was carried out across the codebase, database schema, CI/CD pipelines, live production hosting, and end-to-end browser journeys of **"رحلتي مع القرآن" (Quran Tracker)**.

### Synthesis of Findings Across Swarm Domains

```mermaid
pie title Total Findings by Severity (Consolidated: 54 Issues)
    "P0 — Critical (Immediate Outage / Security / Data Loss)" : 8
    "P1 — High (Authorization / Integrity / Severe Performance)" : 18
    "P2 — Medium (UX Flaws / Code Smells / Asset Inefficiencies)" : 17
    "P3 — Low (Minor Inconsistencies / Documentation Drift)" : 11
```

| Audit Domain | Source Report | P0 | P1 | P2 | P3 | Primary Risk Vectors |
|---|---|:---:|:---:|:---:|:---:|---|
| **System Architecture** | `ARCHITECTURE_AUDIT.md` | 3 | 5 | 5 | 3 | Dormant Edge Middleware (`src/proxy.ts`), Sheikh portal shell auth fallthrough, Sheikh service mutation black hole, 100% Client Component anti-pattern. |
| **Security & Privacy** | `SECURITY_AUDIT.md` | 3 | 5 | 4 | 2 | Registration role escalation (`public.profiles`), relationship IDOR / unilateral reconnection, student Sheikh impersonation, un-rate-limited RPCs. |
| **Database & Performance**| `DATABASE_PERFORMANCE_AUDIT.md`| 2 | 4 | 4 | 2 | Canonical Ayahs migration mapping corruption (all ayahs getting `start_juz`), $O(30 \times N)$ linear search freezing UI, unindexed FKs, sequential scans. |
| **DevOps & Site Reliability**| `DEVOPS_RELIABILITY_AUDIT.md` | 3 | 5 | 4 | 2 | Zero GitHub branch protection on `main`, transatlantic latency (~800ms) between Vercel `iad1` and Supabase `eu-west-1`, missing automated migration runner. |
| **Browser QA & UX** | `E2E_UX_AUDIT.md` | 0 | 4 | 6 | 4 | Hardcoded fake evaluation strings in student dashboard, mobile Sheikh navigation trap (omitted settings & sign out), static mock data in Sheikh directory. |
| **Independent Verification** | `INDEPENDENT_VERIFICATION.md` | — | — | — | — | Cross-checked all 5 reports against code; confirmed `proxy.ts` is dead code; validated RLS sanctity; challenged and reconciled documentation drift. |

---

## 2. Current Architecture & Infrastructure Topology

```mermaid
flowchart TD
    subgraph ClientBrowsers["End Users (Global / MENA)"]
        BrowserStudent["Student Browser (Desktop / Mobile)\n- Local Hifz/Murajaah State\n- OnnxRuntime WebAssembly AI Recitation"]
        BrowserSheikh["Sheikh Browser (Desktop / Mobile)\n- Student Tracking\n- Evaluation & Assignment Recording"]
    end

    subgraph GitHubGovernance["GitHub Source & CI/CD Pipeline"]
        RepoMain["aliabdelazim7/Quran-Tracker:main\n⚠️ NO BRANCH PROTECTION (Direct Pushes)"]
        GHA["GitHub Actions CI Runner (Node 22)\n- npm test (55/55 Passed)\n- npm run lint\n- npm run build"]
    end

    subgraph VercelProduction["Vercel Production Platform (Global Edge)"]
        VercelCDN["Vercel Anycast Edge Network"]
        ProxyFile["src/proxy.ts\n⚠️ DORMANT — Next.js ignores non-middleware.ts"]
        NextConfig["next.config.ts\n- HTTP Security Headers (CSP, HSTS, X-Frame)\n- Cache-Control: s-maxage=31536000 (/ort/*)"]
        ServerlessApp["Next.js Serverless Functions\n⚠️ Deployed in IAD1 (Washington DC)\n- 35 Client Pages ('use client')\n- /api/health\n- /api/quran/passage"]
    end

    subgraph SupabaseCloud["Supabase Managed Cloud (AWS eu-west-1 - Ireland)"]
        GoTrue["Supabase Auth (GoTrue)"]
        PostgREST["PostgREST HTTP Engine (13 Core Tables)\n- Row Level Security (RLS)"]
        PgBouncer["PgBouncer Connection Pooler (Port 6543)"]
        PostgresDB["PostgreSQL 17.12 Primary Instance\n- 6,236 Ayahs Canonical Reference Data\n- Audit Logs (Immutable)\n⚠️ Nano Tier (7-Day Inactivity Auto-Pause)"]
    end

    RepoMain -->|Automatic CD Deployment| VercelProduction
    RepoMain -->|Trigger on Push| GHA
    BrowserStudent -->|Direct Auth & REST over HTTPS| PostgREST
    BrowserSheikh -->|Direct Auth & REST over HTTPS| PostgREST
    BrowserStudent -->|HTML / JS / Static Chunks| VercelCDN
    BrowserSheikh -->|HTML / JS / Static Chunks| VercelCDN
    VercelCDN --> ServerlessApp
    ServerlessApp -->|⚠️ 800ms Transatlantic Latency Roundtrip| PostgREST
    PostgREST --> PgBouncer
    PgBouncer --> PostgresDB
```

---

## 3. Database Architecture Review & Canonical Data Integrity

### 3.1 Actual Production Schema (13 Tables)
Discrepancy resolved: `DATABASE_ARCHITECTURE.md` documented non-existent tables (`user_roles`, `tilawah_logs`, `sheikh_students`). The actual verified database schema in `supabase/migrations/20261124_schema.sql` and `20261124_rbac_multi_role.sql` comprises:

1. `public.profiles`: User identity, display name, role (`student` | `sheikh` | `admin`), verification status.
2. `public.teacher_student_relationships`: Bidirectional link, status (`pending` | `active` | `revoked`).
3. `public.relationship_permissions`: Fine-grained toggles (`can_view_memorization`, `can_view_lessons`, `can_create_lessons`).
4. `public.teacher_invitations`: Unique 7-day codes (`QRN-XXX-YYY`), SHA-256 tokens, usage flags.
5. `public.lessons`: Sheikh lesson sessions, attendance, teacher notes, homework assignments.
6. `public.lesson_passages`: Individual Quran passage evaluations within a lesson (`excellent`, `good`, `fair`, `needs_repetition`).
7. `public.memorization_assignments`: Assigned passages, target completion date, status (`assigned`, `in_progress`, `completed`).
8. `public.user_ayah_progress`: Ayah-level mastery status (`new_memorization`, `weak_revision`, `mastered`).
9. `public.revision_sessions`: Historical spaced repetition log, duration, ayahs reviewed, rating.
10. `public.reading_sessions`: Personal devotional reading log (strictly private to student; 0 Sheikh access).
11. `public.user_settings`: User preferences, daily goal, reminder time, notification channels.
12. `public.user_achievements`: Milestone unlocks, points, badges.
13. `public.audit_logs`: Append-only, tamper-proof activity ledger (REVOKE UPDATE/DELETE enforced).

### 3.2 Canonical Quran Reference Defect (P0)
- **Problem:** Migration `20261124_ayahs_population.sql` populated `quran_ayahs` using `s.start_juz` for all Ayahs within a Surah.
- **Evidence:** Ayah 255 of Surah Al-Baqarah (Ayat Al-Kursi) is stored as Juz 1 rather than Juz 3. Multi-Juz Surahs (2, 4, 7, 9, 11, etc.) have corrupted Juz and Rub boundaries in the database.
- **Remediation:** Execute a non-destructive migration applying canonical Hafs boundary values from Tanzil metadata.

---

## 4. Top Critical Issues Catalog (P0 & Highest P1)

### [P0-01] Dormant Edge Middleware (`src/proxy.ts` vs `src/middleware.ts`)
- **Severity:** P0 (Critical Architecture & Security Defect)
- **Affected:** Edge routing, security headers, SSR route protection.
- **Root Cause:** Next.js App Router strictly binds to `middleware.ts` in project root or `src/`. The file is named `src/proxy.ts`. It is never loaded or executed by Next.js.
- **Impact:** Server-side route guards are completely dormant. Route protection relies 100% on client-side React `useEffect` redirects, allowing unauthenticated SSR page HTML delivery.
- **Fix:** Rename `src/proxy.ts` to `src/middleware.ts` and verify execution via `/api/health`.

### [P0-02] Privilege Escalation via Profile Creation (`public.profiles`)
- **Severity:** P0 (Critical Security Vulnerability)
- **Affected:** `public.profiles` table, registration flow.
- **Root Cause:** `trg_protect_profile_role` trigger is registered strictly `BEFORE UPDATE`. RLS INSERT policy only checks `auth.uid() = id`.
- **Impact:** An attacker can directly POST to PostgREST on signup with `role = 'admin'` or `role = 'sheikh'`, bypassing the client allowlist and granting administrative standing.
- **Fix:** Add a `BEFORE INSERT` trigger forcing `role = 'student'` and `verification_status = 'unverified'` unless caller is service_role.

### [P0-03] Relationship IDOR & Unilateral Reconnection (`teacher_student_relationships`)
- **Severity:** P0 (Critical Security / Authorization Vulnerability)
- **Affected:** `teacher_student_relationships` RLS UPDATE policy.
- **Root Cause:** Policy permits UPDATE for both student and teacher with no column constraints.
- **Impact:** A revoked teacher can unilaterally update their relationship record back to `status = 'active'`, undoing student revocation, or update `student_id` to attach to any arbitrary student.
- **Fix:** Restrict direct UPDATE on relationships; encapsulate status changes inside a validated SECURITY DEFINER function or restrict UPDATE columns via trigger.

### [P0-04] Sheikh Service Mutation Black Hole
- **Severity:** P0 (Critical Functional Integrity Defect)
- **Affected:** `src/services/sheikh.service.ts` (`recordStudentLessonBySheikh`, `assignMemorizationBySheikh`).
- **Root Cause:** Functions log an audit entry, generate a random ID, and return success **without executing any database INSERT or state update**.
- **Impact:** When a Sheikh grades a student or assigns homework, zero records are saved. Data vanishes immediately upon page navigation.
- **Fix:** Implement real Supabase mutations inserting into `public.lessons`, `public.lesson_passages`, and `public.memorization_assignments`.

### [P0-05] $O(30 \times N)$ Client Main-Thread Freezing Loop
- **Severity:** P0 (Critical Client Performance Defect)
- **Affected:** `src/context/QuranAppContext.tsx` (Lines 991–1003).
- **Root Cause:** Calculating Juz progress scans 6,236 Ayahs x 30 Juzs using `keys.filter` and nested `progressList.find()`, triggering ~19.4M to 38.8M comparisons on every single state change.
- **Impact:** Browser tab freezes for 200ms–800ms on mobile devices during any memorization update.
- **Fix:** Replace nested array search with a pre-indexed `Map<string, UserAyahProgress>` or `Set<string>`, reducing operations to $O(N)$ (~12,400 ops, a 99.9% reduction).

### [P0-06] Zero GitHub Branch Protection on Production (`main`)
- **Severity:** P0 (Critical Release Engineering Defect)
- **Affected:** `aliabdelazim7/Quran-Tracker` GitHub repository.
- **Root Cause:** Branch rulesets query returned `[]`. 100% of commits are pushed directly to `main` without PR or required checks.
- **Impact:** Unreviewed or broken code immediately triggers production deployment on Vercel. 7 consecutive CI pipeline failures occurred on `main` in git history.
- **Fix:** Enforce GitHub Branch Protection requiring Pull Requests, 1 approval, and passing `build-and-test` checks before merge.

### [P0-07] Transatlantic Serverless-to-Database Latency Penalty
- **Severity:** P1 (High Performance Defect)
- **Affected:** Vercel Serverless Functions (`/api/health`, `/api/quran/passage`, SSR routes).
- **Root Cause:** Vercel defaults serverless functions to `iad1` (Washington DC, USA), whereas Supabase is hosted in `eu-west-1` (Ireland).
- **Impact:** Every serverless function execution incurs an ~800ms roundtrip network penalty across the Atlantic Ocean.
- **Fix:** Add `"regions": ["dub1", "fra1"]` to `vercel.json` to co-locate Vercel serverless compute with Supabase in Western Europe.

### [P0-08] Hardcoded Mock Data in Sheikh Portal & Student Cards
- **Severity:** P1 (High UX & Functional Defect)
- **Affected:** `TeacherStatusCard.tsx`, `SheikhStudentsPage.tsx`, `sheikh.service.ts`.
- **Root Cause:** Components display hardcoded strings ("ممتاز ⭐ (سورة النبأ: 1 - 20)", "12 monthly lessons", fictional students "محمود عبد السلام") regardless of actual student data.
- **Impact:** Deceptive user interface; students see fictional evaluations; teachers see incorrect student statistics.
- **Fix:** Bind UI cards directly to live Supabase queries and show proper empty states when no records exist.

---

## 5. Prioritized Remediation Roadmap (6 Phases)

```mermaid
gantt
    title Quran Tracker Engineering Remediation Timeline
    dateFormat  YYYY-MM-DD
    section Phase 1: Security & Integrity
    Activate Edge Middleware (proxy.ts -> middleware.ts) :p1_1, 2026-11-26, 1d
    Profile Role Escalation BEFORE INSERT Trigger         :p1_2, 2026-11-26, 1d
    Relationship UPDATE RLS & Anti-IDOR Function          :p1_3, 2026-11-27, 1d
    Fix Canonical Ayahs Juz Mapping Migration            :p1_4, 2026-11-27, 1d
    section Phase 2: Architecture
    Sheikh Service Real DB Mutations (Lessons/Homework)  :p2_1, 2026-11-28, 2d
    Remove Duplicate Routes (/ vs /student/*)            :p2_2, 2026-11-29, 2d
    De-duplicate Page-Level AppShell Remounts            :p2_3, 2026-11-30, 1d
    section Phase 3: DB & Performance
    Refactor O(N^2) Juz Progress Engine to Map/Set       :p3_1, 2026-12-01, 1d
    Add 5 Missing Foreign Key Indexes                    :p3_2, 2026-12-01, 1d
    Implement Pagination (limit/offset) on History       :p3_3, 2026-12-02, 2d
    Co-locate Vercel Region to dub1/fra1 (vercel.json)   :p3_4, 2026-12-02, 1d
    section Phase 4: DevOps & SRE
    Configure GitHub Branch Protection on main           :p4_1, 2026-12-03, 1d
    Automated Migration Runner in CI Pipeline            :p4_2, 2026-12-04, 1d
    Automated Offsite Database Backups Script            :p4_3, 2026-12-05, 1d
    section Phase 5: UX & Quality
    Eliminate Hardcoded Evaluations & Empty States       :p5_1, 2026-12-06, 1d
    Fix Mobile Sheikh Navigation (Settings & Logout)     :p5_2, 2026-12-06, 1d
    Activate Statistics Timeframe Filters                :p5_3, 2026-12-07, 1d
    section Phase 6: Final Verification
    Full E2E Multi-Role Regression Testing               :p6_1, 2026-12-08, 2d
```

### Phase 1: Critical Security & Data Integrity (P0)
- **Task 1.1:** Rename `src/proxy.ts` to `src/middleware.ts` to activate Edge route guards and header enforcement.
- **Task 1.2:** Deploy SQL migration adding `BEFORE INSERT` trigger on `public.profiles` to lock `role` and `verification_status`.
- **Task 1.3:** Lock down `teacher_student_relationships` RLS; prevent teachers from modifying `student_id` or setting `status = 'active'` without student acceptance.
- **Task 1.4:** Deploy migration `20261125_fix_canonical_ayah_juz_mapping.sql` to rectify `quran_ayahs` Juz, Hizb, and Rub references across all 6,236 Ayahs.

### Phase 2: Architecture & Maintainability (P1)
- **Task 2.1:** Implement actual Supabase INSERTs in `sheikh.service.ts` for recording lessons and memorization assignments.
- **Task 2.2:** Consolidate duplicate route segments: make `/student/*` the canonical student portal paths and eliminate re-export wrappers in `/`.
- **Task 2.3:** Hoist `AppShell` and `SheikhAppShell` into Next.js layout files (`src/app/student/layout.tsx` and `src/app/sheikh/layout.tsx`) to prevent remounting and DOM destruction on every page transition.

### Phase 3: Database & Performance (P1 / P2)
- **Task 3.1:** Refactor `QuranAppContext.tsx` progress calculation using `Set` lookup, eliminating 19.4M–38.8M comparisons per state change.
- **Task 3.2:** Deploy SQL index migration adding covering indexes on the 5 unindexed foreign keys (`lessons.created_by`, `memorization_assignments.created_by`, `lesson_passages.lesson_id`, etc.) and dropping the 4 redundant duplicate indexes.
- **Task 3.3:** Add query pagination (`.range(from, to)`) to student history, notification feeds, and recitation logs.
- **Task 3.4:** Add `"regions": ["dub1", "fra1"]` in `vercel.json` to eliminate the 800ms transatlantic network delay.

### Phase 4: Availability & Disaster Recovery (P1 / P2)
- **Task 4.1:** Configure GitHub repository rulesets on `main`: require PRs, require 1 approving review, require passing CI checks.
- **Task 4.2:** Integrate Supabase CLI migration verification into GitHub Actions CI pipeline.
- **Task 4.3:** Implement a standalone automated backup script exporting database dumps to secure offsite cloud storage.

### Phase 5: UX & Functional Quality (P1 / P2)
- **Task 5.1:** Replace hardcoded strings in `TeacherStatusCard.tsx` and `SheikhStudentsPage.tsx` with dynamic query bindings and respectful empty states.
- **Task 5.2:** Add profile menu and Settings/Sign-out links to the mobile view in `SheikhAppShell.tsx`.
- **Task 5.3:** Connect timeframe filter buttons ('7', '30', '90', 'all') in `StatisticsPage.tsx` to active date filters.

### Phase 6: Final Production Verification
- Run complete automated test suite (`55/55`).
- Perform live multi-role end-to-end browser verification on staging/preview deployment.
- Verify zero console errors, zero hydration mismatches, and sub-100ms API response times.

---

## 6. Audit Governance & Compliance Declaration

- **Zero-Modification Policy:** In strict adherence to audit instructions, **zero production modifications, commits, deployments, or destructive database operations were executed during this mission**.
- **Evidence Integrity:** Every finding documented above is verified against concrete source lines, migration SQL files, or live network responses.
- **Next Step:** Await explicit user authorization before launching the implementation swarm to execute the remediation roadmap.
