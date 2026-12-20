const TUTORIAL_STORAGE_KEY = 'ugem_student_tutorial_v1';

export interface TutorialProgressState {
  completed: boolean;
  skipped: boolean;
  lastScene: number;
  updatedAt: string;
}

export function readTutorialProgress(): TutorialProgressState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TutorialProgressState>;
    return {
      completed: Boolean(parsed.completed),
      skipped: Boolean(parsed.skipped),
      lastScene: typeof parsed.lastScene === 'number' ? parsed.lastScene : 0,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function hasSeenOrCompletedTutorial(): boolean {
  const state = readTutorialProgress();
  return Boolean(state && (state.completed || state.skipped));
}

export function saveTutorialProgress(update: Partial<TutorialProgressState>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readTutorialProgress();
    const next: TutorialProgressState = {
      completed: update.completed ?? current?.completed ?? false,
      skipped: update.skipped ?? current?.skipped ?? false,
      lastScene: update.lastScene ?? current?.lastScene ?? 0,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
}

export function resetTutorialProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TUTORIAL_STORAGE_KEY);
  } catch {
    // Ignore safely
  }
}
