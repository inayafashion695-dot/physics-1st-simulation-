import type { UserProgress } from '../types/simulation';

const STORAGE_KEY = 'bhoutolab_progress_v1';

const DEFAULT_PROGRESS: UserProgress = {
  completed: [],
  bookmarks: [],
  recent: [],
  theme: 'light',
  quizSolved: {},
};

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      quizSolved: parsed.quizSolved && typeof parsed.quizSolved === 'object' ? parsed.quizSolved : {},
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function applyThemeClass(theme: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
