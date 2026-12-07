import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { CHAPTER_CLUSTERS, RECOMMENDED_MISSING_FORMULAS } from '../data/chapters';
import { ALL_FORMULAS } from '../data/simulations';
import { MathFormula } from '../components/MathFormula';
import { SegmentedTabs } from '../components/SimControls';
import { EmptyState } from '../components/Layout';

interface EquationRule {
  id: string;
  labelBn: string;
  latex: string;
  vars: string[];
  conditionBn: string;
  simSlug: string;
}

const EQUATION_FINDER_VARS = [
  { id: 'u', label: 'u (আদি বেগ)' },
  { id: 'v', label: 'v (শেষ বেগ)' },
  { id: 'a', label: 'a (ত্বরণ)' },
  { id: 's', label: 's (সরণ)' },
  { id: 't', label: 't (সময়)' },
  { id: 'm', label: 'm (ভর)' },
  { id: 'F', label: 'F (বল)' },
  { id: 'theta', label: 'θ (কোণ)' },
  { id: 'r', label: 'r (ব্যাসার্ধ/দূরত্ব)' },
  { id: 'omega', label: 'ω (কৌণিক বেগ)' },
  { id: 'k', label: 'k (স্প্রিং ধ্রুবক)' },
  { id: 'f', label: 'f (কম্পাঙ্ক)' },
  { id: 'lambda', label: 'λ (তরঙ্গদৈর্ঘ্য)' },
  { id: 'P', label: 'P (চাপ)' },
  { id: 'V', label: 'V (আয়তন)' },
  { id: 'T', label: 'T (তাপমাত্রা K)' },
];

const EQUATION_RULES: EquationRule[] = [
  { id: 'r1', labelBn: 'বেগ-সময় (s অজানা)', latex: 'v = u + at', vars: ['u', 'v', 'a', 't'], conditionBn: 'ধ্রুব ত্বরণ', simSlug: 'motion-kinematics' },
  { id: 'r2', labelBn: 'সরণ-সময় (v অজানা)', latex: 's = ut + \\frac{1}{2}at^2', vars: ['u', 's', 'a', 't'], conditionBn: 'ধ্রুব ত্বরণ', simSlug: 'motion-kinematics' },
  { id: 'r3', labelBn: 'গড় বেগ সরণ (a অজানা)', latex: 's = \\frac{u+v}{2}t', vars: ['u', 'v', 's', 't'], conditionBn: 'ধ্রুব ত্বরণ', simSlug: 'motion-kinematics' },
  { id: 'r4', labelBn: 'সময়-বর্জিত সমীকরণ (t অজানা)', latex: 'v^2 = u^2 + 2as', vars: ['u', 'v', 'a', 's'], conditionBn: 'ধ্রুব ত্বরণ', simSlug: 'motion-kinematics' },
  { id: 'r5', labelBn: 'প্রাসের পাল্লা', latex: 'R = \\frac{u^2\\sin 2\\theta}{g}', vars: ['u', 'theta'], conditionBn: 'সমতল ভূমি (y₀ = 0), বায়ুপ্রতিরোধ শূন্য', simSlug: 'projectile-motion' },
  { id: 'r6', labelBn: 'নিউটনের ২য় সূত্র', latex: 'F = ma', vars: ['F', 'm', 'a'], conditionBn: 'ভর m ধ্রুব', simSlug: 'forces-friction-collisions' },
  { id: 'r7', labelBn: 'বলের ঘাত ও ভরবেগ', latex: 'F\\Delta t = m(v - u)', vars: ['F', 't', 'm', 'u', 'v'], conditionBn: 'গড় বল', simSlug: 'forces-friction-collisions' },
  { id: 'r8', labelBn: 'কেন্দ্রাভিমুখী বল', latex: 'F_c = \\frac{mv^2}{r} = m\\omega^2 r', vars: ['F', 'm', 'v', 'r', 'omega'], conditionBn: 'বৃত্তাকার পথ', simSlug: 'circular-rotational' },
  { id: 'r9', labelBn: 'ধ্রুব বলের কাজ', latex: 'W = Fs\\cos\\theta', vars: ['F', 's', 'theta'], conditionBn: 'ধ্রুব বল', simSlug: 'work-energy-power' },
  { id: 'r10', labelBn: 'গতিশক্তি', latex: 'K = \\frac{1}{2}mv^2', vars: ['m', 'v'], conditionBn: 'চলন গতি', simSlug: 'work-energy-power' },
  { id: 'r11', labelBn: 'স্প্রিংয়ের পর্যায়কাল', latex: 'T = 2\\pi\\sqrt{\\frac{m}{k}}', vars: ['m', 'k'], conditionBn: 'আদর্শ স্প্রিং (Hooke’s law)', simSlug: 'simple-harmonic-motion' },
  { id: 'r12', labelBn: 'তরঙ্গবেগ সম্পর্ক', latex: 'v = f\\lambda', vars: ['v', 'f', 'lambda'], conditionBn: 'সাইনোসয়েডাল তরঙ্গ', simSlug: 'wave-sound' },
  { id: 'r13', labelBn: 'আদর্শ গ্যাস সমীকরণ', latex: 'PV = nRT', vars: ['P', 'V', 'T'], conditionBn: 'T অবশ্যই Kelvin-এ; নিম্নচাপ ও উচ্চ T', simSlug: 'gas-laws-kinetic' },
];

export const FormulasPage: React.FC = () => {
  const [tab, setTab] = useState<'all' | 'finder' | 'recommended'>('all');
  const [query, setQuery] = useState('');
  const [chapter, setChapter] = useState('all');
  const [knownVars, setKnownVars] = useState<string[]>(['u', 'a', 't']);

  const filteredFormulas = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_FORMULAS.filter((f) => {
      if (chapter !== 'all' && f.chapterId !== chapter) return false;
      if (!q) return true;
      return (
        f.titleBn.toLowerCase().includes(q) ||
        f.titleEn.toLowerCase().includes(q) ||
        f.latex.toLowerCase().includes(q) ||
        f.conditionBn.toLowerCase().includes(q)
      );
    });
  }, [query, chapter]);

  const toggleVar = (v: string) => {
    setKnownVars((prev) =>
      prev.includes(v) ? prev.filter((item) => item !== v) : [...prev, v]
    );
  };

  const matchedEquations = useMemo(() => {
    if (knownVars.length === 0) return [];
    return EQUATION_RULES.map((rule) => {
      const overlap = rule.vars.filter((v) => knownVars.includes(v));
      const missing = rule.vars.filter((v) => !knownVars.includes(v));
      return { rule, overlapCount: overlap.length, missing };
    })
      .filter((item) => item.overlapCount >= Math.min(2, knownVars.length))
      .sort((a, b) => a.missing.length - b.missing.length || b.overlapCount - a.overlapCount);
  }, [knownVars]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            সূত্রের ভাণ্ডার ও Equation Finder
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            পদার্থবিজ্ঞান প্রথম পত্র ব্লুপ্রিন্টের সকল সূত্র, প্রযোজ্যতার শর্ত এবং জানা রাশি থেকে উপযুক্ত সূত্র খোঁজার টুল।
          </p>
        </div>

        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all', label: 'সকল সূত্র' },
            { value: 'finder', label: 'Equation Finder' },
            { value: 'recommended', label: 'সুপারিশকৃত সংযোজন' },
          ]}
        />
      </div>

      {tab === 'all' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="সূত্রের নাম বা চলক খুঁজুন (যেমন: প্রাস, টর্ক, RMS, Young)..."
                aria-label="Search formulas"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>
            <select
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              aria-label="Filter formulas by chapter"
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="all">সকল অধ্যায় ({ALL_FORMULAS.length}টি সূত্র)</option>
              {CHAPTER_CLUSTERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.index}. {c.nameBn}
                </option>
              ))}
            </select>
          </div>

          {filteredFormulas.length === 0 ? (
            <EmptyState
              title="কোনো সূত্র পাওয়া যায়নি"
              description="অন্য নাম বা অধ্যায় নির্বাচন করে চেষ্টা করুন।"
              actionLabel="রিসেট করুন"
              onAction={() => {
                setQuery('');
                setChapter('all');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFormulas.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                          {f.titleBn}
                        </h2>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {f.titleEn}
                          {f.isRecommendedAddition ? ' · সুপারিশকৃত সংযোজন' : ''}
                        </div>
                      </div>
                      <Link
                        to={`/sim/${f.simulationId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        ল্যাব <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <div className="my-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5">
                      <MathFormula latex={f.latex} block />
                    </div>
                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <p>
                        <strong className="text-slate-800 dark:text-slate-200">শর্ত:</strong>{' '}
                        {f.conditionBn}
                      </p>
                      <p>
                        <strong className="text-slate-800 dark:text-slate-200">সম্পর্ক:</strong>{' '}
                        {f.effectBn}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'finder' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  তুমি কোন কোন রাশির মান জানো তা নির্বাচন করো
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  এটি calculator-এর বিকল্প নয়—উপযুক্ত সূত্র ও তার শর্ত শেখার সহায়ক (Blueprint §6.2)।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKnownVars([])}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                সব মুছুন
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {EQUATION_FINDER_VARS.map((v) => {
                const active = knownVars.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleVar(v.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {matchedEquations.length === 0 ? (
            <EmptyState
              title="কমপক্ষে ১–২টি রাশি নির্বাচন করুন"
              description="উপরের তালিকা থেকে জানা রাশিগুলো (যেমন u, a, t বা F, s, θ) বেছে নিলে উপযুক্ত সূত্রগুলো এখানে দেখাবে।"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchedEquations.map(({ rule, missing }) => (
                <div
                  key={rule.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rule.labelBn}
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        missing.length === 1
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {missing.length === 0
                        ? 'সব রাশি নির্বাচিত'
                        : missing.length === 1
                          ? `সরাসরি নির্ণয়যোগ্য: ${missing[0]}`
                          : `বাকি: ${missing.join(', ')}`}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                    <MathFormula latex={rule.latex} block />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>শর্ত: {rule.conditionBn}</span>
                    <Link
                      to={`/sim/${rule.simSlug}`}
                      className="font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      ল্যাবে দেখুন →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'recommended' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25 p-4 text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed">
            ব্লুপ্রিন্টের Section 5 অনুযায়ী নিচের সূত্রগুলো মূল স্ক্যান করা সূত্রপত্রে স্পষ্টভাবে সম্পূর্ণ পাওয়া যায়নি; তাই এগুলোকে মূল PDF থেকে উদ্ধৃত সূত্র হিসেবে নয়, সিমুলেশনকে কার্যকর করার জন্য <strong>প্রস্তাবিত/সুপারিশকৃত সংযোজন</strong> হিসেবে আলাদা দেখানো হয়েছে।
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {RECOMMENDED_MISSING_FORMULAS.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white text-sm">
                    {row.topicBn} · {row.titleBn}
                  </span>
                  <Link
                    to={`/sim/${row.simulationId}`}
                    className="text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    ল্যাব →
                  </Link>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                  <MathFormula latex={row.latex} block />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{row.reasonBn}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
