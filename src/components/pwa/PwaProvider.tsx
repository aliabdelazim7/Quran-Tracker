'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { WifiOff, Wifi, RefreshCw, X } from 'lucide-react';

interface PwaContextType {
  isOnline: boolean;
  hasUpdate: boolean;
  isStandalone: boolean;
  updateServiceWorker: () => void;
  swRegistration: ServiceWorkerRegistration | null;
}

const PwaContext = createContext<PwaContextType>({
  isOnline: true,
  hasUpdate: false,
  isStandalone: false,
  updateServiceWorker: () => {},
  swRegistration: null,
});

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [showOnlineToast, setShowOnlineToast] = useState(false);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);

  // Check initial online status and standalone mode
  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);

    // Detect standalone display mode (PWA installed)
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(isStandaloneMode);

    const handleOnline = () => {
      setIsOnline(true);
      setShowOnlineToast(true);
      const timer = setTimeout(() => setShowOnlineToast(false), 4000);
      return () => clearTimeout(timer);
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Register Service Worker
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    // Only register service worker in HTTPS or localhost environments
    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.local');

    if (window.location.protocol !== 'https:' && !isLocalhost) {
      return;
    }

    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        setSwRegistration(reg);

        // Check if a new service worker is waiting
        if (reg.waiting) {
          setHasUpdate(true);
        }

        // Listen for new service worker installation
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setHasUpdate(true);
              }
            });
          }
        });
      })
      .catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });

    // Listen for controllerchange to reload page when new SW takes control
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }, []);

  const updateServiceWorker = useCallback(() => {
    if (swRegistration && swRegistration.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  }, [swRegistration]);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        hasUpdate,
        isStandalone,
        updateServiceWorker,
        swRegistration,
      }}
    >
      {children}

      {/* 1. Offline Mode Indicator Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 bg-[#1B4332] text-white p-3.5 rounded-xl shadow-2xl border border-[#D4AF37] flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300"
          dir="rtl"
        >
          <div className="w-9 h-9 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
            <WifiOff className="w-5 h-5" />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-bold text-[#F4E7BE]">وضع القراءة دون اتصال</p>
            <p className="text-xs text-emerald-100/80">يمكنك مواصلة القراءة، وسيتم مزامنة التقدم لاحقاً.</p>
          </div>
        </div>
      )}

      {/* 2. Connection Restored Toast */}
      {showOnlineToast && isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 bg-[#1B4332] text-white p-3.5 rounded-xl shadow-2xl border border-emerald-400 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300"
          dir="rtl"
        >
          <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5" />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-bold text-emerald-200">تمت استعادة الاتصال</p>
            <p className="text-xs text-emerald-100/80">أنت الآن متصل بالإنترنت ومزامنة السحابة نشطة.</p>
          </div>
          <button
            onClick={() => setShowOnlineToast(false)}
            className="text-emerald-300 hover:text-white p-1 rounded-md"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. New Application Version Update Prompt */}
      {hasUpdate && !dismissedUpdate && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 bg-[#1B4332] text-white p-4 rounded-xl shadow-2xl border-2 border-[#D4AF37] flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300"
          dir="rtl"
        >
          <div className="w-10 h-10 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center shrink-0">
            <RefreshCw className="w-5 h-5 animate-spin" />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-bold text-[#F4E7BE]">يتوفر إصدار جديد</p>
            <p className="text-xs text-emerald-100/80">تحديث أخير لتحسين الأداء والميزات القرآنية.</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={updateServiceWorker}
              className="px-3 py-1.5 bg-[#D4AF37] hover:bg-[#c49f27] text-[#1B4332] text-xs font-bold rounded-lg transition-colors shadow-sm"
            >
              تحديث
            </button>
            <button
              onClick={() => setDismissedUpdate(true)}
              className="p-1.5 text-emerald-300 hover:text-white rounded-lg transition-colors"
              aria-label="تجاهل التحديث مؤقتاً"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  return useContext(PwaContext);
}
