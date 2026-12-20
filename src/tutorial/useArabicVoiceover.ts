import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackSpeed } from './tutorialData';

interface UseArabicVoiceoverOptions {
  text: string;
  sceneKey: string | number;
  isPlaying: boolean;
  enabled: boolean;
  playbackRate: PlaybackSpeed;
}

export function useArabicVoiceover({
  text,
  sceneKey,
  isPlaying,
  enabled,
  playbackRate,
}: UseArabicVoiceoverOptions) {
  const [supported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  );
  const [speaking, setSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors in restricted browsers
    }
    utteranceRef.current = null;
    setSpeaking(false);
  }, [supported]);

  useEffect(() => {
    if (!supported || !enabled || !isPlaying || !text.trim()) {
      stop();
      return;
    }

    let cancelled = false;

    const speakNow = () => {
      if (cancelled) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ar-SA';
        utterance.rate = Math.min(1.5, Math.max(0.75, playbackRate));
        utterance.pitch = 1;

        const voices = window.speechSynthesis.getVoices();
        const arabicVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
        if (arabicVoice) {
          utterance.voice = arabicVoice;
        }

        utterance.onstart = () => {
          if (!cancelled) setSpeaking(true);
        };
        utterance.onend = () => {
          if (!cancelled) setSpeaking(false);
        };
        utterance.onerror = () => {
          if (!cancelled) setSpeaking(false);
        };

        utteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      } catch {
        if (!cancelled) setSpeaking(false);
      }
    };

    const timer = window.setTimeout(speakNow, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stop();
    };
  }, [supported, enabled, isPlaying, text, sceneKey, playbackRate, stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    supported,
    speaking,
    stop,
  };
}
