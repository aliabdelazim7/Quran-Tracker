# Comprehensive Software Architecture Audit
## Quran Tracker (رحلتي مع القرآن)

**Audit Date:** November 25, 2026  
**Auditor:** Worker 1 — Software Architect (Engineering Audit Swarm)  
**Codebase:** `quran-app` (Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3, Supabase SSR 0.12.7)  
**Live Application:** [https://quran-tracker-gamma.vercel.app](https://quran-tracker-gamma.vercel.app)  
**Repository:** [https://github.com/aliabdelazim7/Quran-Tracker.git](https://github.com/aliabdelazim7/Quran-Tracker.git)  
**Audit Scope:** Full Application Architecture, Module Boundaries, Layering, State Management, Authentication & RBAC Guards, SSR/PPR Boundaries, Maintainability, Performance Bottlenecks, and Feature Extensibility.

---

## 1. Executive Summary

An exhaustive, non-destructive architectural audit was performed on the Quran Tracker (`quran-app`) code repository. The application's goal is to provide a comprehensive digital companion for Quran memorization (Hifz), spaced repetition revision (Muraja'ah), teacher-led lessons (Sheikh), and AI-driven automated recitation validation via `@tilawa/core`.

While the application features well-conceived database migrations (`supabase/migrations/`) and rich Arabic UI flows, **the software architecture suffers from acute structural, security, performance, and state-management defects**. Most critically:
1. **Edge Middleware is completely dormant**: `src/proxy.ts` is ignored by Next.js because Next.js requires `middleware.ts`. All security headers and private route cache guards declared in proxy.ts are never executed.
2. **Sheikh Portal Authorization Fallthrough**: An unauthenticated user hitting `/sheikh/*` bypasses the shell guard because the guard checks `if (user && user.role !== 'sheikh')`, causing unauthenticated visitors (`user === null`) to render the full Sheikh shell and children before any client redirect.
3. **Sheikh Service Mutation Black Hole**: When a Sheikh records a student's lesson or assigns a memorization passage, `sheikh.service.ts` writes an audit event, generates a fake random ID, and **does not persist anything to the database or localStorage**. The student never receives the assignment, progress is not recorded, and data vanishes on reload.
4. **$O(N^2)$ Main-Thread Performance Bottleneck**: `QuranAppContext.tsx` calculates global progress stats by running sequential array scans (`find`) over the 6,236 Ayahs across all 30 Juz. For an active student, this triggers up to **~38.8 million iterations on the browser main thread** upon every state update, freezing mobile devices.
5. **100% Client-Component Rendering**: Literally 100% of route pages (35 of 35) declare `'use client'`. Root layout wraps the entire tree in client contexts, rendering Next.js 16 Partial Pre-Rendering (PPR) and Component Caching completely ineffective.
6. **Parallel Route Tree Duplication**: The project maintains duplicate parallel route paths (`/dashboard` vs `/student/dashboard`, `/lessons` vs `/student/lessons`, `/memorization` vs `/student/memorization`) where the student routes merely import and re-export root routes.

### Severity Summary Table

| Severity Level | Count | Definition |
| :--- | :---: | :--- |
| **P0 (Critical)** | **4** | Security vulnerabilities, silent data loss, severe runtime crashes, or complete architecture failure |
| **P1 (High)** | **6** | Major architectural anti-patterns, PPR failure, route tree duplication, disconnected features |
| **P2 (Medium)** | **6** | Code smells, dead validation schemas, unoptimized assets, fragile dependencies, polling loops |
| **P3 (Low)** | **4** | Documentation drift, non-standard import syntax, minor typing inconsistencies |
| **Total Findings** | **20** | **Comprehensive Audit Total** |

---

## 2. Architecture Reality vs. Documentation Drift

A comparison between the documented system design (`SYSTEM_ARCHITECTURE.md`, `DATA_FLOW.md`) and the actual implementation reveals profound divergence:

| Architecture Dimension | Documented State (`SYSTEM_ARCHITECTURE.md`) | Actual Codebase Reality | Architectural Assessment |
| :--- | :--- | :--- | :--- |
| **Edge Routing & Proxy** | "Next.js Edge Proxy (`proxy.ts`) enforces strict OWASP headers & private route protection" | File is named `src/proxy.ts`. Next.js requires `src/middleware.ts`. File is **never executed**. | **P0 Failure** (Dead Code) |
| **Server vs Client Components** | "Next.js App Router allows server components and client UI to be built together" | 35 of 35 route pages declare `'use client'`. Zero Server Components exist. | **P1 Anti-Pattern** (SPA masquerade) |
| **Sheikh Data Persistence** | "SheikhPortal --> PostgREST Query/Mutation" with atomic ACID transactions | `sheikh.service.ts` returns hardcoded mock data and fake IDs. No DB mutations occur. | **P0 Failure** (Data Loss) |
| **Database Tables** | Cites `user_roles`, `memorization_records`, `revision_queue`, `sheikh_invitations` | None of these tables exist. Actual schema uses `profiles.role`, `memorization_assignments`, `teacher_invitations`. | **P3 Drift** (Misleading Docs) |
| **UI Components** | Cites `components/student/*` and `components/sheikh/*` | Neither folder exists. Components are scattered in `components/dashboard`, `layout`, and `ui`. | **P2 Disorganization** |
| **Audio Storage** | "Supabase Storage (Encrypted S3 Bucket) for Student Recitation Audio (MP3/WebM)" | No audio upload exists. Recitation uses client-side WASM (`@tilawa/core`); audio is never uploaded. | **P3 Drift** (Fictional Feature) |
| **Input Validation** | "Input validation schemas with Zod" | Zod schemas exist in `schemas.ts` but are **never imported or executed in any form or API**. | **P2 Dead Validation** |
| **Partial Pre-Rendering** | `cacheComponents: true`, `partialPrefetching: true` in `next.config.ts` | Complete client-side provider boundary forces 100% client hydration; PPR cannot function. | **P1 Configuration Trap** |

---

## 3. Module Boundaries, Layering & Directory Organization

### 3.1 Layering Architecture Analysis

The codebase is organized into the following logical directories under `src/`:

```
src/
├── app/                  # Next.js 16 App Router (35 route pages + 2 API routes)
├── components/           # Reusable UI widgets (dashboard, layout, ui)
├── context/              # Monolithic client React contexts (AuthContext, QuranAppContext)
├── data/                 # Static Quran reference datasets (quranData, quranRubData, motivationalData)
├── features/             # AI Recitation vertical feature slice (ai-recitation)
├── lib/                  # Authorization rules, Supabase client factory, Zod schemas
├── services/             # Domain services (audit, invitation, relationship, sheikh)
└── types/                # Hand-crafted database and domain interface definitions
```

### 3.2 Key Boundary Violations

1. **Cross-Route Page Imports (`app -> app`)**:
   In Next.js App Router, route segments are meant to be isolated endpoints. In this application:
   - `src/app/student/dashboard/page.tsx:3` imports `DashboardPage` directly from `src/app/dashboard/page`.
   - `src/app/student/lessons/page.tsx:2` imports `LessonsPage` from `src/app/lessons/page`.
   - `src/app/student/memorization/page.tsx:2` imports `MemorizationPage` from `src/app/memorization/page`.
   - `src/app/student/reading/page.tsx:2` imports `ReadingPage` from `src/app/reading/page`.
   - `src/app/student/revision/page.tsx:2` imports `RevisionPage` from `src/app/revision/page`.
   - `src/app/student/statistics/page.tsx:2` imports `StatisticsPage` from `src/app/statistics/page`.
   - Conversely, `src/app/dashboard/recitation/page.tsx:3` imports `StudentRecitationPage` from `src/app/student/recitation/page`!
   *Impact:* Severe cross-route coupling. Bundlers duplicate page chunks, route boundaries are muddied, and tree shaking is defeated.

2. **Absence of Server Data Access Layer (DAL)**:
   There is no server-side Data Access Layer. Next.js App Router best practices call for fetching data in Server Components or dedicated server action repositories. Instead, client components query Supabase directly via `createBrowserClient` or interact with local state via `QuranAppContext`.

3. **Inverted Service-to-Context Coupling**:
   `QuranAppContext` handles persistence for student lessons and assignments by directly issuing Supabase queries and saving to `localStorage`. In contrast, `sheikh.service.ts` bypasses `QuranAppContext` entirely, leading to two parallel, disconnected data paths.

4. **Circular Dependency Scan**:
   Automated dependency graph cycle detection verified **0 circular dependency loops**. The codebase maintains an acyclic import graph, but suffers from extreme vertical coupling where high-level pages and low-level contexts are tightly interwoven.

---

## 4. State Management, Coupling & State Leakage

### 4.1 Monolithic State in `QuranAppContext.tsx` (1,184 Lines)

`QuranAppContext` acts as a monolithic global store containing:
- Ayah progress list (`progressList: UserAyahProgress[]`)
- Assignments list (`assignments: MemorizationAssignment[]`)
- Sheikh lessons list (`lessons: Lesson[]`)
- Revision sessions list (`revisionSessions: RevisionSession[]`)
- Reading tracker sessions list (`readingSessions: ReadingSession[]`)
- User configuration (`settings: UserSettings`)
- Achievement badges (`achievements: UserAchievement[]`)
- Notifications (`notifications: UserNotification[]`)
- Absence calculation state (`lastActivityDate`, `isWelcomeDismissed`)
- Global computed stats (`stats: { memorizedAyahsCount, masteredAyahsCount, ... }`)

#### Concrete Architectural Penalties:
- **Blast Radius of State Updates**: Because all state is housed in one context, any micro-update (such as marking an in-app notification as read via `markNotificationAsRead`) triggers a full re-render of every subscribed component—including high-cost components like the interactive Quran chart, the SVG navigation bar, and range selectors.
- **Race Conditions in Dual Persistence**: In `QuranAppContext.tsx:231-319`, state is initially hydrated from `localStorage` synchronously, and subsequently replaced asynchronously via a `Promise.all` fetch to Supabase. If the user performs mutations before the Supabase fetch resolves, local mutations are overwritten without conflict resolution.

### 4.2 State Leakage in Demo / Offline Mode

In `src/context/AuthContext.tsx:42-59`:
- A global `USERS_REGISTRY_KEY = 'rehlaty_users_registry'` is maintained in the browser's `localStorage`.
- In demo/offline mode, any email entered on the login page containing the word `"sheikh"` automatically receives the `sheikh` role with `verification_status: 'verified'` (`AuthContext.tsx:169-175`).
- Plaintext mock profiles and sessions are stored under unhashed localStorage keys.
- If multiple users share a workstation or browser profile, switching users can bleed progress data if the session ID is manipulated.

---

## 5. Duplicated Business Logic & Feature Silos

### 5.1 Divergent Lesson Creation Logic (Student vs. Sheikh)

There are two completely separate lesson recording implementations:
1. **Student Self-Recording** (`src/app/lessons/new/page.tsx`):
   - Uses `QuranAppContext.addLesson()`.
   - Persists lesson and passages to `lessons` and `lesson_passages` tables in Supabase and `localStorage`.
   - Automatically derives Ayah progress statuses (e.g. `excellent` -> `recited`, `needs_improvement` -> `needs_repetition`).
   - Automatically schedules follow-up memorization assignments.
2. **Sheikh Recording for Student** (`src/app/sheikh/students/[studentId]/lessons/new/page.tsx`):
   - Re-implements the exact same form fields, evaluation selectors, and passage inputs.
   - Calls `recordStudentLessonBySheikh()` in `sheikh.service.ts`.
   - **Does NOT save the lesson, passages, or derived progress.** It only records an audit log and returns a fake ID.

*Architectural Consequence:* The Sheikh cannot actually update the student's record, and the student's self-entry uses distinct, non-shared validation logic.

### 5.2 AI Recitation Feature Isolation

The AI Recitation feature (`src/features/ai-recitation/`) contains advanced capabilities (real-time phoneme matching, ONNX WebAssembly inference, and mistake classification). However, **it exists in complete isolation from the rest of the app**:
- When a recitation session finishes in `RecitationSummary.tsx:41-56`, `saveRecitationSession()` only writes to `ai_recitation_sessions` and `ai_recitation_findings`.
- It does **NOT** update `user_ayah_progress` in `QuranAppContext`.
- It does **NOT** update the status of the assigned `MemorizationAssignment`.
- It does **NOT** trigger achievement unlock checks or update dashboard progress metrics.
- A student can recite the entire Quran via AI Recitation, and their dashboard will continue to show 0% progress.

### 5.3 Duplicated Spaced Repetition Scheduling

Spaced repetition calculation is defined inside `QuranAppContext.tsx:741-746`:
```typescript
let daysToAdd = 7;
if (sessionData.evaluation === 'excellent') daysToAdd = 21;
else if (sessionData.evaluation === 'good') daysToAdd = 10;
else if (sessionData.evaluation === 'needs_improvement') daysToAdd = 3;
else if (sessionData.evaluation === 'must_repeat') daysToAdd = 1;
```
This identical logic is duplicated across `tests/businessLogic.test.ts` and `tests/functionalFlows.test.ts`, rather than residing in a single, authoritative domain model (`src/lib/domain/spaced-repetition.ts`).

---

## 6. Authentication, Authorization & Route Guards

### 6.1 The Dormant Middleware Vulnerability (`src/proxy.ts`)

The file `src/proxy.ts` defines:
```typescript
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  ...
  return response;
}
export const config = { matcher: ['/...'] };
```
**Fatal Architectural Flaw:** Next.js App Router **only** recognizes `middleware.ts` (or `src/middleware.ts`) exporting a `middleware` function. Next.js completely ignores `proxy.ts`.
- **Result:** None of the security headers (Clickjacking `DENY`, MIME sniffing `nosniff`, Strict Referrer) or route-specific `Cache-Control: no-store` headers are ever applied at the edge.
- **Severity:** **P0**.

### 6.2 Sheikh Portal Unauthenticated Render Bypass

In `src/components/layout/SheikhAppShell.tsx:48-69`:
```typescript
// Security guard check
if (user && user.role !== 'sheikh' && user.role !== 'admin') {
  return (
    <div className="min-h-screen flex items-center justify-center ...">
      <h2>غير مصرح بالدخول لبوابة الشيوخ</h2>
      ...
    </div>
  );
}

return (
  <div className="min-h-screen ...">
    <SheikhSidebar />
    ...
    <main>{children}</main>
  </div>
);
```
**Fatal Authorization Bypass:**
- If an unauthenticated visitor navigates directly to `/sheikh/dashboard`, `isLoading` resolves to `false`, and `user` is `null`.
- The condition `if (user && user.role !== 'sheikh' ...)` evaluates to **`false`** because `user` is null!
- The component **falls through to the main return statement**, rendering the complete Sheikh Portal layout, sidebar, header, and all `{children}` components!
- While `useEffect` triggers `router.push('/login')`, client-side redirects are asynchronous. Children mount, fire their initial network queries, and render UI before navigation occurs.
- **Severity:** **P0**.

### 6.3 Insecure Session Verification via `getSession()`

In `src/context/AuthContext.tsx:118`:
```typescript
const { data: { session } } = await supabase.auth.getSession();
```
- According to official Supabase security advisories, `getSession()` simply reads whatever JWT is stored in local storage and does **not** validate the token signature against the authentication server.
- Malicious users can modify localStorage claims to spoof identity in client components.
- Secure implementations must use `supabase.auth.getUser()`, which performs authentic cryptographic validation with GoTrue.

---

## 7. Server vs. Client Components, Hydration & PPR

### 7.1 Complete Absence of Server Components (35 / 35 Pages are Client)

A systematic scan of every `.tsx` page file in `src/app/` reveals that **100% of route pages are marked `'use client'`**:

```
src/app/layout.tsx                                -> Server Component (Root)
  └── AuthProvider ('use client')                 -> Client Boundary
        └── QuranAppProvider ('use client')       -> Client Boundary
              └── Page Component ('use client')   -> 100% Client Component
```

Because `RootLayout` unconditionally wraps `{children}` in two client context providers, the entire React component subtree is downgraded to client-side rendering.

#### Impacts on Modern Next.js Capabilities:
1. **PPR (Partial Pre-Rendering) is Disabled**:
   In `next.config.ts:4-5`, `partialPrefetching: true` and `cacheComponents: true` are enabled. However, because there are no static Server Component shells wrapping dynamic Suspense boundaries, Next.js cannot pre-render static HTML shells at build time.
2. **Hydration Waterfall**:
   Initial page load downloads massive JavaScript bundles. The browser must parse and execute all code before rendering the initial view, leading to high First Contentful Paint (FCP) and Time to Interactive (TTI).
3. **Data Fetching Over Client Waterfalls**:
   Every page fetches its data after mounting via `useEffect`, resulting in an awkward blank loading spinner on every screen.

### 7.2 The Page-Level `<AppShell>` Remounting Anti-Pattern

In standard Next.js App Router applications, shared navigation chrome (sidebars, headers, mobile bars) is placed in `layout.tsx` so that it persists across page transitions without unmounting.

In Quran Tracker:
- No layout files exist under `src/app/student/` or `src/app/sheikh/`.
- Every page explicitly imports and wraps itself in `<AppShell>` or `<SheikhAppShell>`.
- **Consequence:** Navigating from `/dashboard` to `/memorization` completely unmounts `<AppShell>`, destroys the sidebar DOM, wipes out scroll position, triggers layout shift, and re-executes all authentication `useEffect` hooks.

---

## 8. Performance, Testability & Architectural Bottlenecks

### 8.1 The $O(N^2)$ Progress Calculation Bottleneck

In `src/context/QuranAppContext.tsx:991-1003`:
```typescript
// Inside stats useMemo:
for (const j of JUZS) {
  const keys = getAyahKeysForRange(j.startSurah, j.startAyah, j.endSurah, j.endAyah);
  const memorizedInJuz = keys.filter((k) => {
    const [sStr, aStr] = k.split(':');
    const s = parseInt(sStr, 10);
    const a = parseInt(aStr, 10);
    // FULL ARRAY SCAN FOR EVERY SINGLE AYAH:
    const p = progressList.find((item) => item.surah_number === s && item.ayah_number === a);
    return p && (p.memorization_status === 'mastered' || p.memorization_status === 'recited');
  }).length;
  if (memorizedInJuz >= keys.length && keys.length > 0) {
    completedJuzCount++;
  }
}
```
#### Mathematical Complexity Breakdown:
- Total Ayahs in Quran: 6,236.
- For each of the 30 Juz, `keys` contains all Ayahs in that Juz (totaling 6,236 across all Juz).
- For every key, `progressList.find(...)` performs an $O(N)$ linear scan of `progressList`.
- If `progressList` contains $N = 6,236$ Ayahs:
  $$\text{Total Operations} \approx 6,236 \times 6,236 \approx 38,887,696 \text{ comparisons!}$$
- This computation occurs on the **client UI thread** inside a `useMemo` that re-runs whenever `progressList`, `lessons`, `revisionSessions`, or `readingSessions` change.
- On mobile devices, this causes noticeable 1–3 second UI freezes during routine interactions.

### 8.2 90MB ONNX Runtime WASM Assets Checked into Git

The `public/ort/` directory contains 26 binary WASM and MJS files totaling **~90 Megabytes**:
- `ort-wasm-simd-threaded.jsep.wasm` (28.3 MB)
- `ort-wasm-simd-threaded.asyncify.wasm` (26.7 MB)
- `ort-wasm-simd-threaded.jspi.wasm` (16.7 MB)
- `ort-wasm-simd-threaded.wasm` (14.2 MB)

*Architectural Impact:* Storing massive binary blobs directly in Git bloats repository clone sizes, taxes GitHub storage limits, slows down Vercel deployment builds, and bypasses standard CDN asset pipeline caching.

### 8.3 Fragile `node_modules` Asset Resolution in API Route

In `src/app/api/quran/passage/route.ts:16`:
```typescript
const filePath = path.join(process.cwd(), 'node_modules', '@tilawa', 'core', 'assets', 'ref-v2.json');
const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
```
- In serverless hosting environments (Vercel Lambda, AWS Lambda, Docker standalone builds), `node_modules` is pruned or bundled into virtual paths.
- Unless explicitly configured in `outputFileTracingIncludes`, `fs.readFileSync` on `node_modules` throws `ENOENT: no such file or directory`, returning 500 Internal Server Errors in production.

### 8.4 Test Suite Isolation & Phantom Zod Schemas

- **Phantom Schemas**: `src/lib/validation/schemas.ts` defines elaborate Zod schemas (`memorizationRangeSchema`, `lessonCreationSchema`, `lessonPassageSchema`, `userSettingsSchema`). These schemas are **tested** in `tests/securityAndHealth.test.ts`, creating the illusion of rigorous input validation. However, **not a single production page, API, or service ever imports or runs these schemas**.
- **Phantom Libraries**: `@hookform/resolvers` and `react-hook-form` are present in `package.json`, but are never imported in `src/`.
- **TypeScript Exclusion**: `tsconfig.json:34` explicitly excludes `tests/` from type-checking (`"exclude": ["node_modules", "tests"]`), meaning type breakages in test code are invisible to `tsc`.

---

## 9. Comprehensive Findings Log (Categorized by Severity)

### P0 (Critical Severity) Findings

```mermaid
flowchart LR
    P0_1["ARCH-P0-01\nDormant Edge Proxy\n(proxy.ts ignored)"]
    P0_2["ARCH-P0-02\nSheikh Shell Auth Bypass\n(Unauthenticated Leak)"]
    P0_3["ARCH-P0-03\nSheikh Mutation Black Hole\n(Silent Data Loss)"]
    P0_4["ARCH-P0-04\nO(N²) Main-Thread Stall\n(38M Iterations Freeze)"]

    P0_1 --> Risk1["Zero Edge Security & Header Protection"]
    P0_2 --> Risk2["Unauthorized UI & Component Execution"]
    P0_3 --> Risk3["Core Educational Workflow Broken"]
    P0_4 --> Risk4["Browser Tab Freezes on Mobile"]
```

#### Finding ARCH-P0-01: Dormant Edge Middleware (`src/proxy.ts` vs `src/middleware.ts`)
- **Severity:** P0 (Critical)
- **Component:** Edge Layer / Security Routing
- **Evidence:** `src/proxy.ts:4-31`
- **Description:** Next.js App Router requires edge middleware to be located at `middleware.ts` (or `src/middleware.ts`) exporting a function named `middleware`. The file is named `src/proxy.ts` and exports `function proxy()`. Next.js never executes this file.
- **Business Impact:** None of the security headers (OWASP frame protection, MIME sniffing prevention, referrer policy) or route cache controls (`Cache-Control: no-store` on `/student/*`, `/sheikh/*`, `/api/*`) are applied. Sensitive user data could be cached in shared proxy caches.
- **Recommended Solution:** Rename `src/proxy.ts` to `src/middleware.ts`, export `export function middleware(request: NextRequest)`, and integrate server-side session authentication checks.
- **Risk:** High security vulnerability. Low implementation risk to remediate.

#### Finding ARCH-P0-02: Unauthenticated Unauthorized Render Fallthrough in Sheikh Portal Shell
- **Severity:** P0 (Critical)
- **Component:** Sheikh Portal Authorization (`SheikhAppShell.tsx`)
- **Evidence:** `src/components/layout/SheikhAppShell.tsx:48-69`
- **Description:** Guard condition is `if (user && user.role !== 'sheikh' && user.role !== 'admin')`. When an unauthenticated visitor hits `/sheikh/*`, `user` is `null`, making the condition false. The component falls through and renders the entire `SheikhAppShell` and child components.
- **Business Impact:** Unauthorized access to Sheikh Portal UI, exposing portal structure and triggering unauthorized component mounts before any client redirect can execute.
- **Recommended Solution:** Update guard to: `if (!user || (user.role !== 'sheikh' && user.role !== 'admin')) { router.push('/login'); return <LoadingOrRedirect />; }`. Enforce route guard in `src/middleware.ts`.
- **Risk:** Severe authorization bypass.

#### Finding ARCH-P0-03: Disconnected Sheikh Service Layer Causing Silent Mutation Loss
- **Severity:** P0 (Critical)
- **Component:** Service Layer (`sheikh.service.ts`)
- **Evidence:** `src/services/sheikh.service.ts:85-200, 202-261, 263-308`
- **Description:** `recordStudentLessonBySheikh()` and `assignMemorizationBySheikh()` generate fake random IDs, log an audit entry, and **do not perform any database or localStorage insertions**. `getAuthorizedStudentDetails()` returns hardcoded mock assignments and lessons.
- **Business Impact:** Core feature failure. When a teacher evaluates a student or assigns homework, the operation appears to succeed, but data is discarded. Students never see their assignments; student progress is never updated.
- **Recommended Solution:** Implement real Supabase client mutations targeting `lessons`, `lesson_passages`, `memorization_assignments`, and `user_ayah_progress`, backed by transactional Postgres RPC procedures.
- **Risk:** Complete failure of teacher-student interactive capability.

#### Finding ARCH-P0-04: $O(N^2)$ Main-Thread Algorithmic Bottleneck in Progress Stats Engine
- **Severity:** P0 (Critical)
- **Component:** State Engine (`QuranAppContext.tsx`)
- **Evidence:** `src/context/QuranAppContext.tsx:991-1003, 1060-1079`
- **Description:** For each of the 30 Juz and 6,236 Ayahs, the code runs `progressList.find(...)`. With 6,236 logged Ayahs, this triggers ~38.8 million iterations on the main JavaScript thread on every state update.
- **Business Impact:** Complete UI freezing (1–3+ seconds) on mobile devices whenever any context action executes (marking notification, typing notes, finishing recitation). Triggers browser "Page Unresponsive" crashes.
- **Recommended Solution:** Index `progressList` into a `Map<string, UserAyahProgress>` with `${surah}:${ayah}` composite keys once per state transition ($O(N)$), enabling $O(1)$ constant-time lookup.
- **Risk:** Extreme performance degradation.

---

### P1 (High Severity) Findings

#### Finding ARCH-P1-01: 100% Client-Component Rendering & Total Failure of Partial Pre-Rendering (PPR)
- **Severity:** P1 (High)
- **Component:** App Layer / Rendering Architecture
- **Evidence:** All 35 route files in `src/app/**/*.tsx`; `src/app/layout.tsx:58-62`; `next.config.ts:4-5`
- **Description:** All pages are `'use client'`. Root layout wraps `{children}` in client contexts. Next.js 16 PPR cannot pre-render static HTML shells.
- **Business Impact:** High bundle size, poor SEO/Core Web Vitals, slow First Contentful Paint (FCP), and client data-fetching waterfalls.
- **Recommended Solution:** Deconstruct client contexts. Convert pages into Server Components with Suspense boundaries, moving client interactivity to leaf components.

#### Finding ARCH-P1-02: Parallel Duplicate Route Trees (`/` vs `/student/*`)
- **Severity:** P1 (High)
- **Component:** App Routing Topology
- **Evidence:** `src/app/student/*` importing `src/app/*`; `src/app/dashboard/recitation/page.tsx:3`
- **Description:** Dual parallel route hierarchies exist. Route shims in `/student/*` import root route pages. Links across the app are inconsistently split between root and `/student/` URLs.
- **Business Impact:** Violates Next.js module boundaries, breaks chunk splitting, confuses analytics, and prevents predictable routing.
- **Recommended Solution:** Migrate to standard Next.js Route Groups: `src/app/(portal)/student/*` and `src/app/(portal)/sheikh/*`, setting up 301 redirects for legacy URLs.

#### Finding ARCH-P1-03: Page-Level `<AppShell>` Remounting Anti-Pattern
- **Severity:** P1 (High)
- **Component:** Layout Architecture
- **Evidence:** `src/app/dashboard/page.tsx:145`, `src/app/sheikh/dashboard/page.tsx:46`, `src/app/lessons/page.tsx:45`
- **Description:** Shared navigation chrome is manually imported and wrapped by each page rather than declared in `layout.tsx`.
- **Business Impact:** Sidebars and headers are destroyed and remounted on every navigation, resetting scroll position and causing screen flicker.
- **Recommended Solution:** Move `<AppShell>` and `<SheikhAppShell>` into `src/app/student/layout.tsx` and `src/app/sheikh/layout.tsx`.

#### Finding ARCH-P1-04: Monolithic 1,184-Line React Context Store
- **Severity:** P1 (High)
- **Component:** State Architecture
- **Evidence:** `src/context/QuranAppContext.tsx:1-1184`
- **Description:** Single context houses all progress, assignments, lessons, revisions, readings, achievements, settings, and notifications.
- **Business Impact:** Widespread re-rendering cascades; high memory footprint; impossible to test slices in isolation.
- **Recommended Solution:** Break down into focused domain stores: `useProgressStore`, `useAssignmentsStore`, `useLessonsStore`, `useRevisionStore`, `useNotificationStore`.

#### Finding ARCH-P1-05: AI Recitation Feature Completely Siloed from Core State
- **Severity:** P1 (High)
- **Component:** Feature Integration (`ai-recitation`)
- **Evidence:** `src/features/ai-recitation/components/RecitationSummary.tsx:41-56`
- **Description:** Completed AI recitations only persist to `ai_recitation_sessions` and `ai_recitation_findings`. They never update `user_ayah_progress`, complete assignments, or update dashboard metrics.
- **Business Impact:** Students reciting via AI see zero update to their overall Quran progress.
- **Recommended Solution:** Wire `saveRecitationSession()` into `QuranAppContext` / domain services to mutate progress and mark linked assignments complete upon high confidence scores.

#### Finding ARCH-P1-06: Missing Server-Side Supabase Client & Cookie Store
- **Severity:** P1 (High)
- **Component:** Supabase Integration Layer
- **Evidence:** `src/lib/supabase/client.ts:1-20`
- **Description:** Only `createBrowserClient` is implemented. API routes (e.g. `/api/health`) erroneously call `createBrowserClient()`. No `createServerClient` exists.
- **Business Impact:** Server Components, Route Handlers, and Edge Middleware cannot authenticate users via cookies.
- **Recommended Solution:** Implement `src/lib/supabase/server.ts` using `createServerClient` from `@supabase/ssr` with `cookies()`.

---

### P2 (Medium Severity) Findings

#### Finding ARCH-P2-01: Fragile Runtime Dependency on node_modules in API Route
- **Severity:** P2 (Medium)
- **Component:** Route Handlers (`src/app/api/quran/passage/route.ts:16`)
- **Description:** Direct `fs.readFileSync` into `node_modules/@tilawa/core/assets/ref-v2.json` at runtime.
- **Impact:** Fails in serverless or Docker standalone deployments if node_modules is pruned.
- **Recommended Solution:** Copy `ref-v2.json` to `src/data/` or configure `outputFileTracingIncludes` in `next.config.ts`.

#### Finding ARCH-P2-02: Dead-Code Zod Validation Schemas & Unused Dependencies
- **Severity:** P2 (Medium)
- **Component:** Validation Layer (`src/lib/validation/schemas.ts`)
- **Description:** `memorizationRangeSchema`, `lessonCreationSchema`, `lessonPassageSchema`, and `userSettingsSchema` are defined and tested, but never used in any app code. `react-hook-form` is installed but never imported.
- **Impact:** Form inputs accept raw, unvalidated payloads. Phantom dependencies bloat package lockfile.
- **Recommended Solution:** Hook Zod schemas into form submissions and server action boundaries.

#### Finding ARCH-P2-03: Insecure Client-Side Session Check via `getSession()`
- **Severity:** P2 (Medium)
- **Component:** Authentication (`src/context/AuthContext.tsx:118`)
- **Description:** Uses unverified `supabase.auth.getSession()` on mount instead of cryptographically validated `getUser()`.
- **Impact:** Vulnerable to client-side localStorage token tampering.
- **Recommended Solution:** Migrate session checks to `supabase.auth.getUser()`.

#### Finding ARCH-P2-04: Duplicated Spaced Repetition Scheduling Logic
- **Severity:** P2 (Medium)
- **Component:** Domain Modeling (`QuranAppContext.tsx:741-746`)
- **Description:** Calculation of review intervals (21 days for excellent, 10 for good, 3 for needs improvement, 1 for must repeat) is hardcoded in UI context and test files.
- **Impact:** Domain logic is not reusable by server-side workers or cron jobs.
- **Recommended Solution:** Extract into `src/lib/domain/spaced-repetition.ts`.

#### Finding ARCH-P2-05: 90MB of Binary ONNX/WASM Assets Checked into Git
- **Severity:** P2 (Medium)
- **Component:** Static Assets (`public/ort/`)
- **Description:** 26 binary WASM and MJS files totaling ~90MB committed directly to Git repository.
- **Impact:** Repository bloat, slow clone and CI/CD deployment times.
- **Recommended Solution:** Exclude from Git, download via build script or fetch directly from CDN.

#### Finding ARCH-P2-06: Inefficient Busy-Wait Polling Loop in Tilawa Client
- **Severity:** P2 (Medium)
- **Component:** AI Recitation Client (`src/features/ai-recitation/lib/tilawa-client.ts:76-82`)
- **Description:** Uses `while (isInitializing) await new Promise(r => setTimeout(r, 100))` to handle concurrent initializations.
- **Impact:** Wastes CPU cycles and risks race conditions.
- **Recommended Solution:** Use a shared initialization `Promise<TilawaEngineHandle>`.

---

### P3 (Low Severity) Findings

#### Finding ARCH-P3-01: Non-Standard `.ts` Extension Imports and tsconfig Workaround
- **Severity:** P3 (Low)
- **Component:** TypeScript Configuration (`tsconfig.json:9`)
- **Description:** Files import types with explicit `.ts` extensions (e.g. `from '../../types/database.ts'`), requiring `"allowImportingTsExtensions": true`.
- **Impact:** Non-standard import syntax that breaks when standard bundler configs are applied.
- **Recommended Solution:** Strip `.ts` extensions from import paths and disable the compiler flag.

#### Finding ARCH-P3-02: Test Directory Excluded from TypeScript Compilation
- **Severity:** P3 (Low)
- **Component:** Testing / TypeScript Configuration (`tsconfig.json:34`)
- **Description:** `tsconfig.json` excludes `tests/`.
- **Impact:** Type regressions in test suites are not caught during `tsc --noEmit`.
- **Recommended Solution:** Include tests in tsconfig or maintain `tsconfig.test.json`.

#### Finding ARCH-P3-03: Minor Role Definition Discrepancy
- **Severity:** P3 (Low)
- **Component:** Authorization Types (`src/types/database.ts`)
- **Description:** `UserRole` allows `'student' | 'sheikh' | 'admin'`, while registration validation only allows `'student' | 'sheikh'`.
- **Impact:** Minor cognitive friction for developers.
- **Recommended Solution:** Centralize role definitions in `src/lib/authorization/roles.ts`.

#### Finding ARCH-P3-04: Extensive Architectural Documentation Drift
- **Severity:** P3 (Low)
- **Component:** Project Documentation (`SYSTEM_ARCHITECTURE.md`, `DATA_FLOW.md`)
- **Description:** Documentation references non-existent tables (`user_roles`, `revision_queue`), non-existent components, and unimplemented S3 audio storage.
- **Impact:** Confuses engineers and auditors.
- **Recommended Solution:** Update documentation to reflect reality.

---

## 10. Future Feature Extensibility Assessment

| Planned / Desired Feature | Architectural Feasibility (Current) | Blockers / Risks in Current Architecture | Remediation Required |
| :--- | :---: | :--- | :--- |
| **Multi-Teacher Circles (حلقات متعددة)** | **POOR** | Relationships assume a single direct link. Permissions table (`relationship_permissions`) is strictly 1:1. | Refactor schema to support `circles` and `circle_memberships` with role inheritance. |
| **Audio Recording Uploads (تسجيل صوتي)** | **BLOCKED** | Zero backend storage integration exists. Client lacks an audio upload pipeline. | Provision Supabase S3 storage bucket; build signed URL upload server action. |
| **Offline-First Background PWA Sync** | **POOR** | LocalStorage is completely overwritten by Supabase `Promise.all` fetch on startup. No merge engine. | Implement IndexedDB with CRDT or vector clock synchronization engine. |
| **Multi-Student Bulk Lesson Grading** | **IMPOSSIBLE** | `sheikh.service.ts` mutations are non-functional (mock only). | Build transactional Postgres RPC function for batch lesson recording. |
| **Realtime Live Recitation Streaming** | **MODERATE** | `@tilawa/core` runs well client-side, but WebSockets / Supabase Realtime channels are not hooked into sessions. | Subscribe Sheikh to student's active session via Supabase Realtime broadcasts. |

---

## 11. Target Architectural Blueprint & Strategic Remediation Roadmap

### 11.1 Proposed Target Architecture Diagram

```mermaid
flowchart TD
    subgraph Client["Client (Next.js 16 + PWA)"]
        Browser["User Browser / PWA"]
        TilawaEngine["@tilawa/core (Client-side ONNX / WASM)"]
    end

    subgraph Edge["Edge Infrastructure (Vercel Edge Network)"]
        EdgeMiddleware["Next.js Middleware (src/middleware.ts)\n- OWASP Security Headers\n- RBAC Route Guard (Cookie-based JWT)\n- Cache-Control: private, no-store"]
    end

    subgraph Server["Next.js 16 Server (App Router)"]
        subgraph RouteGroups["Route Groups"]
            StudentGroup["(portal)/student/layout.tsx\n(Persistent Shell & RSC)"]
            SheikhGroup["(portal)/sheikh/layout.tsx\n(Persistent Shell & RSC)"]
            PublicGroup["(public) /login, /register\n(Lightweight RSC)"]
        end
        ServerActions["Server Actions (src/actions/*)\n- recordLessonAction()\n- assignPassageAction()\n- Zod Input Validation"]
        ServerSupabase["Supabase Server Client\n(src/lib/supabase/server.ts)\nUsing cookies()"]
    end

    subgraph BaaS["Supabase EU-West-1 (PostgreSQL 17)"]
        PostgresDB[("PostgreSQL\n- 17 Tables\n- Canonical Hafs (6236 Ayahs)\n- Composite Indexes\n- RLS Policies")]
        RPCFunctions["Transactional RPCs\n- record_sheikh_lesson()\n- bulk_update_progress()"]
    end

    Browser -->|HTTPS Request| EdgeMiddleware
    EdgeMiddleware -->|Authenticated & Allowed| RouteGroups
    TilawaEngine -->|Session Findings| ServerActions
    StudentGroup --> ServerSupabase
    SheikhGroup --> ServerSupabase
    ServerActions --> ServerSupabase
    ServerSupabase --> PostgresDB
    ServerActions --> RPCFunctions
    RPCFunctions --> PostgresDB
```

### 11.2 Phased Remediation Plan

#### Phase 1: Critical Security & Integrity Hotfixes (Immediate — Days 1–3)
1. **Rename and Wire Edge Middleware**:
   - Rename `src/proxy.ts` to `src/middleware.ts`.
   - Export `export function middleware(request: NextRequest)`.
   - Enforce OWASP headers and cookie-based role redirects at the edge.
2. **Patch Sheikh Portal Shell Authorization**:
   - In `SheikhAppShell.tsx`, reject immediately if `!user || (user.role !== 'sheikh' && user.role !== 'admin')`.
3. **Fix the Sheikh Mutation Black Hole**:
   - In `src/services/sheikh.service.ts`, implement actual database mutations for `recordStudentLessonBySheikh()` and `assignMemorizationBySheikh()`.
4. **Optimize Progress Computation to $O(N)$**:
   - In `src/context/QuranAppContext.tsx`, index `progressList` into a `Map<string, UserAyahProgress>` to eliminate the 38.8-million iteration loop.

#### Phase 2: Structural Routing & State Decoupling (Short Term — Weeks 1–2)
1. **Consolidate Route Trees into Route Groups**:
   - Move `/student/*` and `/sheikh/*` into `src/app/(portal)/student/` and `src/app/(portal)/sheikh/`.
   - Remove duplicate root route files (`/dashboard`, `/memorization`, `/lessons`, etc.) and set up standard Next.js rewrites/redirects.
2. **Implement Persistent Layouts**:
   - Convert `<AppShell>` and `<SheikhAppShell>` into `layout.tsx` files within their respective route groups.
3. **Connect AI Recitation to Core Progress**:
   - In `RecitationSummary.tsx`, invoke `bulkUpdateRangeProgress` upon successful recitation completion.
4. **Implement Supabase Server Client**:
   - Create `src/lib/supabase/server.ts` using `createServerClient` and `cookies()`.

#### Phase 3: Modernization & Server Actions (Medium Term — Weeks 3–4)
1. **Transition to Server Components & Server Actions**:
   - Convert page wrappers to React Server Components.
   - Replace direct client-side Supabase writes with validated Server Actions (`recordLessonAction`, `assignPassageAction`) using existing Zod schemas in `schemas.ts`.
2. **Externalize ONNX / WASM Binaries**:
   - Remove 90MB `public/ort` binaries from Git. Download at build time or stream from CDN.
3. **Harmonize TypeScript & Tests**:
   - Strip `.ts` extensions from imports, remove `"allowImportingTsExtensions": true`, and include `tests/` in `tsconfig.json`.

---

## 12. Conclusion

The Quran Tracker project exhibits strong domain understanding, comprehensive Quranic data structures (Hafs 6,236 Ayahs), and impressive on-device AI capabilities via `@tilawa/core`. However, critical disconnects between the documented architecture and actual implementation—most notably the dormant edge proxy, the broken Sheikh persistence layer, the unauthenticated Sheikh shell bypass, and the $O(N^2)$ client bottleneck—compromise the application's production readiness, security, and scalability.

By executing the prioritized 3-phase remediation plan outlined above, the engineering team can swiftly elevate Quran Tracker to an enterprise-grade, secure, and blazing-fast cloud-native application.

---
*Report produced by Worker 1 (Software Architect) on November 25, 2026 for the Quran Tracker Engineering Audit Swarm.*
