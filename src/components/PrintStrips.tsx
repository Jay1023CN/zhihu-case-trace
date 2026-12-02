import React from 'react';
import type { TraceCase } from '../types';

interface PrintStripsProps {
  cases: TraceCase[];
}

export const PrintStrips: React.FC<PrintStripsProps> = ({ cases }) => {
  const tickerText = cases
    .map((c) => `✳ ${c.title}`)
    .join('　　');

  return (
    <div
      aria-hidden="true"
      className="relative -mt-1 h-[clamp(76px,8vw,110px)] overflow-clip bg-[var(--bg)] select-none"
    >
      {/* Top tilted dark/yellow strip */}
      <div className="absolute left-[-4%] top-[20%] z-20 flex w-[112%] -rotate-[1.7deg] border-y-[2.5px] border-[var(--ink)] bg-[#121215] py-1.5 font-mono text-[clamp(14px,1.8vw,24px)] font-extrabold text-[#ffe500] shadow-[0_6px_16px_rgba(0,0,0,0.16)]">
        <div className="animate-marquee flex shrink-0 whitespace-nowrap">
          <span className="pr-12">{tickerText}</span>
          <span className="pr-12">{tickerText}</span>
        </div>
      </div>

      {/* Bottom counter-tilted electric blue strip */}
      <div className="absolute left-[-4%] top-[52%] z-10 flex w-[112%] rotate-[1.5deg] border-y-[2.5px] border-[var(--ink)] bg-[var(--accent)] py-1 font-mono text-[clamp(11px,1.15vw,16px)] font-extrabold tracking-[0.12em] text-white">
        <div className="whitespace-nowrap px-6">
          ZHIHU CASE FILES　✳　SOURCE TRACE　✳　EVIDENCE AUDIT　✳　ZHIHU CASE FILES　✳　SOURCE TRACE　✳　EVIDENCE AUDIT
        </div>
      </div>
    </div>
  );
};
