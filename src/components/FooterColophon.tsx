import React from 'react';
import { ArrowUp, ExternalLink } from 'lucide-react';

export const FooterColophon: React.FC = () => {
  return (
    <footer
      className="border-t-4 border-[#121215] bg-[#0b0c10] py-10 text-[#f6f3ea] md:py-14"
      style={{
        backgroundImage:
          'linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
    >
      <div className="mx-auto max-w-[1320px] px-5 md:px-10">
        <strong
          className="mb-8 block font-black leading-none tracking-[-0.02em] select-none"
          style={{
            fontSize: 'clamp(42px, 11vw, 156px)',
            color: 'transparent',
            WebkitTextStroke: 'clamp(1.2px, 0.17vw, 2.5px) rgba(246, 243, 234, 0.88)',
          }}
        >
          知乎案例溯源
        </strong>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-4 font-mono text-xs sm:text-[13px]">
          <span className="text-white/75">
            知乎黑客松 S3 参赛作品 · TypeScript + React + Tailwind + Framer Motion · 非知乎官方产品
          </span>

          <nav aria-label="页脚导航" className="flex flex-wrap gap-2">
            <a
              href="#main"
              className="inline-flex min-h-[34px] items-center gap-1 border-2 border-[#ffe500] px-3 py-1 font-extrabold text-[#ffe500] no-underline transition-colors hover:bg-[#ffe500] hover:text-[#121215]"
            >
              回到首页
              <ArrowUp className="h-3.5 w-3.5" />
            </a>
            <a
              href="https://zcnofdpgpxud.feishuapp.com/app/app_17exzr8eka4/#006"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 border-2 border-white/70 px-3 py-1 font-extrabold text-white no-underline transition-colors hover:border-[#ffe500] hover:bg-[#ffe500] hover:text-[#121215]"
            >
              设计图鉴 006
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="./docs/interface-licenses.txt"
              className="inline-flex min-h-[34px] items-center border-2 border-white/70 px-3 py-1 font-extrabold text-white no-underline transition-colors hover:border-[#ffe500] hover:bg-[#ffe500] hover:text-[#121215]"
            >
              界面源码许可
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
};
