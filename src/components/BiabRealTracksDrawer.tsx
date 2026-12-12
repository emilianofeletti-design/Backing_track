import React, { useMemo, useState } from 'react';
import { Play, Search, Volume2, X } from 'lucide-react';
import {
  BAND_INSTRUMENT_MANIFESTS,
  BASS_INSTRUMENT_OPTIONS,
  BandInstrumentId,
  CHORD_INSTRUMENT_OPTIONS,
  GUITAR_INSTRUMENT_OPTIONS,
} from '../audio/bandSampleManifest';
import {
  BASS_FX_SPECS,
  GUITAR_FX_SPECS,
  KEYS_FX_SPECS,
  bandEngine,
  resolveAutoBassFx,
  resolveAutoGuitarFx,
  resolveAutoKeysFx,
} from '../audio/bandEngine';
import { audioEngine } from '../audio/sampleEngine';
import {
  BackingTrackConfig,
  BassInstrumentId,
  ChordInstrumentId,
  GuitarInstrumentId,
} from '../types/audio';

type AssignTrackTab = 'bass' | 'piano' | 'guitar';

interface BiabRealTracksDrawerProps {
  backing: BackingTrackConfig;
  onChangeBacking: (updater: (prev: BackingTrackConfig) => BackingTrackConfig) => void;
  onClose: () => void;
}

export const BiabRealTracksDrawer: React.FC<BiabRealTracksDrawerProps> = React.memo(({
  backing,
  onChangeBacking,
  onClose,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<AssignTrackTab>('bass');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list =
      selectedTrack === 'bass'
        ? BASS_INSTRUMENT_OPTIONS.map((opt) => {
            const manifest = BAND_INSTRUMENT_MANIFESTS[opt.id];
            const autoFx = BASS_FX_SPECS[resolveAutoBassFx(opt.id, backing.bassStyle)].label;
            return {
              id: opt.id as BandInstrumentId,
              label: opt.label,
              source: manifest.source,
              zonesCount: manifest.zones.length,
              autoFx,
              isSelected: backing.bassInstrument === opt.id,
            };
          })
        : selectedTrack === 'piano'
          ? CHORD_INSTRUMENT_OPTIONS.map((opt) => {
              const manifest = BAND_INSTRUMENT_MANIFESTS[opt.id];
              const autoFx = KEYS_FX_SPECS[resolveAutoKeysFx(opt.id, backing.compingStyle)].label;
              return {
                id: opt.id as BandInstrumentId,
                label: opt.label,
                source: manifest.source,
                zonesCount: manifest.zones.length,
                autoFx,
                isSelected: backing.chordInstrument === opt.id,
              };
            })
          : GUITAR_INSTRUMENT_OPTIONS.map((opt) => {
              const manifest = BAND_INSTRUMENT_MANIFESTS[opt.id];
              const autoFx =
                GUITAR_FX_SPECS[resolveAutoGuitarFx(opt.id, backing.guitarStyle)].label;
              return {
                id: opt.id as BandInstrumentId,
                label: opt.label,
                source: manifest.source,
                zonesCount: manifest.zones.length,
                autoFx,
                isSelected: backing.guitarInstrument === opt.id,
              };
            });

    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.autoFx.toLowerCase().includes(q)
    );
  }, [
    selectedTrack,
    query,
    backing.bassInstrument,
    backing.bassStyle,
    backing.chordInstrument,
    backing.compingStyle,
    backing.guitarInstrument,
    backing.guitarStyle,
  ]);

  const handleAssign = (id: BandInstrumentId) => {
    audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(id);
    if (selectedTrack === 'bass') {
      onChangeBacking((prev) => ({
        ...prev,
        bassEnabled: true,
        bassMuted: false,
        bassInstrument: id as BassInstrumentId,
      }));
    } else if (selectedTrack === 'piano') {
      onChangeBacking((prev) => ({
        ...prev,
        chordEnabled: true,
        chordMuted: false,
        chordInstrument: id as ChordInstrumentId,
      }));
    } else {
      onChangeBacking((prev) => ({
        ...prev,
        guitarEnabled: true,
        guitarMuted: false,
        guitarInstrument: id as GuitarInstrumentId,
      }));
    }
  };

  const handleAudition = (id: BandInstrumentId) => {
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(id);
    const now = ctx.currentTime + 0.02;
    if (selectedTrack === 'bass') {
      bandEngine.triggerNote(id, 36, now, 0.36, 0.9, 0.9, 0);
      bandEngine.triggerNote(id, 43, now + 0.28, 0.38, 0.82, 0.9, 0);
    } else {
      const notes = selectedTrack === 'guitar' ? [55, 59, 62, 66] : [60, 64, 67, 71];
      notes.forEach((n, idx) => {
        bandEngine.triggerNote(id, n, now + idx * 0.018, 0.78, 0.84, 0.85, 0);
      });
    }
  };

  return (
    <section
      aria-label="Assegna Strumenti RealTracks e FX"
      className="border border-[#7B8390] bg-[#E8ECF1] rounded-sm shadow-sm overflow-hidden text-[#181C22]"
    >
      {/* Classic Band-in-a-Box Dialog Title Bar */}
      <div className="bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white px-3 py-1.5 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold tracking-wide">
          Assegna Strumenti Campionati &amp; Catene FX (RealTracks)
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi finestra strumenti"
          className="w-6 h-6 rounded-sm bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top Split Selector + Filter Bar */}
      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-3 p-3 border-b border-[#B3BAC4] bg-[#EFF2F6]">
        {/* Left Track Radio Panel (matching Screenshot 3) */}
        <div className="flex flex-col gap-1.5 border border-[#C3C9D2] bg-white p-2 rounded-sm">
          <div className="text-[11px] font-semibold text-slate-600">
            Assegna alla traccia:
          </div>
          {(
            [
              {
                id: 'bass' as const,
                name: 'Bass',
                current: BAND_INSTRUMENT_MANIFESTS[backing.bassInstrument].label,
                muted: backing.bassMuted || !backing.bassEnabled,
              },
              {
                id: 'piano' as const,
                name: 'Piano / Keys',
                current: BAND_INSTRUMENT_MANIFESTS[backing.chordInstrument].label,
                muted: backing.chordMuted || !backing.chordEnabled,
              },
              {
                id: 'guitar' as const,
                name: 'Guitar',
                current: BAND_INSTRUMENT_MANIFESTS[backing.guitarInstrument].label,
                muted: backing.guitarMuted || !backing.guitarEnabled,
              },
            ] as const
          ).map((tr) => (
            <button
              key={tr.id}
              type="button"
              onClick={() => setSelectedTrack(tr.id)}
              className={`px-2 py-1.5 rounded-sm text-left text-xs flex items-center justify-between gap-2 border transition-colors cursor-pointer ${
                selectedTrack === tr.id
                  ? 'bg-[#2563EB] text-white border-[#1D4ED8] font-semibold'
                  : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:bg-[#E2E8F0]'
              }`}
            >
              <span className="shrink-0">{tr.name}</span>
              <span
                className={`text-[11px] truncate ${
                  selectedTrack === tr.id ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                {tr.muted ? '(Muto) ' : ''}
                {tr.current}
              </span>
            </button>
          ))}
        </div>

        {/* Right Filter & Info Panel */}
        <div className="flex flex-col justify-between gap-2">
          <div className="text-xs text-slate-700 leading-relaxed">
            Seleziona uno strumento dalla lista per assegnarlo subito alla traccia attiva. Ogni
            strumento configura automaticamente la propria catena effetti da studio (preamp, EQ,
            compressore, chorus/Leslie e delay).
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtra per strumento, libreria o FX..."
                className="w-full min-h-[32px] pl-8 pr-3 rounded-sm border border-[#94A3B8] bg-white text-xs text-[#181C22] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-600">
              {rows.length} strumenti disponibili
            </span>
          </div>
        </div>
      </div>

      {/* Tabular RealTracks Browser List (matching Screenshot 3) */}
      <div className="max-h-[260px] overflow-y-auto bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
            <tr>
              <th className="py-1.5 px-3 font-semibold">Strumento</th>
              <th className="py-1.5 px-3 font-semibold">Libreria &amp; Sorgente</th>
              <th className="py-1.5 px-3 font-semibold">Zone</th>
              <th className="py-1.5 px-3 font-semibold">FX Automatico</th>
              <th className="py-1.5 px-3 font-semibold text-right">Anteprima</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={row.id}
                onClick={() => handleAssign(row.id)}
                className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                  row.isSelected
                    ? 'bg-[#2563EB] text-white font-semibold'
                    : idx % 2 === 0
                      ? 'bg-white hover:bg-[#EFF6FF]'
                      : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]'
                }`}
              >
                <td className="py-2 px-3 whitespace-nowrap">{row.label}</td>
                <td
                  className={`py-2 px-3 ${
                    row.isSelected ? 'text-blue-100' : 'text-slate-600'
                  }`}
                >
                  {row.source}
                </td>
                <td
                  className={`py-2 px-3 font-mono-tabular whitespace-nowrap ${
                    row.isSelected ? 'text-blue-100' : 'text-slate-600'
                  }`}
                >
                  {row.zonesCount > 0 ? `${row.zonesCount} zone` : 'DSP'}
                </td>
                <td
                  className={`py-2 px-3 whitespace-nowrap ${
                    row.isSelected ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {row.autoFx}
                </td>
                <td className="py-1.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAudition(row.id);
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[11px] border cursor-pointer ${
                      row.isSelected
                        ? 'bg-white/20 border-white/40 text-white hover:bg-white/30'
                        : 'bg-[#EFF2F6] border-[#B3BAC4] text-[#1E293B] hover:bg-[#DCE4F0]'
                    }`}
                  >
                    {row.isSelected ? (
                      <Volume2 className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                    <span>Ascolta</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
