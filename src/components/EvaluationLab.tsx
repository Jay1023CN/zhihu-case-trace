import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Sliders, Table2, ChevronDown, ChevronUp } from 'lucide-react';
import publicSourceEval from '../data/public-source-eval.json';
import type { EvaluationData } from '../types';
import { evaluateSweepThreshold } from '../lib/engines';

interface EvaluationLabProps {
  evaluation: EvaluationData;
}

const pct = (v?: number) => `${Math.round((v ?? 0) * 100)}%`;
const fmt1 = (v?: number) => `${((v ?? 0) * 100).toFixed(1)}%`;
const publicTopics = publicSourceEval.topics;
const publicTotals = publicTopics.reduce(
  (totals, topic) => ({
    documents: totals.documents + topic.documents,
    pairs: totals.pairs + topic.pairs,
    sameSource: totals.sameSource + topic.sameSource,
    found: totals.found + topic.engine.tp,
    falseMerges: totals.falseMerges + topic.engine.fp,
    unresolved: totals.unresolved + topic.unresolved,
    baselineFound: totals.baselineFound + topic.baseline.tp,
  }),
  { documents: 0, pairs: 0, sameSource: 0, found: 0, falseMerges: 0, unresolved: 0, baselineFound: 0 }
);

export const EvaluationLab: React.FC<EvaluationLabProps> = ({ evaluation }) => {
  const sweep = evaluation.sweep || [];
  const [threshold, setThreshold] = useState(0.62);
  const [tableOpen, setTableOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const currentBaseline = useMemo(
    () => (sweep.length > 0 ? evaluateSweepThreshold(sweep, threshold) : { ...evaluation.baseline, threshold }),
    [sweep, threshold, evaluation.baseline]
  );

  const engineRecall = evaluation.engine?.recall ?? 1;
  const baseRecall = currentBaseline?.recall ?? 0.2;

  return (
    <section
      id="evaluation"
      className="eval-backdrop mt-16 border-t-4 border-[var(--ink)] py-12 md:py-16"
    >
      <div className="mx-auto max-w-[1320px] px-5 md:px-10">
        <header className="mb-8 border-y-4 border-[var(--ink)] py-5">
          <h2 className="text-[clamp(30px,3.8vw,54px)] font-black leading-[1.1] tracking-tight">
            实测准确率
          </h2>
          <p className="mt-3 max-w-3xl text-base font-bold leading-relaxed text-[var(--ink)]">
            公开网页新题复测：找回 {publicTotals.found}/{publicTotals.sameSource} 对同源文章 · 误合并 {publicTotals.falseMerges}/{publicTotals.pairs - publicTotals.sameSource} 对 · {publicTotals.unresolved}/{publicTotals.documents} 篇没找到引用，不下结论（基线 {publicTotals.baselineFound}/{publicTotals.sameSource}）。
          </p>
          <details className="mt-3 text-sm">
            <summary className="inline-flex cursor-pointer items-center gap-1.5 border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-1 font-extrabold text-[var(--ink)] shadow-[2px_2px_0_var(--shadow-ink)]">
              查看 {publicTopics.length} 个公开复测主题与说明
            </summary>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--ink-soft)]">
              共 {publicTopics.length} 个主题、{publicTotals.documents} 个公开页面、{publicTotals.pairs} 个同主题文章对。知乎官方搜索额度用尽，改用人工选取的公开论文及报道；先冻结归组规则并标完同源对，再将标题、中文短摘和页面网址交给在线归组逻辑（未标明来源类型、未补正文引用链接）。
            </p>
            <ul className="mt-2 space-y-2">
              {publicTopics.map((topic) => (
                <li key={topic.title}>
                  <strong>{topic.title}</strong> · 找回 {topic.engine.tp}/{topic.sameSource} 对，漏掉 {topic.engine.fn} 对，误合并 {topic.engine.fp} 对。
                  <ul className="ml-5 list-disc">
                    {topic.examples.map((source) => (
                      <li key={source.url}>
                        <a className="underline" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[var(--muted)]">同一个页面可参与多个文章对。人工分组以同一项原始测量、分析或实验为准，样本中的预印本和正式论文可归为同源。</p>
          </details>
        </header>

        {/* Interactive Comparison Bar Card */}
        <div className="zine-card p-5 sm:p-7">
          <h3 className="text-xl font-black tracking-tight">开发集找回了多少对同源文章</h3>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">3 个参与规则开发的案例，共 {evaluation.pairs} 个已标注文章对。</p>

          <div className="mt-5 space-y-4">
            {/* Baseline Bar */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[5.5em_1fr_4em_5.5em] sm:gap-4">
              <span className="text-sm font-black text-[var(--muted)]">文字基线</span>
              <div className="h-5 w-full overflow-hidden border-2 border-[var(--ink)] bg-[var(--bg-deep)]">
                <motion.div
                  animate={{ width: `${Math.round(baseRecall * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                  className="h-full bg-[#77746b]"
                />
              </div>
              <strong className="font-mono text-xl font-black sm:text-right">
                {pct(baseRecall)}
              </strong>
              <small className="font-mono text-xs font-bold text-[var(--muted)]">
                误合并 {currentBaseline?.fp ?? 0}
              </small>
            </div>

            {/* Engine Bar */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[5.5em_1fr_4em_5.5em] sm:gap-4">
              <span className="text-sm font-black text-[var(--ink)]">溯源算法</span>
              <div className="h-5 w-full overflow-hidden border-2 border-[var(--ink)] bg-[var(--bg-deep)]">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${Math.round(engineRecall * 100)}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.65, ease: [0.2, 0.85, 0.2, 1] }}
                  className="h-full bg-gradient-to-r from-[var(--accent)] to-[#4c6bff]"
                />
              </div>
              <strong className="font-mono text-xl font-black text-[var(--accent)] sm:text-right">
                {pct(engineRecall)}
              </strong>
              <small className="font-mono text-xs font-bold text-[var(--muted)]">
                误合并 {evaluation.engine?.fp ?? 0}
              </small>
            </div>
          </div>

          {/* Interactive Threshold Slider */}
          {sweep.length > 0 && (
            <div className="mt-6 border-t-2 border-dashed border-[var(--line-strong)] pt-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-sm font-black">
                  <Sliders className="h-4 w-4 text-[var(--accent)]" />
                  拖动相似度门槛试试
                </span>
                <span className="border-2 border-[var(--ink)] bg-[#ffe500] px-2 py-0.5 font-mono text-xs font-black text-[#121215]">
                  Jaccard ≥ {currentBaseline.threshold?.toFixed(2)}
                </span>
              </div>

              <div className="mt-3">
                <input
                  type="range"
                  min={0.05}
                  max={0.85}
                  step={0.01}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  aria-label="调整文字相似度门槛"
                  className="zine-range w-full"
                />
              </div>

              <p className="mt-2.5 font-mono text-xs font-semibold text-[var(--muted)] sm:text-sm">
                门槛 {currentBaseline.threshold?.toFixed(2)}：基线找回 {currentBaseline.tp}/{evaluation.positive} 对，误合并{' '}
                {currentBaseline.fp} 对。本工具：{evaluation.engine.tp}/{evaluation.positive} 对，误合并{' '}
                {evaluation.engine.fp} 对。
              </p>
            </div>
          )}
        </div>

        {/* Full Metrics Table (clean spacing, zero shadow clipping) */}
        <div className="mt-8 border-t-2 border-[var(--ink)] pt-4">
          <button
            type="button"
            onClick={() => setTableOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 py-1 text-left text-base font-black"
          >
            <span className="inline-flex items-center gap-2">
              <Table2 className="h-4.5 w-4.5" />
              开发集指标表
            </span>
            <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-0.5 text-xs font-extrabold shadow-[2px_2px_0_var(--shadow-ink)]">
              {tableOpen ? '收起' : '展开'}
              {tableOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </button>

          {tableOpen && (
            <div className="mt-4 overflow-x-auto pb-2 pr-2" role="region" aria-labelledby="development-metrics-caption" tabIndex={0}>
              <div className="zine-card overflow-hidden">
                <table className="w-full border-collapse text-left font-mono text-sm">
                  <caption id="development-metrics-caption" className="bg-[#121215] px-4 py-2.5 text-left text-xs font-bold tracking-wide text-[#ffe500]">
                    规则开发集 · {evaluation.pairs} 个已标注文章对 · 同源 {evaluation.positive} 对，非同源 {evaluation.negative} 对
                  </caption>
                  <thead className="border-b-2 border-[var(--ink)] bg-[var(--bg-deep)] text-xs text-[var(--muted)]">
                    <tr>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">方法</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">查准率</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">召回率</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">F1</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">误合并</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-black">漏合并</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    <tr className="bg-[var(--surface)]">
                      <th scope="row" className="whitespace-nowrap px-4 py-3 font-bold">字符相似度基线</th>
                      <td className="px-4 py-3">{fmt1(currentBaseline.precision)}</td>
                      <td className="px-4 py-3">{fmt1(currentBaseline.recall)}</td>
                      <td className="px-4 py-3">{fmt1(currentBaseline.f1)}</td>
                      <td className="px-4 py-3">{currentBaseline.fp}</td>
                      <td className="px-4 py-3">{currentBaseline.fn}</td>
                    </tr>
                    <tr className="bg-[var(--yellow-soft)] font-black text-[var(--ink)]">
                      <th scope="row" className="whitespace-nowrap px-4 py-3">证据溯源算法</th>
                      <td className="px-4 py-3">{fmt1(evaluation.engine.precision)}</td>
                      <td className="px-4 py-3">{fmt1(evaluation.engine.recall)}</td>
                      <td className="px-4 py-3">{fmt1(evaluation.engine.f1)}</td>
                      <td className="px-4 py-3">{evaluation.engine.fp}</td>
                      <td className="px-4 py-3">{evaluation.engine.fn}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Method Notes */}
        {evaluation.notes && evaluation.notes.length > 0 && (
          <div className="mt-6 border-t-2 border-[var(--ink)] pt-4">
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 py-1 text-left text-base font-black"
            >
              <span>这些数字怎么读、怎么算</span>
              <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-0.5 text-xs font-extrabold shadow-[2px_2px_0_var(--shadow-ink)]">
                {notesOpen ? '收起' : '展开'}
                {notesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </span>
            </button>
            {notesOpen && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--ink-soft)]">
                {evaluation.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
