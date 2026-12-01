'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Download, X, Share2, PlusSquare, Sparkles, Smartphone, CheckCircle2 } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPromptModal() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check if already in standalone PWA mode
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        document.referrer.includes('android-app://');
      return isStandaloneMode;
    };

    if (checkStandalone()) {
      setIsInstalled(true);
      return;
    }

    // Detect iOS
    const ua = window.navigator.userAgent;
    const isIosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIos(isIosDevice);

    // Check if dismissed recently (within 7 days)
    const dismissedAt = localStorage.getItem('quran_pwa_prompt_dismissed');
    if (dismissedAt) {
      const elapsedDays = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
      if (elapsedDays < 7) {
        return;
      }
    }

    // Android & Chromium desktop install prompt listener
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Show prompt after brief delay for smooth page entrance
      setTimeout(() => setShowPrompt(true), 1500);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // For iOS users, show helpful install sheet after brief delay
    let iosTimer: NodeJS.Timeout | null = null;
    if (isIosDevice) {
      iosTimer = setTimeout(() => {
        setShowPrompt(true);
      }, 2500);
    }

    // Listen for app installed event
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setShowPrompt(false);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setShowPrompt(false);
          setIsInstalled(true);
        }
      } catch (err) {
        console.warn('PWA install prompt error:', err);
      } finally {
        setDeferredPrompt(null);
      }
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('quran_pwa_prompt_dismissed', Date.now().toString());
    }
  };

  if (isInstalled || !showPrompt) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تثبيت تطبيق رحلتي مع القرآن"
      className="fixed bottom-4 left-4 right-4 z-50 max-w-md mx-auto sm:right-6 sm:left-auto animate-in fade-in slide-in-from-bottom-5 duration-300"
      dir="rtl"
    >
      <div className="bg-gradient-to-b from-[#1B4332] to-[#081C15] border border-[#D4AF37]/50 rounded-3xl p-5 shadow-2xl text-white backdrop-blur-md relative overflow-hidden">
        {/* Decorative Gold Glow Header Accent */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />

        {/* Dismiss Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-3.5 left-3.5 w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 text-stone-300 hover:text-white flex items-center justify-center transition-colors"
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4 pr-1">
          {/* Branded Quran Master Icon */}
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] p-0.5 border border-[#D4AF37]/40 shadow-lg shrink-0 overflow-hidden flex items-center justify-center">
            <Image
              src="/icons/icon-192.png"
              alt="شعار رحلتي مع القرآن"
              width={56}
              height={56}
              className="w-full h-full object-cover rounded-[14px]"
            />
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-[#D4AF37] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>تطبيق الويب التقدمي (PWA)</span>
            </div>
            <h3 className="text-base font-bold text-[#FBF9F5]">
              تثبيت &ldquo;رحلتي مع القرآن&rdquo;
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              ثبّت التطبيق على شاشة هاتفك لتصل لمحفوظك وأورادك بسرعة وتسميع بدون إنترنت.
            </p>
          </div>
        </div>

        {/* Platform-Specific Install Instructions */}
        {isIos ? (
          <div className="mt-4 pt-3 border-t border-white/10 space-y-2 text-xs text-stone-200 bg-black/25 rounded-2xl p-3">
            <p className="font-bold text-[#D4AF37] flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" />
              <span>طريقة التثبيت على أجهزة iPhone و iPad:</span>
            </p>
            <ol className="space-y-1.5 list-decimal list-inside pr-1 text-[11px] leading-relaxed text-stone-300">
              <li>
                اضغط على زر المشاركة{' '}
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-white/20 text-[#D4AF37] font-mono text-[10px]">
                  <Share2 className="w-3 h-3 inline ml-1" /> مشاركة
                </span>{' '}
                في شريط المتصفح السفلي.
              </li>
              <li>
                مرر للأسفل واختر{' '}
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-white/20 text-[#D4AF37] font-semibold text-[10px]">
                  <PlusSquare className="w-3 h-3 inline ml-1" /> إضافة إلى الشاشة الرئيسية
                </span>
                .
              </li>
              <li>اضغط &ldquo;إضافة&rdquo; في الزاوية العلوية لتثبيت التطبيق.</li>
            </ol>
            <div className="pt-2 flex justify-end">
              <button
                onClick={handleDismiss}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-stone-300 font-semibold transition-colors"
              >
                فهمت ذلك
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>مساحة خفيفة • بدون متجر تطبيقات</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleDismiss}
                className="px-3 py-2 rounded-xl text-xs text-stone-400 hover:text-stone-200 transition-colors"
              >
                لاحقاً
              </button>

              <button
                onClick={handleInstallClick}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] hover:from-[#E5C158] hover:to-[#D4AF37] text-[#081C15] font-bold text-xs flex items-center gap-1.5 shadow-md shadow-[#D4AF37]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                <span>تثبيت الآن</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
