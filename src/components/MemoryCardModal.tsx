import React, { useEffect, useState } from 'react';
import { STORES } from '../data/adonaiData';
import { StoreInfo } from '../types';
import {
  MemoryCardDiagnostics,
  MemoryCardStats,
  MemoryCheckpoint,
  StoreCardSummary,
} from '../utils/memoryCard';

interface MemoryCardModalProps {
  open: boolean;
  stores?: StoreInfo[];
  currentStoreId: string;
  checkpoints: MemoryCheckpoint[];
  stats: MemoryCardStats;
  diagnostics: MemoryCardDiagnostics;
  storeSummaries: StoreCardSummary[];
  onClose: () => void;
  onRefreshDiagnostics: () => Promise<void> | void;
  onCreateRestorePoint: (label?: string) => Promise<unknown>;
  onRestoreCheckpoint: (id: string) => Promise<boolean>;
  onDeleteCheckpoint: (id: string) => Promise<void>;
  onExportMemoryCard: () => void;
  onImportMemoryCardFile: (rawText: string) => Promise<boolean>;
  onSwitchStore: (storeId: string) => void;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '---';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(isoOrMs: string | number): string {
  if (!isoOrMs) return 'Padrão de fábrica';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '---';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MemoryCardModal: React.FC<MemoryCardModalProps> = ({
  open,
  stores = STORES,
  currentStoreId,
  checkpoints,
  stats,
  diagnostics,
  storeSummaries,
  onClose,
  onRefreshDiagnostics,
  onCreateRestorePoint,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
  onExportMemoryCard,
  onImportMemoryCardFile,
  onSwitchStore,
}) => {
  const [labelInput, setLabelInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPendingRestoreId(null);
      void onRefreshDiagnostics();
    }
  }, [open, onRefreshDiagnostics]);

  if (!open) return null;

  const activeStoreName =
    stores.find((s) => s.id === currentStoreId)?.name || currentStoreId;

  const handleCreate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onCreateRestorePoint(labelInput.trim() || undefined);
      setLabelInput('');
      await onRefreshDiagnostics();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await onRestoreCheckpoint(id);
      setPendingRestoreId(null);
      await onRefreshDiagnostics();
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = String(ev.target?.result || '');
      if (!text) return;
      setBusy(true);
      try {
        await onImportMemoryCardFile(text);
        await onRefreshDiagnostics();
      } finally {
        setBusy(false);
      }
    };
    reader.readAsText(file);
  };

  const lsPct = Math.min(
    100,
    Math.round((diagnostics.localStorageBytes / (4.8 * 1024 * 1024)) * 100)
  );

  return (
    <div
      className="modal-backdrop open"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-card-modal-title"
      data-testid="memory-card-modal"
    >
      <div className="modal modal-memory-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3 id="memory-card-modal-title">
            💾 Memory Card Offline — Proteção Total de Lojas &amp; Fotos
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar Memory Card">
            ✖
          </button>
        </div>

        <div className="modal-body memory-card-body">
          <div className="memory-kpi-grid">
            <div className="memory-kpi-card">
              <span>Cofre Offline (IndexedDB)</span>
              <strong>{diagnostics.idbAvailable ? '🟢 Ativo (Alta Capacidade)' : '🟡 Fallback Local'}</strong>
              <small>
                Uso IDB: {formatBytes(diagnostics.idbUsageBytes)} · Cache rápido: {formatBytes(diagnostics.localStorageBytes)} ({lsPct}%)
              </small>
            </div>
            <div className="memory-kpi-card">
              <span>Lojas Protegidas</span>
              <strong>
                {stats.savedStoreCount} / {stores.length} slots
              </strong>
              <small>{stats.completedCount} loja(s) concluída(s) c/ snapshot integral</small>
            </div>
            <div className="memory-kpi-card">
              <span>Mídias &amp; Fichas Salvas</span>
              <strong>
                {stats.totalPhotosCount} foto(s) · {stats.totalCutSheetsCount} ficha(s)
              </strong>
              <small>{stats.customCatalogCount} corte(s) personalizado(s) no catálogo</small>
            </div>
            <div className="memory-kpi-card is-highlight">
              <span>Pontos de Restauração</span>
              <strong data-testid="memory-card-checkpoints-count">
                {checkpoints.length} / 20
              </strong>
              <small>Arquivo completo estim.: {formatBytes(stats.payloadSizeBytes)}</small>
            </div>
          </div>

          <section className="memory-actions-box">
            <div className="memory-create-row">
              <input
                type="text"
                data-testid="memory-card-label-input"
                value={labelInput}
                placeholder={`Nome do ponto (ex: Pré-inauguração ${activeStoreName})`}
                onChange={(e) => setLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate();
                }}
              />
              <button
                type="button"
                className="btn btn-save"
                data-testid="memory-card-create-btn"
                disabled={busy}
                onClick={() => void handleCreate()}
              >
                {busy ? '⏳ Salvando...' : '💾 Criar Ponto de Restauração'}
              </button>
            </div>
            <div className="memory-transfer-row">
              <button
                type="button"
                className="btn btn-blue"
                data-testid="memory-card-export-btn"
                onClick={onExportMemoryCard}
              >
                📤 Exportar Memory Card (.adonaicard.json)
              </button>
              <label className="btn btn-gold" style={{ cursor: 'pointer' }}>
                📥 Restaurar Arquivo (.adonaicard.json / .json)
                <input
                  type="file"
                  accept=".json,.adonaicard.json"
                  hidden
                  onChange={handleImportFile}
                />
              </label>
            </div>
          </section>

          <section className="memory-section">
            <div className="memory-section-hdr">
              <h4>🕒 Pontos de Restauração Gravados ({checkpoints.length})</h4>
              <span>Qualquer restauração cria antes um ponto automático de segurança.</span>
            </div>
            {checkpoints.length === 0 ? (
              <div className="memory-empty">
                Nenhum ponto gravado ainda. Clique em “💾 Criar Ponto de Restauração” ou conclua uma loja para congelar um marco completo com fotos, etiquetas, OS e Bifeira.
              </div>
            ) : (
              <div className="memory-checkpoints-list" data-testid="memory-checkpoints-list">
                {checkpoints.map((cp) => (
                  <div key={cp.id} className="memory-checkpoint-row">
                    <div className="memory-cp-info">
                      <div className="memory-cp-title">
                        <span className={`memory-cp-badge ${cp.kind}`}>
                          {cp.kind === 'manual' ? 'Manual' : 'Auto'}
                        </span>
                        <strong>{cp.label}</strong>
                      </div>
                      <div className="memory-cp-meta">
                        <span>{formatDateTime(cp.createdAt)}</span>
                        <span>• {cp.storeIds.length} loja(s)</span>
                        <span>• {cp.completedCount} concluída(s)</span>
                        <span>• {cp.totalFrontsActive} frt. ativa</span>
                        <span>• {formatBytes(cp.payloadSizeBytes)}</span>
                      </div>
                    </div>
                    <div className="memory-cp-actions">
                      {pendingRestoreId === cp.id ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-warn"
                            disabled={busy}
                            onClick={() => void handleConfirmRestore(cp.id)}
                          >
                            ✅ Confirmar Restauração
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setPendingRestoreId(null)}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-blue"
                            disabled={busy}
                            onClick={() => setPendingRestoreId(cp.id)}
                          >
                            ⏮️ Restaurar
                          </button>
                          <button
                            type="button"
                            className="btn btn-red"
                            disabled={busy}
                            onClick={() => void onDeleteCheckpoint(cp.id)}
                            aria-label={`Excluir ponto ${cp.label}`}
                          >
                            🗑️
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="memory-section">
            <div className="memory-section-hdr">
              <h4>🏪 Mapa dos {stores.length} Slots de Lojas no Memory Card</h4>
              <span>Cada loja possui slot independente sem conflitos.</span>
            </div>
            <div className="memory-stores-grid">
              {storeSummaries.map((st) => {
                const isActive = st.storeId === currentStoreId;
                return (
                  <div
                    key={st.storeId}
                    className={`memory-store-slot ${isActive ? 'is-active' : ''} ${
                      st.isCompleted ? 'is-done' : ''
                    }`}
                  >
                    <div className="memory-slot-top">
                      <strong>
                        {st.storeName
                          .replace('Adonai Supermercados ', '')
                          .replace('Supermercado Adonai ', '')}
                      </strong>
                      <span>
                        {st.isCompleted ? '✅ Concluída' : st.hasCustomSaved ? '💾 Salvo' : '📄 Base'}
                      </span>
                    </div>
                    <div className="memory-slot-metrics">
                      <span>{st.totalFronts} frt · {st.occupancyPercent}%</span>
                      <span>
                        {st.photoCount} foto(s) · OS {st.osDoneCount}/{st.osTotalCount}
                      </span>
                    </div>
                    <div className="memory-slot-foot">
                      <small>{formatDateTime(st.updatedAtMs)}</small>
                      {!isActive ? (
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 7px', fontSize: '10px' }}
                          onClick={() => {
                            onSwitchStore(st.storeId);
                            onClose();
                          }}
                        >
                          Abrir
                        </button>
                      ) : (
                        <span className="memory-active-tag">Em edição</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
