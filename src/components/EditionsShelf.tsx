import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight } from 'lucide-react';
import type { TraceCase } from '../types';
import { COVER_KEYS, getCaseCounts, getCoverKeyForCase } from '../lib/engines';

interface EditionsShelfProps {
  cases: TraceCase[];
  activeCaseId: string;
  onSelectCase: (caseId: string) => void;
}

export const EditionsShelf: React.FC<EditionsShelfProps> = ({
  cases,
  activeCaseId,
  onSelectCase,
}) => {
  return (
    <section id="editions" className="mx-auto max-w-[1320px] px-5 pb-6 pt-10 md:px-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-t-4 border-[var(--ink)] pt-4">
        <h2 className="text-[clamp(32px,4vw,56px)] font-black leading-none tracking-tight">
          案例
          <span
            className="ml-1 text-[#ffe500]"
            style={{ WebkitTextStroke: '2px var(--ink)', paintOrder: 'stroke fill' }}
          >
            选集
          </span>
        </h2>

        <span className="inline-flex items-center gap-1 border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-1 text-xs font-extrabold shadow-[2px_2px_0_var(--shadow-ink)]">
          点封面看出处
          <ArrowDownRight className="h-3.5 w-3.5" />
        </span>
      </div>

      <nav
        aria-label="示例案例"
        className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6"
      >
        {cases.map((c, idx) => {
          const isActive = c.id === activeCaseId;
          const coverKey = getCoverKeyForCase(c, idx);
          const meta = COVER_KEYS[c.id];
          const counts = getCaseCounts(c);

          return (
            <div key={c.id} className="relative pb-3">
              <motion.button
                type="button"
                onClick={() => onSelectCase(c.id)}
                aria-current={isActive ? 'true' : undefined}
                whileHover={{ y: -4, x: -2, boxShadow: '7px 9px 0 var(--shadow-ink)' }}
                whileTap={{ y: 1, x: 1 }}
                className={`group grid w-full content-start border-[2.5px] border-[var(--ink)] p-2 text-left transition-colors ${
                  isActive
                    ? 'bg-[var(--yellow-soft)] shadow-[6px_6px_0_var(--accent)]'
                    : 'bg-[var(--surface)] shadow-[5px_5px_0_var(--shadow-ink)] hover:bg-[var(--surface)]'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden border-2 border-[var(--ink)]">
                  <div
                    data-cover={coverKey}
                    className="case-sleeve h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 border border-[var(--ink)] bg-[#121215]/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#ffe500]">
                    NO.0{idx + 1}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 px-1 pb-1 pt-2.5">
                  <strong className="text-[clamp(15px,1.65vw,22px)] font-black leading-tight tracking-tight text-[var(--ink)]">
                    {meta?.shortTitle || c.title.split(/[：:]/)[0].trim()}
                  </strong>
                  <small className="font-mono text-[11.5px] font-bold text-[var(--muted)]">
                    {counts.totalDocs}篇→{counts.sources}源
                  </small>
                </div>
              </motion.button>

              {isActive && (
                <motion.div
                  layoutId="edition-active-bar"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-1.5 border border-[var(--ink)] bg-[var(--accent)]"
                />
              )}
            </div>
          );
        })}
      </nav>
    </section>
  );
};
