'use client';

import React, { useState, useEffect } from 'react';
import { getPageMeta, getPageForPosition, QURAN_PAGES, QuranPageMeta } from '@/data/quranPagesData';
import { getSurah, getJuzForPosition } from '@/data/quranData';
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Volume2,
  Sparkles,
  Bookmark,
  Share2,
} from 'lucide-react';

interface Props {
  pageNumber: number;
  onPageChange?: (newPage: number) => void;
  highlightRange?: { startSurah: number; startAyah: number; endSurah: number; endAyah: number };
  onAyahClick?: (surah: number, ayah: number) => void;
  showControls?: boolean;
  className?: string;
}

interface PageVerse {
  surah: number;
  ayah: number;
  text: string;
}

function toArabicDigits(num: number): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return num
    .toString()
    .split('')
    .map((d) => arabicDigits[parseInt(d, 10)] || d)
    .join('');
}

export const MedinaMushafPage: React.FC<Props> = ({
  pageNumber,
  onPageChange,
  highlightRange,
  onAyahClick,
  showControls = true,
  className = '',
}) => {
  const [verses, setVerses] = useState<PageVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSurahHeader, setActiveSurahHeader] = useState<string>('');

  const meta: QuranPageMeta = getPageMeta(pageNumber);
  const surahMeta = getSurah(meta.startSurah);
  const endSurahMeta = getSurah(meta.endSurah);
  const juzNumber = getJuzForPosition(meta.startSurah, meta.startAyah);

  // Fetch all verses appearing on this Medina page
  useEffect(() => {
    let cancelled = false;

    async function loadPageVerses() {
      setLoading(true);
      try {
        const collected: PageVerse[] = [];

        if (meta.startSurah === meta.endSurah) {
          // Single surah on this page
          const res = await fetch(
            `/api/quran/passage?surah=${meta.startSurah}&from=${meta.startAyah}&to=${meta.endAyah}`
          );
          if (res.ok) {
            const data = await res.json();
            collected.push(...(data.ayahs || []));
          }
        } else {
          // Page spans across 2 or more surahs
          for (let s = meta.startSurah; s <= meta.endSurah; s++) {
            const currentSurahMeta = getSurah(s);
            const from = s === meta.startSurah ? meta.startAyah : 1;
            const to = s === meta.endSurah ? meta.endAyah : currentSurahMeta?.ayahCount || 10;

            const res = await fetch(`/api/quran/passage?surah=${s}&from=${from}&to=${to}`);
            if (res.ok) {
              const data = await res.json();
              collected.push(...(data.ayahs || []));
            }
          }
        }

        if (!cancelled) {
          setVerses(collected);
        }
      } catch (err) {
        console.warn('Failed to load page verses:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPageVerses();
    return () => {
      cancelled = true;
    };
  }, [pageNumber, meta.startSurah, meta.startAyah, meta.endSurah, meta.endAyah]);

  const isHighlighted = (surah: number, ayah: number) => {
    if (!highlightRange) return false;
    const afterStart =
      surah > highlightRange.startSurah ||
      (surah === highlightRange.startSurah && ayah >= highlightRange.startAyah);
    const beforeEnd =
      surah < highlightRange.endSurah ||
      (surah === highlightRange.endSurah && ayah <= highlightRange.endAyah);
    return afterStart && beforeEnd;
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Authentic Medina Quran Page Sheet */}
      <div className="relative bg-[#FCFBF7] dark:bg-[#0D1E17] text-stone-900 dark:text-stone-100 rounded-3xl border-2 sm:border-4 border-[#C7A75B]/60 dark:border-[#C7A75B]/40 shadow-xl overflow-hidden select-none">
        {/* Decorative Inner Golden Border */}
        <div className="absolute inset-1 sm:inset-1.5 border border-[#C7A75B]/40 dark:border-[#C7A75B]/30 rounded-2xl pointer-events-none" />

        {/* Top Quranic Margin Header */}
        <div className="relative z-10 px-4 sm:px-8 pt-4 sm:pt-6 pb-2.5 sm:pb-3 border-b border-[#C7A75B]/30 flex items-center justify-between text-xs font-serif font-bold text-stone-700 dark:text-stone-300">
          <span className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
            <span>سورة {surahMeta?.nameArabic || ''}</span>
            {meta.startSurah !== meta.endSurah && <span> - {endSurahMeta?.nameArabic || ''}</span>}
          </span>

          <span className="text-[#145A45] dark:text-[#E0C37B] font-bold">
            الجزء {toArabicDigits(juzNumber)}
          </span>
        </div>

        {/* Page Main Quranic Text Body */}
        <div className="relative z-10 px-4 sm:px-10 py-6 sm:py-8 min-h-[460px] sm:min-h-[520px] text-justify leading-[2.4] sm:leading-[2.8] font-quran text-lg sm:text-2xl select-text">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 sm:py-28 text-stone-400 text-xs gap-3">
              <div className="w-8 h-8 border-2 border-[#145A45] border-t-transparent rounded-full animate-spin" />
              <span>جارٍ تحميل صفحة مصحف المدينة...</span>
            </div>
          ) : verses.length === 0 ? (
            <div className="py-24 text-center text-stone-400 text-sm">
              تعذر جلب نص الصفحة. يرجى التحقق من الاتصال.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Group verses by surah to display Surah headers if starting on this page */}
              {Array.from(new Set(verses.map((v) => v.surah))).map((sNumber) => {
                const sMeta = getSurah(sNumber);
                const surahVerses = verses.filter((v) => v.surah === sNumber);
                const isStartOfSurah = surahVerses.some((v) => v.ayah === 1);

                return (
                  <div key={sNumber} className="space-y-4">
                    {/* Decorative Surah Header Frame if Surah starts on this page */}
                    {isStartOfSurah && (
                      <div className="my-4 sm:my-6 p-2.5 sm:p-3 rounded-2xl bg-[#F4EEDC] dark:bg-[#142B22] border-2 border-[#C7A75B] text-center shadow-xs select-none">
                        <div className="flex items-center justify-around text-xs font-bold text-[#145A45] dark:text-[#E0C37B]">
                          <span>{sMeta?.revelationType === 'مكية' ? 'مكية' : 'مدنية'}</span>
                          <span className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100">
                            ﴿ سورة {sMeta?.nameArabic} ﴾
                          </span>
                          <span>آياتها {toArabicDigits(sMeta?.ayahCount || 0)}</span>
                        </div>

                        {/* Basmala Header (except Surah 9 At-Tawbah and Surah 1 Al-Fatihah) */}
                        {sNumber !== 1 && sNumber !== 9 && (
                          <div className="pt-2 text-center text-lg sm:text-xl font-bold text-stone-800 dark:text-stone-200">
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                          </div>
                        )}
                      </div>
                    )}

                    {/* Verses Flow for this Surah */}
                    <div className="inline">
                      {surahVerses.map((v) => {
                        const highlighted = isHighlighted(v.surah, v.ayah);

                        return (
                          <span
                            key={`${v.surah}:${v.ayah}`}
                            onClick={() => onAyahClick && onAyahClick(v.surah, v.ayah)}
                            className={`inline cursor-pointer transition-colors rounded-sm px-0.5 ${
                              highlighted
                                ? 'bg-amber-100/80 dark:bg-amber-950/40 text-stone-950 dark:text-stone-50 font-semibold'
                                : 'hover:text-[#145A45] dark:hover:text-[#E0C37B]'
                            }`}
                            title={`سورة ${sMeta?.nameArabic} - الآية ${v.ayah}`}
                          >
                            <span>{v.text}</span>
                            {/* Traditional Ornate Verse Separator */}
                            <span className="inline-flex items-center justify-center text-amber-700 dark:text-[#E0C37B] font-sans font-bold text-xs mx-1 text-nowrap select-none">
                              ﴿{toArabicDigits(v.ayah)}﴾
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Medina Quran Page Footer */}
        <div className="relative z-10 px-4 sm:px-8 py-3 sm:py-3.5 border-t border-[#C7A75B]/30 flex items-center justify-between text-xs text-stone-500 font-sans">
          <span className="text-[10px] sm:text-[11px] text-stone-400 truncate max-w-[190px] sm:max-w-none">
            مصحف المدينة المنورة — برواية حفص عن عاصم
          </span>

          <span className="font-bold text-stone-800 dark:text-stone-200 bg-[#F4EEDC] dark:bg-[#142B22] px-2.5 sm:px-3 py-1 rounded-full border border-[#C7A75B]/40 text-xs shrink-0">
            صفحة {toArabicDigits(pageNumber)}
          </span>
        </div>
      </div>

      {/* Navigation Controls Bar */}
      {showControls && onPageChange && (
        <div className="flex items-center justify-between p-2.5 sm:p-3.5 rounded-2xl bg-white dark:bg-[#122820] border border-[#E2DFD6] dark:border-[#24483B] text-xs gap-2">
          {/* Next Page in Quran Reading (Move Left in RTL) */}
          <button
            disabled={pageNumber <= 1}
            onClick={() => onPageChange(pageNumber - 1)}
            aria-label="الانتقال إلى الصفحة السابقة"
            className="px-2.5 sm:px-4 py-2 min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-[#18362B] text-stone-700 dark:text-stone-300 disabled:opacity-30 font-bold flex items-center gap-1 sm:gap-1.5 transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
            <span className="hidden sm:inline">الصفحة السابقة</span>
            <span className="sm:hidden">السابقة</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-stone-500 text-[11px] hidden sm:inline">انتقال:</span>
            <input
              type="number"
              min={1}
              max={604}
              value={pageNumber}
              aria-label="رقم صفحة المصحف"
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (val >= 1 && val <= 604) onPageChange(val);
              }}
              className="w-14 sm:w-16 px-1.5 py-1.5 min-h-[40px] rounded-lg border border-stone-200 dark:border-stone-700 text-center font-bold text-xs bg-[#F8F7F2] dark:bg-[#0E201A]"
            />
            <span className="text-stone-400 text-[11px]">/ 604</span>
          </div>

          <button
            disabled={pageNumber >= 604}
            onClick={() => onPageChange(pageNumber + 1)}
            aria-label="الانتقال إلى الصفحة التالية"
            className="px-2.5 sm:px-4 py-2 min-h-[44px] rounded-xl bg-[#145A45] hover:bg-[#1a6e54] text-white disabled:opacity-30 font-bold flex items-center gap-1 sm:gap-1.5 transition-colors shadow-xs shrink-0"
          >
            <span className="hidden sm:inline">الصفحة التالية</span>
            <span className="sm:hidden">التالية</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
