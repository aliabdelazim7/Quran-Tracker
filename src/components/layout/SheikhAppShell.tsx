'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { SheikhSidebar } from './SheikhSidebar';
import { AppHeader } from './AppHeader';
import { MobileBottomNav } from '@/components/navigation/MobileBottomNav';
import { isAllowedRoute } from '@/lib/authorization/guards';

interface SheikhAppShellProps {
  children: React.ReactNode;
}

export const SheikhAppShell: React.FC<SheikhAppShellProps> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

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
      <div className="flex-1 flex flex-col min-w-0 lg:mr-64 pb-24 lg:pb-8">
        <AppHeader />
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation for Sheikh */}
      <MobileBottomNav role="sheikh" />
    </div>
  );
};
