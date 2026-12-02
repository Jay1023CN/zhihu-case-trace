import React from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun, Plus, Compass, BookOpen, BarChart3 } from 'lucide-react';

interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onStartTour: () => void;
  onOpenImport: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  theme,
  onToggleTheme,
  onStartTour,
  onOpenImport,
}) => {
  return (
    <header className="sticky top-0 z-50 border-b-2 border-[#121215] bg-[#121215]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex min-h-[60px] max-w-[1320px] items-center justify-between gap-3 px-5 md:px-10">
        <a
          href="#main"
          className="group inline-flex items-center gap-2.5 text-[15px] font-black tracking-tight text-white no-underline"
        >
          <motion.span
            whileHover={{ rotate: 0, scale: 1.08 }}
            className="inline-grid h-8 w-8 -rotate-6 place-items-center border-2 border-[#121215] bg-[#ffe500] text-lg font-black text-[#121215] shadow-[2px_2px_0_rgba(255,255,255,0.28)] transition-colors group-hover:bg-[#ff3898] group-hover:text-white"
          >
            知
          </motion.span>
          <span className="flex items-center gap-2">
            知乎案例溯源
            <span className="hidden rounded-none border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#ffe500] sm:inline-block">
              S3
            </span>
          </span>
        </a>

        <nav aria-label="页面导航" className="flex items-center gap-2 sm:gap-5">
          <a
            href="#editions"
            className="group relative inline-flex min-h-[40px] items-center gap-1.5 px-1 text-sm font-bold text-white/85 no-underline transition-colors hover:text-white"
          >
            <BookOpen className="hidden h-3.5 w-3.5 opacity-70 sm:block" />
            案例库
            <span className="absolute inset-x-0 bottom-1.5 h-[2px] origin-left scale-x-0 bg-[#ffe500] transition-transform duration-200 group-hover:scale-x-100" />
          </a>

          <a
            href="#evaluation"
            className="group relative inline-flex min-h-[40px] items-center gap-1.5 px-1 text-sm font-bold text-white/85 no-underline transition-colors hover:text-white"
          >
            <BarChart3 className="hidden h-3.5 w-3.5 opacity-70 sm:block" />
            评测
            <span className="absolute inset-x-0 bottom-1.5 h-[2px] origin-left scale-x-0 bg-[#ffe500] transition-transform duration-200 group-hover:scale-x-100" />
          </a>

          <button
            type="button"
            onClick={onStartTour}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/40 bg-white/10 px-3 py-1 text-xs font-bold text-white transition-all hover:-translate-y-0.5 hover:border-[#ffe500] hover:bg-[#ffe500] hover:text-[#121215] sm:text-[13px]"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">30秒导览</span>
            <span className="sm:hidden">导览</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? '切换暗房夜间模式' : '切换纸本明亮模式'}
            title={theme === 'light' ? '切换暗房模式' : '切换纸本模式'}
            className="inline-grid h-9 w-9 place-items-center rounded-full border border-white/30 bg-white/10 text-white transition-all hover:border-[#ffe500] hover:text-[#ffe500]"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex min-h-[36px] items-center gap-1 border-2 border-[#ffe500] bg-[#ffe500] px-3 py-1 text-xs font-black text-[#121215] shadow-[2px_2px_0_rgba(255,255,255,0.28)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-[#ff3898] hover:bg-[#ff3898] hover:text-white hover:shadow-[3px_3px_0_rgba(255,255,255,0.35)] sm:px-3.5 sm:text-[13.5px]"
          >
            <Plus className="h-4 w-4 stroke-[2.8]" />
            <span>贴两篇对照</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
