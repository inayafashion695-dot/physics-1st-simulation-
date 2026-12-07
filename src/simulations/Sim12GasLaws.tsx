import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

const R_GAS = 8.31446; // J / (mol K)
const K_B = 1.38065e-23; // J / K
const N_A = 6.02214e23;

// van der Waals constants in SI: a (Pa m^6 / mol^2), b (m^3 / mol), M (kg/mol)
const GASES = {
  n2: { label: 'নাইট্রোজেন (N₂)', M: 0.02801, a: 0.137, b: 3.87e-5 },
  he: { label: 'হিলিয়াম (He)', M: 0.00400, a: 0.00346, b: 2.38e-5 },
  o2: { label: 'অক্সিজেন (O₂)', M: 0.03200, a: 0.138, b: 3.18e-5 },
  co2: { label: 'কার্বন ডাই-অক্সাইড (CO₂)', M: 0.04401, a: 0.365, b: 4.29e-5 },
};

type GasKey = keyof typeof GASES;

interface Particle {
  x: number; // normalized 0..1 inside chamber
  y: number;
  vx: number;
  vy: number;
}

function createParticles(count: number): Particle[] {
  return Array.from({ length: count }, () => {
    const ang = Math.random() * Math.PI * 2;
    const spd = 0.5 + Math.random() * 1.1;
    return {
      x: 0.08 + Math.random() * 0.84,
      y: 0.08 + Math.random() * 0.84,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
    };
  });
}

export const Sim12GasLaws: React.FC<Props> = ({ meta }) => {
  const [gas, setGas] = useState<GasKey>('n2');
  const [moles, setMoles] = useState(2.0);
  const [tempK, setTempK] = useState(300); // Kelvin!
  const [volL, setVolL] = useState(12.0); // Liters (1 L = 0.001 m^3)
  const [realGas, setRealGas] = useState(false);
  const [graphTab, setGraphTab] = useState<'pv' | 'vt' | 'speed'>('pv');

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>(createParticles(56));
  const collisionsRef = useRef<number>(0);

  const gInfo = GASES[gas];
  const V_m3 = volL * 0.001;
  const tempC = tempK - 273.15;

  const calc = useMemo(() => {
    const pIdealPa = (moles * R_GAS * tempK) / V_m3;
    const denom = Math.max(V_m3 - moles * gInfo.b, V_m3 * 0.15);
    const pVdwPa = (moles * R_GAS * tempK) / denom - (gInfo.a * moles * moles) / (V_m3 * V_m3);
    const pActivePa = realGas ? pVdwPa : pIdealPa;
    const vRms = Math.sqrt((3 * R_GAS * tempK) / gInfo.M);
    const avgKE = 1.5 * K_B * tempK; // per molecule (J)
    const totalN = moles * N_A;
    const density = (moles * gInfo.M) / V_m3;
    // Approximate relative wall collision rate proxy ~ (n/V) * v_rms
    const collProxy = (moles / volL) * (vRms / 100);
    return {
      pIdealKPa: pIdealPa / 1000,
      pVdwKPa: pVdwPa / 1000,
      pActiveKPa: pActivePa / 1000,
      pAtm: pActivePa / 101325,
      vRms,
      avgKE,
      totalN,
      density,
      collProxy,
    };
  }, [moles, tempK, V_m3, gInfo, realGas, volL]);

  // Adjust visual particle count slightly with moles
  useEffect(() => {
    const target = Math.max(16, Math.min(95, Math.round(moles * 24)));
    const cur = particlesRef.current;
    if (cur.length < target) {
      particlesRef.current = [...cur, ...createParticles(target - cur.length)];
    } else if (cur.length > target) {
      particlesRef.current = cur.slice(0, target);
    }
  }, [moles]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const speedFactor = (calc.vRms / 517) * 0.012; // normalized around N2 at 300K

    const draw = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);

      const padL = 36;
      const padR = 44;
      const boxTop = 44;
      const boxH = h - 78;
      const maxBoxW = w - padL - padR;
      const volFrac = Math.max(0.18, Math.min(1, volL / 25));
      const chamberW = maxBoxW * volFrac;

      // Cylinder background track
      ctx.fillStyle = dark ? '#0b1120' : '#f1f5f9';
      ctx.fillRect(padL, boxTop, maxBoxW, boxH);

      // Active gas chamber
      const tempTint = Math.min(1, Math.max(0, (tempK - 150) / 550));
      ctx.fillStyle = dark
        ? `rgba(${Math.round(37 + tempTint * 180)}, ${Math.round(99 - tempTint * 40)}, ${Math.round(235 - tempTint * 180)}, 0.14)`
        : `rgba(${Math.round(37 + tempTint * 195)}, ${Math.round(130 - tempTint * 50)}, ${Math.round(240 - tempTint * 190)}, 0.12)`;
      ctx.fillRect(padL, boxTop, chamberW, boxH);

      // Update & draw molecules
      const pts = particlesRef.current;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (isPlaying) {
          const step = speedFactor * speed;
          p.x += (p.vx * step) / volFrac;
          p.y += p.vy * step;
          if (p.x < 0.02) {
            p.x = 0.02;
            p.vx = Math.abs(p.vx);
            collisionsRef.current += 1;
          } else if (p.x > 0.98) {
            p.x = 0.98;
            p.vx = -Math.abs(p.vx);
            collisionsRef.current += 1;
          }
          if (p.y < 0.03) {
            p.y = 0.03;
            p.vy = Math.abs(p.vy);
          } else if (p.y > 0.97) {
            p.y = 0.97;
            p.vy = -Math.abs(p.vy);
          }
        }
        const px = padL + p.x * chamberW;
        const py = boxTop + p.y * boxH;
        const sp = Math.hypot(p.vx, p.vy) * (calc.vRms / 517);
        ctx.fillStyle = sp > 1.35 ? '#dc2626' : sp > 0.8 ? '#2563eb' : '#0891b2';
        ctx.beginPath();
        ctx.arc(px, py, realGas ? 4.4 : 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cylinder outer walls
      ctx.strokeStyle = dark ? '#64748b' : '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(padL + maxBoxW, boxTop);
      ctx.lineTo(padL, boxTop);
      ctx.lineTo(padL, boxTop + boxH);
      ctx.lineTo(padL + maxBoxW, boxTop + boxH);
      ctx.stroke();

      // Movable piston head & rod
      const pistonX = padL + chamberW;
      ctx.fillStyle = dark ? '#475569' : '#64748b';
      ctx.fillRect(pistonX, boxTop + 1, 14, boxH - 2);
      ctx.fillStyle = dark ? '#334155' : '#94a3b8';
      ctx.fillRect(pistonX + 14, boxTop + boxH / 2 - 6, Math.max(20, w - pistonX - 24), 12);

      // Top readout bar
      ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.fillText(
        `V = ${volL.toFixed(1)} L  ·  T = ${tempK} K (${tempC.toFixed(0)}°C)  ·  P = ${calc.pActiveKPa.toFixed(1)} kPa (${realGas ? 'van der Waals' : 'Ideal'})`,
        padL,
        24
      );
      ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('নীল/সায়ান = ধীর অণু · লাল = দ্রুত অণু · আয়তন কমালে দেয়ালে সংঘর্ষ বাড়ে', padL, h - 12);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, volL, tempK, tempC, calc.vRms, calc.pActiveKPa, realGas]);

  // P-V isotherm comparison (Ideal vs van der Waals)
  const pvData = useMemo(() => {
    const pts = [];
    for (let vL = 0.5; vL <= 25; vL += 0.8) {
      const vm = vL * 0.001;
      const pId = (moles * R_GAS * tempK) / vm / 1000;
      const denom = vm - moles * gInfo.b;
      const pVdw =
        denom > 0.00005
          ? ((moles * R_GAS * tempK) / denom - (gInfo.a * moles * moles) / (vm * vm)) / 1000
          : null;
      pts.push({
        V: Number(vL.toFixed(1)),
        ideal: Number(Math.min(18000, pId).toFixed(1)),
        vdw: pVdw !== null ? Number(Math.max(0, Math.min(18000, pVdw)).toFixed(1)) : null,
      });
    }
    return pts;
  }, [moles, tempK, gInfo]);

  // V-T Charles's Law line at current ideal pressure
  const vtData = useMemo(() => {
    const pFixPa = calc.pIdealKPa * 1000;
    return Array.from({ length: 13 }, (_, i) => {
      const tk = 100 + i * 50;
      return {
        T: tk,
        V: Number((((moles * R_GAS * tk) / pFixPa) * 1000).toFixed(2)),
      };
    });
  }, [calc.pIdealKPa, moles]);

  // Maxwell-Boltzmann speed distribution f(v)
  const maxwellData = useMemo(() => {
    const pts = [];
    const coef = 4 * Math.PI * Math.pow(gInfo.M / (2 * Math.PI * R_GAS * tempK), 1.5);
    const maxV = Math.max(1200, calc.vRms * 2.3);
    for (let i = 0; i <= 40; i++) {
      const v = (i / 40) * maxV;
      const fv = coef * v * v * Math.exp((-gInfo.M * v * v) / (2 * R_GAS * tempK));
      pts.push({ v: Math.round(v), prob: Number((fv * 1000).toFixed(4)) });
    }
    return pts;
  }, [gInfo.M, tempK, calc.vRms]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    realGas
      ? {
          labelBn: 'বাস্তব গ্যাসের van der Waals সমীকরণ',
          latex: '\\left(P + \\frac{an^2}{V^2}\\right)(V - nb) = nRT',
          substitutedLatex: `a = ${gInfo.a},\\; b = ${gInfo.b.toExponential(2)}`,
          resultText: `P_vdW = ${calc.pVdwKPa.toFixed(2)} kPa  (আদর্শ: ${calc.pIdealKPa.toFixed(2)} kPa)`,
          conditionNoteBn: `বিচ্যুতি = ${((calc.pVdwKPa - calc.pIdealKPa) / Math.max(1e-6, calc.pIdealKPa) * 100).toFixed(2)}%`,
        }
      : {
          labelBn: 'আদর্শ গ্যাস সমীকরণ (Ideal Gas Law)',
          latex: 'PV = nRT = Nk_B T',
          substitutedLatex: `P = \\frac{(${moles})(8.314)(${tempK})}{${V_m3.toFixed(4)}}`,
          resultText: `P = ${calc.pIdealKPa.toFixed(2)} kPa (${calc.pAtm.toFixed(2)} atm)`,
          conditionNoteBn: 'তাপমাত্রা অবশ্যই Kelvin স্কেলে (K = °C + 273.15)।',
        },
    {
      labelBn: 'RMS বেগ ও এক অণুর গড় গতিশক্তি',
      latex: 'v_{\\text{rms}} = \\sqrt{\\frac{3RT}{M}}, \\quad \\bar{K} = \\frac{3}{2}k_B T',
      substitutedLatex: `v_{\\text{rms}} = \\sqrt{\\frac{3(8.314)(${tempK})}{${gInfo.M}}}`,
      resultText: `v_rms = ${calc.vRms.toFixed(1)} m/s  ·  K̄ = ${calc.avgKE.toExponential(2)} J`,
      conditionNoteBn: 'একই T-তে সব গ্যাসের K̄ সমান, কিন্তু হালকা গ্যাসের v_rms বেশি।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      schematicNote="Schematic — বাস্তব পাত্রে ~10²⁴ অণু থাকে; এখানে দৃশ্যমান ~50টি কণা দিয়ে আণবিক গতিতত্ত্ব দেখানো হয়েছে।"
      presets={[
        { label: 'STP-এর কাছাকাছি (N₂)', onApply: () => { setGas('n2'); setMoles(1); setTempK(273); setVolL(22.4); setRealGas(false); } },
        { label: 'বয়েলের সংকোচন (V অর্ধেক)', onApply: () => { setGas('n2'); setMoles(2); setTempK(300); setVolL(6); setRealGas(false); } },
        { label: 'হালকা গ্যাস He (দ্রুত v_rms)', onApply: () => { setGas('he'); setMoles(2); setTempK(300); setVolL(12); setGraphTab('speed'); } },
        { label: 'উচ্চ চাপে CO₂ (Real Gas)', onApply: () => { setGas('co2'); setMoles(4); setTempK(260); setVolL(1.2); setRealGas(true); setGraphTab('pv'); } },
      ]}
      canvas={
        <div className="h-[290px] sm:h-[330px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Gas molecules kinetic theory chamber canvas" />
        </div>
      }
      playback={
        <PlaybackBar
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onReset={() => {
            particlesRef.current = createParticles(Math.max(16, Math.min(95, Math.round(moles * 24))));
            collisionsRef.current = 0;
          }}
          speed={speed}
          onSpeedChange={setSpeed}
        />
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label={realGas ? 'চাপ P (van der Waals)' : 'চাপ P (Ideal)'} value={calc.pActiveKPa.toFixed(1)} unit="kPa" sublabel={`${calc.pAtm.toFixed(2)} atm`} tone="primary" />
          <MetricCard label="তাপমাত্রা (T)" value={String(tempK)} unit="K" sublabel={`${tempC.toFixed(1)} °C`} tone="danger" />
          <MetricCard label="আয়তন (V)" value={volL.toFixed(1)} unit="L" sublabel={`${V_m3.toFixed(4)} m³`} />
          <MetricCard label="RMS বেগ" value={calc.vRms.toFixed(0)} unit="m/s" tone="success" />
          <MetricCard label="গড় গতিশক্তি K̄" value={calc.avgKE.toExponential(2)} unit="J" />
          <MetricCard label="অণুর সংখ্যা (N)" value={calc.totalN.toExponential(2)} />
          <MetricCard label="ঘনত্ব (ρ)" value={calc.density.toFixed(2)} unit="kg/m³" />
          <MetricCard label="সংঘর্ষ হার (সূচক)" value={calc.collProxy.toFixed(2)} tone="warning" />
        </div>
      }
      controls={
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              গ্যাসের ধরন (Molar Mass ও a, b)
            </label>
            <select
              value={gas}
              onChange={(e) => setGas(e.target.value as GasKey)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              {(Object.keys(GASES) as GasKey[]).map((k) => (
                <option key={k} value={k}>
                  {GASES[k].label} (M = {(GASES[k].M * 1000).toFixed(0)} g/mol)
                </option>
              ))}
            </select>
          </div>
          <SliderControl label="তাপমাত্রা (Kelvin)" symbol="T" value={tempK} min={150} max={700} step={5} unit="K" onChange={setTempK} hint={`= ${tempC.toFixed(1)} °C`} />
          <SliderControl label="পাত্রের আয়তন (পিস্টন)" symbol="V" value={volL} min={0.8} max={25} step={0.2} unit="L" onChange={setVolL} />
          <SliderControl label="গ্যাসের পরিমাণ" symbol="n" value={moles} min={0.5} max={5.0} step={0.1} unit="mol" onChange={setMoles} />
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <ToggleControl
              label="বাস্তব গ্যাস (van der Waals)"
              description="অণুর আয়তন (b) ও আকর্ষণ (a) সংশোধন চালু করো"
              checked={realGas}
              onChange={setRealGas}
            />
          </div>
        </div>
      }
      graphs={
        <div className="space-y-3">
          <SegmentedTabs
            value={graphTab}
            onChange={setGraphTab}
            options={[
              { value: 'pv', label: 'P-V Isotherm (Ideal vs Real)' },
              { value: 'vt', label: 'V-T (চার্লসের সূত্র)' },
              { value: 'speed', label: 'Maxwell বেগ বণ্টন' },
            ]}
          />
          <div className="h-64 w-full">
            {graphTab === 'pv' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pvData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="V" tick={{ fontSize: 11 }} unit="L" />
                  <YAxis tick={{ fontSize: 11 }} unit="kPa" />
                  <ReferenceLine x={Number(volL.toFixed(1))} stroke="#dc2626" strokeDasharray="3 3" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="ideal" name="Ideal P (kPa)" stroke="#2563eb" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="vdw" name="van der Waals P (kPa)" stroke="#ea580c" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : graphTab === 'vt' ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={vtData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="T" tick={{ fontSize: 11 }} unit="K" />
                  <YAxis tick={{ fontSize: 11 }} unit="L" />
                  <Tooltip />
                  <Line type="linear" dataKey="V" name="আয়তন V (L) স্থির চাপে" stroke="#059669" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={maxwellData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="v" tick={{ fontSize: 11 }} unit="m/s" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="prob" name={`আপেক্ষিক সম্ভাব্যতা (${gInfo.label})`} stroke="#9333ea" strokeWidth={2.4} dot={false} />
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

export default Sim12GasLaws;
