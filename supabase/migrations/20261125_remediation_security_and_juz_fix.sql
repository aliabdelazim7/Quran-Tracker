-- ====================================================================
-- 'رحلتي مع القرآن' - Phase 1 Remediation: Security & Canonical Juz Fix
-- Migration: 20261125_remediation_security_and_juz_fix.sql
-- ====================================================================

-- 1. Profile Role Protection: Prevent Privilege Escalation on INSERT (SEC-P0-001)
-- Update function to handle both INSERT and UPDATE triggers
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- On INSERT, allow legitimate student or sheikh registration, but strictly block 'admin' escalation
    IF (auth.role() <> 'service_role') THEN
      IF NEW.role NOT IN ('student', 'sheikh') THEN
        NEW.role := 'student';
      END IF;
      -- Any newly self-registered account must be unverified until approved
      NEW.verification_status := 'unverified';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    -- On UPDATE, role and verification_status are immutable unless called by service_role
    IF NEW.role <> OLD.role AND (auth.role() <> 'service_role') THEN
      RAISE EXCEPTION 'Security Violation: Cannot modify account role directly.';
    END IF;
    IF NEW.verification_status <> OLD.verification_status AND (auth.role() <> 'service_role') THEN
      RAISE EXCEPTION 'Security Violation: Cannot modify account verification status directly.';
    END IF;
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();


-- 2. Teacher-Student Relationships Security: Prevent IDOR & Unilateral Reconnection (SEC-P0-002)
-- Prevent modification of participant IDs (teacher_id, student_id)
CREATE OR REPLACE FUNCTION public.protect_relationship_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.teacher_id <> OLD.teacher_id OR NEW.student_id <> OLD.student_id THEN
    RAISE EXCEPTION 'Security Violation: Cannot modify teacher_id or student_id once relationship is created.';
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_relationship_columns ON public.teacher_student_relationships;
CREATE TRIGGER trg_protect_relationship_columns
BEFORE UPDATE ON public.teacher_student_relationships
FOR EACH ROW EXECUTE FUNCTION public.protect_relationship_immutable_columns();

-- Update RLS: restrict UPDATE so participants can only revoke (re-activation requires accept_teacher_invitation RPC)
DROP POLICY IF EXISTS "Students can update/revoke their relationships" ON public.teacher_student_relationships;
DROP POLICY IF EXISTS "Participants can only revoke relationships" ON public.teacher_student_relationships;

CREATE POLICY "Participants can only revoke relationships"
  ON public.teacher_student_relationships FOR UPDATE
  USING (auth.uid() = student_id OR auth.uid() = teacher_id)
  WITH CHECK (
    (auth.uid() = student_id OR auth.uid() = teacher_id)
    AND status = 'revoked'
  );


-- 3. Teacher Invitations Security: Only Verified Sheikhs Can Create Invitations (SEC-P0-003)
DROP POLICY IF EXISTS "Teachers can insert invitations" ON public.teacher_invitations;
DROP POLICY IF EXISTS "Only sheikhs can insert teacher invitations" ON public.teacher_invitations;

CREATE POLICY "Only sheikhs can insert teacher invitations"
  ON public.teacher_invitations FOR INSERT
  WITH CHECK (
    teacher_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'sheikh'
    )
  );


-- 4. Memorization Assignments Security: Ensure Sheikhs Cannot Update Assignments Post-Revocation (SEC-P1-001)
DROP POLICY IF EXISTS "Student or creator Sheikh can update assignments" ON public.memorization_assignments;
DROP POLICY IF EXISTS "Student or active creator Sheikh can update assignments" ON public.memorization_assignments;

CREATE POLICY "Student or active creator Sheikh can update assignments"
  ON public.memorization_assignments FOR UPDATE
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


-- 5. User Notifications: Add Missing INSERT Policy (Resolves Error 42501 / SEC-P1-004)
DROP POLICY IF EXISTS "Users can insert own notifications" ON public.user_notifications;
CREATE POLICY "Users can insert own notifications"
  ON public.user_notifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 5b. User Ayah Progress: Allow Active Teachers to View Student Progress if Permitted (BLOCKER-2)
DROP POLICY IF EXISTS "Active teachers can view student ayah progress" ON public.user_ayah_progress;
CREATE POLICY "Active teachers can view student ayah progress"
  ON public.user_ayah_progress FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.teacher_student_relationships r
      JOIN public.relationship_permissions p ON p.relationship_id = r.id
      WHERE r.student_id = user_ayah_progress.user_id
        AND r.teacher_id = auth.uid()
        AND r.status = 'active'
        AND (p.can_view_memorization = true OR p.can_view_progress = true)
    )
  );


-- 6. Canonical Quran Ayahs: Correct 30 Juz Boundaries (Resolving FINDING-DB-01 / SEC-P0)
CREATE OR REPLACE FUNCTION public.fix_canonical_ayah_juz_mapping()
RETURNS VOID AS $$
BEGIN
  -- Canonical Hafs Juz Boundaries Update across all 6,236 Ayahs
  UPDATE public.quran_ayahs a
  SET 
    juz_number = b.juz_num,
    hizb_number = (b.juz_num - 1) * 2 + (CASE WHEN a.ayah_number > s.ayah_count / 2 THEN 2 ELSE 1 END),
    rub_number = (b.juz_num - 1) * 8 + 1
  FROM (
    VALUES
      (1, 1, 1, 2, 141),
      (2, 2, 142, 2, 252),
      (3, 2, 253, 3, 92),
      (4, 3, 93, 4, 23),
      (5, 4, 24, 4, 147),
      (6, 4, 148, 5, 81),
      (7, 5, 82, 6, 110),
      (8, 6, 111, 7, 87),
      (9, 7, 88, 8, 40),
      (10, 8, 41, 9, 92),
      (11, 9, 93, 11, 5),
      (12, 11, 6, 12, 52),
      (13, 12, 53, 14, 52),
      (14, 15, 1, 16, 128),
      (15, 17, 1, 18, 74),
      (16, 18, 75, 20, 135),
      (17, 21, 1, 22, 78),
      (18, 23, 1, 25, 20),
      (19, 25, 21, 27, 55),
      (20, 27, 56, 29, 45),
      (21, 29, 46, 33, 30),
      (22, 33, 31, 36, 27),
      (23, 36, 28, 39, 31),
      (24, 39, 32, 41, 46),
      (25, 41, 47, 45, 37),
      (26, 46, 1, 51, 30),
      (27, 51, 31, 57, 29),
      (28, 58, 1, 66, 12),
      (29, 67, 1, 77, 50),
      (30, 78, 1, 114, 6)
  ) AS b(juz_num, start_s, start_a, end_s, end_a),
  public.quran_surahs s
  WHERE s.surah_number = a.surah_number
    AND (a.surah_number > b.start_s OR (a.surah_number = b.start_s AND a.ayah_number >= b.start_a))
    AND (a.surah_number < b.end_s OR (a.surah_number = b.end_s AND a.ayah_number <= b.end_a));
END;
$$ LANGUAGE plpgsql;

SELECT public.fix_canonical_ayah_juz_mapping();


-- 7. Performance & Covering Indexes on Foreign Keys (FINDING-DB-05)
CREATE INDEX IF NOT EXISTS idx_lessons_created_by ON public.lessons(created_by);
CREATE INDEX IF NOT EXISTS idx_assignments_created_by ON public.memorization_assignments(created_by);
CREATE INDEX IF NOT EXISTS idx_invitations_accepted_by ON public.teacher_invitations(accepted_by);
CREATE INDEX IF NOT EXISTS idx_quran_ayahs_juz ON public.quran_ayahs(juz_number);


-- 8. Drop Redundant Duplicate & Low-Cardinality Indexes (FINDING-DB-06)
DROP INDEX IF EXISTS public.idx_user_ayah_progress_user;
DROP INDEX IF EXISTS public.idx_rel_perm_relationship;
DROP INDEX IF EXISTS public.idx_inv_code;
DROP INDEX IF EXISTS public.idx_inv_token_hash;
DROP INDEX IF EXISTS public.idx_rel_status;
