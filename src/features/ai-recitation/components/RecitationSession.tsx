import React, { useEffect, useState, useRef } from 'react';
import {
  RecitationMode,
  DeclaredPassageConfig,
  RecitationPosition,
  RecitationFinding,
  AyahDisplayItem,
  TrackerState,
} from '../types/recitation';
import { loadPassageText } from '../lib/quran-text-loader';
import {
  playRecitationErrorSound,
  playRecitationSuccessChime,
  playRecitationHintSound,
} from '../lib/recitation-sound';
import { SURAHS } from '@/data/quranData';
import { QuranWordDisplay } from './QuranWordDisplay';
import { RecitationProgress } from './RecitationProgress';
import { RecitationFindings } from './RecitationFindings';

interface Props {
  mode: RecitationMode;
  passageConfig: DeclaredPassageConfig | null;
  currentPosition: RecitationPosition | null;
  confirmedFindings: RecitationFinding[];
  suspectedFindings: RecitationFinding[];
  resolvedFindings: RecitationFinding[];
  elapsedSeconds: number;
  wordsCount: number;
  audioLevel: number;
  onFinish: () => void;
  onCancel: () => void;
  onAdvanceAyah?: (target?: number) => void;
}

export const RecitationSession: React.FC<Props> = ({
  mode,
  passageConfig,
  currentPosition,
  confirmedFindings,
  suspectedFindings,
  resolvedFindings,
  elapsedSeconds,
  wordsCount,
  audioLevel,
  onFinish,
  onCancel,
  onAdvanceAyah,
}) => {
  const [ayahs, setAyahs] = useState<AyahDisplayItem[]>([]);
  const [isLoadingPassage, setIsLoadingPassage] = useState(false);

  // Blind recitation mode and sound settings
  const [isBlindMode, setIsBlindMode] = useState<boolean>(
    passageConfig?.isBlindMode !== undefined ? passageConfig.isBlindMode : true
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [revealedAyahs, setRevealedAyahs] = useState<Set<number>>(new Set());
  const [currentAyahTarget, setCurrentAyahTarget] = useState<number>(passageConfig?.fromAyah || 1);

  // Sync currentAyahTarget with natural consecutive position progression from audio tracking
  useEffect(() => {
    if (currentPosition?.ayah && currentPosition.ayah > currentAyahTarget) {
      setCurrentAyahTarget(currentPosition.ayah);
    }
  }, [currentPosition?.ayah, currentAyahTarget]);

  // Refs for tracking finding counts to trigger audio feedback
  const prevFindingsCountRef = useRef(0);
  const prevResolvedCountRef = useRef(0);

  // Play error sound when a new mistake is detected
  useEffect(() => {
    const currentMistakesCount = confirmedFindings.length + suspectedFindings.length;
    if (currentMistakesCount > prevFindingsCountRef.current) {
      if (soundEnabled) {
        playRecitationErrorSound();
      }
    }
    prevFindingsCountRef.current = currentMistakesCount;
  }, [confirmedFindings.length, suspectedFindings.length, soundEnabled]);

  // Play success chime when student self-corrects a mistake
  useEffect(() => {
    if (resolvedFindings.length > prevResolvedCountRef.current) {
      if (soundEnabled) {
        playRecitationSuccessChime();
      }
    }
    prevResolvedCountRef.current = resolvedFindings.length;
  }, [resolvedFindings.length, soundEnabled]);

  const handleRevealAyah = (ayahNum: number) => {
    setRevealedAyahs((prev) => new Set(prev).add(ayahNum));
    if (soundEnabled) {
      playRecitationHintSound();
    }
  };

  const handleSkipToNextAyah = () => {
    const maxAyah = passageConfig?.toAyah || (ayahs[ayahs.length - 1] ? ayahs[ayahs.length - 1].ayah : 7);
    const nextAyah = currentAyahTarget + 1;
    if (nextAyah <= maxAyah) {
      setCurrentAyahTarget(nextAyah);
      if (onAdvanceAyah) {
        onAdvanceAyah(nextAyah);
      }
      if (soundEnabled) {
        playRecitationHintSound();
      }
    }
  };

  // 1. Memorization mode: Load fixed passage once on session start
  useEffect(() => {
    let active = true;
    if (mode === 'memorization' && passageConfig) {
      setIsLoadingPassage(true);
      loadPassageText(
        passageConfig.surah,
        passageConfig.fromAyah,
        passageConfig.toAyah
      )
        .then((items) => {
          if (active) setAyahs(items);
        })
        .catch((e) => {
          console.error('Failed to load passage text:', e);
        })
        .finally(() => {
          if (active) setIsLoadingPassage(false);
        });
    }
    return () => {
      active = false;
    };
  }, [mode, passageConfig?.surah, passageConfig?.fromAyah, passageConfig?.toAyah]);

  // 2. Free recitation mode: Dynamically load surrounding window when new surah/ayah detected
  const currentSurah = currentPosition?.surah;
  const currentAyah = currentPosition?.ayah;

  useEffect(() => {
    let active = true;
    if (mode === 'free' && currentSurah && currentAyah) {
      const alreadyLoaded = ayahs.some((a) => a.surah === currentSurah && a.ayah === currentAyah);
      if (!alreadyLoaded || ayahs.length === 0) {
        loadPassageText(
          currentSurah,
          Math.max(1, currentAyah - 2),
          currentAyah + 4
        )
          .then((items) => {
            if (active && items.length > 0) setAyahs(items);
          })
          .catch((e) => {
            console.error('Failed to load dynamic free recitation text:', e);
          });
      }
    }
    return () => {
      active = false;
    };
  }, [mode, currentSurah, currentAyah, ayahs]);

  const surahNum = passageConfig?.surah || currentPosition?.surah;
  const surahMeta = surahNum ? SURAHS.find((s) => s.number === surahNum) : null;

  return (
    <div className="space-y-6 max-w-5xl mx-auto" dir="rtl">
      {/* Live Header & Audio Controls */}
      <RecitationProgress
        trackerState={currentPosition?.state || 'acquiring'}
        elapsedSeconds={elapsedSeconds}
        wordsCount={wordsCount}
        audioLevel={audioLevel}
        onFinish={onFinish}
        onCancel={onCancel}
      />

      {/* Main Quran Word Flow Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {isLoadingPassage ? (
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-16 text-center text-slate-400">
              <span className="animate-pulse">جاري تحميل النص القرآني المعتمد...</span>
            </div>
          ) : (
            <QuranWordDisplay
              ayahs={ayahs}
              currentPosition={currentPosition}
              activeTargetAyah={currentAyahTarget}
              findings={[...confirmedFindings, ...suspectedFindings, ...resolvedFindings]}
              surahName={surahMeta?.nameArabic}
              isFreeRecitation={mode === 'free'}
              isBlindMode={isBlindMode}
              onToggleBlindMode={() => setIsBlindMode((prev) => !prev)}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((prev) => !prev)}
              revealedAyahs={revealedAyahs}
              onRevealAyah={handleRevealAyah}
              onSkipToNextAyah={handleSkipToNextAyah}
            />
          )}

          {/* Quick Guidance Footer */}
          <div className="bg-slate-900/50 border border-slate-800/60 rounded-xl p-3 text-xs text-slate-400 flex items-center justify-between">
            <span>💡 اقرأ بهدوء وترتيل ليتابع النظام تلاوتك بدقة.</span>
            <span className="text-emerald-400 font-mono">
              {currentPosition ? `الآية ${currentPosition.ayah}، كلمة ${currentPosition.word}` : 'بانتظار صوتك'}
            </span>
          </div>
        </div>

        {/* Live Findings Sidebar */}
        <div className="lg:col-span-1">
          <RecitationFindings
            confirmedFindings={confirmedFindings}
            suspectedFindings={suspectedFindings}
            resolvedFindings={resolvedFindings}
          />
        </div>
      </div>
    </div>
  );
};
