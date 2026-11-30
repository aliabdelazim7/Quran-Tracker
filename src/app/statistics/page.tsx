'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useQuranApp } from '@/context/QuranAppContext';
import {
  BarChart3,
  TrendingUp,
  Calendar,
  Clock,
  Award,
  BookOpen,
  RotateCcw,
  GraduationCap,
  Bookmark,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area
} from 'recharts';
import { TOTAL_AYAH_COUNT, TOTAL_SURAHS, TOTAL_JUZ } from '@/data/quranData';

const defaultWeekDays = [
  { day: 'السبت', دقائق: 0 },
  { day: 'الأحد', دقائق: 0 },
  { day: 'الاثنين', دقائق: 0 },
  { day: 'الثلاثاء', دقائق: 0 },
  { day: 'الأربعاء', دقائق: 0 },
  { day: 'الخميس', دقائق: 0 },
  { day: 'الجمعة', دقائق: 0 },
];

export default function StatisticsPage() {
  const { stats, lessons, revisionSessions, readingSessions, assignments } = useQuranApp();
  const [timeFilter, setTimeFilter] = useState<'7' | '30' | '90' | 'all'>('30');
  const [cutoffDate, setCutoffDate] = useState<Date | null>(null);
  const [trendData, setTrendData] = useState<{ day: string; دقائق: number }[]>(defaultWeekDays);

  // Defer date computation to useEffect for SSR/prerender hydration safety
  useEffect(() => {
    if (timeFilter === 'all') {
      setCutoffDate(null);
    } else {
      const days = parseInt(timeFilter, 10);
      const d = new Date();
      d.setDate(d.getDate() - days);
      setCutoffDate(d);
    }
  }, [timeFilter]);

  useEffect(() => {
    const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const days: { day: string; دقائق: number }[] = [];
    const today = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayName = dayNames[d.getDay()];

      const lessonM = lessons
        .filter((l) => l.lesson_date === dateStr)
        .reduce((sum, l) => sum + (l.duration_minutes || 0), 0);
      const revM = revisionSessions
        .filter((r) => r.session_date === dateStr)
        .reduce((sum, r) => sum + (r.duration_minutes || 0), 0);
      const readM = readingSessions
        .filter((s) => s.session_date === dateStr)
        .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

      days.push({
        day: dayName,
        دقائق: lessonM + revM + readM,
      });
    }
    setTrendData(days);
  }, [lessons, revisionSessions, readingSessions]);

  const filteredLessons = useMemo(() => {
    if (!cutoffDate) return lessons;
    return lessons.filter((l) => new Date(l.lesson_date) >= cutoffDate);
  }, [lessons, cutoffDate]);

  const filteredRevisions = useMemo(() => {
    if (!cutoffDate) return revisionSessions;
    return revisionSessions.filter((r) => new Date(r.session_date) >= cutoffDate);
  }, [revisionSessions, cutoffDate]);

  const filteredReading = useMemo(() => {
    if (!cutoffDate) return readingSessions;
    return readingSessions.filter((s) => new Date(s.session_date) >= cutoffDate);
  }, [readingSessions, cutoffDate]);

  const filteredAssignments = useMemo(() => {
    if (!cutoffDate) return assignments;
    return assignments.filter((a) => new Date(a.assigned_at) >= cutoffDate);
  }, [assignments, cutoffDate]);

  // Distribution chart data
  const statusPieData = useMemo(() => [
    { name: 'متقَن ومثبت', value: Math.max(1, stats.masteredAyahsCount), color: '#059669' },
    {
      name: 'تم تسميعه',
      value: Math.max(0, stats.memorizedAyahsCount - stats.masteredAyahsCount),
      color: '#14B8A6'
    },
    { name: 'قيد الحفظ', value: Math.max(0, stats.learningAyahsCount), color: '#F59E0B' },
    { name: 'المتبقي', value: Math.max(0, stats.remainingAyahsCount), color: '#E2E8F0' }
  ], [stats]);

  // Activity breakdown by session type within selected timeframe
  const activityBarData = useMemo(() => [
    { name: 'جلسات الشيخ', count: filteredLessons.length, fill: '#145A45' },
    { name: 'جلسات المراجعة', count: filteredRevisions.length, fill: '#D97706' },
    { name: 'أوراد التلاوة', count: filteredReading.length, fill: '#2563EB' },
    { name: 'واجبات الحفظ', count: filteredAssignments.length, fill: '#0D9488' }
  ], [filteredLessons, filteredRevisions, filteredReading, filteredAssignments]);

  const totalPeriodMinutes = useMemo(() => {
    const revisionMins = filteredRevisions.reduce((acc, r) => acc + (r.duration_minutes || 0), 0);
    const readingMins = filteredReading.reduce((acc, s) => acc + (s.duration_minutes || 0), 0);
    const lessonMins = filteredLessons.reduce((acc, l) => acc + (l.duration_minutes || 0), 0);
    return revisionMins + readingMins + lessonMins;
  }, [filteredRevisions, filteredReading, filteredLessons]);

  const activePeriodDaysCount = useMemo(() => {
    const dates = new Set<string>();
    filteredLessons.forEach((l) => dates.add(l.lesson_date));
    filteredRevisions.forEach((r) => dates.add(r.session_date));
    filteredReading.forEach((s) => dates.add(s.session_date));
    return dates.size;
  }, [filteredLessons, filteredRevisions, filteredReading]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#145A45] dark:text-[#A6B89D] flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-[#145A45] dark:text-[#C7A75B]" />
              <span>إحصائيات الرحلة والتحليلات</span>
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              قياس دقيق لنمو حفظك، ساعات التسميع، وانتظامك مع القرآن الكريم.
            </p>
          </div>

          {/* Time range filter */}
          <div className="flex bg-white dark:bg-[#11251E] p-1 rounded-2xl border border-[#E6E4DC] dark:border-[#1F3B32]">
            {[
              { id: '7', label: 'آخر أسبوع' },
              { id: '30', label: 'آخر شهر' },
              { id: '90', label: '3 أشهر' },
              { id: 'all', label: 'كل الوقت' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setTimeFilter(f.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  timeFilter === f.id
                    ? 'bg-[#145A45] text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Global Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32]">
            <span className="text-xs text-stone-500 block">نسبة إنجاز القرآن</span>
            <p className="text-2xl font-black text-[#145A45] dark:text-[#C7A75B] mt-1">
              {stats.memorizedPercentage}%
            </p>
            <span className="text-[10px] text-stone-400">
              {stats.memorizedAyahsCount} من {TOTAL_AYAH_COUNT} آية
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32]">
            <span className="text-xs text-stone-500 block">المتقن والمثبت</span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.masteredAyahsCount}
            </p>
            <span className="text-[10px] text-emerald-600/80">
              {stats.masteredPercentage}% إتقان تام
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32]">
            <span className="text-xs text-stone-500 block">
              {timeFilter === 'all' ? 'الأيام النشطة' : 'الأيام النشطة بالفترة'}
            </span>
            <p className="text-2xl font-black text-teal-600 dark:text-teal-400 mt-1">
              {timeFilter === 'all' ? stats.activeDaysCount : activePeriodDaysCount}
            </p>
            <span className="text-[10px] text-stone-400">يوم مع القرآن</span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32]">
            <span className="text-xs text-stone-500 block">
              {timeFilter === 'all' ? 'دقائق المراجعة والتلاوة' : 'دقائق الفترة المحددة'}
            </span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
              {timeFilter === 'all' ? (stats.totalRevisionMinutes + stats.totalReadingMinutes) : totalPeriodMinutes}
            </p>
            <span className="text-[10px] text-stone-400">دقيقة مباركة</span>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Activity Breakdown */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32] shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-stone-800 dark:text-stone-200">
                توزيع الأنشطة والجلسات
              </h2>
              <p className="text-[11px] text-stone-500">
                عدد الجلسات المسجلة ({timeFilter === 'all' ? 'كل الوقت' : `خلال آخر ${timeFilter} يوماً`})
              </p>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityBarData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#11251E',
                      borderColor: '#1F3B32',
                      borderRadius: 12,
                      color: '#fff',
                      fontSize: 12
                    }}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {activityBarData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Status Distribution Pie */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32] shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-stone-800 dark:text-stone-200">
                توزيع آيات المصحف حسب الحالة
              </h2>
              <p className="text-[11px] text-stone-500">
                نسبة المتقن والمسموع وقيد الحفظ من إجمالي الـ 6236 آية
              </p>
            </div>

            <div className="h-64 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {statusPieData.map((entry, index) => (
                      <Cell key={`pie-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`${val} آية`, '']}
                    contentStyle={{
                      backgroundColor: '#11251E',
                      borderColor: '#1F3B32',
                      borderRadius: 12,
                      color: '#fff',
                      fontSize: 12
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    wrapperStyle={{ fontSize: 11, paddingTop: 10 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Weekly Minutes Trend Area */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#11251E] border border-[#E6E4DC] dark:border-[#1F3B32] shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-stone-800 dark:text-stone-200">
              معدل دقائق التسميع والمراجعة خلال الأسبوع
            </h2>
            <p className="text-[11px] text-stone-500">
              الوقت المقضي مع القرآن الكريم يومياً
            </p>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#145A45" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#145A45" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(val) => [`${val} دقيقة`, 'الوقت']}
                  contentStyle={{
                    backgroundColor: '#11251E',
                    borderColor: '#1F3B32',
                    borderRadius: 12,
                    color: '#fff',
                    fontSize: 12
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="دقائق"
                  stroke="#145A45"
                  fillOpacity={1}
                  fill="url(#areaGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
