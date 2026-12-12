export type InferredColumnType =
  | 'numeric'
  | 'categorical'
  | 'boolean'
  | 'datetime'
  | 'text'
  | 'identifier';

export type QualityIssueSeverity = 'critical' | 'warning' | 'info';

export type QualityIssueType =
  | 'high_missingness'
  | 'constant_column'
  | 'high_cardinality'
  | 'likely_id'
  | 'mixed_types'
  | 'outliers'
  | 'class_imbalance'
  | 'strong_correlations'
  | 'possible_target_leakage';

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  outlierCount: number;
  outlierPct: number;
  lowerFence: number;
  upperFence: number;
  histogram: Array<{
    binLabel: string;
    binStart: number;
    binEnd: number;
    count: number;
  }>;
}

export interface CategoryValueCount {
  value: string;
  count: number;
  pct: number;
}

export interface CategoricalStats {
  topValues: CategoryValueCount[];
  classImbalanceRatio: number | null;
  majorityClassPct: number | null;
}

export interface DatetimeStats {
  minDate: string;
  maxDate: string;
  spanDays: number;
  granularity:
    | 'sub-minute'
    | 'hourly'
    | 'daily'
    | 'weekly'
    | 'monthly'
    | 'yearly'
    | 'irregular';
  timeline: Array<{
    bucket: string;
    count: number;
  }>;
}

export interface ColumnProfile {
  name: string;
  originalName: string;
  index: number;
  inferredType: InferredColumnType;
  nonMissingCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  uniquePct: number;
  numericStats?: NumericStats;
  categoricalStats?: CategoricalStats;
  datetimeStats?: DatetimeStats;
  mixedTypeDetails?: {
    dominantKind: string;
    minorityKind: string;
    minorityPct: number;
  };
  qualityFlags: QualityIssueType[];
}

export interface QualityIssue {
  id: string;
  type: QualityIssueType;
  severity: QualityIssueSeverity;
  columns: string[];
  title: string;
  description: string;
  metricValue?: string;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  pearsonR: number;
  sampleCount: number;
}

export interface DatasetProfile {
  fileName: string;
  sheetName?: string;
  fileSizeBytes: number;
  memorySizeBytes: number;
  totalRowsInFile: number;
  rowCount: number;
  wasSampled: boolean;
  columnCount: number;
  duplicateRowCount: number;
  duplicateRowPct: number;
  totalMissingCells: number;
  overallMissingPct: number;
  detectedDelimiter?: string;
  detectedEncoding?: string;
  parsingNotices: string[];
  typeCounts: Record<InferredColumnType, number>;
  columns: ColumnProfile[];
  qualityIssues: QualityIssue[];
  strongCorrelations: CorrelationPair[];
  previewRows: Array<Record<string, string>>;
  maskedSampleRows: Array<Record<string, string>>;
}

export interface SheetSummary {
  name: string;
  rowCount: number;
  colCount: number;
  isEmpty: boolean;
}

export interface ParsedDatasetResult {
  fileName: string;
  sheetName?: string;
  fileSizeBytes: number;
  headers: string[];
  originalHeaders: string[];
  rows: string[][];
  totalRowsInFile: number;
  wasSampled: boolean;
  detectedDelimiter?: string;
  detectedEncoding?: string;
  parsingNotices: string[];
}

export type ParseOutcome =
  | { kind: 'parsed'; data: ParsedDatasetResult }
  | {
      kind: 'sheet_selection';
      fileName: string;
      fileSizeBytes: number;
      sheets: SheetSummary[];
    };

export interface PreprocessingStep {
  column: string;
  issueObserved: string;
  action: string;
  rationale: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ExcludedVariable {
  column: string;
  reason: string;
}

export interface RankedAlgorithm {
  rank: number;
  algorithm: string;
  suitabilityScore: number;
  reasoning: string;
  pros: string[];
  cons: string[];
  evaluationMetrics: string[];
}

export interface AnalyticalObjective {
  title: string;
  problemType: string;
  isSupervised: boolean;
  targetVariable: string | null;
  inputVariables: string[];
  excludedVariables: ExcludedVariable[];
  feasibilityNote: string;
  rankedAlgorithms: RankedAlgorithm[];
  bestAlgorithm: {
    algorithm: string;
    justificationAgainstRunnerUp: string;
  };
}

export interface StatisticalTechnique {
  technique: string;
  purpose: string;
  applicableColumns: string[];
  insightExpected: string;
}

export interface BusinessApplication {
  application: string;
  expectedOutcome: string;
  limitations: string;
}

export interface AdvisorRecommendation {
  datasetSummary: string;
  likelyDomain: string;
  dataSufficiency: {
    isSufficient: boolean;
    verdict: string;
    caveats: string[];
  };
  preprocessingSteps: PreprocessingStep[];
  objectives: AnalyticalObjective[];
  statisticalTechniques: StatisticalTechnique[];
  businessApplications: BusinessApplication[];
  validationWarnings?: string[];
}

export interface GeminiProfilePayload {
  fileName: string;
  sheetName?: string;
  businessGoal?: string;
  rowCount: number;
  totalRowsInFile: number;
  columnCount: number;
  duplicateRowCount: number;
  overallMissingPct: number;
  memorySizeBytes: number;
  columns: Array<{
    name: string;
    inferredType: InferredColumnType;
    missingCount: number;
    missingPct: number;
    uniqueCount: number;
    uniquePct: number;
    qualityFlags: QualityIssueType[];
    numericSummary?: {
      min: number;
      max: number;
      mean: number;
      median: number;
      stdDev: number;
      skewness: number;
      outlierCount: number;
    };
    categoricalSummary?: {
      topValues: CategoryValueCount[];
      classImbalanceRatio: number | null;
      majorityClassPct: number | null;
    };
    datetimeSummary?: {
      minDate: string;
      maxDate: string;
      spanDays: number;
      granularity: string;
    };
  }>;
  qualityIssues: Array<{
    type: QualityIssueType;
    severity: QualityIssueSeverity;
    columns: string[];
    description: string;
  }>;
  strongCorrelations: CorrelationPair[];
  maskedSampleRows: Array<Record<string, string>>;
}
