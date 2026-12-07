import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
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
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type MotionMode = 'linear' | 'freefall' | 'vertical-throw';

export const Sim03Kinematics: React.FC<Props> = ({ meta }) => {
  const [motionMode, setMotionMode] = useState<MotionMode>('linear');
  const [u, setU] = useState(4); // m/s
  const [a, setA] = useState(2); // m/s^2
  const [g, setG] = useState(9.8); // m/s^2
  const [maxTime, setMaxTime] = useState(6); // s
  const [compare, setCompare] = useState(false);
  const [uB, setUB] = useState(10);
  const [aB, setAB] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [graphTab, setGraphTab] = useState<'vt' | 'st' | 'at'>('vt');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);

  const effA = motionMode === 'linear' ? a : motionMode === 'freefall' ? g : -g;
  const effU = motionMode === 'freefall' ? 0 : u;
  const effMaxT = useMemo(() => {
    if (motionMode === 'vertical-throw') {
      return Math.max(1, (2 * Math.max(1, u)) / g);
    }
    return maxTime;
  }, [motionMode, u, g, maxTime]);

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
        if (next >= effMaxT) {
          setIsPlaying(false);
          return effMaxT;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, speed, effMaxT]);

  const v = effU + effA * t;
  const s = effU * t + 0.5 * effA * t * t;
  const vAvg = t > 0 ? s / t : effU;
  const hMax = motionMode === 'vertical-throw' ? (effU * effU) / (2 * g) : null;

  const sB = uB * t + 0.5 * aB * t * t;
  const vB = uB + aB * t;

  const graphData = useMemo(() => {
    const steps = 60;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const ti = (i / steps) * effMaxT;
      const vi = effU + effA * ti;
      const si = effU * ti + 0.5 * effA * ti * ti;
      return {
        t: Number(ti.toFixed(2)),
        s: Number(si.toFixed(2)),
        v: Number(vi.toFixed(2)),
        vActive: ti <= t + 0.001 ? Number(vi.toFixed(2)) : null,
        a: Number(effA.toFixed(2)),
        sB: compare && motionMode === 'linear' ? Number((uB * ti + 0.5 * aB * ti * ti).toFixed(2)) : undefined,
        vB: compare && motionMode === 'linear' ? Number((uB + aB * ti).toFixed(2)) : undefined,
      };
    });
  }, [effMaxT, effU, effA, t, compare, motionMode, uB, aB]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      if (motionMode === 'linear') {
        // Compute displacement bounds so car always stays inside track
        const samples = [0, effU * effMaxT + 0.5 * effA * effMaxT * effMaxT];
        if (effA !== 0) {
          const tTurn = -effU / effA;
          if (tTurn > 0 && tTurn < effMaxT) {
            samples.push(effU * tTurn + 0.5 * effA * tTurn * tTurn);
          }
        }
        if (compare) {
          samples.push(uB * effMaxT + 0.5 * aB * effMaxT * effMaxT);
        }
        const minS = Math.min(0, ...samples) - 4;
        const maxS = Math.max(20, ...samples) + 6;
        const pad = 36;
        const toPx = (pos: number) => pad + ((pos - minS) / (maxS - minS)) * (w - pad * 2);

        const trackY = compare ? h * 0.42 : h * 0.58;
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, trackY + 18);
        ctx.lineTo(w - pad, trackY + 18);
        ctx.stroke();

        // Ruler ticks
        const span = maxS - minS;
        const step = span > 120 ? 20 : span > 50 ? 10 : 5;
        ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        for (let m = Math.ceil(minS / step) * step; m <= maxS; m += step) {
          const px = toPx(m);
          ctx.beginPath();
          ctx.moveTo(px, trackY + 18);
          ctx.lineTo(px, trackY + 25);
          ctx.stroke();
          ctx.fillText(`${m}m`, px, trackY + 37);
        }
        ctx.textAlign = 'left';

        // Equal-time strobe markers (every 0.5s or 1s)
        const strobeDt = effMaxT > 8 ? 1 : 0.5;
        for (let st = 0; st <= t + 0.001; st += strobeDt) {
          const sp = effU * st + 0.5 * effA * st * st;
          const sx = toPx(sp);
          ctx.fillStyle = dark ? 'rgba(59,130,246,0.45)' : 'rgba(37,99,235,0.35)';
          ctx.beginPath();
          ctx.arc(sx, trackY + 8, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Draw Car A
        const cx = toPx(s);
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(cx - 22, trackY - 12, 44, 24, 6);
        ctx.fill();
        ctx.fillStyle = dark ? '#0f172a' : '#1e293b';
        ctx.beginPath();
        ctx.arc(cx - 12, trackY + 13, 5, 0, Math.PI * 2);
        ctx.arc(cx + 12, trackY + 13, 5, 0, Math.PI * 2);
        ctx.fill();

        // Velocity & acceleration arrows
        drawArrow(ctx, cx, trackY - 22, cx + Math.max(-90, Math.min(90, v * 3.5)), trackY - 22, '#059669', 2.4, 8, `v=${v.toFixed(1)}`);
        if (Math.abs(effA) > 0.05) {
          drawArrow(ctx, cx, trackY - 40, cx + Math.max(-70, Math.min(70, effA * 7)), trackY - 40, '#d97706', 2, 7, `a=${effA.toFixed(1)}`);
        }

        // Optional Car B for comparison
        if (compare) {
          const trackYB = h * 0.78;
          ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(pad, trackYB + 16);
          ctx.lineTo(w - pad, trackYB + 16);
          ctx.stroke();

          for (let st = 0; st <= t + 0.001; st += strobeDt) {
            const sp = uB * st + 0.5 * aB * st * st;
            ctx.fillStyle = 'rgba(5,150,105,0.35)';
            ctx.beginPath();
            ctx.arc(toPx(sp), trackYB + 7, 3, 0, Math.PI * 2);
            ctx.fill();
          }

          const cxb = toPx(sB);
          ctx.fillStyle = '#059669';
          ctx.beginPath();
          ctx.roundRect(cxb - 20, trackYB - 10, 40, 21, 5);
          ctx.fill();
          ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.fillText(`B: s=${sB.toFixed(1)}m, v=${vB.toFixed(1)}m/s`, pad, trackYB - 18);
        }

        ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillText(`Strobe Δt = ${strobeDt}s · বিন্দুর ফাঁক বাড়লে ত্বরণ, কমলে মন্দন`, 16, 22);
      } else {
        // Vertical free fall or vertical throw
        const maxH =
          motionMode === 'freefall'
            ? Math.max(10, 0.5 * g * effMaxT * effMaxT)
            : Math.max(5, (effU * effU) / (2 * g));
        const topY = 44;
        const botY = h - 38;
        const shaftX = w * 0.5;
        const toY = (heightFromGround: number) =>
          botY - (Math.max(0, Math.min(maxH, heightFromGround)) / maxH) * (botY - topY);

        // Ground
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(40, botY);
        ctx.lineTo(w - 40, botY);
        ctx.stroke();

        // Height ruler
        ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(shaftX - 58, topY);
        ctx.lineTo(shaftX - 58, botY);
        ctx.stroke();
        ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillText(`${maxH.toFixed(1)} m`, shaftX - 110, topY + 4);
        ctx.fillText('0 m', shaftX - 88, botY + 4);

        const curH = motionMode === 'freefall' ? Math.max(0, maxH - s) : Math.max(0, s);

        // Strobe ghosts
        const stepT = effMaxT / 10;
        for (let st = 0; st <= t + 0.001; st += stepT) {
          const hs =
            motionMode === 'freefall'
              ? maxH - 0.5 * g * st * st
              : effU * st - 0.5 * g * st * st;
          ctx.fillStyle = dark ? 'rgba(59,130,246,0.3)' : 'rgba(37,99,235,0.22)';
          ctx.beginPath();
          ctx.arc(shaftX, toY(hs), 6, 0, Math.PI * 2);
          ctx.fill();
        }

        const by = toY(curH);
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(shaftX, by, 12, 0, Math.PI * 2);
        ctx.fill();

        const velDir = motionMode === 'freefall' ? 1 : -1;
        drawArrow(
          ctx,
          shaftX + 24,
          by,
          shaftX + 24,
          by + Math.max(-70, Math.min(70, velDir * v * 2.4)),
          '#059669',
          2.5,
          8,
          `v=${Math.abs(v).toFixed(1)}`
        );
        drawArrow(ctx, shaftX - 24, by, shaftX - 24, by + 30, '#dc2626', 2, 7, `g=${g}`);
      }
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [motionMode, effU, effA, effMaxT, g, t, s, v, compare, uB, aB, sB, vB]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'তাৎক্ষণিক বেগ (v-t সমীকরণ)',
      latex: 'v = u + at',
      substitutedLatex: `v = ${effU.toFixed(1)} + (${effA.toFixed(1)})(${t.toFixed(2)})`,
      resultText: `v = ${v.toFixed(2)} m/s`,
      conditionNoteBn: 'ধ্রুব ত্বরণের জন্য প্রযোজ্য; v-t গ্রাফের ঢাল = a।',
    },
    {
      labelBn: 'সরণ (s-t সমীকরণ)',
      latex: 's = ut + \\frac{1}{2}at^2',
      substitutedLatex: `s = (${effU.toFixed(1)})(${t.toFixed(2)}) + \\frac{1}{2}(${effA.toFixed(1)})(${t.toFixed(2)})^2`,
      resultText: `s = ${s.toFixed(2)} m`,
      conditionNoteBn: 'v-t গ্রাফের নিচের ছায়াযুক্ত ক্ষেত্রফলই সরণ s।',
    },
    {
      labelBn: 'গড় বেগ ও সময়-বর্জিত সমীকরণ',
      latex: 'v^2 = u^2 + 2as, \\quad s = \\frac{u+v}{2}t',
      substitutedLatex: `v^2 = ${effU.toFixed(1)}^2 + 2(${effA.toFixed(1)})(${s.toFixed(2)})`,
      resultText: `v² = ${(v * v).toFixed(2)} m²/s²  ·  v_avg = ${vAvg.toFixed(2)} m/s`,
      conditionNoteBn: 'সময় t অজানা থাকলে v² = u² + 2as ব্যবহার করো।',
    },
    ...(hMax !== null
      ? [
          {
            labelBn: 'সর্বোচ্চ উচ্চতা (উল্লম্ব নিক্ষেপ)',
            latex: 'h_{\\max} = \\frac{u^2}{2g}',
            substitutedLatex: `h_{\\max} = \\frac{${effU.toFixed(1)}^2}{2(${g.toFixed(1)})}`,
            resultText: `h_max = ${hMax.toFixed(2)} m`,
            conditionNoteBn: 'সর্বোচ্চ বিন্দুতে v = 0, কিন্তু ত্বরণ = -g।',
          },
        ]
      : []),
  ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        {
          label: 'সমবেগ (a = 0)',
          onApply: () => {
            setMotionMode('linear');
            setU(8);
            setA(0);
            setMaxTime(6);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'ব্রেকিং / মন্দন',
          onApply: () => {
            setMotionMode('linear');
            setU(18);
            setA(-3);
            setMaxTime(6);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'তুলনা: সমবেগ বনাম সমত্বরণ',
          onApply: () => {
            setMotionMode('linear');
            setU(0);
            setA(4);
            setCompare(true);
            setUB(10);
            setAB(0);
            setMaxTime(6);
            setT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'মুক্তপতন (g = 9.8)',
          onApply: () => {
            setMotionMode('freefall');
            setG(9.8);
            setMaxTime(4);
            setT(0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[280px] sm:h-[320px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="1D kinematics animation canvas" />
        </div>
      }
      playback={
        <PlaybackBar
          isPlaying={isPlaying}
          onTogglePlay={() => {
            if (t >= effMaxT - 0.01) setT(0);
            setIsPlaying((p) => !p);
          }}
          onReset={() => {
            setIsPlaying(false);
            setT(0);
          }}
          onStepBack={() => {
            setIsPlaying(false);
            setT((p) => Math.max(0, p - 0.2));
          }}
          onStepForward={() => {
            setIsPlaying(false);
            setT((p) => Math.min(effMaxT, p + 0.2));
          }}
          speed={speed}
          onSpeedChange={setSpeed}
          time={t}
          maxTime={effMaxT}
          onScrub={(nt) => {
            setIsPlaying(false);
            setT(nt);
          }}
        />
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="সময় (t)" value={t.toFixed(2)} unit="s" />
          <MetricCard label="সরণ (s)" value={s.toFixed(2)} unit="m" tone="primary" />
          <MetricCard label="তাৎক্ষণিক বেগ (v)" value={v.toFixed(2)} unit="m/s" tone="success" />
          <MetricCard label="ত্বরণ (a)" value={effA.toFixed(2)} unit="m/s²" tone="warning" />
          <MetricCard label="গড় বেগ (v_avg)" value={vAvg.toFixed(2)} unit="m/s" />
          <MetricCard label="প্রাথমিক বেগ (u)" value={effU.toFixed(1)} unit="m/s" />
          {hMax !== null ? (
            <MetricCard label="সর্বোচ্চ উচ্চতা" value={hMax.toFixed(2)} unit="m" />
          ) : (
            <MetricCard label="v-t ঢাল (Slope)" value={effA.toFixed(2)} unit="m/s²" />
          )}
          <MetricCard label="v-t ক্ষেত্রফল (Area)" value={s.toFixed(2)} unit="m" />
        </div>
      }
      controls={
        <div className="space-y-4">
          <SegmentedTabs
            value={motionMode}
            onChange={(m) => {
              setMotionMode(m);
              setIsPlaying(false);
              setT(0);
            }}
            options={[
              { value: 'linear', label: 'সরলপথ' },
              { value: 'freefall', label: 'মুক্তপতন' },
              { value: 'vertical-throw', label: 'ঊর্ধ্ব নিক্ষেপ' },
            ]}
          />

          {motionMode !== 'freefall' ? (
            <SliderControl
              label="প্রাথমিক বেগ"
              symbol="u"
              value={u}
              min={motionMode === 'vertical-throw' ? 5 : -10}
              max={30}
              step={0.5}
              unit="m/s"
              onChange={(val) => {
                setU(val);
                setT(0);
              }}
            />
          ) : null}

          {motionMode === 'linear' ? (
            <SliderControl
              label="ধ্রুব ত্বরণ / মন্দন"
              symbol="a"
              value={a}
              min={-6}
              max={8}
              step={0.5}
              unit="m/s²"
              onChange={(val) => {
                setA(val);
                setT(0);
              }}
            />
          ) : (
            <SliderControl
              label="অভিকর্ষজ ত্বরণ"
              symbol="g"
              value={g}
              min={1.6}
              max={15}
              step={0.1}
              unit="m/s²"
              onChange={(val) => {
                setG(val);
                setT(0);
              }}
              hint="পৃথিবী = 9.8, চাঁদ = 1.6 m/s²"
            />
          )}

          {motionMode !== 'vertical-throw' ? (
            <SliderControl
              label="মোট সময়"
              symbol="T"
              value={maxTime}
              min={2}
              max={12}
              step={0.5}
              unit="s"
              onChange={(val) => {
                setMaxTime(val);
                setT((cur) => Math.min(cur, val));
              }}
            />
          ) : null}

          {motionMode === 'linear' ? (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <ToggleControl
                label="Compare Mode (গাড়ি B)"
                description="দ্বিতীয় একটি গতি পাশাপাশি তুলনা করো"
                checked={compare}
                onChange={setCompare}
              />
              {compare ? (
                <div className="space-y-3">
                  <SliderControl label="গাড়ি B আদি বেগ" symbol="u_B" value={uB} min={0} max={25} step={0.5} unit="m/s" onChange={setUB} />
                  <SliderControl label="গাড়ি B ত্বরণ" symbol="a_B" value={aB} min={-4} max={6} step={0.5} unit="m/s²" onChange={setAB} />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      }
      graphs={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedTabs
              value={graphTab}
              onChange={setGraphTab}
              options={[
                { value: 'vt', label: 'বেগ-সময় (v-t) · ঢাল ও ক্ষেত্রফল' },
                { value: 'st', label: 'সরণ-সময় (s-t)' },
                { value: 'at', label: 'ত্বরণ-সময় (a-t)' },
              ]}
            />
            {graphTab === 'vt' ? (
              <span className="text-xs font-mono text-blue-700 dark:text-blue-400">
                ছায়া ক্ষেত্রফল = {s.toFixed(2)} m · ঢাল = {effA.toFixed(2)} m/s²
              </span>
            ) : null}
          </div>
          <div className="h-64 w-full">
            {graphTab === 'vt' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} unit="m/s" />
                  <ReferenceLine x={Number(t.toFixed(2))} stroke="#dc2626" strokeDasharray="3 3" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="linear" dataKey="vActive" name="ক্ষেত্রফল = সরণ s (m)" fill="#2563eb" fillOpacity={0.22} stroke="#2563eb" strokeWidth={2.2} isAnimationActive={false} />
                  <Line type="linear" dataKey="v" name="v_A (m/s)" stroke="#94a3b8" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                  {compare && motionMode === 'linear' ? (
                    <Line type="linear" dataKey="vB" name="v_B (m/s)" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  ) : null}
                </AreaChart>
              </ResponsiveContainer>
            ) : graphTab === 'st' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis tick={{ fontSize: 11 }} unit="m" />
                  <ReferenceLine x={Number(t.toFixed(2))} stroke="#dc2626" strokeDasharray="3 3" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="s" name="সরণ s_A (m)" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                  {compare && motionMode === 'linear' ? (
                    <Line type="monotone" dataKey="sB" name="সরণ s_B (m)" stroke="#059669" strokeWidth={2} dot={false} isAnimationActive={false} />
                  ) : null}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="t" tick={{ fontSize: 11 }} unit="s" />
                  <YAxis domain={[-12, 12]} tick={{ fontSize: 11 }} unit="m/s²" />
                  <ReferenceLine y={0} stroke="#64748b" />
                  <Tooltip />
                  <Line type="stepAfter" dataKey="a" name="ত্বরণ a (m/s²)" stroke="#d97706" strokeWidth={2.4} dot={false} isAnimationActive={false} />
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

export default Sim03Kinematics;
