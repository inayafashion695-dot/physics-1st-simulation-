import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

type SubMode = 'friction' | 'collision';

export const Sim06ForcesCollisions: React.FC<Props> = ({ meta }) => {
  const [subMode, setSubMode] = useState<SubMode>('friction');

  // Friction & Inclined Plane state
  const [m, setM] = useState(5);
  const [fApp, setFApp] = useState(25);
  const [incline, setIncline] = useState(15); // deg
  const [muS, setMuS] = useState(0.45);
  const [muK, setMuK] = useState(0.30);
  const g = 9.8;

  // 1D Collision state
  const [m1, setM1] = useState(3);
  const [u1, setU1] = useState(4.5);
  const [m2, setM2] = useState(3);
  const [u2, setU2] = useState(-1.5);
  const [restitution, setRestitution] = useState(1.0); // 1 = elastic, 0 = perfectly inelastic

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const maxT = 5;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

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
  }, [isPlaying, speed]);

  // Friction physics along incline (+ = up the incline)
  const fricCalc = useMemo(() => {
    const rad = (incline * Math.PI) / 180;
    const N = m * g * Math.cos(rad);
    const mgSin = m * g * Math.sin(rad);
    const drive = fApp - mgSin; // net non-friction force (+ up slope)
    const fsMax = muS * N;
    const fk = muK * N;

    let isMoving = false;
    let friction = 0; // + up slope, - down slope
    let fNet = 0;
    if (Math.abs(drive) <= fsMax) {
      isMoving = false;
      friction = -drive;
      fNet = 0;
    } else {
      isMoving = true;
      friction = drive > 0 ? -fk : fk;
      fNet = drive + friction;
    }
    const a = fNet / m;
    const v = a * t;
    const s = 0.5 * a * t * t;
    const p = m * v;
    const impulse = fNet * t;
    return { N, mgSin, drive, fsMax, fk, isMoving, friction, fNet, a, v, s, p, impulse };
  }, [m, fApp, incline, muS, muK, t]);

  // 1D Collision physics
  const collCalc = useMemo(() => {
    const pBefore = m1 * u1 + m2 * u2;
    const kBefore = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;

    // Initial positions x10 = -3m, x20 = +3m
    const x10 = -3.0;
    const x20 = 3.0;
    const relClose = u1 - u2;
    const willCollide = relClose > 0.05;
    const tColl = willCollide ? (x20 - x10 - 1.2) / relClose : Infinity;

    // Post-collision velocities with coefficient of restitution e
    const v1 = willCollide
      ? (m1 * u1 + m2 * u2 - m2 * restitution * (u1 - u2)) / (m1 + m2)
      : u1;
    const v2 = willCollide
      ? (m1 * u1 + m2 * u2 + m1 * restitution * (u1 - u2)) / (m1 + m2)
      : u2;

    const pAfter = m1 * v1 + m2 * v2;
    const kAfter = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
    const kLoss = Math.max(0, kBefore - kAfter);
    const impulseOn2 = m2 * (v2 - u2);

    const collided = t >= tColl;
    const x1 = !collided ? x10 + u1 * t : x10 + u1 * tColl + v1 * (t - tColl);
    const x2 = !collided ? x20 + u2 * t : x20 + u2 * tColl + v2 * (t - tColl);
    const curV1 = collided ? v1 : u1;
    const curV2 = collided ? v2 : u2;
    const xCm = (m1 * x1 + m2 * x2) / (m1 + m2);

    return {
      pBefore, pAfter, kBefore, kAfter, kLoss,
      v1, v2, tColl, willCollide, collided,
      x1, x2, curV1, curV2, xCm, impulseOn2,
    };
  }, [m1, u1, m2, u2, restitution, t]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      if (subMode === 'friction') {
        const rad = (incline * Math.PI) / 180;
        const cx = w * 0.5;
        const cy = h * 0.6;
        const planeLen = Math.min(w * 0.78, 480);

        // Rotate coordinate frame to align with incline
        ctx.save();
        ctx.translate(cx, cy);

        // Base horizontal reference
        if (incline > 0) {
          ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(-planeLen * 0.45, Math.sin(rad) * planeLen * 0.45);
          ctx.lineTo(planeLen * 0.45, Math.sin(rad) * planeLen * 0.45);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.rotate(-rad);

        // Ramp surface
        ctx.strokeStyle = dark ? '#64748b' : '#475569';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-planeLen * 0.48, 22);
        ctx.lineTo(planeLen * 0.48, 22);
        ctx.stroke();

        // Clamped block shift so FBD remains readable
        const shiftPx = Math.max(-planeLen * 0.34, Math.min(planeLen * 0.34, fricCalc.s * 14));
        const bx = shiftPx;
        const by = 0;

        // Block
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(bx - 28, by - 22, 56, 44, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${m}kg`, bx, by + 4);
        ctx.textAlign = 'left';

        const fScale = 1.1;
        // Normal reaction N (perpendicular up)
        drawArrow(ctx, bx, by - 22, bx, by - 22 - Math.min(90, fricCalc.N * fScale), '#059669', 2.4, 8, `N=${fricCalc.N.toFixed(0)}N`);
        // Applied force F (along slope)
        if (Math.abs(fApp) > 0.5) {
          drawArrow(ctx, bx, by, bx + Math.max(-95, Math.min(95, fApp * fScale)), by, '#2563eb', 2.6, 8, `F=${fApp}N`, { dy: -10 });
        }
        // Friction force f
        if (Math.abs(fricCalc.friction) > 0.3) {
          drawArrow(
            ctx,
            bx,
            by + 14,
            bx + Math.max(-85, Math.min(85, fricCalc.friction * fScale)),
            by + 14,
            '#dc2626',
            2.4,
            8,
            `${fricCalc.isMoving ? 'fk' : 'fs'}=${Math.abs(fricCalc.friction).toFixed(1)}N`,
            { dy: 14 }
          );
        }
        // mg sin θ & mg cos θ
        if (incline > 0) {
          drawArrow(ctx, bx, by + 4, bx - Math.min(85, fricCalc.mgSin * fScale), by + 4, '#d97706', 2, 7, `mg sinθ`);
        }
        drawArrow(ctx, bx, by + 22, bx, by + 22 + Math.min(75, fricCalc.N * fScale), '#64748b', 1.8, 6, 'mg cosθ');

        ctx.restore();

        // Status text (accessible text, not color-only)
        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          fricCalc.isMoving
            ? `অবস্থা: চলমান (Kinetic friction সক্রিয়, a = ${fricCalc.a.toFixed(2)} m/s²)`
            : `অবস্থা: স্থির (Static friction ভারসাম্যে, |drive| ≤ μsN = ${fricCalc.fsMax.toFixed(1)} N)`,
          16,
          24
        );
      } else {
        // 1D Collision track
        const trackY = h * 0.58;
        const pad = 28;
        const toX = (worldX: number) => w * 0.5 + worldX * ((w - pad * 2) / 18);

        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pad, trackY + 26);
        ctx.lineTo(w - pad, trackY + 26);
        ctx.stroke();

        // Center of mass marker (moves at constant velocity!)
        const cmX = toX(collCalc.xCm);
        ctx.strokeStyle = '#9333ea';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cmX, trackY - 56);
        ctx.lineTo(cmX, trackY + 34);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#9333ea';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('COM', cmX, trackY - 60);

        const drawCart = (wx: number, massVal: number, vel: number, color: string, label: string) => {
          const px = Math.max(pad + 26, Math.min(w - pad - 26, toX(wx)));
          const cw = 44 + massVal * 2.5;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(px - cw / 2, trackY - 22, cw, 40, 6);
          ctx.fill();
          ctx.fillStyle = dark ? '#0f172a' : '#1e293b';
          ctx.beginPath();
          ctx.arc(px - cw * 0.28, trackY + 21, 5, 0, Math.PI * 2);
          ctx.arc(px + cw * 0.28, trackY + 21, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          ctx.fillText(`${label} (${massVal}kg)`, px, trackY + 2);
          if (Math.abs(vel) > 0.05) {
            drawArrow(ctx, px, trackY - 32, px + Math.max(-75, Math.min(75, vel * 12)), trackY - 32, color, 2.4, 8, `${vel.toFixed(1)}m/s`);
          }
        };

        drawCart(collCalc.x1, m1, collCalc.curV1, '#2563eb', 'm₁');
        drawCart(collCalc.x2, m2, collCalc.curV2, '#059669', 'm₂');
        ctx.textAlign = 'left';

        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillText(
          !collCalc.willCollide
            ? 'সংঘর্ষ হবে না (u₁ ≤ u₂)'
            : collCalc.collided
              ? `সংঘর্ষ সম্পন্ন (t_coll = ${collCalc.tColl.toFixed(2)}s) · e = ${restitution.toFixed(2)}`
              : `সংঘর্ষের আগে (t_coll = ${collCalc.tColl.toFixed(2)}s)`,
          16,
          24
        );
      }
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [subMode, incline, m, fApp, fricCalc, collCalc, m1, m2, restitution]);

  const barData = [
    {
      name: 'মোট ভরবেগ p (kg·m/s)',
      আগে: Number(collCalc.pBefore.toFixed(2)),
      পরে: Number(collCalc.pAfter.toFixed(2)),
    },
    {
      name: 'মোট গতিশক্তি K (J)',
      আগে: Number(collCalc.kBefore.toFixed(2)),
      পরে: Number(collCalc.kAfter.toFixed(2)),
    },
  ];

  const liveFormulas: LiveFormulaSubstitution[] =
    subMode === 'friction'
      ? [
          {
            labelBn: 'অভিলম্ব ও ঘর্ষণ বল',
            latex: 'N = mg\\cos\\theta, \\quad f_{s,\\max} = \\mu_s N, \\quad f_k = \\mu_k N',
            substitutedLatex: `N = (${m})(${g})\\cos ${incline}^\\circ`,
            resultText: `N = ${fricCalc.N.toFixed(2)} N  ·  fs_max = ${fricCalc.fsMax.toFixed(2)} N  ·  fk = ${fricCalc.fk.toFixed(2)} N`,
            conditionNoteBn: fricCalc.isMoving ? 'গতিশীল: গতীয় ঘর্ষণ fk সক্রিয়।' : 'স্থির: স্থিতি ঘর্ষণ fs ≤ μsN।',
          },
          {
            labelBn: 'নিউটনের দ্বিতীয় সূত্র ও ঘাত',
            latex: 'F_{\\text{net}} = ma, \\quad J = F_{\\text{net}}\\Delta t = \\Delta p',
            substitutedLatex: `a = \\frac{${fricCalc.fNet.toFixed(2)}}{${m}}`,
            resultText: `F_net = ${fricCalc.fNet.toFixed(2)} N  ·  a = ${fricCalc.a.toFixed(2)} m/s²  ·  J = ${fricCalc.impulse.toFixed(2)} N·s`,
            conditionNoteBn: 'ভর m ধ্রুব।',
          },
        ]
      : [
          {
            labelBn: 'ভরবেগ সংরক্ষণ সূত্র',
            latex: 'm_1 u_1 + m_2 u_2 = m_1 v_1 + m_2 v_2',
            substitutedLatex: `(${m1})(${u1}) + (${m2})(${u2}) = (${m1})(${collCalc.v1.toFixed(2)}) + (${m2})(${collCalc.v2.toFixed(2)})`,
            resultText: `p_before = ${collCalc.pBefore.toFixed(2)}  =  p_after = ${collCalc.pAfter.toFixed(2)} kg·m/s`,
            conditionNoteBn: 'বাহ্যিক লব্ধি বল শূন্য—সব ধরনের সংঘর্ষেই ভরবেগ সংরক্ষিত!',
          },
          {
            labelBn: 'প্রত্যয়নী গুণাঙ্ক (Restitution)',
            latex: 'e = \\frac{v_2 - v_1}{u_1 - u_2}',
            substitutedLatex: `e = ${restitution.toFixed(2)} \\Rightarrow v_1 = ${collCalc.v1.toFixed(2)},\\; v_2 = ${collCalc.v2.toFixed(2)}`,
            resultText: `শক্তি ক্ষয় ΔK = ${collCalc.kLoss.toFixed(2)} J`,
            conditionNoteBn: 'e = 1 (স্থিতিস্থাপক), 0 < e < 1 (অস্থিতিস্থাপক), e = 0 (পূর্ণ অস্থিতিস্থাপক)।',
            isRecommended: true,
          },
        ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        {
          label: 'স্থির বনাম চলমান ঘর্ষণ',
          onApply: () => {
            setSubMode('friction');
            setIncline(0);
            setM(4);
            setMuS(0.5);
            setMuK(0.3);
            setFApp(15);
            setT(0);
          },
        },
        {
          label: 'আনত তলে পিছলানো',
          onApply: () => {
            setSubMode('friction');
            setIncline(32);
            setM(5);
            setFApp(0);
            setMuS(0.35);
            setMuK(0.22);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'স্থিতিস্থাপক সংঘর্ষ (e=1)',
          onApply: () => {
            setSubMode('collision');
            setM1(3);
            setU1(5);
            setM2(3);
            setU2(0);
            setRestitution(1);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'পূর্ণ অস্থিতিস্থাপক (e=0)',
          onApply: () => {
            setSubMode('collision');
            setM1(3);
            setU1(5);
            setM2(3);
            setU2(0);
            setRestitution(0);
            setT(0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[300px] sm:h-[340px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Forces, friction and collisions canvas" />
        </div>
      }
      playback={
        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <SegmentedTabs
              value={subMode}
              onChange={(mVal) => {
                setSubMode(mVal);
                setIsPlaying(false);
                setT(0);
              }}
              options={[
                { value: 'friction', label: 'ঘর্ষণ ও আনত তল (FBD)' },
                { value: 'collision', label: '১D সংঘর্ষ ও ভরবেগ সংরক্ষণ' },
              ]}
            />
          </div>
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
        </div>
      }
      metrics={
        subMode === 'friction' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="অভিলম্ব বল (N)" value={fricCalc.N.toFixed(1)} unit="N" />
            <MetricCard label="ঘর্ষণ বল (f)" value={Math.abs(fricCalc.friction).toFixed(1)} unit="N" sublabel={fricCalc.isMoving ? 'গতীয় (fk)' : 'স্থিতি (fs)'} tone="danger" />
            <MetricCard label="লব্ধি বল (F_net)" value={fricCalc.fNet.toFixed(1)} unit="N" tone="primary" />
            <MetricCard label="ত্বরণ (a)" value={fricCalc.a.toFixed(2)} unit="m/s²" tone="warning" />
            <MetricCard label="বেগ (v)" value={fricCalc.v.toFixed(2)} unit="m/s" tone="success" />
            <MetricCard label="ভরবেগ (p)" value={fricCalc.p.toFixed(1)} unit="kg·m/s" />
            <MetricCard label="ঘাত (J = Δp)" value={fricCalc.impulse.toFixed(1)} unit="N·s" />
            <MetricCard label="সর্বোচ্চ fs (μsN)" value={fricCalc.fsMax.toFixed(1)} unit="N" />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="মোট ভরবেগ (আগে)" value={collCalc.pBefore.toFixed(2)} unit="kg·m/s" tone="primary" />
            <MetricCard label="মোট ভরবেগ (পরে)" value={collCalc.pAfter.toFixed(2)} unit="kg·m/s" tone="primary" />
            <MetricCard label="গতিশক্তি (আগে)" value={collCalc.kBefore.toFixed(2)} unit="J" tone="success" />
            <MetricCard label="গতিশক্তি (পরে)" value={collCalc.kAfter.toFixed(2)} unit="J" tone={collCalc.kLoss > 0.1 ? 'warning' : 'success'} />
            <MetricCard label="শেষ বেগ v₁" value={collCalc.v1.toFixed(2)} unit="m/s" />
            <MetricCard label="শেষ বেগ v₂" value={collCalc.v2.toFixed(2)} unit="m/s" />
            <MetricCard label="শক্তি ক্ষয় (ΔK)" value={collCalc.kLoss.toFixed(2)} unit="J" tone="danger" />
            <MetricCard label="ঘাত J₂" value={collCalc.impulseOn2.toFixed(2)} unit="N·s" />
          </div>
        )
      }
      controls={
        subMode === 'friction' ? (
          <div className="space-y-4">
            <SliderControl label="ভর" symbol="m" value={m} min={1} max={20} step={0.5} unit="kg" onChange={(v) => { setM(v); setT(0); }} />
            <SliderControl label="প্রয়োগ বল (ঢাল বরাবর)" symbol="F" value={fApp} min={-40} max={80} step={1} unit="N" onChange={(v) => { setFApp(v); setT(0); }} />
            <SliderControl label="আনত তলের কোণ" symbol="θ" value={incline} min={0} max={50} step={1} unit="°" onChange={(v) => { setIncline(v); setT(0); }} />
            <SliderControl label="স্থিতি ঘর্ষণ সহগ" symbol="μs" value={muS} min={0} max={1.0} step={0.02} onChange={(v) => { setMuS(Math.max(v, muK)); setT(0); }} />
            <SliderControl label="গতীয় ঘর্ষণ সহগ" symbol="μk" value={muK} min={0} max={0.9} step={0.02} onChange={(v) => { setMuK(Math.min(v, muS)); setT(0); }} hint="সর্বদা μk ≤ μs বজায় রাখা হয়" />
          </div>
        ) : (
          <div className="space-y-4">
            <SliderControl label="কার্ট ১ ভর" symbol="m₁" value={m1} min={1} max={10} step={0.5} unit="kg" onChange={(v) => { setM1(v); setT(0); }} />
            <SliderControl label="কার্ট ১ আদি বেগ" symbol="u₁" value={u1} min={-6} max={8} step={0.5} unit="m/s" onChange={(v) => { setU1(v); setT(0); }} />
            <SliderControl label="কার্ট ২ ভর" symbol="m₂" value={m2} min={1} max={10} step={0.5} unit="kg" onChange={(v) => { setM2(v); setT(0); }} />
            <SliderControl label="কার্ট ২ আদি বেগ" symbol="u₂" value={u2} min={-8} max={6} step={0.5} unit="m/s" onChange={(v) => { setU2(v); setT(0); }} />
            <SliderControl label="প্রত্যয়নী গুণাঙ্ক" symbol="e" value={restitution} min={0} max={1} step={0.05} onChange={(v) => { setRestitution(v); setT(0); }} hint="1 = Elastic, 0 = Perfectly inelastic" />
          </div>
        )
      }
      graphs={
        subMode === 'collision' ? (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              সংঘর্ষের আগে বনাম পরে মোট ভরবেগ ও মোট গতিশক্তির তুলনা
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="আগে" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="পরে" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              বলের তুলনা (Free-Body Force Breakdown, N)
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { name: 'F (প্রয়োগ)', value: Number(fApp.toFixed(1)) },
                    { name: 'mg sinθ', value: Number(fricCalc.mgSin.toFixed(1)) },
                    { name: 'ঘর্ষণ |f|', value: Number(Math.abs(fricCalc.friction).toFixed(1)) },
                    { name: 'লব্ধি F_net', value: Number(fricCalc.fNet.toFixed(1)) },
                    { name: 'অভিলম্ব N', value: Number(fricCalc.N.toFixed(1)) },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="N" />
                  <Tooltip />
                  <Bar dataKey="value" name="বল (N)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim06ForcesCollisions;
