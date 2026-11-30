'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { SheikhSidebar, sheikhNavItems } from './SheikhSidebar';
import { AppHeader } from './AppHeader';
import { isAllowedRoute } from '@/lib/authorization/guards';
import Link from 'next/link';
import { Menu, X, Bell, Settings, LogOut, ShieldCheck } from 'lucide-react';

interface SheikhAppShellProps {
  children: React.ReactNode;
}

export const SheikhAppShell: React.FC<SheikhAppShellProps> = ({ children }) => {
  const { user, isLoading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.push('/login');
      } else {
        const check = isAllowedRoute(pathname, user.role);
        if (!check.allowed && check.redirectTo) {
          router.push(check.redirectTo);
        }
      }
    }
  }, [user, isLoading, pathname, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F2] dark:bg-[#0A1612]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-600 text-white flex items-center justify-center text-2xl shadow-lg animate-pulse">
            🕌
          </div>
          <p className="text-sm font-semibold text-[#145A45] dark:text-[#E0C37B]">
            جارٍ تحميل بوابة فضيلة الشيخ...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  // Security guard check
  if (user.role !== 'sheikh' && user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#F8F7F2] dark:bg-[#0A1612]">
        <div className="p-8 rounded-3xl bg-white dark:bg-[#122820] border border-rose-200 text-center space-y-4 max-w-md">
          <span className="text-4xl">⚠️</span>
          <h2 className="text-lg font-bold text-rose-700 dark:text-rose-400">
            غير مصرح بالدخول لبوابة الشيوخ
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            هذه البوابة مخصصة للشيوخ والمعلمين لإدارة الحلقات والتسميع. حسابك مسجل كطالب.
          </p>
          <button
            onClick={() => router.push('/student/dashboard')}
            className="px-5 py-2.5 rounded-xl bg-[#145A45] text-white text-xs font-bold"
          >
            الانتقال إلى بوابة الطالب
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F2] dark:bg-[#0A1612] text-[#18201C] dark:text-[#F4F7F5] flex flex-row-reverse">
      {/* Desktop Sidebar (RTL: right side) */}
      <SheikhSidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:mr-64 pb-20 lg:pb-8">
        <AppHeader />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation for Sheikh */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#122820]/95 backdrop-blur-md border-t border-[#E2DFD6] dark:border-[#24483B] px-3 py-1.5 flex items-center justify-around h-16 safe-area-bottom">
        {sheikhNavItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMoreOpen(false)}
              className={`flex flex-col items-center justify-center flex-1 h-full py-1 px-1 rounded-lg transition-colors ${
                isActive
                  ? 'text-[#145A45] dark:text-[#E0C37B] font-bold'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5">{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}

        {/* More Button */}
        <button
          type="button"
          onClick={() => setMoreOpen(!moreOpen)}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 px-1 rounded-lg transition-colors ${
            moreOpen
              ? 'text-[#145A45] dark:text-[#E0C37B] font-bold'
              : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
          }`}
        >
          {moreOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          <span className="text-[10px] mt-0.5">المزيد</span>
        </button>
      </div>

      {/* Mobile Drawer Menu for Sheikh */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex flex-col justify-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-[#122820] rounded-t-3xl border-t border-[#E2DFD6] dark:border-[#24483B] p-6 max-h-[85vh] overflow-y-auto space-y-4 animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD6] dark:border-[#24483B]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-[#E0C37B] flex items-center justify-center font-bold text-sm shadow-xs">
                  {user?.display_name?.charAt(0) || 'ش'}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {user?.display_name || 'فضيلة الشيخ'}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="w-3 h-3" />
                    <span>شيخ معتمد وموثق</span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-2 rounded-xl text-stone-400 hover:bg-stone-100 dark:hover:bg-[#152F26]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Additional Links */}
            <div className="space-y-1">
              <Link
                href="/sheikh/notifications"
                onClick={() => setMoreOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  pathname === '/sheikh/notifications'
                    ? 'bg-[#145A45] text-white'
                    : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#152F26]'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>الإشعارات والتنبيهات</span>
              </Link>
              <Link
                href="/sheikh/settings"
                onClick={() => setMoreOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  pathname === '/sheikh/settings'
                    ? 'bg-[#145A45] text-white'
                    : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#152F26]'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>الملف الشخصي والتوثيق</span>
              </Link>
            </div>

            {/* Logout */}
            <div className="pt-3 border-t border-[#E2DFD6] dark:border-[#24483B]">
              <button
                type="button"
                onClick={async () => {
                  setMoreOpen(false);
                  await signOut();
                  router.push('/login');
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج من البوابة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
