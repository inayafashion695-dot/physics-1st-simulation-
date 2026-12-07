import type { FormulaItem, SimulationMeta } from '../types/simulation';
import { SIMULATIONS_PART_1 } from './simulationsPart1';
import { SIMULATIONS_PART_2 } from './simulationsPart2';

export const SIMULATIONS: SimulationMeta[] = [
  ...SIMULATIONS_PART_1,
  ...SIMULATIONS_PART_2,
];

export const ALL_FORMULAS: FormulaItem[] = SIMULATIONS.flatMap((sim) => sim.formulas);

export function getSimulationById(id: string): SimulationMeta | undefined {
  return SIMULATIONS.find((s) => s.id === id || s.slug === id);
}

export function getSimulationsByChapter(chapterId: string): SimulationMeta[] {
  return SIMULATIONS.filter((s) => s.chapterId === chapterId);
}
