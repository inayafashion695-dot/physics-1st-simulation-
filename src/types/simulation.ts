export interface FormulaItem {
  id: string;
  titleBn: string;
  titleEn: string;
  latex: string;
  variables: { symbol: string; meaningBn: string; unit: string }[];
  conditionBn: string;
  effectBn: string;
  isRecommendedAddition?: boolean;
  simulationId: string;
  chapterId: string;
}

export interface ChallengeQuestion {
  id: string;
  questionBn: string;
  options: { label: string; isCorrect: boolean; explanationBn: string }[];
}

export interface GuidedLearning {
  beforeBn: string;
  duringBn: string;
  afterBn: string;
  principleBn: string;
  increaseEffectBn: string;
  decreaseEffectBn: string;
  assumptionsBn: string[];
  takeawaysBn: string[];
  guidedStepsBn: string[];
  challenges: ChallengeQuestion[];
}

export interface SimulationMeta {
  id: string;
  number: number;
  slug: string;
  titleEn: string;
  titleBn: string;
  chapterId: string;
  chapterNameBn: string;
  chapterNameEn: string;
  shortDescBn: string;
  coverage: 'পূর্ণ' | 'আংশিক' | 'পূর্ণ/আংশিক' | 'সুপারিশকৃত সংযোজন';
  topics: string[];
  keywords: string[];
  featured?: boolean;
  hasIdealVsReal?: boolean;
  hasCompareMode?: boolean;
  accentHex: string;
  iconName: string;
  formulas: FormulaItem[];
  learning: GuidedLearning;
}

export interface ChapterCluster {
  id: string;
  index: number;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  iconName: string;
  simulationIds: string[];
  pdfPages: string;
}

export interface CoverageMatrixRow {
  topicBn: string;
  conceptsEn: string;
  simulationTitle: string;
  simulationId: string;
  coverage: string;
}

export interface RecommendedFormulaRow {
  topicBn: string;
  latex: string;
  titleBn: string;
  reasonBn: string;
  simulationId: string;
}

export interface UserProgress {
  completed: string[];
  bookmarks: string[];
  recent: { id: string; timestamp: number }[];
  theme: 'light' | 'dark';
  quizSolved: Record<string, boolean>;
}

export interface LiveFormulaSubstitution {
  labelBn: string;
  latex: string;
  substitutedLatex: string;
  resultText: string;
  conditionNoteBn: string;
  isRecommended?: boolean;
  isApplicable?: boolean;
}
