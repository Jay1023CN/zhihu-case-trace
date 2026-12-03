import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ExternalLink,
  Layers,
  List,
  GitBranch,
  Info,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { TraceCase, TraceDoc } from '../types';
import { docDisplayTitle, getGroupMembers, getRootId, kindLabel } from '../lib/engines';

interface WorkspaceExplorerProps {
  cases: TraceCase[];
  activeCase: TraceCase;
  selectedDocId: string;
  onSelectCase: (caseId: string) => void;
  onSelectDoc: (docId: string) => void;
}

export const WorkspaceExplorer: React.FC<WorkspaceExplorerProps> = ({
  cases,
  activeCase,
  selectedDocId,
  onSelectCase,
  onSelectDoc,
}) => {
  const [viewMode, setViewMode] = useState<'group' | 'list'>('group');
  const [boundaryOpen, setBoundaryOpen] = useState(false);

  const docMap = useMemo(
    () => new Map(activeCase.documents.map((d) => [d.id, d])),
    [activeCase.documents]
  );

  const selectedDoc: TraceDoc | undefined =
    docMap.get(selectedDocId) || activeCase.documents[0];

  const relatedEdges = useMemo(() => {
    if (!selectedDoc) return [];
    return activeCase.edges.filter(
      (e) => e.from === selectedDoc.id || e.to === selectedDoc.id
    );
  }, [activeCase.edges, selectedDoc]);

  const relatedSuggestions = useMemo(() => {
    if (!selectedDoc || !activeCase.suggestions) return [];
    return activeCase.suggestions.filter(
      (s) => s.from === selectedDoc.id || s.to === selectedDoc.id
    );
  }, [activeCase.suggestions, selectedDoc]);

  const unresolvedDocs = useMemo(() => {
    const groupedIds = new Set(activeCase.groups.flatMap((g) => getGroupMembers(g)));
    return activeCase.documents.filter((d) => !groupedIds.has(d.id));
  }, [activeCase]);

  return (
    <section id="workspace" className="mx-auto max-w-[1320px] px-5 pt-14 md:px-10">
      {/* Case Switcher Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="font-mono text-xs font-black tracking-wider text-[var(--muted)] uppercase">
          切换案例
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="切换案例">
          {cases.map((c) => {
            const active = c.id === activeCase.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectCase(c.id)}
                className={`border-2 border-[var(--ink)] px-3.5 py-1.5 text-xs font-extrabold transition-all sm:text-sm ${
                  active
                    ? 'bg-[#121215] text-[#ffe500] shadow-[3px_3px_0_var(--accent)]'
                    : 'bg-[var(--surface)] text-[var(--ink)] shadow-[2px_2px_0_var(--shadow-ink)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#ffe500] hover:text-[#121215]'
                }`}
              >
                {c.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial Section Heading */}
      <header className="mb-6 border-y-4 border-[var(--ink)] py-5">
        <h2 className="text-[clamp(28px,3.8vw,54px)] font-black leading-[1.1] tracking-tight text-balance">
          {activeCase.title}
        </h2>
        {activeCase.description && (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            {activeCase.description}
          </p>
        )}
      </header>

      {/* Two-column Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.42fr)_minmax(320px,1fr)] lg:gap-8">
        {/* Left Paper: Source Clusters / List */}
        <section className="zine-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[var(--ink)] bg-[#ffe500] px-5 py-3.5 text-[#121215]">
            <h3 className="flex items-center gap-2 text-xl font-black tracking-tight sm:text-2xl">
              <GitBranch className="h-5 w-5" />
              来源列表
            </h3>

            <div
              role="group"
              aria-label="排列方式"
              className="flex border-2 border-[#121215] bg-white shadow-[2px_2px_0_#121215]"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'group'}
                onClick={() => setViewMode('group')}
                className={`inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-extrabold transition-colors ${
                  viewMode === 'group'
                    ? 'bg-[#121215] text-[#ffe500]'
                    : 'text-[#121215] hover:bg-[#fff5a8]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                按来源
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex min-h-[34px] items-center gap-1 border-l-2 border-[#121215] px-3 text-xs font-extrabold transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#121215] text-[#ffe500]'
                    : 'text-[#121215] hover:bg-[#fff5a8]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                按文章
              </button>
            </div>
          </div>

          <div className="p-5">
            {viewMode === 'group' ? (
              <div className="space-y-7">
                {activeCase.groups.map((group, gIdx) => {
                  const rootId = getRootId(group);
                  const members = getGroupMembers(group)
                    .map((id) => docMap.get(id))
                    .filter((d): d is TraceDoc => Boolean(d));
                  return (
                    <div key={group.id || gIdx}>
                      <div className="mb-3 flex flex-wrap items-center gap-2.5">
                        <span className="inline-block h-3 w-3 border-[1.5px] border-[var(--ink)] bg-[var(--accent)] shadow-[2px_2px_0_var(--shadow-ink)]" />
                        <strong className="text-[15px] font-black">
                          {group.label || `实测来源 #${gIdx + 1}`}
                        </strong>
                        <small className="font-mono text-xs font-bold text-[var(--muted)]">
                          {members.length} 篇文章
                        </small>
                      </div>

                      <div className="relative ml-1.5 border-l-2 border-[var(--line-strong)] pl-5">
                        {members.map((doc) => {
                          const isSelected = doc.id === selectedDoc?.id;
                          const isRoot = doc.id === rootId;
                          return (
                            <motion.button
                              key={doc.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => onSelectDoc(doc.id)}
                              whileHover={{ x: 2 }}
                              className={`relative block w-full border-b border-[var(--line)] px-3 py-3 text-left transition-colors last:border-b-0 ${
                                isSelected
                                  ? 'bg-[#121215] pl-4 text-white shadow-[inset_5px_0_0_#ffe500]'
                                  : 'bg-transparent text-[var(--ink)] hover:bg-[var(--bg)]'
                              }`}
                            >
                              {/* Connector Tick */}
                              <span
                                aria-hidden="true"
                                className="absolute -left-5 top-1/2 h-[2px] w-4 -translate-y-1/2 bg-[var(--accent)]/60"
                              />
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                                <span
                                  className={`px-1.5 py-0.5 font-bold ${
                                    isRoot
                                      ? isSelected
                                        ? 'bg-[#ffe500] text-[#121215]'
                                        : 'bg-[var(--accent)] text-white'
                                      : isSelected
                                      ? 'bg-white/15 text-white/90'
                                      : 'bg-[var(--bg-deep)] text-[var(--muted)]'
                                  }`}
                                >
                                  {isRoot ? '原始出处' : kindLabel(doc.kind)}
                                </span>
                                {doc.platform && (
                                  <span className={isSelected ? 'text-white/75' : 'text-[var(--muted)]'}>
                                    {doc.platform}
                                  </span>
                                )}
                                {doc.date && (
                                  <span className={isSelected ? 'text-white/60' : 'text-[var(--muted)]'}>
                                    {doc.date}
                                  </span>
                                )}
                              </div>
                              <strong className="mt-1 block text-[15px] font-bold leading-snug">
                                {doc.title}
                              </strong>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {unresolvedDocs.length > 0 && (
                  <div>
                    <div className="mb-3 flex flex-wrap items-center gap-2.5">
                      <span className="inline-block h-3 w-3 border-[1.5px] border-dashed border-[var(--ink)] bg-[var(--amber-soft)]" />
                      <strong className="text-[15px] font-black">没找到引用</strong>
                      <small className="font-mono text-xs font-bold text-[var(--muted)]">
                        {unresolvedDocs.length} 篇
                      </small>
                    </div>
                    <div className="ml-1.5 border-l-2 border-dashed border-[var(--amber)] pl-5">
                      {unresolvedDocs.map((doc) => {
                        const isSelected = doc.id === selectedDoc?.id;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => onSelectDoc(doc.id)}
                            className={`block w-full border-b border-[var(--line)] px-3 py-3 text-left transition-colors last:border-b-0 ${
                              isSelected
                                ? 'bg-[#121215] pl-4 text-white shadow-[inset_5px_0_0_#ffe500]'
                                : 'bg-transparent text-[var(--ink)] hover:bg-[var(--bg)]'
                            }`}
                          >
                            <div className="font-mono text-[11.5px] opacity-75">
                              {doc.platform || '来源未标注'} {doc.date ? `· ${doc.date}` : ''}
                            </div>
                            <strong className="mt-1 block text-[15px] font-bold leading-snug">
                              {doc.title}
                            </strong>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {activeCase.documents.map((doc) => {
                  const isSelected = doc.id === selectedDoc?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectDoc(doc.id)}
                      className={`block w-full px-3 py-3 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#121215] pl-4 text-white shadow-[inset_5px_0_0_#ffe500]'
                          : 'text-[var(--ink)] hover:bg-[var(--bg)]'
                      }`}
                    >
                      <div className="font-mono text-[11.5px] opacity-75">
                        {kindLabel(doc.kind)} {doc.platform ? `· ${doc.platform}` : ''}{' '}
                        {doc.date ? `· ${doc.date}` : ''}
                      </div>
                      <strong className="mt-1 block text-[15px] font-bold">{doc.title}</strong>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Sticky Paper: Document Inspector */}
        <section
          id="inspector"
          className="zine-card overflow-hidden lg:sticky lg:top-[78px]"
        >
          <div className="flex items-center justify-between border-b-[3px] border-[var(--ink)] bg-[var(--accent)] px-5 py-3.5 text-white">
            <h3 className="text-xl font-black tracking-tight sm:text-2xl">文章详情</h3>
            {selectedDoc && (
              <span className="border border-white/40 bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold">
                {relatedEdges.some(edge => edge.relation === 'duplicate') ? '同稿刊载' : kindLabel(selectedDoc.kind)}
              </span>
            )}
          </div>

          {selectedDoc ? (
            <div className="space-y-5 p-5">
              <div>
                <div className="flex flex-wrap gap-2 font-mono text-xs text-[var(--muted)]">
                  {selectedDoc.platform && <span>{selectedDoc.platform}</span>}
                  {selectedDoc.author && <span>· {selectedDoc.author}</span>}
                  {selectedDoc.date && <span>· {selectedDoc.date}</span>}
                </div>
                <h4 className="mt-2 text-xl font-black leading-snug text-balance">
                  {selectedDoc.title}
                </h4>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)]">
                  {selectedDoc.summary}
                </p>
                {selectedDoc.url && (
                  <a
                    href={selectedDoc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="zine-btn mt-4 inline-flex items-center gap-1.5 bg-[var(--surface)] px-3.5 py-1.5 text-xs font-black text-[var(--ink)] no-underline hover:bg-[#ffe500] hover:text-[#121215]"
                  >
                    访问原文链接
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              {/* Facts Key-Value Grid */}
              {selectedDoc.facts && Object.keys(selectedDoc.facts).length > 0 && (
                <div>
                  <h5 className="mb-2 font-mono text-xs font-black tracking-wider text-[var(--muted)] uppercase">
                    提取到的实测条件与指纹
                  </h5>
                  <dl className="grid grid-cols-[minmax(76px,0.55fr)_minmax(0,1.45fr)] border-t border-[var(--line)] text-sm">
                    {Object.entries(selectedDoc.facts).map(([k, v]) => (
                      <React.Fragment key={k}>
                        <dt className="border-b border-[var(--line)] bg-[var(--bg)]/60 px-2.5 py-2 font-bold text-[var(--muted)]">
                          {k}
                        </dt>
                        <dd className="border-b border-[var(--line)] px-2.5 py-2 text-[var(--ink)]">
                          {Array.isArray(v) ? v.join('、') : String(v)}
                        </dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </div>
              )}

              {/* Evidence Edges */}
              {relatedEdges.length > 0 && (
                <div>
                  <h5 className="mb-2 font-mono text-xs font-black tracking-wider text-[var(--muted)] uppercase">
                    引用与归组依据
                  </h5>
                  <div className="divide-y divide-dashed divide-[var(--line-strong)] border-t border-dashed border-[var(--line-strong)]">
                    {relatedEdges.map((edge, idx) => {
                      const otherId = edge.from === selectedDoc.id ? edge.to : edge.from;
                      const other = docMap.get(otherId);
                      const isOutgoing = edge.from === selectedDoc.id;
                      return (
                        <div key={`${edge.from}-${edge.to}-${idx}`} className="py-3 text-sm">
                          <div className="font-bold">
                            {edge.relation === 'duplicate' ? '另一刊载版本 '
                              : edge.relation === 'derived' ? (isOutgoing ? '引用自 ' : '被引用 ')
                              : '出处线索 '}
                            <button
                              type="button"
                              onClick={() => other && onSelectDoc(other.id)}
                              className="text-[var(--accent)] underline decoration-2 underline-offset-2"
                            >
                              {other ? docDisplayTitle(other) : otherId}
                            </button>
                          </div>
                          {(edge.reason || edge.reasons?.length || edge.label) && (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                              {edge.reason || edge.reasons?.join('；') || edge.label}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Model Suggestions */}
              {relatedSuggestions.length > 0 && (
                <div className="border-l-4 border-[var(--amber)] bg-[var(--amber-soft)] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[var(--amber)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    模型候选提示（仅供参考，未自动归组）
                  </div>
                  <div className="mt-2 space-y-2 text-xs text-[var(--ink)]">
                    {relatedSuggestions.map((s, idx) => {
                      const otherId = s.from === selectedDoc.id ? s.to : s.from;
                      const other = docMap.get(otherId);
                      return (
                        <div key={idx}>
                          可能相关：
                          <button
                            type="button"
                            onClick={() => other && onSelectDoc(other.id)}
                            className="ml-1 font-bold text-[var(--accent)] underline"
                          >
                            {other ? docDisplayTitle(other) : otherId}
                          </button>
                          {s.reason && <p className="mt-0.5 text-[var(--muted)]">{s.reason}</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="p-5 text-sm text-[var(--muted)]">请选择左侧文章查看详情。</p>
          )}
        </section>
      </div>

      {/* Boundary Explanation */}
      {activeCase.caseNote && (
        <div className="zine-card mt-6 p-4">
          <button
            type="button"
            onClick={() => setBoundaryOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-left text-sm font-black"
          >
            <span className="inline-flex items-center gap-2">
              <Info className="h-4 w-4 text-[var(--accent)]" />
              归组说明了什么（边界声明）
            </span>
            <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--surface)] px-2.5 py-0.5 text-xs font-extrabold">
              {boundaryOpen ? '收起' : '展开'}
              {boundaryOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </button>
          {boundaryOpen && (
            <p className="mt-3 border-t border-[var(--line)] pt-3 text-sm leading-relaxed text-[var(--muted)]">
              {activeCase.caseNote}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
