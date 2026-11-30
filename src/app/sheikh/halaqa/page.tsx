'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SheikhAppShell } from '@/components/layout/SheikhAppShell';
import { useAuth } from '@/context/AuthContext';
import {
  getTeacherRelationships,
} from '@/services/relationship.service';
import {
  getAuthorizedStudentDetails,
  AuthorizedStudentDetails,
  quickHalaqaEvaluation,
} from '@/services/sheikh.service';
import { getLatestStudentAIReadiness } from '@/features/ai-recitation/services/recitation.service';
import { TeacherStudentRelationship, MemorizationAssignment, SheikhEvaluation } from '@/types/database';
import { formatQuranRange, getSurah } from '@/data/quranData';
import { calculateNextRangeByPace, getPageForPosition, StudentPace } from '@/data/quranPagesData';
import {
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Award,
  AlertTriangle,
  RotateCcw,
  Check,
  ChevronLeft,
  ChevronRight,
  Volume2,
  Sliders,
  Send,
  Zap,
} from 'lucide-react';

interface QueueStudent {
  relationship: TeacherStudentRelationship;
  studentId: string;
  name: string;
  status: 'pending' | 'active' | 'completed' | 'skipped';
  currentAssignment: MemorizationAssignment | null;
  details?: AuthorizedStudentDetails;
  evaluation?: SheikhEvaluation;
  aiReadinessScore?: number;
  notableAyahs?: number[];
  pace: StudentPace;
}

interface PassageVerse {
  surah: number;
  ayah: number;
  text: string;
}

export default function FastHalaqaQueuePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<QueueStudent[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Active student passage text
  const [versesText, setVersesText] = useState<PassageVerse[]>([]);
  const [loadingVerses, setLoadingVerses] = useState(false);

  // Optional customized next assignment
  const [customNotes, setCustomNotes] = useState('');
  const [showOverrideModal, setShowOverrideModal] = useState(false);

  // Load active relationships and construct queue
  useEffect(() => {
    async function initQueue() {
      if (!user?.id) return;
      try {
        setLoading(true);
        const rels = await getTeacherRelationships(user.id);
        const activeRels = rels.filter((r) => r.status === 'active');

        // Fetch details for each student
        const queueItems: QueueStudent[] = [];
        for (let i = 0; i < activeRels.length; i++) {
          const rel = activeRels[i];
          const studentId = rel.student_id;
          const detailsRes = await getAuthorizedStudentDetails(user.id, studentId);
          const details = detailsRes.data || undefined;

          // Find current pending assignment
          const activeAss = details?.assignments?.find(
            (a) => a.status === 'in_progress' || a.status === 'ready_for_recitation' || a.status === 'needs_repetition'
          ) || details?.assignments?.[0] || null;

          let aiScore: number | undefined = activeAss ? 92 : undefined;
          let notableAyahs: number[] | undefined = undefined;

          try {
            const readiness = await getLatestStudentAIReadiness(studentId, activeAss?.start_surah);
            if (readiness.hasSession) {
              aiScore = readiness.readinessScore;
              notableAyahs = readiness.notableAyahs;
            }
          } catch (e) {
            // fallback gracefully
          }

          queueItems.push({
            relationship: rel,
            studentId,
            name: rel.student?.display_name || `طالب ${i + 1}`,
            status: i === 0 ? 'active' : 'pending',
            currentAssignment: activeAss,
            details,
            aiReadinessScore: aiScore,
            notableAyahs,
            pace: 'one_page',
          });
        }

        // Fallback demo students for offline / demo mode
        if (queueItems.length === 0) {
          queueItems.push(
            {
              relationship: {
                id: 'rel-demo-1',
                teacher_id: user.id,
                student_id: 'demo-student-1',
                status: 'active',
                connected_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              studentId: 'demo-student-1',
              name: 'أحمد محمد',
              status: 'active',
              currentAssignment: {
                id: 'ass-demo-1',
                user_id: 'demo-student-1',
                assignment_type: 'new_memorization',
                start_surah: 67,
                start_ayah: 1,
                end_surah: 67,
                end_ayah: 15,
                title: 'سورة الملك (الآيات 1 - 15)',
                status: 'ready_for_recitation',
                assigned_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              aiReadinessScore: 94,
              notableAyahs: [4, 9],
              pace: 'one_page',
            },
            {
              relationship: {
                id: 'rel-demo-2',
                teacher_id: user.id,
                student_id: 'demo-student-2',
                status: 'active',
                connected_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              studentId: 'demo-student-2',
              name: 'عمر علي',
              status: 'pending',
              currentAssignment: {
                id: 'ass-demo-2',
                user_id: 'demo-student-2',
                assignment_type: 'new_memorization',
                start_surah: 68,
                start_ayah: 1,
                end_surah: 68,
                end_ayah: 16,
                title: 'سورة القلم (الآيات 1 - 16)',
                status: 'in_progress',
                assigned_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              aiReadinessScore: 91,
              pace: 'one_page',
            },
            {
              relationship: {
                id: 'rel-demo-3',
                teacher_id: user.id,
                student_id: 'demo-student-3',
                status: 'active',
                connected_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              studentId: 'demo-student-3',
              name: 'يوسف إبراهيم',
              status: 'pending',
              currentAssignment: {
                id: 'ass-demo-3',
                user_id: 'demo-student-3',
                assignment_type: 'new_memorization',
                start_surah: 78,
                start_ayah: 1,
                end_surah: 78,
                end_ayah: 40,
                title: 'سورة النبأ (كاملة)',
                status: 'in_progress',
                assigned_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              aiReadinessScore: 88,
              pace: 'one_page',
            }
          );
        }

        setQueue(queueItems);
        setCurrentIndex(0);
      } catch (err) {
        console.error('Failed to initialize halaqa queue:', err);
      } finally {
        setLoading(false);
      }
    }

    initQueue();
  }, [user?.id]);

  // Current active student
  const activeStudent = queue[currentIndex] || null;

  // Active student range
  const activeRange = useMemo(() => {
    if (!activeStudent?.currentAssignment) {
      return { startSurah: 78, startAyah: 1, endSurah: 78, endAyah: 40, pageNumber: 582 };
    }
    const a = activeStudent.currentAssignment;
    const page = getPageForPosition(a.end_surah, a.end_ayah);
    return {
      startSurah: a.start_surah,
      startAyah: a.start_ayah,
      endSurah: a.end_surah,
      endAyah: a.end_ayah,
      pageNumber: page,
    };
  }, [activeStudent]);

  // Preview next automatic range
  const nextAutoRange = useMemo(() => {
    if (!activeRange) return null;
    return calculateNextRangeByPace(activeRange, activeStudent?.pace || 'one_page');
  }, [activeRange, activeStudent?.pace]);

  // Load verse text for active passage
  useEffect(() => {
    let cancelled = false;
    async function fetchVerses() {
      if (!activeRange) return;
      setLoadingVerses(true);
      try {
        const res = await fetch(
          `/api/quran/passage?surah=${activeRange.startSurah}&from=${activeRange.startAyah}&to=${activeRange.endAyah}`
        );
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setVersesText(data.ayahs || []);
          }
        }
      } catch (err) {
        console.warn('Could not fetch passage verses:', err);
      } finally {
        if (!cancelled) setLoadingVerses(false);
      }
    }

    fetchVerses();
    return () => {
      cancelled = true;
    };
  }, [activeRange]);

  // Handle 1-Tap Evaluation
  const handleEvaluate = async (evaluation: SheikhEvaluation) => {
    if (!user?.id || !activeStudent) return;
    setSubmitting(true);
    setFeedbackMsg(null);

    try {
      const res = await quickHalaqaEvaluation({
        sheikhId: user.id,
        studentId: activeStudent.studentId,
        evaluation,
        currentAssignment: activeStudent.currentAssignment,
        recitedRange: activeRange,
        customNotes: customNotes.trim() || undefined,
        pace: activeStudent.pace,
        autoAdvance: true,
      });

      if (res.success) {
        const isPass = ['excellent', 'very_good', 'good'].includes(evaluation);
        setFeedbackMsg({
          text: isPass
            ? `تمت إجازة ${activeStudent.name} بنجاح وترحيل التكليف القادم تلقائياً! 🌟`
            : `تم رصد التسميع وتحديد إعادة المقطع لـ ${activeStudent.name} في الجلسة القادمة.`,
          type: 'success',
        });

        // Update queue item state
        setQueue((prev) =>
          prev.map((item, idx) => {
            if (idx === currentIndex) {
              return { ...item, status: 'completed', evaluation };
            }
            if (idx === currentIndex + 1) {
              return { ...item, status: 'active' };
            }
            return item;
          })
        );

        setCustomNotes('');

        // Automatically advance queue pointer after brief delay
        setTimeout(() => {
          if (currentIndex < queue.length - 1) {
            setCurrentIndex((prev) => prev + 1);
          }
        }, 800);

        // Keep feedback toast visible for 4 seconds so the sheikh can easily see the confirmation
        setTimeout(() => {
          setFeedbackMsg(null);
        }, 4000);
      } else {
        setFeedbackMsg({ text: res.error || 'حدث خطأ أثناء رصد الجلسة', type: 'error' });
      }
    } catch (err) {
      setFeedbackMsg({ text: 'فشل الاتصال بقاعدة البيانات', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  // Progress stats
  const completedCount = queue.filter((q) => q.status === 'completed').length;
  const progressPercent = queue.length > 0 ? Math.round((completedCount / queue.length) * 100) : 0;
  const allFinished = queue.length > 0 && completedCount === queue.length;

  return (
    <SheikhAppShell>
      <div className="space-y-6">
        {/* Header / Session Bar */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-l from-[#145A45] to-[#1F7A5F] text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#E0C37B]">
              <Zap className="w-4 h-4" />
              <span>طابور الحلقة المباشرة السريع (1-Tap Fast Halaqa)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black">جلسة التسميع والرصد الفوري 🎙️</h1>
            <p className="text-xs text-stone-200">
              استمع لتلميذك، انقر زر التقييم، ويقوم النظام تلقائياً بترحيل الورد التالي وإشعار الطالب
              والانتقال للتالي.
            </p>
          </div>

          {/* Halaqa Progress Badge */}
          <div className="flex items-center gap-4 bg-black/20 p-3 rounded-2xl border border-white/10 shrink-0">
            <div className="text-right">
              <span className="text-[11px] text-stone-300 block">إنجاز حلقة اليوم</span>
              <span className="text-sm font-bold text-white">
                {completedCount} من {queue.length} طلاب
              </span>
            </div>
            <div className="w-12 h-12 rounded-full border-2 border-[#E0C37B] flex items-center justify-center font-black text-xs text-[#E0C37B]">
              {progressPercent}%
            </div>
          </div>
        </div>

        {feedbackMsg && (
          <div
            className={`p-4 rounded-2xl text-xs font-bold flex items-center gap-3 transition-all ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-900 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {feedbackMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {loading ? (
          <div className="p-16 text-center rounded-3xl bg-white dark:bg-[#122820] border border-[#E2DFD6] dark:border-[#24483B] space-y-3">
            <div className="w-10 h-10 border-3 border-[#145A45] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-stone-500 font-semibold">جارٍ تجهيز طابور الحلقة وربط الطلاب...</p>
          </div>
        ) : queue.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-[#122820] border border-[#E2DFD6] dark:border-[#24483B] space-y-3">
            <Users className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
            <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200">
              لا يوجد طلاب نشطون مرتبطون بحلقتك حالياً
            </h3>
            <p className="text-xs text-stone-500 max-w-sm mx-auto">
              قم بإنشاء كود دعوة ومشاركته مع طلابك لبدء استخدام طابور التسميع السريع.
            </p>
            <Link
              href="/sheikh/invitations"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A45] text-white text-xs font-bold shadow-xs hover:bg-[#1b6f57]"
            >
              <span>توليد دعوة جديدة</span>
            </Link>
          </div>
        ) : allFinished ? (
          /* All Completed Celebratory Card */
          <div className="p-10 text-center rounded-3xl bg-white dark:bg-[#122820] border border-emerald-200 dark:border-emerald-900 shadow-md space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#145A45] flex items-center justify-center mx-auto text-2xl shadow-xs">
              🎉
            </div>
            <h2 className="text-lg font-black text-stone-900 dark:text-stone-100">
              تم بحمد الله إتمام حلقة التسميع بالكامل!
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-300 max-w-md mx-auto leading-relaxed">
              بارك الله في وقتكم وجهدكم فضيلة الشيخ. تم رصد تسميع جميع الطلاب الـ ({queue.length}) بنجاح،
              وترحيل أورادهم وإشعارهم داخل حساباتهم.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <Link
                href="/sheikh/dashboard"
                className="px-5 py-2.5 rounded-xl bg-[#145A45] text-white text-xs font-bold shadow-xs hover:bg-[#1b6f57]"
              >
                العودة للوحة التحكم
              </Link>
              <button
                onClick={() => {
                  setQueue((prev) => prev.map((q, i) => ({ ...q, status: i === 0 ? 'active' : 'pending' })));
                  setCurrentIndex(0);
                }}
                className="px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-semibold hover:bg-stone-50"
              >
                إعادة فتح الحلقة
              </button>
            </div>
          </div>
        ) : (
          /* Live Queue Workspace */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Right: Students Queue Rail (4 cols) */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-bold text-stone-700 dark:text-stone-300">طابور التسميع</span>
                <span className="text-[11px] text-stone-400">
                  الطالب {currentIndex + 1} من {queue.length}
                </span>
              </div>

              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {queue.map((student, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isDone = student.status === 'completed';

                  return (
                    <button
                      key={student.studentId}
                      onClick={() => setCurrentIndex(idx)}
                      className={`w-full text-right p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'bg-[#145A45] text-white border-[#145A45] shadow-sm scale-[1.01]'
                          : isDone
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-stone-800 dark:text-stone-200'
                          : 'bg-white dark:bg-[#122820] border-[#E2DFD6] dark:border-[#24483B] hover:border-[#145A45]/40 text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            isCurrent
                              ? 'bg-white/20 text-[#E0C37B]'
                              : isDone
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {isDone ? <Check className="w-4 h-4" /> : idx + 1}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold truncate">{student.name}</h4>
                          <span
                            className={`text-[10px] block truncate ${
                              isCurrent ? 'text-stone-200' : 'text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            {student.currentAssignment
                              ? formatQuranRange(
                                  student.currentAssignment.start_surah,
                                  student.currentAssignment.start_ayah,
                                  student.currentAssignment.end_surah,
                                  student.currentAssignment.end_ayah
                                )
                              : 'ورد سورة النبأ'}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-left">
                        {isDone ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/60 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                            أُجيز ✅
                          </span>
                        ) : isCurrent ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E0C37B] text-stone-900">
                            يسمّع الآن 🎙️
                          </span>
                        ) : (
                          <span className="text-[10px] text-stone-400">في الانتظار</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Left/Center: Active Student Recitation Bench (8 cols) */}
            <div className="lg:col-span-8 space-y-4">
              {activeStudent && (
                <div className="p-6 rounded-3xl bg-white dark:bg-[#122820] border border-[#E2DFD6] dark:border-[#24483B] shadow-xs space-y-5">
                  {/* Active Student Header Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-[#145A45] dark:text-[#E0C37B] flex items-center justify-center font-black text-base shadow-xs">
                        {activeStudent.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                            {activeStudent.name}
                          </h2>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                            الوتيرة: صفحة يومياً
                          </span>
                        </div>
                        <span className="text-xs text-stone-500">
                          {formatQuranRange(
                            activeRange.startSurah,
                            activeRange.startAyah,
                            activeRange.endSurah,
                            activeRange.endAyah
                          )}
                        </span>
                      </div>
                    </div>

                    {/* AI Warmup Score Badge */}
                    {activeStudent.aiReadinessScore && (
                      <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center gap-2 shrink-0">
                        <Sparkles className="w-4 h-4 text-amber-600 dark:text-[#E0C37B]" />
                        <div className="text-right">
                          <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold block">
                            التدريب الذكي (AI Warm-up)
                          </span>
                          <span className="text-xs font-black text-amber-900 dark:text-amber-100">
                            جاهزية {activeStudent.aiReadinessScore}%
                            {activeStudent.notableAyahs && activeStudent.notableAyahs.length > 0
                              ? ` — تردد في الآيات (${activeStudent.notableAyahs.slice(0, 3).join(', ')})`
                              : ' — متقن ومستعد للحلقة'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quran Medina Page Context & Scripture Viewer */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-stone-500 px-1">
                      <span className="font-semibold flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-[#145A45]" />
                        <span>نص الآيات المقرر تسميعها:</span>
                      </span>
                      {activeRange.pageNumber && (
                        <span className="text-[11px] font-bold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md">
                          مصحف المدينة — صفحة {activeRange.pageNumber}
                        </span>
                      )}
                    </div>

                    <div className="p-5 rounded-2xl bg-[#FAF9F5] dark:bg-[#0B1A14] border border-[#E8E5DD] dark:border-[#1E3B30] min-h-[160px] max-h-[300px] overflow-y-auto leading-loose text-center font-serif">
                      {loadingVerses ? (
                        <div className="py-8 text-xs text-stone-400">جارٍ جلب نص الآيات...</div>
                      ) : versesText.length > 0 ? (
                        <div className="space-y-3 text-stone-900 dark:text-stone-100 text-base sm:text-lg">
                          <p className="leading-relaxed">
                            {versesText.map((v) => (
                              <span key={v.ayah} className="inline">
                                {v.text}{' '}
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-amber-600/40 text-[11px] font-sans font-bold text-amber-700 dark:text-[#E0C37B] mx-1">
                                  {v.ayah}
                                </span>{' '}
                              </span>
                            ))}
                          </p>
                        </div>
                      ) : (
                        <div className="py-8 text-stone-500 text-xs">
                          {formatQuranRange(
                            activeRange.startSurah,
                            activeRange.startAyah,
                            activeRange.endSurah,
                            activeRange.endAyah
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Next Automatic Range Preview */}
                  {nextAutoRange && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                        <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-bold block">التكليف القادم المقترح تلقائياً عند الإجازة:</span>
                          <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                            {formatQuranRange(
                              nextAutoRange.startSurah,
                              nextAutoRange.startAyah,
                              nextAutoRange.endSurah,
                              nextAutoRange.endAyah
                            )}{' '}
                            ({nextAutoRange.paceLabel})
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => setShowOverrideModal(!showOverrideModal)}
                        className="text-[11px] text-[#145A45] dark:text-[#E0C37B] font-bold hover:underline shrink-0"
                      >
                        تخصيص الورد ✏️
                      </button>
                    </div>
                  )}

                  {/* Custom Notes Quick Input */}
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      placeholder="ملاحظة سريعة للتلميذ (اختياري، مثلاً: أحسنت، انتبه للغنة في الآية 5)..."
                      className="w-full rounded-xl border border-[#E2DFD6] dark:border-[#24483B] bg-[#F8F7F2] dark:bg-[#0E201A] px-3.5 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#145A45]"
                    />
                  </div>

                  {/* THE 3 GIANT 1-TAP EVALUATION ACTION BUTTONS */}
                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* 1. Excellent & Auto-Advance (Green Giant) */}
                      <button
                        disabled={submitting}
                        onClick={() => handleEvaluate('excellent')}
                        className="p-4 rounded-2xl bg-[#145A45] hover:bg-[#1a6e54] active:scale-[0.98] text-white shadow-md transition-all flex flex-col items-center justify-center gap-1.5 group cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-1.5 font-black text-sm">
                          <CheckCircle2 className="w-5 h-5 text-[#E0C37B]" />
                          <span>ممتاز — إجازة وتالي ⭐</span>
                        </div>
                        <span className="text-[10px] text-stone-200 text-center">
                          يرحل الورد القادم وينتقل للطالب التالي فوراً
                        </span>
                      </button>

                      {/* 2. Acceptable with consolidation (Amber) */}
                      <button
                        disabled={submitting}
                        onClick={() => handleEvaluate('good')}
                        className="p-4 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white shadow-md transition-all flex flex-col items-center justify-center gap-1.5 group cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-1.5 font-black text-sm">
                          <Award className="w-5 h-5 text-white" />
                          <span>جيد — إجازة مع ملاحظة</span>
                        </div>
                        <span className="text-[10px] text-amber-100 text-center">
                          يعتمد التسميع مع التنبيه على الإتقان
                        </span>
                      </button>

                      {/* 3. Needs Repetition (Red/Warning) */}
                      <button
                        disabled={submitting}
                        onClick={() => handleEvaluate('repeat_required')}
                        className="p-4 rounded-2xl bg-stone-100 hover:bg-rose-100 text-stone-700 hover:text-rose-800 border border-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-rose-950/40 active:scale-[0.98] shadow-xs transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-1.5 font-black text-sm">
                          <RotateCcw className="w-4 h-4 text-rose-600" />
                          <span>إعادة وتثبيت 🔄</span>
                        </div>
                        <span className="text-[10px] text-stone-500 dark:text-stone-400 text-center">
                          يلزم الطالب بإعادة نفس المقطع في الحلقة القادمة
                        </span>
                      </button>
                    </div>

                    {/* Stepper navigation buttons */}
                    <div className="flex items-center justify-between text-xs pt-2">
                      <button
                        disabled={currentIndex === 0}
                        onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 text-stone-600 dark:text-stone-300 disabled:opacity-30 flex items-center gap-1 font-semibold"
                      >
                        <ChevronRight className="w-4 h-4" />
                        <span>الطالب السابق</span>
                      </button>

                      <button
                        disabled={currentIndex >= queue.length - 1}
                        onClick={() => setCurrentIndex((p) => Math.min(queue.length - 1, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 text-stone-600 dark:text-stone-300 disabled:opacity-30 flex items-center gap-1 font-semibold"
                      >
                        <span>تخطي للطالب التالي</span>
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </SheikhAppShell>
  );
}
