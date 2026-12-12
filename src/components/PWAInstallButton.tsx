import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Installa KRONO come Web App Desktop"
        className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 text-[#2563EB] shrink-0" />
        <span>Installa</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Installa KRONO su iOS"
          className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>iOS App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Installa su iPhone o iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-sm border border-[#6C7482] bg-[#EFF2F6] shadow-2xl overflow-hidden text-[#181C22]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold">
                  Installa su iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Chiudi guida installazione"
                  className="w-6 h-6 flex items-center justify-center rounded-sm bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <p className="text-xs text-slate-700 leading-relaxed">
                  1. Tocca il pulsante <strong className="text-[#0F172A]">Condividi</strong> nella barra di Safari.
                  <br />
                  2. Scorri e seleziona <strong className="text-[#0F172A]">Aggiungi alla schermata Home</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[34px] w-full rounded-sm bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-display font-bold cursor-pointer"
                >
                  Ho capito
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-sm border border-[#D97706] bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#92400E] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modalità Offline · Uso campioni e dati in cache</span>
    </div>
  );
};
