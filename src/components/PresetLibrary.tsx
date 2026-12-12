import React, { useRef, useState } from 'react';
import { Download, Upload, Trash2, Check, Disc3, Music } from 'lucide-react';
import { BAND_INSTRUMENT_MANIFESTS } from '../audio/bandSampleManifest';
import {
  BackingPreset,
  DrumKitId,
  PresetStyle,
  SavedUserPattern,
} from '../types/audio';

const KIT_LABELS: Record<DrumKitId, string> = {
  session_rock: 'LA Session Rock',
  open_studio: 'Open Source Studio',
  grunge_90s: 'Seattle 90s Raw',
  hard_rock_80s: 'Sunset Strip 80s',
  new_wave_reggae: 'Reggae-Rock Tight',
  acoustic: 'Jazz Vintage Dry',
  breakbeat: 'Breakbeat Vinyl',
  tr808: 'Analog 808',
  tr909: 'Analog 909',
  cr78: 'CR-78 Vintage',
  mrk2: 'MRK-2 Retro',
  industrial: 'Cyber Industrial',
};

interface PresetLibraryProps {
  backingPresets: BackingPreset[];
  activeBackingPresetId: string | null;
  activeStyleId: string | null;
  onApplyBandStyle: (preset: BackingPreset) => void;
  onSelectBackingPreset: (preset: BackingPreset) => void;
  presets: PresetStyle[];
  activePresetId: string | null;
  onSelectPreset: (preset: PresetStyle) => void;
  savedPatterns: SavedUserPattern[];
  onLoadSaved: (saved: SavedUserPattern) => void;
  onDeleteSaved: (id: string) => void;
  onExportCurrent: () => string;
  onImportJson: (raw: string) => boolean;
}

export const PresetLibrary: React.FC<PresetLibraryProps> = React.memo(({
  backingPresets,
  activeBackingPresetId,
  activeStyleId,
  onApplyBandStyle,
  onSelectBackingPreset,
  presets,
  activePresetId,
  onSelectPreset,
  savedPatterns,
  onLoadSaved,
  onDeleteSaved,
  onExportCurrent,
  onImportJson,
}) => {
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadJson = () => {
    const json = onExportCurrent();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krono-base-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      setImportError(ok ? null : 'File JSON non valido per KRONO.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section
      id="preset"
      aria-label="Libreria Basi Complete e Stili Ritmici"
      className="rounded-[3px] border border-[#7B8390] bg-[#EFF2F6] shadow-sm overflow-hidden text-[#181C22]"
    >
      {/* Royal-Blue Band-in-a-Box Title Bar */}
      <div className="bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white px-3.5 py-2 border-b border-[#1E3A8A] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold tracking-wide text-white flex items-center gap-2">
            <Music className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <span>Libreria Basi Complete &amp; Stili Ritmici</span>
          </h2>
          <p className="text-[11px] text-blue-100/90 mt-0.5">
            Scegli una base completa con progressione e strumenti, oppure combina qualsiasi groove ritmico ai tuoi accordi.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="min-h-[34px] px-2.5 py-1 rounded-[3px] border border-white/30 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedMsg ? (
              <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{copiedMsg ? 'Esportato' : 'Esporta JSON'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[34px] px-2.5 py-1 rounded-[3px] border border-white/30 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importa JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>
      </div>

      {/* Main Silver Studio Body */}
      <div className="p-3.5 sm:p-4 flex flex-col gap-5">
        {importError && (
          <div className="px-3 py-2 rounded-[3px] border border-[#FCA5A5] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C]">
            {importError}
          </div>
        )}

        {/* Complete Backing Track Presets */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#C8CFD9]">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[#1E3A8A] flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-[#2563EB]" />
              Stili Band &amp; Basi Demo (Batteria + Basso + Tastiere/Chitarra)
            </h3>
            <span className="text-[11px] text-slate-600">
              Usa &ldquo;Solo Stile&rdquo; per mantenere gli accordi del brano attuale
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {backingPresets.map((bp) => {
              const isStyleActive = activeStyleId === bp.id;
              const isFullActive = activeBackingPresetId === bp.id;
              const bassName = BAND_INSTRUMENT_MANIFESTS[bp.backing.bassInstrument].label;
              const chordName = BAND_INSTRUMENT_MANIFESTS[bp.backing.chordInstrument].label;
              const previewChords = bp.backing.sections[0]?.chords
                .slice(0, 4)
                .map((c) => c.symbol)
                .join(' · ');

              return (
                <div
                  key={bp.id}
                  className={`p-3 rounded-[3px] border text-left transition-colors flex flex-col justify-between gap-2 ${
                    isStyleActive || isFullActive
                      ? 'bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB]/25 shadow-xs'
                      : 'bg-white border-[#B3BAC4] hover:border-[#64748B]'
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#181C22] truncate">
                        {bp.name}
                      </span>
                      {(isStyleActive || isFullActive) && (
                        <Disc3 className="w-4 h-4 text-[#2563EB] shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-600">
                      <span>{bp.genre}</span>
                      {(bp.beatsPerBarOverride || bp.beatUnitOverride) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0F766E]">
                            {bp.beatsPerBarOverride ?? 4}/{bp.beatUnitOverride ?? 4}
                          </span>
                        </>
                      )}
                      {bp.bpmOverride && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#1D4ED8]">{bp.bpmOverride} BPM</span>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {bp.description}
                  </p>

                  <div className="flex flex-col gap-0.5 pt-1.5 border-t border-[#E2E6EC] text-[11px] font-mono-tabular">
                    {previewChords && (
                      <div className="text-[#181C22] font-semibold truncate">{previewChords}</div>
                    )}
                    <div className="text-slate-500 truncate">
                      {bassName} + {chordName}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onApplyBandStyle(bp)}
                      className={`min-h-[30px] px-2 rounded-[3px] text-[11px] font-bold border transition-colors cursor-pointer ${
                        isStyleActive
                          ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                          : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD] hover:bg-[#DBEAFE]'
                      }`}
                    >
                      Solo Stile
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectBackingPreset(bp)}
                      className={`min-h-[30px] px-2 rounded-[3px] text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isFullActive
                          ? 'bg-[#16A34A] text-white border-[#15803D]'
                          : 'bg-[#F4F6F9] text-[#181C22] border-[#B3BAC4] hover:bg-[#E8ECF2] hover:border-[#64748B]'
                      }`}
                    >
                      Brano + Stile
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Factory Drum Preset Grid */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#C8CFD9]">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[#1E3A8A]">
              Solo Groove Ritmici (Batteria &amp; Metro)
            </h3>
            <span className="text-[11px] text-slate-600">
              Cambia il groove mantenendo gli accordi correnti
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {presets.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`p-3 rounded-[3px] border text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                    isActive
                      ? 'bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB]/25 shadow-xs'
                      : 'bg-white border-[#B3BAC4] hover:border-[#2563EB] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#181C22] truncate">
                        {preset.name}
                      </span>
                      {isActive && (
                        <Disc3 className="w-4 h-4 text-[#2563EB] shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-600">
                      <span>{preset.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#1D4ED8]">{preset.bpm} BPM</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {preset.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-tabular text-slate-500 pt-1.5 border-t border-[#E2E6EC]">
                    <span>
                      {preset.beatsPerBar}/{preset.beatUnit}
                      {preset.subdivision === '1/8T' ? ' (Terzine)' : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{preset.stepCount} step</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#181C22] font-medium">{KIT_LABELS[preset.kit]}</span>
                    {preset.swing > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#B45309] font-medium">Swing {preset.swing}%</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* User Saved Patterns (localStorage) */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#C8CFD9]">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[#1E3A8A]">
              Basi &amp; Pattern Salvati nel Browser ({savedPatterns.length})
            </h3>
            <span className="text-[11px] text-slate-600">
              Archiviazione locale persistente
            </span>
          </div>

          {savedPatterns.length === 0 ? (
            <div className="rounded-[3px] border border-[#C8CFD9] bg-white px-3.5 py-3 text-xs text-slate-600">
              Nessun pattern personalizzato salvato. Usa il pulsante &ldquo;Salva Pattern&rdquo; nella Drum Machine per conservare basi, accordi e ritmi in locale.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {savedPatterns.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-[3px] border border-[#B3BAC4] bg-white hover:border-[#2563EB] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onLoadSaved(item)}
                    className="flex-1 text-left min-w-0 cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-[#181C22] group-hover:text-[#1D4ED8] truncate transition-colors">
                      {item.name}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-600">
                      {item.bpm} BPM · {item.beatsPerBar}/{item.beatUnit} · {item.stepCount} step
                      {item.backing?.enabled ? ' · Band + Accordi' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSaved(item.id)}
                    aria-label={`Elimina ${item.name}`}
                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[3px] border border-transparent text-slate-500 hover:text-[#DC2626] hover:bg-[#FEF2F2] hover:border-[#FCA5A5] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

