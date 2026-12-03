import React, { useEffect, useMemo, useState } from 'react';
import type { TraceCase, TraceDoc, WorkbenchData } from './types';
import {
  getLocalTrace,
  loadWorkbench,
  searchRemoteTopic,
} from './lib/engines';
import { Navbar } from './components/Navbar';
import { HeroCover } from './components/HeroCover';
import { PrintStrips } from './components/PrintStrips';
import { HowItWorks } from './components/HowItWorks';
import { EditionsShelf } from './components/EditionsShelf';
import { ProofWorkbench } from './components/ProofWorkbench';
import { WorkspaceExplorer } from './components/WorkspaceExplorer';
import { EvaluationLab } from './components/EvaluationLab';
import { ImportDialog } from './components/ImportDialog';
import { TourOverlay, type TourStep } from './components/TourOverlay';
import { FooterColophon } from './components/FooterColophon';

const TOUR_STEPS: TourStep[] = [
  {
    id: 'lead',
    target: 'open-lead',
    badge: 'STEP 01 · 打开案例',
    title: '6 篇“实测”，到底谁是真源头？',
    text: '点开本期示例，看系统如何把满屏转述归回最初的那次测试。',
    actionLabel: '看对照单',
  },
  {
    id: 'proof',
    target: 'first-proof',
    badge: 'STEP 02 · 双页摊开对照',
    title: '左看转述，右看原文出处',
    text: '关键数字与前提条件自动标亮，转述有没有断章取义一目了然。',
    actionLabel: '演示核对读数',
  },
  {
    id: 'claim',
    target: 'claim-panel-box',
    badge: 'STEP 03 · 逐句核对读数',
    title: '逐句核对读数，当场给判词',
    text: '已自动为你核对第一句！点「一键全篇体检」可一次扫完所有数据。',
    actionLabel: '下一步',
  },
  {
    id: 'search',
    target: 'topic-search',
    badge: 'STEP 04 · 查你自己的话题',
    title: '搜你关心的热点，或贴两篇直接验',
    text: '在搜索框输入任意话题，或点右上角「＋ 贴两篇对照」亲自试试。',
    actionLabel: '开始探索',
  },
];

function pickDefaultDocId(c: TraceCase): string {
  const citingEdge = c.edges.find((e) => e.from && e.to);
  if (citingEdge) return citingEdge.from;
  return c.documents[0]?.id || '';
}

export const App: React.FC = () => {
  const [data, setData] = useState<WorkbenchData | null>(null);
  const [cases, setCases] = useState<TraceCase[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string>('');
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [searchStatus, setSearchStatus] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [referenceDoc, setReferenceDoc] = useState<TraceDoc | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [forceOpenClaim, setForceOpenClaim] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    loadWorkbench().then((wb) => {
      setData(wb);
      setCases(wb.cases);
      if (wb.cases.length > 0) {
        const first = wb.cases[0];
        setActiveCaseId(first.id);
        setSelectedDocId(pickDefaultDocId(first));
      }
    });
  }, []);

  const activeCase = useMemo(
    () => cases.find((c) => c.id === activeCaseId) || cases[0] || null,
    [cases, activeCaseId]
  );

  const libraryDocs = useMemo(() => {
    if (!data) return [];
    const merged = [...(data.library || [])];
    const seen = new Set(merged.map((d) => d.url));
    cases.forEach((c) =>
      c.documents.forEach((d) => {
        if (!seen.has(d.url)) {
          seen.add(d.url);
          merged.push(d);
        }
      })
    );
    return merged;
  }, [data, cases]);

  const selectCase = (id: string, scrollToProof = true) => {
    const found = cases.find((c) => c.id === id);
    if (!found) return;
    setActiveCaseId(found.id);
    setSelectedDocId(pickDefaultDocId(found));
    if (scrollToProof) {
      requestAnimationFrame(() => {
        document.getElementById('hero-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleSearchLocal = (query: string) => {
    setSearchStatus('');
    const trace = getLocalTrace();
    const documents = trace.search(query, libraryDocs);
    if (!documents.length) {
      setSearchStatus(`本地资料库中未找到与「${query}」相关的材料。`);
      return;
    }
    const newCase: TraceCase = {
      ...trace.analyze(query, documents),
      id: `local-${Date.now()}`,
      title: `本地检索：${query}`,
      provider: '本地资料库',
    };
    setCases((prev) => [newCase, ...prev.filter((c) => !c.id.startsWith('local-'))]);
    setActiveCaseId(newCase.id);
    setSelectedDocId(pickDefaultDocId(newCase));
    setSearchStatus(`在本地资料库找到 ${newCase.documents.length} 篇相关材料。`);
    requestAnimationFrame(() => {
      document.getElementById('hero-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleSearchRemote = async (query: string) => {
    setIsSearching(true);
    setSearchStatus('正在搜索并归组来源…');
    try {
      const res = await searchRemoteTopic(query);
      if (res.case && res.case.documents.length > 0) {
        const remoteCase: TraceCase = {
          ...res.case,
          id: `remote-${Date.now()}`,
          provider: res.provider || data?.searchProvider || '在线搜索',
        };
        setCases((prev) => [remoteCase, ...prev.filter((c) => !c.id.startsWith('remote-'))]);
        setActiveCaseId(remoteCase.id);
        setSelectedDocId(pickDefaultDocId(remoteCase));
        setSearchStatus(`搜索完成：共 ${remoteCase.documents.length} 篇文章。`);
        requestAnimationFrame(() => {
          document.getElementById('hero-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } else {
        handleSearchLocal(query);
      }
    } catch {
      handleSearchLocal(query);
    } finally {
      setIsSearching(false);
    }
  };

  const handleCaseCreated = (newCase: TraceCase) => {
    setCases((prev) => {
      const exists = prev.some((c) => c.id === newCase.id);
      if (exists) return prev.map((c) => (c.id === newCase.id ? newCase : c));
      return [newCase, ...prev];
    });
    setActiveCaseId(newCase.id);
    setSelectedDocId(pickDefaultDocId(newCase));
    requestAnimationFrame(() => {
      document.getElementById('hero-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleExportLibrary = () => {
    const blob = new Blob([JSON.stringify({ documents: libraryDocs }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zhihu-case-trace-library.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const goToTourStep = (nextIdx: number) => {
    if (nextIdx >= TOUR_STEPS.length) {
      setTourStep(null);
      return;
    }
    if (nextIdx === 2) {
      // Auto-expand claim panel and run first sentence verification live!
      setForceOpenClaim((n) => n + 1);
    }
    setTourStep(nextIdx);
  };

  const handleStepCardAction = (stepIdx: number) => {
    if (stepIdx === 0) {
      document.getElementById('editions')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (stepIdx === 1) {
      document.getElementById('hero-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setForceOpenClaim((n) => n + 1);
      requestAnimationFrame(() => {
        document.getElementById('claim-panel-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  };

  if (!data || !activeCase) {
    return (
      <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-[var(--ink)]">
        <div className="zine-card px-6 py-4 font-mono text-sm font-black">
          正在加载知乎案例溯源工作台…
        </div>
      </div>
    );
  }

  const featuredCases = data.cases;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <Navbar
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onStartTour={() => goToTourStep(0)}
        onOpenImport={() => {
          setReferenceDoc(null);
          setImportOpen(true);
        }}
      />

      <div className="print-ruler" aria-hidden="true" />

      <main id="main">
        <HeroCover
          leadCase={featuredCases[0] || activeCase}
          libraryCount={libraryDocs.length}
          searchProvider={data.searchProvider || '本地'}
          searchStatus={searchStatus}
          isSearching={isSearching}
          onOpenLead={() => selectCase((featuredCases[0] || activeCase).id, true)}
          onStartTour={() => goToTourStep(0)}
          onSearchRemote={handleSearchRemote}
          onSearchLocal={handleSearchLocal}
        />

        <PrintStrips cases={featuredCases} />

        <HowItWorks
          evaluation={data.evaluation}
          onStepAction={handleStepCardAction}
        />

        <EditionsShelf
          cases={featuredCases}
          activeCaseId={activeCase.id}
          onSelectCase={(id) => selectCase(id, true)}
        />

        <ProofWorkbench
          activeCase={activeCase}
          selectedDocId={selectedDocId}
          onSelectDoc={setSelectedDocId}
          onOpenImportForDoc={(doc) => {
            setReferenceDoc(doc);
            setImportOpen(true);
          }}
          onJumpToWorkspace={() => {
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          }}
          forceOpenClaim={forceOpenClaim}
        />

        <WorkspaceExplorer
          cases={cases}
          activeCase={activeCase}
          selectedDocId={selectedDocId}
          onSelectCase={(id) => selectCase(id, false)}
          onSelectDoc={setSelectedDocId}
        />

        <EvaluationLab evaluation={data.evaluation} />
      </main>

      <FooterColophon />

      <ImportDialog
        open={importOpen}
        referenceDoc={referenceDoc}
        activeCase={activeCase}
        onClose={() => setImportOpen(false)}
        onCaseCreated={handleCaseCreated}
        onExportLibrary={handleExportLibrary}
      />

      <TourOverlay
        steps={TOUR_STEPS}
        stepIndex={tourStep}
        onPrev={() => tourStep !== null && tourStep > 0 && goToTourStep(tourStep - 1)}
        onNext={() => tourStep !== null && goToTourStep(tourStep + 1)}
        onClose={() => setTourStep(null)}
      />
    </div>
  );
};

export default App;
