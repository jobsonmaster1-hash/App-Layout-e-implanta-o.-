import React, { useEffect, useMemo, useState } from 'react';
import {
  BoardKey,
  BookExtraCategory,
  BookExtraPhoto,
  CatalogItem,
  CutProtein,
  CutSheetItem,
  PhotoState,
  StoreInfo,
  StoreState,
} from '../types';
import { trayClass } from '../data/adonaiData';
import { analyzeBoardPlacements } from '../utils/boardSummarySync';
import { PranchaBAlignmentReport } from '../utils/osAlignment';
import {
  applyPhotoStateToBookExtra,
  bookExtraToPhotoState,
  compressImageFile,
} from '../utils/photoUtils';
import { computeStoreReadinessMetrics } from '../utils/completedStores';
import { computeBoardOccupancy } from '../utils/summaryMetrics';
import {
  applyBulkB3B4Tare,
  buildCutSheetFromCatalogItem,
  buildCutSheetFromInput,
  cloneOfficialTemplates,
  syncCutSheetsFromBoard,
} from '../utils/cutSheets';
import { BookPhotoControlBar, InteractivePhotoViewport } from './BookPhotoControls';
import { OfficialCutSheetCard } from './OfficialCutSheetCard';

export type BookSubViewMode = 'all' | 'cuts' | 'chapters';

interface BookViewProps {
  store: StoreInfo;
  storeState: StoreState;
  catalog: CatalogItem[];
  crestSrc: string | null;
  alignment: PranchaBAlignmentReport;
  pdfGenerating?: boolean;
  initialSubView?: BookSubViewMode;
  onSubViewChange?: (mode: BookSubViewMode) => void;
  onUpdateBookTitle: (title: string) => void;
  onUpdateBookNote: (boardKey: BoardKey, note: string) => void;
  onUpdateBoardPhoto: (boardKey: BoardKey, nextPhoto: PhotoState) => void;
  onAddExtraPhoto: (extra: BookExtraPhoto) => void;
  onUpdateExtraPhoto: (extra: BookExtraPhoto) => void;
  onRemoveExtraPhoto: (id: string) => void;
  onUpdateCutSheets: (nextSheets: CutSheetItem[]) => void;
  onOpenBoard: (boardKey: BoardKey) => void;
  onOpenOS: () => void;
  onOpenButcherList: () => void;
  onOpenCatalog: () => void;
  onOpenCompleted: () => void;
  onSyncAllViews?: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
  onNotify: (msg: string) => void;
}

const BOARD_CHAPTER_META: Array<{ key: BoardKey; emoji: string; label: string; subtitle: string }> = [
  {
    key: 'pa',
    emoji: '🐟',
    label: 'Prancha A • Portas 1–14',
    subtitle: 'Peixes, apoio, preparo, vácuo e cortes nobres',
  },
  {
    key: 'pb',
    emoji: '🥩',
    label: 'Prancha B • Bovinos',
    subtitle: 'Cortes bovinos sincronizados (eixo principal da OS & Bifeira)',
  },
  {
    key: 'bov',
    emoji: '🐂',
    label: 'Bovinos • Bifeira',
    subtitle: 'Bifeira espelhada, frentes por porta e base vácuo',
  },
  {
    key: 'sui',
    emoji: '🐷',
    label: 'Suínos • Ilhas & Balcão',
    subtitle: 'Cortes suínos temperados, resfriados e congelados',
  },
  {
    key: 'ave',
    emoji: '🐔',
    label: 'Aves • Ilhas & Balcão',
    subtitle: 'Aves frescas em bandejas, cortes e linha congelada',
  },
];

interface BookBoardPhotoPreviewProps {
  photo: PhotoState;
  alt: string;
  onChangePhoto: (next: PhotoState) => void;
  onNotify: (msg: string) => void;
}

const BookBoardPhotoPreview: React.FC<BookBoardPhotoPreviewProps> = ({
  photo,
  alt,
  onChangePhoto,
  onNotify,
}) => {
  if (!photo.src) {
    return (
      <div className="book-photo-box is-empty">
        <span>📷 Sem foto carregada nesta prancha</span>
      </div>
    );
  }

  return (
    <InteractivePhotoViewport
      photo={photo}
      alt={alt}
      className="book-photo-box has-photo"
      onChangePhoto={onChangePhoto}
      onNotify={onNotify}
    />
  );
};

export const BookView: React.FC<BookViewProps> = ({
  store,
  storeState,
  catalog,
  crestSrc,
  alignment,
  pdfGenerating = false,
  initialSubView = 'all',
  onSubViewChange,
  onUpdateBookTitle,
  onUpdateBookNote,
  onUpdateBoardPhoto,
  onAddExtraPhoto,
  onUpdateExtraPhoto,
  onRemoveExtraPhoto,
  onUpdateCutSheets,
  onOpenBoard,
  onOpenOS,
  onOpenButcherList,
  onOpenCatalog,
  onOpenCompleted,
  onSyncAllViews,
  onPrint,
  onExportPdf,
  onNotify,
}) => {
  const [subView, setSubView] = useState<BookSubViewMode>(initialSubView);
  const [extraTitle, setExtraTitle] = useState('');
  const [extraCat, setExtraCat] = useState<BookExtraCategory>('Depois');
  const [extraCaption, setExtraCaption] = useState('');
  const [uploadingBoard, setUploadingBoard] = useState<BoardKey | null>(null);
  const [uploadingExtra, setUploadingExtra] = useState(false);

  // Cut Album builder state
  const [cutSearch, setCutSearch] = useState('');
  const [cutProteinFilter, setCutProteinFilter] = useState<'ALL' | CutProtein>('ALL');
  const [importBoardKey, setImportBoardKey] = useState<BoardKey>('pb');
  const [selectedCatalogKey, setSelectedCatalogKey] = useState<string>(
    catalog[0] ? `${catalog[0].c}|${catalog[0].n}` : ''
  );

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  const handleChangeSubView = (mode: BookSubViewMode) => {
    setSubView(mode);
    onSubViewChange?.(mode);
  };

  const metrics = useMemo(() => computeStoreReadinessMetrics(storeState), [storeState]);
  const cutSheets = storeState.cutSheets ?? [];

  const osCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'Em Aberto': 0,
      Ruptura: 0,
      Pendente: 0,
      'Em Produção': 0,
      Abastecido: 0,
      Conferido: 0,
    };
    storeState.osTasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    return counts;
  }, [storeState.osTasks]);

  const filteredCutSheets = useMemo(() => {
    const q = cutSearch.trim().toLowerCase();
    return cutSheets.filter((sheet) => {
      if (cutProteinFilter !== 'ALL' && sheet.protein !== cutProteinFilter) return false;
      if (!q) return true;
      return (
        sheet.name.toLowerCase().includes(q) ||
        sheet.code.toLowerCase().includes(q) ||
        sheet.trayBadgeLabel.toLowerCase().includes(q)
      );
    });
  }, [cutSheets, cutProteinFilter, cutSearch]);

  const b34Summary = useMemo(() => {
    const matching = cutSheets.filter((s) => s.trayCode === 'B-3' || s.trayCode === 'B-4');
    return {
      count: matching.length,
      all12: matching.length > 0 && matching.every((s) => s.tareG === 12),
      hasStandard: matching.some(
        (s) => (s.trayCode === 'B-3' && s.tareG === 14) || (s.trayCode === 'B-4' && s.tareG === 18)
      ),
    };
  }, [cutSheets]);

  const extras = storeState.bookExtras || [];
  const defaultTitle = `Book de Implantação • Açougue ${store.name}`;
  const bookTitle = storeState.bookTitle !== undefined ? storeState.bookTitle : defaultTitle;

  const handleBoardPhotoUpload = async (
    boardKey: BoardKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBoard(boardKey);
    try {
      const compressed = await compressImageFile(file, 1400, 0.84);
      const currentPhoto = storeState.photos[boardKey];
      onUpdateBoardPhoto(boardKey, {
        ...currentPhoto,
        src: compressed,
        x: 0,
        y: 0,
        zoom: 1,
        stretchX: 1,
        stretchY: 1,
        rot90: 0,
        tilt: 0,
        fit: 'cover',
        locked: false,
      });
      onNotify(`📸 Foto salva na prancha e no Book!`);
    } catch {
      onNotify('❌ Erro ao processar foto.');
    } finally {
      setUploadingBoard(null);
    }
  };

  const handleExtraPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingExtra(true);
    try {
      const compressed = await compressImageFile(file, 1400, 0.84);
      onAddExtraPhoto({
        id: `extra_${Date.now()}`,
        src: compressed,
        title: extraTitle.trim() || `Registro ${extraCat}`,
        category: extraCat,
        caption: extraCaption.trim(),
        createdAt: new Date().toLocaleDateString('pt-BR'),
      });
      setExtraTitle('');
      setExtraCaption('');
      onNotify('🖼️ Foto adicionada ao Álbum!');
    } catch {
      onNotify('❌ Erro ao carregar foto extra.');
    } finally {
      setUploadingExtra(false);
    }
  };

  const handleAddBlankCutSheet = () => {
    const created = buildCutSheetFromInput({
      code: '---',
      name: 'NOVO CORTE ADONAI',
      trayCode: 'B-3',
      protein: cutProteinFilter === 'ALL' ? 'Bovinos' : cutProteinFilter,
    });
    onUpdateCutSheets([created, ...cutSheets]);
    onNotify('➕ Nova ficha criada no álbum desta loja! Clique em "✏️ Editar Ficha" para ajustar.');
  };

  const handleAddSelectedCatalogCut = () => {
    const found = catalog.find((c) => `${c.c}|${c.n}` === selectedCatalogKey) || catalog[0];
    if (!found) {
      onNotify('⚠️ Selecione um produto do catálogo.');
      return;
    }
    const created = buildCutSheetFromCatalogItem(found);
    onUpdateCutSheets([created, ...cutSheets]);
    onNotify(`✅ Ficha "${created.name}" (${created.code}) adicionada ao álbum de ${store.name}!`);
  };

  const handleImportFromBoard = (targetBoardKey: BoardKey) => {
    const board = storeState.boards[targetBoardKey];
    if (!board) return;
    const { nextSheets, addedCount } = syncCutSheetsFromBoard(
      cutSheets,
      board,
      targetBoardKey,
      catalog
    );
    if (addedCount === 0) {
      onNotify('ℹ️ Todos os cortes desta prancha já estão no álbum da loja.');
      return;
    }
    onUpdateCutSheets(nextSheets);
    onNotify(`📥 ${addedCount} fichas importadas da prancha para o álbum de ${store.name}!`);
  };

  const handleRestoreOfficialModels = () => {
    const existingIds = new Set(cutSheets.map((c) => `${c.code.trim()}|${c.name.trim().toUpperCase()}`));
    const templates = cloneOfficialTemplates().filter(
      (t) => !existingIds.has(`${t.code.trim()}|${t.name.trim().toUpperCase()}`)
    );
    if (templates.length === 0) {
      onNotify('ℹ️ As 5 fichas do Modelo Oficial já estão neste álbum.');
      return;
    }
    onUpdateCutSheets([...templates, ...cutSheets]);
    onNotify(`⭐ ${templates.length} modelos oficiais adicionados ao álbum de ${store.name}!`);
  };

  const handleUpdateSingleSheet = (updated: CutSheetItem) => {
    onUpdateCutSheets(cutSheets.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleMoveSheet = (index: number, delta: -1 | 1) => {
    const targetSheet = filteredCutSheets[index];
    const swapPartner = filteredCutSheets[index + delta];
    if (!targetSheet || !swapPartner) return;
    const realIndex = cutSheets.findIndex((s) => s.id === targetSheet.id);
    const partnerRealIndex = cutSheets.findIndex((s) => s.id === swapPartner.id);
    if (realIndex < 0 || partnerRealIndex < 0) return;
    const next = [...cutSheets];
    [next[realIndex], next[partnerRealIndex]] = [next[partnerRealIndex], next[realIndex]];
    onUpdateCutSheets(next);
  };

  const handleDuplicateSheet = (sheet: CutSheetItem) => {
    const copy: CutSheetItem = {
      ...sheet,
      id: `${sheet.id}_copy_${Date.now()}`,
      name: `${sheet.name} (CÓPIA)`,
    };
    const idx = cutSheets.findIndex((s) => s.id === sheet.id);
    const next = [...cutSheets];
    next.splice(idx >= 0 ? idx + 1 : 0, 0, copy);
    onUpdateCutSheets(next);
    onNotify(`📑 Ficha "${sheet.name}" duplicada!`);
  };

  const handleDeleteSheet = (id: string) => {
    onUpdateCutSheets(cutSheets.filter((s) => s.id !== id));
    onNotify('🗑️ Ficha removida do álbum desta loja.');
  };

  const showCoverAndChapters = subView === 'all' || subView === 'chapters';
  const showCutAlbum = subView === 'all' || subView === 'cuts';

  return (
    <div className="book-container" data-testid="book-view">
      <div className="book-toolbar no-print">
        <div className="bar-group">
          <span className="info-pill">
            📖 Álbum / Book Executivo • {store.name}
          </span>
          <span className={`os-align-badge ${storeState.completion?.completed ? 'ok' : 'warn'}`}>
            {storeState.completion?.completed
              ? `✅ Loja Concluída (${new Date(storeState.completion.completedAt).toLocaleDateString('pt-BR')})`
              : '⏳ Implantação em Andamento'}
          </span>
        </div>

        <div className="bar-group">
          <button type="button" className="btn btn-gold" onClick={onPrint}>
            🖨️ Imprimir {subView === 'cuts' ? 'Álbum de Cortes' : 'Book'}
          </button>
          <button
            type="button"
            className="btn btn-green"
            disabled={pdfGenerating}
            onClick={onExportPdf}
          >
            {pdfGenerating
              ? '⏳ Gerando PDF...'
              : subView === 'cuts'
                ? '📄 Baixar PDF das Fichas'
                : '📄 Baixar PDF do Book'}
          </button>
          <button type="button" className="btn btn-save" onClick={onOpenCompleted}>
            🏆 {storeState.completion?.completed ? 'Ver Lojas Concluídas' : 'Concluir & Arquivar Loja'}
          </button>
        </div>
      </div>

      {/* Sub-view switcher for printing either Complete Book, Official Cut Album only, or Planogram Chapters */}
      <div className="book-subview-bar no-print" role="tablist" aria-label="Modo de exibição do Book">
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'all'}
          className={`btn ${subView === 'all' ? 'active-std' : ''}`}
          onClick={() => handleChangeSubView('all')}
        >
          📖 Book Completo (Capa + Pranchas + {cutSheets.length} Fichas)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'cuts'}
          className={`btn btn-bov ${subView === 'cuts' ? 'active' : ''}`}
          data-testid="book-tab-cuts"
          onClick={() => handleChangeSubView('cuts')}
        >
          🥩 Álbum de Fichas de Corte ({cutSheets.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'chapters'}
          className={`btn ${subView === 'chapters' ? 'active-std' : ''}`}
          onClick={() => handleChangeSubView('chapters')}
        >
          📸 Capa &amp; Pranchas da Loja (5)
        </button>
      </div>

      {showCoverAndChapters && (
        <>
          <section className="book-cover">
            <div className="book-cover-top">
              <div className="book-brand">
                <div className="crest">
                  {crestSrc ? <img src={crestSrc} alt="Brasão Adonai" /> : <>BRASÃO<br />ADONAI</>}
                </div>
                <div>
                  <strong className="book-brand-name">ADONAI SUPERMERCADOS</strong>
                  <span className="book-brand-sub">Book Oficial de Implantação &amp; Padrão de Açougue</span>
                </div>
              </div>

              <div className="book-cover-meta">
                <span>📅 {storeState.osMeta.date || new Date().toLocaleDateString('pt-BR')}</span>
                <span>·</span>
                <span>⏰ {storeState.osMeta.shift || 'Turno Padrão'}</span>
                <span>·</span>
                <span>OS {storeState.osMeta.num || '---'}</span>
                <span>·</span>
                <span style={{ color: '#ffd400', fontWeight: 800 }}>
                  👷 Técnicos: Jobson Alves · Kadu Oliveira
                </span>
              </div>
            </div>

            <div className="book-title-row">
              <input
                type="text"
                aria-label="Título do Book"
                className="book-title-input"
                value={bookTitle}
                placeholder={defaultTitle}
                onChange={(e) => onUpdateBookTitle(e.target.value)}
              />
              <p className="book-store-addr">{store.addr}</p>
            </div>

            <div className="book-kpi-strip">
              <div className="book-kpi-cell">
                <span className="book-kpi-lbl">Frentes &amp; Metragem</span>
                <strong className="book-kpi-val">
                  {metrics.totalFronts} frentes ({metrics.totalMetersStr}m)
                </strong>
              </div>
              <div className="book-kpi-cell">
                <span className="book-kpi-lbl">Ocupação Geral</span>
                <strong className="book-kpi-val">
                  {metrics.occupancyPercent}% ({metrics.occupiedCells}/{metrics.totalCells})
                </strong>
              </div>
              <div className="book-kpi-cell">
                <span className="book-kpi-lbl">Fichas no Álbum</span>
                <strong className="book-kpi-val">{cutSheets.length} cortes</strong>
              </div>
              <div className="book-kpi-cell">
                <span className="book-kpi-lbl">Alinhamento OS &amp; Tarefas</span>
                <strong className="book-kpi-val">
                  {osCounts.Conferido}/{storeState.osTasks.length} conferidos
                </strong>
              </div>
            </div>

            <div className="book-team-line">
              <span>
                <b>G1:</b> {storeState.osMeta.gerente || 'Não informado'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <b>Perecíveis:</b> {storeState.osMeta.pereciveis || 'Não informado'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <b>Encarregado:</b> {storeState.osMeta.encarregado || 'Não informado'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <b>Açougueiro:</b> {storeState.osMeta.acougueiro || 'Não informado'}
              </span>
            </div>
          </section>

          <div className="book-section-hdr">
            <div>
              <h3>📸 Capítulos por Prancha &amp; Balcão (Alinhado em Tempo Real)</h3>
              <p>
                Cada foto ajustada nas pranchas aparece aqui com o enquadramento exato e seus dados de sortimento.
              </p>
            </div>
            <div className="book-quick-links no-print">
              {onSyncAllViews &&
                (!alignment.itemsMatch ||
                  storeState.summarySyncWithBoard === false ||
                  storeState.bovSyncWithPb === false) && (
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="book-sync-all-btn"
                    onClick={onSyncAllViews}
                    title="Realinhar Resumo, Bifeira, Prancha B, Ordem de Serviço e Modo Açougueiro agora"
                  >
                    🔗 Sincronizar Tudo
                  </button>
                )}
              <button type="button" className="btn" onClick={onOpenOS}>
                📋 Abrir Ordem de Serviço
              </button>
              <button type="button" className="btn btn-gold" onClick={onOpenButcherList}>
                🔪 Abrir Modo Açougueiro
              </button>
            </div>
          </div>

          <div className="book-chapters-grid">
            {BOARD_CHAPTER_META.map((ch) => {
              const board = storeState.boards[ch.key];
              const photo = storeState.photos[ch.key];
              const occ = computeBoardOccupancy(board);
              const totalCm = board.cols.reduce(
                (acc, c) => acc + (parseInt(String(c.cm), 10) || 0),
                0
              );
              const meters = (totalCm / 100).toFixed(2).replace('.', ',');
              const note = storeState.bookNotes?.[ch.key] || '';

              return (
                <article
                  key={ch.key}
                  className="book-chapter-card"
                >
                  <div className="book-chapter-hdr">
                    <div>
                      <h4>
                        {ch.emoji} {ch.label}
                        {ch.key === 'bov' && storeState.bovSyncWithPb !== false
                          ? ' (Sinc.)'
                          : ''}
                      </h4>
                      <p>{board.title || ch.subtitle}</p>
                    </div>
                    <div className="book-chapter-stats">
                      <span>{board.cols.length} frentes · {meters}m</span>
                      <span>
                        Ocupação: <b>{occ.percent}%</b> ({occ.occupied}/{occ.total})
                      </span>
                    </div>
                  </div>

                  <BookBoardPhotoPreview
                    photo={photo}
                    alt={`${ch.label} — ${store.name}`}
                    onChangePhoto={(nextPhoto) => onUpdateBoardPhoto(ch.key, nextPhoto)}
                    onNotify={onNotify}
                  />

                  <BookPhotoControlBar
                    label={ch.label}
                    photo={photo}
                    onChangePhoto={(nextPhoto) => onUpdateBoardPhoto(ch.key, nextPhoto)}
                    onNotify={onNotify}
                  />

                  {(() => {
                    const extraList = storeState.boardFrames?.[ch.key] || [];
                    const hasAnyExtra = extraList.some((ef) => Boolean(ef?.photo?.src));
                    if (!extraList.length || !hasAnyExtra) return null;
                    return (
                      <div
                        className="book-chapter-extras-strip"
                        style={{
                          gridTemplateColumns: `repeat(${Math.min(
                            4,
                            Math.max(1, extraList.length)
                          )}, minmax(0, 1fr))`,
                        }}
                      >
                        {extraList.map((ef, idx) => (
                          <div key={ef.id || idx} className="book-chapter-extra-mini">
                            <strong>{ef.title || `Quadro ${idx + 1}`}</strong>
                            {ef.photo?.src ? (
                              <img
                                src={ef.photo.src}
                                alt={ef.title || `Quadro ${idx + 1}`}
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <span>Sem foto</span>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="book-chapter-info">
                    <div className="book-chapter-zones">
                      {ch.key === 'pb' || ch.key === 'bov' ? (
                        (() => {
                          const analysis = analyzeBoardPlacements(board);
                          return (
                            <>
                              <div className="book-zone-row">
                                <strong>TOTAL BIFEIRA:</strong>{' '}
                                <span>
                                  {analysis.totalOccupiedFronts}/{analysis.totalSlots} frt. (
                                  {analysis.uniqueCutsCount} cortes • {analysis.colsCount}×
                                  {analysis.rowsCount})
                                </span>
                              </div>
                              <div className="book-zone-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '3px' }}>
                                {analysis.trayBadges.map(([trayName, count]) => (
                                  <em
                                    key={trayName}
                                    className={`sum-tray-chip ${trayClass(trayName)}`}
                                  >
                                    {trayName}: {count}
                                  </em>
                                ))}
                              </div>
                            </>
                          );
                        })()
                      ) : (
                        board.info.slice(0, 3).map(([zone, desc], idx) => (
                          <div key={idx} className="book-zone-row">
                            <strong>{zone}:</strong> <span>{desc}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <label className="book-note-label">
                      Observação de Implantação ({ch.label}):
                      <textarea
                        rows={2}
                        value={note}
                        placeholder="Ex: Ilha reposicionada, balcão abastecido conforme layout, etiquetas aplicadas..."
                        onChange={(e) => onUpdateBookNote(ch.key, e.target.value)}
                      />
                    </label>
                  </div>

                  <div className="book-chapter-actions no-print">
                    <label className="btn btn-green" style={{ cursor: 'pointer' }}>
                      {uploadingBoard === ch.key ? '⏳ Enviando...' : photo.src ? '📷 Trocar Foto' : '📷 Enviar Foto'}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => void handleBoardPhotoUpload(ch.key, e)}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onOpenBoard(ch.key)}
                    >
                      🛠️ Editar Prancha &amp; Enquadramento
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* ==================== ÁLBUM DE FICHAS OFICIAIS DE CORTE ==================== */}
      {showCutAlbum && (
        <section className="cut-album-section" data-testid="cut-album-section">
          <div className="cut-album-builder no-print">
            <div className="cut-album-builder-hdr">
              <div>
                <h3>
                  🥩 Álbum Oficial de Fichas de Corte • {store.name}
                </h3>
                <p>
                  Padrão oficial Adonai (Selo Boutique, Etiqueta, Filme PVC e Tara). Monte o álbum exclusivo desta loja puxando das pranchas, do catálogo ou criando novas fichas.
                </p>
              </div>
              <div className="cut-album-hdr-actions">
                <button
                  type="button"
                  className="btn btn-save"
                  data-testid="add-blank-cut-sheet-btn"
                  onClick={handleAddBlankCutSheet}
                >
                  ➕ Nova Ficha do Zero
                </button>
                <button
                  type="button"
                  className="btn btn-pb"
                  data-testid="sync-pb-cut-sheets-btn"
                  onClick={() => handleImportFromBoard('pb')}
                >
                  🥩 Puxar Cortes da Prancha B
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={handleRestoreOfficialModels}
                >
                  ⭐ Incluir 5 Modelos Oficiais
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={onOpenCatalog}
                >
                  📚 Ir ao Catálogo
                </button>
              </div>
            </div>

            <div className="cut-album-controls-grid">
              <div className="cut-album-control-box">
                <label htmlFor="cut-album-board-select">📥 Importar de qualquer Prancha da Loja:</label>
                <div className="cut-album-control-row">
                  <select
                    id="cut-album-board-select"
                    value={importBoardKey}
                    onChange={(e) => setImportBoardKey(e.target.value as BoardKey)}
                  >
                    <option value="pb">
                      🥩 Prancha B ({storeState.boards.pb.cols.length} Cols)
                    </option>
                    <option value="bov">
                      🐂 Bifeira ({storeState.boards.bov.cols.length} Cols)
                    </option>
                    <option value="sui">
                      🐷 Suínos ({storeState.boards.sui.cols.length} Cols)
                    </option>
                    <option value="ave">
                      🐔 Aves ({storeState.boards.ave.cols.length} Cols)
                    </option>
                    <option value="pa">
                      🐟 Prancha A ({storeState.boards.pa.cols.length} Cols)
                    </option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-green"
                    onClick={() => handleImportFromBoard(importBoardKey)}
                  >
                    📥 Puxar Cortes
                  </button>
                </div>
              </div>

              <div className="cut-album-control-box">
                <label htmlFor="cut-album-catalog-select">📚 Adicionar corte direto do Catálogo:</label>
                <div className="cut-album-control-row">
                  <select
                    id="cut-album-catalog-select"
                    value={selectedCatalogKey}
                    onChange={(e) => setSelectedCatalogKey(e.target.value)}
                  >
                    {catalog.map((item, idx) => (
                      <option key={`${item.c}-${item.n}-${idx}`} value={`${item.c}|${item.n}`}>
                        {item.c} — {item.n} ({item.t})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="add-catalog-cut-sheet-btn"
                    onClick={handleAddSelectedCatalogCut}
                  >
                    ➕ Incluir
                  </button>
                </div>
              </div>

              <div className="cut-album-control-box">
                <label htmlFor="cut-album-search">🔎 Filtrar Fichas desta Loja ({filteredCutSheets.length}):</label>
                <div className="cut-album-control-row">
                  <input
                    id="cut-album-search"
                    type="text"
                    value={cutSearch}
                    placeholder="Nome, código ou bandeja..."
                    onChange={(e) => setCutSearch(e.target.value)}
                  />
                  <select
                    aria-label="Filtrar proteína do álbum"
                    value={cutProteinFilter}
                    onChange={(e) => setCutProteinFilter(e.target.value as 'ALL' | CutProtein)}
                  >
                    <option value="ALL">Todas ({cutSheets.length})</option>
                    <option value="Bovinos">🐂 Bovinos</option>
                    <option value="Suínos">🐷 Suínos</option>
                    <option value="Aves">🐔 Aves</option>
                    <option value="Peixes/Outros">🐟 Outros</option>
                  </select>
                </div>
              </div>
            </div>

            {b34Summary.count > 0 && (
              <div className="cut-album-tare-bar">
                <span>
                  ⚖️ Tara nas Bandejas B3 e B4 do Álbum ({b34Summary.count} fichas):
                </span>
                <div className="cut-album-tare-actions">
                  <button
                    type="button"
                    className={`btn ${b34Summary.all12 ? 'btn-gold' : ''}`}
                    data-testid="bulk-tare-12-btn"
                    onClick={() => {
                      onUpdateCutSheets(applyBulkB3B4Tare(cutSheets, '12g'));
                      onNotify('⚖️ Tara 12g aplicada em todas as bandejas B3 e B4 do álbum!');
                    }}
                  >
                    B3 &amp; B4 com Tara 12g
                  </button>
                  <button
                    type="button"
                    className={`btn ${!b34Summary.all12 && b34Summary.hasStandard ? 'btn-gold' : ''}`}
                    data-testid="bulk-tare-standard-btn"
                    onClick={() => {
                      onUpdateCutSheets(applyBulkB3B4Tare(cutSheets, 'standard'));
                      onNotify('⚖️ Tara padrão restaurada (B3: 14g • B4: 18g).');
                    }}
                  >
                    Padrão (B3 14g · B4 18g)
                  </button>
                </div>
              </div>
            )}
          </div>

          {filteredCutSheets.length === 0 ? (
            <div className="completed-empty-state">
              <strong>Nenhuma ficha de corte neste filtro para {store.name}.</strong>
              <p>
                Clique em “⭐ Incluir 5 Modelos Oficiais”, “🥩 Puxar Cortes da Prancha B” ou “➕ Nova Ficha do Zero” para montar o álbum exclusivo desta loja.
              </p>
            </div>
          ) : (
            <div className="cut-sheets-stack">
              {filteredCutSheets.map((sheet, idx) => (
                <OfficialCutSheetCard
                  key={sheet.id}
                  sheet={sheet}
                  index={idx}
                  total={filteredCutSheets.length}
                  crestSrc={crestSrc}
                  onChange={handleUpdateSingleSheet}
                  onMove={handleMoveSheet}
                  onDuplicate={handleDuplicateSheet}
                  onDelete={handleDeleteSheet}
                  onNotify={onNotify}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {showCoverAndChapters && (
        <>
          <section className="book-extras-section">
            <div className="book-section-hdr">
              <div>
                <h3>🖼️ Galeria Complementar do Álbum ({extras.length} registros)</h3>
                <p>
                  Adicione fotos de Antes &amp; Depois, equipe da loja, câmara fria ou destaques da inauguração.
                </p>
              </div>
            </div>

            <div className="book-extra-upload no-print">
              <input
                type="text"
                aria-label="Título da foto extra"
                placeholder="Título (ex: Balcão Bifeira Pós-Implantação)"
                value={extraTitle}
                onChange={(e) => setExtraTitle(e.target.value)}
              />
              <select
                aria-label="Categoria do registro"
                value={extraCat}
                onChange={(e) => setExtraCat(e.target.value as BookExtraCategory)}
              >
                <option value="Antes">Antes</option>
                <option value="Depois">Depois</option>
                <option value="Equipe">Equipe</option>
                <option value="Destaque">Destaque</option>
              </select>
              <input
                type="text"
                aria-label="Legenda da foto extra"
                placeholder="Legenda ou observação opcional..."
                value={extraCaption}
                onChange={(e) => setExtraCaption(e.target.value)}
              />
              <label className="btn btn-gold" style={{ cursor: 'pointer' }}>
                {uploadingExtra ? '⏳ Processando...' : '➕ Adicionar Foto ao Álbum'}
                <input type="file" accept="image/*" hidden onChange={(e) => void handleExtraPhotoUpload(e)} />
              </label>
            </div>

            {extras.length === 0 ? (
              <div className="book-empty-extras">
                Nenhuma foto complementar adicionada ainda. Use o campo acima para incluir fotos de Antes, Depois ou da equipe da loja.
              </div>
            ) : (
              <div className="book-extras-grid">
                {extras.map((item) => {
                  const extraPhoto = bookExtraToPhotoState(item);
                  const handleExtraPhotoChange = (nextPhoto: PhotoState) => {
                    onUpdateExtraPhoto(applyPhotoStateToBookExtra(item, nextPhoto));
                  };
                  return (
                    <article key={item.id} className="book-extra-card">
                      <InteractivePhotoViewport
                        photo={extraPhoto}
                        alt={item.title}
                        className="book-extra-img-wrap"
                        onChangePhoto={handleExtraPhotoChange}
                        onNotify={onNotify}
                      />
                      <BookPhotoControlBar
                        label={item.title || 'foto extra'}
                        photo={extraPhoto}
                        compact
                        onChangePhoto={handleExtraPhotoChange}
                        onNotify={onNotify}
                      />
                      <div className="book-extra-body">
                      <div className="book-extra-meta">
                        <span>{item.category}</span>
                        {item.createdAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.createdAt}</span>
                          </>
                        )}
                      </div>
                      <strong>{item.title}</strong>
                      {item.caption && <p>{item.caption}</p>}
                      <button
                        type="button"
                        className="btn btn-red no-print"
                        style={{ marginTop: '6px', padding: '3px 8px', fontSize: '10px', alignSelf: 'flex-start' }}
                        onClick={() => onRemoveExtraPhoto(item.id)}
                      >
                        🗑️ Remover
                      </button>
                    </div>
                  </article>
                  );
                })}
              </div>
            )}
          </section>

          <footer className="book-sign-footer">
            <div className="book-align-summary">
              <strong>Status Operacional &amp; Alinhamento:</strong>{' '}
              {alignment.fullyAligned
                ? 'Prancha B, Ordem de Serviço, Liderança e Modo Açougueiro 100% alinhados.'
                : `OS: ${osCounts.Conferido} conferidos, ${osCounts.Abastecido} abastecidos, ${osCounts['Em Produção']} em produção, ${osCounts.Ruptura} em ruptura e ${osCounts['Em Aberto'] + osCounts.Pendente} em aberto/pendentes.`}
              {storeState.osMeta.obs ? ` Obs. OS: ${storeState.osMeta.obs}` : ''}
            </div>
            <div className="os-signs">
              <div className="sign-box">
                {storeState.osMeta.gerente || 'Gerente Geral (G1)'}
                <small>Validação Executiva do Book</small>
              </div>
              <div className="sign-box">
                {storeState.osMeta.pereciveis || 'Gerente de Perecíveis'}
                <small>Conformidade de Layout &amp; Sortimento</small>
              </div>
              <div className="sign-box">
                {storeState.osMeta.encarregado || storeState.osMeta.acougueiro || 'Encarregado / Açougueiro'}
                <small>Execução em Loja</small>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
};
