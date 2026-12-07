import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bookmark, CheckCircle2, Search, X } from 'lucide-react';
import { CHAPTER_CLUSTERS } from '../data/chapters';
import { SIMULATIONS } from '../data/simulations';
import { useProgress } from '../hooks/useProgress';
import { SimIcon } from '../components/IconMap';
import { EmptyState } from '../components/Layout';

export const ChaptersPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialChapter = searchParams.get('chapter') || 'all';
  const [selectedChapter, setSelectedChapter] = useState(initialChapter);
  const [query, setQuery] = useState('');
  const [featureFilter, setFeatureFilter] = useState<'all' | 'ideal-real' | 'compare' | 'bookmarked'>('all');

  const { progress, toggleBookmark } = useProgress();

  const handleChapterChange = (id: string) => {
    setSelectedChapter(id);
    if (id === 'all') {
      searchParams.delete('chapter');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ chapter: id }, { replace: true });
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SIMULATIONS.filter((sim) => {
      if (selectedChapter !== 'all' && sim.chapterId !== selectedChapter) return false;
      if (featureFilter === 'ideal-real' && !sim.hasIdealVsReal) return false;
      if (featureFilter === 'compare' && !sim.hasCompareMode) return false;
      if (featureFilter === 'bookmarked' && !progress.bookmarks.includes(sim.id)) return false;
      if (!q) return true;
      return (
        sim.titleBn.toLowerCase().includes(q) ||
        sim.titleEn.toLowerCase().includes(q) ||
        sim.chapterNameBn.toLowerCase().includes(q) ||
        sim.chapterNameEn.toLowerCase().includes(q) ||
        sim.shortDescBn.toLowerCase().includes(q) ||
        sim.topics.some((t) => t.toLowerCase().includes(q)) ||
        sim.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [selectedChapter, query, featureFilter, progress.bookmarks]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          সকল সিমুলেশন ল্যাব (১২টি)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          পদার্থবিজ্ঞান প্রথম পত্র ব্লুপ্রিন্টের প্রতিটি প্রস্তাবিত ইন্টারঅ্যাক্টিভ পরীক্ষা।
        </p>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="সিমুলেশন, অধ্যায় বা ধারণা খুঁজুন..."
            aria-label="Filter simulations"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        <select
          value={selectedChapter}
          onChange={(e) => handleChapterChange(e.target.value)}
          aria-label="Filter by chapter"
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="all">সকল অধ্যায় (১১টি)</option>
          {CHAPTER_CLUSTERS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.index}. {c.nameBn}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 overflow-x-auto">
          {(
            [
              ['all', 'সব'],
              ['ideal-real', 'Ideal vs Real'],
              ['compare', 'Compare'],
              ['bookmarked', 'সেভ করা'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFeatureFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                featureFilter === val
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results count */}
      <div className="text-xs text-slate-500 dark:text-slate-400">
        মোট {filtered.length}টি সিমুলেশন দেখানো হচ্ছে
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="কোনো সিমুলেশন পাওয়া যায়নি"
          description="আপনার সার্চ বা ফিল্টারের সাথে মেলে এমন কোনো ল্যাব নেই। ফিল্টার রিসেট করে আবার দেখুন।"
          actionLabel="ফিল্টার রিসেট করুন"
          onAction={() => {
            setQuery('');
            handleChapterChange('all');
            setFeatureFilter('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((sim) => {
            const done = progress.completed.includes(sim.id);
            const saved = progress.bookmarks.includes(sim.id);
            return (
              <div
                key={sim.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {String(sim.number).padStart(2, '0')} · {sim.chapterNameBn} · কভারেজ: {sim.coverage}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(sim.id)}
                      aria-label={saved ? 'Remove bookmark' : 'Bookmark simulation'}
                      className="p-1 text-slate-400 hover:text-blue-600 transition-colors shrink-0 cursor-pointer"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${saved ? 'text-blue-600 dark:text-blue-400 fill-current' : ''}`}
                      />
                    </button>
                  </div>

                  <Link to={`/sim/${sim.slug}`} className="group block mt-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                        <SimIcon name={sim.iconName} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {sim.titleBn}
                        </h2>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {sim.titleEn}
                        </div>
                      </div>
                    </div>
                    <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sim.shortDescBn}
                    </p>
                  </Link>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 truncate">
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> সম্পন্ন
                      </span>
                    ) : (
                      <span>{sim.formulas.length}টি মূল সূত্র</span>
                    )}
                    {sim.hasIdealVsReal ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Ideal/Real</span>
                      </>
                    ) : null}
                  </div>
                  <Link
                    to={`/sim/${sim.slug}`}
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    চালু করুন <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
