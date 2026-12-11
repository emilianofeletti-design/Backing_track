import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Drum,
  Guitar,
  Loader2,
  Minus,
  Pencil,
  Piano,
  Play,
  Plus,
  Repeat,
  Save,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  audioEngine,
  MULTIBAND_PRESET_OPTIONS,
  MULTIBAND_PRESET_SPECS,
} from '../audio/sampleEngine';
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
  BAND_INSTRUMENT_MANIFESTS,
  BASS_INSTRUMENT_OPTIONS,
  BandInstrumentId,
  CHORD_INSTRUMENT_OPTIONS,
  GUITAR_INSTRUMENT_OPTIONS,
} from '../audio/bandSampleManifest';
import { parseChordSymbol, transposeChordSymbol } from '../audio/harmony';
import { SchedulerLiveState } from '../hooks/useKronoScheduler';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BackingPreset,
  BackingSection,
  BackingTrackConfig,
  BassFxPresetId,
  BassInstrumentId,
  BassPatternStyle,
  ChordInstrumentId,
  ChordSlot,
  CompingPatternStyle,
  GuitarFxPresetId,
  GuitarInstrumentId,
  KeysFxPresetId,
  MetronomeConfig,
  MultibandPresetId,
} from '../types/audio';

interface BackingTrackStudioProps {
  songTitle: string;
  songSubtitle: string;
  onRenameSong: (nextTitle: string) => void;
  onSaveSong: (name: string) => void;
  bpm: number;
  onChangeBpm: (next: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  countInEnabled: boolean;
  onToggleCountIn: () => void;
  backing: BackingTrackConfig;
  onChangeBacking: (updater: (prev: BackingTrackConfig) => BackingTrackConfig) => void;
  backingPresets: BackingPreset[];
  activeStyleId: string | null;
  onApplyBandStyle: (preset: BackingPreset) => void;
  onOpenRealBook: () => void;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  live: SchedulerLiveState;
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  drumMasterVolume: number;
  onChangeDrumMasterVolume: (vol: number) => void;
  metronome: MetronomeConfig;
  onChangeMetronome: (updater: (prev: MetronomeConfig) => MetronomeConfig) => void;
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
  onTriggerFill: () => void;
}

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

const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

const QUALITIES: Array<{ suffix: string; label: string }> = [
  { suffix: '', label: 'Maj' },
  { suffix: 'm', label: 'm' },
  { suffix: '7', label: '7' },
  { suffix: 'maj7', label: 'maj7' },
  { suffix: 'm7', label: 'm7' },
  { suffix: 'm9', label: 'm9' },
  { suffix: '9', label: '9' },
  { suffix: '7#9', label: '7#9' },
  { suffix: '7b9', label: '7b9' },
  { suffix: 'm7b5', label: 'm7b5' },
  { suffix: 'dim7', label: 'dim7' },
  { suffix: 'sus4', label: 'sus4' },
  { suffix: '6', label: '6' },
  { suffix: '5', label: '5' },
  { suffix: 'NC', label: 'NC' },
];

function splitChordParts(symbol: string): {
  root: string;
  quality: string;
  slash: string;
} {
  const trimmed = symbol.trim();
  const upper = trimmed.toUpperCase();
  if (!trimmed || upper === 'NC' || upper === 'N.C.' || upper === 'X') {
    return { root: 'C', quality: 'NC', slash: '' };
  }
  const slashMatch = trimmed.match(/^(.*)\/([A-Ga-g][#b]?)$/);
  const main = slashMatch && slashMatch[1].trim().length > 0 ? slashMatch[1].trim() : trimmed;
  const slashPart = slashMatch && slashMatch[1].trim().length > 0 ? slashMatch[2].trim() : '';

  const match = main.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) {
    return { root: 'C', quality: '', slash: '' };
  }
  const root = `${match[1].toUpperCase()}${match[2] || ''}`;
  const quality = match[3] || '';
  const slash = slashPart
    ? slashPart[0].toUpperCase() + slashPart.slice(1)
    : '';
  return { root, quality, slash };
}

function getSectionShortLetter(name: string, index: number): string {
  const m = name.match(/\b([A-Z])\b/);
  if (m) return m[1];
  return String.fromCharCode(65 + (index % 26));
}

function formatLoadHint(state: InstrumentLoadState, hasZones: boolean): string {
  if (!hasZones) return 'DSP';
  if (state === 'loading') return 'Caricamento...';
  if (state === 'ready') return 'Campionato';
  if (state === 'error') return 'Fallback DSP';
  return 'Pronto al play';
}

export const BackingTrackStudio: React.FC<BackingTrackStudioProps> = ({
  songTitle,
  songSubtitle,
  onRenameSong,
  onSaveSong,
  bpm,
  onChangeBpm,
  isPlaying,
  onTogglePlay,
  countInEnabled,
  onToggleCountIn,
  backing,
  onChangeBacking,
  backingPresets,
  activeStyleId,
  onApplyBandStyle,
  onOpenRealBook,
  beatsPerBar,
  beatUnit,
  live,
  drumEnabled,
  onToggleDrumEnabled,
  drumMasterVolume,
  onChangeDrumMasterVolume,
  metronome,
  onChangeMetronome,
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
  onTriggerFill,
}) => {
  // Inline Band-in-a-Box direct typing inside any cell
  const [editingCell, setEditingCell] = useState<{
    sectionId: string;
    chordId: string;
    draft: string;
  } | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(songTitle);
  const [justSaved, setJustSaved] = useState(false);
  const [showChordHelper, setShowChordHelper] = useState(false);
  const [showProBand, setShowProBand] = useState(false);
  const [barsPerRowDesktop, setBarsPerRowDesktop] = useState<4 | 8>(4);
  const [loadRevision, setLoadRevision] = useState(0);
  const cellInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft(songTitle);
  }, [songTitle]);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    return bandEngine.subscribeLoadState(() => setLoadRevision((r) => r + 1));
  }, []);

  useEffect(() => {
    if (editingCell) {
      cellInputRef.current?.focus();
      cellInputRef.current?.select();
    }
  }, [editingCell?.sectionId, editingCell?.chordId]);

  const bassState = useMemo(
    () => bandEngine.getInstrumentState(backing.bassInstrument),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backing.bassInstrument, loadRevision]
  );

  const chordState = useMemo(
    () => bandEngine.getInstrumentState(backing.chordInstrument),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backing.chordInstrument, loadRevision]
  );

  const guitarState = useMemo(
    () => bandEngine.getInstrumentState(backing.guitarInstrument),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backing.guitarInstrument, loadRevision]
  );

  const selectedSlot = useMemo(() => {
    if (!editingCell) return null;
    const sec = backing.sections.find((s) => s.id === editingCell.sectionId);
    if (!sec) return null;
    const chord = sec.chords.find((c) => c.id === editingCell.chordId);
    if (!chord) return null;
    return { sec, chord };
  }, [backing.sections, editingCell]);

  const firstChordTransposed = useMemo(() => {
    const first = backing.sections.find((s) => s.chords.length > 0)?.chords[0];
    return first ? transposeChordSymbol(first.symbol, backing.transposeSemitones) : 'NC';
  }, [backing.sections, backing.transposeSemitones]);

  const secondChordTransposed = useMemo(() => {
    const flat: ChordSlot[] = [];
    for (const s of backing.sections) {
      for (const c of s.chords) {
        flat.push(c);
        if (flat.length >= 2) break;
      }
      if (flat.length >= 2) break;
    }
    return flat[1] ? transposeChordSymbol(flat[1].symbol, backing.transposeSemitones) : null;
  }, [backing.sections, backing.transposeSemitones]);

  const commitCellDraft = (
    sectionId: string,
    chordId: string,
    rawText: string,
    advanceNext = false
  ) => {
    const trimmed = rawText.trim();
    let lastInsertedId = chordId;
    let nextSectionsPreview = backing.sections;

    if (trimmed.length > 0) {
      // Allow Band-in-a-Box style split bar typing: "Dm7 G7" splits a 4-beat bar into 2+2 beats
      const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
      const stamp = Date.now();
      nextSectionsPreview = backing.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const idx = sec.chords.findIndex((c) => c.id === chordId);
        if (idx === -1) return sec;
        const orig = sec.chords[idx];

        if (tokens.length >= 2 && orig.beats >= 2) {
          const count = Math.min(orig.beats, tokens.length);
          const base = Math.floor(orig.beats / count);
          const rem = orig.beats - base * count;
          const splitSlots: ChordSlot[] = tokens.slice(0, count).map((sym, i) => ({
            id: i === 0 ? orig.id : `ch-${stamp}-${i}`,
            symbol: sym,
            beats: base + (i === 0 ? rem : 0),
          }));
          lastInsertedId = splitSlots[splitSlots.length - 1].id;
          const nextChords = [...sec.chords];
          nextChords.splice(idx, 1, ...splitSlots);
          return { ...sec, chords: nextChords };
        }

        return {
          ...sec,
          chords: sec.chords.map((c) =>
            c.id === chordId ? { ...c, symbol: tokens[0] } : c
          ),
        };
      });

      onChangeBacking((prev) => ({
        ...prev,
        sections: nextSectionsPreview,
      }));
    }

    if (advanceNext) {
      const flat: Array<{ sectionId: string; chord: ChordSlot }> = [];
      for (const sec of nextSectionsPreview) {
        for (const ch of sec.chords) {
          flat.push({ sectionId: sec.id, chord: ch });
        }
      }
      const curIdx = flat.findIndex(
        (x) => x.sectionId === sectionId && x.chord.id === lastInsertedId
      );
      if (curIdx >= 0 && curIdx + 1 < flat.length) {
        const next = flat[curIdx + 1];
        setEditingCell({
          sectionId: next.sectionId,
          chordId: next.chord.id,
          draft: next.chord.symbol,
        });
        return;
      }
    }

    setEditingCell(null);
  };

  const updateChordSlot = (
    sectionId: string,
    chordId: string,
    updater: (slot: ChordSlot) => ChordSlot
  ) => {
    onChangeBacking((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id !== sectionId
          ? sec
          : {
              ...sec,
              chords: sec.chords.map((ch) => {
                if (ch.id !== chordId) return ch;
                const updated = updater(ch);
                setEditingCell((cur) =>
                  cur && cur.chordId === chordId
                    ? { ...cur, draft: updated.symbol }
                    : cur
                );
                return updated;
              }),
            }
      ),
    }));
  };

  const addChordToSection = (sectionId: string) => {
    const newId = `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const sec = backing.sections.find((s) => s.id === sectionId);
    const last = sec?.chords[sec.chords.length - 1];
    const nextSymbol = last ? last.symbol : 'Cmaj7';
    const nextBeats = last ? last.beats : beatsPerBar;

    onChangeBacking((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id !== sectionId
          ? s
          : {
              ...s,
              chords: [...s.chords, { id: newId, symbol: nextSymbol, beats: nextBeats }],
            }
      ),
    }));
    setEditingCell({ sectionId, chordId: newId, draft: nextSymbol });
  };

  const duplicateChord = (sectionId: string, chord: ChordSlot) => {
    const newId = `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    onChangeBacking((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const idx = sec.chords.findIndex((c) => c.id === chord.id);
        const copy: ChordSlot = { ...chord, id: newId };
        const nextChords = [...sec.chords];
        nextChords.splice(idx + 1, 0, copy);
        return { ...sec, chords: nextChords };
      }),
    }));
    setEditingCell({ sectionId, chordId: newId, draft: chord.symbol });
  };

  const removeChord = (sectionId: string, chordId: string) => {
    onChangeBacking((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId || sec.chords.length <= 1) return sec;
        return {
          ...sec,
          chords: sec.chords.filter((c) => c.id !== chordId),
        };
      }),
    }));
    setEditingCell(null);
  };

  const addSection = () => {
    const secIdx = backing.sections.length;
    const secId = `sec-${Date.now()}`;
    const letter = String.fromCharCode(65 + (secIdx % 26));
    const newSec: BackingSection = {
      id: secId,
      name: `Sezione ${letter}`,
      repeats: 1,
      chords: [
        { id: `ch-${Date.now()}-1`, symbol: 'Dm7', beats: beatsPerBar },
        { id: `ch-${Date.now()}-2`, symbol: 'G7', beats: beatsPerBar },
        { id: `ch-${Date.now()}-3`, symbol: 'Cmaj7', beats: beatsPerBar },
        { id: `ch-${Date.now()}-4`, symbol: 'A7', beats: beatsPerBar },
      ],
    };
    onChangeBacking((prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
  };

  const removeSection = (sectionId: string) => {
    onChangeBacking((prev) => {
      if (prev.sections.length <= 1) return prev;
      return {
        ...prev,
        loopSectionId: prev.loopSectionId === sectionId ? null : prev.loopSectionId,
        sections: prev.sections.filter((s) => s.id !== sectionId),
      };
    });
    if (editingCell?.sectionId === sectionId) {
      setEditingCell(null);
    }
  };

  const auditionBass = () => {
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(backing.bassInstrument);
    const first = backing.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'C', backing.transposeSemitones)
    );
    const rootMidi = Math.max(
      28,
      Math.min(48, 36 + parsed.bassPc + backing.bassOctaveShift * 12)
    );
    const now = ctx.currentTime + 0.02;
    bandEngine.triggerNote(backing.bassInstrument, rootMidi, now, 0.34, 0.9, backing.bassVolume, 0);
    bandEngine.triggerNote(backing.bassInstrument, rootMidi + 7, now + 0.28, 0.35, 0.78, backing.bassVolume, 0);
  };

  const auditionChord = () => {
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(backing.chordInstrument);
    const first = backing.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'Cmaj7', backing.transposeSemitones)
    );
    const baseMidi = 60 + parsed.rootPc + backing.chordVoicingRegister * 7;
    const notes = (parsed.isNoChord ? [0, 4, 7, 11] : parsed.intervals.slice(0, 4)).map(
      (iv) => baseMidi + iv
    );
    const now = ctx.currentTime + 0.02;
    notes.forEach((n, idx) => {
      bandEngine.triggerNote(
        backing.chordInstrument,
        n,
        now + idx * 0.015,
        0.75,
        0.82,
        backing.chordVolume,
        -0.18 + (notes.length > 1 ? ((idx / (notes.length - 1)) - 0.5) * 0.16 : 0)
      );
    });
  };

  const auditionGuitar = () => {
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(backing.guitarInstrument);
    const first = backing.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'Cmaj7', backing.transposeSemitones)
    );
    const baseMidi = 55 + parsed.rootPc + backing.guitarVoicingRegister * 7;
    const notes = (parsed.isNoChord ? [0, 4, 7, 11] : parsed.intervals.slice(0, 4)).map(
      (iv) => baseMidi + iv
    );
    const now = ctx.currentTime + 0.02;
    notes.forEach((n, idx) => {
      bandEngine.triggerNote(
        backing.guitarInstrument,
        n,
        now + idx * 0.014,
        0.65,
        0.84,
        backing.guitarVolume,
        0.22 + (notes.length > 1 ? ((idx / (notes.length - 1)) - 0.5) * 0.12 : 0)
      );
    });
  };

  const parsedSelectedParts = selectedSlot
    ? splitChordParts(selectedSlot.chord.symbol)
    : null;

  const displayedCurrentChord = live.isPlaying
    ? live.activeChordSymbol ?? firstChordTransposed
    : firstChordTransposed;
  const displayedNextChord = live.isPlaying
    ? live.nextChordSymbol
    : secondChordTransposed;

  return (
    <section
      id="basi"
      aria-label="Foglio Accordi e Band"
      className="flex flex-col gap-4"
    >
      {/* 1. Full-Width Desktop Transport & Song Control Strip */}
      <div className="border border-white/10 bg-[#0F1218] rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        {/* Song Identity + Play */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Ferma riproduzione' : 'Avvia base'}
            className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isPlaying
                ? 'bg-[#FF2A6D] text-white hover:bg-[#FF2A6D]/90'
                : 'bg-[#00F0FF] text-[#08090C] hover:bg-[#33F3FF]'
            }`}
          >
            {isPlaying ? (
              <Square className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <div className="min-w-0">
            {editingTitle ? (
              <input
                ref={titleInputRef}
                type="text"
                value={titleDraft}
                aria-label="Rinomina titolo brano"
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  setEditingTitle(false);
                  const clean = titleDraft.trim();
                  if (clean) onRenameSong(clean);
                  else setTitleDraft(songTitle);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setEditingTitle(false);
                    const clean = titleDraft.trim();
                    if (clean) onRenameSong(clean);
                    else setTitleDraft(songTitle);
                  } else if (e.key === 'Escape') {
                    setEditingTitle(false);
                    setTitleDraft(songTitle);
                  }
                }}
                className="font-display text-lg sm:text-xl font-bold text-[#00F0FF] bg-transparent border-b border-[#00F0FF] focus:outline-none max-w-[260px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Clicca per rinominare il brano"
                className="group flex items-center gap-1.5 text-left max-w-full cursor-pointer"
              >
                <h1 className="font-display text-lg sm:text-xl font-bold text-white group-hover:text-[#00F0FF] transition-colors truncate">
                  {songTitle}
                </h1>
                <Pencil className="w-3.5 h-3.5 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </button>
            )}
            <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
              <span className="truncate max-w-[260px]">{songSubtitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-slate-300">
                {beatsPerBar}/{beatUnit}
              </span>
              <span aria-hidden="true" className="lg:hidden">·</span>
              <span className="font-mono-tabular text-[#00F0FF] font-semibold lg:hidden">
                {displayedCurrentChord}
                {displayedNextChord ? ` → ${displayedNextChord}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Fast Studio Controls: BPM, Transpose, Real Book, Band Style, Save, Install */}
        <div className="flex flex-wrap items-center gap-2">
          {/* BPM Stepper */}
          <div className="flex items-center gap-0.5 bg-[#08090C] border border-white/10 rounded-md px-1.5 min-h-[40px]">
            <span className="text-[11px] text-slate-400 px-1.5">BPM</span>
            <button
              type="button"
              onClick={() => onChangeBpm(Math.max(40, bpm - 4))}
              aria-label="Riduci BPM"
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-white/8 text-slate-300 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="min-w-[44px] text-center font-mono-tabular text-xs font-bold text-white">
              {bpm}
            </span>
            <button
              type="button"
              onClick={() => onChangeBpm(Math.min(260, bpm + 4))}
              aria-label="Aumenta BPM"
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-white/8 text-slate-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Key Transpose */}
          <div className="flex items-center gap-0.5 bg-[#08090C] border border-white/10 rounded-md px-1.5 min-h-[40px]">
            <span className="text-[11px] text-slate-400 px-1.5">Tono</span>
            <button
              type="button"
              onClick={() =>
                onChangeBacking((prev) => ({
                  ...prev,
                  transposeSemitones: Math.max(-6, prev.transposeSemitones - 1),
                }))
              }
              aria-label="Abbassa tonalità di un semitono"
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-white/8 text-slate-300 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeBacking((prev) => ({ ...prev, transposeSemitones: 0 }))
              }
              title="Torna alla tonalità originale"
              className="min-w-[42px] text-center font-mono-tabular text-xs font-bold text-[#00F0FF] cursor-pointer"
            >
              {backing.transposeSemitones > 0
                ? `+${backing.transposeSemitones}`
                : backing.transposeSemitones}{' '}
              st
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeBacking((prev) => ({
                  ...prev,
                  transposeSemitones: Math.min(6, prev.transposeSemitones + 1),
                }))
              }
              aria-label="Alza tonalità di un semitono"
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-white/8 text-slate-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live Drummer Stick Count-In Toggle (ON by default) */}
          <button
            type="button"
            onClick={onToggleCountIn}
            title="Count-in del batterista (1 battuta di bacchette prima di partire)"
            className={`min-h-[40px] px-2.5 rounded-md border text-xs font-mono-tabular font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              countInEnabled
                ? 'bg-[#F59E0B]/12 border-[#F59E0B]/55 text-[#F59E0B]'
                : 'bg-[#08090C] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Drum className="w-3.5 h-3.5 shrink-0" />
            <span>Count-in {countInEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Open Real Book (1,382 GitHub Standards) */}
          <button
            type="button"
            onClick={onOpenRealBook}
            className="min-h-[40px] px-3.5 rounded-md bg-[#00F0FF]/12 border border-[#00F0FF]/50 hover:bg-[#00F0FF]/20 text-xs font-display font-semibold text-[#00F0FF] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>1.382 Standard</span>
          </button>

          {/* Band Style Selector — Changes ONLY Style/Arrangement, NEVER erases loaded song chords */}
          <div
            title="Cambia stile band (batteria, basso e comping) mantenendo gli accordi del brano"
            className="flex items-center bg-[#08090C] border border-white/12 rounded-md min-h-[40px] pl-2.5 pr-1 focus-within:border-[#00F0FF]"
          >
            <label htmlFor="quick-style-select" className="text-[11px] text-slate-400 mr-1.5 shrink-0">
              Stile
            </label>
            <select
              id="quick-style-select"
              value={activeStyleId ?? ''}
              onChange={(e) => {
                const found = backingPresets.find((p) => p.id === e.target.value);
                if (found) onApplyBandStyle(found);
              }}
              className="min-h-[36px] max-w-[175px] pr-2 bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
            >
              <option value="" disabled className="bg-[#0F1218] text-slate-400">
                Personalizzato
              </option>
              {backingPresets.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#0F1218] text-white">
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Direct Save Song + Style Button */}
          <button
            type="button"
            onClick={() => {
              onSaveSong(songTitle.trim() || 'Base KRONO');
              setJustSaved(true);
              window.setTimeout(() => setJustSaved(false), 1800);
            }}
            title="Salva brano e stile attuale nella Libreria locale"
            className="min-h-[40px] px-3 rounded-md border border-white/12 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {justSaved ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#00F0FF]" />
                <span className="text-[#00F0FF]">Salvato</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Salva</span>
              </>
            )}
          </button>

          {/* In-App PWA Install Button (renders when installable on Desktop/Android/iOS) */}
          <PWAInstallButton />
        </div>
      </div>

      {/* 2. Desktop Split Studio Workspace: Full-Width Chord Sheet (Left) + Docked Band Mixer (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_356px] gap-4 items-start">
        {/* LEFT MAIN CANVAS: Band-in-a-Box Chord Sheet */}
        <div className="border border-white/10 bg-[#0F1218] rounded-xl p-4 sm:p-5 flex flex-col gap-4 min-w-0">
          {/* Sheet Utility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/8">
            <div className="text-xs text-slate-400">
              Clicca una battuta per scrivere l&rsquo;accordo (es.{' '}
              <span className="font-mono-tabular text-slate-200">Dm7</span> o{' '}
              <span className="font-mono-tabular text-slate-200">Dm7 G7</span>) ·{' '}
              <span className="font-mono-tabular text-slate-300">Invio</span> /{' '}
              <span className="font-mono-tabular text-slate-300">Tab</span> passa alla successiva
            </div>

            {/* Wide Desktop 4 vs 8 bars per row toggle */}
            <div className="hidden xl:flex items-center gap-1 bg-[#08090C] border border-white/10 rounded-md p-0.5 shrink-0">
              <Columns2 className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1" />
              <button
                type="button"
                onClick={() => setBarsPerRowDesktop(4)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                  barsPerRowDesktop === 4
                    ? 'bg-[#151922] text-[#00F0FF] font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                4 / riga
              </button>
              <button
                type="button"
                onClick={() => setBarsPerRowDesktop(8)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                  barsPerRowDesktop === 8
                    ? 'bg-[#151922] text-[#00F0FF] font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                8 / riga
              </button>
            </div>
          </div>

          {/* Sections & Chord Grid */}
          <div className="flex flex-col gap-4">
            {backing.sections.map((sec, sIdx) => {
              const shortLetter = getSectionShortLetter(sec.name, sIdx);
              const isSectionLooping = backing.loopSectionId === sec.id;
              const isPlayingSection = live.isPlaying && live.activeSectionId === sec.id;

              return (
                <div key={sec.id} className="flex flex-col gap-2">
                  {/* Section Header Line */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded flex items-center justify-center font-display text-xs font-bold ${
                          isPlayingSection
                            ? 'bg-[#00F0FF] text-[#08090C]'
                            : 'bg-[#151922] text-slate-200 border border-white/12'
                        }`}
                      >
                        {shortLetter}
                      </span>
                      <span className="text-xs font-medium text-slate-200">
                        {sec.name}
                        {sec.repeats > 1 ? ` · ${sec.repeats}x` : ''}
                      </span>
                      {isSectionLooping && (
                        <span className="text-[11px] font-mono-tabular text-[#F59E0B]">
                          · Loop attivo
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeBacking((prev) => ({
                            ...prev,
                            loopSectionId: prev.loopSectionId === sec.id ? null : sec.id,
                          }))
                        }
                        className={`min-h-[30px] px-2.5 rounded text-[11px] font-medium border flex items-center gap-1 transition-colors cursor-pointer ${
                          isSectionLooping
                            ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
                            : 'bg-transparent border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Repeat className="w-3 h-3" />
                        <span>Loop</span>
                      </button>

                      {showProBand && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeBacking((prev) => ({
                                ...prev,
                                sections: prev.sections.map((s) =>
                                  s.id === sec.id
                                    ? { ...s, repeats: s.repeats >= 4 ? 1 : s.repeats + 1 }
                                    : s
                                ),
                              }))
                            }
                            className="min-h-[30px] px-2.5 rounded text-[11px] font-mono-tabular border border-white/10 bg-[#151922] text-slate-300 hover:text-white cursor-pointer"
                          >
                            Ripeti {sec.repeats}x
                          </button>
                          {backing.sections.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSection(sec.id)}
                              aria-label={`Elimina ${sec.name}`}
                              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded border border-white/10 text-slate-400 hover:text-[#FF2A6D] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Real Book Grid (4 cols default, optional 8 cols on wide desktop) */}
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-4 ${
                      barsPerRowDesktop === 8 ? 'xl:grid-cols-8' : 'xl:grid-cols-4'
                    } border-t border-l border-white/12 rounded-lg overflow-hidden bg-[#08090C]/90`}
                  >
                    {sec.chords.map((slot, idx) => {
                      const displaySymbol = transposeChordSymbol(
                        slot.symbol,
                        backing.transposeSemitones
                      );
                      const isPlayingThis =
                        live.isPlaying &&
                        live.activeSectionId === sec.id &&
                        live.activeChordId === slot.id;
                      const isEditing =
                        editingCell?.sectionId === sec.id &&
                        editingCell?.chordId === slot.id;

                      return (
                        <div
                          key={slot.id}
                          onClick={() => {
                            if (!isEditing) {
                              setEditingCell({
                                sectionId: sec.id,
                                chordId: slot.id,
                                draft: slot.symbol,
                              });
                            }
                          }}
                          className={`relative ${
                            barsPerRowDesktop === 8 ? 'min-h-[66px] px-2.5 py-2' : 'min-h-[76px] px-3.5 py-2.5'
                          } border-r border-b border-white/12 flex flex-col justify-between transition-colors cursor-text ${
                            isPlayingThis
                              ? 'bg-[#00F0FF]/16'
                              : isEditing
                                ? 'bg-[#151922]'
                                : 'hover:bg-[#121620]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-500">
                            <span>{idx + 1}</span>
                            {slot.beats !== beatsPerBar && (
                              <span className="text-[#F59E0B]">{slot.beats}b</span>
                            )}
                          </div>

                          {isEditing ? (
                            <input
                              ref={cellInputRef}
                              type="text"
                              value={editingCell.draft}
                              aria-label={`Modifica accordo battuta ${idx + 1}`}
                              onChange={(e) =>
                                setEditingCell((cur) =>
                                  cur ? { ...cur, draft: e.target.value } : null
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Tab') {
                                  e.preventDefault();
                                  commitCellDraft(sec.id, slot.id, editingCell.draft, true);
                                } else if (e.key === 'Escape') {
                                  setEditingCell(null);
                                }
                              }}
                              onBlur={() => {
                                if (!showChordHelper) {
                                  commitCellDraft(sec.id, slot.id, editingCell.draft, false);
                                }
                              }}
                              className={`w-full bg-transparent font-display ${
                                barsPerRowDesktop === 8 ? 'text-base' : 'text-xl'
                              } font-bold text-[#00F0FF] focus:outline-none border-b border-[#00F0FF]/70 pb-0.5`}
                            />
                          ) : (
                            <div
                              className={`font-display ${
                                barsPerRowDesktop === 8
                                  ? 'text-base 2xl:text-lg'
                                  : 'text-xl xl:text-2xl'
                              } font-bold tracking-tight truncate ${
                                isPlayingThis ? 'text-[#00F0FF]' : 'text-white'
                              }`}
                            >
                              {displaySymbol}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Quick "+ Battuta" cell */}
                    <button
                      type="button"
                      onClick={() => addChordToSection(sec.id)}
                      className={`${
                        barsPerRowDesktop === 8 ? 'min-h-[66px]' : 'min-h-[76px]'
                      } px-3 py-2 border-r border-b border-white/12 flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-[#00F0FF] hover:bg-[#121620] transition-colors cursor-pointer`}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Battuta</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Sheet Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addSection}
                className="min-h-[36px] px-3 rounded-md border border-white/10 bg-[#151922] hover:border-white/25 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuova Sezione</span>
              </button>

              {selectedSlot && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowChordHelper((v) => !v)}
                  className={`min-h-[36px] px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                    showChordHelper
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#00F0FF]'
                      : 'bg-[#151922] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {showChordHelper ? 'Chiudi Tastierino' : 'Tastierino Accordi'}
                </button>
              )}
            </div>

            <span className="text-xs font-mono-tabular text-slate-500">
              {backing.sections.reduce((acc, s) => acc + s.chords.length, 0)} battute totali ·{' '}
              {backing.sections.length} {backing.sections.length === 1 ? 'sezione' : 'sezioni'}
            </span>
          </div>

          {/* Optional Click-Button Chord Picker */}
          {showChordHelper && selectedSlot && parsedSelectedParts && (
            <div className="rounded-lg border border-white/12 bg-[#08090C] p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Accordo selezionato:</span>
                  <strong className="font-display text-base text-[#00F0FF]">
                    {selectedSlot.chord.symbol}
                  </strong>
                  <span className="font-mono-tabular text-slate-400">
                    ({selectedSlot.chord.beats} beat)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                        ...c,
                        beats: Math.max(1, c.beats - 1),
                      }))
                    }
                    className="min-h-[32px] px-2 rounded border border-white/10 bg-[#151922] text-xs text-slate-200 cursor-pointer"
                  >
                    -1b
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                        ...c,
                        beats: Math.min(16, c.beats + 1),
                      }))
                    }
                    className="min-h-[32px] px-2 rounded border border-white/10 bg-[#151922] text-xs text-slate-200 cursor-pointer"
                  >
                    +1b
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateChord(selectedSlot.sec.id, selectedSlot.chord)}
                    className="min-h-[32px] px-2.5 rounded border border-white/10 bg-[#151922] text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Duplica</span>
                  </button>
                  {selectedSlot.sec.chords.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        removeChord(selectedSlot.sec.id, selectedSlot.chord.id)
                      }
                      className="min-h-[32px] px-2.5 rounded border border-[#FF2A6D]/40 bg-[#FF2A6D]/10 text-xs text-[#FF2A6D] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Elimina</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowChordHelper(false)}
                    aria-label="Chiudi tastierino"
                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded border border-white/10 bg-[#151922] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="grid grid-cols-6 gap-1">
                  {ROOTS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        const q =
                          parsedSelectedParts.quality === 'NC'
                            ? ''
                            : parsedSelectedParts.quality;
                        const sym = `${r}${q}${
                          parsedSelectedParts.slash ? `/${parsedSelectedParts.slash}` : ''
                        }`;
                        updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                          ...c,
                          symbol: sym,
                        }));
                      }}
                      className={`min-h-[34px] rounded text-xs font-mono-tabular font-semibold border cursor-pointer ${
                        parsedSelectedParts.quality !== 'NC' &&
                        parsedSelectedParts.root === r
                          ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF]'
                          : 'bg-[#151922] text-slate-200 border-white/10 hover:border-white/30'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {QUALITIES.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        const sym =
                          q.suffix === 'NC'
                            ? 'NC'
                            : `${parsedSelectedParts.root}${q.suffix}${
                                parsedSelectedParts.slash
                                  ? `/${parsedSelectedParts.slash}`
                                  : ''
                              }`;
                        updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                          ...c,
                          symbol: sym,
                        }));
                      }}
                      className={`min-h-[34px] rounded text-xs font-mono-tabular border cursor-pointer ${
                        (q.suffix === 'NC'
                          ? parsedSelectedParts.quality === 'NC'
                          : parsedSelectedParts.quality === q.suffix)
                          ? 'bg-[#00F0FF]/20 text-[#00F0FF] border-[#00F0FF]'
                          : 'bg-[#151922] text-slate-200 border-white/10 hover:border-white/30'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT DOCKED STUDIO RACK: Live Chord Monitor + 4-Channel Band Mixer + Pro Styles */}
        <aside
          aria-label="Mixer Band e Monitor Accordi"
          className="border border-white/10 bg-[#0F1218] rounded-xl p-4 flex flex-col gap-3.5 lg:sticky lg:top-[76px]"
        >
          {/* Live Stage Chord Monitor / Drummer Count-In Display */}
          <div
            className={`rounded-lg border px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
              live.isCountingIn
                ? 'border-[#F59E0B]/70 bg-[#F59E0B]/10'
                : 'border-white/10 bg-[#08090C]'
            }`}
          >
            {live.isCountingIn ? (
              <>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#F59E0B]">
                    Count-in Batterista
                  </div>
                  <div className="font-display text-3xl font-bold font-mono-tabular tracking-tight text-[#F59E0B] leading-tight">
                    {live.countInBeat} / {live.countInTotalBeats || beatsPerBar}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-400">Ingresso su</div>
                  <div className="font-display text-xl font-bold text-[#00F0FF] leading-tight">
                    {live.nextChordSymbol ?? firstChordTransposed}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                    Pronti al 1...
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">
                    {live.isPlaying ? 'Accordo in corso' : 'Primo accordo'}
                  </div>
                  <div className="font-display text-3xl font-bold tracking-tight text-[#00F0FF] leading-tight truncate">
                    {displayedCurrentChord}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-500">Prossimo</div>
                  <div className="font-display text-lg font-semibold text-slate-200 leading-tight">
                    {displayedNextChord ?? '—'}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                    Bar {live.isPlaying ? live.currentBar : 1} · Beat{' '}
                    {live.isPlaying ? Math.max(1, live.currentBeat + 1) : 1}/{beatsPerBar}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 5-Channel Band Mixer Strips (Drums, Bass, Piano/Keys, Guitar, Click) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {/* 1. Drums */}
            <div className="rounded-lg border border-white/10 bg-[#08090C]/75 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold text-white flex items-center gap-1.5">
                  <Drum className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Batteria
                </span>
                <button
                  type="button"
                  onClick={onToggleDrumEnabled}
                  className={`min-h-[28px] px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                    drumEnabled
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#00F0FF]'
                      : 'bg-[#151922] border-white/10 text-slate-500'
                  }`}
                >
                  {drumEnabled ? 'Attiva' : 'Muta'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(drumMasterVolume * 100)}
                  onChange={(e) => onChangeDrumMasterVolume(Number(e.target.value) / 100)}
                  aria-label="Volume batteria"
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(drumMasterVolume * 100)}%
                </span>
              </div>
            </div>

            {/* 2. Bass */}
            <div className="rounded-lg border border-white/10 bg-[#08090C]/75 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold text-white flex items-center gap-1.5">
                  <Guitar className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Basso
                  {bassState === 'loading' && (
                    <Loader2 className="w-3 h-3 animate-spin text-[#00F0FF]" />
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={auditionBass}
                    title="Ascolta anteprima basso"
                    aria-label="Ascolta anteprima basso"
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded border border-white/10 bg-[#151922] text-slate-300 hover:text-[#00F0FF] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBacking((prev) => ({ ...prev, bassMuted: !prev.bassMuted }))
                    }
                    className={`min-h-[28px] px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      !backing.bassMuted && backing.bassEnabled
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#00F0FF]'
                        : 'bg-[#FF2A6D]/15 border-[#FF2A6D]/50 text-[#FF2A6D]'
                    }`}
                  >
                    {!backing.bassMuted && backing.bassEnabled ? 'Attivo' : 'Muto'}
                  </button>
                </div>
              </div>

              <select
                aria-label="Strumento basso"
                value={backing.bassInstrument}
                onChange={(e) => {
                  const id = e.target.value as BassInstrumentId;
                  audioEngine.ensureContext();
                  void bandEngine.prewarmInstrument(id);
                  onChangeBacking((prev) => ({ ...prev, bassInstrument: id }));
                }}
                className="min-h-[32px] px-2 rounded bg-[#151922] border border-white/10 text-xs text-slate-200 focus:border-[#00F0FF] focus:outline-none cursor-pointer"
              >
                {BASS_INSTRUMENT_OPTIONS.map((inst) => (
                  <option key={inst.id} value={inst.id} className="bg-[#0F1218]">
                    {inst.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="bass-fx-preset"
                  className="text-[10px] font-mono-tabular text-slate-500 uppercase tracking-wider shrink-0"
                >
                  FX
                </label>
                <select
                  id="bass-fx-preset"
                  aria-label="Catena effetti basso"
                  value={backing.bassFxPreset ?? 'auto'}
                  onChange={(e) => {
                    const fx = e.target.value as BassFxPresetId;
                    audioEngine.ensureContext();
                    onChangeBacking((prev) => ({ ...prev, bassFxPreset: fx }));
                  }}
                  className="flex-1 min-w-0 min-h-[26px] px-1.5 rounded bg-[#10141C] border border-white/8 text-[11px] text-slate-300 focus:border-[#00F0FF] focus:outline-none cursor-pointer"
                >
                  {BASS_FX_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0F1218]">
                      {opt.id === 'auto'
                        ? `Auto · ${BASS_FX_SPECS[resolvedBassFx].shortLabel}`
                        : opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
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
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(backing.bassVolume * 100)}%
                </span>
              </div>
            </div>

            {/* 3. Piano / Keys (Independent from Guitar) */}
            <div className="rounded-lg border border-white/10 bg-[#08090C]/75 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold text-white flex items-center gap-1.5">
                  <Piano className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Piano / Tastiere
                  {chordState === 'loading' && (
                    <Loader2 className="w-3 h-3 animate-spin text-[#00F0FF]" />
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={auditionChord}
                    title="Ascolta anteprima piano o tastiera"
                    aria-label="Ascolta anteprima piano o tastiera"
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded border border-white/10 bg-[#151922] text-slate-300 hover:text-[#00F0FF] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBacking((prev) => {
                        const currentlyOn = prev.chordEnabled && !prev.chordMuted;
                        return {
                          ...prev,
                          chordEnabled: !currentlyOn ? true : prev.chordEnabled,
                          chordMuted: currentlyOn,
                        };
                      })
                    }
                    className={`min-h-[28px] px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      !backing.chordMuted && backing.chordEnabled
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#00F0FF]'
                        : 'bg-[#FF2A6D]/15 border-[#FF2A6D]/50 text-[#FF2A6D]'
                    }`}
                  >
                    {!backing.chordMuted && backing.chordEnabled ? 'Attivo' : 'Muto'}
                  </button>
                </div>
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
                className="min-h-[32px] px-2 rounded bg-[#151922] border border-white/10 text-xs text-slate-200 focus:border-[#00F0FF] focus:outline-none cursor-pointer"
              >
                {CHORD_INSTRUMENT_OPTIONS.map((inst) => (
                  <option key={inst.id} value={inst.id} className="bg-[#0F1218]">
                    {inst.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="keys-fx-preset"
                  className="text-[10px] font-mono-tabular text-slate-500 uppercase tracking-wider shrink-0"
                >
                  FX
                </label>
                <select
                  id="keys-fx-preset"
                  aria-label="Catena effetti piano e tastiere"
                  value={backing.keysFxPreset ?? 'auto'}
                  onChange={(e) => {
                    const fx = e.target.value as KeysFxPresetId;
                    audioEngine.ensureContext();
                    onChangeBacking((prev) => ({ ...prev, keysFxPreset: fx }));
                  }}
                  className="flex-1 min-w-0 min-h-[26px] px-1.5 rounded bg-[#10141C] border border-white/8 text-[11px] text-slate-300 focus:border-[#00F0FF] focus:outline-none cursor-pointer"
                >
                  {KEYS_FX_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0F1218]">
                      {opt.id === 'auto'
                        ? `Auto · ${KEYS_FX_SPECS[resolvedKeysFx].shortLabel}`
                        : opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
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
                  aria-label="Volume piano e tastiere"
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(backing.chordVolume * 100)}%
                </span>
              </div>
            </div>

            {/* 4. Guitar (Simultaneous Independent Channel) */}
            <div className="rounded-lg border border-white/10 bg-[#08090C]/75 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold text-white flex items-center gap-1.5">
                  <Guitar className="w-3.5 h-3.5 text-[#F59E0B]" />
                  Chitarra
                  {guitarState === 'loading' && (
                    <Loader2 className="w-3 h-3 animate-spin text-[#F59E0B]" />
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={auditionGuitar}
                    title="Ascolta anteprima chitarra"
                    aria-label="Ascolta anteprima chitarra"
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded border border-white/10 bg-[#151922] text-slate-300 hover:text-[#F59E0B] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBacking((prev) => {
                        const currentlyOn = prev.guitarEnabled && !prev.guitarMuted;
                        return {
                          ...prev,
                          guitarEnabled: !currentlyOn ? true : prev.guitarEnabled,
                          guitarMuted: currentlyOn,
                        };
                      })
                    }
                    className={`min-h-[28px] px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      !backing.guitarMuted && backing.guitarEnabled
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/55 text-[#F59E0B]'
                        : 'bg-[#FF2A6D]/15 border-[#FF2A6D]/50 text-[#FF2A6D]'
                    }`}
                  >
                    {!backing.guitarMuted && backing.guitarEnabled ? 'Attiva' : 'Muta'}
                  </button>
                </div>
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
                className="min-h-[32px] px-2 rounded bg-[#151922] border border-white/10 text-xs text-slate-200 focus:border-[#F59E0B] focus:outline-none cursor-pointer"
              >
                {GUITAR_INSTRUMENT_OPTIONS.map((inst) => (
                  <option key={inst.id} value={inst.id} className="bg-[#0F1218]">
                    {inst.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="guitar-fx-preset"
                  className="text-[10px] font-mono-tabular text-slate-500 uppercase tracking-wider shrink-0"
                >
                  FX
                </label>
                <select
                  id="guitar-fx-preset"
                  aria-label="Catena effetti chitarra"
                  value={backing.guitarFxPreset ?? 'auto'}
                  onChange={(e) => {
                    const fx = e.target.value as GuitarFxPresetId;
                    audioEngine.ensureContext();
                    onChangeBacking((prev) => ({ ...prev, guitarFxPreset: fx }));
                  }}
                  className="flex-1 min-w-0 min-h-[26px] px-1.5 rounded bg-[#10141C] border border-white/8 text-[11px] text-slate-300 focus:border-[#F59E0B] focus:outline-none cursor-pointer"
                >
                  {GUITAR_FX_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0F1218]">
                      {opt.id === 'auto'
                        ? `Auto · ${GUITAR_FX_SPECS[resolvedGuitarFx].shortLabel}`
                        : opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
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
                  className="flex-1 accent-[#F59E0B] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(backing.guitarVolume * 100)}%
                </span>
              </div>
            </div>

            {/* 5. Metronome Click */}
            <div className="rounded-lg border border-white/10 bg-[#08090C]/75 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold text-white flex items-center gap-1.5">
                  {metronome.enabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#00F0FF]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  Click Metro
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeMetronome((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`min-h-[28px] px-2.5 rounded text-[11px] font-semibold border cursor-pointer ${
                    metronome.enabled
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#00F0FF]'
                      : 'bg-[#151922] border-white/10 text-slate-500'
                  }`}
                >
                  {metronome.enabled ? 'Attivo' : 'Spento'}
                </button>
              </div>
              <div className="flex items-center gap-2">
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
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(metronome.volume * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Groove, Reverb, Multiband Mastering & Manual Band Fill Strip */}
          <div className="rounded-lg border border-white/10 bg-[#08090C]/85 p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-semibold text-white">
                Groove, Spazio &amp; Mastering
              </span>
              <button
                type="button"
                onClick={onTriggerFill}
                title="Lancia un fill coordinato di batteria, basso, piano e chitarra a fine battuta (tasto F)"
                className={`min-h-[28px] px-2.5 rounded text-[11px] font-display font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  live.fillArmed || live.variationTag === 'fill'
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#08090C]'
                    : 'bg-[#151922] border-[#F59E0B]/45 text-[#F59E0B] hover:bg-[#F59E0B]/15'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>{live.fillArmed ? 'Fill Armato' : 'Fill Ora'}</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="w-20 shrink-0">Humanize</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={humanize}
                  onChange={(e) => onChangeHumanize(Number(e.target.value))}
                  aria-label="Humanize timing e tocco band"
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-300 w-8 text-right">
                  {humanize}%
                </span>
              </label>

              <label className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="w-20 shrink-0">Dinamica</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dynamicVariation}
                  onChange={(e) => onChangeDynamicVariation(Number(e.target.value))}
                  aria-label="Dinamica e respiro della band"
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-300 w-8 text-right">
                  {dynamicVariation}%
                </span>
              </label>

              <label className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="w-20 shrink-0">Variaz. / Fill</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={rhythmVariation}
                  onChange={(e) => onChangeRhythmVariation(Number(e.target.value))}
                  aria-label="Variazioni ritmiche e fill automatici"
                  className="flex-1 accent-[#F59E0B] cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-300 w-8 text-right">
                  {rhythmVariation}%
                </span>
              </label>

              <label className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="w-20 shrink-0">Riverbero</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bandReverbLevel}
                  onChange={(e) => onChangeBandReverbLevel(Number(e.target.value))}
                  aria-label="Riverbero stereo della band"
                  className="flex-1 accent-[#00F0FF] cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-300 w-8 text-right">
                  {bandReverbLevel}%
                </span>
              </label>

              <div className="flex items-center gap-2 pt-1 border-t border-white/8 mt-0.5">
                <label
                  htmlFor="multiband-master-select"
                  className="text-[11px] text-slate-400 w-20 shrink-0"
                >
                  Multibanda
                </label>
                <select
                  id="multiband-master-select"
                  aria-label="Compressore multibanda master"
                  value={multibandMode}
                  onChange={(e) =>
                    onChangeMultibandMode(e.target.value as MultibandPresetId)
                  }
                  className="flex-1 min-w-0 min-h-[30px] px-2 rounded bg-[#151922] border border-white/10 text-[11px] text-slate-200 focus:border-[#00F0FF] focus:outline-none cursor-pointer"
                >
                  {MULTIBAND_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0F1218]">
                      {opt.id === 'auto'
                        ? `Auto · ${MULTIBAND_PRESET_SPECS[resolvedMultibandPreset].shortLabel}`
                        : opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Expandable Pro Band Settings inside Right Dock */}
          <div className="border-t border-white/8 pt-3 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowProBand((v) => !v)}
              aria-expanded={showProBand}
              className="min-h-[36px] w-full px-3 rounded-md border border-white/10 bg-[#08090C] hover:border-white/20 text-xs font-medium text-slate-300 hover:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#00F0FF]" />
                <span>Stili Band & Ottave (Pro)</span>
              </span>
              {showProBand ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#00F0FF]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showProBand && (
              <div className="rounded-lg border border-white/10 bg-[#08090C]/90 p-3 flex flex-col gap-3">
                {/* Bass Style & Octave */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-slate-200">
                      Basso ·{' '}
                      {formatLoadHint(
                        bassState,
                        BAND_INSTRUMENT_MANIFESTS[backing.bassInstrument as BandInstrumentId].zones
                          .length > 0
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({ ...prev, bassSolo: !prev.bassSolo }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold border cursor-pointer ${
                        backing.bassSolo
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-[#08090C]'
                          : 'bg-[#151922] border-white/10 text-slate-300'
                      }`}
                    >
                      Solo
                    </button>
                  </div>
                  <select
                    aria-label="Stile linea di basso"
                    value={backing.bassStyle}
                    onChange={(e) =>
                      onChangeBacking((prev) => ({
                        ...prev,
                        bassStyle: e.target.value as BassPatternStyle,
                      }))
                    }
                    className="w-full min-h-[34px] px-2.5 rounded bg-[#151922] border border-white/10 text-xs text-white cursor-pointer"
                  >
                    {BASS_STYLES.map((st) => (
                      <option key={st.id} value={st.id} className="bg-[#0F1218]">
                        Stile: {st.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Ottava Basso</span>
                    <div className="flex items-center gap-1">
                      {([-1, 0, 1] as const).map((oct) => (
                        <button
                          key={oct}
                          type="button"
                          onClick={() =>
                            onChangeBacking((prev) => ({ ...prev, bassOctaveShift: oct }))
                          }
                          className={`min-w-[30px] min-h-[28px] rounded text-xs font-mono-tabular border cursor-pointer ${
                            backing.bassOctaveShift === oct
                              ? 'bg-[#00F0FF]/20 border-[#00F0FF] text-[#00F0FF]'
                              : 'bg-[#151922] border-white/10 text-slate-400'
                          }`}
                        >
                          {oct > 0 ? `+${oct}` : oct}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/8 pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-slate-200">
                      Piano / Tastiere ·{' '}
                      {formatLoadHint(
                        chordState,
                        BAND_INSTRUMENT_MANIFESTS[backing.chordInstrument as BandInstrumentId].zones
                          .length > 0
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({ ...prev, chordSolo: !prev.chordSolo }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold border cursor-pointer ${
                        backing.chordSolo
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-[#08090C]'
                          : 'bg-[#151922] border-white/10 text-slate-300'
                      }`}
                    >
                      Solo
                    </button>
                  </div>
                  <select
                    aria-label="Stile accompagnamento piano e tastiere"
                    value={backing.compingStyle}
                    onChange={(e) =>
                      onChangeBacking((prev) => ({
                        ...prev,
                        compingStyle: e.target.value as CompingPatternStyle,
                      }))
                    }
                    className="w-full min-h-[34px] px-2.5 rounded bg-[#151922] border border-white/10 text-xs text-white cursor-pointer"
                  >
                    {COMP_STYLES.map((st) => (
                      <option key={st.id} value={st.id} className="bg-[#0F1218]">
                        Piano: {st.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Registro Piano</span>
                    <div className="flex items-center gap-1">
                      {([-1, 0, 1] as const).map((reg) => (
                        <button
                          key={reg}
                          type="button"
                          onClick={() =>
                            onChangeBacking((prev) => ({
                              ...prev,
                              chordVoicingRegister: reg,
                            }))
                          }
                          className={`min-w-[30px] min-h-[28px] rounded text-xs font-mono-tabular border cursor-pointer ${
                            backing.chordVoicingRegister === reg
                              ? 'bg-[#00F0FF]/20 border-[#00F0FF] text-[#00F0FF]'
                              : 'bg-[#151922] border-white/10 text-slate-400'
                          }`}
                        >
                          {reg > 0 ? `+${reg}` : reg}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Guitar Independent Pattern & Register */}
                <div className="border-t border-white/8 pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-slate-200">
                      Chitarra ·{' '}
                      {formatLoadHint(
                        guitarState,
                        BAND_INSTRUMENT_MANIFESTS[backing.guitarInstrument as BandInstrumentId]
                          .zones.length > 0
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({ ...prev, guitarSolo: !prev.guitarSolo }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold border cursor-pointer ${
                        backing.guitarSolo
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-[#08090C]'
                          : 'bg-[#151922] border-white/10 text-slate-300'
                      }`}
                    >
                      Solo
                    </button>
                  </div>
                  <select
                    aria-label="Stile accompagnamento chitarra"
                    value={backing.guitarStyle}
                    onChange={(e) =>
                      onChangeBacking((prev) => ({
                        ...prev,
                        guitarStyle: e.target.value as CompingPatternStyle,
                      }))
                    }
                    className="w-full min-h-[34px] px-2.5 rounded bg-[#151922] border border-white/10 text-xs text-white cursor-pointer"
                  >
                    {COMP_STYLES.map((st) => (
                      <option key={st.id} value={st.id} className="bg-[#0F1218]">
                        Chitarra: {st.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Registro Chitarra</span>
                    <div className="flex items-center gap-1">
                      {([-1, 0, 1] as const).map((reg) => (
                        <button
                          key={reg}
                          type="button"
                          onClick={() =>
                            onChangeBacking((prev) => ({
                              ...prev,
                              guitarVoicingRegister: reg,
                            }))
                          }
                          className={`min-w-[30px] min-h-[28px] rounded text-xs font-mono-tabular border cursor-pointer ${
                            backing.guitarVoicingRegister === reg
                              ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                              : 'bg-[#151922] border-white/10 text-slate-400'
                          }`}
                        >
                          {reg > 0 ? `+${reg}` : reg}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
};
