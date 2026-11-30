import React, { useEffect, useRef } from 'react';
import { AyahDisplayItem, RecitationPosition, RecitationFinding } from '../types/recitation';
import {
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  AlertTriangle,
  Lock,
  Sparkles,
  Check,
  CheckCircle2,
} from 'lucide-react';

interface Props {
  ayahs: AyahDisplayItem[];
  currentPosition: RecitationPosition | null;
  findings: RecitationFinding[];
  surahName?: string;
  isFreeRecitation?: boolean;
  isBlindMode: boolean;
  onToggleBlindMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  revealedAyahs: Set<number>;
  onRevealAyah: (ayah: number) => void;
}

export const QuranWordDisplay: React.FC<Props> = ({
  ayahs,
  currentPosition,
  findings,
  surahName,
  isFreeRecitation,
  isBlindMode,
  onToggleBlindMode,
  soundEnabled,
  onToggleSound,
  revealedAyahs,
  onRevealAyah,
}) => {
  const activeWordRef = useRef<HTMLSpanElement | null>(null);

  // Auto-scroll to active word or target ayah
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

  // Find the latest active mistake (confirmed or suspected) to show high-priority red alert
  const activeMistake = findings
    .filter((f) => f.state === 'confirmed' || f.state === 'suspected')
    .slice(-1)[0];

  const firstAyah = ayahs[0];
  const surahNumber = firstAyah?.surah;
  const showBasmalaHeader =
    surahNumber !== undefined &&
    surahNumber !== 1 &&
    surahNumber !== 9 &&
    firstAyah?.ayah === 1;

  // Current Target Ayah
  const targetAyah = currentPosition?.ayah || ayahs[0]?.ayah || 1;

  return (
    <div
      className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 sm:p-8 shadow-inner max-h-[600px] overflow-y-auto scrollbar-thin scrollbar-thumb-emerald-700/50 text-right leading-loose select-none"
      dir="rtl"
    >
      {/* Top Controls Bar: Blind Mode & Audio Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-2">
          {surahName && (
            <span className="font-semibold px-3 py-1 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/60 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              سورة {surahName}
            </span>
          )}
          <span className="text-slate-400 font-sans">
            الآية المستهدفة: <strong className="text-emerald-400 font-mono text-sm">{targetAyah}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'كتم التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${
              soundEnabled
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
            <span>{soundEnabled ? 'صوت التنبيه: مفعّل 🔔' : 'صوت التنبيه: مكتوم 🔕'}</span>
          </button>

          {/* Blind Mode Toggle */}
          <button
            type="button"
            onClick={onToggleBlindMode}
            title={isBlindMode ? 'التحويل إلى وضع إظهار النص الكامل' : 'التحويل إلى وضع التسميع الغيبي'}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${
              isBlindMode
                ? 'bg-teal-950/40 border-teal-500/40 text-teal-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            {isBlindMode ? <EyeOff className="w-3.5 h-3.5 text-teal-400" /> : <Eye className="w-3.5 h-3.5 text-slate-400" />}
            <span>{isBlindMode ? 'الوضع الغيبي 🎯' : 'إظهار النص 📖'}</span>
          </button>
        </div>
      </div>

      {/* Red Error Alert Banner (When a mistake is detected) */}
      {activeMistake && (
        <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-rose-950/90 via-rose-900/50 to-slate-950 border-2 border-rose-500/90 text-rose-100 shadow-xl shadow-rose-950/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/30 border border-rose-400 flex items-center justify-center text-rose-200 shrink-0 shadow-md mt-0.5 sm:mt-0">
              <AlertTriangle className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                  خطأ في التسميع
                </span>
                <span className="text-xs text-rose-300 font-mono font-bold">
                  سورة {activeMistake.location.surah} · الآية {activeMistake.location.ayah}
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
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md transition flex items-center gap-1.5 shrink-0 self-end sm:self-center"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>كشف الآية لتصحيحها 💡</span>
          </button>
        </div>
      )}

      {/* Decorative Basmala Header */}
      {showBasmalaHeader && (
        <div className="text-center mb-8 pb-4 border-b border-emerald-900/40">
          <h2 className="text-2xl font-serif text-emerald-300 tracking-wide font-bold">
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </h2>
        </div>
      )}

      {isFreeRecitation && ayahs.length === 0 && (
        <div className="py-16 text-center text-slate-400">
          <p className="text-base font-medium">ابدأ بالقراءة بصوت واضح من أي موضع في القرآن الكريم...</p>
          <p className="text-xs text-slate-500 mt-2">سيتعرف المساعد الذكي على السورة والآية ويظهر النص تلقائياً.</p>
        </div>
      )}

      {/* Ayahs Flow */}
      <div className="space-y-4">
        {ayahs.map((ay) => {
          const isPastAyah = ay.ayah < targetAyah;
          const isTargetAyah = ay.ayah === targetAyah;
          const isUpcomingAyah = ay.ayah > targetAyah;
          const isRevealedByButton = revealedAyahs.has(ay.ayah);

          // 1. Upcoming Ayah in Blind Mode: Completely Masked Card
          if (isBlindMode && isUpcomingAyah) {
            return (
              <div
                key={`${ay.surah}:${ay.ayah}`}
                className="py-3.5 px-4 rounded-xl border border-slate-800/80 bg-slate-900/30 flex items-center justify-between text-xs text-slate-500 select-none transition-all hover:bg-slate-900/40"
              >
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                  <span className="font-sans font-bold text-slate-400">الآية {ay.ayah}</span>
                  <span className="text-[11px] text-slate-600 font-sans">
                    (مخفية — ستظهر تلقائياً عند وصولك إليها في التلاوة 🔒)
                  </span>
                </div>
                <span className="font-serif text-slate-600 text-base font-bold">
                  ﴿{ay.ayah}﴾
                </span>
              </div>
            );
          }

          // 2. Active Target Ayah in Blind Mode
          if (isBlindMode && isTargetAyah) {
            return (
              <div
                key={`${ay.surah}:${ay.ayah}`}
                className="rounded-2xl border-2 border-emerald-500/50 bg-emerald-950/15 p-5 sm:p-6 shadow-xl transition-all"
              >
                {/* Active Ayah Header */}
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-emerald-900/40 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                    <span className="font-bold text-emerald-300">الآية الحالية ({ay.ayah})</span>
                    {isRevealedByButton && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        تم كشف الآية للمساعدة 💡
                      </span>
                    )}
                  </div>
                  <span className="text-slate-400 font-sans">
                    {currentPosition?.state === 'locked' ? 'جاري الاستماع بدقة ✨' : 'بانتظار صوتك 🎙️'}
                  </span>
                </div>

                {/* Words Flow of the Active Ayah */}
                <div className="font-serif text-2xl sm:text-3xl leading-[2.6] sm:leading-[2.8] text-justify space-x-reverse">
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

                    // If ayah is revealed by button or word is already recited: Show text
                    const showWordText = isRevealedByButton || isRecited;

                    if (!showWordText) {
                      // Word is masked in blind mode
                      return (
                        <span
                          key={`${w.surah}:${w.ayah}:${w.wordIndex}`}
                          className="inline-block mx-1.5 px-3 py-0.5 rounded-lg bg-slate-800/60 text-slate-600 font-sans text-sm select-none border border-slate-700/40"
                          title="كلمة مخفية — ستظهر عند نطقها"
                        >
                          ••••
                        </span>
                      );
                    }

                    // Word is visible
                    let badgeStyle = isRevealedByButton
                      ? 'text-amber-200/90 font-medium'
                      : 'text-emerald-100 font-medium';

                    if (isCurrentWord) {
                      badgeStyle =
                        currentPosition?.state === 'locked'
                          ? 'bg-emerald-500/25 text-emerald-200 font-bold px-1.5 py-0.5 rounded-lg ring-2 ring-emerald-400 shadow-md scale-105 inline-block transform transition-transform'
                          : 'bg-emerald-500/15 text-emerald-300 font-semibold px-1.5 py-0.5 rounded-lg ring-1 ring-emerald-400/50 animate-pulse inline-block';
                    } else if (finding) {
                      if (finding.state === 'confirmed') {
                        badgeStyle =
                          'bg-rose-500/30 text-rose-100 ring-2 ring-rose-500 underline decoration-rose-400 decoration-wavy px-1.5 py-0.5 rounded-lg animate-pulse';
                      } else if (finding.state === 'suspected') {
                        badgeStyle =
                          'bg-amber-500/20 text-amber-200 underline decoration-amber-500 decoration-dotted px-1 rounded';
                      } else if (finding.state === 'resolved') {
                        badgeStyle = 'bg-teal-500/20 text-teal-300 px-1 rounded';
                      }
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
                        className={`inline-block mx-1 transition-all duration-200 cursor-default ${badgeStyle}`}
                      >
                        {w.text}
                      </span>
                    );
                  })}

                  <span className="inline-block mx-2 text-emerald-500 text-lg sm:text-xl font-sans font-bold select-none opacity-80">
                    ﴿{ay.ayah}﴾
                  </span>
                </div>

                {/* Blind Mode Helper Action Bar */}
                {!isRevealedByButton && (
                  <div className="mt-5 pt-4 border-t border-emerald-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <p className="text-xs text-slate-400">
                      💡 اقرأ الآية من حفظك بصوت واضح، وستظهر كلماتها تلقائياً فور نطقك لها.
                    </p>
                    <button
                      type="button"
                      onClick={() => onRevealAyah(ay.ayah)}
                      className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-2 shadow-sm active:scale-95"
                    >
                      <Eye className="w-4 h-4" />
                      <span>أظهر الآية (نسيت الآية) 💡</span>
                    </button>
                  </div>
                )}
              </div>
            );
          }

          // 3. Past Completed Ayah or Normal Open Mode
          return (
            <div
              key={`${ay.surah}:${ay.ayah}`}
              className={`p-4 rounded-xl transition-all ${
                isPastAyah
                  ? 'bg-slate-900/30 border border-slate-800/60'
                  : 'bg-transparent'
              }`}
            >
              {isPastAyah && isBlindMode && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 mb-2 font-sans font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>تمت تلاوة الآية {ay.ayah} بنجاح ✅</span>
                </div>
              )}

              <div className="text-slate-100 font-serif text-2xl sm:text-3xl leading-[2.6] sm:leading-[2.8] text-justify space-x-reverse">
                {ay.words.map((w) => {
                  const isCurrent =
                    currentPosition?.surah === w.surah &&
                    currentPosition?.ayah === w.ayah &&
                    currentPosition?.word === w.wordIndex &&
                    currentPosition?.state !== 'lost';

                  const finding = getWordFinding(w.surah, w.ayah, w.wordIndex);

                  const isPastRecited =
                    currentPosition &&
                    currentPosition.state !== 'lost' &&
                    (w.ayah < currentPosition.ayah ||
                      (w.ayah === currentPosition.ayah && w.wordIndex < currentPosition.word));

                  let badgeStyle = 'text-slate-200 hover:text-emerald-300';
                  if (isCurrent) {
                    badgeStyle =
                      currentPosition?.state === 'locked'
                        ? 'bg-emerald-500/25 text-emerald-200 font-bold px-1.5 py-0.5 rounded-lg ring-2 ring-emerald-400 shadow-md scale-105 inline-block transform transition-transform'
                        : 'bg-emerald-500/15 text-emerald-300 font-semibold px-1.5 py-0.5 rounded-lg ring-1 ring-emerald-400/50 animate-pulse inline-block';
                  } else if (finding) {
                    if (finding.state === 'confirmed') {
                      badgeStyle =
                        'bg-rose-500/30 text-rose-100 ring-2 ring-rose-500 underline decoration-rose-400 decoration-wavy px-1 rounded animate-pulse';
                    } else if (finding.state === 'suspected') {
                      badgeStyle =
                        'bg-amber-500/20 text-amber-300 underline decoration-amber-500 decoration-dotted px-1 rounded';
                    } else if (finding.state === 'resolved') {
                      badgeStyle = 'bg-teal-500/20 text-teal-300 px-1 rounded';
                    }
                  } else if (isPastRecited || isPastAyah) {
                    badgeStyle = 'text-emerald-100/90 font-medium';
                  } else if (currentPosition && currentPosition.state !== 'lost') {
                    badgeStyle = 'text-slate-400/80 hover:text-slate-200';
                  }

                  return (
                    <span
                      key={`${w.surah}:${w.ayah}:${w.wordIndex}`}
                      ref={isCurrent ? activeWordRef : null}
                      title={
                        finding
                          ? `${finding.translatedLabel} (${finding.state})`
                          : `الآية ${w.ayah}، كلمة ${w.wordIndex}`
                      }
                      className={`inline-block mx-1 transition-all duration-200 cursor-default ${badgeStyle}`}
                    >
                      {w.text}
                    </span>
                  );
                })}
                {/* Ayah End Symbol */}
                <span className="inline-block mx-2 text-emerald-500 text-lg sm:text-xl font-sans font-bold select-none opacity-80">
                  ﴿{ay.ayah}﴾
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
