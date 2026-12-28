import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-offline-indicator"
      className="fixed bottom-4 left-4 z-[9990] flex items-center gap-2 rounded-lg border border-amber-300 bg-[#0e223d] px-3 py-2 text-xs font-bold text-amber-300 shadow-xl no-print"
    >
      <WifiOff size={14} aria-hidden="true" />
      <span>Sem conexão — usando dados salvos neste aparelho.</span>
    </div>
  );
};
