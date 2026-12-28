import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { BookSubViewMode, BookView } from './components/BookView';
import { ButcherCounterView } from './components/ButcherCounterView';
import { ButcherListView } from './components/ButcherListView';
import { CatalogView } from './components/CatalogView';
import { CodePullBar } from './components/CodePullBar';
import { CompletedStoresView, WorkExportFormat } from './components/CompletedStoresView';
import { CriticalAlertsPanelModal } from './components/CriticalAlertsPanelModal';
import { DoorLabelsView } from './components/DoorLabelsView';
import { IslandsView } from './components/IslandsView';
import {
  BoardFramesStudioModal,
  StudioPrintTarget,
} from './components/BoardFramesStudioModal';
import { MemoryCardModal } from './components/MemoryCardModal';
import {
  AddStoreModal,
  BoardSummaryModal,
  CellEditModal,
  ColEditModal,
  ConfirmModal,
  RowRenameModal,
} from './components/Modals';
import { OrderOfService } from './components/OrderOfService';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlanogramSlide } from './components/PlanogramSlide';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TechnicalMirrorView } from './components/TechnicalMirrorView';
import { TopSummaryBar } from './components/TopSummaryBar';
import {
  createBoardExtraFrame,
  createDefaultBoardFramesForKey,
  DEF_BOARDS,
  DEFAULT_BOARD_SECTION_VISIBILITY,
  detectTrayByName,
  FORMATS,
} from './data/adonaiData';
import { useAdonaiWorkspace } from './hooks/useAdonaiWorkspace';
import {
  BoardExtraFrame,
  BoardKey,
  BoardSectionVisibility,
  BookExtraPhoto,
  CellTuple,
  ColDef,
  CutSheetItem,
  EpsonPaperKey,
  FormatKey,
  IslandItem,
  IslandZoneKey,
  MosaicSheetsCount,
  PhotoState,
  SectionKey,
  StoreState,
} from './types';
import { buildEightDoorBifeiraBoard } from './utils/bifeiraGovernance';
import { normalizeButcherCounter } from './utils/butcherCounter';
import { ChainStageKey, evaluateFullChainAlignment } from './utils/chainAlignment';
import { buildCutSheetFromCatalogItem } from './utils/cutSheets';
import {
  addIsland,
  addIslandItem,
  changeIslandBays,
  createDefaultIslands,
  duplicateIsland,
  moveIsland,
  moveIslandItem,
  removeIsland,
  removeIslandItem,
  updateIsland,
  updateIslandItem,
} from './utils/islands';
import {
  addBoardColumns,
  addBoardRows,
  clampBatchCount,
  cloneBoard,
  deleteBoardColumnAt,
  deleteBoardRowAt,
  duplicateBoardColumn,
  duplicateBoardRow,
  fillBoardColumn,
  insertBoardColumnsAt,
  insertBoardRowsAt,
  moveBoardColumn,
  moveBoardRow,
  removeBoardColumns,
  removeBoardRows,
  syncBifeiraFromPranchaB,
  syncPranchaBFromBifeira,
  updateBoardCell,
  updateBoardCol,
  updateBoardRow,
} from './utils/boardEditor';
import { buildSyncedSummaryInfo } from './utils/boardSummarySync';
import {
  compressImageFile,
} from './utils/photoUtils';
import {
  EPSON_PAPER_SPECS,
  getMosaicLayout,
  getPageSpec,
  normalizeMosaicSheets,
} from './utils/printHelpers';
import {
  exportCurrentViewToPdf,
  triggerNativePrintWithFallback,
} from './utils/printPdf';
import {
  buildGeneratedOSTasks,
  evaluatePranchaBAlignment,
  resolveActiveBoardKeyForOsSource,
  updateTaskInOsList,
} from './utils/osAlignment';
import { normalizeDoorLabelsConfig } from './utils/doorLabels';
import {
  collectActiveBoardsCriticalAlerts,
  evaluateBoardCellAlerts,
  isCriticalStockQuantity,
} from './utils/realtimeAlerts';
import { computeStudioSummary, isCellOccupied } from './utils/summaryMetrics';
import { getSectionTransitionMeta } from './utils/sectionTransition';
import { normalizeStoreState } from './utils/storeNormalize';
import { mergeCompletedSnapshotMedia } from './utils/completedStores';
import { isValidStoreId } from './utils/storageKeys';
import {
  exportStoreDossierToPdf,
  exportWorkToExcel,
  exportWorkToPptx,
  WorkExportTarget,
} from './utils/workExports';

function computeScreenScale(format: FormatKey): number {
  if (typeof window === 'undefined') return 1;
  const cfg = FORMATS[format];
  const viewportW = document.documentElement.clientWidth || window.innerWidth || cfg.w;
  const raw = Math.min(1, Math.max(0.18, (viewportW - 24) / cfg.w));
  return Math.round(raw * 10000) / 10000;
}

function syncPageStyle(
  section: SectionKey,
  format: FormatKey,
  mosaicSheets: MosaicSheetsCount = 4,
  mosaicPaper: EpsonPaperKey = 'a4',
  portraitPaper: EpsonPaperKey = 'a4'
): void {
  let styleEl = document.getElementById('dynamic-page-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamic-page-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = getPageSpec(
    section,
    format,
    mosaicSheets,
    'auto',
    mosaicPaper,
    portraitPaper
  ).pageCss;
}

export default function App() {
  const {
    stores,
    currentStore,
    storeState,
    storeStateRef,
    catalog,
    completedRecords,
    completedStoreIds,
    isCurrentStoreCompleted,
    crestSrc,
    saveLabel,
    toastMsg,
    firebaseUser,
    authReady,
    authBusy,
    cloudStatus,
    checkpoints,
    memoryCardStats,
    memoryCardDiagnostics,
    storeCardSummaries,
    showToast,
    loadBestLocalStore,
    updateStoreState,
    mutateBoard: mutateWorkspaceBoard,
    undo,
    redo,
    syncAllStoreViews,
    canUndo,
    canRedo,
    undoCount,
    redoCount,
    lastUndoLabel,
    lastRedoLabel,
    persistStore,
    flushPendingPersist,
    changeStore,
    concludeCurrentStore,
    reopenCurrentStore,
    openCompletedStoreLayout,
    removeCompletedRecord,
    addCustomCatalogItem,
    addCustomStore,
    updateCrest,
    signInWithGoogle,
    signOutGoogle,
    forceCloudSyncNow,
    createRestorePoint,
    restoreFromCheckpoint,
    deleteRestorePoint,
    exportMemoryCardFile,
    importMemoryCardBackup,
    refreshMemoryCardDiagnostics,
    setMemoryCardActive,
  } = useAdonaiWorkspace();

  const [currentSection, setCurrentSection] = useState<SectionKey>('pb');
  const [lastBoardSection, setLastBoardSection] = useState<BoardKey>('pb');
  const [currentFormat, setCurrentFormat] = useState<FormatKey>('a4');
  const [mosaicSheets, setMosaicSheets] = useState<MosaicSheetsCount>(4);
  const [mosaicPaper, setMosaicPaper] = useState<EpsonPaperKey>('a4');
  const [portraitPaper, setPortraitPaper] = useState<EpsonPaperKey>('a4');
  const [mosaicPreviewOpen, setMosaicPreviewOpen] = useState<boolean>(false);
  const [framesStudioState, setFramesStudioState] = useState<{
    open: boolean;
    target: StudioPrintTarget;
  }>({ open: false, target: 'all_extras' });
  const [memoryCardOpen, setMemoryCardOpen] = useState<boolean>(false);
  const [addStoreOpen, setAddStoreOpen] = useState<boolean>(false);
  const [screenScale, setScreenScale] = useState<number>(() => computeScreenScale('a4'));
  const [planogramZoom, setPlanogramZoom] = useState<'fit' | number>('fit');
  const [printing, setPrinting] = useState<boolean>(false);
  const [pdfGenerating, setPdfGenerating] = useState<boolean>(false);
  const [exportingWorkFormat, setExportingWorkFormat] = useState<WorkExportFormat | null>(null);
  const [catalogFilterMode, setCatalogFilterMode] = useState<'all' | 'uncoded'>('all');
  const [bookSubView, setBookSubView] = useState<BookSubViewMode>('all');
  const [transitionBanner, setTransitionBanner] = useState<{
    id: number;
    section: SectionKey;
  } | null>(null);

  const [editCellPos, setEditCellPos] = useState<{ r: number; c: number } | null>(null);
  const [islandEditCtx, setIslandEditCtx] = useState<{
    mode: 'add' | 'edit';
    islandId: string;
    zone: IslandZoneKey;
    bayIndex?: number;
    item?: IslandItem;
  } | null>(null);
  const [editColIdx, setEditColIdx] = useState<number | null>(null);
  const [renameRowIdx, setRenameRowIdx] = useState<number | null>(null);
  const [summaryEditOpen, setSummaryEditOpen] = useState<boolean>(false);
  const [alertsPanelOpen, setAlertsPanelOpen] = useState<boolean>(false);
  const [boardAlertFilter, setBoardAlertFilter] = useState<'ALL' | 'CRITICAL' | 'PENDING_CODE'>('ALL');
  const [planogramBellOpen, setPlanogramBellOpen] = useState<boolean>(false);
  const [pulledCodeDraft, setPulledCodeDraft] = useState<{
    code: string;
    name: string;
    tray: string;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    secondaryLabel?: string;
    onConfirm: () => void;
    onSecondary?: () => void;
  } | null>(null);

  const transitionTimerRef = useRef<number | null>(null);
  const transitionSeqRef = useRef<number>(0);
  const resizeTimerRef = useRef<number | null>(null);
  const lastViewportWRef = useRef<number>(
    typeof window !== 'undefined'
      ? document.documentElement.clientWidth || window.innerWidth
      : 0
  );

  useEffect(() => {
    setMemoryCardActive(memoryCardOpen);
  }, [memoryCardOpen, setMemoryCardActive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          undo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (canRedo) {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, canRedo, undo, redo]);

  const updateScreenScale = useCallback(() => {
    const nextScale = computeScreenScale(currentFormat);
    setScreenScale((prev) => (Math.abs(prev - nextScale) < 0.002 ? prev : nextScale));
  }, [currentFormat]);

  useEffect(() => {
    updateScreenScale();
    const onResize = () => {
      const currentW = document.documentElement.clientWidth || window.innerWidth;
      // Ignore vertical-only viewport changes & scrollbar jitter to prevent screen flicker
      if (Math.abs(currentW - lastViewportWRef.current) < 6) return;
      lastViewportWRef.current = currentW;
      if (resizeTimerRef.current !== null) {
        window.clearTimeout(resizeTimerRef.current);
      }
      resizeTimerRef.current = window.setTimeout(() => {
        resizeTimerRef.current = null;
        updateScreenScale();
      }, 100);
    };
    window.addEventListener('orientationchange', updateScreenScale);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (resizeTimerRef.current !== null) {
        window.clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
      window.removeEventListener('orientationchange', updateScreenScale);
      window.removeEventListener('resize', onResize);
    };
  }, [updateScreenScale]);

  useEffect(() => {
    syncPageStyle(currentSection, currentFormat, mosaicSheets, mosaicPaper, portraitPaper);
  }, [currentSection, currentFormat, mosaicSheets, mosaicPaper, portraitPaper]);

  useEffect(() => {
    const onBeforePrint = () => flushSync(() => setPrinting(true));
    const onAfterPrint = () => {
      setPrinting(false);
      updateScreenScale();
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, [updateScreenScale]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const activeBoardKey: BoardKey =
    currentSection === 'islands' ||
    currentSection === 'counter' ||
    currentSection === 'os' ||
    currentSection === 'cat' ||
    currentSection === 'list' ||
    currentSection === 'tech' ||
    currentSection === 'labels' ||
    currentSection === 'book' ||
    currentSection === 'completed'
      ? lastBoardSection
      : currentSection;

  const isBoardView =
    currentSection !== 'islands' &&
    currentSection !== 'counter' &&
    currentSection !== 'os' &&
    currentSection !== 'cat' &&
    currentSection !== 'list' &&
    currentSection !== 'tech' &&
    currentSection !== 'labels' &&
    currentSection !== 'book' &&
    currentSection !== 'completed';

  const currentStoreObj = stores.find((s) => s.id === currentStore) || stores[0];
  const activeBoard = storeState.boards[activeBoardKey];
  const activeBoardLayout: BoardSectionVisibility = useMemo(
    () =>
      storeState.boardLayout?.[activeBoardKey] ?? {
        ...DEFAULT_BOARD_SECTION_VISIBILITY,
      },
    [storeState.boardLayout, activeBoardKey]
  );
  const activeExtraFrames = useMemo(
    () =>
      storeState.boardFrames?.[activeBoardKey] ??
      createDefaultBoardFramesForKey(activeBoardKey),
    [storeState.boardFrames, activeBoardKey]
  );

  const albumCutKeys = useMemo(
    () =>
      new Set(
        (storeState.cutSheets || []).map(
          (cs) => `${cs.code.trim().toUpperCase()}|${cs.name.trim().toUpperCase()}`
        )
      ),
    [storeState.cutSheets]
  );

  const studioSummary = useMemo(
    () => computeStudioSummary(catalog, storeState.boards, activeBoardKey),
    [catalog, storeState.boards, activeBoardKey]
  );
  const pbAlignment = useMemo(
    () =>
      evaluatePranchaBAlignment(
        storeState.boards.pb,
        storeState.osTasks,
        storeState.osMeta,
        storeState.osSource || 'pb',
        storeState.osChecks || {},
        storeState.bovSyncWithPb !== false
      ),
    [
      storeState.boards.pb,
      storeState.osTasks,
      storeState.osMeta,
      storeState.osSource,
      storeState.osChecks,
      storeState.bovSyncWithPb,
    ]
  );
  const chainAlignment = useMemo(
    () => evaluateFullChainAlignment(storeState, { alignment: pbAlignment }),
    [storeState, pbAlignment]
  );
  const consolidatedAlerts = useMemo(
    () =>
      collectActiveBoardsCriticalAlerts(storeState.boards, storeState.osTasks, {
        bovSyncWithPb: storeState.bovSyncWithPb !== false,
      }),
    [storeState.boards, storeState.osTasks, storeState.bovSyncWithPb]
  );
  const activeBoardAlerts = useMemo(
    () => evaluateBoardCellAlerts(activeBoard, storeState.osTasks),
    [activeBoard, storeState.osTasks]
  );

  const handleChangeStore = useCallback(
    (id: string) => {
      if (id === currentStore) return;
      changeStore(id);
      setEditCellPos(null);
      setEditColIdx(null);
      setRenameRowIdx(null);
    },
    [changeStore, currentStore]
  );

  const handleSwitchSection = useCallback(
    (sec: SectionKey) => {
      if (sec === currentSection) return;
      flushPendingPersist();
      setPlanogramBellOpen(false);
      setPulledCodeDraft(null);
      setBoardAlertFilter('ALL');
      setCurrentSection(sec);
      if (sec === 'pa' || sec === 'pb' || sec === 'bov' || sec === 'sui' || sec === 'ave') {
        setLastBoardSection(sec);
      }
      const seq = ++transitionSeqRef.current;
      setTransitionBanner({ id: seq, section: sec });
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        setTransitionBanner((curr) => (curr?.id === seq ? null : curr));
      }, 1150);
    },
    [currentSection, flushPendingPersist]
  );

  const handleNavigateChainStage = useCallback(
    (stage: ChainStageKey) => {
      if (stage === 'bifeira' || stage === 'resumo') {
        handleSwitchSection(chainAlignment.activeBoardKey);
      } else if (stage === 'acougueiro') {
        handleSwitchSection('list');
      } else if (stage === 'os') {
        handleSwitchSection('os');
      } else if (stage === 'espelho') {
        handleSwitchSection('tech');
      }
    },
    [chainAlignment.activeBoardKey, handleSwitchSection]
  );

  const activeTransitionMeta = transitionBanner
    ? getSectionTransitionMeta(transitionBanner.section)
    : null;
  const currentSectionMeta = getSectionTransitionMeta(currentSection);

  const handleSetFormat = (fmt: FormatKey) => {
    if (
      (fmt === 'a5' || fmt === 'b5' || fmt === 'a4') &&
      isBoardView &&
      activeBoard.cols.length >= 16 &&
      activeBoardLayout.showGrid
    ) {
      const fmtName = FORMATS[fmt].label.split(' ')[0];
      setConfirmState({
        open: true,
        title: `Aviso de Impressão ${fmtName}`,
        message: `Esta prancha tem ${activeBoard.cols.length} frentes. Em ${fmtName} as bandejas podem ficar bem pequenas. Deseja usar A3 (Epson L15160)?`,
        confirmLabel: 'Trocar para A3',
        secondaryLabel: `Usar ${fmtName} mesmo assim`,
        onConfirm: () => {
          setConfirmState(null);
          setCurrentFormat('a3');
        },
        onSecondary: () => {
          setConfirmState(null);
          setCurrentFormat(fmt);
        },
      });
      return;
    }
    setCurrentFormat(fmt);
  };

  const handleExportPdf = useCallback(
    async (overrideFormat?: FormatKey) => {
      if (pdfGenerating) return;
      const targetFormat = overrideFormat ?? currentFormat;
      setPdfGenerating(true);
      showToast('📄 Gerando PDF...');
      try {
        const filename = await exportCurrentViewToPdf({
          storeId: currentStore,
          section: currentSection,
          format: targetFormat,
          mosaicSheets,
          paperKey: mosaicPaper,
          portraitPaper,
        });
        showToast(`✅ PDF baixado: ${filename}`);
      } catch (err) {
        console.error('Erro ao gerar PDF:', err);
        showToast('❌ Erro ao gerar PDF.');
      } finally {
        setPdfGenerating(false);
      }
    },
    [currentFormat, currentSection, currentStore, mosaicPaper, mosaicSheets, pdfGenerating, portraitPaper, showToast]
  );

  const handleRunWorkExport = useCallback(
    async (
      target: WorkExportTarget,
      format: WorkExportFormat,
      mode: 'loja' | 'rede'
    ) => {
      if (exportingWorkFormat) return;
      setExportingWorkFormat(format);
      const formatLabel =
        format === 'pptx' ? 'PowerPoint (.pptx)' : format === 'xlsx' ? 'Excel (.xlsx)' : 'PDF';
      showToast(`⏳ Gerando ${formatLabel}...`);
      try {
        let filename = '';
        if (format === 'xlsx') {
          filename = exportWorkToExcel(target, completedRecords, mode);
        } else if (format === 'pptx') {
          filename = await exportWorkToPptx(target, completedRecords, crestSrc, mode);
        } else {
          filename = exportStoreDossierToPdf(target, completedRecords, crestSrc, mode);
        }
        showToast(`✅ ${formatLabel} baixado: ${filename}`);
      } catch (err) {
        console.error(`Erro ao exportar ${formatLabel}:`, err);
        showToast(`❌ Erro ao gerar ${formatLabel}.`);
      } finally {
        setExportingWorkFormat(null);
      }
    },
    [completedRecords, crestSrc, exportingWorkFormat, showToast]
  );

  const executePrintNow = useCallback(
    (overrideFormat?: FormatKey) => {
      const targetFormat = overrideFormat ?? currentFormat;
      flushSync(() => {
        setConfirmState(null);
        if (overrideFormat) {
          setCurrentFormat(overrideFormat);
        }
      });
      syncPageStyle(currentSection, targetFormat, mosaicSheets, mosaicPaper, portraitPaper);
      triggerNativePrintWithFallback(() => {
        showToast('📄 Impressão direta bloqueada — baixando PDF...');
        void handleExportPdf(targetFormat);
      });
    },
    [currentFormat, currentSection, handleExportPdf, mosaicPaper, mosaicSheets, portraitPaper, showToast]
  );

  const handleSmartPrint = () => {
    if (
      isBoardView &&
      activeBoard.cols.length >= 16 &&
      activeBoardLayout.showGrid &&
      (currentFormat === 'a5' || currentFormat === 'b5' || currentFormat === 'a4')
    ) {
      const fmtName = FORMATS[currentFormat].label.split(' ')[0];
      setConfirmState({
        open: true,
        title: 'Sugestão Epson L15160',
        message: `Prancha com ${activeBoard.cols.length} frentes. Em ${fmtName} ficará bem compacta. Deseja trocar para A3 antes de imprimir?`,
        confirmLabel: 'Usar A3 e Imprimir',
        secondaryLabel: `Imprimir em ${fmtName} mesmo assim`,
        onConfirm: () => executePrintNow('a3'),
        onSecondary: () => executePrintNow(),
      });
      return;
    }
    executePrintNow();
  };

  const handlePhotoChange = useCallback(
    (nextPhoto: PhotoState, persist = true) => {
      updateStoreState(
        (prev) => ({
          ...prev,
          photos: {
            ...prev.photos,
            [activeBoardKey]: nextPhoto,
          },
        }),
        { immediate: persist }
      );
    },
    [activeBoardKey, updateStoreState]
  );

  const handleExtraFrameChange = useCallback(
    (frameId: string, nextFrame: BoardExtraFrame, persist = true) => {
      updateStoreState(
        (prev) => {
          const currentList =
            prev.boardFrames?.[activeBoardKey] ??
            createDefaultBoardFramesForKey(activeBoardKey);
          const updatedList = currentList.map((f) => (f.id === frameId ? nextFrame : f));
          return {
            ...prev,
            boardFrames: {
              ...(prev.boardFrames || {}),
              [activeBoardKey]: updatedList,
            },
          };
        },
        { immediate: persist }
      );
    },
    [activeBoardKey, updateStoreState]
  );

  const handleAddExtraFrame = useCallback(() => {
    let addedCount = 0;
    let reachedLimit = false;
    updateStoreState(
      (curr) => {
        const currentList =
          curr.boardFrames?.[activeBoardKey] ??
          createDefaultBoardFramesForKey(activeBoardKey);
        if (currentList.length >= 4) {
          reachedLimit = true;
          return curr;
        }
        const created = createBoardExtraFrame(currentList.length, activeBoardKey);
        const nextList = [...currentList, created];
        addedCount = nextList.length;
        return {
          ...curr,
          boardFrames: {
            ...(curr.boardFrames || {}),
            [activeBoardKey]: nextList,
          },
        };
      },
      { immediate: true }
    );
    if (reachedLimit) {
      showToast('⚠️ Limite máximo de 4 quadros complementares por prancha.');
      return;
    }
    if (addedCount > 0) {
      showToast(`➕ Quadro ${addedCount} adicionado na prancha!`);
    }
  }, [activeBoardKey, showToast, updateStoreState]);

  const handleRemoveExtraFrame = useCallback(
    (frameId: string) => {
      let removedTitle = '';
      updateStoreState(
        (curr) => {
          const currentList =
            curr.boardFrames?.[activeBoardKey] ??
            createDefaultBoardFramesForKey(activeBoardKey);
          const target = currentList.find((f) => f.id === frameId);
          if (!target) return curr;
          removedTitle = target.title || 'Quadro';
          const nextList = currentList.filter((f) => f.id !== frameId);
          return {
            ...curr,
            boardFrames: {
              ...(curr.boardFrames || {}),
              [activeBoardKey]: nextList,
            },
          };
        },
        { immediate: true }
      );
      if (removedTitle) {
        showToast(`🗑️ ${removedTitle} removido da prancha.`);
      }
    },
    [activeBoardKey, showToast, updateStoreState]
  );

  const handleToggleBoardSection = useCallback(
    (part: keyof BoardSectionVisibility) => {
      let blocked = false;
      let enabled = false;
      updateStoreState(
        (curr) => {
          const currentVis: BoardSectionVisibility = {
            ...DEFAULT_BOARD_SECTION_VISIBILITY,
            ...(curr.boardLayout?.[activeBoardKey] || {}),
          };
          const candidate: BoardSectionVisibility = {
            ...currentVis,
            [part]: !currentVis[part],
          };
          const remaining =
            Number(candidate.showPhoto) +
            Number(candidate.showSummary) +
            Number(candidate.showGrid);
          if (remaining === 0) {
            blocked = true;
            return curr;
          }
          enabled = candidate[part];
          return {
            ...curr,
            boardLayout: {
              ...(curr.boardLayout || {}),
              [activeBoardKey]: candidate,
            },
          };
        },
        { immediate: true }
      );
      if (blocked) {
        showToast('⚠️ Pelo menos 1 bloco (Foto, Resumo ou Bandejas) precisa permanecer na prancha.');
        return;
      }
      const partName =
        part === 'showPhoto' ? 'Foto' : part === 'showSummary' ? 'Resumo' : 'Bandejas';
      showToast(
        enabled
          ? `➕ Bloco "${partName}" adicionado à prancha!`
          : `➖ Bloco "${partName}" removido da visualização (clique em ➕ ${partName} para restaurar).`
      );
    },
    [activeBoardKey, showToast, updateStoreState]
  );

  const handleSaveBoardInfo = useCallback(
    (nextInfo: [string, string, string, string][]) => {
      const isBifeira = activeBoardKey === 'pb' || activeBoardKey === 'bov';
      const next = updateStoreState(
        (prev) => {
          const currentBoard = prev.boards[activeBoardKey];
          const bovSynced = prev.bovSyncWithPb !== false;
          const nextBoards: StoreState['boards'] = {
            ...prev.boards,
            [activeBoardKey]: {
              ...currentBoard,
              info: nextInfo,
            },
          };
          if (bovSynced && activeBoardKey === 'pb') {
            nextBoards.bov = syncBifeiraFromPranchaB(nextBoards.pb);
          } else if (bovSynced && activeBoardKey === 'bov') {
            nextBoards.pb = syncPranchaBFromBifeira(nextBoards.bov, prev.boards.pb);
          }
          return {
            ...prev,
            summarySyncWithBoard: isBifeira ? false : prev.summarySyncWithBoard,
            boards: nextBoards,
          };
        },
        {
          immediate: true,
          undoLabel: isBifeira ? 'Editar Resumo Setorial' : `Editar Resumo (${activeBoardKey.toUpperCase()})`,
        }
      );
      setSummaryEditOpen(false);
      showToast(
        next.bovSyncWithPb !== false && isBifeira
          ? '✅ Resumo personalizado salvo (Prancha B e Bifeira)!'
          : '✅ Resumo Setorial & Sortimento atualizado!'
      );
    },
    [activeBoardKey, showToast, updateStoreState]
  );

  const handleToggleSummarySync = useCallback(() => {
    const next = updateStoreState(
      (prev) => {
        const nextSynced = !(prev.summarySyncWithBoard !== false);
        const nextBoards = { ...prev.boards };
        if (nextSynced) {
          nextBoards.pb = {
            ...prev.boards.pb,
            info: buildSyncedSummaryInfo(prev.boards.pb),
          };
          nextBoards.bov =
            prev.bovSyncWithPb !== false
              ? syncBifeiraFromPranchaB(nextBoards.pb)
              : {
                  ...prev.boards.bov,
                  info: buildSyncedSummaryInfo(prev.boards.bov),
                };
        }
        const updated: StoreState = {
          ...prev,
          summarySyncWithBoard: nextSynced,
          boards: nextBoards,
        };
        if (
          nextSynced &&
          (prev.osSource === 'pb' ||
            prev.osSource === 'bov' ||
            prev.osSource === 'atm' ||
            !prev.osSource)
        ) {
          const targetSource =
            prev.osSource === 'atm'
              ? 'atm'
              : prev.osSource === 'bov' && prev.bovSyncWithPb === false
                ? 'bov'
                : 'pb';
          updated.osTasks = buildGeneratedOSTasks(updated, targetSource);
          updated.osSource = targetSource;
        }
        return updated;
      },
      { immediate: true, undoLabel: 'Alternar sincronização do Resumo' }
    );
    showToast(
      next.summarySyncWithBoard !== false
        ? '🔗 Resumo sincronizado em tempo real com a Bifeira e Ordem de Serviço!'
        : '✏️ Resumo liberado para edição manual.'
    );
  }, [showToast, updateStoreState]);

  const handleToggleBovSync = useCallback(() => {
    const next = updateStoreState(
      (prev) => {
        const nextSynced = !(prev.bovSyncWithPb !== false);
        const nextBoards = { ...prev.boards };
        if (nextSynced) {
          const basePb =
            prev.summarySyncWithBoard !== false
              ? { ...prev.boards.pb, info: buildSyncedSummaryInfo(prev.boards.pb) }
              : prev.boards.pb;
          nextBoards.pb = basePb;
          nextBoards.bov = syncBifeiraFromPranchaB(basePb);
        }
        const updated: StoreState = {
          ...prev,
          bovSyncWithPb: nextSynced,
          boards: nextBoards,
        };
        if (
          nextSynced &&
          (prev.osSource === 'bov' || prev.osSource === 'pb' || prev.osSource === 'atm')
        ) {
          const targetSource = prev.osSource === 'atm' ? 'atm' : 'pb';
          updated.osTasks = buildGeneratedOSTasks(updated, targetSource);
          updated.osSource = targetSource;
        }
        return updated;
      },
      { immediate: true, undoLabel: 'Alternar sincronização da Bifeira' }
    );
    showToast(
      next.bovSyncWithPb !== false
        ? '🔗 Bifeira sincronizada simultaneamente com a Prancha B!'
        : '🔓 Bifeira desvinculada para edição independente.'
    );
  }, [showToast, updateStoreState]);

  const mutateBoard = useCallback(
    (
      updater: (board: typeof activeBoard) => typeof activeBoard,
      undoLabel = 'Alterar quadro'
    ): StoreState => mutateWorkspaceBoard(activeBoardKey, updater, undoLabel),
    [activeBoardKey, mutateWorkspaceBoard]
  );

  const handleToggleItemCriticalStock = useCallback(
    (
      item: { code: string; name: string; tray: string; zoneLabel?: string },
      nextCritical: boolean
    ) => {
      const targetCode = item.code.trim() || '---';
      const targetName = item.name.trim();
      const targetTray = item.tray.trim() || 'B-3';

      updateStoreState(
        (prev) => {
          const rawSrc = prev.osSource || 'pb';
          const targetMode =
            rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
          const baseTasks =
            prev.osTasks.length > 0
              ? prev.osTasks
              : buildGeneratedOSTasks(prev, targetMode);
          const isTaskMatch = (t: (typeof baseTasks)[number]) => {
            if (
              targetCode &&
              targetCode !== '---' &&
              !targetCode.includes('*') &&
              t.code.trim().toUpperCase() === targetCode.toUpperCase()
            ) {
              return true;
            }
            return (
              t.name.trim().toUpperCase() === targetName.toUpperCase() &&
              t.tray.trim().toUpperCase() === targetTray.toUpperCase()
            );
          };
          const hasMatch = baseTasks.some(isTaskMatch);
          let nextTasks = baseTasks;
          if (hasMatch) {
            nextTasks = nextTasks.map((t) => {
              if (!isTaskMatch(t)) return t;
              if (nextCritical) {
                return { ...t, status: 'Ruptura' as const };
              }
              const qtyStillCritical = isCriticalStockQuantity(
                t.producedQty,
                t.meta,
                'Em Aberto'
              ).isCritical;
              return {
                ...t,
                status: 'Em Aberto' as const,
                ...(qtyStillCritical ? { producedQty: '', meta: '' } : {}),
              };
            });
          } else if (nextCritical) {
            nextTasks = [
              ...baseTasks,
              {
                zone: item.zoneLabel || activeBoard.title,
                code: targetCode,
                name: targetName,
                tray: targetTray,
                fronts: 1,
                meta: '',
                resp: prev.osMeta.acougueiro || '',
                status: 'Ruptura' as const,
              },
            ];
          }
          return {
            ...prev,
            osTasks: nextTasks,
            osSource: targetMode,
          };
        },
        {
          immediate: true,
          undoLabel: nextCritical
            ? `Estoque crítico: ${targetName}`
            : `Normalizar estoque: ${targetName}`,
        }
      );

      showToast(
        nextCritical
          ? `🔴 Alerta de estoque crítico ativado para ${targetName}!`
          : `🟢 Estoque de ${targetName} normalizado.`
      );
    },
    [activeBoard.title, showToast, updateStoreState]
  );

  const handleApplyPulledItemToCell = useCallback(
    (
      rowIndex: number,
      colIndex: number,
      item: { code: string; name: string; tray: string }
    ) => {
      mutateBoard(
        (b) => updateBoardCell(b, rowIndex, colIndex, [item.name, item.code, item.tray]),
        `Puxar ${item.code} (${item.name})`
      );
      setPulledCodeDraft(null);
      const colName = activeBoard.cols[colIndex]?.l || `Col. ${colIndex + 1}`;
      const rowName = activeBoard.rows[rowIndex]?.n || `L${rowIndex + 1}`;
      showToast(`✅ [${item.code}] ${item.name} aplicado em ${colName} (${rowName})!`);
    },
    [activeBoard.cols, activeBoard.rows, mutateBoard, showToast]
  );

  const handleApplyPulledItemToNextEmpty = useCallback(
    (item: { code: string; name: string; tray: string }) => {
      let targetPos: { r: number; c: number } | null = null;
      for (let ri = 0; ri < activeBoard.rows.length; ri += 1) {
        for (let ci = 0; ci < activeBoard.cols.length; ci += 1) {
          const cell = activeBoard.cells[ri]?.[ci];
          if (!isCellOccupied(cell)) {
            targetPos = { r: ri, c: ci };
            break;
          }
        }
        if (targetPos) break;
      }
      if (!targetPos) {
        showToast('⚠️ Nenhuma célula vazia nesta prancha. Use "Clicar p/ Aplicar" para substituir.');
        return;
      }
      handleApplyPulledItemToCell(targetPos.r, targetPos.c, item);
    },
    [activeBoard.cells, activeBoard.cols.length, activeBoard.rows.length, handleApplyPulledItemToCell, showToast]
  );

  const handleNavigateToAlertCell = useCallback(
    (boardKey: BoardKey, rowIndex: number, colIndex: number) => {
      setAlertsPanelOpen(false);
      setPlanogramBellOpen(false);
      if (currentSection !== boardKey) {
        handleSwitchSection(boardKey);
      }
      window.setTimeout(() => {
        setEditCellPos({ r: rowIndex, c: colIndex });
      }, 60);
    },
    [currentSection, handleSwitchSection]
  );

  const handleAddColSide = (side: 'left' | 'right', count = 1) => {
    const qty = clampBatchCount(count);
    const sideLabel = side === 'left' ? 'esquerdo' : 'direito';
    const next = mutateBoard(
      (b) => addBoardColumns(b, activeBoardKey, side, qty),
      `Adicionar ${qty} col. (${side === 'left' ? 'esq.' : 'dir.'})`
    );
    const nextBoard = next.boards[activeBoardKey];
    showToast(
      qty === 1
        ? `➕ Coluna adicionada no lado ${sideLabel} (${nextBoard.cols.length} frentes)!`
        : `➕ ${qty} colunas adicionadas no lado ${sideLabel} (${nextBoard.cols.length} frentes)!`
    );
  };

  const handleRemoveColSide = (side: 'left' | 'right', count = 1) => {
    const qty = clampBatchCount(count);
    if (storeStateRef.current.boards[activeBoardKey].cols.length <= 2) {
      showToast('⚠️ Mínimo 2 colunas.');
      return;
    }
    let removedCount = 0;
    const next = mutateBoard(
      (b) => {
        const res = removeBoardColumns(b, side, qty, activeBoardKey);
        removedCount = res.removedCount;
        return res.removedCount > 0 ? res.board : b;
      },
      `Remover ${qty} col. (${side === 'left' ? 'esq.' : 'dir.'})`
    );
    const nextBoard = next.boards[activeBoardKey];
    const sideLabel = side === 'left' ? 'esquerdo' : 'direito';
    showToast(
      removedCount === 1
        ? `➖ Coluna do lado ${sideLabel} removida (${nextBoard.cols.length} frentes).`
        : `➖ ${removedCount} colunas do lado ${sideLabel} removidas (${nextBoard.cols.length} frentes).`
    );
  };

  const handleAddRowPos = (position: 'top' | 'bottom', count = 1) => {
    const qty = clampBatchCount(count);
    const posLabel = position === 'top' ? 'em cima (topo)' : 'embaixo (base)';
    const next = mutateBoard(
      (b) => addBoardRows(b, activeBoardKey, position, qty),
      `Adicionar ${qty} prateleira(s) (${position === 'top' ? 'cima' : 'baixo'})`
    );
    const nextBoard = next.boards[activeBoardKey];
    showToast(
      qty === 1
        ? `➕ Prateleira adicionada ${posLabel} (${nextBoard.rows.length} níveis)!`
        : `➕ ${qty} prateleiras adicionadas ${posLabel} (${nextBoard.rows.length} níveis)!`
    );
  };

  const handleRemoveRowPos = (position: 'top' | 'bottom', count = 1) => {
    const qty = clampBatchCount(count);
    if (storeStateRef.current.boards[activeBoardKey].rows.length <= 2) {
      showToast('⚠️ Mínimo 2 prateleiras.');
      return;
    }
    let removedCount = 0;
    const next = mutateBoard(
      (b) => {
        const res = removeBoardRows(b, position, qty, activeBoardKey);
        removedCount = res.removedCount;
        return res.removedCount > 0 ? res.board : b;
      },
      `Remover ${qty} prateleira(s) (${position === 'top' ? 'cima' : 'baixo'})`
    );
    const nextBoard = next.boards[activeBoardKey];
    const posLabel = position === 'top' ? 'de cima (topo)' : 'de baixo (base)';
    showToast(
      removedCount === 1
        ? `➖ Prateleira ${posLabel} removida (${nextBoard.rows.length} níveis).`
        : `➖ ${removedCount} prateleiras ${posLabel} removidas (${nextBoard.rows.length} níveis).`
    );
  };

  const handleSaveAllNow = () => {
    const savedOk = persistStore(storeStateRef.current, currentStore, true);
    if (savedOk) {
      showToast(`💾 Tudo salvo com sucesso para ${currentStoreObj.name}!`);
    } else {
      showToast(
        `⚠️ Não foi possível gravar no armazenamento rápido do navegador para ${currentStoreObj.name}. Tentando salvar no Memory Card (IndexedDB)...`
      );
    }
  };

  const handleValidateCodes = () => {
    const usados = new Set<string>();
    Object.values(storeState.boards).forEach((b) => {
      b.cells.forEach((row) => {
        row.forEach(([, c]) => {
          if (c && c !== '---' && !c.includes('*') && c !== 'EAN') {
            usados.add(c.trim());
          }
        });
      });
    });
    const catSet = new Set(catalog.map((x) => x.c.trim()));
    const faltando = [...usados].filter((c) => !catSet.has(c)).sort();
    if (!faltando.length) {
      showToast('✅ 100% dos códigos validados.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Códigos sem correspondência',
      message: `Códigos no planograma SEM correspondência no catálogo:\n\n${faltando.join(', ')}\n\nDeseja exportar CSV?`,
      confirmLabel: 'Exportar CSV',
      onConfirm: () => {
        setConfirmState(null);
        const csv = 'codigo_no_planograma\n' + faltando.join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `codigos_faltando_${currentStore}.csv`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    });
  };

  const handleExportBackup = () => {
    flushPendingPersist();
    const blob = new Blob(
      [JSON.stringify({ store: currentStore, state: storeStateRef.current }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adonai_${currentStore}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      if (!text) return;
      void importMemoryCardBackup(text).then((ok) => {
        if (ok) {
          setEditCellPos(null);
          setEditColIdx(null);
          setRenameRowIdx(null);
          setSummaryEditOpen(false);
        }
      });
    };
    reader.readAsText(file);
  };

  const handleLoadCrest = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 640, 0.86, 220_000);
      if (compressed) {
        updateCrest(compressed);
      }
    } catch {
      showToast('❌ Erro ao carregar o brasão.');
    }
  };

  const activeMosaicLayout = useMemo(
    () => getMosaicLayout(mosaicSheets, 'auto', mosaicPaper),
    [mosaicSheets, mosaicPaper]
  );

  const formatInfoText =
    currentFormat === 'master'
      ? `Mosaico ${activeMosaicLayout.paperLabel} • ${activeMosaicLayout.label}`
      : FORMATS[currentFormat].label;

  return (
    <div className="app-shell">
      {toastMsg && (
        <div className="toast" style={{ display: 'block' }}>
          {toastMsg}
        </div>
      )}

      <div className="studio-bar">
        <div className="studio-bar-controls">
          <div className="bar-group">
            <span className="bar-lbl">🏪 LOJA:</span>
            <select value={currentStore} onChange={(e) => handleChangeStore(e.target.value)}>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {completedStoreIds.has(s.id) ? `✅ ${s.name}` : s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-green"
              data-testid="open-add-store-btn"
              onClick={() => setAddStoreOpen(true)}
              title="Cadastrar e abrir uma nova loja"
            >
              ➕ Nova Loja
            </button>
            <button
              type="button"
              className={`btn btn-pa ${currentSection === 'pa' ? 'active' : ''}`}
              onClick={() => handleSwitchSection('pa')}
            >
              📏 Prancha A ({storeState.boards.pa.cols.length} Cols ·{' '}
              {(
                storeState.boards.pa.cols.reduce(
                  (acc, c) => acc + (parseInt(String(c.cm), 10) || 0),
                  0
                ) / 100
              )
                .toFixed(1)
                .replace('.', ',')}
              m)
            </button>
            <button
              type="button"
              className={`btn btn-pb ${currentSection === 'pb' ? 'active' : ''}`}
              onClick={() => handleSwitchSection('pb')}
            >
              🥩 Prancha B ({storeState.boards.pb.cols.length} Cols)
            </button>
            <button
              type="button"
              className={`btn btn-bov ${currentSection === 'bov' ? 'active' : ''}`}
              onClick={() => handleSwitchSection('bov')}
            >
              🐂 Bovinos • Bifeira ({storeState.boards.bov.cols.length} Cols)
            </button>
            <button
              type="button"
              className={`btn btn-sui ${currentSection === 'sui' ? 'active' : ''}`}
              onClick={() => handleSwitchSection('sui')}
            >
              🐷 Suínos
            </button>
            <button
              type="button"
              className={`btn btn-ave ${currentSection === 'ave' ? 'active' : ''}`}
              onClick={() => handleSwitchSection('ave')}
            >
              🐔 Aves
            </button>
            <button
              type="button"
              className={`btn btn-islands ${currentSection === 'islands' ? 'active' : ''}`}
              data-testid="nav-islands-btn"
              onClick={() => handleSwitchSection('islands')}
            >
              🧊 Ilhas ({(storeState.islands || []).length})
            </button>
            <button
              type="button"
              className={`btn btn-counter ${currentSection === 'counter' ? 'active' : ''}`}
              data-testid="nav-counter-btn"
              onClick={() => handleSwitchSection('counter')}
            >
              🥩 Balcão
            </button>
            <button
              type="button"
              className={`btn ${currentSection === 'os' ? 'active-std' : ''}`}
              onClick={() => handleSwitchSection('os')}
            >
              📋 Ordem de Serviço
            </button>
            <button
              type="button"
              className={`btn ${currentSection === 'cat' ? 'active-std' : ''}`}
              onClick={() => handleSwitchSection('cat')}
            >
              📚 Catálogo
            </button>
            <button
              type="button"
              className={`btn btn-gold ${currentSection === 'list' ? 'active-std' : ''}`}
              onClick={() => handleSwitchSection('list')}
            >
              📝 Modo Açougueiro
            </button>
            <button
              type="button"
              className={`btn btn-master ${currentSection === 'tech' ? 'active-std' : ''}`}
              data-testid="nav-tech-mirror-btn"
              onClick={() => handleSwitchSection('tech')}
            >
              📑 Espelho Técnico
            </button>
            <button
              type="button"
              className={`btn btn-book ${currentSection === 'book' ? 'active-std' : ''}`}
              onClick={() => {
                setBookSubView('all');
                handleSwitchSection('book');
              }}
            >
              📖 Book / Álbum
            </button>
            <button
              type="button"
              className={`btn btn-completed ${currentSection === 'completed' ? 'active-std' : ''}`}
              onClick={() => handleSwitchSection('completed')}
            >
              🏆 Lojas Concluídas ({completedRecords.length})
            </button>
          </div>

          <div className="bar-group">
            <div
              className="undo-redo-group"
              data-testid="topbar-undo-redo-group"
              role="group"
              aria-label="Desfazer ou refazer última alteração"
            >
              <button
                type="button"
                className="undo-redo-btn"
                data-testid="topbar-undo-btn"
                disabled={!canUndo}
                onClick={() => undo()}
                title={canUndo ? `Desfazer: ${lastUndoLabel} (Ctrl+Z)` : 'Nada para desfazer'}
                aria-label="Desfazer"
              >
                ↩{undoCount > 0 ? <span className="undo-count-badge">{undoCount}</span> : null}
              </button>
              <button
                type="button"
                className="undo-redo-btn"
                data-testid="topbar-redo-btn"
                disabled={!canRedo}
                onClick={() => redo()}
                title={canRedo ? `Refazer: ${lastRedoLabel} (Ctrl+Y)` : 'Nada para refazer'}
                aria-label="Refazer"
              >
                ↪{redoCount > 0 ? <span className="undo-count-badge">{redoCount}</span> : null}
              </button>
            </div>
            <button type="button" className="btn btn-save" onClick={handleSaveAllNow}>
              💾 Salvar
            </button>
            <button
              type="button"
              className="btn btn-blue"
              data-testid="open-memory-card-btn"
              onClick={() => setMemoryCardOpen(true)}
              title={`Abrir Memory Card Offline, Pontos de Restauração e Backup Completo das ${stores.length} Lojas`}
            >
              💳 Memory Card ({checkpoints.length})
            </button>
            <span className="save-pill">{saveLabel}</span>
            <button
              type="button"
              className={`btn btn-gold ${currentSection === 'labels' ? 'active-std' : ''}`}
              onClick={() => handleSwitchSection('labels')}
            >
              🏷️ Etiquetas de Porta
            </button>
            <button type="button" className="btn btn-warn" onClick={handleValidateCodes}>
              🔎 Validar códigos
            </button>
            <button type="button" className="btn" onClick={handleExportBackup}>
              📤 Exportar
            </button>
            <label className="btn">
              📥 Importar
              <input
                type="file"
                accept=".json,.adonaicard.json"
                hidden
                onChange={handleImportBackup}
              />
            </label>
            <button type="button" className="btn btn-gold" onClick={handleSmartPrint}>
              🖨️ Imprimir / PDF
            </button>
            <button
              type="button"
              className="btn btn-green"
              disabled={pdfGenerating}
              onClick={() => void handleExportPdf()}
            >
              {pdfGenerating ? '⏳ Gerando PDF...' : '📄 Baixar PDF'}
            </button>
          </div>
        </div>

        <div className="studio-bar-right">
          <div
            className="studio-tech-badge"
            data-testid="top-right-technicians"
            aria-label="Técnicos responsáveis: Jobson Alves e Kadu Oliveira"
          >
            <span className="studio-tech-kicker">👷 TÉCNICOS</span>
            <strong className="studio-tech-names">Jobson Alves · Kadu Oliveira</strong>
          </div>
          <div className="studio-cloud-row no-print" data-testid="cloud-sync-controls">
            <PWAInstallButton />
            {authReady && firebaseUser ? (
              <>
                <button
                  type="button"
                  className={`cloud-status-pill is-${cloudStatus}`}
                  data-testid="cloud-sync-now-btn"
                  onClick={() => void forceCloudSyncNow()}
                  title={`Conectado: ${firebaseUser.email || firebaseUser.displayName}. Clique para sincronizar agora.`}
                >
                  {cloudStatus === 'syncing'
                    ? '⏳ Sincronizando...'
                    : cloudStatus === 'synced'
                      ? '☁️ Nuvem OK'
                      : cloudStatus === 'quota'
                        ? '⚠️ Cota Nuvem'
                        : '⚠️ Tentar Nuvem'}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: '10px' }}
                  data-testid="cloud-signout-btn"
                  disabled={authBusy}
                  onClick={() => void signOutGoogle()}
                  title={`Sair da conta ${firebaseUser.email || ''}`}
                >
                  🚪 Sair
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-green"
                style={{ padding: '3px 9px', fontSize: '10px' }}
                data-testid="cloud-signin-btn"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                title="Conectar conta Google para backup e sincronização em nuvem"
              >
                {authBusy ? '⏳ Conectando...' : '☁️ Conectar Google'}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="sub-bar">
        {isBoardView ? (
          <div className="bar-group">
            <span className="bar-lbl">🖨️ EPSON L15160 / FORMATO:</span>
            {(['a5', 'b5', 'a4', 'b4', 'tabloid', 'a3', 'a2', 'a1', '16x9'] as FormatKey[]).map((fmt) => {
              const labels: Record<string, string> = {
                a5: 'A5',
                b5: 'B5 (JIS)',
                a4: 'A4',
                b4: 'B4 (JIS)',
                tabloid: '11×17"',
                a3: 'A3',
                a2: 'A2',
                a1: 'A1',
                '16x9': '16:9',
              };
              return (
                <button
                  key={fmt}
                  type="button"
                  data-testid={`format-btn-${fmt}`}
                  className={`btn ${currentFormat === fmt ? 'active-std' : ''}`}
                  style={{ padding: '4px 7px', fontSize: '10.5px' }}
                  onClick={() => handleSetFormat(fmt)}
                  title={FORMATS[fmt].label}
                >
                  {labels[fmt]}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="format-btn-master"
              className={`btn btn-master ${currentFormat === 'master' ? 'active-std' : ''}`}
              onClick={() => handleSetFormat('master')}
            >
              🧩 Master (Mosaico)
            </button>
            {currentFormat === 'master' && (
              <>
                <select
                  aria-label="Papel da impressora para mosaico"
                  data-testid="mosaic-paper-select"
                  style={{ background: '#4c1d95', borderColor: '#ffd400' }}
                  value={mosaicPaper}
                  onChange={(e) => setMosaicPaper(e.target.value as EpsonPaperKey)}
                >
                  {(['a5', 'b5', 'a4', 'b4', 'tabloid', 'a3'] as EpsonPaperKey[]).map((pk) => (
                    <option key={pk} value={pk}>
                      Papel {EPSON_PAPER_SPECS[pk].label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Quantidade de folhas do mosaico"
                  data-testid="mosaic-sheets-select"
                  style={{ background: '#4c1d95', borderColor: '#ffd400' }}
                  value={mosaicSheets}
                  onChange={(e) =>
                    setMosaicSheets(normalizeMosaicSheets(parseInt(e.target.value, 10) || 4))
                  }
                >
                  <option value={1}>1 folha ({activeMosaicLayout.paperLabel})</option>
                  <option value={2}>2 folhas ({activeMosaicLayout.paperLabel})</option>
                  <option value={4}>4 folhas ({activeMosaicLayout.paperLabel})</option>
                  <option value={6}>6 folhas ({activeMosaicLayout.paperLabel})</option>
                  <option value={9}>9 folhas ({activeMosaicLayout.paperLabel})</option>
                  <option value={16}>16 folhas ({activeMosaicLayout.paperLabel})</option>
                </select>
                {([1, 2, 4, 6] as MosaicSheetsCount[]).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    data-testid={`mosaic-quick-${cnt}`}
                    className={`btn ${mosaicSheets === cnt ? 'btn-gold' : 'btn-master'}`}
                    style={{ padding: '4px 7px', fontSize: '10.5px' }}
                    onClick={() => setMosaicSheets(cnt)}
                  >
                    {cnt} {activeMosaicLayout.paperLabel}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-master"
                  onClick={() => setMosaicPreviewOpen((v) => !v)}
                >
                  {mosaicPreviewOpen ? '👁️ Ocultar Folhas' : '👁️ Ver Folhas'}
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-green"
              data-testid="add-extra-frame-btn"
              disabled={activeExtraFrames.length >= 4 || !activeBoardLayout.showPhoto}
              onClick={handleAddExtraFrame}
              title="Adicionar novo quadro complementar nesta prancha (máx. 4)"
            >
              ➕ Quadro ({activeExtraFrames.length}/4)
            </button>
            {activeExtraFrames.length > 0 && activeBoardLayout.showPhoto && (
              <button
                type="button"
                className="btn btn-red"
                data-testid="remove-last-extra-frame-btn"
                onClick={() =>
                  handleRemoveExtraFrame(activeExtraFrames[activeExtraFrames.length - 1].id)
                }
                title="Remover o último quadro complementar desta prancha"
              >
                ➖ Quadro
              </button>
            )}
            <button
              type="button"
              className="btn btn-master"
              data-testid="open-frames-studio-btn"
              onClick={() =>
                setFramesStudioState({
                  open: true,
                  target:
                    activeExtraFrames.length >= 2
                      ? 'all_extras'
                      : activeExtraFrames[0]?.id || 'main',
                })
              }
              title="Montar e imprimir quadros em A5, B5, A4, B4, 11×17 ou A3 (1, 2, 4, 6 folhas)"
            >
              🖼️ Quadros &amp; Mosaico
            </button>
            <span className="info-pill">
              {currentSectionMeta.primaryEmoji} {formatInfoText}
            </span>
          </div>
        ) : (
          <div className="bar-group" style={{ flexWrap: 'wrap', gap: '5px' }}>
            <span className="bar-lbl">🖨️ EPSON L15160 / RETRATO:</span>
            {(['a5', 'b5', 'a4', 'b4', 'tabloid', 'a3'] as EpsonPaperKey[]).map((pk) => (
              <button
                key={pk}
                type="button"
                data-testid={`portrait-paper-btn-${pk}`}
                className={`btn ${portraitPaper === pk ? 'active-std' : ''}`}
                style={{ padding: '4px 7px', fontSize: '10.5px' }}
                onClick={() => setPortraitPaper(pk)}
                title={`Enquadrar documento em ${EPSON_PAPER_SPECS[pk].label} (Retrato)`}
              >
                {EPSON_PAPER_SPECS[pk].shortLabel}
              </button>
            ))}
            <span className="info-pill">
              {currentSection === 'os'
                ? '📋 Ordem de Serviço'
                : currentSection === 'cat'
                  ? '📚 Catálogo de Produtos'
                  : currentSection === 'tech'
                    ? '📑 Espelho Técnico do Projeto'
                    : currentSection === 'labels'
                      ? '🏷️ Etiquetas de Porta'
                      : currentSection === 'book'
                        ? '📖 Álbum / Book Executivo'
                        : currentSection === 'completed'
                          ? '🏆 Lojas Concluídas'
                          : '🔪 Modo Açougueiro'}{' '}
              • {EPSON_PAPER_SPECS[portraitPaper].shortLabel} Retrato (Enquadrado)
            </span>
          </div>
        )}

        <div className="bar-group">
          {isBoardView && (
            <div className="bar-group" data-testid="board-blocks-bar">
              <span className="bar-lbl">🧩 BLOCOS:</span>
              <button
                type="button"
                data-testid="toggle-block-photo"
                className={`btn ${activeBoardLayout.showPhoto ? 'btn-green' : 'btn-warn'}`}
                onClick={() => handleToggleBoardSection('showPhoto')}
                title={activeBoardLayout.showPhoto ? 'Remover bloco Foto' : 'Adicionar bloco Foto'}
              >
                {activeBoardLayout.showPhoto ? '✅ Foto' : '➕ Foto'}
              </button>
              <button
                type="button"
                data-testid="toggle-block-summary"
                className={`btn ${activeBoardLayout.showSummary ? 'btn-green' : 'btn-warn'}`}
                onClick={() => handleToggleBoardSection('showSummary')}
                title={
                  activeBoardLayout.showSummary ? 'Remover bloco Resumo' : 'Adicionar bloco Resumo'
                }
              >
                {activeBoardLayout.showSummary ? '✅ Resumo' : '➕ Resumo'}
              </button>
              <button
                type="button"
                data-testid="toggle-block-grid"
                className={`btn ${activeBoardLayout.showGrid ? 'btn-green' : 'btn-warn'}`}
                onClick={() => handleToggleBoardSection('showGrid')}
                title={
                  activeBoardLayout.showGrid ? 'Remover bloco Bandejas' : 'Adicionar bloco Bandejas'
                }
              >
                {activeBoardLayout.showGrid ? '✅ Bandejas' : '➕ Bandejas'}
              </button>
              <button
                type="button"
                data-testid="subbar-edit-summary-btn"
                className="btn"
                onClick={() => setSummaryEditOpen(true)}
                title="Editar conteúdo do Resumo Setorial & Sortimento"
              >
                ✏️ Editar Resumo
              </button>
            </div>
          )}
          <label className="btn btn-green">
            🦁 Brasão
            <input type="file" accept="image/*" hidden onChange={handleLoadCrest} />
          </label>
        </div>
      </div>

      <MotionConfig reducedMotion="user">
        <TopSummaryBar
          summary={studioSummary}
          storeName={currentStoreObj.name}
          completedCount={completedRecords.length}
          totalStoresCount={stores.length}
          isCurrentStoreCompleted={isCurrentStoreCompleted}
          alertBell={{
            criticalItems: consolidatedAlerts.totalCriticalItems,
            pendingCodeItems: consolidatedAlerts.totalPendingCodeItems,
          }}
          onOpenAlertsPanel={() => setAlertsPanelOpen(true)}
          onOpenCatalog={(filter) => {
            setCatalogFilterMode(filter);
            handleSwitchSection('cat');
          }}
          onOpenBook={() => {
            setBookSubView('all');
            handleSwitchSection('book');
          }}
          onOpenCompleted={() => handleSwitchSection('completed')}
        />

        <div className="stage-shell">
          <div className="section-transition-anchor no-print" aria-live="polite">
            <AnimatePresence>
              {transitionBanner && activeTransitionMeta && !printing && (
                <motion.div
                  key={transitionBanner.id}
                  className="section-transition-banner"
                  data-testid="section-transition-banner"
                  data-category={activeTransitionMeta.category}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  style={{
                    background: activeTransitionMeta.bg,
                    color: activeTransitionMeta.textColor,
                    borderColor: activeTransitionMeta.accent,
                  }}
                >
                  <span className="transition-main-emoji">
                    {activeTransitionMeta.primaryEmoji}
                  </span>
                  <div className="transition-banner-copy">
                    <span className="transition-banner-cat">{activeTransitionMeta.category}</span>
                    <span className="transition-banner-lbl">{activeTransitionMeta.label}</span>
                  </div>
                  <div className="transition-emoji-stream" aria-hidden="true">
                    {activeTransitionMeta.trailEmojis.map((emoji, idx) => (
                      <motion.span
                        key={`${transitionBanner.id}-${idx}`}
                        className="transition-trail-emoji"
                        initial={{ opacity: 0, y: 8, scale: 0.55, rotate: -10 }}
                        animate={{
                          opacity: [0, 1, 1, 0],
                          y: [8, -3, -8, -14],
                          scale: [0.55, 1.15, 1, 0.85],
                          rotate: [-10, idx % 2 === 0 ? 12 : -12, 0],
                        }}
                        transition={{
                          duration: 1.0,
                          delay: idx * 0.07,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        {emoji}
                      </motion.span>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <main className="main-stage" data-active-section={currentSection}>
            <div
              className="section-transition-frame"
              data-section-key={currentSection}
            >
              {isBoardView && (() => {
                const effectiveScale =
                  planogramZoom === 'fit'
                    ? screenScale
                    : Math.min(1.35, Math.max(0.2, planogramZoom));
                const displayZoomPct = Math.round(effectiveScale * 100);
                const stepZoom = (delta: number) => {
                  const base = planogramZoom === 'fit' ? screenScale : planogramZoom;
                  const next = Math.min(1.35, Math.max(0.25, Math.round((base + delta) * 20) / 20));
                  setPlanogramZoom(next);
                };
                const boardLabelMap: Record<BoardKey, string> = {
                  pa: 'Prancha A',
                  pb: storeState.bovSyncWithPb !== false ? 'Prancha B / Bifeira' : 'Prancha B',
                  bov: 'Bifeira',
                  sui: 'Suínos',
                  ave: 'Aves',
                };
                const boardBellTone =
                  activeBoardAlerts.criticalStockCount > 0
                    ? 'is-critical'
                    : activeBoardAlerts.pendingCodeCount > 0
                      ? 'is-warning'
                      : 'is-ok';
                const boardBellCount =
                  activeBoardAlerts.criticalStockCount > 0
                    ? activeBoardAlerts.criticalStockCount
                    : activeBoardAlerts.pendingCodeCount;

                return (
                  <div className="planogram-viewport-wrap">
                    <div className="planogram-zoom-bar no-print" role="toolbar" aria-label="Controle de zoom e alertas do planograma">
                      <span className="planogram-zoom-hint">
                        {effectiveScale > screenScale + 0.02
                          ? '↔ Deslize para explorar o planograma'
                          : '📐 Zoom da prancha'}
                      </span>
                      <div className="planogram-zoom-right">
                        <div className="planogram-zoom-controls">
                          <button
                            type="button"
                            className={`planogram-zoom-btn ${planogramZoom === 'fit' ? 'is-active' : ''}`}
                            onClick={() => setPlanogramZoom('fit')}
                            title="Ajustar automaticamente à largura da tela"
                          >
                            Ajustar
                          </button>
                          <button
                            type="button"
                            className="planogram-zoom-btn"
                            onClick={() => stepZoom(-0.15)}
                            aria-label="Reduzir zoom"
                          >
                            −
                          </button>
                          <span className="planogram-zoom-readout" aria-live="polite">
                            {displayZoomPct}%
                          </span>
                          <button
                            type="button"
                            className="planogram-zoom-btn"
                            onClick={() => stepZoom(0.15)}
                            aria-label="Aumentar zoom"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className={`planogram-zoom-btn ${planogramZoom !== 'fit' && Math.abs(planogramZoom - 0.75) < 0.01 ? 'is-active' : ''}`}
                            onClick={() => setPlanogramZoom(0.75)}
                            title="Visualizar em 75% (ideal para tablet/celular)"
                          >
                            75%
                          </button>
                          <button
                            type="button"
                            className={`planogram-zoom-btn ${planogramZoom !== 'fit' && Math.abs(planogramZoom - 1) < 0.01 ? 'is-active' : ''}`}
                            onClick={() => setPlanogramZoom(1)}
                            title="Tamanho real (100%)"
                          >
                            100%
                          </button>
                        </div>

                        <div className="planogram-bell-anchor">
                          <button
                            type="button"
                            className={`alert-bell-btn is-compact ${boardBellTone} ${
                              planogramBellOpen ? 'is-open' : ''
                            }`}
                            data-testid="planogram-alerts-bell"
                            aria-expanded={planogramBellOpen}
                            onClick={() => setPlanogramBellOpen((v) => !v)}
                            title={`Alertas em tempo real desta prancha: ${activeBoardAlerts.criticalStockCount} estoque crítico, ${activeBoardAlerts.pendingCodeCount} sem código`}
                            aria-label={`Alertas desta prancha (${activeBoardAlerts.criticalStockCount} críticos, ${activeBoardAlerts.pendingCodeCount} sem código)`}
                          >
                            <span className="alert-bell-icon" aria-hidden="true">
                              🔔
                            </span>
                            {boardBellCount > 0 && (
                              <span
                                className="alert-bell-badge"
                                data-testid="planogram-alerts-bell-count"
                              >
                                {boardBellCount}
                              </span>
                            )}
                          </button>
                          {planogramBellOpen && (
                            <div
                              className="alert-bell-popover"
                              data-testid="planogram-bell-popover"
                              role="region"
                              aria-label="Alertas rápidos do planograma"
                            >
                              <div className="abp-head">
                                <strong>{boardLabelMap[activeBoardKey]}</strong>
                                <small>
                                  {activeBoardAlerts.criticalStockCount}{' '}
                                  {activeBoardAlerts.criticalStockCount === 1 ? 'crítico' : 'críticos'} ·{' '}
                                  {activeBoardAlerts.pendingCodeCount} sem cód.
                                </small>
                              </div>
                              <div className="abp-filters">
                                <button
                                  type="button"
                                  className={`abp-filter-btn ${boardAlertFilter === 'ALL' ? 'is-active' : ''}`}
                                  data-testid="pla-filter-all"
                                  onClick={() => {
                                    setBoardAlertFilter('ALL');
                                    setPlanogramBellOpen(false);
                                  }}
                                >
                                  Todos
                                </button>
                                <button
                                  type="button"
                                  className={`abp-filter-btn is-crit ${
                                    boardAlertFilter === 'CRITICAL' ? 'is-active' : ''
                                  }`}
                                  data-testid="pla-filter-critical"
                                  onClick={() => {
                                    setBoardAlertFilter((prev) =>
                                      prev === 'CRITICAL' ? 'ALL' : 'CRITICAL'
                                    );
                                    setPlanogramBellOpen(false);
                                  }}
                                >
                                  Críticos ({activeBoardAlerts.criticalStockCount})
                                </button>
                                <button
                                  type="button"
                                  className={`abp-filter-btn is-pend ${
                                    boardAlertFilter === 'PENDING_CODE' ? 'is-active' : ''
                                  }`}
                                  data-testid="pla-filter-pending"
                                  onClick={() => {
                                    setBoardAlertFilter((prev) =>
                                      prev === 'PENDING_CODE' ? 'ALL' : 'PENDING_CODE'
                                    );
                                    setPlanogramBellOpen(false);
                                  }}
                                >
                                  Sem Cód. ({activeBoardAlerts.pendingCodeCount})
                                </button>
                              </div>
                              <button
                                type="button"
                                className="btn btn-pb abp-panel-btn"
                                data-testid="planogram-open-consolidated-btn"
                                onClick={() => {
                                  setPlanogramBellOpen(false);
                                  setAlertsPanelOpen(true);
                                }}
                              >
                                Painel Consolidado ({consolidatedAlerts.totalCriticalItems})
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <CodePullBar
                      activeBoardKey={activeBoardKey}
                      activeBoardLabel={boardLabelMap[activeBoardKey]}
                      catalog={catalog}
                      boards={storeState.boards}
                      osTasks={storeState.osTasks}
                      bovSyncWithPb={storeState.bovSyncWithPb !== false}
                      armedItem={pulledCodeDraft}
                      onArmPlacement={(item) => {
                        setPulledCodeDraft(item);
                        showToast(
                          `📥 Clique em qualquer célula da ${boardLabelMap[activeBoardKey]} para aplicar [${item.code}] ${item.name}.`
                        );
                      }}
                      onCancelPlacement={() => setPulledCodeDraft(null)}
                      onApplyToNextEmpty={handleApplyPulledItemToNextEmpty}
                      onNavigateToCell={handleNavigateToAlertCell}
                      onToggleCriticalStock={(item, nextCrit) =>
                        handleToggleItemCriticalStock(item, nextCrit)
                      }
                      onSaveToCatalog={(item) => {
                        addCustomCatalogItem(item);
                        showToast(`💾 [${item.c}] ${item.n} fixado no catálogo da loja!`);
                      }}
                    />

                    <div
                      className={`planogram-scroll-viewport ${
                        effectiveScale > screenScale + 0.01 ? 'is-zoomed' : ''
                      }`}
                    >
                      <PlanogramSlide
                        boardKey={activeBoardKey}
                        board={activeBoard}
                        photo={storeState.photos[activeBoardKey]}
                        extraFrames={activeExtraFrames}
                        sectionVisibility={activeBoardLayout}
                        store={currentStoreObj}
                        crestSrc={crestSrc}
                        currentFormat={currentFormat}
                        mosaicSheets={mosaicSheets}
                        mosaicPaper={mosaicPaper}
                        mosaicPreviewOpen={mosaicPreviewOpen}
                        screenScale={effectiveScale}
                        printing={printing}
                        alignment={pbAlignment}
                        chainAlignment={chainAlignment}
                        bovSyncWithPb={storeState.bovSyncWithPb !== false}
                        summarySynced={storeState.summarySyncWithBoard !== false}
                        catalog={catalog}
                        osTasks={storeState.osTasks}
                        alertFilter={boardAlertFilter}
                        pullPlacementActive={Boolean(pulledCodeDraft)}
                        onApplyEightDoorBifeira={() => {
                          mutateBoard(() => buildEightDoorBifeiraBoard(), 'Aplicar modelo 8 portas');
                          showToast(
                            `📐 Modelo 8 Portas × 2 Posições (16 Frentes · Linha 1–6 Base VÁC) aplicado em ${currentStoreObj.name}!`
                          );
                        }}
                        onToggleBovSync={handleToggleBovSync}
                        onToggleSummarySync={handleToggleSummarySync}
                        onSyncAllViews={() => syncAllStoreViews()}
                        onNavigateChainStage={handleNavigateChainStage}
                        onOpenOS={() => handleSwitchSection('os')}
                        onPhotoChange={handlePhotoChange}
                        onExtraFrameChange={handleExtraFrameChange}
                        onAddExtraFrame={handleAddExtraFrame}
                        onRemoveExtraFrame={handleRemoveExtraFrame}
                        onOpenFramesStudio={(target = 'all_extras') =>
                          setFramesStudioState({ open: true, target })
                        }
                        onToggleSection={handleToggleBoardSection}
                        onOpenSummaryEdit={() => setSummaryEditOpen(true)}
                        onNotify={showToast}
                        onOpenCellModal={(r, c) => {
                          if (pulledCodeDraft) {
                            handleApplyPulledItemToCell(r, c, pulledCodeDraft);
                            return;
                          }
                          setEditCellPos({ r, c });
                        }}
                        onOpenColModal={(c) => setEditColIdx(c)}
                        onRenameRow={(r) => setRenameRowIdx(r)}
                        onAddCol={handleAddColSide}
                        onRemoveCol={handleRemoveColSide}
                        onAddRow={handleAddRowPos}
                        onRemoveRow={handleRemoveRowPos}
                        onSaveAll={handleSaveAllNow}
                        canUndo={canUndo}
                        canRedo={canRedo}
                        undoCount={undoCount}
                        redoCount={redoCount}
                        lastUndoLabel={lastUndoLabel}
                        lastRedoLabel={lastRedoLabel}
                        onUndo={() => undo()}
                        onRedo={() => redo()}
                      />
                    </div>
                  </div>
                );
              })()}

              {currentSection === 'os' && (() => {
                const resolvedOsSource = storeState.osSource || 'pb';
                const osAlignedBoard =
                  resolvedOsSource === 'pa' ||
                  resolvedOsSource === 'sui' ||
                  resolvedOsSource === 'ave'
                    ? storeState.boards[resolvedOsSource]
                    : resolvedOsSource === 'bov' && storeState.bovSyncWithPb === false
                      ? storeState.boards.bov
                      : storeState.boards.pb || activeBoard;
                return (
                  <OrderOfService
                    store={currentStoreObj}
                    osMeta={storeState.osMeta}
                    osTasks={storeState.osTasks}
                    osChecks={storeState.osChecks || {}}
                    alignment={pbAlignment}
                    chainAlignment={chainAlignment}
                    catalog={catalog}
                    alignedBoard={osAlignedBoard}
                    osSource={resolvedOsSource}
                    bovSyncWithPb={storeState.bovSyncWithPb !== false}
                    onMetaChange={(osMeta) =>
                      updateStoreState((prev) => ({ ...prev, osMeta }), { immediate: false })
                    }
                    onTasksChange={(osTasks) =>
                      updateStoreState((prev) => ({ ...prev, osTasks }), { immediate: false })
                    }
                    onToggleCheck={(id, checked) =>
                      updateStoreState(
                        (prev) => ({
                          ...prev,
                          osChecks: { ...(prev.osChecks || {}), [id]: checked },
                        }),
                        { immediate: true }
                      )
                    }
                    onGenerateOS={(mode) => {
                      let finalCount = 0;
                      let finalMode = mode;
                      updateStoreState(
                        (curr) => {
                          finalMode =
                            mode === 'bov' && curr.bovSyncWithPb !== false ? 'pb' : mode;
                          const generated = buildGeneratedOSTasks(curr, finalMode);
                          finalCount = generated.length;
                          return {
                            ...curr,
                            osTasks: generated,
                            osSource: finalMode,
                          };
                        },
                        { immediate: true }
                      );
                      showToast(
                        finalMode === 'pb'
                          ? `🔄 OS alinhada à Prancha B / Bifeira (${finalCount} itens)!`
                          : `⚡ OS gerada (${finalCount} itens)!`
                      );
                    }}
                    onSyncAllViews={() => syncAllStoreViews()}
                    onNavigateChainStage={handleNavigateChainStage}
                    onGoToPranchaB={() =>
                      handleSwitchSection(
                        resolveActiveBoardKeyForOsSource(
                          resolvedOsSource,
                          storeState.bovSyncWithPb !== false
                        )
                      )
                    }
                    onGoToButcherList={() => handleSwitchSection('list')}
                    onGoToTechMirror={() => handleSwitchSection('tech')}
                    onGoToLabels={() => handleSwitchSection('labels')}
                    onPrint={() => executePrintNow()}
                    onExportPdf={() => void handleExportPdf()}
                  />
                );
              })()}

              {currentSection === 'cat' && (
                <CatalogView
                  catalog={catalog}
                  summary={studioSummary}
                  filterMode={catalogFilterMode}
                  osTasks={storeState.osTasks}
                  albumCutKeys={albumCutKeys}
                  albumCount={(storeState.cutSheets || []).length}
                  onFilterModeChange={setCatalogFilterMode}
                  onSelectBoard={(boardKey) => handleSwitchSection(boardKey)}
                  onNotify={showToast}
                  onAddCatalogItem={addCustomCatalogItem}
                  onAddToCutAlbum={(item) => {
                    const sheet = buildCutSheetFromCatalogItem(item);
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        cutSheets: [sheet, ...(prev.cutSheets || [])],
                      }),
                      { immediate: true }
                    );
                    showToast(`🥩 Ficha "${sheet.name}" adicionada ao álbum de ${currentStoreObj.name}!`);
                  }}
                  onOpenCutAlbum={() => {
                    setBookSubView('cuts');
                    handleSwitchSection('book');
                  }}
                />
              )}

              {currentSection === 'list' && (() => {
                const resolvedSource = storeState.osSource || 'pb';
                const butcherBoard =
                  resolvedSource === 'pa' ||
                  resolvedSource === 'sui' ||
                  resolvedSource === 'ave'
                    ? storeState.boards[resolvedSource]
                    : resolvedSource === 'bov' && storeState.bovSyncWithPb === false
                      ? storeState.boards.bov
                      : storeState.boards.pb || activeBoard;
                return (
                  <ButcherListView
                    board={butcherBoard}
                    store={currentStoreObj}
                    osMeta={storeState.osMeta}
                    osTasks={storeState.osTasks}
                    osChecks={storeState.osChecks || {}}
                    alignment={pbAlignment}
                    chainAlignment={chainAlignment}
                    osSource={resolvedSource}
                    bovSyncWithPb={storeState.bovSyncWithPb !== false}
                    onMetaChange={(osMeta) =>
                      updateStoreState((prev) => ({ ...prev, osMeta }), { immediate: false })
                    }
                    onUpdateTaskStatus={(code, name, tray, nextStatus, manual, id) => {
                      updateStoreState(
                        (prev) => {
                          const rawSrc = prev.osSource || 'pb';
                          const targetMode =
                            rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
                          const baseTasks =
                            prev.osTasks.length > 0
                              ? prev.osTasks
                              : buildGeneratedOSTasks(prev, targetMode);
                          return {
                            ...prev,
                            osTasks: updateTaskInOsList(
                              baseTasks,
                              { id, code, name, tray, manual },
                              { status: nextStatus }
                            ),
                            osSource: targetMode,
                          };
                        },
                        { immediate: true, undoLabel: `Status: ${name}` }
                      );
                    }}
                    onUpdateTaskMeta={(code, name, tray, nextMeta, manual, id) => {
                      updateStoreState(
                        (prev) => {
                          const rawSrc = prev.osSource || 'pb';
                          const targetMode =
                            rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
                          const baseTasks =
                            prev.osTasks.length > 0
                              ? prev.osTasks
                              : buildGeneratedOSTasks(prev, targetMode);
                          return {
                            ...prev,
                            osTasks: updateTaskInOsList(
                              baseTasks,
                              { id, code, name, tray, manual },
                              { meta: nextMeta }
                            ),
                            osSource: targetMode,
                          };
                        },
                        { immediate: false }
                      );
                    }}
                    onUpdateTaskFields={(code, name, tray, patch, manual, id) => {
                      updateStoreState(
                        (prev) => {
                          const rawSrc = prev.osSource || 'pb';
                          const targetMode =
                            rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
                          const baseTasks =
                            prev.osTasks.length > 0
                              ? prev.osTasks
                              : buildGeneratedOSTasks(prev, targetMode);
                          return {
                            ...prev,
                            osTasks: updateTaskInOsList(
                              baseTasks,
                              { id, code, name, tray, manual },
                              patch
                            ),
                            osSource: targetMode,
                          };
                        },
                        { immediate: Boolean(patch.status) }
                      );
                    }}
                    onCompleteStage={(items) => {
                      updateStoreState(
                        (prev) => {
                          const rawSrc = prev.osSource || 'pb';
                          const targetMode =
                            rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
                          let nextTasks =
                            prev.osTasks.length > 0
                              ? prev.osTasks
                              : buildGeneratedOSTasks(prev, targetMode);
                          items.forEach((item) => {
                            nextTasks = updateTaskInOsList(
                              nextTasks,
                              {
                                id: item.id,
                                code: item.code,
                                name: item.name,
                                tray: item.tray,
                                manual: item.manual,
                              },
                              { status: 'Conferido' }
                            );
                          });
                          return {
                            ...prev,
                            osTasks: nextTasks,
                            osSource: targetMode,
                          };
                        },
                        { immediate: true, undoLabel: 'Concluir etapa do açougue' }
                      );
                      showToast('✅ Etapa marcada como Conferida!');
                    }}
                    onResetStatusesToOpen={() => {
                      updateStoreState(
                        (prev) => {
                          const targetMode = prev.osSource || 'pb';
                          const baseTasks =
                            prev.osTasks.length > 0
                              ? prev.osTasks
                              : buildGeneratedOSTasks(prev, targetMode);
                          return {
                            ...prev,
                            osTasks: baseTasks.map((t) => ({ ...t, status: 'Em Aberto' as const })),
                          };
                        },
                        { immediate: true }
                      );
                      showToast('⬜ Todos os cortes voltaram para Em Aberto!');
                    }}
                    onToggleCheck={(id, checked) =>
                      updateStoreState(
                        (prev) => ({
                          ...prev,
                          osChecks: { ...(prev.osChecks || {}), [id]: checked },
                        }),
                        { immediate: true }
                      )
                    }
                    onSyncWithPranchaB={() => {
                      let count = 0;
                      updateStoreState(
                        (prev) => {
                          const generated = buildGeneratedOSTasks(prev, 'pb');
                          count = generated.length;
                          return {
                            ...prev,
                            osTasks: generated,
                            osSource: 'pb',
                          };
                        },
                        { immediate: true }
                      );
                      showToast(`🔄 Cronograma & OS alinhados à Prancha B (${count} itens)!`);
                    }}
                    onSyncAllViews={() => syncAllStoreViews()}
                    onNavigateChainStage={handleNavigateChainStage}
                    onGoToPranchaB={() =>
                      handleSwitchSection(
                        resolveActiveBoardKeyForOsSource(
                          resolvedSource,
                          storeState.bovSyncWithPb !== false
                        )
                      )
                    }
                    onGoToOS={() => handleSwitchSection('os')}
                    onGoToTechMirror={() => handleSwitchSection('tech')}
                    onGoToLabels={() => handleSwitchSection('labels')}
                    onOpenAlertsPanel={() => setAlertsPanelOpen(true)}
                    onPrint={() => executePrintNow()}
                    onExportPdf={() => void handleExportPdf()}
                  />
                );
              })()}

              {currentSection === 'tech' && (
                <TechnicalMirrorView
                  store={currentStoreObj}
                  storeState={storeState}
                  catalog={catalog}
                  isStoreCompleted={isCurrentStoreCompleted}
                  onMetaChange={(osMeta) =>
                    updateStoreState((prev) => ({ ...prev, osMeta }), { immediate: false })
                  }
                  onToggleCheck={(id, checked) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        osChecks: { ...(prev.osChecks || {}), [id]: checked },
                      }),
                      { immediate: true }
                    )
                  }
                  onSyncWithPranchaB={() => {
                    let count = 0;
                    updateStoreState(
                      (prev) => {
                        const generated = buildGeneratedOSTasks(prev, 'pb');
                        count = generated.length;
                        return {
                          ...prev,
                          osTasks: generated,
                          osSource: 'pb',
                        };
                      },
                      { immediate: true }
                    );
                    showToast(`🔄 Espelho Técnico, OS e Prancha B sincronizados (${count} cortes)!`);
                  }}
                  onSyncAllViews={() => syncAllStoreViews()}
                  onNavigateChainStage={handleNavigateChainStage}
                  onGoToBoard={(bk) => handleSwitchSection(bk)}
                  onGoToOS={() => handleSwitchSection('os')}
                  onGoToButcherList={() => handleSwitchSection('list')}
                  onGoToLabels={() => handleSwitchSection('labels')}
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                />
              )}

              {currentSection === 'labels' && (
                <DoorLabelsView
                  board={activeBoard}
                  activeBoardKey={activeBoardKey}
                  boards={storeState.boards}
                  store={currentStoreObj}
                  crestSrc={crestSrc}
                  config={normalizeDoorLabelsConfig(
                    storeState.doorLabels,
                    resolveActiveBoardKeyForOsSource(
                      storeState.osSource,
                      storeState.bovSyncWithPb !== false
                    )
                  )}
                  osTasks={storeState.osTasks}
                  osSource={storeState.osSource || 'pb'}
                  bovSyncWithPb={storeState.bovSyncWithPb !== false}
                  pdfGenerating={pdfGenerating}
                  onConfigChange={(doorLabels) =>
                    updateStoreState((prev) => ({ ...prev, doorLabels }), { immediate: true })
                  }
                  onBack={() => handleSwitchSection(lastBoardSection)}
                  onGoToBoard={(bk) => handleSwitchSection(bk)}
                  onGoToOS={() => handleSwitchSection('os')}
                  onGoToButcherList={() => handleSwitchSection('list')}
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                  onShowToast={showToast}
                />
              )}

              {currentSection === 'book' && (
                <BookView
                  store={currentStoreObj}
                  storeState={storeState}
                  catalog={catalog}
                  crestSrc={crestSrc}
                  alignment={pbAlignment}
                  pdfGenerating={pdfGenerating}
                  initialSubView={bookSubView}
                  onSubViewChange={setBookSubView}
                  onUpdateBookTitle={(bookTitle) =>
                    updateStoreState((prev) => ({ ...prev, bookTitle }), { immediate: false })
                  }
                  onUpdateBookNote={(boardKey, note) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        bookNotes: { ...(prev.bookNotes || {}), [boardKey]: note },
                      }),
                      { immediate: false }
                    )
                  }
                  onUpdateBoardPhoto={(boardKey, nextPhoto) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        photos: { ...prev.photos, [boardKey]: nextPhoto },
                      }),
                      { immediate: true }
                    )
                  }
                  onAddExtraPhoto={(extra: BookExtraPhoto) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        bookExtras: [extra, ...(prev.bookExtras || [])],
                      }),
                      { immediate: true }
                    )
                  }
                  onUpdateExtraPhoto={(updatedExtra: BookExtraPhoto) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        bookExtras: (prev.bookExtras || []).map((x) =>
                          x.id === updatedExtra.id ? updatedExtra : x
                        ),
                      }),
                      { immediate: false }
                    )
                  }
                  onRemoveExtraPhoto={(id) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        bookExtras: (prev.bookExtras || []).filter((x) => x.id !== id),
                      }),
                      { immediate: true }
                    )
                  }
                  onUpdateCutSheets={(cutSheets: CutSheetItem[]) =>
                    updateStoreState((prev) => ({ ...prev, cutSheets }), { immediate: false })
                  }
                  onOpenBoard={(boardKey) => handleSwitchSection(boardKey)}
                  onOpenOS={() => handleSwitchSection('os')}
                  onOpenButcherList={() => handleSwitchSection('list')}
                  onOpenCatalog={() => handleSwitchSection('cat')}
                  onOpenCompleted={() => handleSwitchSection('completed')}
                  onSyncAllViews={() => syncAllStoreViews()}
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                  onNotify={showToast}
                />
              )}

              {currentSection === 'islands' && (
                <IslandsView
                  store={currentStoreObj}
                  islands={storeState.islands || []}
                  crestSrc={crestSrc}
                  pdfGenerating={pdfGenerating}
                  onNotify={showToast}
                  onAddIsland={() => {
                    updateStoreState(
                      (prev) => ({ ...prev, islands: addIsland(prev.islands || []) }),
                      { undoLabel: 'Adicionar ilha' }
                    );
                    showToast('🧊 Nova ilha adicionada!');
                  }}
                  onUpdateIsland={(islandId, patch) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: updateIsland(prev.islands || [], islandId, patch),
                      }),
                      {
                        immediate: false,
                        undoLabel: 'Editar ilha',
                      }
                    )
                  }
                  onChangeBays={(islandId, delta) => {
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: changeIslandBays(prev.islands || [], islandId, delta),
                      }),
                      {
                        undoLabel:
                          delta > 0 ? 'Adicionar quadrado na ilha' : 'Remover quadrado da ilha',
                      }
                    );
                    showToast(
                      delta > 0
                        ? '➕ +1 quadrado adicionado em cada lado!'
                        : '➖ Quadrado removido (itens preservados no último quadrado).'
                    );
                  }}
                  onMoveIsland={(islandId, dir) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: moveIsland(prev.islands || [], islandId, dir),
                      }),
                      { undoLabel: 'Reordenar ilhas' }
                    )
                  }
                  onDuplicateIsland={(islandId) => {
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: duplicateIsland(prev.islands || [], islandId),
                      }),
                      { undoLabel: 'Duplicar ilha' }
                    );
                    showToast('📋 Ilha duplicada!');
                  }}
                  onRemoveIsland={(islandId) => {
                    const target = (storeState.islands || []).find((i) => i.id === islandId);
                    setConfirmState({
                      open: true,
                      title: 'Excluir Ilha',
                      message: `Remover "${target?.title || 'esta ilha'}" e seus ${
                        target?.items.length || 0
                      } produtos mapeados?`,
                      confirmLabel: 'Excluir Ilha',
                      onConfirm: () => {
                        setConfirmState(null);
                        updateStoreState(
                          (prev) => ({
                            ...prev,
                            islands: removeIsland(prev.islands || [], islandId),
                          }),
                          { undoLabel: `Excluir ilha ${target?.title || ''}`.trim() }
                        );
                        showToast('🗑️ Ilha removida.');
                      },
                    });
                  }}
                  onQuickAddItem={(islandId, zone, name, bayIndex) => {
                    const matched = catalog.find(
                      (c) => c.n.trim().toLowerCase() === name.trim().toLowerCase()
                    );
                    const tray = matched?.t || detectTrayByName(name);
                    const code = matched?.c || '---';
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: addIslandItem(prev.islands || [], islandId, zone, {
                          name,
                          code,
                          tray,
                          bayIndex,
                        }),
                      }),
                      { undoLabel: `Adicionar ${name} na ilha` }
                    );
                  }}
                  onRequestAddItem={(islandId, zone, bayIndex) =>
                    setIslandEditCtx({ mode: 'add', islandId, zone, bayIndex })
                  }
                  onRequestEditItem={(islandId, item) =>
                    setIslandEditCtx({
                      mode: 'edit',
                      islandId,
                      zone: item.zone,
                      bayIndex: item.bayIndex,
                      item,
                    })
                  }
                  onUpdateItemQty={(islandId, itemId, qty) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: updateIslandItem(prev.islands || [], islandId, itemId, { qty }),
                      }),
                      { undoLabel: 'Editar observação do produto' }
                    )
                  }
                  onMoveItemOrder={(islandId, itemId, dir) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: moveIslandItem(prev.islands || [], islandId, itemId, dir),
                      }),
                      { undoLabel: 'Reordenar produto na divisória' }
                    )
                  }
                  onRemoveItem={(islandId, itemId) =>
                    updateStoreState(
                      (prev) => ({
                        ...prev,
                        islands: removeIslandItem(prev.islands || [], islandId, itemId),
                      }),
                      { undoLabel: 'Remover produto da ilha' }
                    )
                  }
                  onResetDefault={() =>
                    setConfirmState({
                      open: true,
                      title: 'Carregar Modelo de 5 Ilhas',
                      message:
                        'Substituir as ilhas atuais pelo modelo padrão de 5 ilhas (Lados A e B, Cabeça C, Cabeça D e Prateleira Central de 2 frentes)?\n\nAs pranchas e a Ordem de Serviço não serão alteradas.',
                      confirmLabel: 'Carregar 5 Ilhas',
                      onConfirm: () => {
                        setConfirmState(null);
                        updateStoreState(
                          (prev) => ({ ...prev, islands: createDefaultIslands() }),
                          { undoLabel: 'Restaurar modelo 5 ilhas' }
                        );
                        showToast('↺ Modelo de 5 ilhas carregado!');
                      },
                    })
                  }
                  onClearAll={() =>
                    setConfirmState({
                      open: true,
                      title: 'Limpar Todas as Ilhas',
                      message:
                        'Remover todas as ilhas desta loja para começar do zero? Você pode desfazer com Ctrl+Z ou recarregar o modelo depois.',
                      confirmLabel: 'Limpar Tudo',
                      onConfirm: () => {
                        setConfirmState(null);
                        updateStoreState(
                          (prev) => ({ ...prev, islands: [] }),
                          { undoLabel: 'Limpar todas as ilhas' }
                        );
                        showToast('🧹 Quadro de ilhas limpo.');
                      },
                    })
                  }
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                />
              )}

              {currentSection === 'counter' && (
                <ButcherCounterView
                  store={currentStoreObj}
                  counter={
                    storeState.butcherCounter && storeState.butcherCounter.lowerAcrylic
                      ? storeState.butcherCounter
                      : normalizeButcherCounter(storeState.butcherCounter)
                  }
                  catalog={catalog}
                  crestSrc={crestSrc}
                  pdfGenerating={pdfGenerating}
                  onChangeCounter={(next, undoLabel) =>
                    updateStoreState(
                      (prev) => ({ ...prev, butcherCounter: next }),
                      { undoLabel: undoLabel || 'Editar Balcão de Açougue' }
                    )
                  }
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                  onNotify={showToast}
                />
              )}

              {currentSection === 'completed' && (
                <CompletedStoresView
                  stores={stores}
                  currentStore={currentStoreObj}
                  currentStoreState={storeState}
                  records={completedRecords}
                  pdfGenerating={pdfGenerating}
                  exportingWorkFormat={exportingWorkFormat}
                  onConcludeCurrentStore={concludeCurrentStore}
                  onReopenCurrentStore={reopenCurrentStore}
                  onSwitchStore={(storeId) => {
                    handleChangeStore(storeId);
                    const target = stores.find((s) => s.id === storeId);
                    showToast(`🏪 Loja alterada para ${target?.name || storeId}`);
                  }}
                  onOpenStoreLayout={(record, targetSection) => {
                    openCompletedStoreLayout(record);
                    setEditCellPos(null);
                    setEditColIdx(null);
                    setRenameRowIdx(null);
                    setSummaryEditOpen(false);
                    if (targetSection === 'book') {
                      setBookSubView('all');
                    }
                    handleSwitchSection(targetSection);
                  }}
                  onCloneLayoutToCurrent={(record) => {
                    setConfirmState({
                      open: true,
                      title: 'Aplicar Layout como Base',
                      message: `Copiar as 5 pranchas e o Álbum de Fichas de Corte de "${record.storeName}" para a loja atual "${currentStoreObj.name}"?\n\nA loja concluída original continuará intacta.`,
                      confirmLabel: 'Aplicar Layout Base',
                      onConfirm: () => {
                        setConfirmState(null);
                        const liveStored = loadBestLocalStore(record.storeId);
                        const sourceState = record.snapshot
                          ? mergeCompletedSnapshotMedia(
                              normalizeStoreState(record.snapshot, record.storeId),
                              liveStored
                            )
                          : liveStored;
                        const clonedBovSync = sourceState.bovSyncWithPb !== false;
                        const clonedSummarySync = sourceState.summarySyncWithBoard !== false;
                        const basePb = cloneBoard(sourceState.boards.pb);
                        const syncedPb = clonedSummarySync
                          ? { ...basePb, info: buildSyncedSummaryInfo(basePb) }
                          : basePb;
                        const baseBov = clonedBovSync
                          ? syncBifeiraFromPranchaB(syncedPb)
                          : cloneBoard(sourceState.boards.bov);
                        const syncedBov =
                          !clonedBovSync && clonedSummarySync
                            ? { ...baseBov, info: buildSyncedSummaryInfo(baseBov) }
                            : baseBov;
                        const clonedBoards: StoreState['boards'] = {
                          pa: cloneBoard(sourceState.boards.pa),
                          pb: syncedPb,
                          bov: syncedBov,
                          sui: cloneBoard(sourceState.boards.sui),
                          ave: cloneBoard(sourceState.boards.ave),
                        };
                        const clonedCutSheets: CutSheetItem[] = (sourceState.cutSheets || []).map(
                          (cs) => ({ ...cs })
                        );
                        const clonedBoardLayout = sourceState.boardLayout
                          ? (Object.fromEntries(
                              Object.entries(sourceState.boardLayout).map(([k, v]) => [k, { ...v }])
                            ) as StoreState['boardLayout'])
                          : undefined;
                        updateStoreState(
                          (prev) => {
                            const next: StoreState = {
                              ...prev,
                              bovSyncWithPb: clonedBovSync,
                              summarySyncWithBoard: clonedSummarySync,
                              boards: clonedBoards,
                              cutSheets: clonedCutSheets,
                              boardLayout: clonedBoardLayout ?? prev.boardLayout,
                            };
                            next.osTasks = buildGeneratedOSTasks(next, 'pb');
                            next.osSource = 'pb';
                            return next;
                          },
                          { immediate: true }
                        );
                        showToast(`🧬 Layout e Fichas base de ${record.storeName} aplicados em ${currentStoreObj.name}!`);
                      },
                    });
                  }}
                  onExportRecordJson={(record) => {
                    const exportState = record.snapshot || loadBestLocalStore(record.storeId);
                    const blob = new Blob(
                      [JSON.stringify({ store: record.storeId, record, state: exportState }, null, 2)],
                      { type: 'application/json' }
                    );
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `adonai_concluida_${record.storeId}.json`;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  onExportCurrentWork={(format, mode) => {
                    flushPendingPersist();
                    const snap = storeStateRef.current;
                    void handleRunWorkExport(
                      {
                        store: currentStoreObj,
                        storeState: snap,
                        completedAt: snap.completion?.completedAt,
                        completedBy: snap.completion?.completedBy,
                        notes: snap.completion?.notes,
                      },
                      format,
                      mode
                    );
                  }}
                  onExportRecordWork={(record, format) => {
                    flushPendingPersist();
                    const liveStored =
                      record.storeId === currentStore
                        ? storeStateRef.current
                        : loadBestLocalStore(record.storeId);
                    const resolvedState = record.snapshot
                      ? mergeCompletedSnapshotMedia(
                          normalizeStoreState(record.snapshot, record.storeId),
                          liveStored
                        )
                      : liveStored;
                    const recStore = stores.find((s) => s.id === record.storeId) || {
                      id: record.storeId,
                      name: record.storeName,
                      addr: record.storeAddr,
                    };
                    void handleRunWorkExport(
                      {
                        store: recStore,
                        storeState: resolvedState,
                        completedAt: record.completedAt,
                        completedBy: record.completedBy,
                        notes: record.notes,
                        metrics: record.metrics,
                      },
                      format,
                      'loja'
                    );
                  }}
                  onRemoveRecord={removeCompletedRecord}
                  checkpointsCount={checkpoints.length}
                  onOpenMemoryCard={() => setMemoryCardOpen(true)}
                  onOpenAddStore={() => setAddStoreOpen(true)}
                  onPrint={() => executePrintNow()}
                  onExportPdf={() => void handleExportPdf()}
                />
              )}
            </div>
          </main>
        </div>
      </MotionConfig>

      {(() => {
        const modalCell: CellTuple = editCellPos
          ? activeBoard.cells[editCellPos.r]?.[editCellPos.c] || ['---', '---', 'B-3']
          : ['---', '---', 'B-3'];
        const modalName = String(modalCell[0] || '').trim();
        const modalCode = String(modalCell[1] || '').trim() || '---';
        const modalTray = String(modalCell[2] || '').trim() || 'B-3';
        const isOccupiedCell = Boolean(
          editCellPos && modalName && !/^vazio$/i.test(modalName) && modalName !== '---'
        );
        const matchingTask = isOccupiedCell
          ? storeState.osTasks.find(
              (t) =>
                t.code.trim() === modalCode &&
                t.name.trim() === modalName &&
                t.tray.trim() === modalTray
            ) ||
            storeState.osTasks.find(
              (t) =>
                t.name.trim().toUpperCase() === modalName.toUpperCase() &&
                t.tray.trim().toUpperCase() === modalTray.toUpperCase()
            )
          : undefined;
        const modalStockEval = matchingTask
          ? isCriticalStockQuantity(matchingTask.producedQty, matchingTask.meta, matchingTask.status)
          : { isCritical: false, kind: null, reason: undefined };

        return (
          <CellEditModal
            open={!!editCellPos}
            title={
              editCellPos
                ? `Editar • ${activeBoard.cols[editCellPos.c]?.l} (${activeBoard.rows[editCellPos.r]?.n})`
                : 'Editar Corte'
            }
            cell={modalCell}
            catalog={catalog}
            slotMeta={
              editCellPos
                ? {
                    board: activeBoard,
                    rowIndex: editCellPos.r,
                    colIndex: editCellPos.c,
                    isBifeira: activeBoardKey === 'pb' || activeBoardKey === 'bov',
                  }
                : undefined
            }
            stockCritical={modalStockEval.isCritical}
            stockCriticalReason={modalStockEval.reason}
            onToggleCriticalStock={
              isOccupiedCell && editCellPos
                ? (nextCritical: boolean) => {
                    const colLabel = activeBoard.cols[editCellPos.c]?.l || '';
                    const rowLabel = activeBoard.rows[editCellPos.r]?.n || '';
                    updateStoreState(
                      (prev) => {
                        const rawSrc = prev.osSource || 'pb';
                        const targetMode =
                          rawSrc === 'bov' && prev.bovSyncWithPb !== false ? 'pb' : rawSrc;
                        const baseTasks =
                          prev.osTasks.length > 0
                            ? prev.osTasks
                            : buildGeneratedOSTasks(prev, targetMode);
                        const hasMatch = baseTasks.some(
                          (t) =>
                            t.code.trim() === modalCode &&
                            t.name.trim() === modalName &&
                            t.tray.trim() === modalTray
                        );
                        let nextTasks = baseTasks;
                        if (hasMatch) {
                          nextTasks = nextTasks.map((t) => {
                            if (
                              t.code.trim() !== modalCode ||
                              t.name.trim() !== modalName ||
                              t.tray.trim() !== modalTray
                            ) {
                              return t;
                            }
                            if (nextCritical) {
                              return { ...t, status: 'Ruptura' as const };
                            }
                            const qtyStillCritical = isCriticalStockQuantity(
                              t.producedQty,
                              t.meta,
                              'Em Aberto'
                            ).isCritical;
                            return {
                              ...t,
                              status: 'Em Aberto' as const,
                              ...(qtyStillCritical ? { producedQty: '', meta: '' } : {}),
                            };
                          });
                        } else if (nextCritical) {
                          nextTasks = [
                            ...baseTasks,
                            {
                              zone: `${colLabel} (${rowLabel})`,
                              code: modalCode,
                              name: modalName,
                              tray: modalTray,
                              fronts: 1,
                              meta: '',
                              resp: prev.osMeta.acougueiro || '',
                              status: 'Ruptura' as const,
                            },
                          ];
                        }
                        return {
                          ...prev,
                          osTasks: nextTasks,
                          osSource: targetMode,
                        };
                      },
                      {
                        immediate: true,
                        undoLabel: nextCritical
                          ? `Estoque crítico: ${modalName}`
                          : `Normalizar estoque: ${modalName}`,
                      }
                    );
                    showToast(
                      nextCritical
                        ? `🔴 Alerta de estoque crítico ativado para ${modalName}!`
                        : `🟢 Estoque de ${modalName} normalizado.`
                    );
                  }
                : undefined
            }
            onClose={() => setEditCellPos(null)}
            onSave={(val: CellTuple) => {
              if (!editCellPos) return;
              mutateBoard(
                (b) => updateBoardCell(b, editCellPos.r, editCellPos.c, val),
                `Editar célula ${val[0]}`
              );
              setEditCellPos(null);
              showToast('✅ Atualizado!');
            }}
            onFillCol={(val: CellTuple) => {
              if (!editCellPos) return;
              mutateBoard(
                (b) => fillBoardColumn(b, editCellPos.c, val),
                `Preencher coluna com ${val[0]}`
              );
              setEditCellPos(null);
              showToast('⬇️ Coluna preenchida!');
            }}
            onClear={() => {
              if (!editCellPos) return;
              mutateBoard(
                (b) => updateBoardCell(b, editCellPos.r, editCellPos.c, ['Vazio', '---', 'B-3']),
                'Limpar célula'
              );
              setEditCellPos(null);
            }}
          />
        );
      })()}

      <CellEditModal
        open={!!islandEditCtx}
        title={
          islandEditCtx?.mode === 'edit'
            ? 'Editar Produto da Ilha'
            : `Adicionar Produto • ${
                islandEditCtx?.zone === 'cab_1' || islandEditCtx?.zone === 'pontas'
                  ? 'Cabeça C'
                  : islandEditCtx?.zone === 'cab_2'
                  ? 'Cabeça D'
                  : islandEditCtx?.zone === 'aerea'
                  ? `Prateleira • Face A • PA${(islandEditCtx.bayIndex ?? 0) + 1}`
                  : islandEditCtx?.zone === 'aerea_b'
                  ? `Prateleira • Face B • PB${(islandEditCtx.bayIndex ?? 0) + 1}`
                  : islandEditCtx?.zone === 'lado_b'
                  ? `Lado B • B${(islandEditCtx.bayIndex ?? 0) + 1}`
                  : `Lado A • A${(islandEditCtx?.bayIndex ?? 0) + 1}`
              }`
        }
        cell={
          islandEditCtx?.mode === 'edit' && islandEditCtx.item
            ? [islandEditCtx.item.name, islandEditCtx.item.code, islandEditCtx.item.tray]
            : ['', '', 'PCT']
        }
        catalog={catalog}
        hideFillCol
        clearLabel={islandEditCtx?.mode === 'edit' ? '🗑️ Remover' : 'Limpar'}
        saveLabel={islandEditCtx?.mode === 'edit' ? '✅ Salvar' : '➕ Adicionar'}
        onClose={() => setIslandEditCtx(null)}
        onSave={(val: CellTuple) => {
          if (!islandEditCtx) return;
          const cleanName = val[0].trim() && val[0].trim() !== '---' ? val[0].trim() : 'Produto';
          const cleanCode = val[1].trim() || '---';
          const cleanTray = val[2] || 'PCT';
          if (islandEditCtx.mode === 'add') {
            updateStoreState(
              (prev) => ({
                ...prev,
                islands: addIslandItem(prev.islands || [], islandEditCtx.islandId, islandEditCtx.zone, {
                  name: cleanName,
                  code: cleanCode,
                  tray: cleanTray,
                  bayIndex: islandEditCtx.bayIndex,
                }),
              }),
              { undoLabel: `Adicionar ${cleanName} à ilha` }
            );
            showToast(`➕ ${cleanName} adicionado à ilha!`);
          } else if (islandEditCtx.item) {
            const targetId = islandEditCtx.item.id;
            updateStoreState(
              (prev) => ({
                ...prev,
                islands: updateIslandItem(prev.islands || [], islandEditCtx.islandId, targetId, {
                  name: cleanName,
                  code: cleanCode,
                  tray: cleanTray,
                }),
              }),
              { undoLabel: `Editar ${cleanName} na ilha` }
            );
            showToast(`✅ ${cleanName} atualizado!`);
          }
          setIslandEditCtx(null);
        }}
        onFillCol={() => {}}
        onClear={() => {
          if (!islandEditCtx) return;
          if (islandEditCtx.mode === 'edit' && islandEditCtx.item) {
            const targetId = islandEditCtx.item.id;
            updateStoreState(
              (prev) => ({
                ...prev,
                islands: removeIslandItem(prev.islands || [], islandEditCtx.islandId, targetId),
              }),
              { undoLabel: 'Remover produto da ilha' }
            );
            showToast('🗑️ Produto removido da ilha.');
          }
          setIslandEditCtx(null);
        }}
      />

      <ColEditModal
        open={editColIdx !== null}
        colIndex={editColIdx ?? 0}
        col={editColIdx !== null ? activeBoard.cols[editColIdx] || null : null}
        onClose={() => setEditColIdx(null)}
        onSave={(nextCol: ColDef) => {
          if (editColIdx === null) return;
          mutateBoard((b) => updateBoardCol(b, editColIdx, nextCol), `Editar coluna ${nextCol.s}`);
          setEditColIdx(null);
          showToast('✅ Coluna salva!');
        }}
        onMove={(dir) => {
          if (editColIdx === null) return;
          const res = moveBoardColumn(activeBoard, editColIdx, dir);
          if (!res.moved) {
            showToast('⚠️ Já está na ponta.');
            return;
          }
          mutateBoard(
            (b) => moveBoardColumn(b, editColIdx, dir).board,
            `Mover coluna para ${dir === -1 ? 'esquerda' : 'direita'}`
          );
          setEditColIdx(res.nextIndex);
        }}
        onInsert={(off, qty = 1) => {
          if (editColIdx === null) return;
          const safeQty = clampBatchCount(qty);
          mutateBoard(
            (b) => insertBoardColumnsAt(b, activeBoardKey, editColIdx, off, safeQty),
            `Inserir ${safeQty} coluna(s)`
          );
          setEditColIdx(null);
          showToast(
            safeQty === 1
              ? `➕ Coluna inserida à ${off === 0 ? 'esquerda' : 'direita'}!`
              : `➕ ${safeQty} colunas inseridas à ${off === 0 ? 'esquerda' : 'direita'}!`
          );
        }}
        onDuplicate={() => {
          if (editColIdx === null) return;
          mutateBoard(
            (b) => duplicateBoardColumn(b, editColIdx, activeBoardKey),
            'Duplicar coluna'
          );
          setEditColIdx(null);
          showToast('📑 Duplicada!');
        }}
        onDelete={() => {
          if (editColIdx === null) return;
          if (activeBoard.cols.length <= 2) {
            showToast('⚠️ Mínimo 2 colunas.');
            return;
          }
          mutateBoard(
            (b) => deleteBoardColumnAt(b, editColIdx, activeBoardKey).board,
            'Excluir coluna'
          );
          setEditColIdx(null);
          showToast('🗑️ Coluna removida.');
        }}
      />

      <RowRenameModal
        open={renameRowIdx !== null}
        rowIndex={renameRowIdx ?? 0}
        totalRows={activeBoard.rows.length}
        row={renameRowIdx !== null ? activeBoard.rows[renameRowIdx] || null : null}
        onClose={() => setRenameRowIdx(null)}
        onSave={(n, s, isBase) => {
          if (renameRowIdx === null) return;
          mutateBoard(
            (b) => updateBoardRow(b, renameRowIdx, { n, s, ...(isBase ? { b: 1 } : {}) }),
            `Editar prateleira ${n}`
          );
          setRenameRowIdx(null);
          showToast('✅ Prateleira atualizada!');
        }}
        onMove={(dir) => {
          if (renameRowIdx === null) return;
          const res = moveBoardRow(activeBoard, renameRowIdx, dir);
          if (!res.moved) {
            showToast('⚠️ Prateleira já está na extremidade.');
            return;
          }
          mutateBoard(
            (b) => moveBoardRow(b, renameRowIdx, dir).board,
            `Mover prateleira para ${dir === -1 ? 'cima' : 'baixo'}`
          );
          setRenameRowIdx(res.nextIndex);
        }}
        onInsert={(off, qty = 1) => {
          if (renameRowIdx === null) return;
          const safeQty = clampBatchCount(qty);
          mutateBoard(
            (b) => insertBoardRowsAt(b, activeBoardKey, renameRowIdx, off, safeQty),
            `Inserir ${safeQty} prateleira(s)`
          );
          setRenameRowIdx(null);
          showToast(
            safeQty === 1
              ? `➕ Prateleira inserida ${off === 0 ? 'acima' : 'abaixo'}!`
              : `➕ ${safeQty} prateleiras inseridas ${off === 0 ? 'acima' : 'abaixo'}!`
          );
        }}
        onDuplicate={() => {
          if (renameRowIdx === null) return;
          mutateBoard(
            (b) => duplicateBoardRow(b, renameRowIdx, activeBoardKey),
            'Duplicar prateleira'
          );
          setRenameRowIdx(null);
          showToast('📑 Prateleira duplicada!');
        }}
        onDelete={() => {
          if (renameRowIdx === null) return;
          if (activeBoard.rows.length <= 2) {
            showToast('⚠️ Mínimo 2 prateleiras.');
            return;
          }
          mutateBoard(
            (b) => deleteBoardRowAt(b, renameRowIdx, activeBoardKey).board,
            'Excluir prateleira'
          );
          setRenameRowIdx(null);
          showToast('🗑️ Prateleira removida.');
        }}
      />

      <BoardFramesStudioModal
        open={framesStudioState.open}
        initialTarget={framesStudioState.target}
        initialPaper={
          currentFormat === 'a5' ||
          currentFormat === 'b5' ||
          currentFormat === 'a4' ||
          currentFormat === 'b4' ||
          currentFormat === 'tabloid' ||
          currentFormat === 'a3'
            ? currentFormat
            : mosaicPaper
        }
        boardKey={activeBoardKey}
        board={activeBoard}
        store={currentStoreObj}
        crestSrc={crestSrc}
        mainPhoto={storeState.photos[activeBoardKey]}
        frames={activeExtraFrames}
        onUpdateMainPhoto={(next) => handlePhotoChange(next, true)}
        onUpdateFrame={(frameId, next) => handleExtraFrameChange(frameId, next, true)}
        onAddFrame={handleAddExtraFrame}
        onRemoveFrame={handleRemoveExtraFrame}
        onClose={() => setFramesStudioState((prev) => ({ ...prev, open: false }))}
        onNotify={showToast}
      />

      <BoardSummaryModal
        open={summaryEditOpen}
        boardTitle={activeBoard.title}
        info={
          storeState.summarySyncWithBoard !== false &&
          (activeBoardKey === 'pb' || activeBoardKey === 'bov')
            ? buildSyncedSummaryInfo(activeBoard)
            : activeBoard.info
        }
        defaultInfo={
          activeBoardKey === 'pb' || activeBoardKey === 'bov'
            ? buildSyncedSummaryInfo(activeBoard)
            : DEF_BOARDS[activeBoardKey].info
        }
        onClose={() => setSummaryEditOpen(false)}
        onSave={handleSaveBoardInfo}
      />

      <ConfirmModal
        open={!!confirmState?.open}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirmar'}
        secondaryLabel={confirmState?.secondaryLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onSecondary={confirmState?.onSecondary}
        onCancel={() => setConfirmState(null)}
      />

      <MemoryCardModal
        open={memoryCardOpen}
        stores={stores}
        currentStoreId={currentStore}
        checkpoints={checkpoints}
        stats={memoryCardStats}
        diagnostics={memoryCardDiagnostics}
        storeSummaries={storeCardSummaries}
        onClose={() => setMemoryCardOpen(false)}
        onRefreshDiagnostics={refreshMemoryCardDiagnostics}
        onCreateRestorePoint={(label) => createRestorePoint(label, 'manual')}
        onRestoreCheckpoint={restoreFromCheckpoint}
        onDeleteCheckpoint={deleteRestorePoint}
        onExportMemoryCard={exportMemoryCardFile}
        onImportMemoryCardFile={importMemoryCardBackup}
        onSwitchStore={handleChangeStore}
      />

      <AddStoreModal
        open={addStoreOpen}
        existingStores={stores}
        onClose={() => setAddStoreOpen(false)}
        onAddStore={(store) => {
          const res = addCustomStore(store);
          if (res.ok) {
            setEditCellPos(null);
            setEditColIdx(null);
            setRenameRowIdx(null);
            setSummaryEditOpen(false);
          }
          return res;
        }}
      />

      <CriticalAlertsPanelModal
        open={alertsPanelOpen}
        storeName={currentStoreObj.name}
        report={consolidatedAlerts}
        onClose={() => setAlertsPanelOpen(false)}
        onOpenBoardCell={handleNavigateToAlertCell}
        onOpenBoardOnly={(bk) => {
          setAlertsPanelOpen(false);
          handleSwitchSection(bk);
        }}
        onOpenButcherList={() => {
          setAlertsPanelOpen(false);
          handleSwitchSection('list');
        }}
        onNormalizeItem={(item) => handleToggleItemCriticalStock(item, false)}
      />

      <OfflineIndicator />
    </div>
  );
}
