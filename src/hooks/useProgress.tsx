import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserProgress } from '../types/simulation';
import { applyThemeClass, loadProgress, saveProgress } from '../utils/storage';

interface ProgressContextValue {
  progress: UserProgress;
  toggleComplete: (simId: string) => void;
  toggleBookmark: (simId: string) => void;
  recordVisit: (simId: string) => void;
  markQuizSolved: (questionId: string, solved: boolean) => void;
  toggleTheme: () => void;
  resetAllProgress: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export const ProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());

  useEffect(() => {
    applyThemeClass(progress.theme);
    saveProgress(progress);
  }, [progress]);

  const toggleComplete = useCallback((simId: string) => {
    setProgress((prev) => {
      const exists = prev.completed.includes(simId);
      return {
        ...prev,
        completed: exists
          ? prev.completed.filter((id) => id !== simId)
          : [...prev.completed, simId],
      };
    });
  }, []);

  const toggleBookmark = useCallback((simId: string) => {
    setProgress((prev) => {
      const exists = prev.bookmarks.includes(simId);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((id) => id !== simId)
          : [...prev.bookmarks, simId],
      };
    });
  }, []);

  const recordVisit = useCallback((simId: string) => {
    setProgress((prev) => {
      const filtered = prev.recent.filter((item) => item.id !== simId);
      return {
        ...prev,
        recent: [{ id: simId, timestamp: Date.now() }, ...filtered].slice(0, 8),
      };
    });
  }, []);

  const markQuizSolved = useCallback((questionId: string, solved: boolean) => {
    setProgress((prev) => ({
      ...prev,
      quizSolved: { ...prev.quizSolved, [questionId]: solved },
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const resetAllProgress = useCallback(() => {
    setProgress((prev) => ({
      completed: [],
      bookmarks: [],
      recent: [],
      theme: prev.theme,
      quizSolved: {},
    }));
  }, []);

  return (
    <ProgressContext.Provider
      value={{
        progress,
        toggleComplete,
        toggleBookmark,
        recordVisit,
        markQuizSolved,
        toggleTheme,
        resetAllProgress,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
};

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}
