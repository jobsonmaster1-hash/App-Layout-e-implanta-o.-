import React, { useMemo } from 'react';
import { BoardKey, CatalogItem, OSMeta, StoreInfo, StoreState } from '../types';
import { ChainStageKey } from '../utils/chainAlignment';
import { SUPERVISION_ROLE_GUIDE } from '../utils/osAlignment';
import {
  buildTechnicalMirrorReport,
  MirroredTaskRow,
  TECH_AUDIT_CHECKPOINTS,
} from '../utils/technicalMirror';
import { isMissingOrPendingCode } from '../utils/summaryMetrics';
import { BifeiraVisualMap } from './BifeiraVisualMap';
import { ChainAlignmentStrip } from './ChainAlignmentStrip';

interface TechnicalMirrorViewProps {
  store: StoreInfo;
  storeState: StoreState;
  catalog: CatalogItem[];
  isStoreCompleted: boolean;
  onMetaChange: (next: OSMeta) => void;
  onToggleCheck: (id: string, checked: boolean) => void;
  onSyncWithPranchaB: () => void;
  onSyncAllViews?: () => void;
  onNavigateChainStage?: (stage: ChainStageKey) => void;
  onGoToBoard: (boardKey: BoardKey) => void;
  onGoToOS: () => void;
  onGoToButcherList: () => void;
  onGoToLabels?: () => void;
  onPrint?: () => void;
  onExportPdf?: () => void;
}

const MIRROR_ROWS_PER_A4 = 40;

function chunkItems<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export const TechnicalMirrorView: React.FC<TechnicalMirrorViewProps> = ({
  store,
  storeState,
  catalog,
  onMetaChange,
  onSyncWithPranchaB,
  onSyncAllViews,
  onNavigateChainStage,
  onGoToBoard,
  onGoToOS,
  onGoToButcherList,
  onGoToLabels,
  onPrint,
  onExportPdf,
}) => {
  const report = useMemo(
    () => buildTechnicalMirrorReport(store, storeState, catalog),
    [store, storeState, catalog]
  );

  const osMeta = storeState.osMeta;

  const updateMetaField = <K extends keyof OSMeta>(field: K, value: OSMeta[K]) => {
    onMetaChange({ ...osMeta, [field]: value });
  };

  const taskPages: MirroredTaskRow[][] = useMemo(
    () => chunkItems(report.mirroredTasks, MIRROR_ROWS_PER_A4),
    [report.mirroredTasks]
  );

  // Sheet 1 (Project & Visual Map) + taskPages + Final Sheet (Standards & Governance)
  const totalSheets = 1 + taskPages.length + 1;

  return (
    <div className="tech-mirror-sheet is-multi-a4" data-testid="technical-mirror-view">
      {/* Screen-only navigation & chain controls */}
      <section
        className="os-doc-role-bar no-print"
        aria-label="Navegação dos 3 documentos operacionais"
      >
        <div className="os-doc-role-steps">
          <button
            type="button"
            className="os-doc-pill is-link"
            onClick={onGoToOS}
            title="Abrir Ordem de Serviço (OS)"
          >
            <span>1. Ordem de Serviço (OS)</span>
            <small>Planejamento Gerencial &amp; Equipe</small>
          </button>
          <span className="os-doc-arrow" aria-hidden="true">
            →
          </span>
          <button
            type="button"
            className="os-doc-pill is-link"
            onClick={onGoToButcherList}
            title="Abrir Modo Açougueiro"
          >
            <span>2. Modo Açougueiro</span>
            <small>Registro Operacional de Campo</small>
          </button>
          <span className="os-doc-arrow" aria-hidden="true">
            →
          </span>
          <div className="os-doc-pill is-current" aria-current="page">
            <span>3. Espelho Técnico (Atual)</span>
            <small>Padrão Premium • {totalSheets} Folhas A4</small>
          </div>
        </div>
        <div className="os-doc-export-actions">
          <button
            type="button"
            className="btn btn-pb"
            onClick={() => onGoToBoard(report.activeBoardKey)}
          >
            🥩 Ver {report.activeOsSourceLabel}
          </button>
          {onGoToLabels && (
            <button type="button" className="btn btn-gold" onClick={onGoToLabels}>
              🏷️ Etiquetas
            </button>
          )}
          {onExportPdf && (
            <button type="button" className="btn btn-pdf" onClick={onExportPdf}>
              📄 PDF ({totalSheets} A4)
            </button>
          )}
          {onPrint && (
            <button type="button" className="btn btn-print" onClick={onPrint}>
              🖨️ Imprimir ({totalSheets} A4)
            </button>
          )}
        </div>
      </section>

      <div className="no-print" style={{ marginBottom: '8px' }}>
        <ChainAlignmentStrip
          chain={report.chainAlignment}
          activeStage="espelho"
          onNavigate={onNavigateChainStage}
          onSyncAll={onSyncAllViews || onSyncWithPranchaB}
        />
      </div>

      {/* Screen-only quick metadata editor */}
      <section
        className="tech-card tech-governance-editor no-print"
        aria-label="Dados de identificação do documento técnico"
        style={{ marginBottom: '12px' }}
      >
        <div className="tech-card-hdr">
          <div>
            <h3>Identificação do Espelho Técnico — Padrão Premium</h3>
            <p>
              Especificação técnica de referência da unidade, consolidada sem itens em aberto.
              Atualize os dados institucionais abaixo para emissão nas {totalSheets} folhas A4.
            </p>
          </div>
          <span className="os-align-badge ok">✓ Padrão Premium • Consolidado</span>
        </div>
        <div className="tech-gov-grid">
          <div className="os-field">
            <label htmlFor="tech-os-num">Protocolo / Código</label>
            <input
              id="tech-os-num"
              type="text"
              value={osMeta.num}
              onChange={(e) => updateMetaField('num', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="tech-os-date">Vigência do Projeto</label>
            <input
              id="tech-os-date"
              type="date"
              value={osMeta.date}
              onChange={(e) => updateMetaField('date', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="tech-os-shift">Referência</label>
            <select
              id="tech-os-shift"
              value={osMeta.shift}
              onChange={(e) => updateMetaField('shift', e.target.value)}
            >
              <option>Padrão Permanente</option>
              <option>Implantação</option>
              <option>Manhã • Abertura</option>
              <option>Tarde • Reposição</option>
              <option>FDS / Churrasco</option>
            </select>
          </div>
          <div className="os-field">
            <label>Nível Gerencial</label>
            <div className="tech-level-toggle" role="group" aria-label="Nível do Gerente da Loja">
              <button
                type="button"
                data-testid="tech-level-g1"
                className={`tech-level-btn ${report.gerenteNivel === 'G1' ? 'is-active' : ''}`}
                aria-pressed={report.gerenteNivel === 'G1'}
                onClick={() => updateMetaField('gerenteNivel', 'G1')}
              >
                Gerente G1
              </button>
              <button
                type="button"
                data-testid="tech-level-g2"
                className={`tech-level-btn ${report.gerenteNivel === 'G2' ? 'is-active' : ''}`}
                aria-pressed={report.gerenteNivel === 'G2'}
                onClick={() => updateMetaField('gerenteNivel', 'G2')}
              >
                Gerente G2
              </button>
            </div>
          </div>
          <div className="os-field">
            <label htmlFor="tech-gerente">Gerente da Loja ({report.gerenteNivel})</label>
            <input
              id="tech-gerente"
              type="text"
              placeholder={`Nome do Gerente ${report.gerenteNivel}`}
              value={osMeta.gerente}
              onChange={(e) => updateMetaField('gerente', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="tech-pereciveis">Gerente de Perecíveis</label>
            <input
              id="tech-pereciveis"
              type="text"
              placeholder="Nome do Gerente de Perecíveis"
              value={osMeta.pereciveis}
              onChange={(e) => updateMetaField('pereciveis', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="tech-encarregado">Encarregado do Açougue</label>
            <input
              id="tech-encarregado"
              type="text"
              placeholder="Nome do Encarregado do Setor"
              value={osMeta.encarregado}
              onChange={(e) => updateMetaField('encarregado', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="tech-obs">Diretriz Técnica Geral</label>
            <input
              id="tech-obs"
              type="text"
              placeholder="Ex.: Padrão Premium permanente — ocupação integral e base exclusiva em vácuo"
              value={osMeta.obs}
              onChange={(e) => updateMetaField('obs', e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* ==================== FOLHA 1 DE N (A4) ==================== */}
      <article className="a4-doc-sheet a4-tech-sheet" data-a4-page={1}>
        <header className="tech-mirror-hdr a4-compact-hdr">
          <div className="tech-mirror-hdr-main">
            <span className="tech-mirror-kicker">
              DOCUMENTO TÉCNICO DE REFERÊNCIA • PADRÃO PREMIUM • ADONAI SUPERMERCADOS
            </span>
            <h2>ESPELHO TÉCNICO — {store.name.toUpperCase()}</h2>
            <p>
              Unidade: <b>{store.name}</b> • {store.addr} • Protocolo: <b>{report.osNum}</b>
            </p>
          </div>
          <div className="tech-mirror-hdr-side">
            <span className="tech-status-badge is-ready">
              ✓ PADRÃO PREMIUM • HOMOLOGADO
            </span>
            <div className="tech-hdr-meta-line">
              <span>Vigência: {report.osDate || 'Permanente'}</span>
              <span>Folha 1 de {totalSheets} (A4)</span>
            </div>
            <div className="tech-hdr-techs">
              Projeto Técnico: <strong>Jobson Alves · Kadu Oliveira</strong>
            </div>
          </div>
        </header>

        <section className="tech-kpi-grid is-a4-tight" aria-label="Indicadores do padrão premium">
          <div className="tech-kpi-box is-gold-ok">
            <span>Escopo Completo das 5 Pranchas</span>
            <strong>
              {report.totalProjectFronts} frentes · {report.totalProjectMeters}
            </strong>
            <small>Capacidade linear 100% planejada</small>
          </div>
          <div className="tech-kpi-box is-gold-ok">
            <span>Ocupação Padrão (Zero Furos)</span>
            <strong>
              100% ({report.totalCells}/{report.totalCells} pos.)
            </strong>
            <small>Meta permanente de exposição</small>
          </div>
          <div className="tech-kpi-box is-gold-ok">
            <span>Mix &amp; Fichas Técnicas</span>
            <strong>
              {report.catalogCount} SKUs · {report.totalCutSheets} fichas
            </strong>
            <small>{report.mirroredTasks.length} cortes espelhados</small>
          </div>
          <div className="tech-kpi-box is-gold-ok">
            <span>Situação Documental</span>
            <strong>8/8 Pilares Homologados</strong>
            <small>✓ Especificação integral vigente</small>
          </div>
        </section>

        <section className="tech-card is-a4-tight" aria-label="Arquitetura das 5 pranchas">
          <div className="tech-card-hdr">
            <div>
              <h3>1. Arquitetura Oficial das 5 Pranchas (Especificação de Montagem)</h3>
            </div>
            <span className="a4-ok-chip">✓ 5/5 Pranchas Definidas</span>
          </div>
          <div className="a4-table-scroll">
          <table className="tech-boards-table is-a4-compact">
            <thead>
              <tr>
                <th style={{ width: '40%' }}>Módulo / Prancha</th>
                <th style={{ width: '10%' }}>Colunas</th>
                <th style={{ width: '9%' }}>Linhas</th>
                <th style={{ width: '12%' }}>Metragem</th>
                <th style={{ width: '13%' }}>Meta Ocup.</th>
                <th style={{ width: '16%' }}>Status Projeto</th>
              </tr>
            </thead>
            <tbody>
              {report.boardsSummary.map((b) => (
                <tr key={b.key}>
                  <td>
                    <strong>{b.label}</strong>
                    <div className="tech-sub-meta">{b.title}</div>
                  </td>
                  <td className="tech-num">{b.colsCount}</td>
                  <td className="tech-num">{b.rowsCount}</td>
                  <td className="tech-num">{b.meterageLabel}</td>
                  <td className="tech-num">
                    <strong>100%</strong> ({b.totalCells} pos.)
                  </td>
                  <td className="tech-num">
                    <span className="tech-task-status is-done">✓ Padrão Premium</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="tech-tray-strip is-a4-tight" aria-label="Distribuição ideal por bandeja">
            <span className="tech-tray-title">
              Mix Padrão ({report.activeOsSourceLabel}):
            </span>
            {report.trayDistribution.map((item) => (
              <span key={item.tray} className="tech-tray-chip">
                <span className={`tray-badge ${item.tray}`}>{item.tray}</span>
                <strong>
                  {item.fronts} fr. ({item.pct}%)
                </strong>
              </span>
            ))}
          </div>
        </section>

        <div className="tech-visual-wrap is-a4-tight">
          <BifeiraVisualMap
            board={report.activeBoard}
            osTasks={[]}
            compact
            mode="blueprint"
            onGoToBoard={() => onGoToBoard(report.activeBoardKey)}
            title={`2. Mapa Ilustrativo Padrão Premium — ${store.name} (${report.activeOsSourceLabel})`}
            subtitle="Distribuição técnica de referência por porta, posição e linha de exposição."
          />
        </div>

        <section className="tech-card is-a4-tight" aria-label="Resumo das 5 etapas do processo padrão">
          <div className="tech-card-hdr">
            <div>
              <h3>3. Fluxo Operacional Padrão (5 Etapas de Execução)</h3>
            </div>
            <span className="a4-ok-chip">✓ Fluxo Estruturado</span>
          </div>
          <div className="butcher-roadmap-grid is-tech-compact">
            {report.butcherTaskMap.stages.map((st) => (
              <div
                key={st.id}
                className="butcher-roadmap-step is-tech-step"
                style={{ borderTopColor: st.accentColor }}
              >
                <div className="butcher-roadmap-top">
                  <span style={{ background: st.accentColor }}>Etapa {st.stepNumber}</span>
                  <small>{st.timeWindow}</small>
                </div>
                <strong>{st.title}</strong>
                <p>
                  {st.totalTasks} cortes • {st.totalFronts} frt.
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer className="a4-sheet-footer">
          <span>
            Adonai Supermercados • Espelho Técnico (Padrão Premium) • {store.name}
          </span>
          <strong>
            Folha 1 de {totalSheets} • A4 (210 × 297 mm)
          </strong>
        </footer>
      </article>

      {/* ==================== FOLHAS 2..K (A4) — RELAÇÃO INTEGRAL ==================== */}
      {taskPages.map((pageRows, pageIdx) => {
        const sheetNum = 2 + pageIdx;
        const startItem = pageIdx * MIRROR_ROWS_PER_A4 + 1;
        const endItem = startItem + pageRows.length - 1;
        return (
          <article
            key={`tech-items-page-${pageIdx}`}
            className="a4-doc-sheet a4-tech-sheet"
            data-a4-page={sheetNum}
            data-testid={pageIdx === 0 ? 'tech-mirror-tasks-section' : undefined}
          >
            <header className="a4-mini-hdr">
              <div>
                <span className="a4-mini-kicker">
                  ESPELHO TÉCNICO — RELAÇÃO INTEGRAL PADRÃO PREMIUM ({report.activeOsSourceLabel})
                </span>
                <h3>
                  4. Especificação de Exposição — Itens {startItem} a {endItem} de{' '}
                  {report.mirroredTasks.length} ({report.butcherTaskMap.allTasksFronts} frentes)
                </h3>
              </div>
              <div className="a4-mini-right">
                <span className="tech-status-badge is-ready">✓ 100% ESPELHADO</span>
                <small>
                  {store.name} • Folha {sheetNum} de {totalSheets}
                </small>
              </div>
            </header>

            <div className="a4-table-scroll">
            <table className="tech-boards-table tech-mirror-tasks-table is-a4-rows">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>Et.</th>
                  <th style={{ width: '22%' }}>Posição (Porta / Linha)</th>
                  <th style={{ width: '13%' }}>Sentido</th>
                  <th style={{ width: '8%' }}>Cód.</th>
                  <th style={{ width: '27%' }}>Corte / Especificação Padrão</th>
                  <th style={{ width: '7%' }}>Emb.</th>
                  <th style={{ width: '5%' }}>Frt.</th>
                  <th style={{ width: '13%' }}>Conformidade</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.key}>
                    <td className="tech-num">
                      <strong>E{row.stageNumber}</strong>
                    </td>
                    <td className="a4-pos-cell">{row.positions.join(', ')}</td>
                    <td className="a4-ori-cell">{row.orientationShort}</td>
                    <td className="tech-num">
                      <strong>
                        {isMissingOrPendingCode(row.code) || /criar/i.test(row.code)
                          ? 'PLU'
                          : row.code}
                      </strong>
                    </td>
                    <td className="a4-cut-cell">
                      <strong>{row.name.replace(/\*+$/, '')}</strong>
                    </td>
                    <td className="tech-num">
                      <span className={`tray-badge ${row.tray}`}>{row.tray}</span>
                    </td>
                    <td className="tech-num">
                      <strong>{row.fronts}</strong>
                    </td>
                    <td className="tech-num">
                      <span className="tech-task-status is-done">✓ Padrão Premium</span>
                    </td>
                  </tr>
                ))}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: '#64748b', padding: '16px' }}>
                      Nenhum corte cadastrado nesta prancha.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>

            <footer className="a4-sheet-footer">
              <span>
                Relação Integral Padrão Premium • Posicionamento oficial e ocupação integral • {store.name}
              </span>
              <strong>
                Folha {sheetNum} de {totalSheets} • A4 (210 × 297 mm)
              </strong>
            </footer>
          </article>
        );
      })}

      {/* ==================== FOLHA FINAL (A4) — DIRETRIZES & GOVERNANÇA ==================== */}
      <article className="a4-doc-sheet a4-tech-sheet" data-a4-page={totalSheets}>
        <header className="a4-mini-hdr">
          <div>
            <span className="a4-mini-kicker">
              ESPELHO TÉCNICO — DIRETRIZES DE QUALIDADE, GOVERNANÇA &amp; REFERÊNCIA PERMANENTE
            </span>
            <h3>5. Diretrizes Técnicas &amp; Matriz de Responsabilidades ({store.name})</h3>
          </div>
          <div className="a4-mini-right">
            <span className="tech-status-badge is-ready">✓ 8/8 PILARES HOMOLOGADOS</span>
            <small>
              Protocolo {report.osNum} • Folha {totalSheets} de {totalSheets}
            </small>
          </div>
        </header>

        <section className="tech-card is-a4-tight" aria-label="8 pilares técnicos definidos">
          <div className="tech-card-hdr">
            <div>
              <h3>Padrão Técnico Corporativo — 8 Pilares da Boutique de Carnes</h3>
              <p>
                Parâmetros oficiais que regem a operação diária do setor, consolidados na íntegra
                sob o Padrão Premium.
              </p>
            </div>
            <strong className="tech-audit-progress is-gold-ok">8/8 Homologados (100%)</strong>
          </div>
          <div className="a4-table-scroll">
          <table className="tech-audit-table is-a4-compact">
            <thead>
              <tr>
                <th style={{ width: '24%' }}>Pilar Técnico</th>
                <th style={{ width: '44%' }}>Diretriz Oficial &amp; Critério de Verificação</th>
                <th style={{ width: '18%' }}>Responsáveis</th>
                <th style={{ width: '14%' }}>Situação</th>
              </tr>
            </thead>
            <tbody>
              {TECH_AUDIT_CHECKPOINTS.map((cp) => (
                <tr key={cp.id} className="is-approved">
                  <td>
                    <strong>{cp.category}</strong>
                  </td>
                  <td>
                    <div className="tech-audit-criterion">{cp.criterion}</div>
                    <div className="tech-audit-guide">{cp.manualVerificationGuide}</div>
                  </td>
                  <td className="tech-audit-roles">{cp.responsibleRoles}</td>
                  <td className="tech-num">
                    <span className="tech-task-status is-done">✓ Padrão 100%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>

        <section className="tech-card is-a4-tight" aria-label="Matriz de governança alinhada">
          <div className="tech-card-hdr">
            <div>
              <h3>6. Papel de Cada Envolvido na Manutenção do Padrão</h3>
            </div>
          </div>
          <div className="os-supervision-matrix is-a4-3col">
            {SUPERVISION_ROLE_GUIDE.map((spec) => (
              <div key={spec.id} className="os-sup-card is-a4-compact">
                <div className="os-sup-head">
                  <strong>{spec.roleTitle}</strong>
                  <span className="os-sup-badge">{spec.badge}</span>
                </div>
                <p className="os-sup-scope">{spec.scopeSummary}</p>
                <p className="os-sup-focus">
                  <b>Referência diária:</b> {spec.fieldInspectionFocus}
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer
          className="os-footer tech-sign-footer is-a4-tight"
          data-testid="tech-mirror-signatures"
        >
          <div className="tech-sign-declaration">
            <strong>Termo de Referência Técnica:</strong> O presente documento consolida o{' '}
            <b>Padrão Premium</b> da Boutique de Carnes do Adonai Supermercados — unidade{' '}
            <b>{store.name}</b> — constituindo base normativa para o controle operacional diário
            (Modo Açougueiro) e para o acompanhamento gerencial (Ordem de Serviço).
            {osMeta.obs?.trim() ? (
              <>
                <br />
                <b>Diretriz da Unidade:</b> {osMeta.obs}
              </>
            ) : null}
          </div>

          <div className="os-signs os-signs-4">
            <div className="sign-box">
              Gerente da Loja ({report.gerenteNivel})
              <small>{osMeta.gerente?.trim() || 'Referência Gerencial'}</small>
              <small className="sign-level-row">✓ Documento Disponibilizado</small>
            </div>
            <div className="sign-box">
              Gerente de Perecíveis
              <small>{osMeta.pereciveis?.trim() || 'Mix, Câmara & Qualidade'}</small>
              <small className="sign-level-row">✓ Padrão Vigente</small>
            </div>
            <div className="sign-box">
              Encarregado do Açougue
              <small>{osMeta.encarregado?.trim() || 'Execução & Liderança'}</small>
              <small className="sign-level-row">✓ Espelho Ativo</small>
            </div>
            <div className="sign-box">
              Equipe Técnica
              <small>Jobson Alves · Kadu Oliveira</small>
              <small className="sign-level-row">✓ Projeto Consolidado</small>
            </div>
          </div>
        </footer>

        <footer className="a4-sheet-footer">
          <span>
            Adonai Supermercados • Espelho Técnico (Padrão Premium) • {store.name}
          </span>
          <strong>
            Folha {totalSheets} de {totalSheets} • A4 (210 × 297 mm)
          </strong>
        </footer>
      </article>
    </div>
  );
};
