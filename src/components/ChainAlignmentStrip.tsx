import React from 'react';
import { ChainStageKey, FullChainAlignmentReport } from '../utils/chainAlignment';

interface ChainAlignmentStripProps {
  chain: FullChainAlignmentReport;
  activeStage: ChainStageKey;
  compact?: boolean;
  onNavigate?: (stage: ChainStageKey) => void;
  onSyncAll?: () => void;
}

export const ChainAlignmentStrip: React.FC<ChainAlignmentStripProps> = ({
  chain,
  activeStage,
  compact = false,
  onNavigate,
  onSyncAll,
}) => {
  return (
    <section
      className={`chain-strip ${chain.allAligned ? 'is-ok' : 'is-warn'} ${compact ? 'is-compact' : ''}`}
      aria-label="Sincronização em cadeia entre Bifeira, Resumo, Açougueiro, OS e Espelho Técnico"
      data-testid="chain-alignment-strip"
    >
      <div className="chain-strip-nodes">
        {chain.links.map((link, idx) => {
          const isCurrent = link.key === activeStage;
          const labelText = `${link.itemsCount}${link.manualCount > 0 ? '*' : ''}`;
          const content = (
            <>
              <span className="chain-node-icon" aria-hidden="true">
                {link.ok ? '✓' : '⚠'}
              </span>
              <span className="chain-node-label">{link.label}</span>
              <span className="chain-node-count">
                {compact ? labelText : `${link.itemsCount} · ${link.frontsCount}f`}
              </span>
            </>
          );

          return (
            <React.Fragment key={link.key}>
              {onNavigate ? (
                <button
                  type="button"
                  className={`chain-node ${link.ok ? 'is-ok' : 'is-warn'} ${isCurrent ? 'is-current' : ''}`}
                  title={link.detail}
                  onClick={() => onNavigate(link.key)}
                  data-testid={`chain-node-${link.key}`}
                >
                  {content}
                </button>
              ) : (
                <span
                  className={`chain-node ${link.ok ? 'is-ok' : 'is-warn'} ${isCurrent ? 'is-current' : ''}`}
                  title={link.detail}
                  data-testid={`chain-node-${link.key}`}
                >
                  {content}
                </span>
              )}
              {idx < chain.links.length - 1 && (
                <span className="chain-arrow" aria-hidden="true">
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      <div className="chain-strip-right">
        {!compact && <span className="chain-strip-msg">{chain.summaryMessage}</span>}
        {onSyncAll && !chain.allAligned && (
          <button
            type="button"
            className="chain-sync-btn no-print"
            data-testid="chain-sync-all-btn"
            onClick={onSyncAll}
          >
            🔗 Sincronizar Cadeia
          </button>
        )}
      </div>
    </section>
  );
};
