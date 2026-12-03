import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Download, Upload, FileText } from 'lucide-react';
import type { TraceCase, TraceDoc } from '../types';
import { analyzeRemoteCase, getLocalTrace, getPasteImport } from '../lib/engines';

interface ImportDialogProps {
  open: boolean;
  referenceDoc?: TraceDoc | null;
  activeCase?: TraceCase | null;
  onClose: () => void;
  onCaseCreated: (newCase: TraceCase) => void;
  onExportLibrary: () => void;
}

const SAMPLE_FIRST = `https://zhuanlan.zhihu.com/p/1895497074475753746
我花 2800 元买了 5060 Ti 16GB，用 Ollama 本地跑 Qwen2.5-Coder 32B，有部分层放进系统内存，生成速度降到每秒几个词。`;

const SAMPLE_SECOND = `https://post.smzdm.com/p/ax2025demo/
报道称 5060 Ti 16GB 本地运行 Qwen 32B 时因为显存不够会切到系统内存，速度只剩每秒几个词。参考来源：https://zhuanlan.zhihu.com/p/1895497074475753746`;

export const ImportDialog: React.FC<ImportDialogProps> = ({
  open,
  referenceDoc,
  activeCase,
  onClose,
  onCaseCreated,
  onExportLibrary,
}) => {
  const [firstText, setFirstText] = useState('');
  const [secondText, setSecondText] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAnalyzePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    setBusy(true);
    try {
      const parser = getPasteImport();
      if (referenceDoc && activeCase) {
        const parsed = parser.parse(firstText);
        const doc: TraceDoc = {
          id: `manual-${Date.now()}`,
          title: parsed.title,
          url: parsed.url,
          summary: parsed.summary,
          kind: parsed.kind,
        };
        const attached = getLocalTrace().attachSource(activeCase, referenceDoc.id, doc);
        onCaseCreated(attached.result);
        setFirstText('');
        onClose();
        return;
      }

      const d1 = parser.parse(firstText);
      const d2 = parser.parse(secondText);
      const docs: TraceDoc[] = [
        { id: `p1-${Date.now()}`, ...d1 },
        { id: `p2-${Date.now() + 1}`, ...d2 },
      ];
      const result = await analyzeRemoteCase({
        title: `自定义对照：${d1.title.slice(0, 24)}`,
        documents: docs,
      });
      onCaseCreated({ ...result, provider: '本地粘贴对照' });
      setFirstText('');
      setSecondText('');
      onClose();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : '解析失败，请检查网址与摘录格式。');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('');
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const docs: TraceDoc[] = Array.isArray(parsed) ? parsed : parsed?.documents;
      if (!Array.isArray(docs) || !docs.length) throw new Error('JSON 中未找到有效的 documents 数组。');
      const result = await analyzeRemoteCase({
        title: parsed.title || `JSON 导入：${file.name}`,
        documents: docs,
      });
      onCaseCreated({ ...result, provider: 'JSON 导入' });
      onClose();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'JSON 文件解析失败。');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0e0f14]/70 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-dialog-title"
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-[820px] overflow-y-auto border-[3px] border-[var(--ink)] bg-[var(--surface)] text-[var(--ink)] shadow-[9px_9px_0_var(--shadow-ink)]"
          >
            {/* Pink Header */}
            <div className="flex items-center justify-between border-b-[3px] border-[var(--ink)] bg-[#ff3898] px-5 py-4 text-[#121215]">
              <h3 id="import-dialog-title" className="flex items-center gap-2 text-2xl font-black tracking-tight">
                <FileText className="h-6 w-6" />
                {referenceDoc ? '补充原始出处' : '粘贴两篇文章对照溯源'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭弹窗"
                className="zine-btn inline-grid h-9 w-9 place-items-center bg-white text-[#121215] hover:bg-[#ffe500]"
              >
                <X className="h-4.5 w-4.5 stroke-[2.5]" />
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {referenceDoc && (
                <div className="border-2 border-[var(--ink)] bg-[#ffe500] px-3 py-2 text-sm font-extrabold text-[#121215]">
                  正在为「{referenceDoc.title}」补充出处文章
                </div>
              )}

              <p className="text-sm text-[var(--muted)]">
                每篇第一行放完整 HTTPS 文章网址，下一行贴原文摘录（保留摘录中的引用链接可自动识别方向）。
              </p>

              <form onSubmit={handleAnalyzePair} className="space-y-4">
                <div
                  className={`grid grid-cols-1 gap-4 ${
                    referenceDoc ? '' : 'md:grid-cols-2'
                  }`}
                >
                  <label className="grid gap-1.5 text-sm font-extrabold">
                    <span>{referenceDoc ? '出处文章（网址 + 摘录）' : '第一篇材料'}</span>
                    <textarea
                      required
                      rows={5}
                      value={firstText}
                      onChange={(e) => setFirstText(e.target.value)}
                      placeholder={'https://...\n原文摘录...'}
                      className="w-full border-2 border-[var(--ink)] bg-[var(--bg)] p-3 font-normal text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:shadow-[3px_3px_0_var(--accent)]"
                    />
                  </label>

                  {!referenceDoc && (
                    <label className="grid gap-1.5 text-sm font-extrabold">
                      <span>第二篇材料</span>
                      <textarea
                        required
                        rows={5}
                        value={secondText}
                        onChange={(e) => setSecondText(e.target.value)}
                        placeholder={'https://...\n原文摘录...'}
                        className="w-full border-2 border-[var(--ink)] bg-[var(--bg)] p-3 font-normal text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:shadow-[3px_3px_0_var(--accent)]"
                      />
                    </label>
                  )}
                </div>

                {status && (
                  <p
                    role="status"
                    className="border-2 border-[var(--ink)] bg-[var(--pink-soft)] px-3 py-2 text-sm font-bold text-[#121215]"
                  >
                    {status}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="zine-btn inline-flex min-h-[44px] items-center gap-1.5 bg-[var(--accent)] px-5 text-sm font-black text-white hover:bg-[#121215] hover:text-[#ffe500]"
                  >
                    <Sparkles className="h-4 w-4" />
                    {busy ? '分析中…' : referenceDoc ? '关联该出处' : '开始分析两篇材料'}
                  </button>

                  {!referenceDoc && (
                    <button
                      type="button"
                      onClick={() => {
                        setFirstText(SAMPLE_FIRST);
                        setSecondText(SAMPLE_SECOND);
                        setStatus('');
                      }}
                      className="zine-btn inline-flex min-h-[44px] items-center gap-1.5 bg-[#ffe500] px-4 text-sm font-black text-[#121215]"
                    >
                      填入两篇示例
                    </button>
                  )}
                </div>
              </form>

              {/* JSON Exchange */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-[var(--line-strong)] pt-4">
                <label className="zine-btn inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 bg-[var(--surface)] px-3.5 text-xs font-extrabold text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]">
                  <Upload className="h-3.5 w-3.5" />
                  导入 JSON 案例文件
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={onExportLibrary}
                  className="zine-btn inline-flex min-h-[38px] items-center gap-1.5 bg-[var(--surface)] px-3.5 text-xs font-extrabold text-[var(--ink)] hover:bg-[#ffe500] hover:text-[#121215]"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载本地资料 JSON
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
