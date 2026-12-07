import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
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
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type SysType = 'spring' | 'pendulum';

export const Sim10SHM: React.FC<Props> = ({ meta }) => {
  const [sys, setSys] = useState<SysType>('spring');
  const [mass, setMass] = useState(2.0);
  const [k, setK] = useState(32);
  const [length, setLength] = useState(1.2);
  const [g, setG] = useState(9.8);
  const [amp, setAmp] = useState(0.8); // meters (or radians*0.35 for pendulum small angle)
  const [phaseDeg, setPhaseDeg] = useState(0);
  const [dampingOn, setDampingOn] = useState(false);
  const [zeta, setZeta] = useState(0.08); // damping ratio < 1 (underdamped)

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [graphTab, setGraphTab] = useState<'xva' | 'energy' | 'phase'>('xva');

  const maxT = 10;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

  const omega0 = sys === 'spring' ? Math.sqrt(k / mass) : Math.sqrt(g / length);
  const effZeta = dampingOn ? zeta : 0;
  const omegaD = omega0 * Math.sqrt(Math.max(0.01, 1 - effZeta * effZeta));
  const T = (2 * Math.PI) / omega0;
  const freq = 1 / T;
  const phi = (phaseDeg * Math.PI) / 180;
  const kEff = sys === 'spring' ? k : (mass * g) / length;

  const evalState = (ti: number) => {
    const env = Math.exp(-effZeta * omega0 * ti);
    const arg = omegaD * ti + phi;
    const x = amp * env * Math.sin(arg);
    const v =
      amp *
      env *
      (-effZeta * omega0 * Math.sin(arg) + omegaD * Math.cos(arg));
    const a = -omega0 * omega0 * x - 2 * effZeta * omega0 * v;
    const U = 0.5 * kEff * x * x;
    const K = 0.5 * mass * v * v;
    return { x, v, a, U, K, E: U + K };
  };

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

  const cur = evalState(t);
  const eMax = Math.max(0.01, 0.5 * kEff * amp * amp);
  const vMax = omega0 * amp;
  const aMax = omega0 * omega0 * amp;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const barW = Math.min(145, w * 0.28);
      const sceneW = w - barW - 16;

      if (sys === 'spring') {
        const eqX = sceneW * 0.55;
        const midY = h * 0.54;
        const wallX = 28;
        const pxPerM = Math.min((sceneW - 140) / 2.8, 95);
        const bx = eqX + cur.x * pxPerM;

        // Extreme markers +A, -A and Equilibrium
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        [
          { x: eqX, label: 'x=0' },
          { x: eqX - amp * pxPerM, label: '-A' },
          { x: eqX + amp * pxPerM, label: '+A' },
        ].forEach((mItem) => {
          ctx.beginPath();
          ctx.moveTo(mItem.x, midY - 65);
          ctx.lineTo(mItem.x, midY + 46);
          ctx.stroke();
          ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
          ctx.font = '500 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(mItem.label, mItem.x, midY + 60);
        });
        ctx.restore();
        ctx.textAlign = 'left';

        // Wall & floor
        ctx.fillStyle = dark ? '#475569' : '#64748b';
        ctx.fillRect(wallX - 8, midY - 44, 8, 72);
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wallX, midY + 26);
        ctx.lineTo(sceneW - 16, midY + 26);
        ctx.stroke();

        // Zig-zag spring
        const endX = bx - 22;
        ctx.strokeStyle = '#9333ea';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(wallX, midY);
        const coils = 12;
        for (let i = 1; i < coils; i++) {
          ctx.lineTo(wallX + (i / coils) * (endX - wallX), midY + (i % 2 === 0 ? -12 : 12));
        }
        ctx.lineTo(endX, midY);
        ctx.stroke();

        // Mass block
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(bx - 22, midY - 22, 44, 44, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${mass}kg`, bx, midY + 4);
        ctx.textAlign = 'left';

        // Velocity & acceleration arrows
        drawArrow(ctx, bx, midY - 34, bx + Math.max(-70, Math.min(70, (cur.v / Math.max(0.5, vMax)) * 56)), midY - 34, '#059669', 2.4, 8, 'v');
        drawArrow(ctx, bx, midY - 52, bx + Math.max(-70, Math.min(70, (cur.a / Math.max(0.5, aMax)) * 56)), midY - 52, '#dc2626', 2.2, 7, 'a');
      } else {
        // Simple pendulum
        const pivX = sceneW * 0.5;
        const pivY = 38;
        const rodPx = Math.min(h - 95, 110 + length * 45);
        // Map amp (0.2..1.2) to small angle up to 24° for visual clarity while staying close to small-angle SHM
        const thetaMax = Math.min(0.45, amp * 0.35);
        const thetaCur = amp > 0 ? (cur.x / amp) * thetaMax : 0;

        // Pivot bar
        ctx.fillStyle = dark ? '#475569' : '#64748b';
        ctx.fillRect(pivX - 50, pivY - 6, 100, 6);

        // Equilibrium dashed line
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(pivX, pivY + rodPx + 24);
        ctx.stroke();
        ctx.restore();

        // Bob position
        const bx = pivX + Math.sin(thetaCur) * rodPx;
        const by = pivY + Math.cos(thetaCur) * rodPx;

        ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Tangent direction
        const tx = Math.cos(thetaCur);
        const ty = -Math.sin(thetaCur);
        const vLen = (cur.v / Math.max(0.5, vMax)) * 54;
        const aLen = (cur.a / Math.max(0.5, aMax)) * 48;
        drawArrow(ctx, bx, by, bx + tx * vLen, by + ty * vLen, '#059669', 2.4, 8, 'v');
        drawArrow(ctx, bx, by + 18, bx + tx * aLen, by + 18 + ty * aLen, '#dc2626', 2, 7, 'a');

        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillText(`θ_max = ${((thetaMax * 180) / Math.PI).toFixed(1)}° (sinθ ≈ θ)`, 16, 22);
      }

      // Live energy bar side panel
      const px = sceneW + 8;
      ctx.fillStyle = dark ? '#111827' : '#f8fafc';
      ctx.strokeStyle = dark ? '#1e293b' : '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(px, 16, barW, h - 32, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('শক্তি (Energy J)', px + 10, 34);

      const bars = [
        { l: 'K', v: cur.K, c: '#059669' },
        { l: 'U', v: cur.U, c: '#9333ea' },
        { l: 'E', v: cur.E, c: '#2563eb' },
      ];
      const maxH = h - 98;
      const bw = Math.max(18, (barW - 34) / 3 - 6);
      const baseY = h - 40;
      bars.forEach((b, i) => {
        const bx = px + 14 + i * (bw + 8);
        const bh = Math.max(2, Math.min(1, b.v / eMax) * maxH);
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.roundRect(bx, baseY - bh, bw, bh, [3, 3, 0, 0]);
        ctx.fill();
        ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b.l, bx + bw / 2, baseY + 14);
        ctx.font = '500 9px "IBM Plex Mono", monospace';
        ctx.fillText(b.v.toFixed(1), bx + bw / 2, baseY - bh - 5);
      });
      ctx.textAlign = 'left';
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [sys, cur, amp, mass, length, vMax, aMax, eMax]);

  const series = useMemo(() => {
    const n = 100;
    return Array.from({ length: n + 1 }, (_, i) => {
      const ti = (i / n) * Math.min(maxT, Math.max(4, T * 3));
      const s = evalState(ti);
      return {
        t: Number(ti.toFixed(2)),
        x: Number(s.x.toFixed(3)),
        v: Number(s.v.toFixed(2)),
        a: Number(s.a.toFixed(2)),
        K: Number(s.K.toFixed(2)),
        U: Number(s.U.toFixed(2)),
        E: Number(s.E.toFixed(2)),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sys, mass, k, length, g, amp, phaseDeg, dampingOn, zeta]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'সরণ ও ত্বরণ (SHM শর্ত)',
      latex: 'x = A\\sin(\\omega t + \\phi), \\quad a = -\\omega^2 x',
      substitutedLatex: `a = -(${omega0.toFixed(2)})^2(${cur.x.toFixed(2)})`,
      resultText: `x = ${cur.x.toFixed(3)} m  ·  v = ${cur.v.toFixed(2)} m/s  ·  a = ${cur.a.toFixed(2)} m/s²`,
      conditionNoteBn: dampingOn ? 'Damping সক্রিয়: বিস্তার সময়ের সাথে e^(-ζω₀t) হারে কমছে।' : 'আদর্শ SHM: ত্বরণ সর্বদা সমতাবস্থানের দিকে।',
    },
    {
      labelBn: sys === 'spring' ? 'স্প্রিং-মাস পর্যায়কাল' : 'সরল দোলকের পর্যায়কাল',
      latex: sys === 'spring' ? 'T = 2\\pi\\sqrt{\\frac{m}{k}}' : 'T = 2\\pi\\sqrt{\\frac{\\ell}{g}}',
      substitutedLatex: sys === 'spring' ? `T = 2\\pi\\sqrt{\\frac{${mass}}{${k}}}` : `T = 2\\pi\\sqrt{\\frac{${length}}{${g}}}`,
      resultText: `T = ${T.toFixed(3)} s  ·  f = ${freq.toFixed(3)} Hz  ·  ω = ${omega0.toFixed(2)} rad/s`,
      conditionNoteBn: 'বিস্তার A বদলালেও আদর্শ পর্যায়কাল T অপরিবর্তিত থাকে।',
    },
    {
      labelBn: 'মোট যান্ত্রিক শক্তি',
      latex: 'E = K + U = \\frac{1}{2}kA^2',
      substitutedLatex: `E = ${cur.K.toFixed(2)} + ${cur.U.toFixed(2)}`,
      resultText: `E = ${cur.E.toFixed(2)} J (সর্বোচ্চ আদি E₀ = ${eMax.toFixed(2)} J)`,
      conditionNoteBn: dampingOn ? 'Damping থাকায় মোট যান্ত্রিক শক্তি ক্ষয় হচ্ছে।' : 'আদর্শ অবস্থায় মোট শক্তি ধ্রুব।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        { label: 'আদর্শ স্প্রিং', onApply: () => { setSys('spring'); setMass(2); setK(32); setAmp(0.8); setDampingOn(false); setT(0); setIsPlaying(true); } },
        { label: 'ড্যাম্পড স্প্রিং (Spiral)', onApply: () => { setSys('spring'); setMass(2); setK(32); setAmp(1.0); setDampingOn(true); setZeta(0.1); setGraphTab('phase'); setT(0); setIsPlaying(true); } },
        { label: 'সেকেন্ড দোলক (T≈2s)', onApply: () => { setSys('pendulum'); setLength(0.99); setG(9.8); setDampingOn(false); setT(0); setIsPlaying(true); } },
      ]}
      canvas={
        <div className="h-[290px] sm:h-[330px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Simple harmonic motion canvas" />
        </div>
      }
      playback={
        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <SegmentedTabs
              value={sys}
              onChange={(s) => { setSys(s); setT(0); }}
              options={[
                { value: 'spring', label: 'স্প্রিং-মাস সিস্টেম' },
                { value: 'pendulum', label: 'সরল দোলক (Pendulum)' },
              ]}
            />
          </div>
          <PlaybackBar
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onReset={() => { setIsPlaying(false); setT(0); }}
            onStepBack={() => { setIsPlaying(false); setT((p) => Math.max(0, p - 0.1)); }}
            onStepForward={() => { setIsPlaying(false); setT((p) => Math.min(maxT, p + 0.1)); }}
            speed={speed}
            onSpeedChange={setSpeed}
            time={t}
            maxTime={maxT}
            onScrub={(nt) => { setIsPlaying(false); setT(nt); }}
          />
        </div>
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="সরণ (x)" value={cur.x.toFixed(3)} unit="m" tone="primary" />
          <MetricCard label="বেগ (v)" value={cur.v.toFixed(2)} unit="m/s" tone="success" />
          <MetricCard label="ত্বরণ (a)" value={cur.a.toFixed(2)} unit="m/s²" tone="danger" />
          <MetricCard label="পর্যায়কাল (T)" value={T.toFixed(3)} unit="s" />
          <MetricCard label="কম্পাঙ্ক (f)" value={freq.toFixed(3)} unit="Hz" />
          <MetricCard label="কৌণিক ω" value={omega0.toFixed(2)} unit="rad/s" />
          <MetricCard label="গতিশক্তি (K)" value={cur.K.toFixed(2)} unit="J" />
          <MetricCard label="বিভবশক্তি (U)" value={cur.U.toFixed(2)} unit="J" />
        </div>
      }
      controls={
        <div className="space-y-4">
          {sys === 'spring' ? (
            <>
              <SliderControl label="ভর" symbol="m" value={mass} min={0.5} max={10} step={0.5} unit="kg" onChange={setMass} />
              <SliderControl label="স্প্রিং ধ্রুবক" symbol="k" value={k} min={5} max={120} step={1} unit="N/m" onChange={setK} />
            </>
          ) : (
            <>
              <SliderControl label="দোলকের দৈর্ঘ্য" symbol="ℓ" value={length} min={0.3} max={4.0} step={0.05} unit="m" onChange={setLength} />
              <SliderControl label="অভিকর্ষজ ত্বরণ" symbol="g" value={g} min={1.6} max={15} step={0.1} unit="m/s²" onChange={setG} />
              <SliderControl label="ববের ভর (T-এ প্রভাব নেই)" symbol="m" value={mass} min={0.5} max={5} step={0.5} unit="kg" onChange={setMass} />
            </>
          )}
          <SliderControl label="বিস্তার" symbol="A" value={amp} min={0.2} max={1.2} step={0.05} unit="m" onChange={setAmp} />
          <SliderControl label="আদি দশা" symbol="φ" value={phaseDeg} min={0} max={360} step={15} unit="°" onChange={setPhaseDeg} />
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <ToggleControl
              label="Damping চালু (বাস্তব দোলন)"
              description="Phase diagram-এ উপবৃত্তের বদলে সর্পিল দেখো"
              checked={dampingOn}
              onChange={(c) => { setDampingOn(c); setT(0); }}
            />
            {dampingOn ? (
              <SliderControl label="ড্যাম্পিং অনুপাত" symbol="ζ" value={zeta} min={0.02} max={0.35} step={0.01} onChange={(v) => { setZeta(v); setT(0); }} />
            ) : null}
          </div>
        </div>
      }
      graphs={
        <div className="space-y-3">
          <SegmentedTabs
            value={graphTab}
            onChange={setGraphTab}
            options={[
              { value: 'xva', label: 'x-t, v-t, a-t' },
              { value: 'energy', label: 'শক্তি-সময় (K, U, E)' },
              { value: 'phase', label: 'Phase Diagram (v vs x)' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'xva' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="x" name="x (m)" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="v" name="v (m/s)" stroke="#059669" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : graphTab === 'energy' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} unit="J" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="K" name="K (J)" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="U" name="U (J)" stroke="#9333ea" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="E" name="E_total (J)" stroke="#2563eb" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis type="number" dataKey="x" name="সরণ x" unit="m" tick={{ fontSize: 11 }} />
                  <YAxis type="number" dataKey="v" name="বেগ v" unit="m/s" tick={{ fontSize: 11 }} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter name="Phase trajectory (x, v)" data={series} fill="#9333ea" line={{ stroke: '#9333ea', strokeWidth: 2 }} shape={() => <g />} isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim10SHM;
