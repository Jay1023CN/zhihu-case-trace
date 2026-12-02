import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Sparkles, X, Check } from 'lucide-react';

export interface TourStep {
  id: string;
  target: string;
  badge: string;
  title: string;
  text: string;
  actionLabel: string;
}

interface TourOverlayProps {
  steps: TourStep[];
  stepIndex: number | null;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const TourOverlay: React.FC<TourOverlayProps> = ({
  steps,
  stepIndex,
  onPrev,
  onNext,
  onClose,
}) => {
  const step = stepIndex !== null ? steps[stepIndex] : null;
  const [rect, setRect] = useState<Rect | null>(null);

  const measure = useCallback(() => {
    if (!step) {
      setRect(null);
      return;
    }
    const el = document.getElementById(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 10;
    setRect({
      top: Math.max(8, r.top - pad),
      left: Math.max(8, r.left - pad),
      width: Math.min(window.innerWidth - 16, r.width + pad * 2),
      height: Math.min(window.innerHeight - 16, r.height + pad * 2),
    });
  }, [step]);

  // Auto-scroll target into view and keep spotlight synced
  useEffect(() => {
    if (!step) {
      setRect(null);
      return;
    }
    const el = document.getElementById(step.target);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 420);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [step, measure]);

  // Keyboard navigation: Right/Enter = Next, Left = Prev, Esc = Close
  useEffect(() => {
    if (stepIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepIndex, onNext, onPrev, onClose]);

  const progress = stepIndex !== null ? ((stepIndex + 1) / steps.length) * 100 : 0;
  const isLast = stepIndex !== null && stepIndex === steps.length - 1;

  return (
    <AnimatePresence>
      {step && stepIndex !== null && (
        <>
          {/* Clickable subtle backdrop + Spotlight Cutout */}
          <motion.div
            key="tour-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] pointer-events-auto"
            style={{
              background: rect ? 'transparent' : 'rgba(10, 12, 18, 0.6)',
            }}
          />

          {/* Glowing Spotlight Frame with dark outer shadow mask */}
          {rect && (
            <motion.div
              key="tour-spotlight"
              initial={false}
              animate={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="pointer-events-none fixed z-[65] border-[3px] border-[#ffe500]"
              style={{
                boxShadow:
                  '0 0 0 9999px rgba(10, 12, 18, 0.62), 0 0 0 6px rgba(27, 59, 255, 0.55), 0 0 36px rgba(255, 229, 0, 0.35)',
              }}
            />
          )}

          {/* Sleek Floating Interactive Coachmark Card */}
          <motion.div
            key="tour-card"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="fixed bottom-6 left-1/2 z-[70] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 border-[3px] border-[#ffe500] bg-[#121215]/96 text-white shadow-[8px_8px_0_var(--accent),0_20px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          >
            {/* Top Animated Progress Bar */}
            <div className="h-1.5 w-full bg-white/15">
              <motion.div
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                className="h-full bg-gradient-to-r from-[#ffe500] via-[#ff3898] to-[#5570ff]"
              />
            </div>

            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 bg-[#ffe500] px-2.5 py-0.5 font-mono text-xs font-black text-[#121215]">
                    <Sparkles className="h-3 w-3" />
                    {stepIndex + 1} / {steps.length}
                  </span>
                  <span className="font-mono text-xs font-bold tracking-wider text-[#ffe500]/90">
                    {step.badge}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="退出引导"
                  className="inline-grid h-7 w-7 place-items-center text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <h3 className="mt-2.5 text-lg font-black tracking-tight text-white sm:text-xl">
                {step.title}
              </h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-white/85">
                {step.text}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3.5">
                <span className="hidden font-mono text-[11px] text-white/50 sm:inline">
                  快捷键：← / → 切换 · Esc 退出
                </span>

                <div className="ml-auto flex items-center gap-2">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={onPrev}
                      className="inline-flex min-h-[38px] items-center gap-1 border border-white/30 px-3 text-sm font-bold text-white/90 transition-colors hover:border-white hover:bg-white/10"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      上一步
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onNext}
                    className="inline-flex min-h-[38px] items-center gap-1.5 border-2 border-[#ffe500] bg-[#ffe500] px-5 text-sm font-black text-[#121215] shadow-[3px_3px_0_var(--accent)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-white hover:border-white focus:outline-none"
                  >
                    {step.actionLabel}
                    {isLast ? <Check className="h-4 w-4 stroke-[2.8]" /> : <ArrowRight className="h-4 w-4 stroke-[2.5]" />}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
