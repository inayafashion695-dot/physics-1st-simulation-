import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LiveFormulaSubstitution, SimulationMeta } from '../types/simulation';
import { SimulationShell } from '../components/SimulationShell';
import {
  MetricCard,
  PlaybackBar,
  SegmentedTabs,
  SliderControl,
  ToggleControl,
} from '../components/SimControls';
import { drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type WaveMode = 'transverse' | 'longitudinal' | 'standing' | 'sound';

const I0 = 1e-12; // threshold of hearing W/m^2

export const Sim11WaveSound: React.FC<Props> = ({ meta }) => {
  const [mode, setMode] = useState<WaveMode>('transverse');
  const [amp, setAmp] = useState(1.0);
  const [freq, setFreq] = useState(1.5); // Hz
  const [waveSpeed, setWaveSpeed] = useState(6.0); // m/s (medium determines speed -> lambda = v/f)
  const [phaseDeg, setPhaseDeg] = useState(0);
  const [dxProbe, setDxProbe] = useState(1.0); // path difference for Δφ

  // Superposition / second wave
  const [amp2, setAmp2] = useState(1.0);
  const [oppositeDir, setOppositeDir] = useState(true);

  // Sound intensity & dB
  const [powerW, setPowerW] = useState(0.5);
  const [distanceM, setDistanceM] = useState(4.0);

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [graphTab, setGraphTab] = useState<'yx' | 'yt' | 'db'>('yx');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying || mode === 'sound') {
      lastTsRef.current = null;
      return;
    }
    const tick = (ts: number) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000) * speed;
      lastTsRef.current = ts;
      setT((prev) => prev + dt);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, speed, mode]);

  const lambda = waveSpeed / Math.max(0.1, freq);
  const period = 1 / Math.max(0.1, freq);
  const k = (2 * Math.PI) / lambda;
  const omega = 2 * Math.PI * freq;
  const phi = (phaseDeg * Math.PI) / 180;
  const deltaPhi = (2 * Math.PI * dxProbe) / lambda;

  const intensity = powerW / (4 * Math.PI * distanceM * distanceM);
  const decibel = intensity > 0 ? 10 * Math.log10(intensity / I0) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const pad = 28;
      const plotW = w - pad * 2;
      const midY = h * 0.52;
      const worldX = 12; // meters visible
      const ampPx = Math.min(72, h * 0.22);

      if (mode === 'transverse') {
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pad, midY);
        ctx.lineTo(w - pad, midY);
        ctx.stroke();

        // Main traveling wave
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let i = 0; i <= 200; i++) {
          const x = (i / 200) * worldX;
          const y = amp * Math.sin(omega * t - k * x + phi);
          const px = pad + (x / worldX) * plotW;
          const py = midY - y * ampPx * 0.6;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Highlight two probe particles separated by Δx
        const x1 = 3.0;
        const x2 = Math.min(worldX - 0.5, x1 + dxProbe);
        [x1, x2].forEach((xp, idx) => {
          const yp = amp * Math.sin(omega * t - k * xp + phi);
          const px = pad + (xp / worldX) * plotW;
          const py = midY - yp * ampPx * 0.6;
          ctx.fillStyle = idx === 0 ? '#dc2626' : '#059669';
          ctx.beginPath();
          ctx.arc(px, py, 6.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Wavelength bracket
        const lamPx = (lambda / worldX) * plotW;
        if (lamPx < plotW - 10) {
          const bx = pad + 18;
          const by = 38;
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx, by - 5);
          ctx.lineTo(bx, by + 5);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + lamPx, by);
          ctx.moveTo(bx + lamPx, by - 5);
          ctx.lineTo(bx + lamPx, by + 5);
          ctx.stroke();
          ctx.fillStyle = '#d97706';
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          ctx.fillText(`λ = ${lambda.toFixed(2)} m`, bx + lamPx / 2 - 28, by - 8);
        }
      } else if (mode === 'longitudinal') {
        // Particle rows showing compressions & rarefactions
        const rows = 5;
        const cols = 42;
        for (let r = 0; r < rows; r++) {
          const ry = midY - 48 + r * 24;
          for (let c = 0; c < cols; c++) {
            const x0 = (c / (cols - 1)) * worldX;
            const disp = amp * 0.24 * Math.sin(omega * t - k * x0 + phi);
            const px = pad + ((x0 + disp) / worldX) * plotW;
            const isTracked = c === 14;
            ctx.fillStyle = isTracked ? '#dc2626' : '#0891b2';
            ctx.beginPath();
            ctx.arc(px, ry, isTracked ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('লাল কণা শুধু সামনে-পেছনে কাঁপছে — ঘন অংশ = Compression, পাতলা = Rarefaction', pad, 26);
      } else if (mode === 'standing') {
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(pad, midY);
        ctx.lineTo(w - pad, midY);
        ctx.stroke();

        // Component waves faint
        const drawComp = (dir: number, aVal: number, color: string) => {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i <= 180; i++) {
            const x = (i / 180) * worldX;
            const y = aVal * Math.sin(omega * t - dir * k * x + (dir === -1 ? phi : 0));
            const px = pad + (x / worldX) * plotW;
            const py = midY - y * ampPx * 0.42;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        };
        drawComp(1, amp, 'rgba(37,99,235,0.4)');
        drawComp(oppositeDir ? -1 : 1, amp2, 'rgba(5,150,105,0.4)');

        // Resultant superposition wave
        ctx.strokeStyle = '#9333ea';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 200; i++) {
          const x = (i / 200) * worldX;
          const y1 = amp * Math.sin(omega * t - k * x);
          const y2 = amp2 * Math.sin(omega * t - (oppositeDir ? -1 : 1) * k * x + phi);
          const px = pad + (x / worldX) * plotW;
          const py = midY - (y1 + y2) * ampPx * 0.42;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Mark nodes if pure standing wave (oppositeDir && amp === amp2 && phi === 0)
        if (oppositeDir && Math.abs(amp - amp2) < 0.05 && phaseDeg === 0) {
          const halfLam = lambda / 2;
          for (let xn = halfLam / 2; xn < worldX; xn += halfLam) {
            const px = pad + (xn / worldX) * plotW;
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(px, midY, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '600 9px "IBM Plex Mono", monospace';
            ctx.fillText('N', px - 3, midY + 16);
          }
        }
      } else {
        // Isotropic point sound source spreading concentric wavefronts
        const sx = 64;
        const sy = h * 0.52;
        const maxR = w - sx - 44;
        for (let ring = 1; ring <= 6; ring++) {
          const rr = (ring / 6) * maxR;
          ctx.strokeStyle = `rgba(8,145,178,${Math.max(0.08, 0.5 - ring * 0.07)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, rr, -Math.PI * 0.42, Math.PI * 0.42);
          ctx.stroke();
        }
        // Source dot
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(sx, sy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillText(`Source P=${powerW}W`, sx - 20, sy + 26);

        // Listener position mapped from distanceM (1..25 m)
        const lx = sx + ((distanceM - 1) / 24) * maxR;
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(lx, sy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(`r = ${distanceM.toFixed(1)} m`, lx - 26, sy - 16);
        ctx.fillStyle = '#0891b2';
        ctx.font = '700 13px "IBM Plex Mono", monospace';
        ctx.fillText(`${decibel.toFixed(1)} dB`, lx - 26, sy + 28);
      }
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [mode, amp, amp2, omega, k, phi, t, dxProbe, lambda, oppositeDir, phaseDeg, powerW, distanceM, decibel]);

  const yxData = useMemo(() => {
    return Array.from({ length: 61 }, (_, i) => {
      const x = (i / 60) * 12;
      const y = amp * Math.sin(omega * t - k * x + phi);
      return { x: Number(x.toFixed(2)), y: Number(y.toFixed(3)) };
    });
  }, [amp, omega, t, k, phi]);

  const soundData = useMemo(() => {
    return Array.from({ length: 25 }, (_, i) => {
      const r = i + 1;
      const I = powerW / (4 * Math.PI * r * r);
      const db = 10 * Math.log10(I / I0);
      return { r, I_mW: Number((I * 1000).toFixed(3)), db: Number(db.toFixed(1)) };
    });
  }, [powerW]);

  const liveFormulas: LiveFormulaSubstitution[] =
    mode === 'sound'
      ? [
          {
            labelBn: 'বিন্দু উৎসের শব্দের তীব্রতা (Inverse-Square)',
            latex: 'I = \\frac{P}{4\\pi r^2}',
            substitutedLatex: `I = \\frac{${powerW}}{4\\pi(${distanceM})^2}`,
            resultText: `I = ${intensity.toExponential(2)} W/m²`,
            conditionNoteBn: 'মুক্ত ক্ষেত্রে isotropic বিন্দু উৎসের আদর্শ মডেল।',
          },
          {
            labelBn: 'ডেসিবেল তীব্রতা স্তর (Sound Level)',
            latex: '\\beta = 10\\log_{10}\\!\\left(\\frac{I}{I_0}\\right)\\;\\text{dB}',
            substitutedLatex: `\\beta = 10\\log_{10}\\!\\left(\\frac{${intensity.toExponential(2)}}{10^{-12}}\\right)`,
            resultText: `β = ${decibel.toFixed(2)} dB`,
            conditionNoteBn: 'দূরত্ব দ্বিগুণ হলে ≈ 6.02 dB কমে।',
          },
        ]
      : [
          {
            labelBn: 'তরঙ্গবেগ, কম্পাঙ্ক ও তরঙ্গদৈর্ঘ্য',
            latex: 'v = f\\lambda \\Rightarrow \\lambda = \\frac{v}{f}',
            substitutedLatex: `\\lambda = \\frac{${waveSpeed}}{${freq}}`,
            resultText: `λ = ${lambda.toFixed(2)} m  ·  T = ${period.toFixed(2)} s  ·  k = ${k.toFixed(2)} rad/m`,
            conditionNoteBn: 'নির্দিষ্ট মাধ্যমে v স্থির; f বাড়ালে λ কমে।',
          },
          {
            labelBn: 'দশা পার্থক্য (Phase Difference)',
            latex: '\\Delta\\phi = \\frac{2\\pi}{\\lambda}\\Delta x',
            substitutedLatex: `\\Delta\\phi = \\frac{2\\pi}{${lambda.toFixed(2)}}(${dxProbe.toFixed(1)})`,
            resultText: `Δφ = ${deltaPhi.toFixed(2)} rad (${((deltaPhi * 180) / Math.PI).toFixed(0)}°)`,
            conditionNoteBn: 'Δx = λ হলে Δφ = 2π (সমদশা)।',
          },
        ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        { label: 'অনুপ্রস্থ তরঙ্গ', onApply: () => { setMode('transverse'); setFreq(1.5); setWaveSpeed(6); setIsPlaying(true); } },
        { label: 'শব্দতরঙ্গ (Longitudinal)', onApply: () => { setMode('longitudinal'); setFreq(1.5); setWaveSpeed(6); setIsPlaying(true); } },
        { label: 'স্থায়ী তরঙ্গ (Nodes)', onApply: () => { setMode('standing'); setAmp(1); setAmp2(1); setOppositeDir(true); setPhaseDeg(0); setIsPlaying(true); } },
        { label: 'শব্দ ও ডেসিবেল', onApply: () => { setMode('sound'); setPowerW(0.5); setDistanceM(4); setGraphTab('db'); } },
      ]}
      canvas={
        <div className="h-[280px] sm:h-[320px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Wave and sound laboratory canvas" />
        </div>
      }
      playback={
        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <SegmentedTabs
              value={mode}
              onChange={(m) => {
                setMode(m);
                if (m === 'sound') setGraphTab('db');
              }}
              options={[
                { value: 'transverse', label: 'অনুপ্রস্থ (Transverse)' },
                { value: 'longitudinal', label: 'অনুদৈর্ঘ্য (Sound)' },
                { value: 'standing', label: 'উপরিপাতন / স্থায়ী' },
                { value: 'sound', label: 'তীব্রতা ও dB' },
              ]}
            />
          </div>
          {mode !== 'sound' ? (
            <PlaybackBar
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onReset={() => setT(0)}
              speed={speed}
              onSpeedChange={setSpeed}
            />
          ) : null}
        </div>
      }
      metrics={
        mode === 'sound' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="উৎসের ক্ষমতা (P)" value={powerW.toFixed(2)} unit="W" />
            <MetricCard label="দূরত্ব (r)" value={distanceM.toFixed(1)} unit="m" tone="primary" />
            <MetricCard label="তীব্রতা (I)" value={intensity.toExponential(2)} unit="W/m²" tone="warning" />
            <MetricCard label="শব্দস্তর (β)" value={decibel.toFixed(1)} unit="dB" tone={decibel > 85 ? 'danger' : 'success'} />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="তরঙ্গদৈর্ঘ্য (λ)" value={lambda.toFixed(2)} unit="m" tone="primary" />
            <MetricCard label="কম্পাঙ্ক (f)" value={freq.toFixed(2)} unit="Hz" />
            <MetricCard label="তরঙ্গবেগ (v)" value={waveSpeed.toFixed(1)} unit="m/s" tone="success" />
            <MetricCard label="পর্যায়কাল (T)" value={period.toFixed(2)} unit="s" />
            <MetricCard label="তরঙ্গসংখ্যা (k)" value={k.toFixed(2)} unit="rad/m" />
            <MetricCard label="কৌণিক ω" value={omega.toFixed(2)} unit="rad/s" />
            <MetricCard label="বিস্তার (A)" value={amp.toFixed(2)} unit="m" />
            <MetricCard label="দশা পার্থক্য Δφ" value={deltaPhi.toFixed(2)} unit="rad" tone="warning" />
          </div>
        )
      }
      controls={
        mode === 'sound' ? (
          <div className="space-y-4">
            <SliderControl label="উৎসের ক্ষমতা" symbol="P" value={powerW} min={0.01} max={5.0} step={0.05} unit="W" onChange={setPowerW} />
            <SliderControl label="শ্রোতার দূরত্ব" symbol="r" value={distanceM} min={1} max={25} step={0.5} unit="m" onChange={setDistanceM} hint="দূরত্ব ২ গুণ করলে তীব্রতা ¼ ও স্তর -6 dB হয়" />
          </div>
        ) : (
          <div className="space-y-4">
            <SliderControl label="বিস্তার" symbol="A" value={amp} min={0.2} max={1.8} step={0.1} unit="m" onChange={setAmp} />
            <SliderControl label="কম্পাঙ্ক" symbol="f" value={freq} min={0.5} max={4.0} step={0.1} unit="Hz" onChange={setFreq} />
            <SliderControl label="মাধ্যমে তরঙ্গবেগ" symbol="v" value={waveSpeed} min={2} max={12} step={0.5} unit="m/s" onChange={setWaveSpeed} hint="λ = v/f স্বয়ংক্রিয়ভাবে হিসাব হয়" />
            <SliderControl label="আদি দশা" symbol="φ" value={phaseDeg} min={0} max={360} step={15} unit="°" onChange={setPhaseDeg} />
            {mode === 'transverse' ? (
              <SliderControl label="কণাদ্বয়ের দূরত্ব" symbol="Δx" value={dxProbe} min={0.2} max={6.0} step={0.2} unit="m" onChange={setDxProbe} />
            ) : null}
            {mode === 'standing' ? (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <SliderControl label="২য় তরঙ্গের বিস্তার" symbol="A₂" value={amp2} min={0} max={1.8} step={0.1} unit="m" onChange={setAmp2} />
                <ToggleControl label="বিপরীতমুখী তরঙ্গ (Standing Wave)" checked={oppositeDir} onChange={setOppositeDir} />
              </div>
            ) : null}
          </div>
        )
      }
      graphs={
        <div className="space-y-3">
          <SegmentedTabs
            value={graphTab}
            onChange={setGraphTab}
            options={[
              { value: 'yx', label: 'সরণ-অবস্থান (y-x)' },
              { value: 'db', label: 'ডেসিবেল-দূরত্ব (β-r)' },
              { value: 'yt', label: 'তীব্রতা-দূরত্ব (I-r)' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'yx' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={yxData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="x" tick={{ fontSize: 11 }} unit="m" />
                  <YAxis domain={[-2, 2]} tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip />
                  <Line type="monotone" dataKey="y" name="y(x) (m)" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : graphTab === 'db' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={soundData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="r" tick={{ fontSize: 11 }} unit="m" />
                  <YAxis tick={{ fontSize: 11 }} unit="dB" />
                  <ReferenceLine x={Math.round(distanceM)} stroke="#dc2626" strokeDasharray="4 4" />
                  <Tooltip />
                  <Line type="monotone" dataKey="db" name="শব্দস্তর β (dB)" stroke="#0891b2" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={soundData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="r" tick={{ fontSize: 11 }} unit="m" />
                  <YAxis tick={{ fontSize: 11 }} unit="mW/m²" />
                  <ReferenceLine x={Math.round(distanceM)} stroke="#dc2626" strokeDasharray="4 4" />
                  <Tooltip />
                  <Line type="monotone" dataKey="I_mW" name="তীব্রতা I (mW/m²)" stroke="#d97706" strokeWidth={2.2} dot={false} />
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

export default Sim11WaveSound;
