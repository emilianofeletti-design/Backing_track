import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  Play,
  Download,
  RotateCcw,
  Upload,
  Check,
  Loader2,
  Library,
} from 'lucide-react';
import { audioEngine } from '../audio/sampleEngine';
import { FREE_SAMPLE_CATALOG, FreeCatalogSample } from '../audio/realSampleManifest';
import { TRACK_METADATA } from '../audio/presets';
import { DrumTrackId } from '../types/audio';

interface FreeSampleBrowserModalProps {
  isOpen: boolean;
  initialTrack: DrumTrackId;
  customVoices: Record<string, string>;
  onClose: () => void;
  onAssigned: (voice: DrumTrackId, sampleLabel: string) => void;
  onResetVoice: (voice: DrumTrackId) => void;
  onUploadLocalFile: (voice: DrumTrackId) => void;
}

const SOURCE_FILTERS = [
  'Tutti',
  'AVL Studio',
  'OSDK',
  'Pearl Master',
  'LM-2',
  'TR-909',
  'TR-808',
  'CR-78',
  'MRK-2',
];

export const FreeSampleBrowserModal: React.FC<FreeSampleBrowserModalProps> = ({
  isOpen,
  initialTrack,
  customVoices,
  onClose,
  onAssigned,
  onResetVoice,
  onUploadLocalFile,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<DrumTrackId>(initialTrack);
  const [sourceFilter, setSourceFilter] = useState<string>('Tutti');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedTrack(initialTrack);
      setErrorMsg(null);
    }
  }, [isOpen, initialTrack]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredSamples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FREE_SAMPLE_CATALOG.filter((item) => {
      if (!showAllTracks && q.length === 0 && item.voice !== selectedTrack) {
        return false;
      }
      if (sourceFilter !== 'Tutti' && item.source !== sourceFilter) {
        return false;
      }
      if (q.length > 0) {
        const hay = `${item.name} ${item.source} ${item.voice}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedTrack, sourceFilter, searchQuery, showAllTracks]);

  if (!isOpen) return null;

  const activeTrackMeta = TRACK_METADATA.find((t) => t.id === selectedTrack);
  const activeCustomName = customVoices[selectedTrack];

  const handlePreview = async (item: FreeCatalogSample) => {
    setErrorMsg(null);
    setLoadingId(item.id);
    try {
      const ok = await audioEngine.previewCatalogSample(item.path, selectedTrack, 0.9);
      if (!ok) {
        setErrorMsg(`Impossibile scaricare l'anteprima di "${item.name}".`);
      }
    } finally {
      setLoadingId(null);
    }
  };

  const handleAssign = async (item: FreeCatalogSample) => {
    setErrorMsg(null);
    setAssigningId(item.id);
    try {
      const ok = await audioEngine.loadCatalogSampleForVoice(selectedTrack, item.path);
      if (ok) {
        onAssigned(selectedTrack, item.name);
      } else {
        setErrorMsg(`Errore nel caricamento del campione "${item.name}".`);
      }
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Campioni WAV Free"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-sm border border-[#6C7482] bg-[#E8ECF1] shadow-2xl overflow-hidden text-[#181C22]">
        {/* Band-in-a-Box Blue Title Bar */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Library className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <h3 className="font-display text-sm font-bold truncate">
              Libreria Campioni Batteria WAV Free ({FREE_SAMPLE_CATALOG.length} suoni)
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria campioni"
            className="w-7 h-7 rounded-sm bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Track Tabs */}
        <div className="px-3.5 py-2.5 border-b border-[#B3BAC4] bg-[#EFF2F6] flex flex-col gap-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-medium text-slate-700">
              Traccia di destinazione:{' '}
              <strong className="text-[#1D4ED8]">{activeTrackMeta?.name}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              {activeCustomName && (
                <button
                  type="button"
                  onClick={() => onResetVoice(selectedTrack)}
                  className="min-h-[30px] px-2.5 rounded-sm border border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#FEE2E2]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina Kit ({activeCustomName})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onUploadLocalFile(selectedTrack)}
                className="min-h-[30px] px-2.5 rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E293B] flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Carica WAV/MP3 Locale</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {TRACK_METADATA.map((t) => {
              const isSelected = t.id === selectedTrack;
              const hasCustom = Boolean(customVoices[t.id]);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTrack(t.id)}
                  className={`min-h-[30px] px-2.5 rounded-sm border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                  }`}
                >
                  <span className="font-mono-tabular font-bold">{t.shortName}</span>
                  <span>{t.name.split(' ')[0]}</span>
                  {hasCustom && (
                    <span
                      className={`text-[10px] font-mono-tabular ${
                        isSelected ? 'text-blue-100' : 'text-[#2563EB]'
                      }`}
                    >
                      *
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Source Filters */}
        <div className="px-3.5 py-2.5 border-b border-[#B3BAC4] bg-[#E8ECF1] flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca campione (es. Paiste, 909, Pearl, OSDK, Cowbell)..."
                className="w-full min-h-[34px] pl-8 pr-3 rounded-sm bg-white border border-[#94A3B8] text-xs text-[#181C22] placeholder:text-slate-400 focus:border-[#2563EB] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAllTracks((v) => !v)}
              className={`min-h-[34px] px-3 rounded-sm border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                showAllTracks
                  ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                  : 'bg-white border-[#9DA5B2] text-[#334155] hover:bg-[#DBEAFE]'
              }`}
            >
              {showAllTracks ? 'Vista: Tutte le Voci' : 'Vista: Solo Traccia Scelta'}
            </button>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {SOURCE_FILTERS.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`min-h-[26px] px-2 rounded-sm border text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                  sourceFilter === src
                    ? 'bg-[#2563EB] text-white border-[#1D4ED8] font-semibold'
                    : 'bg-white border-[#B3BAC4] text-slate-600 hover:bg-[#DBEAFE]'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="px-3 py-1.5 rounded-sm border border-[#FCA5A5] bg-[#FEF2F2] text-xs text-[#B91C1C]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Sample List */}
        <div className="flex-1 overflow-y-auto p-3 bg-white">
          {filteredSamples.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nessun campione trovato per i filtri selezionati. Prova a resettare la ricerca o abilitare &ldquo;Vista: Tutte le Voci&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {filteredSamples.map((item) => {
                const isAssignedHere = customVoices[selectedTrack] === item.name;
                const isPreviewing = loadingId === item.id;
                const isAssigning = assigningId === item.id;
                const voiceBadge =
                  TRACK_METADATA.find((m) => m.id === item.voice)?.shortName ?? item.voice;

                return (
                  <div
                    key={item.id}
                    className={`rounded-sm border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isAssignedHere
                        ? 'bg-[#EFF6FF] border-[#2563EB]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#E2E8F0] text-[10px] font-mono-tabular font-bold text-[#334155] shrink-0">
                          {voiceBadge}
                        </span>
                        <span className="text-xs font-bold text-[#0F172A] truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{item.source}</span>
                        {isAssignedHere && (
                          <span className="text-[#1D4ED8] font-semibold">· Caricato</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isPreviewing}
                        onClick={() => void handlePreview(item)}
                        title={`Ascolta anteprima di ${item.name}`}
                        className="min-h-[30px] px-2 rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-medium text-[#1E293B] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isPreviewing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                        ) : (
                          <Play className="w-3 h-3 text-[#16A34A] fill-[#16A34A]" />
                        )}
                        <span className="hidden sm:inline">Ascolta</span>
                      </button>

                      <button
                        type="button"
                        disabled={isAssigning}
                        onClick={() => void handleAssign(item)}
                        className={`min-h-[30px] px-2.5 rounded-sm border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                          isAssignedHere
                            ? 'bg-[#16A34A] text-white border-[#15803D]'
                            : 'bg-[#2563EB] text-white border-[#1D4ED8] hover:bg-[#1D4ED8]'
                        }`}
                      >
                        {isAssigning ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAssignedHere ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isAssignedHere ? 'Attivo' : 'Carica'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
