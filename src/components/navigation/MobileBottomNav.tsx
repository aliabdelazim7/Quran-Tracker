'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  BookOpen,
  RotateCcw,
  Mic,
  Menu,
  Users,
  UserPlus,
  Zap
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useQuranApp } from '@/context/QuranAppContext';
import { MobileNavDrawer } from './MobileNavDrawer';

interface MobileBottomNavProps {
  role?: 'student' | 'sheikh' | 'admin';
}

interface BottomNavItem {
  href: string;
  altHrefs?: string[];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ role: explicitRole }) => {
  const pathname = usePathname();
  const { user } = useAuth();
  const { notifications } = useQuranApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const effectiveRole = explicitRole || (user?.role === 'sheikh' ? 'sheikh' : 'student');
  const isSheikh = effectiveRole === 'sheikh';

  const unreadCount = notifications ? notifications.filter((n) => !n.read_at).length : 0;

  // Student Primary Navigation Items
  const studentNavItems: BottomNavItem[] = [
    {
      href: '/student/dashboard',
      altHrefs: ['/dashboard'],
      label: 'الرئيسية',
      icon: LayoutDashboard,
    },
    {
      href: '/student/quran',
      altHrefs: ['/quran'],
      label: 'المصحف',
      icon: BookOpen,
    },
    {
      href: '/student/recitation',
      label: 'التسميع',
      icon: Mic,
      highlight: true,
    },
    {
      href: '/student/revision',
      altHrefs: ['/revision'],
      label: 'المراجعة',
      icon: RotateCcw,
    },
  ];

  // Sheikh Primary Navigation Items
  const sheikhNavItems: BottomNavItem[] = [
    {
      href: '/sheikh/dashboard',
      label: 'الرئيسية',
      icon: LayoutDashboard,
    },
    {
      href: '/sheikh/halaqa',
      label: 'المقرأة',
      icon: Zap,
    },
    {
      href: '/sheikh/students',
      label: 'الطلاب',
      icon: Users,
    },
    {
      href: '/sheikh/invitations',
      label: 'الدعوات',
      icon: UserPlus,
    },
  ];

  const primaryItems = isSheikh ? sheikhNavItems : studentNavItems;

  const isItemActive = (item: BottomNavItem) => {
    if (pathname === item.href) return true;
    if (item.altHrefs && item.altHrefs.includes(pathname)) return true;
    if (item.href !== '/student/dashboard' && item.href !== '/sheikh/dashboard') {
      return pathname.startsWith(item.href);
    }
    return false;
  };

  return (
    <>
      <nav
        aria-label="شريط التنقل السفلي للهواتف"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0A1612]/95 backdrop-blur-md border-t border-[#E2DFD6] dark:border-[#24483B] pb-[max(env(safe-area-inset-bottom,0px),6px)] pt-1 select-none shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      >
        <div className="flex items-center justify-around h-15 max-w-lg mx-auto px-2">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex flex-col items-center justify-center flex-1 h-full min-h-[44px] min-w-[44px] py-1 px-1 rounded-xl transition-all relative ${
                  active
                    ? 'text-[#1B4332] dark:text-[#D4AF37] font-extrabold'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                {/* Active Top Indicator Bar */}
                {active && (
                  <span className="absolute top-0 w-8 h-1 rounded-full bg-[#1B4332] dark:bg-[#D4AF37] shadow-xs" />
                )}

                <div className="relative mt-1">
                  <Icon
                    className={`w-5 h-5 transition-transform ${
                      active ? 'stroke-[2.5] scale-110' : 'stroke-[1.75]'
                    }`}
                  />
                  {'highlight' in item && item.highlight && !active && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </div>

                <span
                  className={`text-[11px] mt-0.5 tracking-tight ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          {/* More Drawer Button (5th button) */}
          <button
            type="button"
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-expanded={drawerOpen}
            aria-label="فتح القائمة الإضافية"
            className={`flex flex-col items-center justify-center flex-1 h-full min-h-[44px] min-w-[44px] py-1 px-1 rounded-xl transition-all relative ${
              drawerOpen
                ? 'text-[#1B4332] dark:text-[#D4AF37] font-extrabold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            {drawerOpen && (
              <span className="absolute top-0 w-8 h-1 rounded-full bg-[#1B4332] dark:bg-[#D4AF37] shadow-xs" />
            )}

            <div className="relative mt-1">
              <Menu
                className={`w-5 h-5 transition-transform ${
                  drawerOpen ? 'stroke-[2.5] scale-110' : 'stroke-[1.75]'
                }`}
              />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0A1612]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </div>

            <span
              className={`text-[11px] mt-0.5 tracking-tight ${
                drawerOpen ? 'font-bold' : 'font-medium'
              }`}
            >
              المزيد
            </span>
          </button>
        </div>
      </nav>

      {/* Secondary Navigation Drawer */}
      <MobileNavDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        role={effectiveRole as 'student' | 'sheikh' | 'admin'}
      />
    </>
  );
};
