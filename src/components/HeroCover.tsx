import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Search, Sparkles, Compass, Loader2, ArrowRight } from 'lucide-react';
import type { TraceCase } from '../types';
import { getCaseCounts, getCoverKeyForCase } from '../lib/engines';

interface HeroCoverProps {
  leadCase: TraceCase;
  libraryCount: number;
  searchProvider: string;
  searchStatus: string;
  isSearching: boolean;
  onOpenLead: () => void;
  onStartTour: () => void;
  onSearchRemote: (query: string) => void;
  onSearchLocal: (query: string) => void;
}

const EXAMPLES = ['5060 Ti', 'Mac 集群', '月背玄武岩'];

export const HeroCover: React.FC<HeroCoverProps> = ({
  leadCase,
  libraryCount,
  searchProvider,
  searchStatus,
  isSearching,
  onOpenLead,
  onStartTour,
  onSearchRemote,
  onSearchLocal,
}) => {
  const [query, setQuery] = useState('');
  const counts = getCaseCounts(leadCase);
  const coverKey = getCoverKeyForCase(leadCase, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    onSearchRemote(q);
  };

  return (
    <section className="cover-backdrop relative overflow-clip">
      <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-5 py-10 md:px-10 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.88fr)] lg:gap-16 lg:py-16">
        {/* Left Masthead: Clean, High-Impact, Zero Clutter */}
        <div className="relative isolate min-w-0">
          <div
            aria-hidden="true"
            className="halftone-dots pointer-events-none absolute right-[2%] top-[4%] -z-10 h-[78%] w-[48%] -rotate-3 opacity-85"
          />

          <h1 className="relative m-0 w-max max-w-full font-black leading-[0.88] tracking-[-0.02em]">
            <motion.span
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.48, ease: [0.2, 0.85, 0.2, 1] }}
              aria-hidden="true"
              className="block font-extrabold tracking-[-0.03em] text-[var(--ink)]"
              style={{ fontSize: 'clamp(56px, 8vw, 124px)' }}
            >
              S
              <span
                className="text-[#ff3898]"
                style={{ WebkitTextStroke: '0.028em var(--ink)', paintOrder: 'stroke fill' }}
              >
                O
              </span>
              URCE
            </motion.span>

            <motion.span
              initial={{ opacity: 0, y: 18, rotate: -4, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, rotate: -2, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.08, ease: [0.2, 0.85, 0.2, 1] }}
              className="relative mt-1 inline-block translate-x-[0.14em] border-[3px] border-[var(--ink)] bg-gradient-to-br from-[#2848ff] to-[#1b3bff] px-[0.18em] pb-[0.09em] pt-[0.02em] leading-[1.14] text-white shadow-[6px_6px_0_var(--shadow-ink)]"
              style={{ fontSize: 'clamp(52px, 7.6vw, 118px)' }}
            >
              案例溯源
            </motion.span>

            <motion.span
              initial={{ opacity: 0, y: 16, rotate: 3 }}
              animate={{ opacity: 1, y: 0, rotate: 1.6 }}
              transition={{ duration: 0.48, delay: 0.16, ease: [0.2, 0.85, 0.2, 1] }}
              aria-hidden="true"
              className="relative ml-[0.14em] mt-2 inline-block border-[3px] border-[var(--ink)] bg-[#ffe500] px-[0.28em] py-[0.12em] font-extrabold leading-none tracking-[0.02em] text-[#121215] shadow-[6px_6px_0_var(--shadow-ink)]"
              style={{ fontSize: 'clamp(19px, 2.7vw, 40px)' }}
            >
              ZHIHU CASE FILES
            </motion.span>
          </h1>

          {/* S3 Hackathon Stamp Seal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.35, rotate: -28 }}
            animate={{ opacity: 1, scale: 1, rotate: 11 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.32 }}
            whileHover={{ scale: 1.08, rotate: 4 }}
            aria-hidden="true"
            className="absolute right-0 top-0 z-10 grid aspect-square w-[clamp(68px,9vw,132px)] place-items-center rounded-full border-4 border-[var(--ink)] bg-[#ff3898] text-[#121215] shadow-[5px_5px_0_var(--shadow-ink)] select-none"
          >
            <div className="pointer-events-none absolute inset-[6px] rounded-full border-[1.5px] border-dashed border-[#121215]/60" />
            <div className="flex flex-col items-center leading-none">
              <small className="text-[clamp(9px,1vw,12px)] font-black tracking-[0.14em]">黑客松</small>
              <b className="text-[clamp(28px,4.2vw,58px)] font-black tracking-tighter">S3</b>
            </div>
          </motion.div>

          {/* One Single Punchy Tagline (No Small-Text Wall!) */}
          <motion.p
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.42, delay: 0.24 }}
            className="mt-7 max-w-[26em] border-l-[6px] border-[var(--ink)] bg-[var(--surface)]/92 px-4 py-3 text-[clamp(18px,1.8vw,25px)] font-extrabold leading-snug text-[var(--ink)] shadow-[4px_4px_0_rgba(18,18,21,0.1)]"
          >
            十篇“实测”刷屏，背后可能只有一次测试。
            <span className="mt-1 block text-[0.82em] font-bold text-[var(--muted)]">
              一键还原<mark className="mx-1 bg-[#ffe500] px-1.5 py-0.5 font-black text-[#121215]">原始出处</mark>，逐句核对关键读数。
            </span>
          </motion.p>

          {/* Instant Action CTA Row — Judges Know Exactly What To Click */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.3 }}
            className="mt-6 flex flex-wrap items-center gap-3.5"
          >
            <button
              type="button"
              onClick={onOpenLead}
              className="zine-btn inline-flex min-h-[52px] items-center gap-2 bg-[var(--accent)] px-6 text-base font-black text-white hover:bg-[#121215] hover:text-[#ffe500]"
            >
              <Play className="h-4.5 w-4.5 fill-current" />
              立即看案例
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onStartTour}
              className="zine-btn inline-flex min-h-[52px] items-center gap-2 bg-[var(--surface)] px-5 text-base font-black text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]"
            >
              <Compass className="h-4.5 w-4.5 text-[var(--accent)]" />
              聚光灯导览
            </button>
          </motion.div>
        </div>

        {/* Right Interactive Column */}
        <div className="grid min-w-0 gap-5">
          {/* Featured Lead Case Card */}
          <motion.button
            id="open-lead"
            type="button"
            onClick={onOpenLead}
            initial={{ opacity: 0, y: 20, rotate: -1.4 }}
            animate={{ opacity: 1, y: 0, rotate: -1 }}
            whileHover={{ y: -4, x: -3, rotate: 0, boxShadow: '10px 10px 0 var(--shadow-ink)' }}
            whileTap={{ y: 2, x: 2, boxShadow: '3px 3px 0 var(--shadow-ink)' }}
            transition={{ duration: 0.24 }}
            className="group relative grid w-full grid-cols-[minmax(96px,0.82fr)_minmax(0,1.18fr)] items-center gap-4 border-[3px] border-[var(--ink)] bg-[var(--surface)] p-4 text-left text-[var(--ink)] shadow-[7px_7px_0_var(--shadow-ink)] sm:gap-6 sm:p-5"
          >
            <div
              data-cover={coverKey}
              className="case-sleeve washi-tape relative aspect-square w-full border-[2.5px] border-[var(--ink)] transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <div className="grid min-w-0 justify-items-start gap-3">
              <span className="inline-flex items-center gap-1.5 bg-[var(--ink)] px-2.5 py-0.5 font-mono text-xs font-extrabold tracking-widest text-[#ffe500]">
                <Sparkles className="h-3.5 w-3.5" />
                本期案例
              </span>
              <strong className="text-[clamp(19px,1.9vw,28px)] font-black leading-[1.18] tracking-tight text-balance">
                {leadCase.title}
              </strong>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 border-2 border-[var(--ink)] bg-[#ffe500] px-3.5 py-1.5 text-sm font-black text-[#121215] shadow-[3px_3px_0_var(--shadow-ink)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-white">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  拆解这个案例
                </span>
                <span className="whitespace-nowrap font-mono text-sm font-black text-[var(--accent)]">
                  {counts.totalDocs} 篇 → {counts.sources} 源
                </span>
              </div>
            </div>
          </motion.button>

          {/* Clean Topic Search Card */}
          <motion.div
            id="topic-search"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.14 }}
            className="border-[3px] border-[var(--ink)] bg-[#ffe500] p-5 text-[#121215] shadow-[6px_6px_0_var(--shadow-ink)]"
          >
            <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)_auto]">
              <label
                htmlFor="quick-query"
                className="col-span-2 mb-2.5 flex items-center justify-between gap-2 text-base font-black"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 bg-[#121215]" />
                  搜一个你想核实的话题
                </span>
                <span className="font-mono text-xs font-extrabold opacity-75">
                  已收录 {libraryCount} 篇
                </span>
              </label>

              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#6e6a60]" />
                <input
                  id="quick-query"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  minLength={2}
                  maxLength={120}
                  required
                  autoComplete="off"
                  placeholder="输入产品、实验或争议说法（如 5060 Ti）"
                  className="min-h-[48px] w-full border-[2.5px] border-r-0 border-[#121215] bg-white py-2.5 pl-10 pr-3 text-base font-semibold text-[#121215] placeholder:text-[#787469] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#1b3bff]"
                />
              </div>

              <button
                type="submit"
                disabled={isSearching}
                className="inline-flex min-h-[48px] items-center gap-1.5 whitespace-nowrap border-[2.5px] border-[#121215] bg-[#121215] px-5 text-sm font-black text-white transition-colors hover:bg-[#1b3bff] disabled:opacity-70"
              >
                {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                搜索{searchProvider}
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-extrabold">
              <span className="opacity-80">热搜：</span>
              {EXAMPLES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setQuery(item);
                    onSearchLocal(item);
                  }}
                  className="border-2 border-[#121215] bg-[#fffdf8] px-3 py-1 text-xs font-black text-[#121215] shadow-[2px_2px_0_#121215] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#121215] hover:text-[#ffe500]"
                >
                  {item}
                </button>
              ))}
            </div>

            {searchStatus && (
              <p
                role="status"
                className="mt-3 border-2 border-[#121215] bg-[#fffdf8] px-3.5 py-2 text-sm font-bold text-[#121215]"
              >
                {searchStatus}
              </p>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
