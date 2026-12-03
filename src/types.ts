export interface DocRef {
  url: string;
  excerpt?: string;
  manual?: boolean;
  label?: string;
}

export interface TraceDoc {
  id: string;
  graphLabel?: string;
  title: string;
  platform?: string;
  author?: string;
  date?: string;
  url: string;
  kind: 'first_person' | 'report' | 'official' | 'unknown' | string;
  summary: string;
  facts?: Record<string, string | string[] | number | boolean>;
  signals?: string[];
  anchors?: Record<string, unknown>;
  refs?: (string | DocRef)[];
  excerpt?: string;
  source?: string;
  sourceName?: string;
}

export interface TraceGroup {
  id: string;
  label?: string;
  root?: string;
  rootId?: string | null;
  documents?: string[];
  members?: string[];
  kind?: string;
  basis?: string;
}

export interface TraceEdge {
  from: string;
  to: string;
  type?: string;
  relation?: 'reference' | 'derived' | 'duplicate' | string;
  symmetric?: boolean;
  label?: string;
  reason?: string;
  reasons?: string[];
  score?: number;
  manual?: boolean;
  excerpt?: string;
  url?: string;
}

export interface TraceSuggestion {
  from: string;
  to: string;
  score?: number;
  probability?: number;
  reason?: string;
  reasons?: string[];
  label?: string;
}

export interface CaseStats {
  documents?: number;
  sources?: number;
  groups?: number;
  unresolved?: number;
  independent?: number;
}

export interface TraceCase {
  id: string;
  title: string;
  description?: string;
  caseNote?: string;
  provider?: string;
  candidateModel?: string;
  documents: TraceDoc[];
  groups: TraceGroup[];
  publicationGroups?: string[][];
  edges: TraceEdge[];
  unresolved?: string[];
  suggestions?: TraceSuggestion[];
  stats?: CaseStats;
}

export interface MetricSummary {
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  fn: number;
  tn?: number;
  threshold?: number;
}

export interface SweepCase {
  known: string[];
  gold: string[][];
  pairs: Array<[string, string, number]>;
}

export interface EvaluationData {
  pairs: number;
  positive: number;
  negative: number;
  sweep: SweepCase[];
  baseline: MetricSummary;
  engine: MetricSummary;
  notes?: string[];
  external?: MetricSummary & {
    pairs?: number;
    positive?: number;
    found?: number;
    note?: string;
    title?: string;
  };
}

export interface WorkbenchData {
  cases: TraceCase[];
  evaluation: EvaluationData;
  library?: TraceDoc[];
  modelEvaluation?: Record<string, unknown>;
  searchProvider?: string;
}

export interface ClaimSpan {
  start: number;
  end: number;
  kind?: 'number' | 'scope' | 'qualifier' | string;
}

export interface ClaimSentence {
  text: string;
  origin: 'title' | 'summary' | string;
  start: number;
  end: number;
}

export interface ClaimSide {
  docId?: string;
  title?: string;
  url?: string | null;
  origin?: string;
  text: string;
  spans?: ClaimSpan[];
  start?: number | null;
}

export interface ClaimComparisonResult {
  status: 'supported' | 'changed' | 'uncertain' | 'no_evidence' | string;
  label: string;
  reason?: string;
  left?: ClaimSide;
  right?: ClaimSide | null;
  path?: string[];
  calculation?: ClaimGrowth & { claimed: number; alternatives: ClaimGrowth[] };
}

export interface ClaimGrowth {
  baseline: number;
  current: number;
  calculated: number;
  baselineLabel: string;
  currentLabel: string;
  unit: string;
  formula: string;
}

export interface BenchmarkRepeat {
  left: { docId: string; paragraph: number; text: string };
  right: { docId: string; paragraph: number; text: string };
  readings: string[];
}

export interface AuditRow {
  sentence: string;
  origin: string;
  start: number;
  end: number;
  result: ClaimComparisonResult;
}

export interface LocalTraceAPI {
  urlKey: (url: string) => string;
  search: (query: string, docs: TraceDoc[]) => TraceDoc[];
  related: (doc: TraceDoc, docs: TraceDoc[]) => TraceDoc[];
  prepare: (docs: TraceDoc[]) => TraceDoc[];
  analyze: (title: string, documents: TraceDoc[]) => TraceCase;
  attachSource: (currentCase: TraceCase, articleId: string, target: TraceDoc) => {
    result: TraceCase;
    records: [TraceDoc, TraceDoc];
  };
  restoreSources: (currentCase: TraceCase, savedDocs: TraceDoc[]) => TraceCase;
}

export interface ClaimAlignmentAPI {
  sentences: (text: string) => Array<{ text: string; start: number; end: number }>;
  align: (c: TraceCase, fromDocId: string, sentenceText: string) => ClaimComparisonResult;
  audit: (c: TraceCase, docId: string) => AuditRow[];
  passage: (text: string) => { text: string; spans: ClaimSpan[] };
  benchmarkRepeats: (c: TraceCase) => BenchmarkRepeat[];
}

export interface PasteImportAPI {
  parse: (input: string) => { title: string; url: string; summary: string; kind: string };
}

declare global {
  interface Window {
    __TRACE_DATA__?: WorkbenchData;
    LocalTrace?: LocalTraceAPI;
    ClaimAlignment?: ClaimAlignmentAPI;
    PasteImport?: PasteImportAPI;
  }
}
