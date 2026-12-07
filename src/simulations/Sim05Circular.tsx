import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
} from '../components/SimControls';
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type Shape = 'disk' | 'ring' | 'sphere' | 'point';

const SHAPE_INFO: Record<Shape, { label: string; factor: number; latex: string }> = {
  disk: { label: 'নিরেট ডিস্ক (½mr²)', factor: 0.5, latex: '\\frac{1}{2}mr^2' },
  ring: { label: 'পাতলা রিং (mr²)', factor: 1.0, latex: 'mr^2' },
  sphere: { label: 'নিরেট গোলক (⅖mr²)', factor: 0.4, latex: '\\frac{2}{5}mr^2' },
  point: { label: 'বিন্দু ভর (mr²)', factor: 1.0, latex: 'mr^2' },
};

export const Sim05Circular: React.FC<Props> = ({ meta }) => {
  const [shape, setShape] = useState<Shape>('disk');
  const [mass, setMass] = useState(4);
  const [radius, setRadius] = useState(1.5);
  const [omega0, setOmega0] = useState(1.5);
  const [force, setForce] = useState(4);
  const [leverFrac, setLeverFrac] = useState(1.0); // fraction of radius

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [graphTab, setGraphTab] = useState<'kin' | 'tau-alpha'>('kin');

  const maxT = 10;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

  const I = SHAPE_INFO[shape].factor * mass * radius * radius;
  const leverArm = radius * leverFrac;
  const torque = leverArm * force;
  const alpha = I > 0 ? torque / I : 0;

  useEffect(() => {
    if (!isPlaying) {
      lastTsRef.current = null;
      return;
    }
    const tick = (ts: number) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000) * speed;
      lastTsRef.current = ts;
      setT((prev) => (prev + dt) % maxT);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, speed]);

  const omega = omega0 + alpha * t;
  const theta = omega0 * t + 0.5 * alpha * t * t;
  const v = radius * omega;
  const at = radius * alpha;
  const ac = omega * omega * radius;
  const Fc = mass * ac;
  const Krot = 0.5 * I * omega * omega;
  const L = I * omega;
  const freq = Math.abs(omega) / (2 * Math.PI);
  const period = freq > 1e-4 ? 1 / freq : Infinity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const cx = w * 0.5;
      const cy = h * 0.52;
      const pxR = Math.min(w, h) * 0.14 * (radius / 1.0);
      const drawR = Math.max(46, Math.min(Math.min(w, h) * 0.36, pxR));

      // Draw shape body
      ctx.save();
      if (shape === 'disk') {
        ctx.fillStyle = dark ? 'rgba(37,99,235,0.22)' : 'rgba(37,99,235,0.12)';
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (shape === 'ring') {
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
        ctx.stroke();
      } else if (shape === 'sphere') {
        const grad = ctx.createRadialGradient(cx - drawR * 0.3, cy - drawR * 0.3, 6, cx, cy, drawR);
        grad.addColorStop(0, dark ? '#60a5fa' : '#93c5fd');
        grad.addColorStop(1, dark ? '#1e3a8a' : '#2563eb');
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        // Point mass orbit circle + rod
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      // Spokes for visual rotation feedback
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.45)' : 'rgba(51,65,85,0.3)';
      ctx.lineWidth = 1.5;
      const spokeCount = shape === 'point' ? 1 : 4;
      for (let i = 0; i < spokeCount; i++) {
        const a = -theta + (i * Math.PI * 2) / spokeCount;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * drawR, cy + Math.sin(a) * drawR);
        ctx.stroke();
      }

      // Center pivot
      ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();

      // Marked point on rim (CCW positive for +omega)
      const rimAng = -theta;
      const px = cx + Math.cos(rimAng) * drawR;
      const py = cy + Math.sin(rimAng) * drawR;

      // Tangent unit vector for CCW: (sin(theta), -cos(theta)) in canvas coords
      const tx = Math.sin(theta);
      const ty = -Math.cos(theta);
      // Inward radial unit vector
      const rx = -Math.cos(rimAng);
      const ry = -Math.sin(rimAng);

      // Tangential velocity arrow (green)
      const vLen = Math.max(-75, Math.min(75, v * 5));
      drawArrow(ctx, px, py, px + tx * vLen, py + ty * vLen, '#059669', 2.5, 8, 'v');

      // Centripetal acceleration arrow (crimson, inward)
      const acLen = Math.min(drawR * 0.9, Math.max(12, ac * 1.4));
      if (Math.abs(omega) > 0.05) {
        drawArrow(ctx, px, py, px + rx * acLen, py + ry * acLen, '#dc2626', 2.5, 8, 'a_c');
      }

      // Applied tangential force arrow at lever arm (amber)
      if (Math.abs(force) > 0.1) {
        const fx = cx + Math.cos(rimAng) * (drawR * leverFrac);
        const fy = cy + Math.sin(rimAng) * (drawR * leverFrac);
        const fLen = Math.max(-55, Math.min(55, force * 3.5));
        drawArrow(ctx, fx, fy, fx + tx * fLen, fy + ty * fLen, '#d97706', 2.2, 7, 'F');
      }

      // Rim marker ball
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(px, py, shape === 'point' ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? '#0f172a' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillText(`সবুজ = v (স্পর্শক) · লাল = a_c (কেন্দ্রমুখী) · হলুদ = F (টর্ক)`, 16, 22);
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [shape, radius, theta, v, ac, omega, force, leverFrac]);

  const kinData = useMemo(() => {
    return Array.from({ length: 41 }, (_, i) => {
      const ti = (i / 40) * maxT;
      return {
        t: Number(ti.toFixed(2)),
        theta: Number((omega0 * ti + 0.5 * alpha * ti * ti).toFixed(2)),
        omega: Number((omega0 + alpha * ti).toFixed(2)),
        alpha: Number(alpha.toFixed(2)),
      };
    });
  }, [omega0, alpha]);

  const tauAlphaData = useMemo(() => {
    return Array.from({ length: 21 }, (_, i) => {
      const tauVal = -15 + i * 1.5;
      return {
        alpha: Number((tauVal / Math.max(0.01, I)).toFixed(2)),
        tau: Number(tauVal.toFixed(2)),
      };
    });
  }, [I]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'জড়তার ভ্রামক ও টর্ক (Moment of Inertia & Torque)',
      latex: `I = ${SHAPE_INFO[shape].latex}, \\quad \\tau = r_{\\perp} F = I\\alpha`,
      substitutedLatex: `I = ${SHAPE_INFO[shape].factor}(${mass})(${radius}^2),\\; \\alpha = \\frac{${torque.toFixed(2)}}{${I.toFixed(2)}}`,
      resultText: `I = ${I.toFixed(2)} kg·m²  ·  τ = ${torque.toFixed(2)} N·m  ·  α = ${alpha.toFixed(2)} rad/s²`,
      conditionNoteBn: 'নির্দিষ্ট ঘূর্ণন অক্ষ ও rigid body মডেল।',
    },
    {
      labelBn: 'কেন্দ্রাভিমুখী ত্বরণ ও বল',
      latex: 'a_c = \\frac{v^2}{r} = \\omega^2 r, \\quad F_c = m\\omega^2 r',
      substitutedLatex: `a_c = (${omega.toFixed(2)})^2(${radius}),\\; F_c = (${mass})(${ac.toFixed(2)})`,
      resultText: `a_c = ${ac.toFixed(2)} m/s²  ·  F_c = ${Fc.toFixed(2)} N`,
      conditionNoteBn: 'ω দ্বিগুণ হলে a_c ও F_c চারগুণ হয়।',
    },
    {
      labelBn: 'ঘূর্ণন গতিশক্তি ও কৌণিক ভরবেগ',
      latex: 'K_{\\text{rot}} = \\frac{1}{2}I\\omega^2, \\quad L = I\\omega',
      substitutedLatex: `K_{\\text{rot}} = 0.5(${I.toFixed(2)})(${omega.toFixed(2)})^2`,
      resultText: `K_rot = ${Krot.toFixed(2)} J  ·  L = ${L.toFixed(2)} kg·m²/s`,
      conditionNoteBn: 'L = Iω সুপারিশকৃত সংযোগ সূত্র।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        {
          label: 'সমকৌণিক বেগ (τ = 0)',
          onApply: () => {
            setShape('disk');
            setOmega0(3);
            setForce(0);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'ডিস্ক বনাম রিং (টর্ক)',
          onApply: () => {
            setShape('ring');
            setMass(4);
            setRadius(1.5);
            setOmega0(0);
            setForce(6);
            setLeverFrac(1);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'বিপরীত টর্ক (ব্রেক)',
          onApply: () => {
            setShape('disk');
            setOmega0(6);
            setForce(-5);
            setT(0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[300px] sm:h-[340px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Circular and rotational motion canvas" />
        </div>
      }
      playback={
        <PlaybackBar
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onReset={() => {
            setIsPlaying(false);
            setT(0);
          }}
          onStepBack={() => {
            setIsPlaying(false);
            setT((p) => Math.max(0, p - 0.15));
          }}
          onStepForward={() => {
            setIsPlaying(false);
            setT((p) => Math.min(maxT, p + 0.15));
          }}
          speed={speed}
          onSpeedChange={setSpeed}
          time={t}
          maxTime={maxT}
          onScrub={(nt) => {
            setIsPlaying(false);
            setT(nt);
          }}
        />
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="কৌণিক বেগ (ω)" value={omega.toFixed(2)} unit="rad/s" tone="primary" />
          <MetricCard label="কৌণিক ত্বরণ (α)" value={alpha.toFixed(2)} unit="rad/s²" tone="warning" />
          <MetricCard label="রৈখিক বেগ (v)" value={v.toFixed(2)} unit="m/s" tone="success" />
          <MetricCard label="কেন্দ্রমুখী a_c" value={ac.toFixed(2)} unit="m/s²" tone="danger" />
          <MetricCard label="জড়তার ভ্রামক (I)" value={I.toFixed(2)} unit="kg·m²" />
          <MetricCard label="টর্ক (τ)" value={torque.toFixed(2)} unit="N·m" />
          <MetricCard label="ঘূর্ণন শক্তি K_rot" value={Krot.toFixed(1)} unit="J" />
          <MetricCard label="পর্যায়কাল / কম্পাঙ্ক" value={Number.isFinite(period) ? period.toFixed(2) : '∞'} unit={Number.isFinite(period) ? `s (${freq.toFixed(2)}Hz)` : 's'} />
        </div>
      }
      controls={
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              বস্তুর জ্যামিতি (Mass Distribution)
            </label>
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as Shape)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              {(Object.keys(SHAPE_INFO) as Shape[]).map((k) => (
                <option key={k} value={k}>
                  {SHAPE_INFO[k].label}
                </option>
              ))}
            </select>
          </div>
          <SliderControl label="ভর" symbol="m" value={mass} min={1} max={12} step={0.5} unit="kg" onChange={setMass} />
          <SliderControl label="ব্যাসার্ধ" symbol="r" value={radius} min={0.5} max={3} step={0.1} unit="m" onChange={setRadius} />
          <SliderControl label="আদি কৌণিক বেগ" symbol="ω₀" value={omega0} min={-6} max={8} step={0.5} unit="rad/s" onChange={(v) => { setOmega0(v); setT(0); }} />
          <SliderControl label="প্রয়োগকৃত স্পর্শক বল" symbol="F" value={force} min={-12} max={12} step={0.5} unit="N" onChange={setForce} />
          <SliderControl label="বলের বাহু (r⊥ / r)" symbol="frac" value={leverFrac} min={0.1} max={1.0} step={0.05} onChange={setLeverFrac} hint={`r⊥ = ${leverArm.toFixed(2)} m · স্পর্শক a_t = ${at.toFixed(2)} m/s²`} />
        </div>
      }
      graphs={
        <div className="space-y-3">
          <SegmentedTabs
            value={graphTab}
            onChange={setGraphTab}
            options={[
              { value: 'kin', label: 'ω-t ও α-t গ্রাফ' },
              { value: 'tau-alpha', label: 'টর্ক বনাম কৌণিক ত্বরণ (ঢাল = I)' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'kin' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={kinData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="omega" name="ω (rad/s)" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="alpha" name="α (rad/s²)" stroke="#d97706" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tauAlphaData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="alpha" tick={{ fontSize: 11 }} unit=" rad/s²" />
                  <YAxis tick={{ fontSize: 11 }} unit=" N·m" />
                  <Tooltip />
                  <Line type="linear" dataKey="tau" name={`টর্ক τ (ঢাল I = ${I.toFixed(2)} kg·m²)`} stroke="#7c3aed" strokeWidth={2.4} dot={false} />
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

export default Sim05Circular;
