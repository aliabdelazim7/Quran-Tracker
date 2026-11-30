'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useQuranApp } from '@/context/QuranAppContext';
import { formatQuranRange, getSurah } from '@/data/quranData';
import { getPageForPosition } from '@/data/quranPagesData';
import {
  BookOpen,
  Sparkles,
  Mic,
  RotateCcw,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  GraduationCap,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  Award,
  Zap,
  Check,
  AlertCircle,
} from 'lucide-react';

export const DailyQuranJourney: React.FC = () => {
  const router = useRouter();
  const { user } = useAuth();
  const {
    stats,
    currentAssignment,
    outstandingTasks,
    revisionDueToday,
    overdueRevision,
    lessons,
    updateAssignmentStatus,
    addRevisionSession,
  } = useQuranApp();

  const [completingTask, setCompletingTask] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // 1. Station 1: New Memorization (Today's Assignment)
  const activeAssignment = useMemo(() => {
    if (currentAssignment && (currentAssignment.status === 'in_progress' || currentAssignment.status === 'ready_for_recitation' || currentAssignment.status === 'needs_repetition')) {
      return currentAssignment;
    }
    const found = outstandingTasks.find(
      (t) => t.assignment_type === 'new_memorization' || t.status === 'in_progress' || t.status === 'ready_for_recitation' || t.status === 'needs_repetition'
    );
    return found || null;
  }, [currentAssignment, outstandingTasks]);

  const activeRange = useMemo(() => {
    if (activeAssignment) {
      const page = getPageForPosition(activeAssignment.end_surah, activeAssignment.end_ayah);
      return {
        startSurah: activeAssignment.start_surah,
        startAyah: activeAssignment.start_ayah,
        endSurah: activeAssignment.end_surah,
        endAyah: activeAssignment.end_ayah,
        pageNumber: page,
      };
    }
    // Default fallback
    return {
      startSurah: 78,
      startAyah: 1,
      endSurah: 78,
      endAyah: 40,
      pageNumber: 582,
    };
  }, [activeAssignment]);

  // 2. Station 2: Recent Review (المراجعة القريبة لتثبيت الحفظ)
  const recentReview = useMemo(() => {
    // Find repetition task or latest lesson
    const repeatTask = outstandingTasks.find(
      (t) => t.status === 'needs_repetition' || t.assignment_type === 'repetition'
    );
    if (repeatTask) {
      return {
        id: repeatTask.id,
        startSurah: repeatTask.start_surah,
        startAyah: repeatTask.start_ayah,
        endSurah: repeatTask.end_surah,
        endAyah: repeatTask.end_ayah,
        title: 'تثبيت ومراجعة مقطع التسميع السابق',
        isRepeat: true,
      };
    }

    if (lessons.length > 0 && lessons[0].passages && lessons[0].passages.length > 0) {
      const p = lessons[0].passages[0];
      return {
        id: 'recent-lesson',
        startSurah: p.start_surah,
        startAyah: p.start_ayah,
        endSurah: p.end_surah,
        endAyah: p.end_ayah,
        title: 'مراجعة آخر مقطع تم تسميعه للشيخ',
        isRepeat: false,
      };
    }

    return {
      id: 'recent-default',
      startSurah: 79,
      startAyah: 1,
      endSurah: 79,
      endAyah: 46,
      title: 'مراجعة سورة النازعات للتثبيت',
      isRepeat: false,
    };
  }, [outstandingTasks, lessons]);

  // 3. Station 3: Major Periodic Revision (المراجعة الدورية الكبرى)
  const periodicReview = useMemo(() => {
    if (overdueRevision.length > 0) {
      const r = overdueRevision[0];
      return {
        id: r.id,
        startSurah: r.start_surah,
        startAyah: r.start_ayah,
        endSurah: r.end_surah,
        endAyah: r.end_ayah,
        isOverdue: true,
        label: 'مراجعة دورية متأخرة واجبة المبادرة',
      };
    }
    if (revisionDueToday.length > 0) {
      const r = revisionDueToday[0];
      return {
        id: r.id,
        startSurah: r.start_surah,
        startAyah: r.start_ayah,
        endSurah: r.end_surah,
        endAyah: r.end_ayah,
        isOverdue: false,
        label: 'ورد المراجعة المستحق اليوم',
      };
    }
    return {
      id: 'default-revision',
      startSurah: 1,
      startAyah: 1,
      endSurah: 2,
      endAyah: 25,
      isOverdue: false,
      label: 'ورد تثبيت جزء عم الدوري',
    };
  }, [overdueRevision, revisionDueToday]);

  // Daily Tasks Completion Tracker
  const [station1DoneLocal, setStation1DoneLocal] = useState(false);
  const isStation1Done =
    station1DoneLocal ||
    activeAssignment?.status === 'ready_for_recitation' ||
    activeAssignment?.status === 'mastered';
  const [station2Done, setStation2Done] = useState(false);
  const [station3Done, setStation3Done] = useState(false);

  const completedCount = (isStation1Done ? 1 : 0) + (station2Done ? 1 : 0) + (station3Done ? 1 : 0);
  const dailyProgressPercent = Math.round((completedCount / 3) * 100);

  // Mark Station 1 Ready
  const handleMarkReadyForSheikh = async () => {
    setCompletingTask('station-1');
    try {
      if (activeAssignment?.id) {
        await updateAssignmentStatus(activeAssignment.id, 'ready_for_recitation');
      }
      setStation1DoneLocal(true);
      setSuccessToast('بارك الله فيك! تم وضع التكليف كـ "جاهز للعرض على الشيخ" وإشعار حلقتك 🌟');
      setTimeout(() => setSuccessToast(null), 4000);
    } finally {
      setCompletingTask(null);
    }
  };

  // Mark Station 2 Done
  const handleCompleteStation2 = () => {
    setStation2Done(true);
    setSuccessToast('أحسنت! تم إتمام مراجعة التثبيت القريبة بنجاح 👏');
    setTimeout(() => setSuccessToast(null), 4000);
  };

  // Mark Station 3 Done
  const handleCompleteStation3 = () => {
    if (periodicReview) {
      addRevisionSession({
        start_surah: periodicReview.startSurah,
        start_ayah: periodicReview.startAyah,
        end_surah: periodicReview.endSurah,
        end_ayah: periodicReview.endAyah,
        session_date: new Date().toISOString().split('T')[0],
        duration_minutes: 20,
        evaluation: 'excellent',
        notes: 'إتمام ورد المراجعة اليومي',
      });
    }
    setStation3Done(true);
    setSuccessToast('مبارك! تم توثيق إتمام ورد المراجعة الدوري في سجلك القرآني 🌟');
    setTimeout(() => setSuccessToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Toast feedback */}
      {successToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center gap-2.5 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Hero Header: Today's Quran Journey Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-l from-[#145A45] via-[#1A6B52] to-[#258266] text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-[#E0C37B] font-bold bg-white/10 px-3 py-1 rounded-full">
              <Sparkles className="w-4 h-4 text-[#E0C37B]" />
              <span>المسار القرآني اليومي المتسلسل</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black">
              السلام عليكم ورحمة الله، {user?.display_name?.split(' ')[0] || 'أخي القارئ'} 🌸
            </h1>
            <p className="text-xs sm:text-sm text-stone-200 max-w-xl leading-relaxed">
              قال النبي ﷺ: &ldquo;تَعَاهَدُوا القُرْآنَ، فَوَالَّذِي نَفْسِي بِيَدِهِ لَهُوَ أَشَدُّ تَفَصِّيًا مِنَ الإِبِلِ فِي عُقُلِهَا&rdquo;.
              أمامك 3 محطات واضحة اليوم لحفظ متقن وعهد وثيق.
            </p>
          </div>

          {/* Daily Progress Widget */}
          <div className="bg-black/25 backdrop-blur-xs p-4 rounded-3xl border border-white/15 flex items-center gap-4 shrink-0">
            <div className="w-14 h-14 rounded-full border-3 border-[#E0C37B] flex flex-col items-center justify-center font-black text-white shrink-0">
              <span className="text-base text-[#E0C37B]">{dailyProgressPercent}%</span>
              <span className="text-[9px] text-stone-300">اليوم</span>
            </div>
            <div className="space-y-0.5 text-right">
              <span className="text-xs font-bold text-white block">
                أنجزت {completedCount} من 3 محطات
              </span>
              <span className="text-[11px] text-stone-300 block">
                {completedCount === 3
                  ? 'تم إتمام ورد اليوم بالكامل! 🎉'
                  : 'واصل لتحقيق إنجازك اليومي الكامل'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* THE 3 SEQUENTIAL STATIONS */}
      <div className="space-y-4">
        {/* ============================================================== */}
        {/* STATION 1: NEW MEMORIZATION (Today's Primary Focus)             */}
        {/* ============================================================== */}
        <div
          className={`p-6 rounded-3xl border transition-all ${
            isStation1Done
              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
              : 'bg-white dark:bg-[#122820] border-[#E2DFD6] dark:border-[#24483B] shadow-xs hover:border-[#145A45]/40'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-base shrink-0 shadow-xs ${
                  isStation1Done
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                    : 'bg-[#145A45] text-white dark:text-[#E0C37B]'
                }`}
              >
                {isStation1Done ? <Check className="w-6 h-6" /> : '1'}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300">
                    المحطة الأولى — الحفظ الجديد ⭐
                  </span>
                  {activeRange.pageNumber && (
                    <span className="text-[10px] font-bold text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md">
                      مصحف المدينة — ص {activeRange.pageNumber}
                    </span>
                  )}
                </div>

                <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100">
                  {formatQuranRange(
                    activeRange.startSurah,
                    activeRange.startAyah,
                    activeRange.endSurah,
                    activeRange.endAyah
                  )}
                </h2>

                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {activeAssignment?.notes ||
                    'المقطع المقرر حفظه وتثبيته اليوم استعداداً للعرض على فضيلة الشيخ في الحلقة.'}
                </p>
              </div>
            </div>

            {/* Station 1 Status Label */}
            <div className="flex items-center gap-2 shrink-0">
              {activeAssignment?.status === 'ready_for_recitation' ? (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border border-amber-200">
                  جاهز للعرض على الشيخ 🎙️
                </span>
              ) : activeAssignment?.status === 'needs_repetition' ? (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-rose-100 dark:bg-rose-950/40 text-rose-900 dark:text-rose-300 border border-rose-200">
                  طلب الشيخ إعادته وتثبيته ⚠️
                </span>
              ) : null}
            </div>
          </div>

          {/* Action Row for Station 1 */}
          <div className="mt-5 pt-4 border-t border-stone-100 dark:border-stone-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* PRIMARY STAR ACTION: AI Warm-up with Tilawa Engine */}
              <Link
                href={`/student/recitation?surah=${activeRange.startSurah}&from=${activeRange.startAyah}&to=${activeRange.endAyah}`}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white text-xs font-black shadow-xs flex items-center gap-2 group transition-all"
              >
                <Mic className="w-4 h-4 text-white group-hover:scale-110 transition-transform" />
                <span>تدرّب مع التسميع الذكي (AI Warm-up) 🤖</span>
              </Link>

              {/* Read & Memorize Mushaf Link */}
              <Link
                href={`/student/quran`}
                className="px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-[#152F26] text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5 transition-colors"
              >
                <BookOpen className="w-4 h-4 text-[#145A45]" />
                <span>افتح المصحف للحفظ</span>
              </Link>
            </div>

            {/* Ready for Sheikh 1-Click Button */}
            {!isStation1Done && (
              <button
                disabled={completingTask === 'station-1'}
                onClick={handleMarkReadyForSheikh}
                className="px-4 py-2.5 rounded-xl bg-[#145A45] hover:bg-[#1b6f57] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 text-[#E0C37B]" />
                <span>أنا جاهز للتسميع مع الشيخ ✅</span>
              </button>
            )}
          </div>
        </div>

        {/* ============================================================== */}
        {/* STATION 2: RECENT REVIEW (المراجعة الصغرى - آخر المحفوظات)      */}
        {/* ============================================================== */}
        <div
          className={`p-6 rounded-3xl border transition-all ${
            station2Done
              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
              : 'bg-white dark:bg-[#122820] border-[#E2DFD6] dark:border-[#24483B] shadow-xs hover:border-[#145A45]/40'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-base shrink-0 shadow-xs ${
                  station2Done
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {station2Done ? <Check className="w-6 h-6" /> : '2'}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                    المحطة الثانية — مراجعة التثبيت الصغرى 🔄
                  </span>
                  <span className="text-[10px] text-stone-500 dark:text-stone-400">
                    (تثبيت آخر 5 صفحات لضمان ثبات الحفظ الجديد)
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100">
                  {formatQuranRange(
                    recentReview.startSurah,
                    recentReview.startAyah,
                    recentReview.endSurah,
                    recentReview.endAyah
                  )}
                </h2>

                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {recentReview.title}
                </p>
              </div>
            </div>

            {/* Station 2 Action */}
            <div className="flex items-center gap-2 shrink-0">
              {station2Done ? (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 flex items-center gap-1">
                  <Check className="w-4 h-4" />
                  <span>تمت مراجعة التثبيت ✓</span>
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href={`/revision/session?surah=${recentReview.startSurah}&start=${recentReview.startAyah}&endSurah=${recentReview.endSurah}&endAyah=${recentReview.endAyah}`}
                    className="px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4 text-amber-600" />
                    <span>بدء المراجعة</span>
                  </Link>

                  <button
                    onClick={handleCompleteStation2}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs flex items-center gap-1"
                  >
                    <Check className="w-4 h-4" />
                    <span>تم التثبيت ✓</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* STATION 3: MAJOR PERIODIC REVISION (المراجعة الكبرى الدورية)    */}
        {/* ============================================================== */}
        <div
          className={`p-6 rounded-3xl border transition-all ${
            station3Done
              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
              : 'bg-white dark:bg-[#122820] border-[#E2DFD6] dark:border-[#24483B] shadow-xs hover:border-[#145A45]/40'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-base shrink-0 shadow-xs ${
                  station3Done
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                    : 'bg-blue-600 text-white'
                }`}
              >
                {station3Done ? <Check className="w-6 h-6" /> : '3'}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300">
                    المحطة الثالثة — المراجعة الكبرى الدورية 📚
                  </span>
                  <span className="text-[10px] text-stone-500 dark:text-stone-400">
                    (حماية الأجزاء المحفوظة سابقاً من التفلت)
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100">
                  {formatQuranRange(
                    periodicReview.startSurah,
                    periodicReview.startAyah,
                    periodicReview.endSurah,
                    periodicReview.endAyah
                  )}
                </h2>

                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {periodicReview.label}
                </p>
              </div>
            </div>

            {/* Station 3 Action */}
            <div className="flex items-center gap-2 shrink-0">
              {station3Done ? (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 flex items-center gap-1">
                  <Check className="w-4 h-4" />
                  <span>تم الورد الدوري ✓</span>
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href={`/revision/session?surah=${periodicReview.startSurah}&start=${periodicReview.startAyah}&endSurah=${periodicReview.endSurah}&endAyah=${periodicReview.endAyah}`}
                    className="px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5"
                  >
                    <BookOpen className="w-4 h-4 text-blue-600" />
                    <span>تلاوة المراجعة</span>
                  </Link>

                  <button
                    onClick={handleCompleteStation3}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs flex items-center gap-1"
                  >
                    <Check className="w-4 h-4" />
                    <span>تم الإنجاز ✓</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
