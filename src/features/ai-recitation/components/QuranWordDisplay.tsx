import React, { useEffect, useRef } from 'react';
import { AyahDisplayItem, RecitationPosition, RecitationFinding } from '../types/recitation';
import { toArabicDigits } from '../lib/quran-text-loader';
import { getPageForPosition } from '@/data/quranPagesData';
import { getJuzForPosition, getSurah } from '@/data/quranData';
import {
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  AlertTriangle,
  Sparkles,
  SkipForward,
  CheckCircle2,
} from 'lucide-react';

interface Props {
  ayahs: AyahDisplayItem[];
  currentPosition: RecitationPosition | null;
  activeTargetAyah?: number;
  findings: RecitationFinding[];
  surahName?: string;
  isFreeRecitation?: boolean;
  isBlindMode: boolean;
  onToggleBlindMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  revealedAyahs: Set<number>;
  onRevealAyah: (ayah: number) => void;
  onSkipToNextAyah?: () => void;
}

export const QuranWordDisplay: React.FC<Props> = ({
  ayahs,
  currentPosition,
  activeTargetAyah: propActiveTargetAyah,
  findings,
  surahName,
  isFreeRecitation,
  isBlindMode,
  onToggleBlindMode,
  soundEnabled,
  onToggleSound,
  revealedAyahs,
  onRevealAyah,
  onSkipToNextAyah,
}) => {
  const activeWordRef = useRef<HTMLSpanElement | null>(null);

  // Auto-scroll to active word
  useEffect(() => {
    if (activeWordRef.current) {
      activeWordRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }
  }, [currentPosition?.surah, currentPosition?.ayah, currentPosition?.word]);

  const getWordFinding = (surah: number, ayah: number, wordIndex: number) => {
    return findings.find(
      (f) =>
        f.location.surah === surah &&
        f.location.ayah === ayah &&
        f.location.word === wordIndex
    );
  };

  // Find the latest active mistake (confirmed or suspected)
  const activeMistake = findings
    .filter((f) => f.state === 'confirmed' || f.state === 'suspected')
    .slice(-1)[0];

  const firstAyah = ayahs[0];
  const lastAyah = ayahs[ayahs.length - 1];
  const surahNumber = firstAyah?.surah || 1;
  const surahMeta = getSurah(surahNumber);

  // Calculate Medina page and Juz
  const pageNumber = firstAyah ? getPageForPosition(firstAyah.surah, firstAyah.ayah) : 1;
  const juzNumber = firstAyah ? getJuzForPosition(firstAyah.surah, firstAyah.ayah) : 1;

  // Active target ayah: derived from parent state if provided, or currentPosition
  const activeTargetAyah =
    propActiveTargetAyah !== undefined
      ? propActiveTargetAyah
      : (currentPosition?.ayah || firstAyah?.ayah || 1);

  // Header display checks
  const showSurahHeader = firstAyah?.ayah === 1;
  const showBasmalaHeader =
    showSurahHeader &&
    surahNumber !== 1 &&
    surahNumber !== 9;

  // Progress metrics
  const totalVersesCount = ayahs.length;
  const completedVersesCount = ayahs.filter((a) => a.ayah < activeTargetAyah).length;
  const progressPercent = totalVersesCount > 0 ? Math.round((completedVersesCount / totalVersesCount) * 100) : 0;

  return (
    <div className="space-y-4" dir="rtl">
      {/* Red Mistake Alert Banner (Floating above the Mushaf) */}
      {activeMistake && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-950/95 via-rose-900/60 to-slate-950 border-2 border-rose-500 text-rose-100 shadow-2xl shadow-rose-950/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/30 border border-rose-400 flex items-center justify-center text-rose-200 shrink-0 shadow-md mt-0.5 sm:mt-0">
              <AlertTriangle className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                  تنبيه خطأ في التسميع
                </span>
                <span className="text-xs text-rose-300 font-mono font-bold">
                  سورة {surahMeta?.nameArabic} · الآية ({toArabicDigits(activeMistake.location.ayah)})
                </span>
              </div>
              <p className="text-xs text-rose-100 mt-1 font-sans">
                {activeMistake.translatedLabel} — {activeMistake.translatedExplanation}
              </p>
              {activeMistake.expected && (
                <div className="mt-1 text-xs text-slate-300 flex items-center gap-4">
                  <span>المتوقع بالقرآن: <strong className="text-emerald-300 font-serif text-sm">{activeMistake.expected}</strong></span>
                  {activeMistake.observed && (
                    <span>المسموع: <strong className="text-rose-300 font-serif text-sm">{activeMistake.observed}</strong></span>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRevealAyah(activeMistake.location.ayah)}
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md transition flex items-center gap-1.5 shrink-0 self-end sm:self-center"
          >
            <Eye className="w-4 h-4" />
            <span>كشف الآية لتصحيحها 💡</span>
          </button>
        </div>
      )}

      {/* Royal Medina Mushaf Page Layout (صفحة مصحف المدينة المنورة) */}
      <div className="relative bg-[#FCFBF7] dark:bg-[#0B1A14] text-stone-900 dark:text-stone-100 rounded-3xl border-4 border-[#C7A75B] dark:border-[#C7A75B]/60 shadow-2xl overflow-hidden select-none">
        {/* Decorative Inner Golden Double-Border */}
        <div className="absolute inset-2 border-2 border-[#C7A75B]/40 dark:border-[#C7A75B]/30 rounded-2xl pointer-events-none" />
        <div className="absolute inset-3.5 border border-[#C7A75B]/20 dark:border-[#C7A75B]/15 rounded-xl pointer-events-none" />

        {/* Top Quranic Margin Header */}
        <div className="relative z-10 px-6 sm:px-10 pt-5 pb-3 border-b border-[#C7A75B]/30 flex items-center justify-between text-xs font-serif font-bold text-stone-700 dark:text-[#E0C37B]/90">
          <span className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
            <span>سورة {surahMeta?.nameArabic || surahName || ''}</span>
            <span className="text-[10px] text-stone-400 font-sans">({surahMeta?.revelationType || 'مكية'})</span>
          </span>

          {/* Mode & Sound Toggles in Top Margin */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'كتم التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-sans font-bold transition flex items-center gap-1 ${
                soundEnabled
                  ? 'bg-[#145A45]/10 border-[#145A45]/30 text-[#145A45] dark:bg-[#E0C37B]/10 dark:border-[#E0C37B]/30 dark:text-[#E0C37B]'
                  : 'bg-stone-200/50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-500'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? 'صوت الخطأ: مفعّل 🔔' : 'مكتوم 🔕'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleBlindMode}
              title={isBlindMode ? 'إظهار المصحف كاملاً' : 'التحويل إلى وضع التسميع الغيبي'}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-sans font-bold transition flex items-center gap-1 ${
                isBlindMode
                  ? 'bg-[#C7A75B]/20 border-[#C7A75B] text-amber-900 dark:text-[#E0C37B]'
                  : 'bg-stone-200/50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              {isBlindMode ? <EyeOff className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isBlindMode ? 'التسميع الغيبي 🎯' : 'إظهار المصحف 📖'}</span>
            </button>
          </div>

          <span className="text-[#145A45] dark:text-[#E0C37B] font-bold">
            الجزء {toArabicDigits(juzNumber)}
          </span>
        </div>

        {/* Free Recitation Intro Banner if empty */}
        {isFreeRecitation && ayahs.length === 0 && (
          <div className="py-20 text-center text-stone-500 dark:text-stone-400 font-serif">
            <p className="text-xl font-bold">ابدأ بالقراءة بصوت واضح من أي موضع في القرآن الكريم...</p>
            <p className="text-xs text-stone-400 font-sans mt-2">سيتعرف المساعد الذكي على السورة والآية ويكتب النص تلقائياً في صفحة المصحف.</p>
          </div>
        )}

        {/* Traditional Medina Surah Header Frame */}
        {showSurahHeader && (
          <div className="relative z-10 mx-6 sm:mx-12 my-6 p-4 rounded-2xl bg-[#F4EEDC] dark:bg-[#142B22] border-2 border-[#C7A75B] text-center shadow-xs">
            <div className="flex items-center justify-around text-xs font-bold text-[#145A45] dark:text-[#E0C37B]">
              <span>{surahMeta?.revelationType === 'مكية' ? 'مكية' : 'مدنية'}</span>
              <span className="text-lg sm:text-2xl font-black text-stone-900 dark:text-stone-100 font-serif">
                ﴿ سورة {surahMeta?.nameArabic} ﴾
              </span>
              <span>آياتها {toArabicDigits(surahMeta?.ayahCount || 0)}</span>
            </div>

            {/* Decorative Basmala Header */}
            {showBasmalaHeader && (
              <div className="pt-3 text-center text-xl sm:text-2xl font-bold font-serif text-stone-800 dark:text-stone-200">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
              </div>
            )}
          </div>
        )}

        {/* Continuous Flowing Medina Quran Text Body (نص قرآني متصل بدون صفوف مغلقة) */}
        <div className="relative z-10 px-6 sm:px-12 py-6 min-h-[380px] text-justify leading-[2.8] sm:leading-[3.2] font-serif text-2xl sm:text-3xl space-x-reverse select-none">
          {ayahs.map((ay) => {
            const isPastAyah = ay.ayah < activeTargetAyah;
            const isTargetAyah = ay.ayah === activeTargetAyah;
            const isUpcomingAyah = ay.ayah > activeTargetAyah;
            const isRevealedByButton = revealedAyahs.has(ay.ayah);

            // Upcoming Ayah in Blind Mode:
            // Do not show closed rows or boxes! Instead, keep it unwritten in the continuous sacred text flow.
            if (isBlindMode && isUpcomingAyah) {
              return (
                <span
                  key={`${ay.surah}:${ay.ayah}`}
                  className="inline opacity-30 mx-1 select-none font-sans text-xs text-stone-400 dark:text-stone-600"
                  title={`الآية ${ay.ayah} — ستُكتب تلقائياً فور وصولك إليها`}
                >
                  <span className="inline-flex items-center justify-center text-amber-700/40 dark:text-[#E0C37B]/40 font-sans font-bold text-xs mx-1">
                    ﴿{toArabicDigits(ay.ayah)}﴾
                  </span>
                </span>
              );
            }

            // Target Ayah or Past Ayah (Written as Spoken):
            return (
              <span key={`${ay.surah}:${ay.ayah}`} className="inline">
                {ay.words.map((w) => {
                  const isRecited =
                    currentPosition &&
                    currentPosition.state !== 'lost' &&
                    (w.ayah < currentPosition.ayah ||
                      (w.ayah === currentPosition.ayah && w.wordIndex <= currentPosition.word));

                  const isCurrentWord =
                    currentPosition?.surah === w.surah &&
                    currentPosition?.ayah === w.ayah &&
                    currentPosition?.word === w.wordIndex &&
                    currentPosition?.state !== 'lost';

                  const finding = getWordFinding(w.surah, w.ayah, w.wordIndex);

                  // In Blind Mode:
                  // Only write word if it has been spoken (isRecited), past ayah, or revealed by button!
                  const isWordWritten = !isBlindMode || isPastAyah || isRevealedByButton || isRecited;

                  if (!isWordWritten) {
                    // Word has not been spoken yet:
                    // Subtle dynamic ink placeholder indicating where the word writes itself next
                    return (
                      <span
                        key={`${w.surah}:${w.ayah}:${w.wordIndex}`}
                        className="inline-block mx-1 px-1.5 text-stone-300 dark:text-stone-700 font-sans text-xs select-none"
                        title="كلمة بانتظار نطقك لتُكتب في المصحف"
                      >
                        ••
                      </span>
                    );
                  }

                  // Word is written in the Medina Mushaf:
                  let wordStyle = 'text-stone-900 dark:text-stone-100 font-bold';

                  if (isCurrentWord) {
                    wordStyle =
                      currentPosition?.state === 'locked'
                        ? 'bg-[#145A45]/20 dark:bg-[#E0C37B]/20 text-[#145A45] dark:text-[#E0C37B] px-1.5 py-0.5 rounded-lg ring-2 ring-[#145A45] dark:ring-[#E0C37B] shadow-sm scale-105 inline-block transform transition-transform'
                        : 'bg-[#145A45]/10 text-emerald-800 dark:text-emerald-300 px-1 py-0.5 rounded-md ring-1 ring-[#145A45]/40 animate-pulse inline-block';
                  } else if (finding) {
                    if (finding.state === 'confirmed') {
                      wordStyle =
                        'bg-rose-500/20 text-rose-700 dark:text-rose-400 ring-2 ring-rose-500 underline decoration-rose-500 decoration-wavy px-1 rounded-md animate-pulse';
                    } else if (finding.state === 'suspected') {
                      wordStyle =
                        'bg-amber-500/20 text-amber-700 dark:text-amber-300 underline decoration-amber-500 decoration-dotted px-1 rounded';
                    } else if (finding.state === 'resolved') {
                      wordStyle = 'bg-teal-500/20 text-teal-700 dark:text-teal-300 px-1 rounded';
                    }
                  } else if (isRevealedByButton && isTargetAyah) {
                    wordStyle = 'text-amber-800 dark:text-amber-300 font-bold';
                  } else if (isPastAyah) {
                    wordStyle = 'text-stone-900 dark:text-stone-100 font-bold';
                  }

                  return (
                    <span
                      key={`${w.surah}:${w.ayah}:${w.wordIndex}`}
                      ref={isCurrentWord ? activeWordRef : null}
                      title={
                        finding
                          ? `${finding.translatedLabel} (${finding.state})`
                          : `الآية ${w.ayah}، كلمة ${w.wordIndex}`
                      }
                      className={`inline-block mx-1 transition-all duration-150 cursor-default ${wordStyle}`}
                    >
                      {w.text}
                    </span>
                  );
                })}

                {/* Ornate Medina Verse Number Rosette ﴿١﴾ */}
                {(isPastAyah || isRevealedByButton || !isBlindMode || (isTargetAyah && currentPosition && currentPosition.word >= ay.words.length)) && (
                  <span
                    className="inline-flex items-center justify-center text-amber-700 dark:text-[#E0C37B] font-sans font-bold text-base sm:text-lg mx-1.5 select-none"
                    title={`نهاية الآية ${ay.ayah}`}
                  >
                    ﴿{toArabicDigits(ay.ayah)}﴾
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {/* Interactive Helper & Controls Bar (Below Mushaf text) */}
        {isBlindMode && (
          <div className="relative z-10 px-6 sm:px-12 py-3.5 bg-[#F4EEDC]/80 dark:bg-[#142B22]/80 border-t border-[#C7A75B]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
              <span className="font-bold text-[#145A45] dark:text-[#E0C37B] font-sans">
                الآية الحالية المطلوب تسميعها: ({toArabicDigits(activeTargetAyah)})
              </span>
              {revealedAyahs.has(activeTargetAyah) && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                  كُشفت للمساعدة 💡
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Reveal Ayah Button */}
              {!revealedAyahs.has(activeTargetAyah) && (
                <button
                  type="button"
                  onClick={() => onRevealAyah(activeTargetAyah)}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 text-xs font-sans"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>أظهر الآية (نسيت الآية) 💡</span>
                </button>
              )}

              {/* Skip to Next Ayah Button */}
              {onSkipToNextAyah && (
                <button
                  type="button"
                  onClick={onSkipToNextAyah}
                  className="px-3 py-1.5 rounded-xl bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 font-bold transition flex items-center gap-1 text-xs font-sans"
                >
                  <span>تخطي للآية التالية</span>
                  <SkipForward className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom Medina Quran Page Footer */}
        <div className="relative z-10 px-6 sm:px-10 py-3.5 border-t border-[#C7A75B]/30 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 font-sans">
          <span className="text-[11px]">
            مصحف المدينة المنورة — برواية حفص عن عاصم
          </span>

          {/* Verses Completed Progress Indicator */}
          <div className="hidden sm:flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-sans text-[11px]">
              تسميع: <strong className="text-[#145A45] dark:text-[#E0C37B]">{toArabicDigits(completedVersesCount)}</strong> من {toArabicDigits(totalVersesCount)} آية ({toArabicDigits(progressPercent)}%)
            </span>
          </div>

          <span className="font-bold text-stone-800 dark:text-stone-200 bg-[#F4EEDC] dark:bg-[#142B22] px-3 py-1 rounded-full border border-[#C7A75B]/40 text-xs">
            صفحة {toArabicDigits(pageNumber)}
          </span>
        </div>
      </div>
    </div>
  );
};
