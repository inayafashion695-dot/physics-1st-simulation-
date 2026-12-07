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
  ToggleControl,
} from '../components/SimControls';
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

interface TrajPoint {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  v: number;
}

function simulateProjectile(
  u: number,
  angleDeg: number,
  y0: number,
  g: number,
  airDrag: boolean,
  dragCoeff: number
): { points: TrajPoint[]; flightTime: number; maxHeight: number; range: number; apex: TrajPoint } {
  const rad = (angleDeg * Math.PI) / 180;
  const vx0 = u * Math.cos(rad);
  const vy0 = u * Math.sin(rad);

  if (!airDrag) {
    // Exact analytic solution
    const disc = vy0 * vy0 + 2 * g * y0;
    const T = (vy0 + Math.sqrt(Math.max(0, disc))) / g;
    const steps = 120;
    const points: TrajPoint[] = [];
    let apex: TrajPoint = { t: 0, x: 0, y: y0, vx: vx0, vy: vy0, v: u };
    for (let i = 0; i <= steps; i++) {
      const ti = (i / steps) * T;
      const x = vx0 * ti;
      const y = Math.max(0, y0 + vy0 * ti - 0.5 * g * ti * ti);
      const vy = vy0 - g * ti;
      const pt: TrajPoint = { t: ti, x, y, vx: vx0, vy, v: Math.hypot(vx0, vy) };
      if (pt.y > apex.y) apex = pt;
      points.push(pt);
    }
    const tApex = vy0 > 0 ? vy0 / g : 0;
    const exactMaxH = y0 + (vy0 > 0 ? (vy0 * vy0) / (2 * g) : 0);
    apex = {
      t: tApex,
      x: vx0 * tApex,
      y: exactMaxH,
      vx: vx0,
      vy: 0,
      v: Math.abs(vx0),
    };
    return {
      points,
      flightTime: T,
      maxHeight: exactMaxH,
      range: vx0 * T,
      apex,
    };
  }

  // RK4 numerical integration with quadratic drag a_drag = -k * |v| * v
  const dt = 0.01;
  const k = dragCoeff;
  const deriv = (vx: number, vy: number) => {
    const spd = Math.hypot(vx, vy);
    return { ax: -k * spd * vx, ay: -g - k * spd * vy };
  };

  let t = 0;
  let x = 0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  const raw: TrajPoint[] = [{ t, x, y, vx, vy, v: Math.hypot(vx, vy) }];
  let apex = raw[0];

  for (let step = 0; step < 3000; step++) {
    const d1 = deriv(vx, vy);
    const d2 = deriv(vx + 0.5 * dt * d1.ax, vy + 0.5 * dt * d1.ay);
    const d3 = deriv(vx + 0.5 * dt * d2.ax, vy + 0.5 * dt * d2.ay);
    const d4 = deriv(vx + dt * d3.ax, vy + dt * d3.ay);

    const nx = x + (dt / 6) * (vx + 2 * (vx + 0.5 * dt * d1.ax) + 2 * (vx + 0.5 * dt * d2.ax) + (vx + dt * d3.ax));
    const ny = y + (dt / 6) * (vy + 2 * (vy + 0.5 * dt * d1.ay) + 2 * (vy + 0.5 * dt * d2.ay) + (vy + dt * d3.ay));
    const nvx = vx + (dt / 6) * (d1.ax + 2 * d2.ax + 2 * d3.ax + d4.ax);
    const nvy = vy + (dt / 6) * (d1.ay + 2 * d2.ay + 2 * d3.ay + d4.ay);
    const nt = t + dt;

    if (ny <= 0 && nt > dt) {
      const frac = y / Math.max(1e-6, y - ny);
      const landT = t + frac * dt;
      const landX = x + frac * (nx - x);
      const landVx = vx + frac * (nvx - vx);
      const landVy = vy + frac * (nvy - vy);
      raw.push({ t: landT, x: landX, y: 0, vx: landVx, vy: landVy, v: Math.hypot(landVx, landVy) });
      break;
    }

    t = nt;
    x = nx;
    y = ny;
    vx = nvx;
    vy = nvy;
    const pt: TrajPoint = { t, x, y, vx, vy, v: Math.hypot(vx, vy) };
    if (pt.y > apex.y) apex = pt;
    if (step % 2 === 0) raw.push(pt);
  }

  const last = raw[raw.length - 1];
  return { points: raw, flightTime: last.t, maxHeight: apex.y, range: last.x, apex };
}

function sampleAtTime(points: TrajPoint[], t: number): TrajPoint {
  if (points.length === 0) return { t: 0, x: 0, y: 0, vx: 0, vy: 0, v: 0 };
  if (t <= 0) return points[0];
  const last = points[points.length - 1];
  if (t >= last.t) return last;
  for (let i = 1; i < points.length; i++) {
    if (points[i].t >= t) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const f = (t - p0.t) / Math.max(1e-6, p1.t - p0.t);
      const vx = p0.vx + f * (p1.vx - p0.vx);
      const vy = p0.vy + f * (p1.vy - p0.vy);
      return {
        t,
        x: p0.x + f * (p1.x - p0.x),
        y: p0.y + f * (p1.y - p0.y),
        vx,
        vy,
        v: Math.hypot(vx, vy),
      };
    }
  }
  return last;
}

export const Sim04Projectile: React.FC<Props> = ({ meta }) => {
  const [u, setU] = useState(25);
  const [angle, setAngle] = useState(45);
  const [y0, setY0] = useState(0);
  const [g, setG] = useState(9.8);
  const [airDrag, setAirDrag] = useState(false);
  const [dragCoeff, setDragCoeff] = useState(0.015);

  const [compare, setCompare] = useState(false);
  const [uB, setUB] = useState(25);
  const [angleB, setAngleB] = useState(30);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [graphTab, setGraphTab] = useState<'yx' | 'yt' | 'vt'>('yx');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

  const simA = useMemo(
    () => simulateProjectile(u, angle, y0, g, airDrag, dragCoeff),
    [u, angle, y0, g, airDrag, dragCoeff]
  );
  const simIdealRef = useMemo(
    () => (airDrag ? simulateProjectile(u, angle, y0, g, false, 0) : null),
    [airDrag, u, angle, y0, g]
  );
  const simB = useMemo(
    () => (compare ? simulateProjectile(uB, angleB, y0, g, airDrag, dragCoeff) : null),
    [compare, uB, angleB, y0, g, airDrag, dragCoeff]
  );

  const maxT = Math.max(simA.flightTime, simB?.flightTime ?? 0, 0.1);

  useEffect(() => {
    if (!isPlaying) {
      lastTsRef.current = null;
      return;
    }
    const tick = (ts: number) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000) * speed;
      lastTsRef.current = ts;
      setT((prev) => {
        const next = prev + dt;
        if (next >= maxT) {
          setIsPlaying(false);
          return maxT;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, speed, maxT]);

  const curA = useMemo(() => sampleAtTime(simA.points, t), [simA.points, t]);
  const curB = useMemo(() => (simB ? sampleAtTime(simB.points, t) : null), [simB, t]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const padL = 44;
      const padR = 28;
      const padT = 32;
      const padB = 40;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      const worldX = Math.max(15, simA.range, simB?.range ?? 0, simIdealRef?.range ?? 0) * 1.12;
      const worldY = Math.max(10, simA.maxHeight, simB?.maxHeight ?? 0, simIdealRef?.maxHeight ?? 0, y0 + 2) * 1.18;

      const toX = (x: number) => padL + (x / worldX) * plotW;
      const toY = (y: number) => h - padB - (y / worldY) * plotH;

      // Ground
      ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padL - 8, toY(0));
      ctx.lineTo(w - padR + 8, toY(0));
      ctx.stroke();

      // Launch platform if y0 > 0
      if (y0 > 0) {
        ctx.fillStyle = dark ? '#1e293b' : '#e2e8f0';
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.fillRect(padL - 18, toY(y0), 22, toY(0) - toY(y0));
        ctx.strokeRect(padL - 18, toY(y0), 22, toY(0) - toY(y0));
      }

      // Dashed ideal comparison when air drag is ON
      if (simIdealRef) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = dark ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        simIdealRef.points.forEach((p, i) => {
          if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
          else ctx.lineTo(toX(p.x), toY(p.y));
        });
        ctx.stroke();
        ctx.restore();
      }

      // Compare Launch B full dashed path
      if (simB) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = 'rgba(5,150,105,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        simB.points.forEach((p, i) => {
          if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
          else ctx.lineTo(toX(p.x), toY(p.y));
        });
        ctx.stroke();
        ctx.restore();

        if (curB) {
          ctx.fillStyle = '#059669';
          ctx.beginPath();
          ctx.arc(toX(curB.x), toY(curB.y), 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Launch A faint full path + solid traced path
      ctx.strokeStyle = dark ? 'rgba(59,130,246,0.28)' : 'rgba(37,99,235,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      simA.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
        else ctx.lineTo(toX(p.x), toY(p.y));
      });
      ctx.stroke();

      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      simA.points.forEach((p, i) => {
        if (p.t > t) return;
        if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
        else ctx.lineTo(toX(p.x), toY(p.y));
      });
      ctx.lineTo(toX(curA.x), toY(curA.y));
      ctx.stroke();

      // Apex marker (vy = 0)
      const ax = toX(simA.apex.x);
      const ay = toY(simA.apex.y);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.fillText(`H=${simA.maxHeight.toFixed(1)}m (vy=0)`, Math.min(w - 130, ax + 6), Math.max(16, ay - 6));

      // Range marker
      const rx = toX(simA.range);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(rx - 1, toY(0) - 6, 2, 12);
      ctx.textAlign = 'center';
      ctx.fillText(`R=${simA.range.toFixed(1)}m`, rx, toY(0) + 20);
      ctx.textAlign = 'left';

      // Velocity component arrows on Ball A
      const bx = toX(curA.x);
      const by = toY(curA.y);
      const vScale = 2.2;
      drawArrow(ctx, bx, by, bx + curA.vx * vScale, by, '#059669', 2, 7, `vx=${curA.vx.toFixed(1)}`, { dy: 13 });
      drawArrow(ctx, bx, by, bx, by - curA.vy * vScale, '#d97706', 2, 7, `vy=${curA.vy.toFixed(1)}`, { dx: 6, dy: 0 });
      drawArrow(ctx, bx, by, bx + curA.vx * vScale, by - curA.vy * vScale, '#dc2626', 2.2, 8);

      // Projectile A sphere
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? '#0f172a' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top legend
      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.fillText(
        airDrag ? 'মোড: বাস্তব (RK4 বায়ুপ্রতিরোধ) · ড্যাশড = আদর্শ পথ' : 'মোড: আদর্শ (বায়ুপ্রতিরোধ শূন্য)',
        padL,
        18
      );
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [simA, simB, simIdealRef, curA, curB, t, y0, airDrag]);

  const simpleFormulaValid = !airDrag && y0 === 0;
  const rad = (angle * Math.PI) / 180;

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'বেগের উপাংশ (Velocity Components)',
      latex: 'v_x = u\\cos\\theta, \\quad v_y = u\\sin\\theta - gt',
      substitutedLatex: `v_x = ${u}\\cos ${angle}^\\circ,\\; v_y = ${u}\\sin ${angle}^\\circ - (${g})(${t.toFixed(2)})`,
      resultText: `vx = ${curA.vx.toFixed(2)} m/s  ·  vy = ${curA.vy.toFixed(2)} m/s  ·  |v| = ${curA.v.toFixed(2)} m/s`,
      conditionNoteBn: airDrag ? 'বায়ুপ্রতিরোধ চালু থাকায় মানগুলো RK4 numerical integration থেকে এসেছে।' : 'আদর্শ ক্ষেত্রে vx সর্বদা ধ্রুব থাকে।',
      isApplicable: !airDrag,
    },
    {
      labelBn: 'উড্ডয়নকাল (সমতল ভূমি সূত্র)',
      latex: 'T = \\frac{2u\\sin\\theta}{g}',
      substitutedLatex: `T = \\frac{2(${u})\\sin ${angle}^\\circ}{${g}}`,
      resultText: simpleFormulaValid
        ? `T = ${simA.flightTime.toFixed(2)} s`
        : `প্রকৃত T = ${simA.flightTime.toFixed(2)} s (সরল সূত্র: ${((2 * u * Math.sin(rad)) / g).toFixed(2)} s)`,
      conditionNoteBn: simpleFormulaValid
        ? 'y₀ = 0 এবং বায়ুপ্রতিরোধ শূন্য—সরল সূত্র প্রযোজ্য।'
        : 'সতর্কতা: y₀ > 0 বা বায়ুপ্রতিরোধ থাকলে এই সরল সূত্র সরাসরি ব্যবহার করা যাবে না!',
      isApplicable: simpleFormulaValid,
    },
    {
      labelBn: 'আনুভূমিক পাল্লা (সমতল ভূমি সূত্র)',
      latex: 'R = \\frac{u^2\\sin 2\\theta}{g}',
      substitutedLatex: `R = \\frac{${u}^2 \\sin ${2 * angle}^\\circ}{${g}}`,
      resultText: simpleFormulaValid
        ? `R = ${simA.range.toFixed(2)} m`
        : `প্রকৃত R = ${simA.range.toFixed(2)} m (সরল সূত্র: ${((u * u * Math.sin(2 * rad)) / g).toFixed(2)} m)`,
      conditionNoteBn: 'সমতল ভূমিতে θ = 45° হলে পাল্লা সর্বোচ্চ।',
      isApplicable: simpleFormulaValid,
    },
    {
      labelBn: 'সাধারণ অবস্থান সমীকরণ (ভিন্ন উচ্চতাসহ)',
      latex: 'y = y_0 + (u\\sin\\theta)t - \\frac{1}{2}gt^2',
      substitutedLatex: `y = ${y0} + (${(u * Math.sin(rad)).toFixed(1)})(${t.toFixed(2)}) - 0.5(${g})(${t.toFixed(2)})^2`,
      resultText: `x = ${curA.x.toFixed(2)} m  ·  y = ${curA.y.toFixed(2)} m`,
      conditionNoteBn: 'যেকোনো প্রাথমিক উচ্চতা y₀-এর জন্য প্রযোজ্য (আদর্শ)।',
      isRecommended: y0 > 0,
    },
  ];

  const chartData = useMemo(() => {
    const stride = Math.max(1, Math.floor(simA.points.length / 60));
    return simA.points
      .filter((_, i) => i % stride === 0 || i === simA.points.length - 1)
      .map((p) => ({
        t: Number(p.t.toFixed(2)),
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        vx: Number(p.vx.toFixed(2)),
        vy: Number(p.vy.toFixed(2)),
      }));
  }, [simA.points]);

  return (
    <SimulationShell
      meta={meta}
      presets={[
        {
          label: 'সর্বোচ্চ পাল্লা (45°)',
          onApply: () => {
            setU(25);
            setAngle(45);
            setY0(0);
            setAirDrag(false);
            setCompare(false);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'পূরক কোণ (30° vs 60°)',
          onApply: () => {
            setU(25);
            setAngle(60);
            setY0(0);
            setAirDrag(false);
            setCompare(true);
            setUB(25);
            setAngleB(30);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'ছাদ থেকে আনুভূমিক (0°)',
          onApply: () => {
            setU(18);
            setAngle(0);
            setY0(20);
            setAirDrag(false);
            setCompare(false);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'বায়ুপ্রতিরোধ (Real)',
          onApply: () => {
            setU(30);
            setAngle(45);
            setY0(0);
            setAirDrag(true);
            setDragCoeff(0.02);
            setCompare(false);
            setT(0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[300px] sm:h-[350px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Projectile motion trajectory canvas" />
        </div>
      }
      playback={
        <PlaybackBar
          isPlaying={isPlaying}
          onTogglePlay={() => {
            if (t >= maxT - 0.01) setT(0);
            setIsPlaying((p) => !p);
          }}
          onReset={() => {
            setIsPlaying(false);
            setT(0);
          }}
          onStepBack={() => {
            setIsPlaying(false);
            setT((p) => Math.max(0, p - 0.1));
          }}
          onStepForward={() => {
            setIsPlaying(false);
            setT((p) => Math.min(maxT, p + 0.1));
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
          <MetricCard label="অবস্থান (x, y)" value={`${curA.x.toFixed(1)}, ${curA.y.toFixed(1)}`} unit="m" tone="primary" />
          <MetricCard label="উপাংশ vx / vy" value={`${curA.vx.toFixed(1)} / ${curA.vy.toFixed(1)}`} unit="m/s" />
          <MetricCard label="মোট বেগ |v|" value={curA.v.toFixed(2)} unit="m/s" tone="success" />
          <MetricCard label="সময় (t)" value={t.toFixed(2)} unit="s" />
          <MetricCard label="পাল্লা (Range R)" value={simA.range.toFixed(2)} unit="m" tone="primary" />
          <MetricCard label="সর্বোচ্চ উচ্চতা (H)" value={simA.maxHeight.toFixed(2)} unit="m" tone="warning" />
          <MetricCard label="উড্ডয়নকাল (T)" value={simA.flightTime.toFixed(2)} unit="s" />
          {simB ? (
            <MetricCard label="Launch B পাল্লা" value={simB.range.toFixed(2)} unit="m" sublabel={`T_B = ${simB.flightTime.toFixed(2)}s`} />
          ) : (
            <MetricCard label="শীর্ষবিন্দুতে সময়" value={simA.apex.t.toFixed(2)} unit="s" />
          )}
        </div>
      }
      controls={
        <div className="space-y-4">
          <SliderControl label="প্রাথমিক বেগ" symbol="u" value={u} min={5} max={45} step={1} unit="m/s" onChange={(v) => { setU(v); setT(0); }} />
          <SliderControl label="নিক্ষেপ কোণ" symbol="θ" value={angle} min={0} max={85} step={1} unit="°" onChange={(v) => { setAngle(v); setT(0); }} />
          <SliderControl label="প্রাথমিক উচ্চতা" symbol="y₀" value={y0} min={0} max={40} step={1} unit="m" onChange={(v) => { setY0(v); setT(0); }} />
          <SliderControl label="অভিকর্ষজ ত্বরণ" symbol="g" value={g} min={1.6} max={15} step={0.1} unit="m/s²" onChange={(v) => { setG(v); setT(0); }} />

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <ToggleControl
              label="বায়ুপ্রতিরোধ (Air Resistance)"
              description="চালু করলে RK4 numerical integration চলে"
              checked={airDrag}
              onChange={(c) => { setAirDrag(c); setT(0); }}
            />
            {airDrag ? (
              <SliderControl label="ড্র্যাগ সহগ (k/m)" symbol="k" value={dragCoeff} min={0.002} max={0.05} step={0.002} unit="m⁻¹" onChange={(v) => { setDragCoeff(v); setT(0); }} />
            ) : null}

            <ToggleControl
              label="Compare Mode (Launch B)"
              description="দ্বিতীয় একটি নিক্ষেপ পাশাপাশি তুলনা করো"
              checked={compare}
              onChange={(c) => { setCompare(c); setT(0); }}
            />
            {compare ? (
              <div className="space-y-3 pt-1">
                <SliderControl label="Launch B বেগ" symbol="u_B" value={uB} min={5} max={45} step={1} unit="m/s" onChange={setUB} />
                <SliderControl label="Launch B কোণ" symbol="θ_B" value={angleB} min={0} max={85} step={1} unit="°" onChange={setAngleB} />
              </div>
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
              { value: 'yx', label: 'Trajectory (y বনাম x)' },
              { value: 'yt', label: 'x-t ও y-t' },
              { value: 'vt', label: 'বেগের উপাংশ (vx-t, vy-t)' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'yx' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="x" tick={{ fontSize: 11 }} unit="m" />
                  <YAxis tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip />
                  <Line type="monotone" dataKey="y" name="উচ্চতা y (m)" stroke="#2563eb" strokeWidth={2.4} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : graphTab === 'yt' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="x" name="x(t) (m)" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="y" name="y(t) (m)" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} unit="m/s" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="vx" name="vx (m/s)" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="vy" name="vy (m/s)" stroke="#d97706" strokeWidth={2} dot={false} isAnimationActive={false} />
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

export default Sim04Projectile;
