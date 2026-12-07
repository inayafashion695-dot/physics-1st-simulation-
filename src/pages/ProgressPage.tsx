import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { COVERAGE_MATRIX } from '../data/chapters';
import { SIMULATIONS, getSimulationById } from '../data/simulations';
import { useProgress } from '../hooks/useProgress';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const ProgressPage: React.FC = () => {
  const { progress, toggleTheme, resetAllProgress } = useProgress();
  const [confirmReset, setConfirmReset] = useState(false);

  const completedSims = progress.completed
    .map((id) => getSimulationById(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const bookmarkedSims = progress.bookmarks
    .map((id) => getSimulationById(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const solvedQuizCount = Object.values(progress.quizSolved).filter(Boolean).length;
  const totalQuizCount = SIMULATIONS.reduce((sum, s) => sum + s.learning.challenges.length, 0);
  const pct = Math.round((completedSims.length / SIMULATIONS.length) * 100);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            শেখার অগ্রগতি ও সেটিংস
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            তোমার সম্পন্ন পরীক্ষা, বুকমার্ক ও কুইজ অগ্রগতি এই ব্রাউজারে সংরক্ষিত থাকে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {progress.theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" /> লাইট মোড
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" /> ডার্ক মোড
              </>
            )}
          </button>
        </div>
      </div>

      {/* Overall Progress Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">সম্পন্ন সিমুলেশন</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {completedSims.length} / {SIMULATIONS.length} ({pct}%)
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">সঠিক চ্যালেঞ্জ উত্তর</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {solvedQuizCount} / {totalQuizCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">সংরক্ষিত (Bookmarks)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {bookmarkedSims.length}টি
            </div>
          </div>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Bookmarks & Completed side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-blue-600" />
            <span>সংরক্ষিত সিমুলেশন</span>
          </h2>
          {bookmarkedSims.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              এখনো কোনো সিমুলেশন সেভ করা হয়নি। যেকোনো ল্যাবে গিয়ে “সেভ করুন” চাপলে এখানে দেখাবে।
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {bookmarkedSims.map((sim) => (
                <Link
                  key={sim.id}
                  to={`/sim/${sim.slug}`}
                  className="flex items-center justify-between py-2.5 text-sm hover:text-blue-600 dark:hover:text-blue-400"
                >
                  <span>
                    {sim.number}. {sim.titleBn}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>সম্পন্ন পরীক্ষা</span>
          </h2>
          {completedSims.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              এখনো কোনো পরীক্ষা সম্পন্ন চিহ্নিত হয়নি। পরীক্ষা শেষ করে “সম্পন্ন চিহ্নিত করুন” বাটনে ট্যাপ করুন।
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {completedSims.map((sim) => (
                <Link
                  key={sim.id}
                  to={`/sim/${sim.slug}`}
                  className="flex items-center justify-between py-2.5 text-sm hover:text-blue-600 dark:hover:text-blue-400"
                >
                  <span>
                    {sim.number}. {sim.titleBn}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Blueprint Coverage Matrix (PDF Section 4) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Simulation Coverage Matrix (Blueprint Section 4)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            পদার্থবিজ্ঞান প্রথম পত্র সূত্রপত্রের প্রতিটি বিষয়ের সাথে সিমুলেশন মডিউলের সংযোগ।
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <th className="px-4 py-3 font-semibold">অধ্যায় / বিষয়</th>
                <th className="px-4 py-3 font-semibold">সূত্র ও ধারণা</th>
                <th className="px-4 py-3 font-semibold">Simulation Module</th>
                <th className="px-4 py-3 font-semibold">কভারেজ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {COVERAGE_MATRIX.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.topicBn}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                    {row.conceptsEn}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      to={`/sim/${row.simulationId}`}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      {row.simulationTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.coverage}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reset Progress */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          সব স্থানীয় অগ্রগতি মুছে নতুন করে শুরু করতে চাইলে:
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetAllProgress();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              হ্যাঁ, মুছুন
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              বাতিল
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> অগ্রগতি রিসেট
          </button>
        )}
      </div>
    </div>
  );
};
