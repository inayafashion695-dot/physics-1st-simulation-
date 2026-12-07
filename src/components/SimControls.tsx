import React from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';

interface SliderControlProps {
  label: string;
  symbol?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  showNumberInput?: boolean;
  hint?: string;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  symbol,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  disabled = false,
  showNumberInput = true,
  hint,
}) => {
  const id = `slider-${label.replace(/\s+/g, '-').toLowerCase()}-${symbol ?? ''}`;
  const decimals = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 leading-snug"
        >
          {label}
          {symbol ? (
            <span className="ml-1 font-mono text-xs text-slate-500 dark:text-slate-400">
              ({symbol})
            </span>
          ) : null}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          {showNumberInput ? (
            <input
              type="number"
              value={Number(value.toFixed(decimals))}
              min={min}
              max={max}
              step={step}
              disabled={disabled}
              aria-label={`${label} numeric input`}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (!Number.isNaN(parsed)) {
                  onChange(Math.min(max, Math.max(min, parsed)));
                }
              }}
              className="w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-right font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
            />
          ) : (
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {value.toFixed(decimals)}
            </span>
          )}
          {unit ? (
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 min-w-[2.2rem]">
              {unit}
            </span>
          ) : null}
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="sim-slider disabled:opacity-50"
      />
      {hint ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{hint}</p>
      ) : null}
    </div>
  );
};

interface ToggleControlProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const ToggleControl: React.FC<ToggleControlProps> = ({
  label,
  description,
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3 py-2.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer"
  >
    <div className="min-w-0">
      <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
        {label}
      </div>
      {description ? (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {description}
        </div>
      ) : null}
    </div>
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

interface SegmentedTabsProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 min-w-fit px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  sublabel?: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  sublabel,
  tone = 'neutral',
}) => {
  const toneText = {
    neutral: 'text-slate-900 dark:text-slate-100',
    primary: 'text-blue-700 dark:text-blue-400',
    success: 'text-emerald-700 dark:text-emerald-400',
    warning: 'text-amber-700 dark:text-amber-400',
    danger: 'text-rose-700 dark:text-rose-400',
  }[tone];

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2.5">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
        {label}
      </div>
      <div className={`mt-0.5 flex items-baseline gap-1 font-mono text-sm sm:text-base font-semibold tabular-nums ${toneText}`}>
        <span>{value}</span>
        {unit ? (
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        ) : null}
      </div>
      {sublabel ? (
        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {sublabel}
        </div>
      ) : null}
    </div>
  );
};

interface PlaybackBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onStepBack?: () => void;
  onStepForward?: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  time?: number;
  maxTime?: number;
  onScrub?: (time: number) => void;
  extraRight?: React.ReactNode;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  isPlaying,
  onTogglePlay,
  onReset,
  onStepBack,
  onStepForward,
  speed,
  onSpeedChange,
  time,
  maxTime,
  onScrub,
  extraRight,
}) => {
  const speeds = [0.25, 0.5, 1];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:scale-[0.98] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'বিরতি (Pause)' : 'চালু (Play)'}</span>
          </button>

          {onStepBack ? (
            <button
              type="button"
              onClick={onStepBack}
              aria-label="Step backward"
              title="পিছনে ধাপ (Step back)"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
          ) : null}

          {onStepForward ? (
            <button
              type="button"
              onClick={onStepForward}
              aria-label="Step forward"
              title="সামনে ধাপ (Step forward)"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onReset}
            aria-label="Reset simulation"
            title="রিসেট (Reset)"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">রিসেট</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
            {speeds.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition cursor-pointer whitespace-nowrap shrink-0 ${
                  speed === s
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          {extraRight}
        </div>
      </div>

      {typeof time === 'number' && typeof maxTime === 'number' && onScrub && maxTime > 0 ? (
        <div className="flex items-center gap-3 pt-0.5">
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums w-14 shrink-0">
            t = {time.toFixed(2)}s
          </span>
          <input
            type="range"
            min={0}
            max={maxTime}
            step={Math.max(maxTime / 300, 0.005)}
            value={Math.min(time, maxTime)}
            aria-label="Simulation timeline scrubber"
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            className="sim-slider"
          />
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums w-12 text-right shrink-0">
            {maxTime.toFixed(2)}s
          </span>
        </div>
      ) : null}
    </div>
  );
};
