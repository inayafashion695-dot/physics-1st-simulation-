import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RotateCcw, Sparkles } from 'lucide-react';
import type { LiveFormulaSubstitution, SimulationMeta } from '../types/simulation';
import { SimulationShell } from '../components/SimulationShell';
import { MetricCard, SegmentedTabs, SliderControl } from '../components/SimControls';
import { drawGrid, gaussianRandom, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type Unit = 'mm' | 'cm' | 'm';

function generateSample(trueMm: number, offsetMm: number, noiseMm: number, leastCountMm: number): number {
  const raw = trueMm + offsetMm + gaussianRandom() * noiseMm;
  const quantized = Math.round(raw / leastCountMm) * leastCountMm;
  return Number(quantized.toFixed(4));
}

export const Sim01Measurement: React.FC<Props> = ({ meta }) => {
  const [trueVal, setTrueVal] = useState(50.0); // mm
  const [leastCount, setLeastCount] = useState(0.1); // mm (vernier)
  const [offset, setOffset] = useState(0.0); // systematic error mm
  const [noise, setNoise] = useState(0.6); // random scatter mm
  const [batchSize, setBatchSize] = useState(15);
  const [unit, setUnit] = useState<Unit>('mm');
  const [graphType, setGraphType] = useState<'dist' | 'dev' | 'stability'>('dist');
  const [readings, setReadings] = useState<number[]>(() =>
    Array.from({ length: 12 }, () => generateSample(50.0, 0.0, 0.6, 0.1))
  );
  const [lastHighlight, setLastHighlight] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const unitFactor = unit === 'mm' ? 1 : unit === 'cm' ? 0.1 : 0.001;
  const decimals = unit === 'mm' ? 2 : unit === 'cm' ? 3 : 5;
  const fmt = useCallback((mm: number) => (mm * unitFactor).toFixed(decimals), [unitFactor, decimals]);

  const takeOne = useCallback(() => {
    const val = generateSample(trueVal, offset, noise, leastCount);
    setReadings((prev) => [...prev.slice(-99), val]);
    setLastHighlight(val);
  }, [trueVal, offset, noise, leastCount]);

  const takeBatch = useCallback(
    (count = batchSize, t = trueVal, o = offset, n = noise, lc = leastCount) => {
      const next = Array.from({ length: count }, () => generateSample(t, o, n, lc));
      setReadings(next);
      setLastHighlight(next[next.length - 1] ?? null);
    },
    [batchSize, trueVal, offset, noise, leastCount]
  );

  const stats = useMemo(() => {
    const n = readings.length;
    if (n === 0) {
      return {
        n: 0,
        mean: 0,
        min: 0,
        max: 0,
        absErr: 0,
        relErr: 0,
        pctErr: 0,
        meanDev: 0,
        stdDev: 0,
        stdErr: 0,
      };
    }
    const mean = readings.reduce((a, b) => a + b, 0) / n;
    const min = Math.min(...readings);
    const max = Math.max(...readings);
    const absErr = Math.abs(mean - trueVal);
    const relErr = trueVal !== 0 ? absErr / trueVal : 0;
    const pctErr = relErr * 100;
    const meanDev = readings.reduce((a, x) => a + Math.abs(x - mean), 0) / n;
    const stdDev = Math.sqrt(readings.reduce((a, x) => a + (x - mean) ** 2, 0) / n);
    const stdErr = stdDev / Math.sqrt(n);
    return { n, mean, min, max, absErr, relErr, pctErr, meanDev, stdDev, stdErr };
  }, [readings, trueVal]);

  // Histogram data
  const histData = useMemo(() => {
    if (readings.length === 0) return [];
    const span = Math.max(noise * 4, 2);
    const lo = Math.min(trueVal - span, stats.min - 0.5);
    const hi = Math.max(trueVal + span, stats.max + 0.5);
    const bins = 11;
    const width = (hi - lo) / bins;
    const counts = Array.from({ length: bins }, (_, i) => ({
      bin: Number(((lo + (i + 0.5) * width) * unitFactor).toFixed(decimals)),
      count: 0,
    }));
    for (const r of readings) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((r - lo) / width)));
      counts[idx].count += 1;
    }
    return counts;
  }, [readings, noise, trueVal, stats.min, stats.max, unitFactor, decimals]);

  const deviationData = useMemo(
    () =>
      readings.map((x, i) => ({
        index: i + 1,
        deviation: Number(((x - stats.mean) * unitFactor).toFixed(decimals)),
        reading: Number((x * unitFactor).toFixed(decimals)),
      })),
    [readings, stats.mean, unitFactor, decimals]
  );

  const stabilityData = useMemo(() => {
    let sum = 0;
    return readings.map((x, i) => {
      sum += x;
      return {
        n: i + 1,
        runningMean: Number(((sum / (i + 1)) * unitFactor).toFixed(decimals)),
        trueValue: Number((trueVal * unitFactor).toFixed(decimals)),
      };
    });
  }, [readings, trueVal, unitFactor, decimals]);

  // Draw Vernier / Digital Scale + Dot Plot Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const pad = 28;
      const trackW = w - pad * 2;
      const viewHalf = Math.max(5, Math.abs(offset) + noise * 3.5 + 2);
      const minX = trueVal - viewHalf;
      const maxX = trueVal + viewHalf;
      const toPx = (mm: number) => pad + ((mm - minX) / (maxX - minX)) * trackW;

      // Top digital readout box
      ctx.fillStyle = dark ? '#1e293b' : '#f1f5f9';
      ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad, 16, Math.min(260, w - pad * 2), 48, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('LATEST READING (DIGITAL VERNIER)', pad + 12, 32);

      ctx.fillStyle = dark ? '#60a5fa' : '#1d4ed8';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      const displayReading = lastHighlight ?? readings[readings.length - 1] ?? trueVal;
      ctx.fillText(`${fmt(displayReading)} ${unit}`, pad + 12, 54);

      // Accuracy/Precision quick diagnostic label (with explicit text, not color-only)
      const isAccurate = stats.n > 0 && stats.absErr <= Math.max(0.4, leastCount * 2);
      const isPrecise = stats.n > 0 && stats.stdDev <= 0.5;
      const diagText =
        stats.n === 0
          ? 'পাঠ নিন'
          : `${isAccurate ? '✓ উচ্চ নির্ভুলতা (Accurate)' : '▲ কম নির্ভুলতা (Offset)'}  ·  ${isPrecise ? '✓ উচ্চ সূক্ষ্মতা (Precise)' : '▲ কম সূক্ষ্মতা (Scatter)'}`;
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      if (w > 520) {
        ctx.textAlign = 'right';
        ctx.fillText(diagText, w - pad, 44);
        ctx.textAlign = 'left';
      }

      // Measured rod / object being measured
      const rodY = 92;
      const truePx = toPx(trueVal);
      const rodLeft = pad;
      ctx.fillStyle = dark ? 'rgba(37,99,235,0.22)' : 'rgba(37,99,235,0.14)';
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5;
      ctx.fillRect(rodLeft, rodY, Math.max(10, truePx - rodLeft), 34);
      ctx.strokeRect(rodLeft, rodY, Math.max(10, truePx - rodLeft), 34);

      ctx.fillStyle = dark ? '#e2e8f0' : '#1e293b';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.fillText(`বস্তুর প্রকৃত মান x_true = ${fmt(trueVal)} ${unit}`, rodLeft + 10, rodY + 21);

      // Caliper sliding jaw at latest reading
      const jawPx = Math.min(w - pad, Math.max(pad, toPx(displayReading)));
      ctx.fillStyle = dark ? '#475569' : '#64748b';
      ctx.fillRect(jawPx - 3, rodY - 6, 6, 64);

      // Scale ruler bar
      const rulerY = 148;
      ctx.fillStyle = dark ? '#1e293b' : '#f8fafc';
      ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(pad, rulerY, trackW, 38);
      ctx.strokeRect(pad, rulerY, trackW, 38);

      const tickStep = viewHalf > 10 ? 2 : 1;
      const firstTick = Math.ceil(minX / tickStep) * tickStep;
      ctx.strokeStyle = dark ? '#94a3b8' : '#334155';
      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      for (let v = firstTick; v <= maxX; v += tickStep) {
        const px = toPx(v);
        const major = Math.round(v) % (tickStep * 2) === 0;
        ctx.beginPath();
        ctx.moveTo(px, rulerY);
        ctx.lineTo(px, rulerY + (major ? 16 : 9));
        ctx.stroke();
        if (major) {
          ctx.fillText((v * unitFactor).toFixed(unit === 'mm' ? 0 : unit === 'cm' ? 1 : 3), px, rulerY + 30);
        }
      }
      ctx.textAlign = 'left';

      // Dot plot zone showing spread of readings
      const dotBaseY = h - 34;
      ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(pad, dotBaseY);
      ctx.lineTo(w - pad, dotBaseY);
      ctx.stroke();

      // True value dashed line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(truePx, rodY - 12);
      ctx.lineTo(truePx, dotBaseY + 12);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#059669';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('x_true', truePx, dotBaseY + 24);

      // Mean value solid line
      if (stats.n > 0) {
        const meanPx = Math.min(w - pad, Math.max(pad, toPx(stats.mean)));
        // +/- 1 stdDev shaded band
        const sLeft = Math.max(pad, toPx(stats.mean - stats.stdDev));
        const sRight = Math.min(w - pad, toPx(stats.mean + stats.stdDev));
        ctx.fillStyle = dark ? 'rgba(59,130,246,0.16)' : 'rgba(37,99,235,0.1)';
        ctx.fillRect(sLeft, 198, Math.max(2, sRight - sLeft), dotBaseY - 198);

        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(meanPx, 198);
        ctx.lineTo(meanPx, dotBaseY + 4);
        ctx.stroke();

        ctx.fillStyle = dark ? '#60a5fa' : '#1d4ed8';
        ctx.fillText('x̄ ± D', meanPx, 195);
      }
      ctx.textAlign = 'left';

      // Stack nearby dots cleanly
      const stacks = new Map<number, number>();
      readings.forEach((r, idx) => {
        const px = Math.min(w - pad, Math.max(pad, toPx(r)));
        const bucket = Math.round(px / 7);
        const count = stacks.get(bucket) ?? 0;
        stacks.set(bucket, count + 1);
        const py = dotBaseY - 8 - Math.min(count, 8) * 10;
        const isLast = idx === readings.length - 1;
        ctx.fillStyle = isLast ? '#dc2626' : '#2563eb';
        ctx.beginPath();
        ctx.arc(px, py, isLast ? 4.8 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`ডট-প্লট (n = ${readings.length}) · লাল বিন্দু = সর্বশেষ পাঠ`, pad, h - 8);
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [trueVal, offset, noise, leastCount, readings, lastHighlight, stats, unit, unitFactor, fmt]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'পরম ত্রুটি (Absolute Error)',
      latex: '\\Delta x = |\\bar{x} - x_{\\text{true}}|',
      substitutedLatex: `\\Delta x = |${fmt(stats.mean)} - ${fmt(trueVal)}|`,
      resultText: `Δx = ${fmt(stats.absErr)} ${unit}`,
      conditionNoteBn: 'গড় পাঠ ও প্রকৃত মানের পার্থক্য (accuracy নির্দেশক)।',
    },
    {
      labelBn: 'আপেক্ষিক ও শতকরা ত্রুটি',
      latex: '\\%\\text{Error} = \\frac{\\Delta x}{x_{\\text{true}}} \\times 100\\%',
      substitutedLatex: `\\frac{${fmt(stats.absErr)}}{${fmt(trueVal)}} \\times 100\\%`,
      resultText: `δx = ${stats.relErr.toFixed(5)}  ·  ${stats.pctErr.toFixed(3)}%`,
      conditionNoteBn: 'ছোট দৈর্ঘ্যে একই পরম ত্রুটি বেশি শতকরা ত্রুটি দেয়।',
    },
    {
      labelBn: 'গড় বিচ্যুতি (Mean Deviation)',
      latex: 'd = \\frac{\\sum |x_i - \\bar{x}|}{n}',
      substitutedLatex: `d = \\frac{${fmt(stats.meanDev * stats.n)}}{${stats.n || 1}}`,
      resultText: `d = ${fmt(stats.meanDev)} ${unit}`,
      conditionNoteBn: 'পাঠগুলো গড় থেকে গড়ে কত দূরে আছে তা দেখায়।',
    },
    {
      labelBn: 'প্রমিত বিচ্যুতি (Standard Deviation)',
      latex: 'D = \\sqrt{\\frac{\\sum d_i^2}{n}}, \\quad \\sigma_{\\bar{x}} = \\frac{D}{\\sqrt{n}}',
      substitutedLatex: `D = ${fmt(stats.stdDev)},\\; \\sigma_{\\bar{x}} = \\frac{${fmt(stats.stdDev)}}{\\sqrt{${stats.n || 1}}}`,
      resultText: `D = ${fmt(stats.stdDev)} ${unit}  ·  σ_x̄ = ${fmt(stats.stdErr)} ${unit}`,
      conditionNoteBn: 'σ_x̄ (Standard error) সুপারিশকৃত সংযোজন হিসেবে প্রদর্শিত।',
      isRecommended: true,
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      schematicNote="স্কেলের জুম-ভিউ ও ডট-প্লট ত্রুটি স্পষ্ট দেখানোর জন্য বড় করা হয়েছে (schematic view)।"
      presets={[
        {
          label: 'নির্ভুল ও সূক্ষ্ম',
          onApply: () => {
            setTrueVal(50);
            setOffset(0);
            setNoise(0.2);
            setLeastCount(0.05);
            takeBatch(20, 50, 0, 0.2, 0.05);
          },
        },
        {
          label: 'Systematic Offset (+1.8mm)',
          onApply: () => {
            setTrueVal(50);
            setOffset(1.8);
            setNoise(0.25);
            setLeastCount(0.1);
            takeBatch(20, 50, 1.8, 0.25, 0.1);
          },
        },
        {
          label: 'বেশি Random Noise',
          onApply: () => {
            setTrueVal(50);
            setOffset(0);
            setNoise(1.6);
            setLeastCount(0.1);
            takeBatch(25, 50, 0, 1.6, 0.1);
          },
        },
      ]}
      canvas={
        <div className="h-[300px] sm:h-[330px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Vernier scale and measurement dot plot" />
        </div>
      }
      playback={
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={takeOne}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4" /> ১টি পাঠ নিন
            </button>
            <button
              type="button"
              onClick={() => takeBatch()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer min-h-[40px]"
            >
              <Sparkles className="w-4 h-4" /> নতুন {batchSize}টি পাঠ
            </button>
            <button
              type="button"
              onClick={() => {
                setReadings([]);
                setLastHighlight(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> মুছুন
            </button>
          </div>
          <SegmentedTabs
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'cm', label: 'cm' },
              { value: 'm', label: 'm (SI)' },
            ]}
          />
        </div>
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="গড় পাঠ (x̄)" value={fmt(stats.mean)} unit={unit} tone="primary" />
          <MetricCard label="পরম ত্রুটি (Δx)" value={fmt(stats.absErr)} unit={unit} tone={stats.absErr > 0.6 ? 'danger' : 'success'} />
          <MetricCard label="শতকরা ত্রুটি" value={stats.pctErr.toFixed(2)} unit="%" tone={stats.pctErr > 1.5 ? 'warning' : 'neutral'} />
          <MetricCard label="প্রমিত বিচ্যুতি (D)" value={fmt(stats.stdDev)} unit={unit} />
          <MetricCard label="গড় বিচ্যুতি (d)" value={fmt(stats.meanDev)} unit={unit} />
          <MetricCard label="সর্বনিম্ন (Min)" value={fmt(stats.min)} unit={unit} />
          <MetricCard label="সর্বোচ্চ (Max)" value={fmt(stats.max)} unit={unit} />
          <MetricCard label="মোট পাঠ (n)" value={String(stats.n)} sublabel={`σ_x̄ = ${fmt(stats.stdErr)} ${unit}`} />
        </div>
      }
      controls={
        <div className="space-y-4">
          <SliderControl
            label="প্রকৃত দৈর্ঘ্য"
            symbol="x_true"
            value={trueVal}
            min={10}
            max={100}
            step={0.5}
            unit="mm"
            onChange={setTrueVal}
          />
          <SliderControl
            label="যন্ত্রের লঘিষ্ঠ গণন"
            symbol="LC"
            value={leastCount}
            min={0.01}
            max={1.0}
            step={0.01}
            unit="mm"
            onChange={setLeastCount}
            hint="ভার্নিয়ার = 0.05–0.1 mm, সাধারণ স্কেল = 1.0 mm"
          />
          <SliderControl
            label="শূন্য ত্রুটি (Systematic Offset)"
            symbol="bias"
            value={offset}
            min={-3.0}
            max={3.0}
            step={0.1}
            unit="mm"
            onChange={setOffset}
            hint="সব পাঠকে একই দিকে সরিয়ে দেয় (accuracy কমায়)"
          />
          <SliderControl
            label="এলোমেলো ত্রুটি (Random Scatter)"
            symbol="σ"
            value={noise}
            min={0.0}
            max={2.5}
            step={0.05}
            unit="mm"
            onChange={setNoise}
            hint="পাঠগুলোকে ছড়িয়ে দেয় (precision কমায়)"
          />
          <SliderControl
            label="ব্যাচ পাঠ সংখ্যা"
            symbol="n"
            value={batchSize}
            min={5}
            max={60}
            step={1}
            onChange={setBatchSize}
          />
          {readings.length > 0 ? (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                সর্বশেষ পাঠসমূহ ({unit}):
              </div>
              <div className="max-h-24 overflow-y-auto font-mono text-[11px] text-slate-700 dark:text-slate-300 tabular-nums leading-relaxed">
                {readings
                  .slice(-18)
                  .map((r) => fmt(r))
                  .join(', ')}
              </div>
            </div>
          ) : null}
        </div>
      }
      graphs={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedTabs
              value={graphType}
              onChange={setGraphType}
              options={[
                { value: 'dist', label: 'Distribution (হিস্টোগ্রাম)' },
                { value: 'dev', label: 'Deviation (বিচ্যুতি)' },
                { value: 'stability', label: 'গড়ের স্থিতিশীলতা (x̄ vs n)' },
              ]}
            />
          </div>
          <div className="h-64 w-full">
            {readings.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                গ্রাফ দেখতে কমপক্ষে ১টি পাঠ নিন।
              </div>
            ) : graphType === 'dist' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="bin" tick={{ fontSize: 11 }} label={{ value: `পাঠ (${unit})`, position: 'insideBottom', offset: -2, fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="সংখ্যা" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : graphType === 'dev' ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis type="number" dataKey="index" name="পাঠ নং" tick={{ fontSize: 11 }} />
                  <YAxis type="number" dataKey="deviation" name={`বিচ্যুতি (${unit})`} tick={{ fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#059669" strokeDasharray="4 4" />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter name="d_i = x_i - x̄" data={deviationData} fill="#2563eb" />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stabilityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="n" tick={{ fontSize: 11 }} label={{ value: 'পাঠের সংখ্যা (n)', position: 'insideBottom', offset: -2, fontSize: 11 }} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="runningMean" name={`চলমান গড় (${unit})`} stroke="#2563eb" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="trueValue" name={`প্রকৃত মান (${unit})`} stroke="#059669" strokeDasharray="5 5" strokeWidth={1.8} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim01Measurement;
