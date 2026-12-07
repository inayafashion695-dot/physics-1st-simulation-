import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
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
  ToggleControl,
} from '../components/SimControls';
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type Mode = 'push' | 'ramp' | 'spring';

export const Sim07WorkEnergy: React.FC<Props> = ({ meta }) => {
  const [mode, setMode] = useState<Mode>('ramp');
  const [mass, setMass] = useState(4);
  const [force, setForce] = useState(40);
  const [dist, setDist] = useState(8);
  const [angle, setAngle] = useState(25);
  const [height, setHeight] = useState(6);
  const [springK, setSpringK] = useState(120);
  const [springX, setSpringX] = useState(1.2);
  const [frictionOn, setFrictionOn] = useState(true);
  const [muK, setMuK] = useState(0.18);
  const [duration, setDuration] = useState(4);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progressT, setProgressT] = useState(0); // normalized 0..1
  const g = 9.8;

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
      setProgressT((prev) => {
        const next = prev + dt / Math.max(1, duration);
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, speed, duration]);

  const calc = useMemo(() => {
    const mu = frictionOn ? muK : 0;
    const rad = (angle * Math.PI) / 180;

    if (mode === 'push') {
      const sCur = dist * progressT;
      const fHoriz = force * Math.cos(rad);
      const normal = Math.max(0, mass * g - force * Math.sin(rad));
      const fFric = mu * normal;
      const wInput = fHoriz * sCur;
      const eTherm = Math.min(Math.max(0, wInput), fFric * sCur);
      const wNet = Math.max(0, fHoriz - fFric) * sCur;
      const K = wNet;
      const v = Math.sqrt((2 * K) / mass);
      const totalFullInput = Math.max(0.001, fHoriz * dist);
      const fullUseful = Math.max(0, (fHoriz - fFric) * dist);
      const eff = fHoriz > 0 ? (fullUseful / totalFullInput) * 100 : 0;
      const power = (fHoriz * dist) / Math.max(0.5, duration);
      return {
        K, Ug: 0, Us: 0, Eth: eTherm, Etot: Math.max(K + eTherm, wInput),
        work: wInput, wNet, v, power, eff, sCur,
        eRefMax: Math.max(10, Math.abs(fHoriz * dist), 1),
      };
    }

    if (mode === 'ramp') {
      const slopeAng = Math.max(12, Math.min(55, angle));
      const sRad = (slopeAng * Math.PI) / 180;
      const rampLen = height / Math.sin(sRad);
      const sCur = rampLen * progressT;
      const hCur = height * (1 - progressT);
      const eInit = mass * g * height;
      const Ug = mass * g * hCur;
      const fFric = mu * mass * g * Math.cos(sRad);
      const Eth = Math.min(eInit - Ug, fFric * sCur);
      const K = Math.max(0, eInit - Ug - Eth);
      const v = Math.sqrt((2 * K) / mass);
      const fullEth = Math.min(eInit, fFric * rampLen);
      const eff = eInit > 0 ? ((eInit - fullEth) / eInit) * 100 : 100;
      const power = (eInit - fullEth) / Math.max(0.5, duration);
      return {
        K, Ug, Us: 0, Eth, Etot: eInit,
        work: eInit - Ug, wNet: K, v, power, eff, sCur,
        eRefMax: Math.max(10, eInit),
      };
    }

    // Spring release from compression x -> 0
    const eInit = 0.5 * springK * springX * springX;
    const xCur = springX * (1 - progressT);
    const sCur = springX * progressT;
    const Us = 0.5 * springK * xCur * xCur;
    const fFric = mu * mass * g;
    const Eth = Math.min(eInit - Us, fFric * sCur);
    const K = Math.max(0, eInit - Us - Eth);
    const v = Math.sqrt((2 * K) / mass);
    const fullEth = Math.min(eInit, fFric * springX);
    const eff = eInit > 0 ? ((eInit - fullEth) / eInit) * 100 : 100;
    const power = eInit / Math.max(0.5, duration);
    return {
      K, Ug: 0, Us, Eth, Etot: eInit,
      work: eInit - Us, wNet: K, v, power, eff, sCur,
      eRefMax: Math.max(10, eInit),
    };
  }, [mode, mass, force, dist, angle, height, springK, springX, frictionOn, muK, progressT, duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      // Reserve right strip for live Energy Bars inside canvas
      const barPanelW = Math.min(185, w * 0.34);
      const sceneW = w - barPanelW - 16;

      if (mode === 'push') {
        const gy = h * 0.68;
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(24, gy);
        ctx.lineTo(sceneW - 16, gy);
        ctx.stroke();

        const bx = 56 + (sceneW - 120) * progressT;
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(bx - 24, gy - 40, 48, 40, 6);
        ctx.fill();

        const rad = (angle * Math.PI) / 180;
        const fl = 58;
        drawArrow(ctx, bx, gy - 20, bx + fl * Math.cos(rad), gy - 20 - fl * Math.sin(rad), '#d97706', 2.6, 8, `F=${force}N`);
        ctx.save();
        ctx.setLineDash([4, 4]);
        drawArrow(ctx, bx, gy - 20, bx + fl * Math.cos(rad), gy - 20, '#059669', 1.8, 6, 'F cosθ', { dy: 14 });
        ctx.restore();
      } else if (mode === 'ramp') {
        const gy = h - 38;
        const leftX = 36;
        const rightX = sceneW - 24;
        const topY = Math.max(46, gy - (height / 12) * (h - 105));

        ctx.fillStyle = dark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.18)';
        ctx.strokeStyle = dark ? '#64748b' : '#475569';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftX, topY);
        ctx.lineTo(leftX, gy);
        ctx.lineTo(rightX, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const bx = leftX + (rightX - leftX) * progressT;
        const by = topY + (gy - topY) * progressT;
        const rampAng = Math.atan2(gy - topY, rightX - leftX);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(rampAng);
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(-18, -28, 36, 28, 5);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillText(`h = ${height}m`, leftX + 6, (topY + gy) / 2);
      } else {
        // Spring compression & release
        const gy = h * 0.65;
        const wallX = 34;
        ctx.fillStyle = dark ? '#475569' : '#64748b';
        ctx.fillRect(wallX - 8, gy - 68, 8, 70);
        ctx.strokeStyle = dark ? '#475569' : '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wallX, gy);
        ctx.lineTo(sceneW - 18, gy);
        ctx.stroke();

        const maxLen = sceneW - 110;
        const minLen = maxLen * 0.35;
        const curLen = minLen + (maxLen - minLen) * progressT;

        // Draw zig-zag coils
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wallX, gy - 20);
        const coils = 10;
        for (let i = 1; i < coils; i++) {
          const cx = wallX + (i / coils) * curLen;
          const cy = gy - 20 + (i % 2 === 0 ? -12 : 12);
          ctx.lineTo(cx, cy);
        }
        ctx.lineTo(wallX + curLen, gy - 20);
        ctx.stroke();

        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(wallX + curLen, gy - 40, 40, 40, 6);
        ctx.fill();
      }

      // Live Energy Bars panel on right side of canvas
      const panelX = sceneW + 8;
      ctx.fillStyle = dark ? '#111827' : '#f8fafc';
      ctx.strokeStyle = dark ? '#1e293b' : '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(panelX, 16, barPanelW, h - 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Energy Bars (J)', panelX + 10, 34);

      const bars = [
        { label: 'K', val: calc.K, color: '#059669' },
        { label: mode === 'spring' ? 'Us' : 'Ug', val: mode === 'spring' ? calc.Us : calc.Ug, color: '#2563eb' },
        { label: 'Eth', val: calc.Eth, color: '#dc2626' },
        { label: 'Tot', val: calc.Etot, color: '#64748b' },
      ];
      const maxBarH = h - 98;
      const bw = Math.max(18, (barPanelW - 36) / bars.length - 6);
      const baseBarY = h - 40;
      bars.forEach((b, i) => {
        const bx = panelX + 14 + i * (bw + 8);
        const frac = Math.max(0, Math.min(1, b.val / calc.eRefMax));
        const bh = frac * maxBarH;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(bx, baseBarY - bh, bw, Math.max(2, bh), [3, 3, 0, 0]);
        ctx.fill();
        ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, bx + bw / 2, baseBarY + 14);
        ctx.font = '500 9px "IBM Plex Mono", monospace';
        ctx.fillText(b.val.toFixed(0), bx + bw / 2, baseBarY - bh - 5);
      });
      ctx.textAlign = 'left';
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [mode, progressT, angle, force, height, calc]);

  // Force-displacement F(x) graph (area = work!)
  const fxData = useMemo(() => {
    const rad = (angle * Math.PI) / 180;
    const steps = 25;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const f = i / steps;
      if (mode === 'spring') {
        const x = Number((springX * f).toFixed(2));
        return { x, F: Number((springK * x).toFixed(1)) };
      }
      if (mode === 'push') {
        const x = Number((dist * f).toFixed(2));
        return { x, F: Number((force * Math.cos(rad)).toFixed(1)) };
      }
      const sRad = (Math.max(12, Math.min(55, angle)) * Math.PI) / 180;
      const rampLen = height / Math.sin(sRad);
      return {
        x: Number((rampLen * f).toFixed(2)),
        F: Number((mass * g * Math.sin(sRad)).toFixed(1)),
      };
    });
  }, [mode, angle, springX, springK, dist, force, height, mass]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    mode === 'spring'
      ? {
          labelBn: 'স্প্রিংয়ের পরিবর্তনশীল বলের কাজ / স্থিতিশক্তি',
          latex: 'U_s = \\int_0^x kx\\,dx = \\frac{1}{2}kx^2',
          substitutedLatex: `U_{s,0} = \\frac{1}{2}(${springK})(${springX})^2`,
          resultText: `সর্বোচ্চ Us = ${(0.5 * springK * springX * springX).toFixed(2)} J  ·  বর্তমান K = ${calc.K.toFixed(2)} J`,
          conditionNoteBn: 'F-x গ্রাফের ত্রিভুজ ক্ষেত্রফলই সঞ্চিত স্প্রিং শক্তি।',
        }
      : mode === 'push'
        ? {
            labelBn: 'ধ্রুব বলের কৃত কাজ',
            latex: 'W = Fs\\cos\\theta',
            substitutedLatex: `W = (${force})(${calc.sCur.toFixed(2)})\\cos ${angle}^\\circ`,
            resultText: `W = ${calc.work.toFixed(2)} J`,
            conditionNoteBn: 'বল ও সরণের মধ্যবর্তী কোণ θ = 90° হলে কাজ ০।',
          }
        : {
            labelBn: 'মহাকর্ষীয় বিভব ও শক্তির সংরক্ষণ',
            latex: 'U_g = mgh, \\quad K + U_g + E_{\\text{th}} = E_{\\text{total}}',
            substitutedLatex: `${calc.K.toFixed(1)} + ${calc.Ug.toFixed(1)} + ${calc.Eth.toFixed(1)} = ${calc.Etot.toFixed(1)}`,
            resultText: `v = ${calc.v.toFixed(2)} m/s`,
            conditionNoteBn: 'ছোট উচ্চতায় Ug = mgh প্রযোজ্য; বড় উচ্চতায় U = -GMm/r।',
          },
    {
      labelBn: 'ক্ষমতা ও কর্মদক্ষতা (Power & Efficiency)',
      latex: 'P = \\frac{W}{t}, \\quad \\eta = \\frac{E_{\\text{useful}}}{E_{\\text{input}}} \\times 100\\%',
      substitutedLatex: `P = \\frac{${calc.Etot.toFixed(1)}}{${duration}}`,
      resultText: `P_avg = ${calc.power.toFixed(1)} W  ·  η = ${calc.eff.toFixed(1)}%`,
      conditionNoteBn: 'ঘর্ষণ না থাকলে যান্ত্রিক দক্ষতা η = 100%।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      presets={[
        {
          label: 'ঘর্ষণহীন ঢাল (η=100%)',
          onApply: () => {
            setMode('ramp');
            setHeight(6);
            setFrictionOn(false);
            setProgressT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'ঘর্ষণযুক্ত ঢাল (তাপক্ষয়)',
          onApply: () => {
            setMode('ramp');
            setHeight(6);
            setFrictionOn(true);
            setMuK(0.25);
            setProgressT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'বাক্স ঠেলা (θ = 60°)',
          onApply: () => {
            setMode('push');
            setForce(50);
            setDist(8);
            setAngle(60);
            setFrictionOn(false);
            setProgressT(0);
            setIsPlaying(true);
          },
        },
        {
          label: 'স্প্রিং রিলিজ',
          onApply: () => {
            setMode('spring');
            setSpringK(160);
            setSpringX(1.5);
            setFrictionOn(false);
            setProgressT(0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[290px] sm:h-[330px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Work, energy and power animation canvas" />
        </div>
      }
      playback={
        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <SegmentedTabs
              value={mode}
              onChange={(mVal) => {
                setMode(mVal);
                setIsPlaying(false);
                setProgressT(0);
              }}
              options={[
                { value: 'ramp', label: 'আনত ঢাল (Ug → K)' },
                { value: 'push', label: 'বাক্স ঠেলা (W = Fs cosθ)' },
                { value: 'spring', label: 'স্প্রিং (Us → K)' },
              ]}
            />
          </div>
          <PlaybackBar
            isPlaying={isPlaying}
            onTogglePlay={() => {
              if (progressT >= 0.99) setProgressT(0);
              setIsPlaying((p) => !p);
            }}
            onReset={() => {
              setIsPlaying(false);
              setProgressT(0);
            }}
            onStepBack={() => {
              setIsPlaying(false);
              setProgressT((p) => Math.max(0, p - 0.05));
            }}
            onStepForward={() => {
              setIsPlaying(false);
              setProgressT((p) => Math.min(1, p + 0.05));
            }}
            speed={speed}
            onSpeedChange={setSpeed}
            time={progressT * duration}
            maxTime={duration}
            onScrub={(nt) => {
              setIsPlaying(false);
              setProgressT(nt / Math.max(0.5, duration));
            }}
          />
        </div>
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="গতিশক্তি (K)" value={calc.K.toFixed(1)} unit="J" tone="success" />
          <MetricCard label={mode === 'spring' ? 'স্প্রিং শক্তি (Us)' : 'বিভবশক্তি (Ug)'} value={(mode === 'spring' ? calc.Us : calc.Ug).toFixed(1)} unit="J" tone="primary" />
          <MetricCard label="তাপক্ষয় (Eth)" value={calc.Eth.toFixed(1)} unit="J" tone="danger" />
          <MetricCard label="মোট শক্তি" value={calc.Etot.toFixed(1)} unit="J" />
          <MetricCard label="কৃত কাজ (W)" value={calc.work.toFixed(1)} unit="J" />
          <MetricCard label="বেগ (v)" value={calc.v.toFixed(2)} unit="m/s" />
          <MetricCard label="গড় ক্ষমতা (P)" value={calc.power.toFixed(1)} unit="W" tone="warning" />
          <MetricCard label="দক্ষতা (η)" value={calc.eff.toFixed(1)} unit="%" />
        </div>
      }
      controls={
        <div className="space-y-4">
          <SliderControl label="ভর" symbol="m" value={mass} min={1} max={20} step={0.5} unit="kg" onChange={setMass} />
          {mode === 'push' ? (
            <>
              <SliderControl label="প্রয়োগ বল" symbol="F" value={force} min={5} max={100} step={1} unit="N" onChange={setForce} />
              <SliderControl label="মোট সরণ" symbol="s" value={dist} min={2} max={20} step={0.5} unit="m" onChange={setDist} />
              <SliderControl label="বল ও সরণের কোণ" symbol="θ" value={angle} min={0} max={90} step={1} unit="°" onChange={setAngle} />
            </>
          ) : mode === 'ramp' ? (
            <>
              <SliderControl label="প্রাথমিক উচ্চতা" symbol="h" value={height} min={1} max={12} step={0.5} unit="m" onChange={setHeight} />
              <SliderControl label="ঢালের কোণ" symbol="θ" value={angle} min={15} max={55} step={1} unit="°" onChange={setAngle} />
            </>
          ) : (
            <>
              <SliderControl label="স্প্রিং ধ্রুবক" symbol="k" value={springK} min={20} max={400} step={10} unit="N/m" onChange={setSpringK} />
              <SliderControl label="সংকোচন" symbol="x" value={springX} min={0.2} max={2.5} step={0.1} unit="m" onChange={setSpringX} />
            </>
          )}
          <SliderControl label="সময়কাল" symbol="t" value={duration} min={1} max={10} step={0.5} unit="s" onChange={setDuration} />
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <ToggleControl label="ঘর্ষণ চালু (Ideal vs Real)" checked={frictionOn} onChange={setFrictionOn} />
            {frictionOn ? (
              <SliderControl label="ঘর্ষণ সহগ" symbol="μk" value={muK} min={0.02} max={0.5} step={0.02} onChange={setMuK} />
            ) : null}
          </div>
        </div>
      }
      graphs={
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            বল-সরণ গ্রাফ F(x) — ছায়াযুক্ত ক্ষেত্রফল = মোট কৃত কাজ ∫F dx
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={fxData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis dataKey="x" tick={{ fontSize: 11 }} unit="m" />
                <YAxis tick={{ fontSize: 11 }} unit="N" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="linear" dataKey="F" name="বল F(x) (N) · ক্ষেত্রফল = কাজ (J)" fill="#d97706" fillOpacity={0.22} stroke="#d97706" strokeWidth={2.2} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim07WorkEnergy;
