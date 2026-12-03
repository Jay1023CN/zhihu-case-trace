import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ExternalLink,
  FileText,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  SearchCheck,
  ListChecks,
  Plus,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Calculator,
} from 'lucide-react';
import type { TraceCase, TraceDoc, ClaimComparisonResult, AuditRow } from '../types';
import {
  docDisplayTitle,
  getCaseCounts,
  getClaimAlignment,
  getGroupMembers,
  getRootId,
  kindLabel,
} from '../lib/engines';
import { HighlightedText } from './HighlightedText';

interface ProofWorkbenchProps {
  activeCase: TraceCase;
  selectedDocId: string;
  onSelectDoc: (docId: string) => void;
  onOpenImportForDoc: (doc: TraceDoc) => void;
  onJumpToWorkspace: () => void;
  forceOpenClaim?: number;
}

export const ProofWorkbench: React.FC<ProofWorkbenchProps> = ({
  activeCase,
  selectedDocId,
  onSelectDoc,
  onOpenImportForDoc,
  onJumpToWorkspace,
  forceOpenClaim = 0,
}) => {
  const counts = getCaseCounts(activeCase);
  const docMap = useMemo(
    () => new Map(activeCase.documents.map((d) => [d.id, d])),
    [activeCase.documents]
  );

  const selectedDoc = docMap.get(selectedDocId) || activeCase.documents[0];

  const outgoingEdges = useMemo(() => activeCase.edges.flatMap(edge => {
    if (edge.from === selectedDoc?.id) return [edge];
    if (edge.relation === 'duplicate' && edge.to === selectedDoc?.id) {
      return [{ ...edge, from: edge.to, to: edge.from }];
    }
    return [];
  }), [activeCase.edges, selectedDoc?.id]);

  const [edgeIdx, setEdgeIdx] = useState(0);
  useEffect(() => {
    setEdgeIdx(0);
  }, [activeCase, selectedDoc?.id]);

  const activeEdge = outgoingEdges[edgeIdx] || outgoingEdges[0] || null;
  const sourceDoc = activeEdge ? docMap.get(activeEdge.to) || null : null;

  // Passage highlighting via ClaimAlignment.passage
  const claimEngine = useMemo(() => getClaimAlignment(), []);
  const benchmarkMatches = useMemo(() => claimEngine.benchmarkRepeats(activeCase), [claimEngine, activeCase]);
  const repeats = useMemo(() => {
    const publications = new Map((activeCase.publicationGroups || []).flatMap(group =>
      group.map(id => [id, group[0]] as const)
    ));
    const unique = new Map<string, (typeof benchmarkMatches)[number]>();
    for (const match of benchmarkMatches) {
      if (match.left.docId !== selectedDoc?.id && match.right.docId !== selectedDoc?.id) continue;
      const other = match.left.docId === selectedDoc.id ? match.right : match.left;
      const key = [publications.get(other.docId) || other.docId, ...match.readings].join('|');
      if (!unique.has(key)) unique.set(key, match);
    }
    return [...unique.values()];
  }, [activeCase.publicationGroups, benchmarkMatches, selectedDoc?.id]);
  const sameVersion = activeEdge?.relation === 'duplicate';
  const proofHeading = sourceDoc
    ? sameVersion ? '同一评测的发布版本'
      : activeEdge?.relation === 'derived' ? `「${docDisplayTitle(selectedDoc)}」转述自「${docDisplayTitle(sourceDoc)}」`
      : activeEdge?.manual ? '你补充的出处' : '出处线索'
    : selectedDoc?.kind === 'original' || selectedDoc?.kind === 'first_person' || selectedDoc?.kind === 'official'
      ? '这是本组的第一手原始出处' : '暂未发现指向已收录出处的引用';
  const citingPassage = useMemo(
    () => (selectedDoc ? claimEngine.passage(selectedDoc.summary) : { text: '', spans: [] }),
    [claimEngine, selectedDoc]
  );
  const citedPassage = useMemo(
    () => (sourceDoc ? claimEngine.passage(sourceDoc.summary) : { text: '', spans: [] }),
    [claimEngine, sourceDoc]
  );

  const [expandCiting, setExpandCiting] = useState(false);
  const [expandCited, setExpandCited] = useState(false);

  // Claim verification state
  const sentences = useMemo(() => {
    if (!selectedDoc) return [];
    const list: Array<{ text: string; origin: string; start: number }> = [];
    if (selectedDoc.summary) {
      claimEngine.sentences(selectedDoc.summary).forEach((s) =>
        list.push({ text: s.text, origin: 'summary', start: s.start })
      );
    }
    return list;
  }, [claimEngine, selectedDoc]);
  const [claimPanelOpen, setClaimPanelOpen] = useState(false);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState(0);
  const [customClaim, setCustomClaim] = useState('');
  const [claimResult, setClaimResult] = useState<ClaimComparisonResult | null>(null);
  const [auditRows, setAuditRows] = useState<AuditRow[] | null>(null);
  const [recheckAltIdx, setRecheckAltIdx] = useState(0);

  // Reset claim states when doc changes
  useEffect(() => {
    setSelectedSentenceIdx(0);
    setCustomClaim('');
    setClaimResult(null);
    setAuditRows(null);
    setRecheckAltIdx(0);
    setExpandCiting(false);
    setExpandCited(false);
  }, [activeCase, selectedDoc?.id]);

  // Programmatically open & demo claim check when triggered by Spotlight Tour or Step 3
  useEffect(() => {
    if (!forceOpenClaim || !selectedDoc) return;
    setClaimPanelOpen(true);
    const firstText = sentences[0]?.text;
    if (firstText) {
      try {
        setClaimResult(claimEngine.align(activeCase, selectedDoc.id, firstText));
      } catch {
        // ignore
      }
    }
  }, [forceOpenClaim, activeCase, claimEngine, selectedDoc, sentences]);

  // Auto-detect if any sentence has a calculation (增幅复算) to show directly
  const autoCalculation = useMemo(() => {
    if (!selectedDoc) return null;
    try {
      for (const s of sentences) {
        const res = claimEngine.align(activeCase, selectedDoc.id, s.text);
        if (res?.calculation) return res.calculation;
      }
    } catch {
      return null;
    }
    return null;
  }, [activeCase, claimEngine, selectedDoc, sentences]);

  const activeCalc = claimResult ? claimResult.calculation : autoCalculation;
  const activeCalcOption = activeCalc?.alternatives[recheckAltIdx] || activeCalc?.alternatives[0];

  const handleCheckSentence = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedDoc) return;
    const text = customClaim.trim() || sentences[selectedSentenceIdx]?.text || '';
    if (!text) return;
    try {
      const res = claimEngine.align(activeCase, selectedDoc.id, text);
      setRecheckAltIdx(0);
      setClaimResult(res);
    } catch {
      setClaimResult(null);
    }
  };

  const handleRunAudit = () => {
    if (!selectedDoc) return;
    try {
      const rows = claimEngine.audit(activeCase, selectedDoc.id);
      setAuditRows(rows);
    } catch {
      setAuditRows([]);
    }
  };

  const verdictBadge = (status: string, verdict: string) => {
    if (status === 'supported') {
      return (
        <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--mint)] px-2.5 py-0.5 text-xs font-black text-[#121215] shadow-[2px_2px_0_var(--shadow-ink)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {verdict}
        </span>
      );
    }
    if (status === 'changed') {
      return (
        <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--pink)] px-2.5 py-0.5 text-xs font-black text-white shadow-[2px_2px_0_var(--shadow-ink)]">
          <AlertTriangle className="h-3.5 w-3.5" />
          {verdict}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[#ffe500] px-2.5 py-0.5 text-xs font-black text-[#121215] shadow-[2px_2px_0_var(--shadow-ink)]">
        <HelpCircle className="h-3.5 w-3.5" />
        {verdict}
      </span>
    );
  };

  // Group docs for left index
  const groupedDocs = useMemo(() => {
    const used = new Set<string>();
    const sections: Array<{ title: string; docs: TraceDoc[]; rootId?: string }> = [];
    activeCase.groups.forEach((g, idx) => {
      const rId = getRootId(g);
      const docs = getGroupMembers(g)
        .map((id) => docMap.get(id))
        .filter((d): d is TraceDoc => Boolean(d));
      docs.forEach((d) => used.add(d.id));
      if (docs.length > 0) {
        sections.push({
          title: g.label || `实测来源 #${idx + 1}`,
          docs,
          rootId: rId,
        });
      }
    });
    (activeCase.publicationGroups || []).forEach((group, index) => {
      const docs = group.flatMap(id => {
        const doc = docMap.get(id);
        return doc && !used.has(id) ? [doc] : [];
      });
      if (docs.length < 2) return;
      docs.forEach(doc => used.add(doc.id));
      sections.push({ title: `同一评测 · 多站刊载 #${index + 1}`, docs });
    });
    const rest = activeCase.documents.filter((d) => !used.has(d.id));
    if (rest.length > 0) {
      sections.push({ title: '没找到引用', docs: rest });
    }
    return sections;
  }, [activeCase, docMap]);

  if (!selectedDoc) return null;

  return (
    <section id="hero-live" className="mx-auto max-w-[1320px] px-5 pt-4 md:px-10">
      <motion.div
        key={activeCase.id}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.2, 0.85, 0.2, 1] }}
        className="zine-card-lg p-4 sm:p-7 lg:p-8"
      >
        {/* Header Bar */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-[var(--ink)] pb-5">
          <div className="min-w-0 flex-[1_1_340px]">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 bg-[var(--ink)] px-2.5 py-1 font-mono text-xs font-extrabold tracking-wider text-[#ffe500]">
                <Sparkles className="h-3 w-3" />
                {activeCase.provider || '内置案例库'}
              </span>
              <a
                href="#editions"
                className="zine-btn inline-flex items-center gap-1 bg-[var(--surface)] px-2.5 py-1 text-xs font-extrabold text-[var(--ink)] no-underline hover:bg-[#ffe500] hover:text-[#121215]"
              >
                换案例 <ArrowUp className="h-3 w-3" />
              </a>
            </div>
            <h2 className="text-[clamp(24px,3vw,42px)] font-black leading-[1.14] tracking-tight text-balance">
              {activeCase.title}
            </h2>
          </div>

          {/* Big Tally Counter */}
          <div className="flex flex-wrap items-center gap-3 border-2 border-[var(--ink)] bg-[var(--bg)] px-4 py-2.5 shadow-[3px_3px_0_var(--shadow-ink)]">
            <div className="flex items-baseline gap-1.5">
              <strong className="font-mono text-[clamp(30px,4vw,50px)] font-black leading-none">
                {counts.totalDocs}
              </strong>
              <span className="text-xs font-bold text-[var(--muted)]">篇文章</span>
            </div>
            <ArrowRight className="h-6 w-6 stroke-[2.8] text-[var(--accent)]" />
            <div className="flex items-baseline gap-1.5">
              <strong className="font-mono text-[clamp(30px,4vw,50px)] font-black leading-none text-[var(--accent)]">
                {counts.sources}
              </strong>
              <span className="text-xs font-bold text-[var(--muted)]">组实测来源</span>
            </div>
            {counts.unresolved > 0 && (
              <span className="border-2 border-[var(--ink)] bg-[var(--surface)] px-2 py-0.5 font-mono text-xs font-extrabold text-[var(--muted)]">
                +{counts.unresolved} 没找到引用
              </span>
            )}
          </div>
        </header>

        {/* Main 2-Column Trace Layout */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(240px,0.72fr)_minmax(0,2fr)] lg:gap-8">
          {/* Left Article Index Rail */}
          <aside className="min-w-0">
            <div className="mb-2 flex items-center justify-between border-y-2 border-[var(--ink)] py-2 text-sm font-black">
              <span>选择文章</span>
              <span className="font-mono text-xs font-bold text-[var(--muted)]">
                {activeCase.documents.length} 篇
              </span>
            </div>

            <div className="divide-y divide-[var(--line)]">
              {groupedDocs.map((group) => (
                <div key={group.title} className="py-3 first:pt-2">
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-black tracking-wide text-[var(--muted)]">
                    <span className="inline-block h-2 w-2 border border-[var(--ink)] bg-[var(--accent)]" />
                    {group.title}
                  </h3>
                  <div className="grid gap-1.5">
                    {group.docs.map((doc) => {
                      const isSelected = doc.id === selectedDoc.id;
                      const isRoot = doc.id === group.rootId;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => onSelectDoc(doc.id)}
                          aria-pressed={isSelected}
                          className={`group relative grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 border-2 p-2 text-left transition-all ${
                            isSelected
                              ? 'border-[var(--ink)] bg-[#ffe500] text-[#121215] shadow-[3px_3px_0_var(--shadow-ink)]'
                              : 'border-transparent bg-transparent text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--bg)]'
                          }`}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="rail-active-stripe"
                              className="absolute inset-y-0 left-0 w-1 bg-[var(--accent)]"
                            />
                          )}
                          <span
                            className={`grid h-7 w-6 shrink-0 place-items-center border-[1.5px] border-[var(--ink)] shadow-[1.5px_1.5px_0_var(--shadow-ink)] ${
                              isRoot
                                ? 'bg-[var(--accent)] text-white'
                                : 'bg-[var(--surface)] text-[var(--ink)]'
                            }`}
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </span>
                          <span className="grid min-w-0 gap-0.5">
                            <span className="text-[13.5px] font-bold leading-snug text-pretty">
                              {docDisplayTitle(doc)}
                            </span>
                            <small
                              className={`font-mono text-[11px] font-semibold ${
                                isSelected ? 'text-[#121215]/75' : 'text-[var(--muted)]'
                              }`}
                            >
                              {doc.platform || kindLabel(doc.kind)}
                              {isRoot ? ' · 原始出处' : ''}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Right Proof Spread Sheet */}
          <section
            id="first-proof"
            className="min-w-0 border-[2.5px] border-[var(--ink)] bg-[var(--surface)] shadow-[5px_5px_0_var(--surface),7px_7px_0_var(--shadow-ink)]"
          >
            {/* Dark Proof Mast */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--ink)] bg-[#121215] px-4 py-3 text-white sm:px-6">
              <div className="min-w-0 flex-1">
                <p data-proof-relation={activeEdge?.relation} className="text-sm font-extrabold leading-snug sm:text-base">
                  {proofHeading}
                </p>
                {outgoingEdges.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {outgoingEdges.map((edge, i) => {
                      const target = docMap.get(edge.to);
                      return (
                        <button
                          key={`${edge.to}-${i}`}
                          type="button"
                          onClick={() => setEdgeIdx(i)}
                          className={`border px-2 py-0.5 text-xs font-bold transition-colors ${
                            i === edgeIdx
                              ? 'border-[#ffe500] bg-[#ffe500] text-[#121215]'
                              : 'border-white/40 bg-transparent text-white/85 hover:border-white'
                          }`}
                        >
                          {target ? docDisplayTitle(target) : edge.to}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {(sourceDoc?.url || selectedDoc.url) && (
                <a
                  href={sourceDoc?.url || selectedDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 border-2 border-[#ffe500] bg-[#ffe500] px-3 py-1 text-xs font-black text-[#121215] no-underline transition-all hover:-translate-y-0.5 hover:bg-white hover:border-white"
                >
                  {sameVersion ? '打开另一版本' : sourceDoc ? '打开出处' : '打开原文'}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {/* Dual-Page Editorial Spread */}
            <div
              className={`relative grid grid-cols-1 ${
                sourceDoc ? 'md:grid-cols-2' : ''
              }`}
            >
              {/* Center Book Staple Marks on Desktop */}
              {sourceDoc && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-4 left-1/2 hidden w-3 -translate-x-1/2 flex-col justify-between md:flex"
                >
                  <span className="block h-[2.5px] w-full bg-[var(--ink)]" />
                  <span className="block h-[2.5px] w-full bg-[var(--ink)]" />
                </div>
              )}

              {/* Left Page: Selected Article */}
              <article className="bg-[var(--surface-alt)] p-5 sm:p-6">
                <span className="inline-block border-[1.5px] border-[var(--ink)] bg-[#ff3898] px-2.5 py-0.5 text-xs font-black text-white shadow-[2px_2px_0_var(--shadow-ink)]">
                  {sameVersion ? '刊载版本' : kindLabel(selectedDoc.kind)}
                  {selectedDoc.platform ? ` / ${selectedDoc.platform}` : ''}
                </span>
                <h3 className="mt-3 text-lg font-black leading-snug tracking-tight sm:text-xl">
                  <a
                    href={selectedDoc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--ink)] no-underline hover:underline"
                  >
                    {selectedDoc.title}
                  </a>
                </h3>
                <p
                  onClick={() => setExpandCiting((v) => !v)}
                  title="点击展开或收起全文摘录"
                  className={`mt-2.5 cursor-pointer text-[14.5px] leading-relaxed text-[var(--ink-soft)] ${
                    expandCiting ? '' : 'line-clamp-4'
                  }`}
                >
                  <HighlightedText text={citingPassage.text} spans={citingPassage.spans} />
                </p>
              </article>

              {/* Right Page: Cited Source */}
              {sourceDoc && (
                <article className="border-t-2 border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-5 sm:p-6 md:border-l md:border-t-0 md:border-solid md:shadow-[inset_16px_0_20px_-18px_rgba(0,0,0,0.28)]">
                  <span className="inline-block border-[1.5px] border-[var(--ink)] bg-[#ffe500] px-2.5 py-0.5 text-xs font-black text-[#121215] shadow-[2px_2px_0_var(--shadow-ink)]">
                    {sameVersion ? '刊载版本' : '出处'}{sourceDoc.platform ? ` / ${sourceDoc.platform}` : ''}
                  </span>
                  <h3 className="mt-3 text-lg font-black leading-snug tracking-tight sm:text-xl">
                    <a
                      href={sourceDoc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--ink)] no-underline hover:underline"
                    >
                      {sourceDoc.title}
                    </a>
                  </h3>
                  <p
                    onClick={() => setExpandCited((v) => !v)}
                    title="点击展开或收起全文摘录"
                    className={`mt-2.5 cursor-pointer text-[14.5px] leading-relaxed text-[var(--ink-soft)] ${
                      expandCited ? '' : 'line-clamp-4'
                    }`}
                  >
                    <HighlightedText text={citedPassage.text} spans={citedPassage.spans} />
                  </p>
                </article>
              )}
            </div>

            {/* Edge Basis / Reason */}
            {activeEdge && (activeEdge.reason || activeEdge.reasons?.length || activeEdge.label) && (
              <div className="border-t border-[var(--line)] bg-[var(--surface-alt)] px-5 py-3 text-sm text-[var(--ink)] sm:px-6">
                <strong className="mr-2 font-black">{sameVersion ? '同稿依据' : '关系依据'}</strong>
                <span>
                  {activeEdge.reason ||
                    activeEdge.reasons?.join('；') ||
                    activeEdge.label}
                </span>
              </div>
            )}

            {repeats.length > 0 && (
              <details data-evidence-layer="benchmark" className="border-t border-[var(--line)] bg-[var(--surface-alt)] px-5 py-3 text-sm sm:px-6">
                <summary className="cursor-pointer py-2 font-black">这些跑分读数在别处也出现过</summary>
                <ul className="divide-y divide-[var(--line)]">
                  {repeats.map(match => {
                    const other = match.left.docId === selectedDoc.id ? match.right : match.left;
                    const article = docMap.get(other.docId)!;
                    const passage = claimEngine.passage(other.text);
                    return (
                      <li key={`${match.left.docId}:${match.left.paragraph}:${match.right.docId}:${match.right.paragraph}`} className="space-y-1 py-2">
                        <a href={article.url} target="_blank" rel="noopener noreferrer" className="font-bold text-[var(--accent)] underline">
                          {docDisplayTitle(article)}
                        </a>
                        <p className="font-mono text-xs">{match.readings.join(' · ')}</p>
                        <p className="text-[var(--ink-soft)]"><HighlightedText text={passage.text} spans={passage.spans} /></p>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}

            {/* Interactive Increase Recalculation Widget (增幅复算) */}
            {activeCalc && activeCalcOption && (
              <div className="recheck-grid border-t-[3px] border-[var(--ink)] px-5 py-5 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-lg font-black tracking-tight sm:text-xl">
                    <Calculator className="h-5 w-5 text-[var(--accent)]" />
                    换基准，复算增幅
                  </h3>
                  {activeCalc.alternatives && activeCalc.alternatives.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeCalc.alternatives.map((alt, idx) => (
                        <button
                          key={alt.baselineLabel}
                          type="button"
                          aria-pressed={idx === recheckAltIdx}
                          onClick={() => setRecheckAltIdx(idx)}
                          className={`border-2 border-[var(--ink)] px-2.5 py-1 text-xs font-extrabold transition-all ${
                            idx === recheckAltIdx
                              ? 'bg-[#ffe500] text-[#121215] shadow-[2px_2px_0_var(--shadow-ink)]'
                              : 'bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--yellow-soft)]'
                          }`}
                        >
                          {alt.baselineLabel}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <dl className="grid gap-3">
                    {[
                      {
                        label: activeCalcOption.baselineLabel,
                        val: activeCalcOption.baseline,
                        color: 'bg-[#ff3898]',
                      },
                      {
                        label: activeCalcOption.currentLabel,
                        val: activeCalcOption.current,
                        color: 'bg-[var(--accent)]',
                      },
                    ].map((row) => {
                      const maxVal = Math.max(
                        activeCalcOption.baseline,
                        activeCalcOption.current,
                        0.001
                      );
                      const pct = Math.min(100, Math.max(8, (row.val / maxVal) * 100));
                      return (
                        <div key={row.label} className="grid gap-1">
                          <div className="flex items-baseline justify-between text-sm font-extrabold">
                            <dt>{row.label}</dt>
                            <dd className="font-mono">
                              {row.val} {activeCalcOption.unit}
                            </dd>
                          </div>
                          <div className="h-4 w-full border-2 border-[var(--ink)] bg-[var(--surface)]">
                            <motion.div
                              initial={{ scaleX: 0.25 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.35, ease: [0.2, 0.85, 0.2, 1] }}
                              style={{ width: `${pct}%`, transformOrigin: 'left' }}
                              className={`h-full border-r-2 border-[var(--ink)] ${row.color}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </dl>

                  <div className="border-[2.5px] border-[var(--ink)] bg-[#ffe500] px-4 py-2.5 text-[#121215] shadow-[4px_4px_0_var(--shadow-ink)]">
                    <span className="block text-xs font-extrabold">按此基准复算</span>
                    <strong className="font-mono text-3xl font-black leading-tight sm:text-5xl">
                      {activeCalcOption.calculated > 0 ? '+' : ''}
                      {activeCalcOption.calculated.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}%
                    </strong>
                  </div>

                  {activeCalcOption.formula && (
                    <p className="col-span-full border border-[var(--line-strong)]/40 bg-[var(--surface)]/80 px-3 py-1.5 font-mono text-xs text-[var(--ink-soft)]">
                      公式：{activeCalcOption.formula}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Claim Verification Panel (核对一句话 + 逐句审核) */}
            <div id="claim-panel-box" className="border-t-2 border-[var(--ink)] bg-[var(--surface)] px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={() => setClaimPanelOpen((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-base font-black text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center border-2 border-[var(--ink)] bg-[#ffe500] text-[#121215]">
                    <SearchCheck className="h-4 w-4" />
                  </span>
                  逐句核对读数 · 看转述有没有跑偏
                </span>
                <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[#ffe500] px-3 py-1 text-xs font-black text-[#121215] shadow-[2px_2px_0_var(--shadow-ink)]">
                  {claimPanelOpen ? '收起' : '点此核对'}
                  {claimPanelOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {claimPanelOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-4 pb-3 pt-3">
                      {sentences.length > 0 && (
                        <div>
                          <span className="mb-2 block text-xs font-black tracking-wide text-[var(--muted)]">
                            点选文中的一句话（绝不裁切，完整可见）：
                          </span>
                          <div className="grid gap-2" role="radiogroup">
                            {sentences.map((s, idx) => {
                              const checked = idx === selectedSentenceIdx && !customClaim.trim();
                              return (
                                <button
                                  key={`${s.origin}-${s.start}-${idx}`}
                                  type="button"
                                  role="radio"
                                  aria-checked={checked}
                                  onClick={() => {
                                    setSelectedSentenceIdx(idx);
                                    setCustomClaim('');
                                  }}
                                  className={`w-full border-2 border-[var(--ink)] px-3.5 py-2.5 text-left text-sm leading-relaxed transition-all ${
                                    checked
                                      ? 'bg-[#ffe500] font-bold text-[#121215] shadow-[inset_4px_0_0_var(--accent),3px_3px_0_var(--shadow-ink)]'
                                      : 'bg-[var(--surface)] font-medium text-[var(--ink)] hover:bg-[var(--bg)]'
                                  }`}
                                >
                                  {s.text}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <form onSubmit={handleCheckSentence} className="space-y-3">
                        <div>
                          <label className="mb-1 block text-xs font-extrabold text-[var(--muted)]">
                            或手动粘贴一句想核对的说法：
                          </label>
                          <textarea
                            rows={2}
                            value={customClaim}
                            onChange={(e) => setCustomClaim(e.target.value)}
                            placeholder="例如：5060 Ti 跑 Qwen 32B 速度只剩每秒几个词"
                            className="w-full border-2 border-[var(--ink)] bg-[var(--surface)] p-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none focus:shadow-[3px_3px_0_var(--accent)]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="submit"
                            className="zine-btn inline-flex min-h-[40px] items-center gap-1.5 bg-[#121215] px-4 text-sm font-black text-white hover:bg-[var(--accent)]"
                          >
                            <SearchCheck className="h-4 w-4" />
                            核对这一句
                          </button>
                          <button
                            type="button"
                            onClick={handleRunAudit}
                            className="zine-btn inline-flex min-h-[40px] items-center gap-1.5 bg-[var(--surface)] px-4 text-sm font-black text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]"
                          >
                            <ListChecks className="h-4 w-4" />
                            一键全篇体检
                          </button>
                        </div>
                      </form>

                      {/* Single Claim Result */}
                      {claimResult && (
                        <motion.div
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="border-t-2 border-[var(--ink)] pt-4"
                        >
                          <div className="flex flex-wrap items-center gap-2.5">
                            {verdictBadge(claimResult.status, claimResult.label)}
                          </div>
                          {claimResult.reason && (
                            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                              {claimResult.reason}
                            </p>
                          )}
                          {(claimResult.left?.text || claimResult.right?.text) && (
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                              {claimResult.left?.text && (
                                <div className="border-2 border-[var(--ink)] bg-[var(--surface-alt)] p-3">
                                  <div className="mb-1 font-mono text-[11px] font-black text-[var(--muted)]">
                                    待核对说法
                                  </div>
                                  <p className="text-sm leading-relaxed">
                                    <HighlightedText
                                      text={claimResult.left.text}
                                      spans={claimResult.left.spans}
                                    />
                                  </p>
                                </div>
                              )}
                              {claimResult.right?.text && (
                                <div className="border-2 border-[var(--ink)] bg-[var(--surface)] p-3">
                                  <div className="mb-1 flex items-center justify-between gap-2 font-mono text-[11px] font-black text-[var(--muted)]">
                                    <span>出处对应句</span>
                                    {claimResult.right.url && (
                                      <a
                                        href={claimResult.right.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[var(--accent)] underline"
                                      >
                                        原文 ↗
                                      </a>
                                    )}
                                  </div>
                                  <p className="text-sm leading-relaxed">
                                    <HighlightedText
                                      text={claimResult.right.text}
                                      spans={claimResult.right.spans}
                                    />
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </motion.div>
                      )}

                      {/* Full Article Audit List */}
                      {auditRows && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="border-t-2 border-[var(--ink)] pt-4"
                        >
                          <div className="mb-2.5 flex items-center justify-between text-xs font-black text-[var(--muted)]">
                            <span>逐句审核结果（共 {auditRows.length} 条可核对读数）</span>
                          </div>
                          {auditRows.length === 0 ? (
                            <p className="text-sm text-[var(--muted)]">
                              本文摘录中未提取到可自动比对的数值读数。
                            </p>
                          ) : (
                            <ul className="grid gap-2">
                              {auditRows.map((row, idx) => (
                                <li key={`${row.start}-${idx}`}>
                                  <button
                                    type="button"
                                    onClick={() => setClaimResult(row.result)}
                                    className="grid w-full grid-cols-1 items-start gap-2 border-2 border-[var(--ink)] bg-[var(--surface)] p-3 text-left transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--shadow-ink)] sm:grid-cols-[auto_minmax(0,1fr)]"
                                  >
                                    <div>{verdictBadge(row.result.status, row.result.label)}</div>
                                    <span className="text-sm leading-relaxed text-[var(--ink)]">
                                      {row.sentence}
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </motion.div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--surface-alt)] px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenImportForDoc(selectedDoc)}
                  className="zine-btn inline-flex min-h-[36px] items-center gap-1 bg-[var(--surface)] px-3 text-xs font-extrabold text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  补充出处
                </button>
                <button
                  type="button"
                  onClick={onJumpToWorkspace}
                  className="zine-btn inline-flex min-h-[36px] items-center gap-1 bg-[var(--surface)] px-3 text-xs font-extrabold text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]"
                >
                  查看完整关系与详情
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </motion.div>
    </section>
  );
};
