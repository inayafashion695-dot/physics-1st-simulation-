import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Info,
  XCircle,
} from 'lucide-react';
import type { LiveFormulaSubstitution, SimulationMeta } from '../types/simulation';
import { SIMULATIONS } from '../data/simulations';
import { useProgress } from '../hooks/useProgress';
import { MathFormula } from './MathFormula';

interface PresetButton {
  label: string;
  onApply: () => void;
}

interface SimulationShellProps {
  meta: SimulationMeta;
  canvas: React.ReactNode;
  playback?: React.ReactNode;
  controls: React.ReactNode;
  metrics: React.ReactNode;
  graphs: React.ReactNode;
  liveFormulas: LiveFormulaSubstitution[];
  presets?: PresetButton[];
  schematicNote?: string;
  extraBanner?: React.ReactNode;
}

type BottomTab = 'graphs' | 'formulas' | 'learn' | 'quiz';
type MobileTab = 'controls' | 'graphs' | 'formulas' | 'learn' | 'quiz';

export const SimulationShell: React.FC<SimulationShellProps> = ({
  meta,
  canvas,
  playback,
  controls,
  metrics,
  graphs,
  liveFormulas,
  presets,
  schematicNote,
  extraBanner,
}) => {
  const { progress, toggleBookmark, toggleComplete, recordVisit, markQuizSolved } = useProgress();
  const [desktopTab, setDesktopTab] = useState<BottomTab>('graphs');
  const [mobileTab, setMobileTab] = useState<MobileTab>('controls');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    recordVisit(meta.id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [meta.id, recordVisit]);

  const isBookmarked = progress.bookmarks.includes(meta.id);
  const isCompleted = progress.completed.includes(meta.id);

  const currentIdx = SIMULATIONS.findIndex((s) => s.id === meta.id);
  const prevSim = currentIdx > 0 ? SIMULATIONS[currentIdx - 1] : null;
  const nextSim = currentIdx < SIMULATIONS.length - 1 ? SIMULATIONS[currentIdx + 1] : null;

  const renderFormulasPanel = () => (
    <div className="space-y-6">
      {/* Live "এই সূত্র এখন প্রযোজ্য" section */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            এই সূত্র এখন প্রযোজ্য (Live Substitution)
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            স্লাইডার বদলালেই মান আপডেট হয়
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {liveFormulas.map((lf, idx) => (
            <div
              key={idx}
              className={`rounded-xl border p-4 ${
                lf.isApplicable === false
                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {lf.labelBn}
                </span>
                {lf.isRecommended ? (
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    সুপারিশকৃত
                  </span>
                ) : lf.isApplicable === false ? (
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    শর্ত পূরণ নয়
                  </span>
                ) : null}
              </div>
              <div className="mt-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <MathFormula latex={lf.latex} block />
              </div>
              <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 overflow-x-auto">
                <MathFormula latex={lf.substitutedLatex} />
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                {lf.resultText}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {lf.conditionNoteBn}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Blueprint reference formulas with variable breakdown */}
      <div>
        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          বিস্তারিত সূত্র ও চলকের অর্থ
        </h3>
        <div className="space-y-3">
          {meta.formulas.map((f) => (
            <div
              key={f.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                  {f.titleBn}
                </span>
                <span aria-hidden="true">·</span>
                <span>{f.titleEn}</span>
                {f.isRecommendedAddition ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      সুপারিশকৃত সংযোজন
                    </span>
                  </>
                ) : null}
              </div>
              <div className="my-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                <MathFormula latex={f.latex} block />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                {f.variables.map((v, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <MathFormula latex={v.symbol} />
                    <span>— {v.meaningBn}</span>
                    <span className="font-mono text-[11px] text-slate-400">({v.unit})</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">প্রযোজ্যতার শর্ত:</strong>{' '}
                  {f.conditionBn}
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">চলক পরিবর্তনের প্রভাব:</strong>{' '}
                  {f.effectBn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderLearnPanel = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
            ১. পরীক্ষার আগে (Before)
          </div>
          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {meta.learning.beforeBn}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            ২. পরীক্ষার সময় (During)
          </div>
          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {meta.learning.duringBn}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
            ৩. পরীক্ষার পরে (After)
          </div>
          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {meta.learning.afterBn}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            নিজে চেষ্টা করো (Guided Experiment)
          </h4>
          <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside leading-relaxed">
            {meta.learning.guidedStepsBn.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              মূল নীতি ও চলকের সম্পর্ক
            </h4>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {meta.learning.principleBn}
            </p>
          </div>
          <div className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
            <p>
              <strong className="text-slate-900 dark:text-slate-100">মান বাড়ালে:</strong>{' '}
              {meta.learning.increaseEffectBn}
            </p>
            <p>
              <strong className="text-slate-900 dark:text-slate-100">মান কমালে:</strong>{' '}
              {meta.learning.decreaseEffectBn}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              মনে রাখার মূল পয়েন্ট (Key Takeaways)
            </div>
            <ul className="space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-disc list-inside">
              {meta.learning.takeawaysBn.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Assumptions & Limitations (clean hairline card, no thick left accent bar) */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
          <Info className="w-4 h-4 shrink-0" />
          <span>মডেলের শর্ত ও সীমাবদ্ধতা (Model Assumptions & Limitations)</span>
        </div>
        <ul className="mt-2 space-y-1 text-xs sm:text-sm text-amber-950/85 dark:text-amber-200/90 list-disc list-inside leading-relaxed">
          {meta.learning.assumptionsBn.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );

  const renderQuizPanel = () => (
    <div className="space-y-4">
      <div className="text-sm text-slate-600 dark:text-slate-400">
        অ্যানিমেশন চালিয়ে উত্তর যাচাই করো। প্রতিটি উত্তরের (সঠিক বা ভুল) পেছনের কারণ নিচে ব্যাখ্যা করা আছে।
      </div>
      {meta.learning.challenges.map((q, qIdx) => {
        const chosen = selectedAnswers[q.id];
        return (
          <div
            key={q.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <HelpCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                প্রশ্ন {qIdx + 1}: {q.questionBn}
              </h4>
            </div>
            <div className="space-y-2">
              {q.options.map((opt, oIdx) => {
                const isSelected = chosen === oIdx;
                const stateStyle = !isSelected
                  ? 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  : opt.isCorrect
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200'
                    : 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200';
                return (
                  <button
                    key={oIdx}
                    type="button"
                    onClick={() => {
                      setSelectedAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                      markQuizSolved(q.id, opt.isCorrect);
                    }}
                    className={`w-full rounded-lg border px-3.5 py-3 text-left text-sm transition cursor-pointer ${stateStyle}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{opt.label}</span>
                      {isSelected ? (
                        opt.isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-4 h-4" /> সঠিক
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                            <XCircle className="w-4 h-4" /> আবার দেখো
                          </span>
                        )
                      ) : null}
                    </div>
                    {isSelected ? (
                      <p className="mt-2 text-xs sm:text-sm leading-relaxed opacity-90">
                        {opt.explanationBn}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/labs" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
              সিমুলেশন ল্যাব
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{meta.chapterNameBn}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Lab {String(meta.number).padStart(2, '0')}</span>
          </div>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {meta.titleBn}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {meta.titleEn} — {meta.shortDescBn}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => toggleBookmark(meta.id)}
            aria-pressed={isBookmarked}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
              isBookmarked
                ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            <span>{isBookmarked ? 'সংরক্ষিত' : 'সেভ করুন'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleComplete(meta.id)}
            aria-pressed={isCompleted}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
              isCompleted
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isCompleted ? 'সম্পন্ন' : 'সম্পন্ন চিহ্নিত করুন'}</span>
          </button>
        </div>
      </div>

      {extraBanner}

      {/* Main 2-Zone Sandbox Layout (Desktop side-by-side; Mobile stacked canvas-first) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left/Primary Stage (7-8 cols on desktop) */}
        <div className="lg:col-span-8 space-y-3 min-w-0">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {canvas}
            {schematicNote ? (
              <div className="flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{schematicNote}</span>
              </div>
            ) : null}
          </div>

          {playback}

          {/* Live SI Measurements (Always visible under playback for instant feedback) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                তাৎক্ষণিক পরিমাপ (Live SI Measurements)
              </h2>
              <span className="text-[11px] font-mono text-slate-400">SI Units</span>
            </div>
            {metrics}
          </div>

          {/* Desktop Bottom Tabbed Panel */}
          <div className="hidden lg:block space-y-3 pt-1">
            <div
              role="tablist"
              className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 p-1 w-fit"
            >
              {(
                [
                  ['graphs', 'গ্রাফ ও বিশ্লেষণ (Graphs)'],
                  ['formulas', 'সূত্র ও মান বসানো (Formulas)'],
                  ['learn', 'সহজ ব্যাখ্যা (Learn)'],
                  ['quiz', 'চ্যালেঞ্জ (Prediction)'],
                ] as [BottomTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={desktopTab === key}
                  onClick={() => setDesktopTab(key)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                    desktopTab === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {desktopTab === 'graphs' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                {graphs}
              </div>
            ) : null}
            {desktopTab === 'formulas' ? renderFormulasPanel() : null}
            {desktopTab === 'learn' ? renderLearnPanel() : null}
            {desktopTab === 'quiz' ? renderQuizPanel() : null}
          </div>
        </div>

        {/* Right Controls Deck (Desktop sticky column) */}
        <aside className="hidden lg:block lg:col-span-4 space-y-3 lg:sticky lg:top-20 min-w-0">
          {presets && presets.length > 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                প্রিসেট পরীক্ষা (Try Presets)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={p.onApply}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition cursor-pointer whitespace-nowrap"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              চলক নিয়ন্ত্রণ (Controls)
            </h2>
            {controls}
          </div>

          {/* Compact Active Formula preview right in sidebar */}
          {liveFormulas[0] ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  প্রধান সূত্র
                </span>
                <button
                  type="button"
                  onClick={() => setDesktopTab('formulas')}
                  className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  সব দেখুন
                </button>
              </div>
              <div className="mt-1.5 overflow-x-auto">
                <MathFormula latex={liveFormulas[0].latex} />
              </div>
              <div className="mt-1.5 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                {liveFormulas[0].resultText}
              </div>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Mobile Intelligent Tabbed Deck */}
      <div className="lg:hidden space-y-3">
        <div
          role="tablist"
          className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/75 dark:bg-slate-800 p-1"
        >
          {(
            [
              ['controls', 'নিয়ন্ত্রণ'],
              ['graphs', 'গ্রাফ'],
              ['formulas', 'সূত্র'],
              ['learn', 'শিখুন'],
              ['quiz', 'চ্যালেঞ্জ'],
            ] as [MobileTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mobileTab === key}
              onClick={() => setMobileTab(key)}
              className={`flex-1 min-w-[68px] px-3 py-2 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                mobileTab === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mobileTab === 'controls' ? (
          <div className="space-y-3">
            {presets && presets.length > 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  প্রিসেট পরীক্ষা
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={p.onApply}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              {controls}
            </div>
          </div>
        ) : null}

        {mobileTab === 'graphs' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            {graphs}
          </div>
        ) : null}

        {mobileTab === 'formulas' ? renderFormulasPanel() : null}
        {mobileTab === 'learn' ? renderLearnPanel() : null}
        {mobileTab === 'quiz' ? renderQuizPanel() : null}
      </div>

      {/* Previous / Next Simulation Navigation */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        {prevSim ? (
          <Link
            to={`/sim/${prevSim.slug}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-blue-400 transition min-w-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {prevSim.number}. {prevSim.titleBn}
            </span>
          </Link>
        ) : (
          <div />
        )}
        {nextSim ? (
          <Link
            to={`/sim/${nextSim.slug}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-blue-400 transition min-w-0"
          >
            <span className="truncate">
              {nextSim.number}. {nextSim.titleBn}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        ) : null}
      </div>
    </div>
  );
};
