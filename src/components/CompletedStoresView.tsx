import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CompletedStoreRecord, StoreInfo, StoreState } from '../types';
import { computeStoreReadinessMetrics } from '../utils/completedStores';

export type WorkExportFormat = 'pdf' | 'pptx' | 'xlsx';

interface CompletedStoresViewProps {
  stores: StoreInfo[];
  currentStore: StoreInfo;
  currentStoreState: StoreState;
  records: CompletedStoreRecord[];
  pdfGenerating?: boolean;
  exportingWorkFormat?: WorkExportFormat | null;
  onConcludeCurrentStore: (completedBy: string, notes: string) => void;
  onReopenCurrentStore: () => void;
  onSwitchStore: (storeId: string) => void;
  onOpenStoreLayout: (record: CompletedStoreRecord, targetSection: 'pb' | 'book' | 'os') => void;
  onCloneLayoutToCurrent: (record: CompletedStoreRecord) => void;
  onExportRecordJson: (record: CompletedStoreRecord) => void;
  onExportCurrentWork: (format: WorkExportFormat, mode: 'loja' | 'rede') => void;
  onExportRecordWork: (record: CompletedStoreRecord, format: WorkExportFormat) => void;
  onRemoveRecord: (storeId: string) => void;
  onOpenMemoryCard?: () => void;
  onOpenAddStore?: () => void;
  checkpointsCount?: number;
  onPrint: () => void;
  onExportPdf: () => void;
}

export const CompletedStoresView: React.FC<CompletedStoresViewProps> = ({
  stores,
  currentStore,
  currentStoreState,
  records,
  pdfGenerating = false,
  exportingWorkFormat = null,
  onConcludeCurrentStore,
  onReopenCurrentStore,
  onSwitchStore,
  onOpenStoreLayout,
  onCloneLayoutToCurrent,
  onExportRecordJson,
  onExportCurrentWork,
  onExportRecordWork,
  onRemoveRecord,
  onOpenMemoryCard,
  onOpenAddStore,
  checkpointsCount = 0,
  onPrint,
  onExportPdf,
}) => {
  const defaultResp =
    currentStoreState.completion?.completedBy ||
    currentStoreState.osMeta.gerente ||
    currentStoreState.osMeta.encarregado ||
    '';

  const [completedBy, setCompletedBy] = useState(defaultResp);
  const [notes, setNotes] = useState(currentStoreState.completion?.notes || '');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setCompletedBy(
      currentStoreState.completion?.completedBy ||
        currentStoreState.osMeta.gerente ||
        currentStoreState.osMeta.encarregado ||
        ''
    );
    setNotes(currentStoreState.completion?.notes || '');
  }, [
    currentStore.id,
    currentStoreState.completion?.completedBy,
    currentStoreState.completion?.notes,
    currentStoreState.osMeta.gerente,
    currentStoreState.osMeta.encarregado,
  ]);

  const currentMetrics = useMemo(
    () => computeStoreReadinessMetrics(currentStoreState),
    [currentStoreState]
  );

  const completedStoreIds = useMemo(
    () => new Set(records.map((r) => r.storeId)),
    [records]
  );

  const isCurrentCompleted =
    currentStoreState.completion !== undefined
      ? Boolean(currentStoreState.completion.completed)
      : completedStoreIds.has(currentStore.id);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.storeName.toLowerCase().includes(q) ||
        r.completedBy.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        r.gerente.toLowerCase().includes(q)
    );
  }, [records, search]);

  const isBusy = pdfGenerating || exportingWorkFormat !== null;

  return (
    <div className="completed-container" data-testid="completed-stores-view">
      <div className="completed-toolbar no-print">
        <div className="bar-group">
          <span className="info-pill">
            🏆 Lojas Concluídas • {records.length} de {stores.length} lojas finalizadas
          </span>
        </div>
        <div className="bar-group">
          {onOpenMemoryCard && (
            <button
              type="button"
              className="btn btn-blue"
              onClick={onOpenMemoryCard}
              title="Abrir Memory Card offline, pontos de restauração e backup geral"
            >
              💾 Memory Card ({checkpointsCount})
            </button>
          )}
          <button type="button" className="btn btn-gold" onClick={onPrint}>
            🖨️ Imprimir
          </button>
          <button
            type="button"
            className="btn btn-green"
            data-testid="completed-toolbar-pdf"
            disabled={isBusy}
            onClick={onExportPdf}
            title="Baixar relatório visual da tela em PDF"
          >
            {pdfGenerating ? '⏳ PDF...' : '📄 Baixar PDF'}
          </button>
          <button
            type="button"
            className="btn btn-pptx"
            data-testid="completed-toolbar-pptx"
            disabled={isBusy}
            onClick={() => onExportCurrentWork('pptx', 'rede')}
            title="Gerar apresentação PowerPoint (.pptx) completa da entrega e rede"
          >
            {exportingWorkFormat === 'pptx' ? '⏳ PPTX...' : '📊 PowerPoint (.pptx)'}
          </button>
          <button
            type="button"
            className="btn btn-excel"
            data-testid="completed-toolbar-xlsx"
            disabled={isBusy}
            onClick={() => onExportCurrentWork('xlsx', 'rede')}
            title="Gerar planilha Excel (.xlsx) com pranchas, OS, fichas e lojas concluídas"
          >
            {exportingWorkFormat === 'xlsx' ? '⏳ Excel...' : '📗 Excel (.xlsx)'}
          </button>
        </div>
      </div>

      <section className="completed-header-card">
        <div className="completed-header-top">
          <div>
            <h2>🏆 Registro de Lojas Concluídas &amp; Layouts Salvos</h2>
            <p>
              Cada loja mantém seu próprio layout de pranchas, fotos, Ordem de Serviço e Book salvos de forma independente. Conclua a loja atual e salve os entregáveis em PDF, PowerPoint ou Excel.
            </p>
          </div>
          <div className="completed-counter-box">
            <span>Progresso da Rede</span>
            <strong data-testid="completed-network-count">
              {records.length}/{stores.length}
            </strong>
          </div>
        </div>

        <div className="completed-current-panel">
          <div className="completed-current-summary">
            <div className="completed-current-kicker">
              Loja Selecionada Agora · {isCurrentCompleted ? '✅ Concluída' : '⏳ Em Implantação'}
            </div>
            <h3>{currentStore.name}</h3>
            <div className="completed-metrics-inline">
              <span>{currentMetrics.totalFronts} frentes ({currentMetrics.totalMetersStr}m)</span>
              <span aria-hidden="true">·</span>
              <span>Ocupação {currentMetrics.occupancyPercent}%</span>
              <span aria-hidden="true">·</span>
              <span>
                Fotos {currentMetrics.boardPhotoCount ?? Math.min(5, currentMetrics.photoCount)}/5
                {currentMetrics.photoCount > (currentMetrics.boardPhotoCount ?? Math.min(5, currentMetrics.photoCount))
                  ? ` (+${currentMetrics.photoCount - (currentMetrics.boardPhotoCount ?? Math.min(5, currentMetrics.photoCount))} quadros)`
                  : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span>Fichas {currentMetrics.cutSheetCount ?? 0}</span>
              <span aria-hidden="true">·</span>
              <span>
                OS {currentMetrics.osDoneCount}/{currentMetrics.osTotalCount} conferidos
              </span>
            </div>
          </div>

          <div className="completed-form-grid no-print">
            <div>
              <label htmlFor="completed-by-input">Responsável / G1 da Entrega</label>
              <input
                id="completed-by-input"
                type="text"
                value={completedBy}
                placeholder="Nome do responsável ou gerente"
                onChange={(e) => setCompletedBy(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="completed-notes-input">Observação do Layout &amp; Serviços</label>
              <input
                id="completed-notes-input"
                type="text"
                value={notes}
                placeholder="Ex: Pranchas ajustadas, fotos aplicadas, OS conferida..."
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="completed-form-actions">
              <button
                type="button"
                className="btn btn-save"
                data-testid="conclude-current-store-btn"
                onClick={() => onConcludeCurrentStore(completedBy, notes)}
              >
                {isCurrentCompleted ? '🔄 Atualizar Loja Concluída' : '✅ Concluir & Salvar Loja'}
              </button>
              {isCurrentCompleted && (
                <button
                  type="button"
                  className="btn btn-warn"
                  onClick={onReopenCurrentStore}
                >
                  🔓 Reabrir Edição
                </button>
              )}
            </div>
          </div>

          <div className="completed-export-strip no-print">
            <span className="completed-export-lbl">📦 Salvar entrega desta loja:</span>
            <button
              type="button"
              className="btn btn-green"
              data-testid="current-export-pdf"
              disabled={isBusy}
              onClick={() => onExportCurrentWork('pdf', 'loja')}
              title="Salvar dossiê completo desta loja em PDF"
            >
              {exportingWorkFormat === 'pdf' ? '⏳ Gerando...' : '📄 PDF da Loja'}
            </button>
            <button
              type="button"
              className="btn btn-pptx"
              data-testid="current-export-pptx"
              disabled={isBusy}
              onClick={() => onExportCurrentWork('pptx', 'loja')}
              title="Salvar apresentação PowerPoint (.pptx) desta loja"
            >
              {exportingWorkFormat === 'pptx' ? '⏳ Gerando...' : '📊 PowerPoint (.pptx)'}
            </button>
            <button
              type="button"
              className="btn btn-excel"
              data-testid="current-export-xlsx"
              disabled={isBusy}
              onClick={() => onExportCurrentWork('xlsx', 'loja')}
              title="Salvar planilha Excel (.xlsx) completa desta loja"
            >
              {exportingWorkFormat === 'xlsx' ? '⏳ Gerando...' : '📗 Excel (.xlsx)'}
            </button>
          </div>
        </div>
      </section>

      <section className="completed-network-strip no-print" aria-label="Mapa de lojas da rede">
        <div className="completed-section-hdr">
          <h3>🏪 Todas as Lojas da Rede (Alterne sem perder o layout de nenhuma loja)</h3>
          {onOpenAddStore && (
            <button
              type="button"
              className="btn btn-green"
              data-testid="completed-add-store-btn"
              onClick={onOpenAddStore}
            >
              ➕ Adicionar Loja Nova
            </button>
          )}
        </div>
        <div className="completed-store-chips">
          {stores.map((s) => {
            const done = completedStoreIds.has(s.id);
            const active = s.id === currentStore.id;
            return (
              <button
                key={s.id}
                type="button"
                className={`completed-store-chip ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}
                onClick={() => onSwitchStore(s.id)}
                title={`Abrir layout da loja ${s.name}`}
              >
                <span>{done ? '✅' : '⏳'}</span>
                <span>{s.name.replace('Adonai Supermercados ', '').replace('Supermercado Adonai ', '')}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="completed-archive-section">
        <div className="completed-section-hdr">
          <h3>📁 Lojas Concluídas Arquivadas ({filteredRecords.length})</h3>
          <input
            type="text"
            aria-label="Filtrar lojas concluídas"
            className="no-print"
            value={search}
            placeholder="🔎 Filtrar por loja ou responsável..."
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredRecords.length === 0 ? (
          <div className="completed-empty-state">
            <strong>Nenhuma loja concluída encontrada.</strong>
            <p>
              Finalize a implantação da loja atual no painel acima clicando em “✅ Concluir &amp; Salvar Loja” para preservar seu layout exclusivo neste arquivo.
            </p>
          </div>
        ) : (
          <div className="completed-cards-grid">
            {filteredRecords.map((rec) => {
              const formattedDate = new Date(rec.completedAt).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              const isCurrent = rec.storeId === currentStore.id;

              return (
                <motion.article
                  key={rec.id}
                  className={`completed-store-card ${isCurrent ? 'is-current' : ''}`}
                  data-testid={`completed-card-${rec.storeId}`}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="completed-card-top">
                    <div>
                      <div className="completed-card-kicker">
                        <span>✅ Concluída</span>
                        <span aria-hidden="true">·</span>
                        <span>{formattedDate}</span>
                        {isCurrent && (
                          <>
                            <span aria-hidden="true">·</span>
                            <strong>Loja Aberta</strong>
                          </>
                        )}
                      </div>
                      <h4>{rec.storeName}</h4>
                      <p className="completed-card-addr">{rec.storeAddr}</p>
                    </div>
                  </div>

                  <div className="completed-card-metrics">
                    <div>
                      <span>Frentes / Metros</span>
                      <strong>
                        {rec.metrics.totalFronts} ({rec.metrics.totalMetersStr}m)
                      </strong>
                    </div>
                    <div>
                      <span>Ocupação</span>
                      <strong>{rec.metrics.occupancyPercent}%</strong>
                    </div>
                    <div>
                      <span>Fotos / Fichas</span>
                      <strong>
                        {rec.metrics.boardPhotoCount ?? Math.min(5, rec.metrics.photoCount)}/5
                        {rec.metrics.photoCount > (rec.metrics.boardPhotoCount ?? Math.min(5, rec.metrics.photoCount))
                          ? ` (+${rec.metrics.photoCount - (rec.metrics.boardPhotoCount ?? Math.min(5, rec.metrics.photoCount))})`
                          : ''}{' '}
                        · {rec.metrics.cutSheetCount ?? 0}
                      </strong>
                    </div>
                    <div>
                      <span>OS Conferida</span>
                      <strong>
                        {rec.metrics.osDoneCount}/{rec.metrics.osTotalCount}
                      </strong>
                    </div>
                  </div>

                  <div className="completed-card-team">
                    <span>
                      <b>Entrega:</b> {rec.completedBy}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <b>G1:</b> {rec.gerente || '---'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <b>Encarregado:</b> {rec.encarregado || '---'}
                    </span>
                  </div>

                  {rec.notes && <p className="completed-card-note">“{rec.notes}”</p>}

                  <div className="completed-card-actions no-print">
                    <button
                      type="button"
                      className="btn btn-pb"
                      onClick={() => onOpenStoreLayout(rec, 'pb')}
                    >
                      📂 Abrir Layout
                    </button>
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={() => onOpenStoreLayout(rec, 'book')}
                    >
                      📖 Ver Book
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onOpenStoreLayout(rec, 'os')}
                    >
                      📋 Ver OS
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        className="btn btn-green"
                        onClick={() => onCloneLayoutToCurrent(rec)}
                        title={`Copiar o layout de ${rec.storeName} para ${currentStore.name}`}
                      >
                        🧬 Usar como Base aqui
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-green"
                      data-testid={`card-export-pdf-${rec.storeId}`}
                      disabled={isBusy}
                      onClick={() => onExportRecordWork(rec, 'pdf')}
                      title={`Baixar dossiê PDF de ${rec.storeName}`}
                    >
                      📄 PDF
                    </button>
                    <button
                      type="button"
                      className="btn btn-pptx"
                      data-testid={`card-export-pptx-${rec.storeId}`}
                      disabled={isBusy}
                      onClick={() => onExportRecordWork(rec, 'pptx')}
                      title={`Baixar apresentação PowerPoint de ${rec.storeName}`}
                    >
                      📊 PPTX
                    </button>
                    <button
                      type="button"
                      className="btn btn-excel"
                      data-testid={`card-export-xlsx-${rec.storeId}`}
                      disabled={isBusy}
                      onClick={() => onExportRecordWork(rec, 'xlsx')}
                      title={`Baixar planilha Excel (.xlsx) de ${rec.storeName}`}
                    >
                      📗 Excel
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onExportRecordJson(rec)}
                    >
                      📤 JSON
                    </button>
                    <button
                      type="button"
                      className="btn btn-red"
                      onClick={() => onRemoveRecord(rec.storeId)}
                    >
                      🗑️ Remover
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
