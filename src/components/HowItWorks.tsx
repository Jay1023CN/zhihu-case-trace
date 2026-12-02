import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight } from 'lucide-react';
import type { EvaluationData } from '../types';

interface HowItWorksProps {
  evaluation: EvaluationData;
  onStepAction: (stepIdx: number) => void;
}

const STEPS = [
  { num: '1', title: '选一个热门话题', badgeClass: 'bg-[#ff3898] text-[#121215]' },
  { num: '2', title: '揪出同源转述', badgeClass: 'bg-[#1b3bff] text-white' },
  { num: '3', title: '逐句核对读数', badgeClass: 'bg-[#ffe500] text-[#121215]' },
];

export const HowItWorks: React.FC<HowItWorksProps> = ({ evaluation, onStepAction }) => {
  const devTp = evaluation.engine?.tp ?? 15;
  const devPos = evaluation.positive ?? 15;
  const devFp = (evaluation.engine?.fp ?? 0) + (evaluation.external?.fp ?? 0);
  const extFound = evaluation.external?.tp ?? evaluation.external?.found ?? 1;
  const extPos =
    evaluation.external?.positive ??
    (evaluation.external ? (evaluation.external.tp ?? 0) + (evaluation.external.fn ?? 0) : 3);

  return (
    <div className="mx-auto max-w-[1320px] px-5 md:px-10">
      {/* Interactive 3-Step Strip — Zero Clutter */}
      <section id="howto" className="grid grid-cols-1 items-center gap-6 py-9 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <h2 className="text-[clamp(30px,3.4vw,48px)] font-black leading-[1.18] tracking-tight text-balance">
          6 篇“实测”，其实只有{' '}
          <em className="inline-block -rotate-2 border-[2.5px] border-[var(--ink)] bg-[var(--accent)] px-3 pb-0.5 not-italic text-white shadow-[3px_3px_0_var(--shadow-ink)]">
            2
          </em>{' '}
          份独立证据
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <motion.button
              key={step.num}
              type="button"
              onClick={() => onStepAction(i)}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ delay: i * 0.08, duration: 0.35 }}
              whileHover={{ y: -4, x: -2, boxShadow: '6px 7px 0 var(--shadow-ink)' }}
              whileTap={{ y: 1, x: 1 }}
              className="grid content-start gap-3 border-[2.5px] border-[var(--ink)] bg-[var(--surface)] p-5 text-left shadow-[4px_4px_0_var(--shadow-ink)]"
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--ink)] font-mono text-base font-black shadow-[2px_2px_0_var(--shadow-ink)] ${step.badgeClass}`}
              >
                {step.num}
              </span>
              <strong className="text-[17px] font-black leading-snug text-[var(--ink)] text-balance">
                {step.title}
              </strong>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Bold, Scannable Accuracy Cards — Big Numbers, Crisp Labels */}
      <section id="accuracy" className="grid grid-cols-1 gap-4 pb-4 pt-2 md:grid-cols-3">
        <motion.a
          href="#evaluation"
          whileHover={{ y: -3, x: -2, boxShadow: '7px 8px 0 var(--shadow-ink)' }}
          className="group relative grid content-start gap-2 border-[3px] border-[var(--ink)] bg-[#ffe500] p-6 text-[#121215] no-underline shadow-[5px_5px_0_var(--shadow-ink)]"
        >
          <ArrowDownRight className="absolute right-4 top-4 h-5 w-5 opacity-45 transition-all group-hover:translate-x-0.5 group-hover:translate-y-0.5 group-hover:opacity-100" />
          <b className="font-mono text-[clamp(44px,5vw,68px)] font-black leading-none tracking-tighter">
            {devTp}/{devPos}
          </b>
          <strong className="text-base font-black leading-snug">
            开发集找回同源对（基线仅 {evaluation.baseline?.tp ?? 3}/{devPos}）
          </strong>
        </motion.a>

        <motion.a
          href="#evaluation"
          whileHover={{ y: -3, x: -2, boxShadow: '7px 8px 0 var(--shadow-ink)' }}
          className="group relative grid content-start gap-2 border-[3px] border-t-[6px] border-[var(--ink)] border-t-[var(--accent)] bg-[var(--surface)] p-6 text-[var(--ink)] no-underline shadow-[5px_5px_0_var(--shadow-ink)]"
        >
          <ArrowDownRight className="absolute right-4 top-4 h-5 w-5 opacity-45 transition-all group-hover:translate-x-0.5 group-hover:translate-y-0.5 group-hover:opacity-100" />
          <b className="font-mono text-[clamp(44px,5vw,68px)] font-black leading-none tracking-tighter text-[var(--accent)]">
            {devFp}
          </b>
          <strong className="text-base font-black leading-snug">
            误合并次数 · 证据不足绝不硬凑
          </strong>
        </motion.a>

        <motion.a
          href="#evaluation"
          whileHover={{ y: -3, x: -2, boxShadow: '7px 8px 0 var(--shadow-ink)' }}
          className="group relative grid content-start gap-2 border-[3px] border-t-[6px] border-[var(--ink)] bg-[var(--surface-alt)] p-6 text-[var(--ink)] no-underline shadow-[5px_5px_0_var(--shadow-ink)]"
        >
          <ArrowDownRight className="absolute right-4 top-4 h-5 w-5 opacity-45 transition-all group-hover:translate-x-0.5 group-hover:translate-y-0.5 group-hover:opacity-100" />
          <b className="font-mono text-[clamp(44px,5vw,68px)] font-black leading-none tracking-tighter">
            {extFound}/{extPos}
          </b>
          <strong className="text-base font-black leading-snug">
            外部新题找回 · 诚实披露边界
          </strong>
        </motion.a>
      </section>
    </div>
  );
};
