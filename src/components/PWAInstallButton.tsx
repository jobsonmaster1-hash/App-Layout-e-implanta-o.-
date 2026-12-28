import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        className="btn btn-gold no-print"
        data-testid="pwa-install-btn"
        onClick={() => void install()}
        title="Instalar o Adonai Studio como aplicativo neste aparelho"
        style={{ padding: '3px 9px', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
      >
        <Download size={12} aria-hidden="true" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className="btn btn-gold no-print"
          data-testid="pwa-install-ios-btn"
          onClick={() => setShowIOSGuide(true)}
          title="Ver como instalar o Adonai Studio no iPhone ou iPad"
          style={{ padding: '3px 9px', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          <Download size={12} aria-hidden="true" />
          <span>Instalar App</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 no-print"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-ios-title"
              className="w-full max-w-sm rounded-xl border border-amber-400/60 bg-white p-5 text-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 id="pwa-ios-title" className="text-base font-extrabold text-[#0e223d]">
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções"
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X size={18} />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0e223d] text-[11px] font-bold text-[#ffd400]">
                    1
                  </span>
                  <span>
                    Toque em <strong>Compartilhar</strong>{' '}
                    <Share size={14} className="inline align-text-bottom text-sky-600" aria-hidden="true" />{' '}
                    na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0e223d] text-[11px] font-bold text-[#ffd400]">
                    2
                  </span>
                  <span>
                    Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#0e223d] py-2 text-sm font-bold text-white hover:bg-[#16345c]"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
