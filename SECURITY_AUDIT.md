# Comprehensive Security Audit & Threat Assessment
## Application: "رحلتي مع القرآن" (Quran Tracker)

**Audit Date:** 2026-11-25  
**Auditor:** Worker 2: Security Engineer (Engineering Audit Swarm)  
**Target Codebase:** `c:\Users\Administrator\Desktop\Ali_Unfiltered_Nvidia_Video\Ali_Unfiltered_Nvidia_Video\quran-app`  
**Live Production URL:** https://quran-tracker-gamma.vercel.app  
**Repository:** https://github.com/aliabdelazim7/Quran-Tracker.git  
**Assessment Framework:** OWASP Top 10 (2021), ASVS 4.0, STRIDE Threat Model, Supabase Security Guidelines  

---

## 1. Executive Summary

An exhaustive, evidence-based security audit of the **"رحلتي مع القرآن" (Quran Tracker)** application was executed across all architectural tiers:
- **Authentication & Session Lifecycle:** Supabase Auth, client SDK initialization, token storage, and session validation.
- **Routing & Edge Security:** Next.js middleware, proxy routing, client vs. server-side route guards.
- **Role-Based Access Control (RBAC):** Student, Sheikh, and Admin boundary isolation and role immutability.
- **Database Row-Level Security (RLS):** Policies across all 13 PostgreSQL tables (`profiles`, `lessons`, `user_ayah_progress`, `memorization_assignments`, `lesson_passages`, `revision_sessions`, `reading_sessions`, `user_settings`, `user_achievements`, `user_notifications`, `teacher_student_relationships`, `relationship_permissions`, `teacher_invitations`, `audit_logs`, and AI recitation tables).
- **Database RPCs, Triggers, & Stored Procedures:** Inspection of `SECURITY DEFINER` functions, search paths, and parameter handling.
- **Invitation & Token Security:** Verification of cryptographic claims (SHA-256 token hashing vs. plaintext codes), entropy analysis, single-use enforcement, and brute-force resistance.
- **Relationship Lifecycle & Revocation:** Immediate cutoff verification upon disassociation.
- **Data Protection & Privacy:** Sanctity of personal devotional reading sessions (`reading_sessions`) and personal notes.
- **Secrets & Supply Chain Hygiene:** Static inspection of client chunks, git history, and dependency vulnerabilities (`npm audit`).

### Summary of Audit Findings by Severity

| Severity Level | Total Findings | Status | Core Vectors |
| :--- | :---: | :---: | :--- |
| **P0 (Critical)** | **4** | Unpatched | Role escalation on insert, Relationship IDOR / Unilateral reconnection, Student Sheikh impersonation, Missing server middleware |
| **P1 (High)** | **5** | Unpatched | Post-revocation assignment tampering, RPC info disclosure, Plaintext invitation codes (security theater), Missing notification insert policy, Progress RLS mismatch |
| **P2 (Medium)** | **4** | Unpatched | Unauthenticated audit log pollution, Permissive CSP (`unsafe-eval`), Insecure silent fallback to demo mode, Client-side session verification |
| **P3 (Low)** | **2** | Unpatched | Arbitrary achievement insertion, Missing CI/CD security scanning |

---

## 2. Threat Modeling & STRIDE Matrix

| Threat Category | Target Component | Attack Vector Identified | Actual Implementation Status | Residual Risk |
| :--- | :--- | :--- | :--- | :--- |
| **Spoofing** | Supabase Auth & Invitations | Student creates teacher invitation and impersonates Sheikh; client uses `getSession()` without server verification. | **VULNERABLE** (SEC-P0-003, SEC-P2-004) | **HIGH**: Any student can pose as a Quran teacher and link other students. |
| **Tampering** | `memorization_assignments` & `teacher_student_relationships` | Revoked teacher modifies student assignments; teacher modifies `student_id` or flips `status` back to `active`. | **VULNERABLE** (SEC-P0-002, SEC-P1-001) | **CRITICAL**: Revocation can be undone unilaterally by teachers. |
| **Repudiation** | `audit_logs` | Anonymous callers or authenticated users inject fabricated audit events or spoof `actor_role`. | **VULNERABLE** (SEC-P2-001) | **MEDIUM**: Audit trail integrity cannot be legally guaranteed. |
| **Information Disclosure** | `check_is_teacher_of_student` RPC & Invitations | Unauthenticated users probe relationship status of arbitrary UUID pairs; invitation codes brute-forced. | **VULNERABLE** (SEC-P1-002, SEC-P1-003) | **HIGH**: Mapping of private teacher-student circles. |
| **Denial of Service** | `audit_logs` & Invitation RPCs | Flooding `audit_logs` via unauthenticated inserts; high-frequency requests on un-rate-limited RPCs. | **VULNERABLE** (SEC-P2-001, SEC-P1-003) | **MEDIUM**: Database storage and connection pool exhaustion. |
| **Elevation of Privilege** | `profiles` Table | Direct INSERT on `profiles` during registration allows specifying `role = 'admin'` or `role = 'sheikh'`. | **VULNERABLE** (SEC-P0-001) | **CRITICAL**: Unrestricted privilege escalation to admin. |

---

## 3. Detailed Audit Findings

```
================================================================================
CRITICAL SEVERITY FINDINGS (P0)
================================================================================
```

### [SEC-P0-001] Privilege Escalation via Unchecked Role on Profile Creation (`public.profiles`)
- **Finding ID:** SEC-P0-001
- **Severity:** P0 (Critical)
- **Component:** PostgreSQL Schema / Trigger `trg_protect_profile_role` / `src/context/AuthContext.tsx`
- **Evidence:**
  - `supabase/migrations/20261124_schema.sql:242`:
    ```sql
    CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
    ```
  - `supabase/migrations/20261124_rbac_multi_role.sql:193-196`:
    ```sql
    DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
    CREATE TRIGGER trg_protect_profile_role
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();
    ```
  - `src/context/AuthContext.tsx:315-320`:
    ```typescript
    const { error: profErr } = await supabase.from('profiles').insert({
      id: data.user.id,
      display_name: displayName,
      role: validRole,
      verification_status: authUser.verification_status
    });
    ```
- **Description:**
  The trigger `trg_protect_profile_role` was designed to prevent role modification, but it is registered strictly as `BEFORE UPDATE ON public.profiles`. There is **no trigger for `BEFORE INSERT`**. Furthermore, the RLS policy for INSERT only verifies `WITH CHECK (auth.uid() = id)`. When an attacker signs up via Supabase Auth, they can bypass the frontend client logic and directly issue an HTTP POST to the PostgREST API with payload `{"id": "<uid>", "display_name": "Attacker", "role": "admin", "verification_status": "verified"}`. The database accepts the row because the user ID matches `auth.uid()`, the CHECK constraint accepts `'admin'`, and no INSERT trigger exists to reject or reset the role.
- **Reproduction Scenario:**
  1. Attacker signs up with standard credentials via `supabase.auth.signUp({ email, password })`.
  2. Before or instead of the application inserting the profile, the attacker executes:
     ```javascript
     await supabase.from('profiles').insert({
       id: user.id,
       display_name: 'Super Admin Attacker',
       role: 'admin',
       verification_status: 'verified'
     });
     ```
  3. The insert succeeds with status 201 Created. The attacker now possesses full `admin` privileges in the database and portal guards.
- **Business Impact:**
  Complete compromise of application authorization boundaries. Any self-registered user can attain platform administrative standing.
- **Recommended Solution:**
  1. Change the trigger definition to execute on both INSERT and UPDATE:
     ```sql
     DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
     CREATE TRIGGER trg_protect_profile_role
     BEFORE INSERT OR UPDATE ON public.profiles
     FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();
     ```
  2. Update `protect_profile_role()` function to enforce default roles on INSERT:
     ```sql
     CREATE OR REPLACE FUNCTION public.protect_profile_role()
     RETURNS TRIGGER
     LANGUAGE plpgsql
     SECURITY DEFINER
     SET search_path = ''
     AS $$
     BEGIN
       IF TG_OP = 'INSERT' THEN
         IF (auth.role() <> 'service_role') THEN
           NEW.role := 'student';
           NEW.verification_status := 'unverified';
         END IF;
       ELSIF TG_OP = 'UPDATE' THEN
         IF NEW.role <> OLD.role AND (auth.role() <> 'service_role') THEN
           RAISE EXCEPTION 'Security Violation: Cannot modify account role directly.';
         END IF;
         IF NEW.verification_status <> OLD.verification_status AND (auth.role() <> 'service_role') THEN
           RAISE EXCEPTION 'Security Violation: Cannot modify verification status directly.';
         END IF;
       END IF;
       NEW.updated_at := NOW();
       RETURN NEW;
     END;
     $$;
     ```

---

### [SEC-P0-002] Insecure Direct Object Reference (IDOR) & Unilateral Relationship Reconnection on `teacher_student_relationships`
- **Finding ID:** SEC-P0-002
- **Severity:** P0 (Critical)
- **Component:** PostgreSQL RLS Policy / `public.teacher_student_relationships`
- **Evidence:**
  - `supabase/migrations/20261124_rbac_multi_role.sql:203-205`:
    ```sql
    CREATE POLICY "Students can update/revoke their relationships"
      ON public.teacher_student_relationships FOR UPDATE
      USING (auth.uid() = student_id OR auth.uid() = teacher_id);
    ```
- **Description:**
  The UPDATE policy on `teacher_student_relationships` allows execution if `auth.uid() = student_id OR auth.uid() = teacher_id`. In PostgreSQL, when an UPDATE policy lacks an explicit `WITH CHECK` expression, the `USING` clause is evaluated against both the old and new row states.
  This introduces two critical vulnerabilities:
  1. **Unilateral Reconnection / Revocation Invalidation:** If a student revokes a relationship (`status = 'revoked'`), the disassociated teacher can issue `UPDATE teacher_student_relationships SET status = 'active' WHERE id = ...`. Because `auth.uid() = teacher_id` is true, the database executes the update, reinstating the teacher's active status and data access without the student's consent.
  2. **Student Hijacking (IDOR):** A teacher can modify the `student_id` column to reference any victim student's UUID (`student_id = <victim_uuid>`). Because `teacher_id = auth.uid()` remains satisfied on both old and new rows, the update succeeds. The teacher immediately gains authorized access to the victim student's records under RLS.
- **Reproduction Scenario:**
  1. Teacher A is revoked by Student A.
  2. Teacher A issues a PostgREST patch:
     ```javascript
     await supabase
       .from('teacher_student_relationships')
       .update({ status: 'active', revoked_at: null })
       .eq('teacher_id', teacherA.id);
     ```
  3. The query succeeds. Teacher A now re-accesses Student A's memorization and lessons.
  4. Teacher A patches `student_id: '<student_B_id>'`. The query succeeds. Teacher A now accesses Student B's data without any invite or confirmation.
- **Business Impact:**
  Renders student consent and revocation meaningless. Allows malicious or rogue teachers to harvest progress data across arbitrary student accounts.
- **Recommended Solution:**
  1. Implement an immutable column trigger on `teacher_student_relationships`:
     ```sql
     CREATE OR REPLACE FUNCTION public.protect_relationship_columns()
     RETURNS TRIGGER
     LANGUAGE plpgsql
     SECURITY DEFINER
     SET search_path = ''
     AS $$
     BEGIN
       IF NEW.teacher_id <> OLD.teacher_id OR NEW.student_id <> OLD.student_id THEN
         RAISE EXCEPTION 'Security Violation: Cannot reassign relationship participant IDs.';
       END IF;
       -- Only student or service_role can reactivate or alter status
       IF OLD.status = 'revoked' AND NEW.status = 'active' AND (auth.uid() = OLD.teacher_id) THEN
         RAISE EXCEPTION 'Security Violation: Teachers cannot reactivate a revoked relationship.';
       END IF;
       RETURN NEW;
     END;
     $$;

     CREATE TRIGGER trg_protect_relationship_columns
     BEFORE UPDATE ON public.teacher_student_relationships
     FOR EACH ROW EXECUTE FUNCTION public.protect_relationship_columns();
     ```
  2. Enforce strict `WITH CHECK` on the UPDATE policy restricting teacher updates solely to `status = 'revoked'`.

---

### [SEC-P0-003] Student Impersonation of Sheikh via Unrestricted Teacher Invitation Creation
- **Finding ID:** SEC-P0-003
- **Severity:** P0 (Critical)
- **Component:** PostgreSQL RLS / `public.teacher_invitations` & `accept_teacher_invitation` RPC
- **Evidence:**
  - `supabase/migrations/20261124_rbac_multi_role.sql:229-232`:
    ```sql
    CREATE POLICY "Teachers can insert invitations"
      ON public.teacher_invitations FOR INSERT
      WITH CHECK (teacher_id = auth.uid());
    ```
  - `supabase/migrations/20261124_rbac_multi_role.sql:449-453, 475-488`:
    ```sql
    -- Ensure caller is a student
    SELECT role INTO v_student_role FROM public.profiles WHERE id = v_student_id;
    IF v_student_role <> 'student' THEN
      RAISE EXCEPTION 'Only students can accept teacher invitations.';
    END IF;

    -- Create or reactivate relationship
    INSERT INTO public.teacher_student_relationships (
      teacher_id, student_id, status, connected_at, accepted_at
    ) VALUES (
      v_inv.teacher_id, v_student_id, 'active', NOW(), NOW()
    ) ...
    ```
- **Description:**
  The INSERT policy on `teacher_invitations` only validates that `teacher_id = auth.uid()`. It **does not check that the user's role is `sheikh`**. Any student account can insert rows into `teacher_invitations`. When another student redeems this code via `accept_teacher_invitation(p_code)`, the RPC checks that the *recipient* is a student, but **never checks whether `v_inv.teacher_id` is a verified `sheikh`**.
  As a result, Student A can invite Student B, establishing Student A as the "Teacher" over Student B. Student A now obtains teacher-level read and write access over Student B's progress and lessons.
- **Reproduction Scenario:**
  1. Student A calls `supabase.from('teacher_invitations').insert({ teacher_id: studentA.id, invite_code: 'QRN-TEST-HACK', token_hash: '...' })`.
  2. Student B executes `supabase.rpc('accept_teacher_invitation', { p_code: 'QRN-TEST-HACK' })`.
  3. The RPC creates a record in `teacher_student_relationships` with `teacher_id = studentA.id` and `student_id = studentB.id`.
  4. Student A logs in, enters `/sheikh/students`, and sees Student B listed as their student with full access to lessons and assignments.
- **Business Impact:**
  Breaks peer-to-peer data boundaries. Allows students to spy on other students' memorization progress and masquerade as certified teachers.
- **Recommended Solution:**
  1. Enforce role verification on `teacher_invitations` INSERT policy:
     ```sql
     DROP POLICY IF EXISTS "Teachers can insert invitations" ON public.teacher_invitations;
     CREATE POLICY "Only verified teachers can insert invitations"
       ON public.teacher_invitations FOR INSERT
       WITH CHECK (
         teacher_id = auth.uid()
         AND EXISTS (
           SELECT 1 FROM public.profiles
           WHERE id = auth.uid() AND role = 'sheikh' AND verification_status = 'verified'
         )
       );
     ```
  2. Add role verification in `accept_teacher_invitation`:
     ```sql
     -- Ensure invitation belongs to a verified sheikh
     IF NOT EXISTS (
       SELECT 1 FROM public.profiles
       WHERE id = v_inv.teacher_id AND role = 'sheikh'
     ) THEN
       RAISE EXCEPTION 'Security Violation: Invitation issuer is not an authorized teacher.';
     END IF;
     ```

---

### [SEC-P0-004] Complete Absence of Server-Side Route Guarding (`src/proxy.ts` Orphan File)
- **Finding ID:** SEC-P0-004
- **Severity:** P0 (Critical)
- **Component:** Next.js Edge / Routing Architecture / `src/proxy.ts`
- **Evidence:**
  - `src/proxy.ts:4-25`
  - Absence of `middleware.ts` or `src/middleware.ts` at repository root.
- **Description:**
  In Next.js (versions 14, 15, and 16), the edge middleware convention strictly requires the entry file to be named `middleware.ts` (or `src/middleware.ts`) exporting a function named `middleware`. The application contains `src/proxy.ts` exporting `proxy()`. Next.js does not recognize or execute `proxy.ts`.
  As a consequence:
  - **Zero server-side route guarding exists.**
  - All route protection logic relies on client-side React execution inside `SheikhAppShell.tsx` and `AppShell.tsx` via `useEffect`.
  - An HTTP client (curl, search crawlers, or clients with disabled JavaScript) requesting `/sheikh/dashboard`, `/sheikh/students`, or `/student/settings` receives the raw pre-rendered HTML without redirection.
  - While sensitive database queries occur on the client via Supabase SDK (mitigating raw DB data leakage in static HTML), structural application UI, navigation endpoints, and static metadata are exposed unauthenticated.
- **Reproduction Scenario:**
  1. Execute: `curl -i -k https://quran-tracker-gamma.vercel.app/sheikh/dashboard`.
  2. Observe HTTP 200 OK with full HTML shell rendered, rather than HTTP 307/308 redirect to `/login`.
- **Business Impact:**
  Failure of defense-in-depth. Critical admin and teacher portal endpoints are not gated at the network edge.
- **Recommended Solution:**
  1. Rename `src/proxy.ts` to `src/middleware.ts`.
  2. Export `middleware(request: NextRequest)` adhering to Next.js middleware conventions:
     ```typescript
     import { NextResponse } from 'next/server';
     import type { NextRequest } from 'next/server';

     export function middleware(request: NextRequest) {
       const response = NextResponse.next();
       // Enforce Cache-Control and Security Headers
       const pathname = request.nextUrl.pathname;
       if (pathname.startsWith('/student') || pathname.startsWith('/sheikh') || pathname.startsWith('/api')) {
         response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
       }
       return response;
     }

     export const config = {
       matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
     };
     ```
  3. Integrate Supabase SSR server-side token validation inside `middleware.ts` to redirect unauthenticated requests before HTML compilation.

---

```
================================================================================
HIGH SEVERITY FINDINGS (P1)
================================================================================
```

### [SEC-P1-001] Sheikh Retains Write Access to Student Assignments Post-Revocation
- **Finding ID:** SEC-P1-001
- **Severity:** P1 (High)
- **Component:** PostgreSQL RLS / `public.memorization_assignments`
- **Evidence:**
  - `supabase/migrations/20261124_rbac_multi_role.sql:271-275`:
    ```sql
    DROP POLICY IF EXISTS "Users can update own assignments" ON public.memorization_assignments;
    CREATE POLICY "Student or creator Sheikh can update assignments" ON public.memorization_assignments FOR UPDATE
      USING (
        auth.uid() = user_id
        OR (created_by = auth.uid())
      );
    ```
- **Description:**
  While SELECT and INSERT policies on `memorization_assignments` correctly verify active relationship status (`r.status = 'active'`), the UPDATE policy only checks `created_by = auth.uid()`. When a student revokes a teacher, the teacher retains the ability to issue UPDATE statements on any assignment they previously authored for that student.
- **Reproduction Scenario:**
  1. Teacher creates an assignment for Student.
  2. Student revokes Teacher in `/student/teacher`.
  3. Teacher executes:
     ```javascript
     await supabase
       .from('memorization_assignments')
       .update({ notes: 'Vandalized assignment notes', status: 'needs_repetition' })
       .eq('created_by', teacher.id);
     ```
  4. The update succeeds despite the revoked relationship status.
- **Business Impact:**
  Breaks data isolation upon termination of the pedagogical relationship. Former teachers can tamper with student records.
- **Recommended Solution:**
  Update the policy to verify that the teacher-student relationship remains active:
  ```sql
  DROP POLICY IF EXISTS "Student or creator Sheikh can update assignments" ON public.memorization_assignments;
  CREATE POLICY "Student or active creator Sheikh can update assignments" ON public.memorization_assignments FOR UPDATE
    USING (
      auth.uid() = user_id
      OR (
        created_by = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.teacher_student_relationships r
          WHERE r.teacher_id = auth.uid()
            AND r.student_id = memorization_assignments.user_id
            AND r.status = 'active'
        )
      )
    );
  ```

---

### [SEC-P1-002] Security Definer Relationship Probing & Information Leakage in `check_is_teacher_of_student`
- **Finding ID:** SEC-P1-002
- **Severity:** P1 (High)
- **Component:** Stored Procedure / `public.check_is_teacher_of_student`
- **Evidence:**
  - `supabase/migrations/20261124_rbac_multi_role.sql:118-153`:
    ```sql
    CREATE OR REPLACE FUNCTION public.check_is_teacher_of_student(
      p_teacher_id UUID,
      p_student_id UUID,
      p_permission_col TEXT DEFAULT NULL
    ) RETURNS BOOLEAN
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    ...
    ```
- **Description:**
  The function executes with `SECURITY DEFINER` privileges and bypasses RLS. However, it does not check the caller's identity (`auth.uid()`). Any authenticated or anonymous user can invoke this function passing arbitrary teacher and student UUIDs. If the pair has an active relationship, the function returns `true`. If `p_permission_col` is supplied, it executes dynamic SQL returning that permission's boolean value.
- **Reproduction Scenario:**
  1. An attacker gathers user UUIDs (from public forums or intercepted invitations).
  2. The attacker calls `supabase.rpc('check_is_teacher_of_student', { p_teacher_id: targetTeacherId, p_student_id: targetStudentId })`.
  3. The RPC returns `true`, confirming private educational association without authorization.
- **Business Impact:**
  Information disclosure of user relationships and permission structures to unauthorized third parties.
- **Recommended Solution:**
  Restrict caller authorization in the function header:
  ```sql
  IF auth.uid() IS NULL OR (auth.uid() <> p_teacher_id AND auth.uid() <> p_student_id AND auth.role() <> 'service_role') THEN
    RAISE EXCEPTION 'Access Denied: Caller is not a participant in this relationship.';
  END IF;
  ```

---

### [SEC-P1-003] Plaintext Invitation Code Storage & Cryptographic Token Hashing Ineffectiveness (Security Theater)
- **Finding ID:** SEC-P1-003
- **Severity:** P1 (High)
- **Component:** Invitation System / `src/services/invitation.service.ts` & Database Schema
- **Evidence:**
  - `src/services/invitation.service.ts:41-45, 161-163`:
    ```typescript
    const rawToken = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36);
    const rawCode = generateHumanCode();
    const tokenHash = await sha256(rawToken + rawCode);
    ...
    const { data, error } = await supabase.rpc('verify_invitation_code', {
      p_code: normalized,
    });
    ```
  - `supabase/migrations/20261124_rbac_multi_role.sql:408, 458`:
    ```sql
    WHERE invite_code = UPPER(TRIM(p_code)) AND revoked_at IS NULL AND accepted_at IS NULL
    ```
- **Description:**
  `SECURITY.md` and `SECURITY_AUDIT.md` claim that invitations are protected via cryptographic SHA-256 token hashing (`token_hash`) from 32-byte tokens (`crypto.randomBytes(32)`).
  In reality:
  1. `token_hash` is computed from `randomUUID + rawCode` and stored in the table, but **is never verified or used anywhere in the codebase**.
  2. Both `verify_invitation_code` and `accept_teacher_invitation` look up records strictly using `invite_code = UPPER(TRIM(p_code))`.
  3. The raw human code is stored in **clear plaintext** in the database.
  4. The code is only 6 alphanumeric characters (`QRN-XXX-YYY`) generated via `Math.random()` (not cryptographically secure PRNG), yielding only ~30 bits of entropy.
  5. There is no rate limiting on the `verify_invitation_code` RPC.
- **Reproduction Scenario:**
  1. An attacker scripts calls to `verify_invitation_code` testing combinations of `QRN-[A-Z2-9]{3}-[A-Z2-9]{3}`.
  2. Due to low entropy and lack of rate-limiting, valid pending teacher invitation codes can be systematically enumerated.
- **Business Impact:**
  Interception and hijacking of teacher invitations; unsolicited connections to teachers.
- **Recommended Solution:**
  1. Use `crypto.getRandomValues()` for code generation.
  2. Store only the SHA-256 hash of the normalized invite code: `token_hash = sha256(normalizedCode)`.
  3. Query by hash in database stored procedures: `WHERE token_hash = sha256(p_code)`.
  4. Implement IP-based rate limiting on the verification RPC.

---

### [SEC-P1-004] Functional Broken Access Control: Missing INSERT Policy on `public.user_notifications`
- **Finding ID:** SEC-P1-004
- **Severity:** P1 (High)
- **Component:** PostgreSQL RLS / `public.user_notifications`
- **Evidence:**
  - `supabase/migrations/20261124_schema.sql:294-297`:
    ```sql
    -- user_notifications
    CREATE POLICY "Users can view own notifications" ON public.user_notifications FOR SELECT USING (auth.uid() = user_id);
    CREATE POLICY "Users can update own notifications" ON public.user_notifications FOR UPDATE USING (auth.uid() = user_id);
    CREATE POLICY "Users can delete own notifications" ON public.user_notifications FOR DELETE USING (auth.uid() = user_id);
    ```
  - `src/context/QuranAppContext.tsx:360, 502`:
    ```typescript
    await supabase.from('user_notifications').insert(newNotif);
    ```
- **Description:**
  Row-Level Security is enabled on `public.user_notifications`. However, the migration defines policies for SELECT, UPDATE, and DELETE, but **omits an INSERT policy entirely**.
  Under PostgreSQL RLS rules, if RLS is enabled and no matching policy permits the INSERT operation, the database rejects the insert with error `42501 (new row violates row-level security policy)`.
  In production mode against Supabase, all notification generation (daily reminders, milestone achievements, revision notifications) fails silently with an error caught in console.
- **Reproduction Scenario:**
  1. Connected to live Supabase project.
  2. User triggers an action that creates a notification (e.g. unlocks milestone).
  3. Application executes `supabase.from('user_notifications').insert(...)`.
  4. PostgREST returns 403 Forbidden / 42501 RLS policy violation.
- **Business Impact:**
  Notification system is inoperable under production Supabase mode.
- **Recommended Solution:**
  Deploy migration adding the missing INSERT policy:
  ```sql
  CREATE POLICY "Users can insert own notifications"
    ON public.user_notifications FOR INSERT
    WITH CHECK (auth.uid() = user_id);
  ```

---

### [SEC-P1-005] Discrepancy Between RLS and Application Layer for `user_ayah_progress`
- **Finding ID:** SEC-P1-005
- **Severity:** P1 (High)
- **Component:** PostgreSQL RLS / `public.user_ayah_progress` vs Sheikh Service
- **Evidence:**
  - `supabase/migrations/20261124_schema.sql:246`:
    ```sql
    CREATE POLICY "Users can view own ayah progress" ON public.user_ayah_progress FOR SELECT USING (auth.uid() = user_id);
    ```
  - `supabase/migrations/20261124_rbac_multi_role.sql`: No policy added for teacher SELECT on `user_ayah_progress`.
- **Description:**
  The schema allows only `auth.uid() = user_id` to SELECT from `user_ayah_progress`. No policy was created in `20261124_rbac_multi_role.sql` allowing active, authorized Sheikhs to read their students' ayah memorization progress.
  In `src/services/sheikh.service.ts` (lines 190–195), the application masks this by returning hard-coded mock statistics (`memorizedAyahs: 240, masteredAyahs: 180`). If the frontend attempted to fetch live student progress, PostgREST would return 0 rows.
- **Reproduction Scenario:**
  1. Sheikh authenticates and navigates to student details page.
  2. If real database query `supabase.from('user_ayah_progress').select('*').eq('user_id', studentId)` were issued, PostgREST returns empty array `[]` due to RLS filter.
- **Business Impact:**
  Prevents real student progress tracking by teachers in production.
- **Recommended Solution:**
  Add a scoped SELECT policy for teachers:
  ```sql
  CREATE POLICY "Authorized teachers can view student ayah progress"
    ON public.user_ayah_progress FOR SELECT
    USING (
      auth.uid() = user_id
      OR EXISTS (
        SELECT 1 FROM public.teacher_student_relationships r
        JOIN public.relationship_permissions p ON p.relationship_id = r.id
        WHERE r.teacher_id = auth.uid()
          AND r.student_id = user_ayah_progress.user_id
          AND r.status = 'active'
          AND p.can_view_memorization = true
      )
    );
  ```

---

```
================================================================================
MEDIUM SEVERITY FINDINGS (P2)
================================================================================
```

### [SEC-P2-001] Unauthenticated and Unrestricted Audit Log Insertion
- **Finding ID:** SEC-P2-001
- **Severity:** P2 (Medium)
- **Component:** PostgreSQL RLS / `public.audit_logs`
- **Evidence:**
  - `supabase/migrations/20261124_rbac_multi_role.sql:378-379`:
    ```sql
    CREATE POLICY "System and authorized users can insert audit logs" ON public.audit_logs FOR INSERT
      WITH CHECK (auth.uid() = actor_id OR actor_id IS NULL);
    ```
- **Description:**
  The INSERT policy permits any caller where `actor_id IS NULL`. This allows unauthenticated anonymous clients (`anon` key) to insert arbitrary records into `audit_logs`. The table schema has no check constraints on `action`, `resource_type`, or `actor_role`. An attacker can spoof audit records claiming `actor_role = 'admin'` or `'system'` and flood the table.
- **Business Impact:**
  Audit trail pollution, repudiation issues, and potential storage denial of service.
- **Recommended Solution:**
  Restrict audit log insertion to authenticated users (`WITH CHECK (auth.uid() = actor_id)`) and validate that `actor_role` corresponds to the caller's actual role in `profiles`.

---

### [SEC-P2-002] Content Security Policy (CSP) Includes `'unsafe-eval'` and `'unsafe-inline'`
- **Finding ID:** SEC-P2-002
- **Severity:** P2 (Medium)
- **Component:** HTTP Security Headers / `next.config.ts`
- **Evidence:**
  - `next.config.ts:56-57`:
    ```typescript
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://fonts.googleapis.com https://cdn.jsdelivr.net blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    ```
- **Description:**
  The CSP header delivered by Next.js includes `'unsafe-eval'` and `'unsafe-inline'`. While required for Turbopack runtime development and client-side ONNX runtime WebAssembly compilation, having `'unsafe-eval'` in production weakens defense against Cross-Site Scripting (XSS).
- **Recommended Solution:**
  Isolate ONNX execution within a sandboxed Web Worker (`worker-src 'self' blob:`) and remove `'unsafe-eval'` from main page scripts in production builds.

---

### [SEC-P2-003] Insecure Silent Fallback to Demo Mode on Configuration Error
- **Finding ID:** SEC-P2-003
- **Severity:** P2 (Medium)
- **Component:** Client Authentication Context / `src/context/AuthContext.tsx`
- **Evidence:**
  - `src/context/AuthContext.tsx:157-200, 411-433`:
    ```typescript
    if (!isSupabaseConfigured()) {
      // Mock / Offline Auth with persistent registry lookup
      ...
    ```
- **Description:**
  If Supabase environment variables are missing or corrupted in a production deployment, the application silently degrades to "Demo Mode". In this mode, authentication is entirely simulated in `localStorage`, role switching is unrestricted via `switchDemoRole()`, and all authorization checks trivially pass.
- **Business Impact:**
  Production deployment misconfiguration results in complete loss of security boundaries without alerting administrators or users.
- **Recommended Solution:**
  In `AuthContext.tsx`, throw an explicit configuration error if `process.env.NODE_ENV === 'production'` and `!isSupabaseConfigured()`.

---

### [SEC-P2-004] Client-Side Session State Relies on `getSession()` Instead of Server Verification
- **Finding ID:** SEC-P2-004
- **Severity:** P2 (Medium)
- **Component:** Session Lifecycle / `src/context/AuthContext.tsx`
- **Evidence:**
  - `src/context/AuthContext.tsx:118`:
    ```typescript
    const { data: { session } } = await supabase.auth.getSession();
    ```
- **Description:**
  `supabase.auth.getSession()` reads the JWT token from browser local storage without making a network call to validate that the user account is still active, unbanned, or that the session has not been revoked on the server.
- **Recommended Solution:**
  Use `supabase.auth.getUser()` which re-validates the token with Supabase Auth servers.

---

```
================================================================================
LOW SEVERITY FINDINGS (P3)
================================================================================
```

### [SEC-P3-001] Client-Controlled Insertion of Achievements
- **Finding ID:** SEC-P3-001
- **Severity:** P3 (Low)
- **Component:** PostgreSQL RLS / `public.user_achievements`
- **Evidence:**
  - `supabase/migrations/20261124_schema.sql:292`:
    ```sql
    CREATE POLICY "Users can insert own achievements" ON public.user_achievements FOR INSERT WITH CHECK (auth.uid() = user_id);
    ```
- **Description:**
  Any authenticated user can insert arbitrary achievement codes into `user_achievements` without backend verification that the achievement milestones were reached.
- **Recommended Solution:**
  Award achievements via server actions or database triggers reacting to verified progress records.

---

### [SEC-P3-002] Missing SAST and Security Scans in CI/CD Pipeline
- **Finding ID:** SEC-P3-002
- **Severity:** P3 (Low)
- **Component:** CI/CD Pipeline / `.github/workflows/ci.yml`
- **Evidence:**
  - `.github/workflows/ci.yml:23-28`
- **Description:**
  The CI pipeline executes `npm test`, `npm run lint`, and `npm run build`, but does not run `npm audit`, static code analysis (SAST), or secret scanning.
- **Recommended Solution:**
  Add `npm audit --audit-level=high` and an automated secret scanner step in `.github/workflows/ci.yml`.

---

## 4. Student Privacy & Data Sanctity Verification

### 4.1 Devotional Reading Sessions (`reading_sessions`)
- **Audit Objective:** Verify that student reading sessions and personal khatmah logs are completely shielded from Sheikh visibility.
- **SQL RLS Evaluation:**
  - In `supabase/migrations/20261124_schema.sql` (lines 280–284), policies are strictly restricted to `auth.uid() = user_id`.
  - In `supabase/migrations/20261124_rbac_multi_role.sql` (lines 371–373), no teacher access policies were introduced.
- **Finding:** **VERIFIED PROTECTED**. Sheikhs have zero read or write access to student devotional reading sessions.

### 4.2 Personal Notes (`user_ayah_progress.personal_notes`)
- **Audit Objective:** Verify that personal reflections and notes on ayahs are never leaked.
- **Evaluation:** Currently, because `user_ayah_progress` has no policy allowing Sheikh SELECT, personal notes are completely inaccessible to teachers.
- **Precautionary Recommendation:** When adding teacher access to `user_ayah_progress`, the `personal_notes` column must NOT be selected in teacher queries, or a separate view/column-level grant must be established to keep reflections private.

---

## 5. Secret Hygiene & Client Bundle Audit

Static analysis of generated client chunks in `.next/static/` and repository history yielded the following results:
- **`NEXT_PUBLIC_SUPABASE_URL`**: Verified present (`https://ycdaunpbtwxofbnakeek.supabase.co`). Safe (public endpoint).
- **`NEXT_PUBLIC_SUPABASE_ANON_KEY`**: Verified present. Safe (standard Supabase public anon token bound to RLS).
- **`SUPABASE_SERVICE_ROLE_KEY`**: **ZERO occurrences**. Verified absent from all client bundles, source code, and commit history.
- **Database Connection Strings**: Zero occurrences in client assets.
- **Git Repository Audit**: `.env.local` is correctly ignored in `.gitignore`.

---

## 6. Supply Chain & Dependency Security Scan

Running `npm audit` on `quran-app` across all 359 packages yielded:
```
found 0 vulnerabilities
```
All dependencies, including `@supabase/supabase-js` (2.119.2), `@supabase/ssr` (0.12.7), `next` (16.4.6), and `react` (19.3.0), are free from known public CVEs.

---

## 7. HTTP Security Headers Verification

Live HTTP response headers configured in `next.config.ts`:

| Header Name | Configured Value | Security Evaluation |
| :--- | :--- | :--- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | **EXCELLENT** (Enforces HTTPS with browser preload) |
| `X-Frame-Options` | `DENY` | **EXCELLENT** (Clickjacking defense) |
| `X-Content-Type-Options` | `nosniff` | **EXCELLENT** (MIME sniffing prevention) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | **EXCELLENT** (Referrer data protection) |
| `Permissions-Policy` | `camera=(), microphone=(self), geolocation=(), browsing-topics=()` | **EXCELLENT** (Camera/geo disabled, mic scoped to self for AI recitation) |
| `Content-Security-Policy` | Restricts script/style/connect to self and Supabase | **ADEQUATE** (Requires future removal of `unsafe-eval`) |

---

## 8. Prioritized Remediation Roadmap

```
+-----------------------------------------------------------------------------------------+
| PRIORITY 0: IMMEDIATE ACTION REQUIRED (DEPLOY BEFORE GENERAL PRODUCTION AVAILABILITY)   |
+-----------------------------------------------------------------------------------------+
1. Deploy DB trigger `trg_protect_profile_role` ON INSERT to block self-escalation to admin.
2. Add immutable trigger on `teacher_student_relationships` preventing teacher reassignment.
3. Enforce sheikh role verification on `teacher_invitations` INSERT and acceptance RPC.
4. Rename `src/proxy.ts` to `src/middleware.ts` to activate Next.js edge route protection.

+-----------------------------------------------------------------------------------------+
| PRIORITY 1: HIGH PRIORITY REMEDIATION (WITHIN SPRINT CYCLE)                             |
+-----------------------------------------------------------------------------------------+
5. Constrain `memorization_assignments` UPDATE policy to active relationships only.
6. Restrict `check_is_teacher_of_student` RPC to authenticated relationship participants.
7. Migrate invitation storage to SHA-256 code hashing and implement RPC rate-limiting.
8. Add missing INSERT policy on `public.user_notifications`.
9. Add authorized teacher SELECT policy on `user_ayah_progress` (excluding personal_notes).

+-----------------------------------------------------------------------------------------+
| PRIORITY 2: DEFENSE-IN-DEPTH & HARDENING                                                |
+-----------------------------------------------------------------------------------------+
10. Restrict `audit_logs` INSERT to authenticated callers and validate `actor_role`.
11. Add production environment validation to prevent silent fallback to demo mode.
12. Isolate ONNX execution to eliminate `'unsafe-eval'` from main CSP.
13. Replace `getSession()` with `getUser()` in `AuthContext.tsx`.
```

---

*Report certified by Worker 2: Security Engineer, Quran Tracker Engineering Swarm.*
