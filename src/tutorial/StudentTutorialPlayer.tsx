import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  PLAYBACK_SPEEDS,
  TUTORIAL_SCENES,
  type PlaybackSpeed,
} from './tutorialData';
import { saveTutorialProgress } from './tutorialStorage';
import { TutorialSceneRenderer } from './TutorialScenes';
import { useArabicVoiceover } from './useArabicVoiceover';

interface StudentTutorialPlayerProps {
  autoPlay?: boolean;
  onComplete?: () => void;
  onSkip?: () => void;
  onStartSystem?: () => void;
  compactHeader?: boolean;
}

export function StudentTutorialPlayer({
  autoPlay = true,
  onComplete,
  onSkip,
  onStartSystem,
  compactHeader = false,
}: StudentTutorialPlayerProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [sceneProgress, setSceneProgress] = useState(0); // 0..1
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [sceneRunKey, setSceneRunKey] = useState(0);
  const completedEmittedRef = useRef(false);

  const currentScene = TUTORIAL_SCENES[sceneIndex] || TUTORIAL_SCENES[0];
  const isLastScene = sceneIndex === TUTORIAL_SCENES.length - 1;

  // Determine active synchronized caption beat
  const currentBeat = useMemo(() => {
    let matched = currentScene.beats[0];
    for (const beat of currentScene.beats) {
      if (sceneProgress >= beat.atProgress) {
        matched = beat;
      }
    }
    return matched;
  }, [currentScene, sceneProgress]);

  const { supported: ttsSupported, speaking } = useArabicVoiceover({
    text: currentScene.voiceover,
    sceneKey: `${currentScene.id}-${sceneRunKey}`,
    isPlaying,
    enabled: audioEnabled,
    playbackRate: playbackSpeed,
  });

  // Playback timer loop
  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const deltaMs = Math.min(120, Math.max(0, now - lastTs));
      lastTs = now;

      setSceneProgress((prev) => {
        const increment = (deltaMs * playbackSpeed) / currentScene.durationMs;
        const next = prev + increment;

        if (next >= 1) {
          if (sceneIndex < TUTORIAL_SCENES.length - 1) {
            const nextIdx = sceneIndex + 1;
            setSceneIndex(nextIdx);
            saveTutorialProgress({ lastScene: nextIdx });
            return 0;
          }
          // Reached end of final scene
          setIsPlaying(false);
          if (!completedEmittedRef.current) {
            completedEmittedRef.current = true;
            saveTutorialProgress({ completed: true, lastScene: sceneIndex });
            onComplete?.();
          }
          return 1;
        }
        return next;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, currentScene.durationMs, sceneIndex, onComplete]);

  const goToScene = useCallback((index: number, shouldPlay = true) => {
    const clamped = Math.max(0, Math.min(TUTORIAL_SCENES.length - 1, index));
    setSceneIndex(clamped);
    setSceneProgress(0);
    setSceneRunKey((k) => k + 1);
    setIsPlaying(shouldPlay);
    completedEmittedRef.current = false;
    saveTutorialProgress({ lastScene: clamped });
  }, []);

  const handleRestartCurrentScene = () => {
    setSceneProgress(0);
    setSceneRunKey((k) => k + 1);
    setIsPlaying(true);
  };

  const handleReplayAll = () => {
    completedEmittedRef.current = false;
    goToScene(0, true);
  };

  const handleSkip = () => {
    setIsPlaying(false);
    saveTutorialProgress({ skipped: true, lastScene: sceneIndex });
    onSkip?.();
  };

  const handleStartSystemAction = () => {
    setIsPlaying(false);
    saveTutorialProgress({ completed: true, lastScene: TUTORIAL_SCENES.length - 1 });
    onStartSystem?.();
  };

  const totalProgressPercent =
    ((sceneIndex + sceneProgress) / TUTORIAL_SCENES.length) * 100;

  return (
    <div
      dir="rtl"
      className="rounded-2xl border-2 border-[#EAB308]/55 dark:border-[#C9971C]/45 bg-white dark:bg-[#111D17] shadow-xl overflow-hidden flex flex-col"
    >
      {/* Top Cinema Stage Header */}
      <div className="bg-gradient-to-l from-[#0D4A2E] via-[#125B39] to-[#0A3822] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center justify-center rounded-lg bg-[#FACC15] px-2.5 py-1 text-xs font-mono-num font-extrabold text-[#0D4A2E] shrink-0">
            {sceneIndex + 1} / {TUTORIAL_SCENES.length}
          </span>
          <div className="min-w-0">
            <h2
              className={`font-display font-extrabold truncate text-[#FEF08A] ${
                compactHeader ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              }`}
            >
              {currentScene.title}
            </h2>
            <p className="text-[11px] sm:text-xs text-white/85 truncate">
              {currentScene.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAudioEnabled((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={ttsSupported ? 'تشغيل أو إيقاف التعليق الصوتي' : 'المتصفح يعرض النص التوضيحي المتزامن'}
          >
            {audioEnabled ? (
              <Volume2 className={`h-4 w-4 ${speaking ? 'text-[#FACC15]' : 'text-white'}`} />
            ) : (
              <VolumeX className="h-4 w-4 text-white/75" />
            )}
            <span className="hidden sm:inline">{audioEnabled ? 'الصوت مفعل' : 'صامت'}</span>
          </button>

          {onSkip && (
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-lg border border-white/25 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>تخطي</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Motion Graphics Stage */}
      <div className="relative bg-gradient-to-b from-[#FAF8F2] to-[#F2EFE6]/70 dark:from-[#0B1310] dark:to-[#0F1B15] min-h-[380px] sm:min-h-[430px] lg:min-h-[460px] flex flex-col justify-between overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${currentScene.id}-${sceneRunKey}`}
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 18 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 flex flex-col"
          >
            <TutorialSceneRenderer
              sceneId={currentScene.id}
              progress={sceneProgress}
              onStartSystem={handleStartSystemAction}
              onReplayAll={handleReplayAll}
            />
          </motion.div>
        </AnimatePresence>

        {/* Synchronized Arabic Narration Subtitle Bar */}
        <div className="px-4 sm:px-6 pb-3 pt-1">
          <div className="mx-auto max-w-3xl rounded-xl bg-[#0D4A2E]/95 dark:bg-[#11261B]/95 border border-[#EAB308]/50 px-4 py-2.5 text-center shadow-md">
            <p className="text-xs sm:text-sm font-semibold text-[#FEF08A] leading-relaxed">
              {currentBeat?.caption}
            </p>
          </div>
        </div>
      </div>

      {/* Timeline Scrubber + Chapters */}
      <div className="border-t border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0D1712] px-4 sm:px-6 py-3.5 space-y-3">
        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-label="تقدم الدليل التفاعلي"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(totalProgressPercent)}
            className="h-2.5 w-full rounded-full bg-[#E2DDD0] dark:bg-[#23382D] overflow-hidden cursor-pointer flex"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              // RTL: right edge is start (0), left edge is end (1)
              const ratioFromRight = Math.max(0, Math.min(1, (rect.right - e.clientX) / rect.width));
              const exactPosition = ratioFromRight * TUTORIAL_SCENES.length;
              const targetScene = Math.min(
                TUTORIAL_SCENES.length - 1,
                Math.floor(exactPosition)
              );
              const remainder = exactPosition - targetScene;
              setSceneIndex(targetScene);
              setSceneProgress(remainder);
              setSceneRunKey((k) => k + 1);
              saveTutorialProgress({ lastScene: targetScene });
            }}
          >
            <div
              className="h-full bg-gradient-to-l from-[#15803D] via-[#0D4A2E] to-[#EAB308] transition-[width] duration-75"
              style={{ width: `${totalProgressPercent}%` }}
            />
          </div>

          {/* Clickable 7 Scene Dots / Chapter Tabs */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {TUTORIAL_SCENES.map((scene, idx) => {
              const isActive = idx === sceneIndex;
              const isPast = idx < sceneIndex;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => goToScene(idx, true)}
                  className={`rounded-lg px-1 py-1.5 text-[10px] sm:text-xs font-semibold transition-colors cursor-pointer truncate border ${
                    isActive
                      ? 'border-[#0D4A2E] bg-[#0D4A2E] text-[#FEF08A] dark:border-[#FACC15]'
                      : isPast
                      ? 'border-[#15803D]/35 bg-[#F2FBF6] dark:bg-[#11261B] text-[#0D4A2E] dark:text-[#34D399]'
                      : 'border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] text-[#526158] dark:text-[#98AB9F] hover:border-[#0D4A2E]/40'
                  }`}
                  title={`المشهد ${scene.id}: ${scene.chapterLabel}`}
                >
                  <span className="font-mono-num">{scene.id}.</span>{' '}
                  <span className="hidden md:inline">{scene.chapterLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && isLastScene && sceneProgress >= 0.99) {
                  handleReplayAll();
                } else {
                  setIsPlaying((prev) => !prev);
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0D4A2E] hover:bg-[#145C3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
            </button>

            <button
              type="button"
              disabled={sceneIndex === 0}
              onClick={() => goToScene(sceneIndex - 1, true)}
              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] disabled:opacity-40 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronRight className="h-4 w-4" />
              <span>السابق</span>
            </button>

            <button
              type="button"
              disabled={isLastScene}
              onClick={() => goToScene(sceneIndex + 1, true)}
              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] disabled:opacity-40 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>التالي</span>
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleRestartCurrentScene}
              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              title="إعادة تشغيل المشهد الحالي"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">إعادة المشهد</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Speed Selector */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-1">
              <FastForward className="h-3.5 w-3.5 text-[#526158] dark:text-[#98AB9F] mr-1" />
              {PLAYBACK_SPEEDS.map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => setPlaybackSpeed(speed)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono-num font-bold transition-colors cursor-pointer ${
                    playbackSpeed === speed
                      ? 'bg-[#EAB308] text-[#0D4A2E]'
                      : 'text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F]'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleReplayAll}
              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAB308]/60 bg-[#FEFCE8] dark:bg-[#1D1A0B] hover:bg-[#FEF08A]/60 text-xs font-bold text-[#0D4A2E] dark:text-[#FEF08A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة الشرح</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
