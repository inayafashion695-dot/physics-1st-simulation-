import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { CHAPTER_CLUSTERS } from '../data/chapters';
import { SIMULATIONS, getSimulationById } from '../data/simulations';
import { useProgress } from '../hooks/useProgress';
import { SimIcon } from '../components/IconMap';
import { PWAInstallButton } from '../components/PWAInstallButton';

/** Lightweight animated hero wave + projectile canvas preview */
const HeroPhysicsPreview: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let t = 0.8;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      const isDark = document.documentElement.classList.contains('dark');

      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, w, h);

      // Subtle coordinate grid
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.1)' : 'rgba(15,23,42,0.06)';
      ctx.lineWidth = 1;
      const step = 32;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Ground line
      const gy = h - 42;
      ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(24, gy);
      ctx.lineTo(w - 24, gy);
      ctx.stroke();

      // Secondary standing wave curve
      ctx.strokeStyle = isDark ? 'rgba(99,102,241,0.35)' : 'rgba(79,70,229,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 24; x <= w - 24; x += 4) {
        const nx = (x - 24) / (w - 48);
        const y = gy - 75 - Math.sin(nx * Math.PI * 3) * Math.cos(t * 2.1) * 26;
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Complementary projectile arcs (30° and 60° same range)
      const startX = 44;
      const span = w - 88;
      const drawArc = (heightScale: number, color: string, dashed: boolean) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = dashed ? 1.5 : 2.5;
        if (dashed) ctx.setLineDash([5, 5]);
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const x = startX + u * span;
          const y = gy - 4 * heightScale * u * (1 - u);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };

      const maxH = h - 90;
      drawArc(maxH * 0.48, isDark ? 'rgba(16,185,129,0.55)' : 'rgba(5,150,105,0.45)', true);
      drawArc(maxH * 0.92, '#2563eb', false);

      // Moving ball on main arc + velocity vectors
      const phase = (t * 0.35) % 1;
      const bx = startX + phase * span;
      const by = gy - 4 * (maxH * 0.92) * phase * (1 - phase);
      const vxLen = 36;
      const vyLen = -(1 - 2 * phase) * 52;

      // vx arrow
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + vxLen, by);
      ctx.stroke();

      // vy arrow
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, by + vyLen);
      ctx.stroke();

      // Projectile sphere
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp labels
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
      ctx.fillText('y = x tanθ - gx²/(2u²cos²θ)', 24, 24);
      ctx.fillText('θ₁ = 60°  ·  θ₂ = 30°  ·  R₁ = R₂', 24, h - 16);

      if (!reducedMotion) {
        t += 0.016;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-full min-h-[240px] sm:min-h-[290px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="Interactive physics trajectory preview" />
    </div>
  );
};

export const HomePage: React.FC = () => {
  const { progress, toggleTheme } = useProgress();
  const [query, setQuery] = useState('');

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return SIMULATIONS.filter(
      (s) =>
        s.titleEn.toLowerCase().includes(q) ||
        s.titleBn.toLowerCase().includes(q) ||
        s.chapterNameBn.toLowerCase().includes(q) ||
        s.chapterNameEn.toLowerCase().includes(q) ||
        s.shortDescBn.toLowerCase().includes(q) ||
        s.topics.some((t) => t.toLowerCase().includes(q)) ||
        s.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [query]);

  const featured = useMemo(() => SIMULATIONS.filter((s) => s.featured), []);
  const recentSims = useMemo(
    () =>
      progress.recent
        .map((r) => getSimulationById(r.id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .slice(0, 4),
    [progress.recent]
  );

  const completionPct = Math.round((progress.completed.length / SIMULATIONS.length) * 100);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-10 space-y-12">
      {/* Hero Section (2-column balanced stretch) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <p className="text-xs sm:text-sm font-medium text-blue-700 dark:text-blue-400">
            পদার্থবিজ্ঞান প্রথম পত্র · ইন্টারঅ্যাক্টিভ ডিজিটাল ল্যাবরেটরি
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.18]">
            সূত্র মুখস্থ নয়, নিজে পরীক্ষা করে পদার্থবিজ্ঞান শেখো
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            বেগ, বল, কোণ, ভর কিংবা তাপমাত্রা বদলে তাৎক্ষণিক অ্যানিমেশন, SI পরিমাপ, লাইভ গ্রাফ এবং KaTeX সূত্রে মান বসিয়ে ফলাফল দেখো—সবকিছুই সহজ বাংলায় ও মোবাইল-বান্ধব ইন্টারফেসে।
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/labs"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>সিমুলেশন দেখুন (Explore)</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/formulas"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              সূত্র ও Equation Finder
            </Link>
            <div className="md:hidden flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {progress.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <PWAInstallButton compact />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <HeroPhysicsPreview />
        </div>
      </section>

      {/* Full-width 4-column summary strip below hero */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 border-y border-slate-200 dark:border-slate-800 py-5">
        <div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            ১২টি
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            সমন্বিত সিমুলেশন মডিউল
          </div>
        </div>
        <div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            ১১টি
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ব্লুপ্রিন্ট অধ্যায় ক্লাস্টার
          </div>
        </div>
        <div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {progress.completed.length}/{SIMULATIONS.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            সম্পন্ন পরীক্ষা ({completionPct}%)
          </div>
        </div>
        <div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {progress.bookmarks.length}টি
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            সংরক্ষিত সিমুলেশন
          </div>
        </div>
      </section>

      {/* Working Quick Search */}
      <section className="space-y-3">
        <div className="relative max-w-2xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="অধ্যায়, টপিক বা সূত্র খুঁজুন (যেমন: প্রাস, ভেক্টর, SHM, gravity, ঘর্ষণ, decibel)..."
            aria-label="Search simulations"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-10 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {query.trim() ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {searchResults.length === 0 ? (
              <div className="p-5 text-sm text-slate-500 dark:text-slate-400">
                “{query}” দিয়ে কোনো সিমুলেশন পাওয়া যায়নি। অন্য শব্দ বা ইংরেজি পরিভাষা দিয়ে চেষ্টা করুন।
              </div>
            ) : (
              searchResults.map((sim) => (
                <Link
                  key={sim.id}
                  to={`/sim/${sim.slug}`}
                  className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {sim.number}. {sim.titleBn}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {sim.chapterNameBn} · {sim.titleEn}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              ))
            )}
          </div>
        ) : null}
      </section>

      {/* Recently Explored (if user has visited any) */}
      {recentSims.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-slate-400" />
              <span>সাম্প্রতিক পরীক্ষা</span>
            </h2>
            <Link
              to="/progress"
              className="text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              সব অগ্রগতি দেখুন
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentSims.map((sim) => (
              <Link
                key={sim.id}
                to={`/sim/${sim.slug}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Lab {String(sim.number).padStart(2, '0')} · {sim.chapterNameEn}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {sim.titleBn}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Featured Simulations */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
              নির্বাচিত সিমুলেশন (Featured Labs)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              সবচেয়ে জনপ্রিয় ও গুরুত্বপূর্ণ প্রথম পত্রের ল্যাবগুলো দিয়ে শুরু করো
            </p>
          </div>
          <Link
            to="/labs"
            className="text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            সব ১২টি দেখুন
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featured.map((sim) => {
            const done = progress.completed.includes(sim.id);
            const saved = progress.bookmarks.includes(sim.id);
            return (
              <Link
                key={sim.id}
                to={`/sim/${sim.slug}`}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Lab {String(sim.number).padStart(2, '0')} · {sim.chapterNameBn}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {saved ? <Bookmark className="w-3.5 h-3.5 text-blue-600 fill-current" /> : null}
                      {done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : null}
                    </div>
                  </div>
                  <div className="mt-3 flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                      <SimIcon name={sim.iconName} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {sim.titleBn}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {sim.titleEn}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {sim.shortDescBn}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {sim.topics.slice(0, 2).join(' · ')}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 shrink-0 ml-2">
                    খুলুন <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* All 11 Chapter Clusters */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
            অধ্যায়ভিত্তিক এক্সপ্লোরার (Chapter Explorer)
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            পদার্থবিজ্ঞান প্রথম পত্র সূত্রপত্র ব্লুপ্রিন্টের সকল ১১টি বিষয় ক্লাস্টার
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CHAPTER_CLUSTERS.map((ch) => {
            const doneCount = ch.simulationIds.filter((id) =>
              progress.completed.includes(id)
            ).length;
            const total = ch.simulationIds.length;
            const targetUrl =
              total === 1 ? `/sim/${ch.simulationIds[0]}` : `/labs?chapter=${ch.id}`;
            const pct = Math.round((doneCount / total) * 100);

            return (
              <Link
                key={ch.id}
                to={targetUrl}
                className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono">
                      {String(ch.index).padStart(2, '0')}. {ch.nameEn}
                    </span>
                    <span className="shrink-0">{total}টি ল্যাব</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {ch.nameBn}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {ch.descriptionBn}
                  </p>
                </div>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>সূত্রপত্র {ch.pdfPages}</span>
                    <span className="font-mono tabular-nums">
                      {doneCount}/{total} সম্পন্ন
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
};
