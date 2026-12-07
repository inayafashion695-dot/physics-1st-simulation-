import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import type { LiveFormulaSubstitution, SimulationMeta } from '../types/simulation';
import { SimulationShell } from '../components/SimulationShell';
import { MetricCard, SegmentedTabs, SliderControl } from '../components/SimControls';
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

const MATERIALS = {
  steel: { label: 'ইস্পাত (Steel)', Y_GPa: 200, limit_MPa: 250, B_GPa: 160 },
  copper: { label: 'তামা (Copper)', Y_GPa: 120, limit_MPa: 140, B_GPa: 140 },
  aluminum: { label: 'অ্যালুমিনিয়াম (Al)', Y_GPa: 70, limit_MPa: 110, B_GPa: 75 },
  brass: { label: 'পিতল (Brass)', Y_GPa: 100, limit_MPa: 180, B_GPa: 100 },
};

const FLUIDS = {
  water: { label: 'পানি (Water)', rho: 1000, color: 'rgba(14,165,233,0.28)' },
  seawater: { label: 'লবণাক্ত পানি', rho: 1025, color: 'rgba(2,132,199,0.32)' },
  oil: { label: 'তেল (Oil)', rho: 850, color: 'rgba(234,179,8,0.26)' },
  mercury: { label: 'পারদ (Mercury)', rho: 13600, color: 'rgba(100,116,139,0.42)' },
};

type MatKey = keyof typeof MATERIALS;
type FluidKey = keyof typeof FLUIDS;

export const Sim09ElasticityFluids: React.FC<Props> = ({ meta }) => {
  const [tab, setTab] = useState<'elastic' | 'fluid'>('elastic');

  // Elasticity state
  const [mat, setMat] = useState<MatKey>('steel');
  const [lengthM, setLengthM] = useState(2.0);
  const [areaMm2, setAreaMm2] = useState(2.0); // mm^2
  const [forceN, setForceN] = useState(220);

  // Fluid state (Recommended Addition per blueprint)
  const [fluid, setFluid] = useState<FluidKey>('water');
  const [depthM, setDepthM] = useState(5.0);
  const [objVolL, setObjVolL] = useState(10); // Liters (1 L = 0.001 m^3)
  const [objRho, setObjRho] = useState(1800); // kg/m^3

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const g = 9.8;
  const P0 = 101325;

  const matInfo = MATERIALS[mat];
  const elCalc = useMemo(() => {
    const A = areaMm2 * 1e-6;
    const Y = matInfo.Y_GPa * 1e9;
    const stressPa = forceN / A;
    const stressMPa = stressPa / 1e6;
    const strain = stressPa / Y;
    const dL_m = strain * lengthM;
    const dL_mm = dL_m * 1000;
    const energy = 0.5 * forceN * dL_m;
    const exceeded = stressMPa > matInfo.limit_MPa;
    return { A, Y, stressPa, stressMPa, strain, dL_m, dL_mm, energy, exceeded };
  }, [areaMm2, matInfo, forceN, lengthM]);

  const fluidInfo = FLUIDS[fluid];
  const flCalc = useMemo(() => {
    const V = objVolL * 0.001; // m^3
    const pressurePa = P0 + fluidInfo.rho * g * depthM;
    const gaugeKPa = (fluidInfo.rho * g * depthM) / 1000;
    const weightAir = objRho * V * g;
    const floats = objRho < fluidInfo.rho;
    const submergedFrac = floats ? objRho / fluidInfo.rho : 1;
    const displacedV = V * submergedFrac;
    const buoyantF = fluidInfo.rho * g * displacedV;
    const apparentW = Math.max(0, weightAir - buoyantF);
    return { V, pressurePa, gaugeKPa, weightAir, floats, submergedFrac, displacedV, buoyantF, apparentW };
  }, [objVolL, fluidInfo.rho, depthM, objRho]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      if (tab === 'elastic') {
        // Overhead ceiling beam + vertical wire with exaggerated stretch
        const cx = w * 0.48;
        ctx.fillStyle = dark ? '#475569' : '#64748b';
        ctx.fillRect(cx - 90, 26, 180, 12);

        const basePx = 115;
        const visualStretch = Math.min(82, elCalc.dL_mm * 16);
        const wireW = Math.max(3, Math.min(14, Math.sqrt(areaMm2) * 3.5));

        // Original length dashed reference
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = dark ? '#64748b' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(cx - 65, 38 + basePx);
        ctx.lineTo(cx + 65, 38 + basePx);
        ctx.stroke();
        ctx.restore();

        // Wire
        ctx.fillStyle = elCalc.exceeded ? '#dc2626' : '#2563eb';
        ctx.fillRect(cx - wireW / 2, 38, wireW, basePx + visualStretch);

        // Hanging load block
        const loadY = 38 + basePx + visualStretch;
        ctx.fillStyle = dark ? '#1e293b' : '#e2e8f0';
        ctx.strokeStyle = dark ? '#64748b' : '#475569';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - 28, loadY, 56, 38, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = dark ? '#f1f5f9' : '#0f172a';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${forceN}N`, cx, loadY + 23);
        ctx.textAlign = 'left';

        // Delta L bracket
        const bx = cx + 76;
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, 38 + basePx);
        ctx.lineTo(bx, loadY);
        ctx.stroke();
        ctx.fillStyle = '#d97706';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillText(`ΔL = ${elCalc.dL_mm.toFixed(3)} mm`, bx + 8, 38 + basePx + visualStretch / 2 + 4);

        ctx.fillStyle = elCalc.exceeded ? '#dc2626' : dark ? '#cbd5e1' : '#334155';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          elCalc.exceeded
            ? `▲ স্থিতিস্থাপক সীমা (${matInfo.limit_MPa} MPa) অতিক্রান্ত!`
            : `✓ রৈখিক স্থিতিস্থাপক সীমার ভেতরে (সীমা ${matInfo.limit_MPa} MPa)`,
          16,
          h - 16
        );
      } else {
        // Beaker / Tank with fluid, depth pressure gauge, and floating/sinking block
        const tankW = Math.min(340, w - 80);
        const tankH = h - 76;
        const tx = (w - tankW) / 2;
        const ty = 44;
        const surfY = ty + 38;
        const botY = ty + tankH;

        // Fluid fill
        ctx.fillStyle = fluidInfo.color;
        ctx.fillRect(tx, surfY, tankW, botY - surfY);

        // Water surface line
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx, surfY);
        ctx.lineTo(tx + tankW, surfY);
        ctx.stroke();

        // Tank walls
        ctx.strokeStyle = dark ? '#64748b' : '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, botY);
        ctx.lineTo(tx + tankW, botY);
        ctx.lineTo(tx + tankW, ty);
        ctx.stroke();

        // Pressure gauge probe on left
        const probeY = surfY + ((depthM / 20) * (botY - surfY - 12));
        const gx = tx + 42;
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, ty - 6);
        ctx.lineTo(gx, probeY);
        ctx.stroke();
        ctx.fillStyle = '#0f766e';
        ctx.beginPath();
        ctx.arc(gx, probeY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillText(`${(flCalc.pressurePa / 1000).toFixed(1)} kPa`, gx + 10, probeY + 4);

        // Submerged or floating block
        const boxSize = 54;
        const bx = tx + tankW * 0.62 - boxSize / 2;
        const by = flCalc.floats
          ? surfY - boxSize * (1 - flCalc.submergedFrac)
          : botY - boxSize - 4;

        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.roundRect(bx, by, boxSize, boxSize, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${objRho}`, bx + boxSize / 2, by + boxSize / 2 + 3);
        ctx.textAlign = 'left';

        // Weight downward & Buoyant upward arrows
        const midX = bx + boxSize / 2;
        const midY = by + boxSize / 2;
        const maxF = Math.max(flCalc.weightAir, flCalc.buoyantF, 1);
        drawArrow(ctx, midX - 10, midY, midX - 10, midY + (flCalc.weightAir / maxF) * 52, '#dc2626', 2.4, 7, 'W');
        drawArrow(ctx, midX + 10, midY, midX + 10, midY - (flCalc.buoyantF / maxF) * 52, '#059669', 2.4, 7, 'FB');

        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          flCalc.floats
            ? `অবস্থা: ভাসছে (${(flCalc.submergedFrac * 100).toFixed(0)}% ডুবে আছে · W = FB)`
            : `অবস্থা: ডুবে গেছে (আপাত ওজন = ${flCalc.apparentW.toFixed(1)} N)`,
          16,
          22
        );
      }
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [tab, elCalc, areaMm2, forceN, matInfo.limit_MPa, fluidInfo, depthM, flCalc, objRho]);

  const stressStrainData = useMemo(() => {
    const maxF = Math.max(forceN * 1.4, matInfo.limit_MPa * areaMm2 * 1.1);
    return Array.from({ length: 21 }, (_, i) => {
      const f = (i / 20) * maxF;
      const stMPa = f / areaMm2;
      const strainPct = (stMPa / (matInfo.Y_GPa * 1000)) * 100;
      const extMm = (strainPct / 100) * lengthM * 1000;
      return {
        strain: Number(strainPct.toFixed(4)),
        stress: Number(stMPa.toFixed(1)),
        ext: Number(extMm.toFixed(3)),
        F: Number(f.toFixed(0)),
      };
    });
  }, [forceN, matInfo, areaMm2, lengthM]);

  const pressureDepthData = useMemo(() => {
    return Array.from({ length: 21 }, (_, i) => ({
      depth: i,
      pressure: Number(((P0 + fluidInfo.rho * g * i) / 1000).toFixed(1)),
    }));
  }, [fluidInfo.rho]);

  const liveFormulas: LiveFormulaSubstitution[] =
    tab === 'elastic'
      ? [
          {
            labelBn: 'পীড়ন, বিকৃতি ও ইয়ং-এর গুণাঙ্ক',
            latex: 'Y = \\frac{F/A}{\\Delta L/L} = \\frac{FL}{A\\Delta L}',
            substitutedLatex: `\\Delta L = \\frac{(${forceN})(${lengthM})}{(${areaMm2}\\times 10^{-6})(${matInfo.Y_GPa}\\times 10^9)}`,
            resultText: `ΔL = ${elCalc.dL_mm.toFixed(3)} mm  ·  Stress = ${elCalc.stressMPa.toFixed(1)} MPa`,
            conditionNoteBn: elCalc.exceeded ? 'সতর্কতা: রৈখিক স্থিতিস্থাপক সীমা অতিক্রান্ত!' : 'রৈখিক স্থিতিস্থাপক সীমার মধ্যে প্রযোজ্য।',
            isApplicable: !elCalc.exceeded,
          },
          {
            labelBn: 'স্থিতিস্থাপক সঞ্চিত শক্তি',
            latex: 'U = \\frac{1}{2}F\\Delta L',
            substitutedLatex: `U = 0.5(${forceN})(${elCalc.dL_m.toExponential(2)})`,
            resultText: `U = ${elCalc.energy.toFixed(4)} J`,
            conditionNoteBn: 'Force-Extension গ্রাফের নিচের ত্রিভুজ ক্ষেত্রফল।',
          },
        ]
      : [
          {
            labelBn: 'তরলচাপ (সুপারিশকৃত সংযোজন)',
            latex: 'P = P_0 + \\rho g h',
            substitutedLatex: `P = 101.3\\text{kPa} + (${fluidInfo.rho})(9.8)(${depthM})`,
            resultText: `P = ${(flCalc.pressurePa / 1000).toFixed(2)} kPa  (Gauge: ${flCalc.gaugeKPa.toFixed(2)} kPa)`,
            conditionNoteBn: 'স্থির ও অসংকোচনীয় তরলের জন্য (Blueprint Section 5 সংযোজন)।',
            isRecommended: true,
          },
          {
            labelBn: 'আর্কিমিডিসের প্লবতা (সুপারিশকৃত সংযোজন)',
            latex: 'F_B = \\rho_{\\text{fluid}} g V_{\\text{displaced}}',
            substitutedLatex: `F_B = (${fluidInfo.rho})(9.8)(${flCalc.displacedV.toFixed(4)})`,
            resultText: `F_B = ${flCalc.buoyantF.toFixed(1)} N  ·  আপাত ওজন = ${flCalc.apparentW.toFixed(1)} N`,
            conditionNoteBn: 'বস্তু ভাসলে F_B = W এবং আপাত ওজন ০।',
            isRecommended: true,
          },
        ];

  return (
    <SimulationShell
      meta={meta}
      schematicNote={tab === 'elastic' ? 'Schematic / not to scale — তারের অতি ক্ষুদ্র প্রসারণ (mm) দৃশ্যমান করতে বর্ধিত করা হয়েছে।' : undefined}
      extraBanner={
        tab === 'fluid' ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              <strong>সুপারিশকৃত সংযোজন:</strong> মূল PDF স্ক্যানে তরল-সম্পর্কিত অংশ অস্পষ্ট থাকায় ব্লুপ্রিন্টের নির্দেশনা অনুযায়ী তরলচাপ ও প্লবতা আলাদাভাবে চিহ্নিত করা হয়েছে।
            </span>
          </div>
        ) : null
      }
      presets={[
        { label: 'ইস্পাত বনাম তামা', onApply: () => { setTab('elastic'); setMat('copper'); setForceN(220); } },
        { label: 'সীমা অতিক্রম পরীক্ষা', onApply: () => { setTab('elastic'); setMat('aluminum'); setAreaMm2(1.5); setForceN(280); } },
        { label: 'পানিতে ভাসমান কাঠ', onApply: () => { setTab('fluid'); setFluid('water'); setObjRho(650); } },
        { label: 'পারদে ভাসমান লোহা', onApply: () => { setTab('fluid'); setFluid('mercury'); setObjRho(7800); } },
      ]}
      canvas={
        <div className="h-[290px] sm:h-[330px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Elasticity and fluid properties canvas" />
        </div>
      }
      playback={
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'elastic', label: 'স্থিতিস্থাপকতা (পীড়ন-বিকৃতি)' },
              { value: 'fluid', label: 'তরলচাপ ও প্লবতা (সুপারিশকৃত)' },
            ]}
          />
        </div>
      }
      metrics={
        tab === 'elastic' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="পীড়ন (Stress)" value={elCalc.stressMPa.toFixed(1)} unit="MPa" tone={elCalc.exceeded ? 'danger' : 'primary'} />
            <MetricCard label="বিকৃতি (Strain)" value={(elCalc.strain * 100).toFixed(4)} unit="%" />
            <MetricCard label="প্রসারণ (ΔL)" value={elCalc.dL_mm.toFixed(3)} unit="mm" tone="warning" />
            <MetricCard label="সঞ্চিত শক্তি (U)" value={elCalc.energy.toFixed(4)} unit="J" tone="success" />
            <MetricCard label="ইয়ং গুণাঙ্ক (Y)" value={String(matInfo.Y_GPa)} unit="GPa" />
            <MetricCard label="আয়তন গুণাঙ্ক (B)" value={String(matInfo.B_GPa)} unit="GPa" />
            <MetricCard label="Elastic Limit" value={String(matInfo.limit_MPa)} unit="MPa" />
            <MetricCard label="অবস্থা" value={elCalc.exceeded ? 'সীমা পার' : 'স্থিতিস্থাপক'} tone={elCalc.exceeded ? 'danger' : 'success'} />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard label="মোট চাপ (P)" value={(flCalc.pressurePa / 1000).toFixed(1)} unit="kPa" tone="primary" />
            <MetricCard label="গেজ চাপ (ρgh)" value={flCalc.gaugeKPa.toFixed(1)} unit="kPa" />
            <MetricCard label="প্লবতা বল (F_B)" value={flCalc.buoyantF.toFixed(1)} unit="N" tone="success" />
            <MetricCard label="বাতাসে ওজন (W)" value={flCalc.weightAir.toFixed(1)} unit="N" />
            <MetricCard label="আপাত ওজন" value={flCalc.apparentW.toFixed(1)} unit="N" tone="warning" />
            <MetricCard label="নিমজ্জিত অংশ" value={(flCalc.submergedFrac * 100).toFixed(0)} unit="%" />
            <MetricCard label="তরলের ঘনত্ব (ρ)" value={String(fluidInfo.rho)} unit="kg/m³" />
            <MetricCard label="বস্তুর ঘনত্ব" value={String(objRho)} unit="kg/m³" />
          </div>
        )
      }
      controls={
        tab === 'elastic' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                উপাদান (Material / Young&apos;s Modulus)
              </label>
              <select
                value={mat}
                onChange={(e) => setMat(e.target.value as MatKey)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(MATERIALS) as MatKey[]).map((k) => (
                  <option key={k} value={k}>
                    {MATERIALS[k].label} — {MATERIALS[k].Y_GPa} GPa
                  </option>
                ))}
              </select>
            </div>
            <SliderControl label="প্রয়োগ বল" symbol="F" value={forceN} min={10} max={600} step={10} unit="N" onChange={setForceN} />
            <SliderControl label="তারের আদি দৈর্ঘ্য" symbol="L" value={lengthM} min={0.5} max={5.0} step={0.1} unit="m" onChange={setLengthM} />
            <SliderControl label="প্রস্থচ্ছেদ ক্ষেত্রফল" symbol="A" value={areaMm2} min={0.5} max={10.0} step={0.1} unit="mm²" onChange={setAreaMm2} />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                তরলের ধরন (Fluid)
              </label>
              <select
                value={fluid}
                onChange={(e) => setFluid(e.target.value as FluidKey)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(FLUIDS) as FluidKey[]).map((k) => (
                  <option key={k} value={k}>
                    {FLUIDS[k].label} ({FLUIDS[k].rho} kg/m³)
                  </option>
                ))}
              </select>
            </div>
            <SliderControl label="গেজের গভীরতা" symbol="h" value={depthM} min={0} max={20} step={0.5} unit="m" onChange={setDepthM} />
            <SliderControl label="বস্তুর ঘনত্ব" symbol="ρ_obj" value={objRho} min={200} max={10000} step={100} unit="kg/m³" onChange={setObjRho} />
            <SliderControl label="বস্তুর আয়তন" symbol="V" value={objVolL} min={1} max={30} step={1} unit="L" onChange={setObjVolL} hint="1000 L = 1 m³" />
          </div>
        )
      }
      graphs={
        tab === 'elastic' ? (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Stress-Strain গ্রাফ (ঢাল = Y = {matInfo.Y_GPa} GPa) ও Force-Extension সঞ্চিত শক্তি
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stressStrainData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="strain" tick={{ fontSize: 11 }} unit="%" />
                  <YAxis tick={{ fontSize: 11 }} unit="MPa" />
                  <ReferenceLine y={matInfo.limit_MPa} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'Elastic Limit', fontSize: 10, fill: '#dc2626' }} />
                  <Tooltip />
                  <Area type="linear" dataKey="stress" name="Stress (MPa)" fill="#2563eb" fillOpacity={0.18} stroke="#2563eb" strokeWidth={2.2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              গভীরতার সাথে তরলচাপের পরিবর্তন (P = P₀ + ρgh)
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pressureDepthData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="depth" tick={{ fontSize: 11 }} unit="m" />
                  <YAxis tick={{ fontSize: 11 }} unit="kPa" />
                  <ReferenceLine x={depthM} stroke="#0f766e" strokeDasharray="4 4" />
                  <Tooltip />
                  <Line type="linear" dataKey="pressure" name="মোট চাপ P (kPa)" stroke="#0284c7" strokeWidth={2.4} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim09ElasticityFluids;
