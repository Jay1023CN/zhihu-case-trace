// Load the battle-tested pure JS core engines (which register on globalThis)
import '../../local_index.js';
import '../../claim_alignment.js';
import '../../paste_import.js';

import staticWorkbench from '../data/workbench.json';
import type {
  ClaimAlignmentAPI,
  LocalTraceAPI,
  PasteImportAPI,
  TraceCase,
  TraceDoc,
  WorkbenchData,
} from '../types';

export function getLocalTrace(): LocalTraceAPI {
  const api = (globalThis as unknown as { LocalTrace?: LocalTraceAPI }).LocalTrace;
  if (!api) throw new Error('LocalTrace engine not loaded');
  return api;
}

export function getClaimAlignment(): ClaimAlignmentAPI {
  const api = (globalThis as unknown as { ClaimAlignment?: ClaimAlignmentAPI }).ClaimAlignment;
  if (!api) throw new Error('ClaimAlignment engine not loaded');
  return api;
}

export function getPasteImport(): PasteImportAPI {
  const api = (globalThis as unknown as { PasteImport?: PasteImportAPI }).PasteImport;
  if (!api) throw new Error('PasteImport engine not loaded');
  return api;
}

export async function loadWorkbench(): Promise<WorkbenchData> {
  if (typeof window !== 'undefined' && window.__TRACE_DATA__) {
    return window.__TRACE_DATA__;
  }
  if (location.protocol === 'file:') return staticWorkbench as unknown as WorkbenchData;
  try {
    const res = await fetch('/api/workbench', { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = (await res.json()) as WorkbenchData;
      if (data && Array.isArray(data.cases)) return data;
    }
  } catch {
    // Fallback to embedded static workbench data for offline / single-file mode
  }
  return staticWorkbench as unknown as WorkbenchData;
}

export async function searchRemoteTopic(
  query: string
): Promise<{ case: TraceCase | null; provider?: string; error?: string }> {
  const res = await fetch(`/api/topic?q=${encodeURIComponent(query)}`, {
    headers: { Accept: 'application/json' },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `搜索失败 (${res.status})`);
  }
  return data;
}

export async function analyzeRemoteCase(payload: {
  title?: string;
  documents: TraceDoc[];
}): Promise<TraceCase> {
  const { title = '', documents } = payload;
  if (documents.length < 2 || documents.length > 20) throw new Error('一次导入 2 至 20 篇材料。');
  if (location.protocol === 'file:' || window.__TRACE_DATA__) return getLocalTrace().analyze(title, documents);

  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.status === 404) return getLocalTrace().analyze(title, documents);
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || `分析失败（HTTP ${res.status}）`);
  return result;
}

export const COVER_KEYS: Record<string, { key: 'cascade' | 'mirror' | 'rdma' | 'lunar'; shortTitle: string; tag: string }> = {
  '5060-ti-qwen': { key: 'cascade', shortTitle: '5060 Ti', tag: '本地大模型实测' },
  '5070-ti-gemma': { key: 'mirror', shortTitle: '5070 Ti', tag: '显存与速度对照' },
  'mac-rdma-cluster': { key: 'rdma', shortTitle: 'Mac 集群', tag: 'RDMA 吞吐复算' },
  'change6-lunar-basalt': { key: 'lunar', shortTitle: '月背玄武岩', tag: '科研论文溯源' },
};

export function getCoverKeyForCase(c: TraceCase, idx: number): 'cascade' | 'mirror' | 'rdma' | 'lunar' {
  if (COVER_KEYS[c.id]) return COVER_KEYS[c.id].key;
  const order: Array<'cascade' | 'mirror' | 'rdma' | 'lunar'> = ['cascade', 'mirror', 'rdma', 'lunar'];
  const text = `${c.id} ${c.title}`.toLowerCase();
  if (text.includes('5060')) return 'cascade';
  if (text.includes('5070')) return 'mirror';
  if (text.includes('mac') || text.includes('rdma')) return 'rdma';
  if (text.includes('月') || text.includes('lunar') || text.includes('玄武岩')) return 'lunar';
  return order[idx % order.length];
}

export function getGroupMembers(g: { documents?: string[]; members?: string[] }): string[] {
  return Array.isArray(g.documents) ? g.documents : Array.isArray(g.members) ? g.members : [];
}

export function getCaseCounts(c: TraceCase) {
  const totalDocs = c.documents.length;
  const groups = Array.isArray(c.groups) ? c.groups : [];
  const groupedCount = groups.reduce((s, g) => s + getGroupMembers(g).length, 0);
  const sources = c.stats?.sources ?? c.stats?.independent ?? groups.length;
  const unresolved = c.unresolved?.length ?? c.stats?.unresolved ?? Math.max(0, totalDocs - groupedCount);
  return { totalDocs, sources, unresolved };
}

export function getRootId(g: { id?: string; root?: string; rootId?: string | null; documents?: string[]; members?: string[] }): string {
  if (g.rootId === null) return '';
  const list = getGroupMembers(g);
  return g.root || g.rootId || (g.id && list.includes(g.id) ? g.id : list[0] || '');
}

export function evaluateSweepThreshold(
  sweep: Array<{ known: string[]; gold: string[][]; pairs: Array<[string, string, number]> }>,
  threshold: number
) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const item of sweep || []) {
    const parent = new Map<string, string>(item.known.map((k) => [k, k]));
    const find = (x: string): string => {
      const p = parent.get(x) || x;
      if (p === x) return x;
      const root = find(p);
      parent.set(x, root);
      return root;
    };
    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (const [a, b, sim] of item.pairs) {
      if (sim >= threshold) union(a, b);
    }
    const goldGroup = new Map<string, number>();
    item.gold.forEach((grp, idx) => grp.forEach((id) => goldGroup.set(id, idx)));
    for (const [a, b] of item.pairs) {
      const sameGold = goldGroup.get(a) !== undefined && goldGroup.get(a) === goldGroup.get(b);
      const samePred = find(a) === find(b);
      if (sameGold && samePred) tp++;
      else if (!sameGold && samePred) fp++;
      else if (sameGold && !samePred) fn++;
      else tn++;
    }
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { threshold, tp, fp, fn, tn, precision, recall, f1 };
}

export function kindLabel(kind?: string): string {
  switch (kind) {
    case 'original':
    case 'first_person':
      return '第一手自述';
    case 'official':
      return '官方 / 论文原源';
    case 'report':
      return '转述 / 报道';
    case 'repost':
    case 'mirror':
      return '同稿刊载';
    default:
      return '没找到引用的材料';
  }
}

export function docDisplayTitle(doc: TraceDoc): string {
  return doc.graphLabel || doc.title;
}
