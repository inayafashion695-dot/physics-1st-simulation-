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
import { MetricCard, SegmentedTabs, SliderControl, ToggleControl } from '../components/SimControls';
import { drawArrow, drawGrid, prepHiDPICanvas } from '../utils/canvas';

interface Props {
  meta: SimulationMeta;
}

type VectorMode = 'add' | 'dot-cross' | 'relative' | 'field';
type FieldOp = 'grad' | 'div' | 'curl';

export const Sim02Vectors: React.FC<Props> = ({ meta }) => {
  const [mode, setMode] = useState<VectorMode>('add');
  const [is3D, setIs3D] = useState(false);
  const [showThird, setShowThird] = useState(false);
  const [showParallelogram, setShowParallelogram] = useState(true);
  const [showComponents, setShowComponents] = useState(true);

  // 2D polar controls for intuitive angle manipulation + z component for 3D
  const [magA, setMagA] = useState(6);
  const [angA, setAngA] = useState(20);
  const [az, setAz] = useState(2);

  const [magB, setMagB] = useState(5);
  const [angB, setAngB] = useState(75);
  const [bz, setBz] = useState(-1);

  const [magC, setMagC] = useState(3.5);
  const [angC, setAngC] = useState(145);

  // Advanced Vector Calculus field panel
  const [fieldOp, setFieldOp] = useState<FieldOp>('grad');
  const [probeX, setProbeX] = useState(1.2);
  const [probeY, setProbeY] = useState(0.8);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const calc = useMemo(() => {
    const rA = (angA * Math.PI) / 180;
    const rB = (angB * Math.PI) / 180;
    const rC = (angC * Math.PI) / 180;

    const ax = magA * Math.cos(rA);
    const ay = magA * Math.sin(rA);
    const azEff = is3D ? az : 0;

    const bx = magB * Math.cos(rB);
    const by = magB * Math.sin(rB);
    const bzEff = is3D ? bz : 0;

    const cx = showThird && mode === 'add' && !is3D ? magC * Math.cos(rC) : 0;
    const cy = showThird && mode === 'add' && !is3D ? magC * Math.sin(rC) : 0;

    const normA = Math.hypot(ax, ay, azEff);
    const normB = Math.hypot(bx, by, bzEff);

    const rx = ax + bx + cx;
    const ry = ay + by + cy;
    const rz = azEff + bzEff;
    const R = Math.hypot(rx, ry, rz);
    const rAngle = (Math.atan2(ry, rx) * 180) / Math.PI;

    const dot = ax * bx + ay * by + azEff * bzEff;
    const crossX = ay * bzEff - azEff * by;
    const crossY = azEff * bx - ax * bzEff;
    const crossZ = ax * by - ay * bx;
    const crossMag = Math.hypot(crossX, crossY, crossZ);

    const cosTheta = normA > 0 && normB > 0 ? Math.min(1, Math.max(-1, dot / (normA * normB))) : 0;
    const thetaBetween = (Math.acos(cosTheta) * 180) / Math.PI;

    // Direction cosines of A
    const l = normA > 0 ? ax / normA : 0;
    const m = normA > 0 ? ay / normA : 0;
    const n = normA > 0 ? azEff / normA : 0;

    // Relative velocity v_21 = B - A
    const relX = bx - ax;
    const relY = by - ay;
    const relZ = bzEff - azEff;
    const relMag = Math.hypot(relX, relY, relZ);
    const relAng = (Math.atan2(relY, relX) * 180) / Math.PI;

    // Field probe math:
    // grad: f(x,y) = x^2 + 0.6 y^2 -> grad f = (2x, 1.2y)
    // div: F(x,y) = (x, y) (source) -> div F = 2
    // curl: F(x,y) = (-y, x) (counterclockwise rotation) -> curl_z = 2
    const gradX = 2 * probeX;
    const gradY = 1.2 * probeY;

    return {
      ax, ay, azEff, normA,
      bx, by, bzEff, normB,
      cx, cy,
      rx, ry, rz, R, rAngle,
      rMax: normA + normB,
      rMin: Math.abs(normA - normB),
      dot, crossX, crossY, crossZ, crossMag,
      thetaBetween,
      l, m, n,
      relX, relY, relZ, relMag, relAng,
      gradX, gradY,
    };
  }, [magA, angA, az, magB, angB, bz, magC, angC, is3D, showThird, mode, probeX, probeY]);

  // Dot vs Cross variation curve with angle 0..180
  const angleGraphData = useMemo(() => {
    const pts = [];
    for (let deg = 0; deg <= 180; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      pts.push({
        angle: deg,
        dot: Number((calc.normA * calc.normB * Math.cos(rad)).toFixed(2)),
        cross: Number((calc.normA * calc.normB * Math.sin(rad)).toFixed(2)),
        resultant: Number(
          Math.sqrt(
            calc.normA ** 2 + calc.normB ** 2 + 2 * calc.normA * calc.normB * Math.cos(rad)
          ).toFixed(2)
        ),
      });
    }
    return pts;
  }, [calc.normA, calc.normB]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const { w, h, dark } = prepHiDPICanvas(canvas, ctx);
      drawGrid(ctx, w, h, 28, dark);

      const ox = w * 0.5;
      const oy = h * 0.54;
      const scale = Math.min(w, h) / 22;

      if (mode === 'field') {
        // Draw 2D vector / scalar field for grad, div, curl
        const fScale = Math.min(w, h) / 7;
        const toX = (x: number) => ox + x * fScale;
        const toY = (y: number) => oy - y * fScale;

        if (fieldOp === 'grad') {
          // Concentric contours of f(x,y) = x^2 + 0.6 y^2
          for (let c = 0.5; c <= 6; c += 0.8) {
            ctx.strokeStyle = dark ? 'rgba(59,130,246,0.22)' : 'rgba(37,99,235,0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(ox, oy, Math.sqrt(c) * fScale, Math.sqrt(c / 0.6) * fScale, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Field arrows
        for (let gx = -3; gx <= 3; gx += 0.75) {
          for (let gy = -2.25; gy <= 2.25; gy += 0.75) {
            if (Math.hypot(gx, gy) < 0.25) continue;
            let vx = 0;
            let vy = 0;
            if (fieldOp === 'grad') {
              vx = 2 * gx;
              vy = 1.2 * gy;
            } else if (fieldOp === 'div') {
              vx = gx;
              vy = gy;
            } else {
              vx = -gy;
              vy = gx;
            }
            const len = Math.hypot(vx, vy);
            const drawL = Math.min(20, len * 6.5);
            const sx = toX(gx);
            const sy = toY(gy);
            drawArrow(
              ctx,
              sx,
              sy,
              sx + (vx / len) * drawL,
              sy - (vy / len) * drawL,
              dark ? 'rgba(148,163,184,0.55)' : 'rgba(71,85,105,0.45)',
              1.3,
              5
            );
          }
        }

        // Probe point
        const px = toX(probeX);
        const py = toY(probeY);
        let pvx = 0;
        let pvy = 0;
        if (fieldOp === 'grad') {
          pvx = calc.gradX;
          pvy = calc.gradY;
        } else if (fieldOp === 'div') {
          pvx = probeX;
          pvy = probeY;
        } else {
          pvx = -probeY;
          pvy = probeX;
        }
        drawArrow(ctx, px, py, px + pvx * 22, py - pvy * 22, '#2563eb', 3, 10, fieldOp === 'grad' ? '∇f' : 'F');
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();

        if (fieldOp === 'curl') {
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, 16, 0, Math.PI * 1.5);
          ctx.stroke();
        }

        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        const desc =
          fieldOp === 'grad'
            ? `f(x,y) = x² + 0.6y²  ·  ∇f(${probeX.toFixed(1)}, ${probeY.toFixed(1)}) = (${calc.gradX.toFixed(1)}, ${calc.gradY.toFixed(1)})`
            : fieldOp === 'div'
              ? `F(x,y) = xî + yĵ  ·  ∇·F = 2.0 (Local Source)`
              : `F(x,y) = -yî + xĵ  ·  (∇×F)_z = +2.0 (CCW Rotation)`;
        ctx.fillText(desc, 16, 24);
        return;
      }

      if (is3D) {
        // Simple crisp isometric 2D projection of 3D axes
        const proj = (x: number, y: number, z: number) => ({
          px: ox + (x - y * 0.65) * scale * 1.15,
          py: oy - (z + y * 0.42 - x * 0.18) * scale * 1.15,
        });

        const axisCol = dark ? '#475569' : '#94a3b8';
        const xEnd = proj(8, 0, 0);
        const yEnd = proj(0, 8, 0);
        const zEnd = proj(0, 0, 7);
        drawArrow(ctx, ox, oy, xEnd.px, xEnd.py, axisCol, 1.3, 6, '+x');
        drawArrow(ctx, ox, oy, yEnd.px, yEnd.py, axisCol, 1.3, 6, '+y');
        drawArrow(ctx, ox, oy, zEnd.px, zEnd.py, axisCol, 1.3, 6, '+z');

        const pA = proj(calc.ax, calc.ay, calc.azEff);
        const pB = proj(calc.bx, calc.by, calc.bzEff);
        const pR = proj(calc.rx, calc.ry, calc.rz);

        drawArrow(ctx, ox, oy, pA.px, pA.py, '#2563eb', 2.8, 9, 'A');
        drawArrow(ctx, ox, oy, pB.px, pB.py, '#059669', 2.8, 9, 'B');
        if (mode === 'add') {
          drawArrow(ctx, ox, oy, pR.px, pR.py, '#dc2626', 2.8, 9, 'R = A+B');
        } else if (mode === 'dot-cross') {
          const pCross = proj(calc.crossX * 0.25, calc.crossY * 0.25, calc.crossZ * 0.25);
          drawArrow(ctx, ox, oy, pCross.px, pCross.py, '#9333ea', 2.8, 9, 'A×B (scaled)');
        } else {
          const pRel = proj(calc.relX, calc.relY, calc.relZ);
          drawArrow(ctx, ox, oy, pRel.px, pRel.py, '#d97706', 2.8, 9, 'v₂₁ = B-A');
        }

        ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillText('3D Isometric (2D Projection)', 16, 22);
        return;
      }

      // 2D coordinate axes
      const axisColor = dark ? '#475569' : '#94a3b8';
      ctx.strokeStyle = axisColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(16, oy);
      ctx.lineTo(w - 16, oy);
      ctx.moveTo(ox, 16);
      ctx.lineTo(ox, h - 16);
      ctx.stroke();

      ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillText('+x', w - 30, oy - 6);
      ctx.fillText('+y', ox + 8, 24);

      const toX = (x: number) => ox + x * scale;
      const toY = (y: number) => oy - y * scale;

      const axp = toX(calc.ax);
      const ayp = toY(calc.ay);
      const bxp = toX(calc.bx);
      const byp = toY(calc.by);

      if (mode === 'add') {
        if (showParallelogram && !showThird) {
          const rxp = toX(calc.ax + calc.bx);
          const ryp = toY(calc.ay + calc.by);
          ctx.fillStyle = dark ? 'rgba(37,99,235,0.12)' : 'rgba(37,99,235,0.08)';
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(axp, ayp);
          ctx.lineTo(rxp, ryp);
          ctx.lineTo(bxp, byp);
          ctx.closePath();
          ctx.fill();

          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = dark ? '#64748b' : '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(axp, ayp);
          ctx.lineTo(rxp, ryp);
          ctx.lineTo(bxp, byp);
          ctx.stroke();
          ctx.restore();
        }

        if (showComponents) {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(37,99,235,0.55)';
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(axp, oy);
          ctx.lineTo(axp, ayp);
          ctx.stroke();
          ctx.restore();
        }

        drawArrow(ctx, ox, oy, axp, ayp, '#2563eb', 2.8, 9, `A (${magA.toFixed(1)})`);
        if (showThird) {
          const abx = toX(calc.ax + calc.bx);
          const aby = toY(calc.ay + calc.by);
          const abcx = toX(calc.rx);
          const abcy = toY(calc.ry);
          drawArrow(ctx, axp, ayp, abx, aby, '#059669', 2.5, 9, 'B');
          drawArrow(ctx, abx, aby, abcx, abcy, '#d97706', 2.5, 9, 'C');
          drawArrow(ctx, ox, oy, abcx, abcy, '#dc2626', 3, 10, `R (${calc.R.toFixed(1)})`);
        } else {
          drawArrow(ctx, ox, oy, bxp, byp, '#059669', 2.8, 9, `B (${magB.toFixed(1)})`);
          drawArrow(
            ctx,
            ox,
            oy,
            toX(calc.rx),
            toY(calc.ry),
            '#dc2626',
            3,
            10,
            `R (${calc.R.toFixed(1)})`
          );
        }
      } else if (mode === 'dot-cross') {
        // Shaded parallelogram area = |A x B|
        const rxp = toX(calc.ax + calc.bx);
        const ryp = toY(calc.ay + calc.by);
        ctx.fillStyle = dark ? 'rgba(147,51,234,0.18)' : 'rgba(147,51,234,0.12)';
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(axp, ayp);
        ctx.lineTo(rxp, ryp);
        ctx.lineTo(bxp, byp);
        ctx.closePath();
        ctx.fill();

        // Projection of B onto A (Dot product geometry)
        if (calc.normA > 0) {
          const projScalar = calc.dot / calc.normA;
          const projX = (calc.ax / calc.normA) * projScalar;
          const projY = (calc.ay / calc.normA) * projScalar;
          const pxp = toX(projX);
          const pyp = toY(projY);
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bxp, byp);
          ctx.lineTo(pxp, pyp);
          ctx.stroke();
          ctx.restore();
          drawArrow(ctx, ox, oy, pxp, pyp, '#d97706', 3.4, 8, `B cosθ = ${projScalar.toFixed(2)}`, { dy: 14 });
        }

        drawArrow(ctx, ox, oy, axp, ayp, '#2563eb', 2.8, 9, 'A');
        drawArrow(ctx, ox, oy, bxp, byp, '#059669', 2.8, 9, 'B');

        // Right-hand rule direction badge (out of page ⊙ or into page ⊗)
        const outOfPage = calc.crossZ >= 0;
        ctx.fillStyle = dark ? '#e9d5ff' : '#6b21a8';
        ctx.font = '600 12px "IBM Plex Mono", monospace';
        ctx.fillText(
          `A×B দিক: ${Math.abs(calc.crossZ) < 0.01 ? '0 (সমান্তরাল)' : outOfPage ? '⊙ (+z, পৃষ্ঠের বাইরে)' : '⊗ (-z, পৃষ্ঠের ভেতরে)'}`,
          16,
          24
        );
        ctx.fillText(`সামান্তরিকের ক্ষেত্রফল = ${calc.crossMag.toFixed(2)}`, 16, 42);
      } else if (mode === 'relative') {
        drawArrow(ctx, ox, oy, axp, ayp, '#2563eb', 2.8, 9, 'v₁ (A)');
        drawArrow(ctx, ox, oy, bxp, byp, '#059669', 2.8, 9, 'v₂ (B)');
        // v_21 = v_2 - v_1 goes from tip of v1 to tip of v2
        drawArrow(ctx, axp, ayp, bxp, byp, '#d97706', 2.8, 9, `v₂₁ (${calc.relMag.toFixed(1)})`);
        // Also draw from origin dashed
        ctx.save();
        ctx.setLineDash([4, 4]);
        drawArrow(ctx, ox, oy, toX(calc.relX), toY(calc.relY), 'rgba(217,119,6,0.65)', 2, 7);
        ctx.restore();
      }
    };

    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [calc, mode, is3D, showThird, showParallelogram, showComponents, magA, magB, fieldOp, probeX, probeY]);

  const liveFormulas: LiveFormulaSubstitution[] = [
    {
      labelBn: 'দুই ভেক্টরের লব্ধি (Resultant)',
      latex: 'R = \\sqrt{P^2 + Q^2 + 2PQ\\cos\\alpha}',
      substitutedLatex: `R = \\sqrt{${calc.normA.toFixed(1)}^2 + ${calc.normB.toFixed(1)}^2 + 2(${calc.normA.toFixed(1)})(${calc.normB.toFixed(1)})\\cos ${calc.thetaBetween.toFixed(1)}^\\circ}`,
      resultText: `R = ${calc.R.toFixed(2)}  (∠ ${calc.rAngle.toFixed(1)}°)`,
      conditionNoteBn: `সর্বোচ্চ R_max = ${calc.rMax.toFixed(2)}, সর্বনিম্ন R_min = ${calc.rMin.toFixed(2)}`,
    },
    {
      labelBn: 'ডট গুণন (Dot Product — স্কেলার)',
      latex: '\\vec{A}\\cdot\\vec{B} = AB\\cos\\theta = A_x B_x + A_y B_y + A_z B_z',
      substitutedLatex: `${calc.normA.toFixed(1)} \\times ${calc.normB.toFixed(1)} \\cos ${calc.thetaBetween.toFixed(1)}^\\circ`,
      resultText: `A · B = ${calc.dot.toFixed(2)}`,
      conditionNoteBn: 'θ = 90° হলে ডট গুণফল শূন্য (লম্ব ভেক্টর)।',
    },
    {
      labelBn: 'ক্রস গুণন (Cross Product — ভেক্টর)',
      latex: '|\\vec{A}\\times\\vec{B}| = AB\\sin\\theta',
      substitutedLatex: `${calc.normA.toFixed(1)} \\times ${calc.normB.toFixed(1)} \\sin ${calc.thetaBetween.toFixed(1)}^\\circ`,
      resultText: `|A × B| = ${calc.crossMag.toFixed(2)}  ·  (${calc.crossX.toFixed(1)}, ${calc.crossY.toFixed(1)}, ${calc.crossZ.toFixed(1)})`,
      conditionNoteBn: `ত্রিভুজের ক্ষেত্রফল = ½|A×B| = ${(calc.crossMag / 2).toFixed(2)}`,
    },
    {
      labelBn: 'একক ভেক্টর ও দিক কোসাইন',
      latex: '\\hat{A} = \\frac{\\vec{A}}{|\\vec{A}|}, \\quad \\cos^2\\alpha + \\cos^2\\beta + \\cos^2\\gamma = 1',
      substitutedLatex: `${calc.l.toFixed(2)}^2 + ${calc.m.toFixed(2)}^2 + ${calc.n.toFixed(2)}^2`,
      resultText: `Â = (${calc.l.toFixed(2)}, ${calc.m.toFixed(2)}, ${calc.n.toFixed(2)})  ·  যোগফল = ${(calc.l ** 2 + calc.m ** 2 + calc.n ** 2).toFixed(2)}`,
      conditionNoteBn: 'দিক কোসাইনের বর্গগুলোর যোগফল সর্বদা ১।',
    },
  ];

  return (
    <SimulationShell
      meta={meta}
      schematicNote={is3D ? '3D ভেক্টরগুলো এখানে 2D isometric projection হিসেবে দেখানো হয়েছে।' : undefined}
      presets={[
        {
          label: 'সমকোণ (θ = 90°)',
          onApply: () => {
            setMode('dot-cross');
            setIs3D(false);
            setMagA(6);
            setAngA(0);
            setMagB(8);
            setAngB(90);
          },
        },
        {
          label: 'সমান Dot & Cross (45°)',
          onApply: () => {
            setMode('dot-cross');
            setIs3D(false);
            setMagA(6);
            setAngA(0);
            setMagB(6);
            setAngB(45);
          },
        },
        {
          label: 'আপেক্ষিক বেগ (নদী-নৌকা)',
          onApply: () => {
            setMode('relative');
            setIs3D(false);
            setMagA(4);
            setAngA(0);
            setMagB(6);
            setAngB(90);
          },
        },
        {
          label: 'Vector Calculus (grad)',
          onApply: () => {
            setMode('field');
            setFieldOp('grad');
          },
        },
      ]}
      canvas={
        <div className="h-[320px] sm:h-[360px] w-full">
          <canvas ref={canvasRef} className="block h-full w-full" aria-label="Vector operations canvas" />
        </div>
      }
      playback={
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <SegmentedTabs
            value={mode}
            onChange={setMode}
            options={[
              { value: 'add', label: 'যোগ ও লব্ধি' },
              { value: 'dot-cross', label: 'Dot & Cross' },
              { value: 'relative', label: 'আপেক্ষিক বেগ' },
              { value: 'field', label: 'grad / div / curl' },
            ]}
          />
          {mode !== 'field' ? (
            <button
              type="button"
              onClick={() => setIs3D((p) => !p)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-mono font-medium transition cursor-pointer ${
                is3D
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {is3D ? '3D (Projection)' : '2D View'}
            </button>
          ) : null}
        </div>
      }
      metrics={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MetricCard label="লব্ধি |R|" value={calc.R.toFixed(2)} sublabel={`কোণ ${calc.rAngle.toFixed(1)}°`} tone="primary" />
          <MetricCard label="মধ্যবর্তী কোণ θ" value={calc.thetaBetween.toFixed(1)} unit="°" />
          <MetricCard label="ডট গুণফল (A·B)" value={calc.dot.toFixed(2)} tone="warning" />
          <MetricCard label="ক্রস মান |A×B|" value={calc.crossMag.toFixed(2)} sublabel="সামান্তরিক ক্ষেত্রফল" tone="success" />
          <MetricCard label="A উপাংশ (x,y)" value={`${calc.ax.toFixed(1)}, ${calc.ay.toFixed(1)}`} />
          <MetricCard label="B উপাংশ (x,y)" value={`${calc.bx.toFixed(1)}, ${calc.by.toFixed(1)}`} />
          <MetricCard label="আপেক্ষিক |v₂₁|" value={calc.relMag.toFixed(2)} sublabel={`∠ ${calc.relAng.toFixed(1)}°`} />
          <MetricCard label="R_max / R_min" value={`${calc.rMax.toFixed(1)} / ${calc.rMin.toFixed(1)}`} />
        </div>
      }
      controls={
        mode === 'field' ? (
          <div className="space-y-4">
            <SegmentedTabs
              value={fieldOp}
              onChange={setFieldOp}
              options={[
                { value: 'grad', label: 'Gradient (∇f)' },
                { value: 'div', label: 'Divergence (∇·F)' },
                { value: 'curl', label: 'Curl (∇×F)' },
              ]}
            />
            <SliderControl label="Probe X" symbol="x" value={probeX} min={-2.5} max={2.5} step={0.1} onChange={setProbeX} />
            <SliderControl label="Probe Y" symbol="y" value={probeY} min={-2.0} max={2.0} step={0.1} onChange={setProbeY} />
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {fieldOp === 'grad'
                ? 'Gradient হলো scalar field f(x,y)-এর সর্বাধিক বৃদ্ধির দিক ও হার। এটি সর্বদা সমমান রেখার (contour) সাথে লম্ব।'
                : fieldOp === 'div'
                  ? 'Divergence হলো কোনো বিন্দু থেকে vector field কতটা ছড়িয়ে পড়ছে (source > 0) বা জমা হচ্ছে (sink < 0)।'
                  : 'Curl হলো কোনো বিন্দুর চারপাশে vector field-এর স্থানীয় ঘূর্ণন প্রবণতা (rotation)।'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">ভেক্টর A (নীল)</div>
              <SliderControl label="মান |A|" symbol="A" value={magA} min={0.5} max={10} step={0.5} onChange={setMagA} />
              <SliderControl label="কোণ θ_A" symbol="θ" value={angA} min={-180} max={180} step={1} unit="°" onChange={setAngA} />
              {is3D ? (
                <SliderControl label="Z উপাংশ" symbol="Az" value={az} min={-6} max={6} step={0.5} onChange={setAz} />
              ) : null}
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">ভেক্টর B (সবুজ)</div>
              <SliderControl label="মান |B|" symbol="B" value={magB} min={0.5} max={10} step={0.5} onChange={setMagB} />
              <SliderControl label="কোণ θ_B" symbol="θ" value={angB} min={-180} max={180} step={1} unit="°" onChange={setAngB} />
              {is3D ? (
                <SliderControl label="Z উপাংশ" symbol="Bz" value={bz} min={-6} max={6} step={0.5} onChange={setBz} />
              ) : null}
            </div>

            {mode === 'add' && !is3D ? (
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <ToggleControl label="তৃতীয় ভেক্টর C যোগ করুন" checked={showThird} onChange={setShowThird} />
                {showThird ? (
                  <div className="space-y-3 pt-1">
                    <SliderControl label="মান |C|" symbol="C" value={magC} min={0.5} max={8} step={0.5} onChange={setMagC} />
                    <SliderControl label="কোণ θ_C" symbol="θ" value={angC} min={-180} max={180} step={1} unit="°" onChange={setAngC} />
                  </div>
                ) : (
                  <ToggleControl label="সামান্তরিক (Parallelogram)" checked={showParallelogram} onChange={setShowParallelogram} />
                )}
                <ToggleControl label="A-এর উপাংশ (Ax, Ay)" checked={showComponents} onChange={setShowComponents} />
              </div>
            ) : null}
          </div>
        )
      }
      graphs={
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            মধ্যবর্তী কোণ θ (0°–180°) বদলালে Dot Product, Cross Product ও লব্ধির পরিবর্তন
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={angleGraphData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis dataKey="angle" tick={{ fontSize: 11 }} unit="°" />
                <YAxis tick={{ fontSize: 11 }} />
                <ReferenceLine x={Math.round(calc.thetaBetween / 5) * 5} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'বর্তমান θ', fontSize: 10, fill: '#dc2626' }} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="dot" name="A·B (cos θ)" stroke="#d97706" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="cross" name="|A×B| (sin θ)" stroke="#9333ea" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="resultant" name="Resultant R" stroke="#2563eb" strokeWidth={1.8} strokeDasharray="5 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      }
      liveFormulas={liveFormulas}
    />
  );
};

export default Sim02Vectors;
