'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  X,
  LogOut,
  GraduationCap,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Bookmark,
  BarChart3,
  Award,
  HeartHandshake,
  Bell,
  Settings,
  Sparkles,
  Users,
  UserPlus,
  Zap,
  ShieldCheck,
  ChevronLeft
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useQuranApp } from '@/context/QuranAppContext';

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  role?: 'student' | 'sheikh' | 'admin';
}

export const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  isOpen,
  onClose,
  role = 'student'
}) => {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { notifications } = useQuranApp();

  const unreadCount = notifications ? notifications.filter((n) => !n.read_at).length : 0;

  // Close on ESC key and prevent body scroll when open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSheikh = role === 'sheikh';

  const studentDrawerItems = [
    {
      group: 'الحلقة والمعلم',
      items: [
        {
          href: '/student/teacher',
          label: 'الشيخ المتابع والحلقة',
          desc: 'التواصل وحالة الاتصال بالمعلم',
          icon: GraduationCap,
        },
        {
          href: '/student/lessons',
          label: 'جلسات الشيخ والواجبات',
          desc: 'تقييمات الشيخ وتكاليف الحفظ',
          icon: Award,
        },
      ],
    },
    {
      group: 'المسار القرآني',
      items: [
        {
          href: '/student/memorization',
          label: 'الحفظ والتسميع',
          desc: 'تسجيل المقاطع المتقنة والمحفوظة',
          icon: CheckCircle2,
        },
        {
          href: '/student/reading',
          label: 'ورد التلاوة اليومي',
          desc: 'متابعة الختمة والتلاوة المستمرة',
          icon: Bookmark,
        },
        {
          href: '/student/statistics',
          label: 'الإحصائيات والتحليلات',
          desc: 'رسوم بيانية لالتزامك ومعدل إنجازك',
          icon: BarChart3,
        },
      ],
    },
    {
      group: 'التحفيز والحساب',
      items: [
        {
          href: '/achievements',
          label: 'الإنجازات والأوسمة',
          desc: 'الأوسمة والدرجات الشرفية',
          icon: Sparkles,
        },
        {
          href: '/motivation',
          label: 'زاد الروح والهمة',
          desc: 'فضائل القرآن وكلمات تحفيزية',
          icon: HeartHandshake,
        },
        {
          href: '/student/notifications',
          label: 'الإشعارات والتنبيهات',
          desc: 'تنبيهات المراجعة ومهام المعلم',
          icon: Bell,
          badge: unreadCount,
        },
        {
          href: '/student/settings',
          label: 'الإعدادات والملف الشخصي',
          desc: 'تفضيلات التطبيق وتغيير كلمة المرور',
          icon: Settings,
        },
      ],
    },
  ];

  const sheikhDrawerItems = [
    {
      group: 'إدارة الحلقة والمتابعة',
      items: [
        {
          href: '/sheikh/statistics',
          label: 'إحصائيات الحلقة والطلاب',
          desc: 'معدلات الحفظ وتثبيت الطلاب',
          icon: BarChart3,
        },
        {
          href: '/sheikh/notifications',
          label: 'الإشعارات والتنبيهات',
          desc: 'إشعارات طلبات الانضمام والتسميع',
          icon: Bell,
        },
        {
          href: '/sheikh/settings',
          label: 'الملف الشخصي والتوثيق',
          desc: 'بيانات الإجازة والاعتماد والإعدادات',
          icon: Settings,
        },
      ],
    },
  ];

  const sections = isSheikh ? sheikhDrawerItems : studentDrawerItems;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="قائمة التنقل الإضافية"
      className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        className="w-full bg-[#F8F7F2] dark:bg-[#0A1612] rounded-t-3xl border-t border-[#E2DFD6] dark:border-[#24483B] max-h-[88vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header & User Profile Preview */}
        <div className="p-5 pb-4 border-b border-[#E2DFD6] dark:border-[#24483B] bg-white dark:bg-[#122820] rounded-t-3xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shadow-xs ${
                  isSheikh
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-[#E0C37B] border border-amber-200 dark:border-amber-800'
                    : 'bg-[#145A45]/10 text-[#145A45] dark:bg-[#1B4332]/50 dark:text-[#A6B89D] border border-[#145A45]/20'
                }`}
              >
                {user?.display_name?.charAt(0) || user?.email?.charAt(0) || (isSheikh ? 'ش' : 'ط')}
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-[#18201C] dark:text-[#F4F7F5] leading-tight">
                  {user?.display_name || (isSheikh ? 'فضيلة الشيخ' : 'طالب علم')}
                </h3>
                <div className="flex items-center gap-1.5">
                  {isSheikh ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-[#E0C37B] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>شيخ ومقرئ معتمد</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#145A45] dark:text-[#A6B89D] bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                      <span>طالب حفظ القرآن</span>
                    </span>
                  )}
                  {user?.email && (
                    <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-[140px]">
                      {user.email}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق القائمة"
              className="w-11 h-11 rounded-xl flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#152F26] transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Scrollable Navigation Items */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {sections.map((section, idx) => (
            <div key={idx} className="space-y-2">
              <span className="px-2 text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wider block">
                {section.group}
              </span>
              <div className="bg-white dark:bg-[#122820] rounded-2xl border border-[#E2DFD6] dark:border-[#24483B] divide-y divide-[#E2DFD6]/60 dark:divide-[#24483B]/60 overflow-hidden shadow-2xs">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center justify-between p-3.5 transition-colors min-h-[48px] ${
                        isActive
                          ? 'bg-[#1B4332]/10 dark:bg-[#2D6A4F]/25 text-[#1B4332] dark:text-[#D4AF37]'
                          : 'hover:bg-stone-50 dark:hover:bg-[#152F26] text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-[#1B4332] text-white dark:bg-[#D4AF37] dark:text-stone-900'
                              : 'bg-stone-100 dark:bg-[#18362B] text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <span className={`text-sm block leading-tight ${isActive ? 'font-black' : 'font-bold'}`}>
                            {item.label}
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 block leading-tight">
                            {item.desc}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {'badge' in item && typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold text-[11px]">
                            {item.badge}
                          </span>
                        )}
                        <ChevronLeft className="w-4 h-4 text-stone-400" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Drawer Footer & Sign Out */}
        <div className="p-4 border-t border-[#E2DFD6] dark:border-[#24483B] bg-white dark:bg-[#122820] space-y-3 pb-[max(env(safe-area-inset-bottom,0px),16px)]">
          <button
            type="button"
            onClick={async () => {
              onClose();
              await signOut();
            }}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 text-sm font-bold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج من الحساب</span>
          </button>

          <p className="text-center text-[11px] text-stone-500 dark:text-stone-400">
            تطبيق رحلتي مع القرآن الكريم — إصدار 2.0
          </p>
        </div>
      </div>
    </div>
  );
};
