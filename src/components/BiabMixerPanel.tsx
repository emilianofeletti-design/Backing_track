import React, { useState } from 'react';
import { Loader2, Volume2, Zap } from 'lucide-react';
import {
  BASS_FX_OPTIONS,
  BASS_FX_SPECS,
  GUITAR_FX_OPTIONS,
  GUITAR_FX_SPECS,
  InstrumentLoadState,
  KEYS_FX_OPTIONS,
  KEYS_FX_SPECS,
  ResolvedBassFxId,
  ResolvedGuitarFxId,
  ResolvedKeysFxId,
  bandEngine,
} from '../audio/bandEngine';
import {
  BASS_INSTRUMENT_OPTIONS,
  CHORD_INSTRUMENT_OPTIONS,
  GUITAR_INSTRUMENT_OPTIONS,
} from '../audio/bandSampleManifest';
import {
  MULTIBAND_PRESET_OPTIONS,
  MULTIBAND_PRESET_SPECS,
  audioEngine,
} from '../audio/sampleEngine';
import {
  BackingTrackConfig,
  BassFxPresetId,
  BassInstrumentId,
  BassPatternStyle,
  ChordInstrumentId,
  CompingPatternStyle,
  GuitarFxPresetId,
  GuitarInstrumentId,
  KeysFxPresetId,
  MetronomeConfig,
  MultibandPresetId,
} from '../types/audio';

type MixerTab = 'mixer' | 'fx' | 'groove';

const BASS_STYLES: Array<{ id: BassPatternStyle; label: string }> = [
  { id: 'auto', label: 'Auto (da stile)' },
  { id: 'walking', label: 'Walking Jazz' },
  { id: 'blues_shuffle', label: 'Blues Boogie Shuffle' },
  { id: 'motown_soul', label: 'Motown / Soul' },
  { id: 'funk_sync', label: 'Funk Sincopato' },
  { id: 'slap_pop', label: 'Slap & Pop Funk' },
  { id: 'disco_octaves', label: 'Disco Ottavi' },
  { id: 'rock_8ths', label: 'Rock Ottavi' },
  { id: 'bossa_latin', label: 'Bossa Nova' },
  { id: 'latin_tumbao', label: 'Salsa Tumbao' },
  { id: 'reggae_dub', label: 'Reggae Dub' },
  { id: 'root_fifth', label: 'Pop / Ballad Root–5th' },
  { id: 'pedal', label: 'Pedale Sostenuto' },
];

const COMP_STYLES: Array<{ id: CompingPatternStyle; label: string }> = [
  { id: 'auto', label: 'Auto (da stile)' },
  { id: 'jazz_comp', label: 'Jazz Comping (4 celle)' },
  { id: 'neo_soul_rub', label: 'Neo-Soul Rolled' },
  { id: 'blues_shuffle_comp', label: 'Blues Shuffle' },
  { id: 'gospel_organ', label: 'Soul / Gospel Organ' },
  { id: 'pop_quarters', label: 'Pop / Rock Quarti' },
  { id: 'acoustic_strum', label: 'Pennata Acustica (D/U)' },
  { id: 'funk_stabs', label: 'Funk Chops & Ghost' },
  { id: 'bossa_comp', label: 'Bossa Clave (2 bar)' },
  { id: 'latin_montuno', label: 'Salsa Montuno' },
  { id: 'reggae_skank', label: 'Reggae Levare' },
  { id: 'arpeggio', label: 'Arpeggio Wave' },
  { id: 'pad_whole', label: 'Pad Sostenuto' },
];

interface BiabMixerPanelProps {
  backing: BackingTrackConfig;
  onChangeBacking: (updater: (prev: BackingTrackConfig) => BackingTrackConfig) => void;
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  drumMasterVolume: number;
  onChangeDrumMasterVolume: (vol: number) => void;
  metronome: MetronomeConfig;
  onChangeMetronome: (updater: (prev: MetronomeConfig) => MetronomeConfig) => void;
  bassState: InstrumentLoadState;
  chordState: InstrumentLoadState;
  guitarState: InstrumentLoadState;
  onAuditionBass: () => void;
  onAuditionChord: () => void;
  onAuditionGuitar: () => void;
  humanize: number;
  onChangeHumanize: (val: number) => void;
  dynamicVariation: number;
  onChangeDynamicVariation: (val: number) => void;
  rhythmVariation: number;
  onChangeRhythmVariation: (val: number) => void;
  bandReverbLevel: number;
  onChangeBandReverbLevel: (val: number) => void;
  multibandMode: MultibandPresetId;
  resolvedMultibandPreset: Exclude<MultibandPresetId, 'auto'>;
  onChangeMultibandMode: (val: MultibandPresetId) => void;
  resolvedBassFx: ResolvedBassFxId;
  resolvedKeysFx: ResolvedKeysFxId;
  resolvedGuitarFx: ResolvedGuitarFxId;
  fillArmed: boolean;
  isFillNow: boolean;
  onTriggerFill: () => void;
  drumStyleLabel: string;
}

export const BiabMixerPanel: React.FC<BiabMixerPanelProps> = ({
  backing,
  onChangeBacking,
  drumEnabled,
  onToggleDrumEnabled,
  drumMasterVolume,
  onChangeDrumMasterVolume,
  metronome,
  onChangeMetronome,
  bassState,
  chordState,
  guitarState,
  onAuditionBass,
  onAuditionChord,
  onAuditionGuitar,
  humanize,
  onChangeHumanize,
  dynamicVariation,
  onChangeDynamicVariation,
  rhythmVariation,
  onChangeRhythmVariation,
  bandReverbLevel,
  onChangeBandReverbLevel,
  multibandMode,
  resolvedMultibandPreset,
  onChangeMultibandMode,
  resolvedBassFx,
  resolvedKeysFx,
  resolvedGuitarFx,
  fillArmed,
  isFillNow,
  onTriggerFill,
  drumStyleLabel,
}) => {
  const [activeTab, setActiveTab] = useState<MixerTab>('mixer');

  const bassOn = backing.bassEnabled && !backing.bassMuted;
  const pianoOn = backing.chordEnabled && !backing.chordMuted;
  const guitarOn = backing.guitarEnabled && !backing.guitarMuted;

  return (
    <aside
      aria-label="Mixer Band-in-a-Box e Catene FX"
      className="flex flex-col bg-[#2A2F37] border border-[#6C7482] rounded-sm overflow-hidden text-[#E5E7EB] shadow-sm"
    >
      {/* Authentic Band-in-a-Box Top Folder Tabs */}
      <div className="flex items-end bg-[#D5D9E0] border-b border-[#181B20] px-1 pt-1 gap-0.5 select-none">
        {(
          [
            { id: 'mixer' as const, label: 'Mixer' },
            { id: 'fx' as const, label: 'Effetti FX & Stili' },
            { id: 'groove' as const, label: 'Master & Groove' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1 text-[11px] font-semibold rounded-t-[3px] border border-b-0 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#2A2F37] text-white border-[#181B20]'
                  : 'bg-[#E9ECF1] text-[#334155] border-[#9CA3AF] hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CLASSIC DARK METALLIC HORIZONTAL MIXER */}
      {activeTab === 'mixer' && (
        <div className="flex flex-col divide-y divide-[#181C22]">
          {/* Column Subheader */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1 bg-[#383E48] text-[10px] font-semibold text-slate-300">
            <span>Traccia</span>
            <span>M / S</span>
            <span>Strumento / Sorgente</span>
            <span className="text-right pr-1">Volume</span>
          </div>

          {/* 1. BASS ROW */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#242931]">
            <span className="text-[11px] font-bold text-[#FACC15] flex items-center gap-1 truncate">
              Bass
              {bassState === 'loading' && <Loader2 className="w-3 h-3 animate-spin" />}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => ({
                    ...prev,
                    bassEnabled: true,
                    bassMuted: !prev.bassMuted,
                  }))
                }
                title="Muta Basso"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  !bassOn
                    ? 'bg-[#DC2626] border-[#F87171] text-white'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => ({ ...prev, bassSolo: !prev.bassSolo }))
                }
                title="Solo Basso"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  backing.bassSolo
                    ? 'bg-[#F59E0B] border-[#FCD34D] text-[#111]'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                S
              </button>
              <button
                type="button"
                onClick={onAuditionBass}
                title="Ascolta Basso"
                aria-label="Ascolta Basso"
                className="w-[17px] h-[18px] flex items-center justify-center rounded-[2px] border bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-[#FACC15] cursor-pointer"
              >
                <Volume2 className="w-2.5 h-2.5" />
              </button>
            </div>
            <select
              aria-label="Strumento basso"
              value={backing.bassInstrument}
              onChange={(e) => {
                const id = e.target.value as BassInstrumentId;
                audioEngine.ensureContext();
                void bandEngine.prewarmInstrument(id);
                onChangeBacking((prev) => ({
                  ...prev,
                  bassEnabled: true,
                  bassMuted: false,
                  bassInstrument: id,
                }));
              }}
              className="w-full min-w-0 h-[22px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] font-mono-tabular text-[#FDE047] focus:border-[#FACC15] focus:outline-none cursor-pointer truncate"
            >
              {BASS_INSTRUMENT_OPTIONS.map((inst) => (
                <option key={inst.id} value={inst.id} className="bg-[#1C2028] text-white">
                  {inst.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(backing.bassVolume * 100)}
                onChange={(e) =>
                  onChangeBacking((prev) => ({
                    ...prev,
                    bassVolume: Number(e.target.value) / 100,
                  }))
                }
                aria-label="Volume basso"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {Math.round(backing.bassVolume * 100)}
              </span>
            </div>
          </div>

          {/* 2. PIANO / KEYS ROW */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#2B313B]">
            <span className="text-[11px] font-bold text-[#38BDF8] flex items-center gap-1 truncate">
              Piano
              {chordState === 'loading' && <Loader2 className="w-3 h-3 animate-spin" />}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => {
                    const on = prev.chordEnabled && !prev.chordMuted;
                    return {
                      ...prev,
                      chordEnabled: !on ? true : prev.chordEnabled,
                      chordMuted: on,
                    };
                  })
                }
                title="Muta Piano"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  !pianoOn
                    ? 'bg-[#DC2626] border-[#F87171] text-white'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => ({ ...prev, chordSolo: !prev.chordSolo }))
                }
                title="Solo Piano"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  backing.chordSolo
                    ? 'bg-[#F59E0B] border-[#FCD34D] text-[#111]'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                S
              </button>
              <button
                type="button"
                onClick={onAuditionChord}
                title="Ascolta Piano"
                aria-label="Ascolta Piano"
                className="w-[17px] h-[18px] flex items-center justify-center rounded-[2px] border bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-[#38BDF8] cursor-pointer"
              >
                <Volume2 className="w-2.5 h-2.5" />
              </button>
            </div>
            <select
              aria-label="Strumento piano o tastiere"
              value={backing.chordInstrument}
              onChange={(e) => {
                const id = e.target.value as ChordInstrumentId;
                audioEngine.ensureContext();
                void bandEngine.prewarmInstrument(id);
                onChangeBacking((prev) => ({
                  ...prev,
                  chordEnabled: true,
                  chordMuted: false,
                  chordInstrument: id,
                }));
              }}
              className="w-full min-w-0 h-[22px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] font-mono-tabular text-[#7DD3FC] focus:border-[#38BDF8] focus:outline-none cursor-pointer truncate"
            >
              {CHORD_INSTRUMENT_OPTIONS.map((inst) => (
                <option key={inst.id} value={inst.id} className="bg-[#1C2028] text-white">
                  {inst.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(backing.chordVolume * 100)}
                onChange={(e) =>
                  onChangeBacking((prev) => ({
                    ...prev,
                    chordVolume: Number(e.target.value) / 100,
                  }))
                }
                aria-label="Volume piano"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {Math.round(backing.chordVolume * 100)}
              </span>
            </div>
          </div>

          {/* 3. DRUMS ROW */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#242931]">
            <span className="text-[11px] font-bold text-[#4ADE80] truncate">Drums</span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onToggleDrumEnabled}
                title="Muta Batteria"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  !drumEnabled
                    ? 'bg-[#DC2626] border-[#F87171] text-white'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                onClick={onTriggerFill}
                title="Lancia Fill Batteria [F]"
                className={`px-1.5 h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  fillArmed || isFillNow
                    ? 'bg-[#F59E0B] border-[#FCD34D] text-[#111]'
                    : 'bg-[#3A414D] border-[#525B6B] text-[#FCD34D] hover:bg-[#4B5563]'
                }`}
              >
                FILL
              </button>
            </div>
            <div className="h-[22px] px-1.5 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] font-mono-tabular text-[#4ADE80] flex items-center truncate">
              RealDrums · {drumStyleLabel}
            </div>
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(drumMasterVolume * 100)}
                onChange={(e) => onChangeDrumMasterVolume(Number(e.target.value) / 100)}
                aria-label="Volume batteria"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {Math.round(drumMasterVolume * 100)}
              </span>
            </div>
          </div>

          {/* 4. GUITAR ROW */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#2B313B]">
            <span className="text-[11px] font-bold text-[#FB923C] flex items-center gap-1 truncate">
              Guitar
              {guitarState === 'loading' && <Loader2 className="w-3 h-3 animate-spin" />}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => {
                    const on = prev.guitarEnabled && !prev.guitarMuted;
                    return {
                      ...prev,
                      guitarEnabled: !on ? true : prev.guitarEnabled,
                      guitarMuted: on,
                    };
                  })
                }
                title="Muta Chitarra"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  !guitarOn
                    ? 'bg-[#DC2626] border-[#F87171] text-white'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeBacking((prev) => ({ ...prev, guitarSolo: !prev.guitarSolo }))
                }
                title="Solo Chitarra"
                className={`w-[17px] h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  backing.guitarSolo
                    ? 'bg-[#F59E0B] border-[#FCD34D] text-[#111]'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-white'
                }`}
              >
                S
              </button>
              <button
                type="button"
                onClick={onAuditionGuitar}
                title="Ascolta Chitarra"
                aria-label="Ascolta Chitarra"
                className="w-[17px] h-[18px] flex items-center justify-center rounded-[2px] border bg-[#3A414D] border-[#525B6B] text-slate-300 hover:text-[#FB923C] cursor-pointer"
              >
                <Volume2 className="w-2.5 h-2.5" />
              </button>
            </div>
            <select
              aria-label="Strumento chitarra"
              value={backing.guitarInstrument}
              onChange={(e) => {
                const id = e.target.value as GuitarInstrumentId;
                audioEngine.ensureContext();
                void bandEngine.prewarmInstrument(id);
                onChangeBacking((prev) => ({
                  ...prev,
                  guitarEnabled: true,
                  guitarMuted: false,
                  guitarInstrument: id,
                }));
              }}
              className="w-full min-w-0 h-[22px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] font-mono-tabular text-[#FDBA74] focus:border-[#FB923C] focus:outline-none cursor-pointer truncate"
            >
              {GUITAR_INSTRUMENT_OPTIONS.map((inst) => (
                <option key={inst.id} value={inst.id} className="bg-[#1C2028] text-white">
                  {inst.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(backing.guitarVolume * 100)}
                onChange={(e) =>
                  onChangeBacking((prev) => ({
                    ...prev,
                    guitarVolume: Number(e.target.value) / 100,
                  }))
                }
                aria-label="Volume chitarra"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {Math.round(backing.guitarVolume * 100)}
              </span>
            </div>
          </div>

          {/* 5. CLICK METRO ROW */}
          <div className="grid grid-cols-[62px_54px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#242931]">
            <span className="text-[11px] font-bold text-slate-200 truncate">Click</span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onChangeMetronome((prev) => ({ ...prev, enabled: !prev.enabled }))
                }
                title="Attiva / Muta Metronomo"
                className={`px-1.5 h-[18px] text-[9px] font-bold rounded-[2px] border cursor-pointer ${
                  metronome.enabled
                    ? 'bg-[#16A34A] border-[#4ADE80] text-white'
                    : 'bg-[#3A414D] border-[#525B6B] text-slate-400 hover:text-white'
                }`}
              >
                {metronome.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="h-[22px] px-1.5 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] font-mono-tabular text-slate-300 flex items-center justify-between truncate">
              <span>Metronomo</span>
              <span className="text-slate-400">
                {metronome.beatsPerBar}/{metronome.beatUnit}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(metronome.volume * 100)}
                onChange={(e) =>
                  onChangeMetronome((prev) => ({
                    ...prev,
                    volume: Number(e.target.value) / 100,
                  }))
                }
                aria-label="Volume metronomo"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {Math.round(metronome.volume * 100)}
              </span>
            </div>
          </div>

          {/* 6. MASTER ROW (Reverb + Multiband Compressor) */}
          <div className="grid grid-cols-[62px_minmax(0,1fr)_96px] items-center gap-1.5 px-2 py-1.5 bg-[#1D2128]">
            <span className="text-[11px] font-bold text-white">Master</span>
            <select
              aria-label="Compressore multibanda master"
              value={multibandMode}
              onChange={(e) => onChangeMultibandMode(e.target.value as MultibandPresetId)}
              className="w-full min-w-0 h-[22px] px-1 rounded-[2px] bg-[#13171D] border border-[#454D5C] text-[10px] font-mono-tabular text-[#E2E8F0] focus:border-[#38BDF8] focus:outline-none cursor-pointer truncate"
            >
              {MULTIBAND_PRESET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#1C2028] text-white">
                  {opt.id === 'auto'
                    ? `MB: Auto · ${MULTIBAND_PRESET_SPECS[resolvedMultibandPreset].shortLabel}`
                    : `MB: ${opt.label}`}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1" title="Riverbero stereo Band">
              <span className="text-[9px] text-slate-400 shrink-0">Rev</span>
              <input
                type="range"
                min={0}
                max={100}
                value={bandReverbLevel}
                onChange={(e) => onChangeBandReverbLevel(Number(e.target.value))}
                aria-label="Riverbero stereo band"
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="text-[10px] font-mono-tabular text-slate-300 w-6 text-right">
                {bandReverbLevel}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PER-INSTRUMENT AUTO FX CHAINS, COMPING STYLES & OCTAVES */}
      {activeTab === 'fx' && (
        <div className="p-2.5 flex flex-col gap-2 text-xs bg-[#242931]">
          {/* Bass FX + Pattern + Octave */}
          <div className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)_58px] items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#FACC15]">Bass</span>
            <select
              aria-label="Catena effetti basso"
              value={backing.bassFxPreset ?? 'auto'}
              onChange={(e) => {
                audioEngine.ensureContext();
                onChangeBacking((prev) => ({
                  ...prev,
                  bassFxPreset: e.target.value as BassFxPresetId,
                }));
              }}
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-[#FDE047] cursor-pointer truncate"
            >
              {BASS_FX_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#1C2028] text-white">
                  {opt.id === 'auto'
                    ? `FX: Auto · ${BASS_FX_SPECS[resolvedBassFx].shortLabel}`
                    : opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Stile linea di basso"
              value={backing.bassStyle}
              onChange={(e) =>
                onChangeBacking((prev) => ({
                  ...prev,
                  bassStyle: e.target.value as BassPatternStyle,
                }))
              }
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-slate-200 cursor-pointer truncate"
            >
              {BASS_STYLES.map((st) => (
                <option key={st.id} value={st.id} className="bg-[#1C2028] text-white">
                  {st.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-0.5 justify-end">
              {([-1, 0, 1] as const).map((oct) => (
                <button
                  key={oct}
                  type="button"
                  onClick={() =>
                    onChangeBacking((prev) => ({ ...prev, bassOctaveShift: oct }))
                  }
                  className={`w-[18px] h-[22px] rounded-[2px] text-[10px] font-mono-tabular border cursor-pointer ${
                    backing.bassOctaveShift === oct
                      ? 'bg-[#FACC15] border-[#FDE047] text-[#111] font-bold'
                      : 'bg-[#161A20] border-[#454D5C] text-slate-400'
                  }`}
                >
                  {oct > 0 ? `+${oct}` : oct}
                </button>
              ))}
            </div>
          </div>

          {/* Piano FX + Pattern + Register */}
          <div className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)_58px] items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#38BDF8]">Piano</span>
            <select
              aria-label="Catena effetti piano e tastiere"
              value={backing.keysFxPreset ?? 'auto'}
              onChange={(e) => {
                audioEngine.ensureContext();
                onChangeBacking((prev) => ({
                  ...prev,
                  keysFxPreset: e.target.value as KeysFxPresetId,
                }));
              }}
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-[#7DD3FC] cursor-pointer truncate"
            >
              {KEYS_FX_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#1C2028] text-white">
                  {opt.id === 'auto'
                    ? `FX: Auto · ${KEYS_FX_SPECS[resolvedKeysFx].shortLabel}`
                    : opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Stile accompagnamento piano"
              value={backing.compingStyle}
              onChange={(e) =>
                onChangeBacking((prev) => ({
                  ...prev,
                  compingStyle: e.target.value as CompingPatternStyle,
                }))
              }
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-slate-200 cursor-pointer truncate"
            >
              {COMP_STYLES.map((st) => (
                <option key={st.id} value={st.id} className="bg-[#1C2028] text-white">
                  {st.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-0.5 justify-end">
              {([-1, 0, 1] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() =>
                    onChangeBacking((prev) => ({ ...prev, chordVoicingRegister: reg }))
                  }
                  className={`w-[18px] h-[22px] rounded-[2px] text-[10px] font-mono-tabular border cursor-pointer ${
                    backing.chordVoicingRegister === reg
                      ? 'bg-[#38BDF8] border-[#7DD3FC] text-[#111] font-bold'
                      : 'bg-[#161A20] border-[#454D5C] text-slate-400'
                  }`}
                >
                  {reg > 0 ? `+${reg}` : reg}
                </button>
              ))}
            </div>
          </div>

          {/* Guitar FX + Pattern + Register */}
          <div className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)_58px] items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#FB923C]">Guitar</span>
            <select
              aria-label="Catena effetti chitarra"
              value={backing.guitarFxPreset ?? 'auto'}
              onChange={(e) => {
                audioEngine.ensureContext();
                onChangeBacking((prev) => ({
                  ...prev,
                  guitarFxPreset: e.target.value as GuitarFxPresetId,
                }));
              }}
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-[#FDBA74] cursor-pointer truncate"
            >
              {GUITAR_FX_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#1C2028] text-white">
                  {opt.id === 'auto'
                    ? `FX: Auto · ${GUITAR_FX_SPECS[resolvedGuitarFx].shortLabel}`
                    : opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Stile accompagnamento chitarra"
              value={backing.guitarStyle}
              onChange={(e) =>
                onChangeBacking((prev) => ({
                  ...prev,
                  guitarStyle: e.target.value as CompingPatternStyle,
                }))
              }
              className="h-[24px] px-1 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[10px] text-slate-200 cursor-pointer truncate"
            >
              {COMP_STYLES.map((st) => (
                <option key={st.id} value={st.id} className="bg-[#1C2028] text-white">
                  {st.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-0.5 justify-end">
              {([-1, 0, 1] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() =>
                    onChangeBacking((prev) => ({ ...prev, guitarVoicingRegister: reg }))
                  }
                  className={`w-[18px] h-[22px] rounded-[2px] text-[10px] font-mono-tabular border cursor-pointer ${
                    backing.guitarVoicingRegister === reg
                      ? 'bg-[#FB923C] border-[#FDBA74] text-[#111] font-bold'
                      : 'bg-[#161A20] border-[#454D5C] text-slate-400'
                  }`}
                >
                  {reg > 0 ? `+${reg}` : reg}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1 border-t border-white/10 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Auto FX: preamp, EQ, compressore, chorus/Leslie e delay</span>
            <span className="font-mono-tabular text-slate-300">Ottave -1 / 0 / +1</span>
          </div>
        </div>
      )}

      {/* TAB 3: GROOVE, HUMANIZE, REVERB & MULTIBAND MASTER */}
      {activeTab === 'groove' && (
        <div className="p-2.5 flex flex-col gap-2 bg-[#242931] text-[11px]">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="w-16 shrink-0">Humanize</span>
              <input
                type="range"
                min={0}
                max={100}
                value={humanize}
                onChange={(e) => onChangeHumanize(Number(e.target.value))}
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="font-mono-tabular text-slate-200 w-7 text-right">
                {humanize}%
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="w-16 shrink-0">Dinamica</span>
              <input
                type="range"
                min={0}
                max={100}
                value={dynamicVariation}
                onChange={(e) => onChangeDynamicVariation(Number(e.target.value))}
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="font-mono-tabular text-slate-200 w-7 text-right">
                {dynamicVariation}%
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="w-16 shrink-0">Variaz/Fill</span>
              <input
                type="range"
                min={0}
                max={100}
                value={rhythmVariation}
                onChange={(e) => onChangeRhythmVariation(Number(e.target.value))}
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="font-mono-tabular text-slate-200 w-7 text-right">
                {rhythmVariation}%
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="w-16 shrink-0">Riverbero</span>
              <input
                type="range"
                min={0}
                max={100}
                value={bandReverbLevel}
                onChange={(e) => onChangeBandReverbLevel(Number(e.target.value))}
                className="biab-mixer-slider flex-1 min-w-0"
              />
              <span className="font-mono-tabular text-slate-200 w-7 text-right">
                {bandReverbLevel}%
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
            <select
              aria-label="Compressore multibanda master"
              value={multibandMode}
              onChange={(e) => onChangeMultibandMode(e.target.value as MultibandPresetId)}
              className="flex-1 min-w-0 h-[26px] px-2 rounded-[2px] bg-[#161A20] border border-[#454D5C] text-[11px] text-slate-200 cursor-pointer"
            >
              {MULTIBAND_PRESET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#1C2028] text-white">
                  {opt.id === 'auto'
                    ? `Multibanda: Auto · ${MULTIBAND_PRESET_SPECS[resolvedMultibandPreset].shortLabel}`
                    : opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onTriggerFill}
              className={`h-[26px] px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                fillArmed || isFillNow
                  ? 'bg-[#F59E0B] border-[#FCD34D] text-[#111]'
                  : 'bg-[#363D48] border-[#64748B] text-[#FCD34D] hover:bg-[#475569]'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>{fillArmed ? 'Fill Armato' : 'Fill Ora'}</span>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
