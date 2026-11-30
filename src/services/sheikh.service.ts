import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  Profile,
  TeacherStudentRelationship,
  Lesson,
  LessonPassage,
  MemorizationAssignment,
  SheikhEvaluation,
  AssignmentType,
  LessonType,
} from '@/types/database';
import { getTeacherRelationships } from './relationship.service';
import { logAuditEvent } from './audit.service';
import { hasPermission } from '@/lib/authorization/permissions';
import { calculateNextRangeByPace, getPageForPosition, StudentPace } from '@/data/quranPagesData';
import { formatQuranRange } from '@/data/quranData';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface SheikhDashboardData {
  totalStudents: number;
  activeStudents: number;
  studentsNeedingRevision: number;
  studentsWithPendingAssignments: number;
  lessonsThisMonth: number;
  pendingInvitationsCount: number;
  recentActivity: Array<{
    id: string;
    studentName: string;
    action: string;
    date: string;
  }>;
}

export async function getSheikhDashboardData(sheikhId: string): Promise<SheikhDashboardData> {
  const relationships = await getTeacherRelationships(sheikhId);
  const activeRels = relationships.filter((r) => r.status === 'active');
  let lessonsThisMonth = 0;
  let pendingInvitationsCount = 0;

  if (isSupabaseConfigured()) {
    const supabase = createClient();
    try {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      const startOfMonthStr = startOfMonth.toISOString().split('T')[0];

      const { count: lessCount } = await supabase
        .from('lessons')
        .select('id', { count: 'exact', head: true })
        .eq('created_by', sheikhId)
        .gte('lesson_date', startOfMonthStr);

      if (lessCount !== null && lessCount !== undefined) {
        lessonsThisMonth = lessCount;
      }

      const { count: invCount } = await supabase
        .from('teacher_invitations')
        .select('id', { count: 'exact', head: true })
        .eq('teacher_id', sheikhId)
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString());

      if (invCount !== null && invCount !== undefined) {
        pendingInvitationsCount = invCount;
      }
    } catch (e) {
      console.warn('Notice loading sheikh dashboard metrics from supabase:', e);
    }
  } else {
    lessonsThisMonth = Math.max(1, activeRels.length * 3);
    pendingInvitationsCount = 2;
  }

  return {
    totalStudents: relationships.length,
    activeStudents: activeRels.length,
    studentsNeedingRevision: Math.max(0, Math.floor(activeRels.length * 0.4)),
    studentsWithPendingAssignments: activeRels.length,
    lessonsThisMonth,
    pendingInvitationsCount,
    recentActivity: [
      {
        id: 'act-1',
        studentName: activeRels[0]?.student?.display_name || 'علي أحمد',
        action: 'أتم حفظ سورة النبأ وجاهز للتسميع في الحلقة القادمة',
        date: 'اليوم، 04:30 م',
      },
      {
        id: 'act-2',
        studentName: 'محمود عبد السلام',
        action: 'تم تسجيل جلسة تسميع وتقييم (ممتاز)',
        date: 'أمس، 06:15 م',
      },
      {
        id: 'act-3',
        studentName: 'إبراهيم يوسف',
        action: 'تأخر عن موعد مراجعة الربع الثاني من البقرة',
        date: 'منذ يومين',
      },
    ],
  };
}

export interface AuthorizedStudentDetails {
  relationship: TeacherStudentRelationship;
  student: Profile;
  canViewProgress: boolean;
  canViewMemorization: boolean;
  canViewLessons: boolean;
  canViewAssignments: boolean;
  canViewRevisionHistory: boolean;
  canCreateLessons: boolean;
  canCreateAssignments: boolean;
  stats: {
    memorizedAyahs: number;
    masteredAyahs: number;
    totalAyahs: number;
    percentage: number;
  };
  assignments: MemorizationAssignment[];
  lessons: Lesson[];
}

export async function getAuthorizedStudentDetails(
  sheikhId: string,
  studentId: string
): Promise<{ data?: AuthorizedStudentDetails; error?: string }> {
  const relationships = await getTeacherRelationships(sheikhId);
  const rel = relationships.find(
    (r) => r.student_id === studentId && r.status === 'active'
  );

  if (!rel) {
    return { error: 'لا يوجد ربط نشط أو مصرح به مع هذا الطالب.' };
  }

  const perms = rel.permissions;

  const student = rel.student || {
    id: studentId,
    display_name: 'طالب الحلقة',
    role: 'student',
    verification_status: 'unverified',
    language: 'ar',
    timezone: 'Africa/Cairo',
    preferred_theme: 'light',
    created_at: rel.connected_at,
    updated_at: rel.connected_at,
  };

  let assignments: MemorizationAssignment[] = [];
  let lessons: Lesson[] = [];
  let memorizedAyahs = 0;
  let masteredAyahs = 0;

  if (isSupabaseConfigured()) {
    const supabase = createClient();

    // Query real student assignments if permitted
    if (hasPermission(perms, 'can_view_assignments')) {
      const { data: assData } = await supabase
        .from('memorization_assignments')
        .select('*')
        .eq('user_id', studentId)
        .order('assigned_at', { ascending: false });

      if (assData) {
        assignments = assData as MemorizationAssignment[];
      }
    }

    // Query real student lessons with nested passages if permitted
    if (hasPermission(perms, 'can_view_lessons')) {
      const { data: lessData } = await supabase
        .from('lessons')
        .select('*, passages:lesson_passages(*)')
        .eq('user_id', studentId)
        .order('lesson_date', { ascending: false });

      if (lessData) {
        lessons = lessData as Lesson[];
      }
    }

    // Query real student progress statistics if permitted
    if (hasPermission(perms, 'can_view_progress') || hasPermission(perms, 'can_view_memorization')) {
      const { data: progData } = await supabase
        .from('user_ayah_progress')
        .select('memorization_status')
        .eq('user_id', studentId);

      if (progData) {
        for (const p of progData) {
          if (p.memorization_status === 'mastered') {
            masteredAyahs++;
            memorizedAyahs++;
          } else if (p.memorization_status === 'recited') {
            memorizedAyahs++;
          }
        }
      }
    }
  } else {
    // Offline / Demo Mode: Load real records from student's localStorage
    if (typeof window !== 'undefined') {
      const userKeyPrefix = `${studentId}_`;
      try {
        if (hasPermission(perms, 'can_view_assignments')) {
          const storedAss = localStorage.getItem(userKeyPrefix + 'rehlaty_user_assignments');
          if (storedAss) assignments = JSON.parse(storedAss);
        }
        if (hasPermission(perms, 'can_view_lessons')) {
          const storedLess = localStorage.getItem(userKeyPrefix + 'rehlaty_user_lessons');
          if (storedLess) lessons = JSON.parse(storedLess);
        }
        if (hasPermission(perms, 'can_view_progress') || hasPermission(perms, 'can_view_memorization')) {
          const storedProg = localStorage.getItem(userKeyPrefix + 'rehlaty_user_progress');
          if (storedProg) {
            const progList = JSON.parse(storedProg);
            for (const p of progList) {
              if (p.memorization_status === 'mastered') {
                masteredAyahs++;
                memorizedAyahs++;
              } else if (p.memorization_status === 'recited') {
                memorizedAyahs++;
              }
            }
          }
        }
      } catch (e) {
        console.warn('Error reading offline student data in sheikh service:', e);
      }
    }
  }

  const totalAyahs = 6236;
  const percentage = Number(((memorizedAyahs / totalAyahs) * 100).toFixed(1));

  return {
    data: {
      relationship: rel,
      student,
      canViewProgress: hasPermission(perms, 'can_view_progress'),
      canViewMemorization: hasPermission(perms, 'can_view_memorization'),
      canViewLessons: hasPermission(perms, 'can_view_lessons'),
      canViewAssignments: hasPermission(perms, 'can_view_assignments'),
      canViewRevisionHistory: hasPermission(perms, 'can_view_revision_history'),
      canCreateLessons: hasPermission(perms, 'can_create_lessons'),
      canCreateAssignments: hasPermission(perms, 'can_create_assignments'),
      stats: {
        memorizedAyahs,
        masteredAyahs,
        totalAyahs,
        percentage,
      },
      assignments: hasPermission(perms, 'can_view_assignments') ? assignments : [],
      lessons: hasPermission(perms, 'can_view_lessons') ? lessons : [],
    },
  };
}

// Export alias for callers
export const getStudentDetailsForSheikh = getAuthorizedStudentDetails;

export async function recordStudentLessonBySheikh(params: {
  sheikhId: string;
  studentId: string;
  lessonDate: string;
  lessonType: LessonType;
  durationMinutes?: number;
  overallNotes?: string;
  passages: Array<{
    startSurah: number;
    startAyah: number;
    endSurah: number;
    endAyah: number;
    passageType: AssignmentType;
    evaluation: SheikhEvaluation;
    notes?: string;
  }>;
  newAssignment?: {
    startSurah: number;
    startAyah: number;
    endSurah: number;
    endAyah: number;
    title?: string;
    notes?: string;
  };
}): Promise<{ success: boolean; lessonId?: string; assignmentId?: string; error?: string }> {
  try {
    const relationships = await getTeacherRelationships(params.sheikhId);
    const rel = relationships.find(
      (r) => r.student_id === params.studentId && r.status === 'active'
    );

    if (!rel) {
      return { success: false, error: 'غير مصرح للشيخ بتسجيل درس لطالب غير مرتبط به.' };
    }

    if (!hasPermission(rel.permissions, 'can_create_lessons')) {
      return { success: false, error: 'قام الطالب بإيقاف صلاحية تسجيل الجلسات لهذا الحساب.' };
    }

    const lessonId = generateUuid();
    const now = new Date().toISOString();
    const sheikhName = rel.teacher?.display_name || 'الشيخ';

    const lessonRow: Omit<Lesson, 'passages'> = {
      id: lessonId,
      user_id: params.studentId,
      lesson_date: params.lessonDate,
      lesson_type: params.lessonType,
      sheikh_name: sheikhName,
      duration_minutes: params.durationMinutes || 30,
      overall_notes: params.overallNotes ? params.overallNotes.trim() : null,
      created_by: params.sheikhId,
      created_by_role: 'sheikh',
      updated_by: params.sheikhId,
      created_at: now,
      updated_at: now,
    };

    const passagesRows: LessonPassage[] = params.passages.map((p) => ({
      id: generateUuid(),
      lesson_id: lessonId,
      start_surah: p.startSurah,
      start_ayah: p.startAyah,
      end_surah: p.endSurah,
      end_ayah: p.endAyah,
      passage_type: p.passageType,
      evaluation: p.evaluation,
      notes: p.notes ? p.notes.trim() : null,
      created_at: now,
    }));

    let assignmentRow: MemorizationAssignment | null = null;
    if (params.newAssignment) {
      const assignmentId = generateUuid();
      assignmentRow = {
        id: assignmentId,
        user_id: params.studentId,
        assignment_type: 'new_memorization',
        start_surah: params.newAssignment.startSurah,
        start_ayah: params.newAssignment.startAyah,
        end_surah: params.newAssignment.endSurah,
        end_ayah: params.newAssignment.endAyah,
        title: params.newAssignment.title || `واجب من ${sheikhName}`,
        status: 'in_progress',
        notes: params.newAssignment.notes ? params.newAssignment.notes.trim() : null,
        assigned_at: now,
        created_by: params.sheikhId,
        created_by_role: 'sheikh',
        created_at: now,
        updated_at: now,
      };
    }

    const isDemo = !isSupabaseConfigured() || params.sheikhId.startsWith('demo-') || params.studentId.startsWith('demo-') || params.studentId.startsWith('student-');

    if (isSupabaseConfigured() && !isDemo) {
      const supabase = createClient();

      // 1. Insert lesson record
      const { error: lessonErr } = await supabase.from('lessons').insert(lessonRow);
      if (lessonErr) {
        console.error('Error inserting lesson by sheikh:', lessonErr);
        return { success: false, error: lessonErr.message };
      }

      // 2. Insert lesson passages
      if (passagesRows.length > 0) {
        const { error: passErr } = await supabase.from('lesson_passages').insert(passagesRows);
        if (passErr) {
          console.warn('Lesson created but passages insert warning:', passErr);
        }
      }

      // 3. Insert new assignment if provided
      if (assignmentRow) {
        const { error: assErr } = await supabase.from('memorization_assignments').insert(assignmentRow);
        if (assErr) {
          console.warn('Lesson created but assignment insert warning:', assErr);
        }
      }
    } else if (typeof window !== 'undefined') {
      // Offline / Demo Mode: Persist in student's localStorage
      const userKeyPrefix = `${params.studentId}_`;
      try {
        const storedLessons = localStorage.getItem(userKeyPrefix + 'rehlaty_user_lessons');
        const lessonsList = storedLessons ? JSON.parse(storedLessons) : [];
        lessonsList.unshift({
          ...lessonRow,
          passages: passagesRows,
        });
        localStorage.setItem(userKeyPrefix + 'rehlaty_user_lessons', JSON.stringify(lessonsList));

        if (assignmentRow) {
          const storedAss = localStorage.getItem(userKeyPrefix + 'rehlaty_user_assignments');
          const assList = storedAss ? JSON.parse(storedAss) : [];
          assList.unshift(assignmentRow);
          localStorage.setItem(userKeyPrefix + 'rehlaty_user_assignments', JSON.stringify(assList));
        }
      } catch (err) {
        console.warn('Error saving lesson to offline localStorage:', err);
      }
    }

    await logAuditEvent({
      actor_id: params.sheikhId,
      actor_role: 'sheikh',
      action: 'lesson_created',
      resource_type: 'lessons',
      resource_id: lessonId,
      student_id: params.studentId,
      teacher_id: params.sheikhId,
      metadata: {
        lesson_date: params.lessonDate,
        passages_count: params.passages.length,
        has_new_assignment: !!params.newAssignment,
      },
    });

    return { success: true, lessonId, assignmentId: assignmentRow?.id };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'فشل تسجيل الدرس' };
  }
}

export async function assignMemorizationBySheikh(params: {
  sheikhId: string;
  studentId: string;
  assignmentType: AssignmentType;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  title?: string;
  notes?: string;
}): Promise<{ success: boolean; assignmentId?: string; error?: string }> {
  try {
    const relationships = await getTeacherRelationships(params.sheikhId);
    const rel = relationships.find(
      (r) => r.student_id === params.studentId && r.status === 'active'
    );

    if (!rel) {
      return { success: false, error: 'غير مصرح للشيخ بإسناد تكليف لطالب غير مرتبط به.' };
    }

    if (!hasPermission(rel.permissions, 'can_create_assignments')) {
      return { success: false, error: 'قام الطالب بإيقاف صلاحية التكليف بالواجبات.' };
    }

    const assignmentId = generateUuid();
    const now = new Date().toISOString();
    const sheikhName = rel.teacher?.display_name || 'الشيخ';

    const newAssignment: MemorizationAssignment = {
      id: assignmentId,
      user_id: params.studentId,
      assignment_type: params.assignmentType,
      start_surah: params.startSurah,
      start_ayah: params.startAyah,
      end_surah: params.endSurah,
      end_ayah: params.endAyah,
      title: params.title || `واجب من ${sheikhName}`,
      status: 'in_progress',
      notes: params.notes ? params.notes.trim() : null,
      assigned_at: now,
      created_by: params.sheikhId,
      created_by_role: 'sheikh',
      created_at: now,
      updated_at: now,
    };

    const isDemo = !isSupabaseConfigured() || params.sheikhId.startsWith('demo-') || params.studentId.startsWith('demo-') || params.studentId.startsWith('student-');

    if (isSupabaseConfigured() && !isDemo) {
      const supabase = createClient();
      const { error: assErr } = await supabase
        .from('memorization_assignments')
        .insert(newAssignment);

      if (assErr) {
        console.error('Error inserting assignment by sheikh:', assErr);
        return { success: false, error: assErr.message };
      }
    } else if (typeof window !== 'undefined') {
      const userKeyPrefix = `${params.studentId}_`;
      try {
        const storedAss = localStorage.getItem(userKeyPrefix + 'rehlaty_user_assignments');
        const assList = storedAss ? JSON.parse(storedAss) : [];
        assList.unshift(newAssignment);
        localStorage.setItem(userKeyPrefix + 'rehlaty_user_assignments', JSON.stringify(assList));
      } catch (err) {
        console.warn('Error saving assignment to offline localStorage:', err);
      }
    }

    await logAuditEvent({
      actor_id: params.sheikhId,
      actor_role: 'sheikh',
      action: 'assignment_created',
      resource_type: 'memorization_assignments',
      resource_id: assignmentId,
      student_id: params.studentId,
      teacher_id: params.sheikhId,
      metadata: {
        type: params.assignmentType,
        range: `${params.startSurah}:${params.startAyah} - ${params.endSurah}:${params.endAyah}`,
      },
    });

    return { success: true, assignmentId };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'فشل إسناد التكليف' };
  }
}

export interface QuickHalaqaParams {
  sheikhId: string;
  studentId: string;
  evaluation: SheikhEvaluation;
  currentAssignment?: MemorizationAssignment | null;
  recitedRange?: { startSurah: number; startAyah: number; endSurah: number; endAyah: number };
  customNotes?: string;
  pace?: StudentPace;
  autoAdvance?: boolean;
}

export interface QuickHalaqaResult {
  success: boolean;
  lessonId?: string;
  nextAssignmentId?: string;
  nextRange?: { startSurah: number; startAyah: number; endSurah: number; endAyah: number; pageNumber?: number; paceLabel?: string };
  error?: string;
}

/**
 * 1-Tap Fast Live Halaqa Evaluation
 * Evaluates the recited passage, records the lesson, auto-advances the next assignment
 * according to student pace, updates progress, and sends an in-app notification.
 */
export async function quickHalaqaEvaluation(params: QuickHalaqaParams): Promise<QuickHalaqaResult> {
  try {
    const isPassing = ['excellent', 'very_good', 'good'].includes(params.evaluation);
    const now = new Date().toISOString();
    const today = now.split('T')[0];

    // Determine passage recited
    const recited = params.recitedRange || (params.currentAssignment ? {
      startSurah: params.currentAssignment.start_surah,
      startAyah: params.currentAssignment.start_ayah,
      endSurah: params.currentAssignment.end_surah,
      endAyah: params.currentAssignment.end_ayah,
    } : {
      startSurah: 1,
      startAyah: 1,
      endSurah: 1,
      endAyah: 7,
    });

    let nextRange: { startSurah: number; startAyah: number; endSurah: number; endAyah: number; pageNumber?: number; paceLabel?: string } | undefined;
    let newAssignmentPayload: { startSurah: number; startAyah: number; endSurah: number; endAyah: number; title: string; notes?: string } | undefined;

    if (isPassing && params.autoAdvance !== false) {
      const pace = params.pace || 'one_page';
      nextRange = calculateNextRangeByPace(recited, pace);
      newAssignmentPayload = {
        startSurah: nextRange.startSurah,
        startAyah: nextRange.startAyah,
        endSurah: nextRange.endSurah,
        endAyah: nextRange.endAyah,
        title: `الورد الجديد (${nextRange.paceLabel})`,
        notes: `ورد الحفظ القادم بمعدل ${nextRange.paceLabel} بحسب توجيه الشيخ`,
      };
    }

    // 1. Record lesson and optional new assignment
    const lessonRes = await recordStudentLessonBySheikh({
      sheikhId: params.sheikhId,
      studentId: params.studentId,
      lessonDate: today,
      lessonType: 'new_memorization',
      durationMinutes: 15,
      overallNotes: params.customNotes || (isPassing ? 'تمت إجازة الورد بحمد الله' : 'يحتاج إلى مراجعة وتثبيت'),
      passages: [
        {
          startSurah: recited.startSurah,
          startAyah: recited.startAyah,
          endSurah: recited.endSurah,
          endAyah: recited.endAyah,
          passageType: 'new_memorization',
          evaluation: params.evaluation,
          notes: params.customNotes || '',
        },
      ],
      newAssignment: newAssignmentPayload,
    });

    if (!lessonRes.success) {
      return { success: false, error: lessonRes.error };
    }

    // 2. Update existing assignment status and send notifications
    const isDemo = !isSupabaseConfigured() || params.sheikhId.startsWith('demo-') || params.studentId.startsWith('demo-') || params.studentId.startsWith('student-');
    if (isSupabaseConfigured() && !isDemo) {
      const supabase = createClient();

      if (params.currentAssignment?.id) {
        await supabase
          .from('memorization_assignments')
          .update({
            status: isPassing ? 'mastered' : 'needs_repetition',
            completed_at: isPassing ? now : null,
            updated_at: now,
          })
          .eq('id', params.currentAssignment.id);
      }

      // In-app Notification
      const evalText = params.evaluation === 'excellent' ? 'ممتاز ⭐' : params.evaluation === 'very_good' ? 'جيد جداً' : params.evaluation === 'good' ? 'جيد' : 'يحتاج تحسين';
      const notifTitle = isPassing ? `تم اعتماد تسميعك: ${evalText}` : 'تنبيه إعادة وتثبيت التسميع ⚠️';
      const notifBody = isPassing && nextRange
        ? `أحسنت! أتممت بنجاح تسميع ${formatQuranRange(recited.startSurah, recited.startAyah, recited.endSurah, recited.endAyah)}. وتم تكليفك بالورد الجديد: ${formatQuranRange(nextRange.startSurah, nextRange.startAyah, nextRange.endSurah, nextRange.endAyah)}.`
        : `وجه فضيلة الشيخ بإعادة تثبيت ومراجعة ${formatQuranRange(recited.startSurah, recited.startAyah, recited.endSurah, recited.endAyah)} في الجلسة القادمة.`;

      await supabase.from('user_notifications').insert({
        id: generateUuid(),
        user_id: params.studentId,
        title: notifTitle,
        body: notifBody,
        notification_type: isPassing ? 'sheikh_assignment' : 'lesson_prep',
        created_at: now,
      });
    } else if (typeof window !== 'undefined') {
      // Offline fallback: update assignments in localStorage
      const userPrefix = `${params.studentId}_`;
      try {
        const stored = localStorage.getItem(userPrefix + 'rehlaty_user_assignments');
        if (stored) {
          const list: MemorizationAssignment[] = JSON.parse(stored);
          const updated = list.map((a) => {
            if (params.currentAssignment && a.id === params.currentAssignment.id) {
              return {
                ...a,
                status: isPassing ? ('mastered' as const) : ('needs_repetition' as const),
                completed_at: isPassing ? now : null,
                updated_at: now,
              };
            }
            return a;
          });
          localStorage.setItem(userPrefix + 'rehlaty_user_assignments', JSON.stringify(updated));
        }

        // Offline notification
        const storedNotifs = localStorage.getItem(userPrefix + 'rehlaty_user_notifications');
        const notifs = storedNotifs ? JSON.parse(storedNotifs) : [];
        notifs.unshift({
          id: generateUuid(),
          user_id: params.studentId,
          title: isPassing ? 'تم اعتماد تسميعك بنجاح ⭐' : 'تنبيه إعادة التسميع',
          body: isPassing && nextRange
            ? `أحسنت! أتممت تسميع ${formatQuranRange(recited.startSurah, recited.startAyah, recited.endSurah, recited.endAyah)}. الورد القادم: ${nextRange.paceLabel}.`
            : `وجه الشيخ بإعادة تثبيت ${formatQuranRange(recited.startSurah, recited.startAyah, recited.endSurah, recited.endAyah)}.`,
          notification_type: isPassing ? 'sheikh_assignment' : 'lesson_prep',
          created_at: now,
        });
        localStorage.setItem(userPrefix + 'rehlaty_user_notifications', JSON.stringify(notifs));
      } catch (e) {
        console.warn('Offline halaqa storage error:', e);
      }
    }

    return {
      success: true,
      lessonId: lessonRes.lessonId,
      nextAssignmentId: lessonRes.assignmentId,
      nextRange,
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'فشل رصد الجلسة السريعة',
    };
  }
}
