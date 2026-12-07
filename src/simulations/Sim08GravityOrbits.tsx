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
import { drawArrow, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

const G_CONST = 6.6743e-11;

const PLANETS = {
  earth: { label: 'পৃথিবী (Earth)', M: 5.972e24, R_km: 6371, color: '#2563eb' },
  moon: { label: 'চাঁদ (Moon)', M: 7.342e22, R_km: 1737, color: '#64748b' },
  mars: { label: 'মঙ্গল (Mars)', M: 6.417e23, R_km: 3390, color: '#dc2626' },
};

type PlanetKey = keyof typeof PLANETS;

interface OrbitState {
  x: number; // in units of R (planet radius)
  y: number;
  vx: number; // dimensionless normalized so GM = 1
  vy: number;
  trail: { x: number; y: number }[];
  crashed: boolean;
}

export const Sim08GravityOrbits: React.FC<Props> = ({ meta }) => {
  const [planet, setPlanet] = useState<PlanetKey>('earth');
  const [altKm, setAltKm] = useState(2000);
  const [satMass, setSatMass] = useState(500);
  const [speedMult, setSpeedMult] = useState(1.0); // multiplier of circular orbital velocity v_o
  const [depthFrac, setDepthFrac] = useState(0.25); // d/R for interior g' inspector
  const [showField, setShowField] = useState(true);
  const [graphTab, setGraphTab] = useState<'g' | 'f' | 'kepler'>('g');

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  const pInfo = PLANETS[planet];
  const R = pInfo.R_km * 1000;
  const h = altKm * 1000;
  const r = R + h;
  const rNorm = r / R;

  const initOrbit = (): OrbitState => {
    const vCirc = Math.sqrt(1 / rNorm);
    return {
      x: rNorm,
      y: 0,
      vx: 0,
      vy: vCirc * speedMult,
      trail: [{ x: rNorm, y: 0 }],
      crashed: false,
    };
  };

  const orbitRef = useRef<OrbitState>(initOrbit());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const resetOrbit = () => {
    orbitRef.current = initOrbit();
  };

  useEffect(() => {
    orbitRef.current = initOrbit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet, altKm, speedMult]);

  // Physics quantities in SI
  const calc = useMemo(() => {
    const gSurf = (G_CONST * pInfo.M) / (R * R);
    const gAlt = gSurf * (R / r) ** 2;
    const gDepth = gSurf * (1 - depthFrac);
    const F = (G_CONST * pInfo.M * satMass) / (r * r);
    const V = -(G_CONST * pInfo.M) / r;
    const U = V * satMass;
    const vo = Math.sqrt((G_CONST * pInfo.M) / r);
    const ve = Math.sqrt((2 * G_CONST * pInfo.M) / r);
    const vInit = vo * speedMult;
    const K = 0.5 * satMass * vInit * vInit;
    const Etot = K + U;
    const T_sec = 2 * Math.PI * Math.sqrt(r ** 3 / (G_CONST * pInfo.M));
    const orbitType =
      speedMult >= Math.SQRT2 - 0.005
        ? 'মুক্তি পথ (Escape · E ≥ 0)'
        : Math.abs(speedMult - 1) < 0.02
          ? 'বৃত্তাকার কক্ষপথ (Circular)'
          : speedMult < 0.85
            ? 'পতন / উপবৃত্ত (Sub-orbital / Elliptical)'
            : 'উপবৃত্তাকার কক্ষপথ (Elliptical)';
    return { gSurf, gAlt, gDepth, F, V, U, vo, ve, vInit, K, Etot, T_sec, orbitType };
  }, [pInfo.M, R, r, satMass, speedMult, depthFrac]);

  // Animation loop with RK4 integrator (normalized GM = 1)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const stepRK4 = (st: OrbitState, dt: number) => {
      if (st.crashed) return;
      const acc = (x: number, y: number) => {
        const d2 = x * x + y * y;
        const d3 = Math.pow(Math.max(0.05, d2), 1.5);
        return { ax: -x / d3, ay: -y / d3 };
      };
      const a1 = acc(st.x, st.y);
      const k1x = st.vx, k1y = st.vy;

      const x2 = st.x + 0.5 * dt * k1x, y2 = st.y + 0.5 * dt * k1y;
      const vx2 = st.vx + 0.5 * dt * a1.ax, vy2 = st.vy + 0.5 * dt * a1.ay;
      const a2 = acc(x2, y2);

      const x3 = st.x + 0.5 * dt * vx2, y3 = st.y + 0.5 * dt * vy2;
      const vx3 = st.vx + 0.5 * dt * a2.ax, vy3 = st.vy + 0.5 * dt * a2.ay;
      const a3 = acc(x3, y3);

      const x4 = st.x + dt * vx3, y4 = st.y + dt * vy3;
      const vx4 = st.vx + dt * a3.ax, vy4 = st.vy + dt * a3.ay;
      const a4 = acc(x4, y4);

      st.x += (dt / 6) * (k1x + 2 * vx2 + 2 * vx3 + vx4);
      st.y += (dt / 6) * (k1y + 2 * vy2 + 2 * vy3 + vy4);
      st.vx += (dt / 6) * (a1.ax + 2 * a2.ax + 2 * a3.ax + a4.ax);
      st.vy += (dt / 6) * (a1.ay + 2 * a2.ay + 2 * a3.ay + a4.ay);

      const dist = Math.hypot(st.x, st.y);
      if (dist <= 1.0) {
        st.crashed = true;
        st.x /= dist;
        st.y /= dist;
      }
      if (dist < 14) {
        st.trail.push({ x: st.x, y: st.y });
        if (st.trail.length > 420) st.trail.shift();
      }
    };

    const draw = () => {
      if (isPlaying) {
        const subSteps = 4;
        const dt = (0.045 * speed) / subSteps;
        for (let i = 0; i < subSteps; i++) stepRK4(orbitRef.current, dt);
      }

      const { w, h: ch, dark } = prepHiDPICanvas(canvas, ctx);
      // Deep space-tinted subtle canvas background
      ctx.fillStyle = dark ? '#090f1d' : '#f8fafc';
      ctx.fillRect(0, 0, w, ch);

      const cx = w * 0.5;
      const cy = ch * 0.52;
      const scale = Math.min(w, ch) / (Math.max(4.8, rNorm * 3.1));

      // Gravitational field arrows
      if (showField) {
        const col = dark ? 'rgba(148,163,184,0.28)' : 'rgba(71,85,105,0.22)';
        for (let ring = 1.6; ring <= 3.6; ring += 1.0) {
          for (let k = 0; k < 12; k++) {
            const ang = (k * Math.PI * 2) / 12;
            const sx = cx + Math.cos(ang) * ring * scale;
            const sy = cy + Math.sin(ang) * ring * scale;
            const len = Math.max(8, 22 / (ring * ring));
            drawArrow(ctx, sx, sy, sx - Math.cos(ang) * len, sy - Math.sin(ang) * len, col, 1.2, 4);
          }
        }
      }

      // Reference circular orbit ring
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, rNorm * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Planet
      const pRad = Math.max(18, scale);
      ctx.fillStyle = pInfo.color;
      ctx.beginPath();
      ctx.arc(cx, cy, pRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? '#93c5fd' : '#1e3a8a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Interior depth circle
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(cx, cy, pRad * (1 - depthFrac), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Satellite trail
      const st = orbitRef.current;
      if (st.trail.length > 1) {
        ctx.strokeStyle = speedMult >= Math.SQRT2 - 0.005 ? '#dc2626' : '#059669';
        ctx.lineWidth = 2;
        ctx.beginPath();
        st.trail.forEach((pt, i) => {
          const px = cx + pt.x * scale;
          const py = cy - pt.y * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }

      // Satellite + vectors
      const sx = cx + st.x * scale;
      const sy = cy - st.y * scale;
      if (!st.crashed && Math.hypot(st.x, st.y) < 10) {
        const d = Math.hypot(st.x, st.y);
        drawArrow(ctx, sx, sy, sx - (st.x / d) * 28, sy + (st.y / d) * 28, '#dc2626', 2, 7, 'Fg');
        drawArrow(ctx, sx, sy, sx + st.vx * 42, sy - st.vy * 42, '#2563eb', 2, 7, 'v');
      }
      ctx.fillStyle = st.crashed ? '#dc2626' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? '#0f172a' : '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(st.crashed ? '▲ উপগ্রহ পৃষ্ঠে আছড়ে পড়েছে (রিসেট করুন)' : calc.orbitType, 16, 22);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, showField, rNorm, pInfo.color, depthFrac, speedMult, calc.orbitType]);

  // Graphs: g(r) including interior (0..R) and exterior (R..4R)
  const gProfileData = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const ratio = i * 0.1; // r / R
      const gVal = ratio <= 1 ? calc.gSurf * ratio : calc.gSurf / (ratio * ratio);
      pts.push({
        ratio: Number(ratio.toFixed(1)),
        g: Number(gVal.toFixed(2)),
      });
    }
    return pts;
  }, [calc.gSurf]);

  const forceData = useMemo(() => {
    const pts = [];
    for (let i = 10; i <= 45; i += 2) {
      const ratio = i * 0.1;
      const rVal = ratio * R;
      const fKN = (G_CONST * pInfo.M * satMass) / (rVal * rVal) / 1000;
      pts.push({
        ratio: Number(ratio.toFixed(1)),
        F: Number(fKN.toFixed(2)),
      });
    }
    return pts;
  }, [R, pInfo.M, satMass]);

  const keplerData = useMemo(() => {
    const pts = [];
    for (let i = 11; i <= 50; i += 3) {
      const ratio = i * 0.1;
      const rVal = ratio * R;
      const tHours = (2 * Math.PI * Math.sqrt(rVal ** 3 / (G_CONST * pInfo.M))) / 3600;
      pts.push({
        ratio: Number(ratio.toFixed(1)),
        T: Number(tHours.toFixed(2)),
      });
    }
    return pts;
  }, [R, pInfo.M]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'উচ্চতা ও গভীরতায় g-এর পরিবর্তন',
      latex: "g'(h) = g\\left(\\frac{R}{R+h}\\right)^2, \\quad g'(d) \\approx g\\left(1 - \\frac{d}{R}\\right)",
      substitutedLatex: `g'(${altKm}\\text{km}) = ${calc.gSurf.toFixed(2)}\\left(\\frac{${pInfo.R_km}}{${pInfo.R_km + altKm}}\\right)^2`,
      resultText: `g'(h) = ${calc.gAlt.toFixed(2)} m/s²  ·  g'(d) = ${calc.gDepth.toFixed(2)} m/s²`,
      conditionNoteBn: 'গভীরতার সূত্রে সমসত্ত্ব ঘনত্ব (uniform density) ধরা হয়েছে।',
    },
    {
      labelBn: 'কক্ষীয় বেগ ও মুক্তিবেগ',
      latex: 'v_o = \\sqrt{\\frac{GM}{r}}, \\quad v_e = \\sqrt{\\frac{2GM}{r}} = \\sqrt{2}\\,v_o',
      substitutedLatex: `v_{\\text{init}} = ${speedMult.toFixed(2)} \\times ${(calc.vo / 1000).toFixed(2)}\\text{ km/s}`,
      resultText: `v_o = ${(calc.vo / 1000).toFixed(2)} km/s  ·  v_e = ${(calc.ve / 1000).toFixed(2)} km/s`,
      conditionNoteBn: 'v ≥ √2 v_o (≈1.414 v_o) হলে উপগ্রহ মুক্ত হয়ে যায়।',
    },
    {
      labelBn: 'মহাকর্ষীয় বিভব ও মোট যান্ত্রিক শক্তি',
      latex: 'V = -\\frac{GM}{r}, \\quad E = K + U = \\frac{1}{2}mv^2 - \\frac{GMm}{r}',
      substitutedLatex: `E = ${(calc.K / 1e9).toFixed(2)}\\text{ GJ} + (${(calc.U / 1e9).toFixed(2)}\\text{ GJ})`,
      resultText: `E = ${(calc.Etot / 1e9).toFixed(2)} GJ (${calc.Etot < 0 ? 'আবদ্ধ কক্ষপথ' : 'মুক্ত পথ'})`,
      conditionNoteBn: 'অসীমে বিভব ০ ধরায় আকর্ষণধর্মী মহাকর্ষীয় বিভব ঋণাত্মক।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      schematicNote="Schematic / not to scale — উপগ্রহের চিহ্ন ও কক্ষপথ শেখার সুবিধার্থে অনুপাতের চেয়ে স্পষ্ট করে দেখানো হয়েছে।"
      presets={[
        {
          label: 'বৃত্তাকার কক্ষপথ (1.0×v₀)',
          onApply: () => {
            setPlanet('earth');
            setAltKm(2500);
            setSpeedMult(1.0);
            setIsPlaying(true);
          },
        },
        {
          label: 'উপবৃত্তাকার (1.2×v₀)',
          onApply: () => {
            setPlanet('earth');
            setAltKm(2000);
            setSpeedMult(1.2);
            setIsPlaying(true);
          },
        },
        {
          label: 'মুক্তিবেগ (Escape 1.45×)',
          onApply: () => {
            setPlanet('earth');
            setAltKm(2000);
            setSpeedMult(1.45);
            setIsPlaying(true);
          },
        },
        {
          label: 'চাঁদের কক্ষপথ',
          onApply: () => {
            setPlanet('moon');
            setAltKm(800);
            setSpeedMult(1.0);
            setIsPlaying(true);
          },
        },
      ]}
      canvas={
        <div className="h-[310px] sm:h-[360px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Gravitational orbit simulation canvas" />
        </div>
      }
      playback={
        <PlaybackBar
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onReset={resetOrbit}
          speed={speed}
          onSpeedChange={setSpeed}
        />
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="পৃষ্ঠে g" value={calc.gSurf.toFixed(2)} unit="m/s²" />
          <MetricCard label="উচ্চতায় g'(h)" value={calc.gAlt.toFixed(2)} unit="m/s²" tone="primary" />
          <MetricCard label="কক্ষীয় বেগ v_o" value={(calc.vo / 1000).toFixed(2)} unit="km/s" tone="success" />
          <MetricCard label="মুক্তিবেগ v_e" value={(calc.ve / 1000).toFixed(2)} unit="km/s" tone="danger" />
          <MetricCard label="মহাকর্ষ বল F" value={(calc.F / 1000).toFixed(2)} unit="kN" />
          <MetricCard label="পর্যায়কাল T" value={(calc.T_sec / 3600).toFixed(2)} unit="ঘণ্টা" />
          <MetricCard label="বিভব V" value={(calc.V / 1e6).toFixed(1)} unit="MJ/kg" />
          <MetricCard label="মোট শক্তি E" value={(calc.Etot / 1e9).toFixed(2)} unit="GJ" tone={calc.Etot < 0 ? 'primary' : 'danger'} />
        </div>
      }
      controls={
        <div className="space-y-4">
          <SegmentedTabs
            value={planet}
            onChange={setPlanet}
            options={[
              { value: 'earth', label: 'পৃথিবী' },
              { value: 'moon', label: 'চাঁদ' },
              { value: 'mars', label: 'মঙ্গল' },
            ]}
          />
          <SliderControl label="উপগ্রহের উচ্চতা" symbol="h" value={altKm} min={200} max={12000} step={100} unit="km" onChange={setAltKm} />
          <SliderControl
            label="প্রাথমিক বেগ গুণক"
            symbol="v/v₀"
            value={speedMult}
            min={0.5}
            max={1.65}
            step={0.02}
            onChange={setSpeedMult}
            hint="1.00 = বৃত্তাকার, ≥ 1.414 = মুক্তি (Escape)"
          />
          <SliderControl label="উপগ্রহের ভর" symbol="m" value={satMass} min={100} max={3000} step={50} unit="kg" onChange={setSatMass} />
          <SliderControl
            label="গভীরতা পরিদর্শক (d/R)"
            symbol="d/R"
            value={depthFrac}
            min={0}
            max={1}
            step={0.05}
            onChange={setDepthFrac}
            hint={`d = ${(depthFrac * pInfo.R_km).toFixed(0)} km ⇒ g' = ${calc.gDepth.toFixed(2)} m/s²`}
          />
          <ToggleControl label="মহাকর্ষীয় ফিল্ড তীর দেখাও" checked={showField} onChange={setShowField} />
        </div>
      }
      graphs={
        <div className="space-y-3">
          <SegmentedTabs
            value={graphTab}
            onChange={setGraphTab}
            options={[
              { value: 'g', label: 'g বনাম r/R (ভেতর ও বাহির)' },
              { value: 'f', label: 'বল F বনাম r/R (1/r²)' },
              { value: 'kepler', label: 'পর্যায়কাল T বনাম r/R' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'g' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={gProfileData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="ratio" tick={{ fontSize: 11 }} label={{ value: 'r / R (1.0 = পৃষ্ঠ)', position: 'insideBottom', offset: -2, fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="m/s²" />
                  <ReferenceLine x={1} stroke="#059669" strokeDasharray="4 4" label={{ value: 'পৃষ্ঠ', fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="g" name="g (m/s²)" stroke="#2563eb" strokeWidth={2.4} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : graphTab === 'f' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={forceData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="ratio" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="kN" />
                  <Tooltip />
                  <Line type="monotone" dataKey="F" name="মহাকর্ষ বল F (kN)" stroke="#dc2626" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={keplerData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="ratio" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="hr" />
                  <Tooltip />
                  <Line type="monotone" dataKey="T" name="পর্যায়কাল T (ঘণ্টা)" stroke="#0f766e" strokeWidth={2.2} dot={false} />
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

export default Sim08GravityOrbits;
