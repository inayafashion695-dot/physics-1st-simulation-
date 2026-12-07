import React, { Suspense, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getSimulationById } from '../data/simulations';
import type { SimulationMeta } from '../types/simulation';
import { EmptyState } from '../components/Layout';

const Sim01 = lazy(() => import('../simulations/Sim01Measurement'));
const Sim02 = lazy(() => import('../simulations/Sim02Vectors'));
const Sim03 = lazy(() => import('../simulations/Sim03Kinematics'));
const Sim04 = lazy(() => import('../simulations/Sim04Projectile'));
const Sim05 = lazy(() => import('../simulations/Sim05Circular'));
const Sim06 = lazy(() => import('../simulations/Sim06ForcesCollisions'));
const Sim07 = lazy(() => import('../simulations/Sim07WorkEnergy'));
const Sim08 = lazy(() => import('../simulations/Sim08GravityOrbits'));
const Sim09 = lazy(() => import('../simulations/Sim09ElasticityFluids'));
const Sim10 = lazy(() => import('../simulations/Sim10SHM'));
const Sim11 = lazy(() => import('../simulations/Sim11WaveSound'));
const Sim12 = lazy(() => import('../simulations/Sim12GasLaws'));

const SIM_MAP: Record<string, React.LazyExoticComponent<React.FC<{ meta: SimulationMeta }>>> = {
  'measurement-uncertainty': Sim01,
  'vector-operations': Sim02,
  'motion-kinematics': Sim03,
  'projectile-motion': Sim04,
  'circular-rotational': Sim05,
  'forces-friction-collisions': Sim06,
  'work-energy-power': Sim07,
  'gravity-orbits': Sim08,
  'elasticity-fluids': Sim09,
  'simple-harmonic-motion': Sim10,
  'wave-sound': Sim11,
  'gas-laws-kinetic': Sim12,
};

class SimErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-12">
          <EmptyState
            title="সিমুলেশন লোড করতে সমস্যা হয়েছে"
            description="পেজটি রিলোড করুন অথবা অন্য একটি ল্যাব নির্বাচন করুন।"
            actionLabel="আবার চেষ্টা করুন"
            onAction={() => this.setState({ hasError: false })}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export const SimulationPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const meta = slug ? getSimulationById(slug) : undefined;
  const Component = meta ? SIM_MAP[meta.id] : undefined;

  if (!meta || !Component) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 space-y-4">
        <EmptyState
          title="সিমুলেশনটি পাওয়া যায়নি"
          description="অনুরোধকৃত ল্যাবের ঠিকানা সঠিক নয়। নিচের লিংক থেকে সকল ১২টি সিমুলেশন দেখুন।"
        />
        <div className="text-center">
          <Link
            to="/labs"
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← সকল সিমুলেশনে ফিরে যান
          </Link>
        </div>
      </div>
    );
  }

  return (
    <SimErrorBoundary key={meta.id}>
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-4">
            <div className="h-7 w-64 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-[340px] w-full rounded-xl bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
          </div>
        }
      >
        <Component meta={meta} />
      </Suspense>
    </SimErrorBoundary>
  );
};
