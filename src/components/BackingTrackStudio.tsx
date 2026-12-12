import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Columns2,
  Copy,
  Disc3,
  Download,
  Drum,
  EyeOff,
  FileMusic,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  Guitar,
  Keyboard,
  Layers,
  Lock,
  Minus,
  Music2,
  Pencil,
  Piano,
  Play,
  Plus,
  Repeat,
  Save,
  SlidersHorizontal,
  Square,
  Trash2,
  TrendingUp,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/sampleEngine';
import {
  ResolvedBassFxId,
  ResolvedGuitarFxId,
  ResolvedKeysFxId,
  bandEngine,
} from '../audio/bandEngine';
import { BAND_INSTRUMENT_MANIFESTS } from '../audio/bandSampleManifest';
import { parseChordSymbol, transposeChordSymbol } from '../audio/harmony';
import { ParsedMusicXmlScore } from '../audio/musicXmlLoader';
import type { ShareReadingOffset } from '../audio/shareLink';
import { SchedulerLiveState } from '../hooks/useKronoScheduler';
import { PWAInstallButton } from './PWAInstallButton';
import { BiabKeyboardStrip } from './BiabKeyboardStrip';
import { BiabMixerPanel } from './BiabMixerPanel';
import {
  BackingPreset,
  BackingSection,
  BackingTrackConfig,
  ChordSlot,
  MelodyPlaybackConfig,
  MetronomeConfig,
  MultibandPresetId,
  TempoTrainerConfig,
  TempoVariationMode,
} from '../types/audio';

const NotationScorePanel = lazy(() =>
  import('./NotationScorePanel').then((m) => ({
    default: m.NotationScorePanel,
  }))
);

export type BottomDrawerId = 'realtracks' | 'metronomo' | 'drum' | 'preset';
export type NotationViewMode = 'chords' | 'split' | 'notation';

interface BackingTrackStudioProps {
  songTitle: string;
  songSubtitle: string;
  onRenameSong: (nextTitle: string) => void;
  onNewSong: () => void;
  onSaveSong: (name: string) => void;
  onExportJson: () => void;
  onImportJsonFile: (raw: string) => boolean;
  bpm: number;
  onChangeBpm: (next: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStopPlayback: () => void;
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
  accompanimentEnabled: boolean;
  onToggleAccompaniment: () => void;
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  drumMasterVolume: number;
  onChangeDrumMasterVolume: (vol: number) => void;
  metronome: MetronomeConfig;
  onChangeMetronome: (updater: (prev: MetronomeConfig) => MetronomeConfig) => void;
  trainer: TempoTrainerConfig;
  onChangeTrainer: React.Dispatch<React.SetStateAction<TempoTrainerConfig>>;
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
  openDrawers: Record<BottomDrawerId, boolean>;
  onToggleDrawer: (id: BottomDrawerId) => void;
  notationViewMode: NotationViewMode;
  onChangeNotationViewMode: (mode: NotationViewMode) => void;
  activeNotationScore: ParsedMusicXmlScore | null;
  loadingNotationScore: boolean;
  onLoadNotationScore: (score: ParsedMusicXmlScore, applyChords: boolean) => void;
  onSyncScoreChords: (score: ParsedMusicXmlScore) => void;
  onOpenEwldBrowser: () => void;
  onOpenShareModal: () => void;
  readingOffset: ShareReadingOffset;
  onChangeReadingOffset: (offset: ShareReadingOffset) => void;
  assignmentNote: string | null;
  onDismissAssignmentNote: () => void;
  melodyConfig: MelodyPlaybackConfig;
  onChangeMelodyConfig: React.Dispatch<React.SetStateAction<MelodyPlaybackConfig>>;
  hasMidiDirectTimeline?: boolean;
  midiDirectMode?: boolean;
  onToggleMidiDirectMode?: () => void;
  stepsPerBeat: number;
}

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

const QUICK_METERS: Array<{ beatsPerBar: number; beatUnit: 4 | 8 }> = [
  { beatsPerBar: 4, beatUnit: 4 },
  { beatsPerBar: 3, beatUnit: 4 },
  { beatsPerBar: 6, beatUnit: 8 },
  { beatsPerBar: 12, beatUnit: 8 },
  { beatsPerBar: 9, beatUnit: 8 },
  { beatsPerBar: 5, beatUnit: 4 },
  { beatsPerBar: 7, beatUnit: 8 },
];

function splitChordParts(symbol: string): {
  root: string;
  quality: string;
  slash: string;
} {
  const trimmed = symbol.trim();
  const upper = trimmed.toUpperCase();
  if (!trimmed || upper === 'NC' || upper === 'N.C.' || upper === 'X') {
    return { root: 'NC', quality: 'NC', slash: '' };
  }
  const slashMatch = trimmed.match(/^(.*)\/([A-Ga-g][#b]?)$/);
  const main = slashMatch && slashMatch[1].trim().length > 0 ? slashMatch[1].trim() : trimmed;
  const slashPart = slashMatch && slashMatch[1].trim().length > 0 ? slashMatch[2].trim() : '';

  const match = main.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) {
    return { root: trimmed, quality: '', slash: '' };
  }
  const root = `${match[1].toUpperCase()}${match[2] || ''}`;
  const quality = match[3] || '';
  const slash = slashPart ? slashPart[0].toUpperCase() + slashPart.slice(1) : '';
  return { root, quality, slash };
}

function getSectionShortLetter(name: string, index: number): string {
  const m = name.match(/\b([A-Z])\b/);
  if (m) return m[1];
  return String.fromCharCode(65 + (index % 26));
}

function buildStyleCode(preset: BackingPreset | undefined): string {
  if (!preset) return 'CUSTOM.STY';
  const slug = preset.id.replace(/[^a-z0-9]/gi, '').slice(0, 7).toUpperCase();
  return `_${slug}.STY`;
}

/**
 * Renders authentic Band-in-a-Box chord typography: bold root + raised superscript quality + crisp slash bass.
 */
const BiabChordSymbol: React.FC<{ symbol: string; compact?: boolean }> = React.memo(({
  symbol,
  compact = false,
}) => {
  const parts = splitChordParts(symbol);
  if (parts.quality === 'NC') {
    return (
      <span
        className={`font-display font-bold tracking-tight text-slate-400 ${
          compact ? 'text-base' : 'text-xl sm:text-2xl'
        }`}
      >
        N.C.
      </span>
    );
  }
  return (
    <span
      className={`font-display font-extrabold tracking-tight text-[#0F172A] leading-none inline-flex items-baseline ${
        compact ? 'text-lg 2xl:text-xl' : 'text-2xl sm:text-[26px]'
      }`}
    >
      <span>{parts.root}</span>
      {parts.quality && (
        <sup
          className={`font-bold text-[#1E293B] leading-none ml-[1px] ${
            compact ? 'text-[11px] -top-[0.42em]' : 'text-[13px] sm:text-[14px] -top-[0.44em]'
          }`}
        >
          {parts.quality}
        </sup>
      )}
      {parts.slash && (
        <span
          className={`font-bold text-[#334155] ml-[1px] ${
            compact ? 'text-sm' : 'text-lg sm:text-xl'
          }`}
        >
          /{parts.slash}
        </span>
      )}
    </span>
  );
});

export const BackingTrackStudio: React.FC<BackingTrackStudioProps> = ({
  songTitle,
  songSubtitle,
  onRenameSong,
  onNewSong,
  onSaveSong,
  onExportJson,
  onImportJsonFile,
  bpm,
  onChangeBpm,
  isPlaying,
  onTogglePlay,
  onStopPlayback,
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
  accompanimentEnabled,
  onToggleAccompaniment,
  drumEnabled,
  onToggleDrumEnabled,
  drumMasterVolume,
  onChangeDrumMasterVolume,
  metronome,
  onChangeMetronome,
  trainer,
  onChangeTrainer,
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
  openDrawers,
  onToggleDrawer,
  notationViewMode,
  onChangeNotationViewMode,
  activeNotationScore,
  loadingNotationScore,
  onLoadNotationScore,
  onSyncScoreChords,
  onOpenEwldBrowser,
  onOpenShareModal,
  readingOffset,
  onChangeReadingOffset,
  assignmentNote,
  onDismissAssignmentNote,
  melodyConfig,
  onChangeMelodyConfig,
  hasMidiDirectTimeline = false,
  midiDirectMode = false,
  onToggleMidiDirectMode,
  stepsPerBeat,
}) => {
  const [editingCell, setEditingCell] = useState<{
    sectionId: string;
    chordId: string;
    draft: string;
  } | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(songTitle);
  const [justSaved, setJustSaved] = useState(false);
  const [importError, setImportError] = useState(false);
  const [showChordHelper, setShowChordHelper] = useState(false);
  const [showPracticeBar, setShowPracticeBar] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(true);
  const [barsPerRowDesktop, setBarsPerRowDesktop] = useState<4 | 8>(4);
  const [loadRevision, setLoadRevision] = useState(0);

  const cellInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const styleSelectRef = useRef<HTMLSelectElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tapTimesRef = useRef<number[]>([]);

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

  const activeStylePreset = useMemo(
    () => backingPresets.find((p) => p.id === activeStyleId),
    [backingPresets, activeStyleId]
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

  const totalBars = useMemo(
    () => backing.sections.reduce((acc, s) => acc + s.chords.length, 0),
    [backing.sections]
  );

  const handleTapTempo = () => {
    const now = performance.now();
    const history = tapTimesRef.current.filter((t) => now - t < 2400);
    history.push(now);
    if (history.length > 6) history.shift();
    tapTimesRef.current = history;
    if (history.length >= 2) {
      let sum = 0;
      for (let i = 1; i < history.length; i++) {
        sum += history[i] - history[i - 1];
      }
      const avgMs = sum / (history.length - 1);
      if (avgMs > 166 && avgMs < 1800) {
        onChangeBpm(Math.max(40, Math.min(360, Math.round(60000 / avgMs))));
      }
    }
  };

  const handleCycleMeter = () => {
    const idx = QUICK_METERS.findIndex(
      (m) => m.beatsPerBar === beatsPerBar && m.beatUnit === beatUnit
    );
    const next = QUICK_METERS[(idx + 1) % QUICK_METERS.length];
    const isCompoundNext =
      next.beatUnit === 8 && next.beatsPerBar >= 6 && next.beatsPerBar % 3 === 0;
    onChangeMetronome((prev) => ({
      ...prev,
      beatsPerBar: next.beatsPerBar,
      beatUnit: next.beatUnit,
      beatAccents: Array.from({ length: next.beatsPerBar }, (_, i) => {
        if (i === 0) return 'accent';
        if (isCompoundNext) return i % 3 === 0 ? 'normal' : 'soft';
        if (next.beatsPerBar === 5) return i === 3 ? 'normal' : 'soft';
        if (next.beatsPerBar === 7) return i === 2 || i === 4 ? 'normal' : 'soft';
        return 'normal';
      }),
    }));
  };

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

  const backingRef = useRef(backing);
  backingRef.current = backing;

  const auditionBass = useCallback(() => {
    const b = backingRef.current;
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(b.bassInstrument);
    const first = b.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'C', b.transposeSemitones)
    );
    const rootMidi = Math.max(
      28,
      Math.min(48, 36 + parsed.bassPc + b.bassOctaveShift * 12)
    );
    const now = ctx.currentTime + 0.02;
    bandEngine.triggerNote(b.bassInstrument, rootMidi, now, 0.34, 0.9, b.bassVolume, 0);
    bandEngine.triggerNote(
      b.bassInstrument,
      rootMidi + 7,
      now + 0.28,
      0.35,
      0.78,
      b.bassVolume,
      0
    );
  }, []);

  const auditionChord = useCallback(() => {
    const b = backingRef.current;
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(b.chordInstrument);
    const first = b.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'Cmaj7', b.transposeSemitones)
    );
    const baseMidi = 60 + parsed.rootPc + b.chordVoicingRegister * 7;
    const notes = (parsed.isNoChord ? [0, 4, 7, 11] : parsed.intervals.slice(0, 4)).map(
      (iv) => baseMidi + iv
    );
    const now = ctx.currentTime + 0.02;
    notes.forEach((n, idx) => {
      bandEngine.triggerNote(
        b.chordInstrument,
        n,
        now + idx * 0.015,
        0.75,
        0.82,
        b.chordVolume,
        -0.18 + (notes.length > 1 ? (idx / (notes.length - 1) - 0.5) * 0.16 : 0)
      );
    });
  }, []);

  const auditionGuitar = useCallback(() => {
    const b = backingRef.current;
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(b.guitarInstrument);
    const first = b.sections.find((s) => s.chords.length > 0)?.chords[0];
    const parsed = parseChordSymbol(
      transposeChordSymbol(first?.symbol ?? 'Cmaj7', b.transposeSemitones)
    );
    const baseMidi = 55 + parsed.rootPc + b.guitarVoicingRegister * 7;
    const notes = (parsed.isNoChord ? [0, 4, 7, 11] : parsed.intervals.slice(0, 4)).map(
      (iv) => baseMidi + iv
    );
    const now = ctx.currentTime + 0.02;
    notes.forEach((n, idx) => {
      bandEngine.triggerNote(
        b.guitarInstrument,
        n,
        now + idx * 0.014,
        0.65,
        0.84,
        b.guitarVolume,
        0.22 + (notes.length > 1 ? (idx / (notes.length - 1) - 0.5) * 0.12 : 0)
      );
    });
  }, []);

  const parsedSelectedParts = selectedSlot
    ? splitChordParts(selectedSlot.chord.symbol)
    : null;

  const displayedCurrentChord = live.isPlaying
    ? live.activeChordSymbol ?? firstChordTransposed
    : selectedSlot
      ? transposeChordSymbol(selectedSlot.chord.symbol, backing.transposeSemitones)
      : firstChordTransposed;
  const displayedNextChord = live.isPlaying
    ? live.nextChordSymbol
    : secondChordTransposed;

  const bassOn = backing.bassEnabled && !backing.bassMuted;
  const pianoOn = backing.chordEnabled && !backing.chordMuted;
  const guitarOn = backing.guitarEnabled && !backing.guitarMuted;

  const activeTargetSectionId =
    selectedSlot?.sec.id ?? live.activeSectionId ?? backing.sections[0]?.id;

  const handleToggleLoopActiveSection = () => {
    if (!activeTargetSectionId) return;
    onChangeBacking((prev) => ({
      ...prev,
      loopSectionId: prev.loopSectionId === activeTargetSectionId ? null : activeTargetSectionId,
    }));
  };

  // Precompute continuous bar offsets across sections (1a, 2, 3, 4 ... 9a, 10 ...)
  const sectionBarOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 1;
    for (const sec of backing.sections) {
      offsets.push(running);
      running += sec.chords.length;
    }
    return offsets;
  }, [backing.sections]);

  return (
    <section
      id="basi"
      aria-label="Workspace Band-in-a-Box"
      className="flex flex-col border border-[#8E96A3] bg-[#D6DAE0] shadow-sm overflow-hidden"
    >
      {/* Hidden JSON File Input for Import Toolbar Button */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const ok = onImportJsonFile(String(reader.result ?? ''));
            if (!ok) {
              setImportError(true);
              window.setTimeout(() => setImportError(false), 2600);
            }
          };
          reader.readAsText(file);
          e.target.value = '';
        }}
      />

      {/* 1. CLASSIC DARK CHARCOAL TRACK RADIO BAR (Exact Top Strip of Band-in-a-Box!) */}
      <div className="bg-gradient-to-b from-[#3E444F] to-[#292E36] border-b border-[#14171C] px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] select-none">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-500 inline-block" />
            Master
          </span>

          <button
            type="button"
            onClick={onToggleAccompaniment}
            title={
              accompanimentEnabled
                ? 'Disattiva tutto l’accompagnamento (Basso, Piano, Batteria, Chitarra) lasciando attiva solo la melodia / click'
                : 'Riattiva l’accompagnamento (Basso, Piano, Batteria, Chitarra)'
            }
            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              accompanimentEnabled
                ? 'bg-[#15803D]/85 border-[#4ADE80]/60 text-white hover:bg-[#166534]'
                : 'bg-[#1E232A] border-[#64748B] text-[#FCA5A5] hover:bg-[#334155]'
            }`}
          >
            {accompanimentEnabled ? (
              <Volume2 className="w-3 h-3 shrink-0" />
            ) : (
              <VolumeX className="w-3 h-3 shrink-0" />
            )}
            <span>{accompanimentEnabled ? 'Accomp. ON' : 'Accomp. OFF'}</span>
          </button>

          {hasMidiDirectTimeline && onToggleMidiDirectMode && (
            <button
              type="button"
              onClick={onToggleMidiDirectMode}
              title={
                midiDirectMode
                  ? 'Player MIDI SoundFont attivo (bypassa la base Band-in-a-Box). Clicca per usare la base Band-in-a-Box.'
                  : 'Attiva il Player MIDI SoundFont multi-traccia per suonare il file MIDI originale bypassando la base.'
              }
              className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                midiDirectMode
                  ? 'bg-[#D97706] border-[#FBBF24]/70 text-white hover:bg-[#B45309]'
                  : 'bg-[#1E232A] border-[#64748B] text-slate-300 hover:bg-[#334155]'
              }`}
            >
              <Disc3 className="w-3 h-3 shrink-0" />
              <span>{midiDirectMode ? 'MIDI SoundFont ON' : 'MIDI SoundFont OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onChangeBacking((prev) => ({
                ...prev,
                bassEnabled: true,
                bassMuted: !prev.bassMuted,
              }))
            }
            className={`flex items-center gap-1.5 font-semibold transition-opacity cursor-pointer ${
              !accompanimentEnabled || midiDirectMode ? 'opacity-45' : ''
            } ${
              bassOn && accompanimentEnabled && !midiDirectMode
                ? 'text-[#FACC15]'
                : 'text-slate-500 line-through'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                bassOn && accompanimentEnabled && !midiDirectMode
                  ? 'bg-[#FACC15] border-[#FEF08A]'
                  : 'bg-[#1F242C] border-slate-600'
              }`}
            />
            Bass
          </button>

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
            className={`flex items-center gap-1.5 font-semibold transition-opacity cursor-pointer ${
              !accompanimentEnabled || midiDirectMode ? 'opacity-45' : ''
            } ${
              pianoOn && accompanimentEnabled && !midiDirectMode
                ? 'text-[#38BDF8]'
                : 'text-slate-500 line-through'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                pianoOn && accompanimentEnabled && !midiDirectMode
                  ? 'bg-[#38BDF8] border-[#BAE6FD]'
                  : 'bg-[#1F242C] border-slate-600'
              }`}
            />
            Piano
          </button>

          <button
            type="button"
            onClick={onToggleDrumEnabled}
            className={`flex items-center gap-1.5 font-semibold transition-opacity cursor-pointer ${
              !accompanimentEnabled || midiDirectMode ? 'opacity-45' : ''
            } ${
              drumEnabled && accompanimentEnabled && !midiDirectMode
                ? 'text-[#4ADE80]'
                : 'text-slate-500 line-through'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                drumEnabled && accompanimentEnabled && !midiDirectMode
                  ? 'bg-[#4ADE80] border-[#BBF7D0]'
                  : 'bg-[#1F242C] border-slate-600'
              }`}
            />
            Drums
          </button>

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
            className={`flex items-center gap-1.5 font-semibold transition-opacity cursor-pointer ${
              !accompanimentEnabled || midiDirectMode ? 'opacity-45' : ''
            } ${
              guitarOn && accompanimentEnabled && !midiDirectMode
                ? 'text-[#FB923C]'
                : 'text-slate-500 line-through'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                guitarOn && accompanimentEnabled && !midiDirectMode
                  ? 'bg-[#FB923C] border-[#FED7AA]'
                  : 'bg-[#1F242C] border-slate-600'
              }`}
            />
            Guitar
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeMetronome((prev) => ({ ...prev, enabled: !prev.enabled }))
            }
            className={`flex items-center gap-1.5 font-semibold transition-opacity cursor-pointer ${
              metronome.enabled ? 'text-white' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full border ${
                metronome.enabled
                  ? 'bg-white border-slate-300'
                  : 'bg-[#1F242C] border-slate-600'
              }`}
            />
            Click
          </button>
        </div>

        <div className="text-[11px] font-mono-tabular text-slate-300 flex items-center gap-2">
          {live.isCountingIn ? (
            <span className="text-[#FACC15] font-bold">
              COUNT-IN {live.countInBeat}/{live.countInTotalBeats || beatsPerBar} →{' '}
              {live.nextChordSymbol ?? firstChordTransposed}
            </span>
          ) : (
            <span>
              Bar {live.isPlaying ? live.currentBar : 1} · Beat{' '}
              {live.isPlaying ? Math.max(1, live.currentBeat + 1) : 1}/{beatsPerBar} ·{' '}
              <strong className="text-[#38BDF8]">{displayedCurrentChord}</strong>
              {displayedNextChord ? ` → ${displayedNextChord}` : ''}
            </span>
          )}
        </div>
      </div>

      {/* 2. TOP STUDIO WORKBENCH: LEFT STACKED BAND-IN-A-BOX TOOLBARS + RIGHT DARK MIXER RACK */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_448px] gap-1.5 p-1.5 bg-[#CFD4DC] border-b border-[#8E96A3] items-stretch">
        {/* LEFT STACKED TOOLBARS + LCD BANNER */}
        <div className="flex flex-col gap-1 min-w-0">
          {/* ROW A: FILE & QUICK ACTIONS TOOLBAR */}
          <div className="flex items-stretch biab-toolbar-bg border border-[#9DA5B2] rounded-[2px] overflow-x-auto">
            <div className="w-[22px] shrink-0 bg-[#4B525E] text-white flex items-center justify-center">
              <span className="text-[9px] font-semibold tracking-wider [writing-mode:vertical-rl] rotate-180 select-none">
                File
              </span>
            </div>
            <div className="flex items-center gap-0.5 px-1.5 py-1">
              <button
                type="button"
                onClick={onNewSong}
                title="Nuovo foglio accordi pulito"
                className="biab-tool-btn min-w-[50px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="w-4 h-4 text-[#2563EB]" />
                <span>Nuovo</span>
              </button>

              <button
                type="button"
                onClick={onOpenRealBook}
                title="Apri catalogo 1.382 Standard (Open Real Book — solo accordi)"
                className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#1E3A8A] cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4 text-[#D97706]" />
                <span>Standard</span>
              </button>

              <button
                type="button"
                onClick={onOpenEwldBrowser}
                title="Apri catalogo ~502 spartiti open-source con melodia e accordi (OpenEWLD)"
                className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#15803D] cursor-pointer whitespace-nowrap"
              >
                <FileMusic className="w-4 h-4 text-[#16A34A]" />
                <span>Spartiti</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSaveSong(songTitle.trim() || 'Base KRONO');
                  setJustSaved(true);
                  window.setTimeout(() => setJustSaved(false), 1800);
                }}
                title="Salva brano e stile nella Libreria locale"
                className={`biab-tool-btn min-w-[50px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                  justSaved ? 'biab-tool-btn-active text-[#1D4ED8]' : 'text-[#1E293B]'
                }`}
              >
                {justSaved ? (
                  <Check className="w-4 h-4 text-[#16A34A]" />
                ) : (
                  <Save className="w-4 h-4 text-[#2563EB]" />
                )}
                <span>{justSaved ? 'Salvato' : 'Salva'}</span>
              </button>

              <button
                type="button"
                onClick={onExportJson}
                title="Esporta base completa in JSON"
                className="biab-tool-btn min-w-[50px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#0284C7]" />
                <span>Esporta</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Importa file base JSON"
                className="biab-tool-btn min-w-[50px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-[#0F766E]" />
                <span>{importError ? 'Errore!' : 'Importa'}</span>
              </button>

              <div className="h-7 w-px bg-[#B3BAC4] mx-1 shrink-0" />

              <button
                type="button"
                onClick={() => onToggleDrawer('realtracks')}
                title="Apri Catalogo Strumenti Campionati & FX (RealTracks)"
                className={`biab-tool-btn min-w-[62px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap ${
                  openDrawers.realtracks ? 'biab-tool-btn-active' : ''
                }`}
              >
                <Guitar className="w-4 h-4 text-[#B45309]" />
                <span>RealTracks</span>
              </button>

              <button
                type="button"
                onClick={onToggleCountIn}
                title="Count-in del batterista (1 battuta di bacchette prima del 1)"
                className={`biab-tool-btn min-w-[56px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                  countInEnabled
                    ? 'biab-tool-btn-active text-[#92400E]'
                    : 'text-slate-500'
                }`}
              >
                <Drum
                  className={`w-4 h-4 ${
                    countInEnabled ? 'text-[#D97706]' : 'text-slate-400'
                  }`}
                />
                <span>Count-in</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPracticeBar((v) => !v)}
                title="Practice Studio: Tempo Ramp e Gap Silenzio applicati all'intera base"
                className={`biab-tool-btn min-w-[56px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                  trainer.mode !== 'fixed' || showPracticeBar
                    ? 'biab-tool-btn-active text-[#1D4ED8]'
                    : 'text-[#1E293B]'
                }`}
              >
                {trainer.mode === 'gap' ? (
                  <EyeOff className="w-4 h-4 text-[#D97706]" />
                ) : (
                  <TrendingUp
                    className={`w-4 h-4 ${
                      trainer.mode === 'ramp' ? 'text-[#2563EB]' : 'text-[#0284C7]'
                    }`}
                  />
                )}
                <span>
                  {trainer.mode === 'ramp'
                    ? 'Ramp ON'
                    : trainer.mode === 'gap'
                      ? 'Gap ON'
                      : 'Practice'}
                </span>
              </button>

              <div className="ml-1">
                <PWAInstallButton />
              </div>
            </div>
          </div>

          {/* ROW B: SONG & STYLE STACKED BUTTONS + DARK BAND-IN-A-BOX LCD BANNER */}
          <div className="flex items-stretch biab-toolbar-bg border border-[#9DA5B2] rounded-[2px] overflow-hidden">
            <div className="w-[22px] shrink-0 bg-[#4B525E] text-white flex items-center justify-center">
              <span className="text-[9px] font-semibold tracking-wider [writing-mode:vertical-rl] rotate-180 select-none">
                Song
              </span>
            </div>

            {/* Classic Stacked Song & Style Square Buttons (Left of LCD) */}
            <div className="flex flex-col border-r border-[#9DA5B2] bg-[#E8ECF2] p-1 gap-1 shrink-0">
              <button
                type="button"
                onClick={onOpenRealBook}
                title="Scegli brano dai 1.382 Standard"
                className="biab-tool-btn flex-1 min-w-[46px] px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 bg-white border border-[#B3BAC4] text-[10px] font-semibold text-[#1E293B] cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#2563EB]" />
                <span>Song</span>
              </button>
              <button
                type="button"
                onClick={() => styleSelectRef.current?.focus()}
                title="Cambia stile band (mantiene gli accordi del brano)"
                className="biab-tool-btn flex-1 min-w-[46px] px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 bg-white border border-[#B3BAC4] text-[10px] font-semibold text-[#1E293B] cursor-pointer"
              >
                <Music2 className="w-4 h-4 text-[#B45309]" />
                <span>Style</span>
              </button>
            </div>

            {/* DARK SLATE BAND-IN-A-BOX LCD BANNER */}
            <div className="flex-1 min-w-0 bg-[#1E232A] text-white px-3 py-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 border-l border-[#111419]">
              {/* Left LCD Text: Song Title + Style Picker + Instruments Line */}
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-center gap-2 min-w-0">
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
                      className="font-display text-base sm:text-lg font-bold text-[#38BDF8] bg-[#11151B] border-b border-[#38BDF8] px-1 focus:outline-none w-full max-w-[300px]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTitle(true)}
                      title="Clicca per rinominare il brano"
                      className="group flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                    >
                      <h1 className="font-display text-base sm:text-lg font-bold text-[#38BDF8] group-hover:text-[#7DD3FC] transition-colors truncate">
                        {songTitle}
                      </h1>
                      <Pencil className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100 shrink-0" />
                    </button>
                  )}
                  <span className="hidden sm:inline text-[11px] text-slate-400 truncate">
                    · {songSubtitle}
                  </span>
                </div>

                {/* Inline Style Selector (Preserves Song Chords!) */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-[11px] font-bold text-[#7DD3FC] bg-[#13171D] border border-[#334155] px-1.5 py-0.5 rounded-[2px] shrink-0">
                    {buildStyleCode(activeStylePreset)}
                  </span>
                  <select
                    ref={styleSelectRef}
                    id="quick-style-select"
                    aria-label="Seleziona stile band"
                    value={activeStyleId ?? ''}
                    onChange={(e) => {
                      const found = backingPresets.find((p) => p.id === e.target.value);
                      if (found) onApplyBandStyle(found);
                    }}
                    className="h-[24px] max-w-[260px] px-1.5 rounded-[2px] bg-[#13171D] border border-[#3B4454] text-xs font-semibold text-white focus:border-[#38BDF8] focus:outline-none cursor-pointer"
                  >
                    <option value="" disabled className="bg-[#1E232A] text-slate-400">
                      Stile Personalizzato
                    </option>
                    {backingPresets.map((p) => {
                      const mLabel =
                        p.beatsPerBarOverride && !p.name.includes('/')
                          ? ` [${p.beatsPerBarOverride}/${p.beatUnitOverride ?? 4}]`
                          : '';
                      return (
                        <option key={p.id} value={p.id} className="bg-[#1E232A] text-white">
                          {p.name}
                          {mLabel}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Quiet Instrument Roster Line (like Band-in-a-Box LCD description) */}
                <div className="text-[10px] text-[#93C5FD] truncate">
                  {BAND_INSTRUMENT_MANIFESTS[backing.bassInstrument].label} ·{' '}
                  {BAND_INSTRUMENT_MANIFESTS[backing.chordInstrument].label} ·{' '}
                  {BAND_INSTRUMENT_MANIFESTS[backing.guitarInstrument].label}
                </div>
              </div>

              {/* Right LCD Numeric Controls Block (Bars, BPM + TAP, TimeSig, Transpose) */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 border-t xl:border-t-0 xl:border-l border-white/10 pt-2 xl:pt-0 xl:pl-3">
                {/* Bars & Loop readout */}
                <div className="flex flex-col items-center px-1.5">
                  <span className="font-mono-tabular text-xs font-bold text-white leading-tight">
                    1–{totalBars}
                  </span>
                  <span className="text-[9px] text-slate-400">Battute</span>
                </div>

                {/* Time Signature quick cycler */}
                <button
                  type="button"
                  onClick={handleCycleMeter}
                  title="Clicca per cambiare tempo (4/4, 3/4, 6/8, 12/8, 9/8, 5/4, 7/8)"
                  className="flex flex-col items-center px-2 py-0.5 rounded-[2px] bg-[#13171D] border border-[#3B4454] hover:border-[#38BDF8] cursor-pointer"
                >
                  <span className="font-mono-tabular text-xs font-bold text-[#7DD3FC] leading-tight">
                    {beatsPerBar}/{beatUnit}
                  </span>
                  <span className="text-[9px] text-slate-400">Metro</span>
                </button>

                {/* Transpose Stepper */}
                <div className="flex flex-col items-center">
                  <div className="flex items-center bg-[#13171D] border border-[#3B4454] rounded-[2px]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({
                          ...prev,
                          transposeSemitones: Math.max(-6, prev.transposeSemitones - 1),
                        }))
                      }
                      aria-label="Abbassa tonalità"
                      className="w-5 h-6 flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({ ...prev, transposeSemitones: 0 }))
                      }
                      title="Ripristina tonalità originale"
                      className="px-1.5 h-6 font-mono-tabular text-xs font-bold text-[#38BDF8] cursor-pointer"
                    >
                      {backing.transposeSemitones > 0
                        ? `+${backing.transposeSemitones}`
                        : backing.transposeSemitones}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBacking((prev) => ({
                          ...prev,
                          transposeSemitones: Math.min(6, prev.transposeSemitones + 1),
                        }))
                      }
                      aria-label="Alza tonalità"
                      className="w-5 h-6 flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-[9px] text-slate-400 mt-0.5">Tono (st)</span>
                </div>

                {/* BPM Stepper + TAP */}
                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-1">
                    <div className="flex items-center bg-[#13171D] border border-[#3B4454] rounded-[2px]">
                      <button
                        type="button"
                        onClick={() => onChangeBpm(Math.max(40, bpm - 4))}
                        aria-label="Riduci BPM"
                        className="w-5 h-6 flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="min-w-[34px] text-center font-mono-tabular text-xs font-bold text-white">
                        {bpm}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeBpm(Math.min(360, bpm + 4))}
                        aria-label="Aumenta BPM"
                        className="w-5 h-6 flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleTapTempo}
                      title="Tap Tempo: clicca a ritmo per impostare i BPM"
                      className="h-6 px-1.5 rounded-[2px] bg-[#2D3644] hover:bg-[#3B4758] border border-[#526074] text-[10px] font-mono-tabular font-bold text-white cursor-pointer"
                    >
                      TAP
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[9px] text-slate-400">BPM Tempo</span>
                    {trainer.mode !== 'fixed' && (
                      <button
                        type="button"
                        onClick={() => setShowPracticeBar(true)}
                        title="Apri controlli Practice (Ramp / Gap)"
                        className={`px-1 py-px rounded-[2px] font-mono-tabular text-[9px] font-bold cursor-pointer ${
                          trainer.mode === 'gap'
                            ? 'bg-[#F59E0B]/25 text-[#FCD34D] border border-[#F59E0B]/50'
                            : 'bg-[#38BDF8]/20 text-[#7DD3FC] border border-[#38BDF8]/40'
                        }`}
                      >
                        {trainer.mode === 'ramp'
                          ? `RAMP→${trainer.rampTargetBpm}`
                          : `GAP ${trainer.gapPlayBars}+${trainer.gapMuteBars}`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ROW C: TRANSPORT + TOOLS + VIEWS ICON BAR (Authentic Band-in-a-Box Multi-Group Bar!) */}
          <div className="flex flex-wrap items-stretch gap-1">
            {/* Transport Group */}
            <div className="flex items-stretch biab-toolbar-bg border border-[#9DA5B2] rounded-[2px]">
              <div className="w-[22px] shrink-0 bg-[#4B525E] text-white flex items-center justify-center">
                <span className="text-[8px] font-semibold [writing-mode:vertical-rl] rotate-180 select-none">
                  Play
                </span>
              </div>
              <div className="flex items-center gap-0.5 px-1 py-1">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  title="Avvia / Ferma riproduzione (Barra spaziatrice)"
                  className={`biab-tool-btn min-w-[48px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                    isPlaying ? 'biab-tool-btn-active text-[#15803D]' : 'text-[#1E293B]'
                  }`}
                >
                  <Play className="w-4 h-4 text-[#16A34A] fill-[#16A34A]" />
                  <span>{isPlaying ? 'In Play' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  onClick={onStopPlayback}
                  title="Ferma riproduzione"
                  className="biab-tool-btn min-w-[44px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-4 h-4 text-[#1F2937] fill-[#1F2937]" />
                  <span>Stop</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleLoopActiveSection}
                  title="Attiva / disattiva loop sulla sezione corrente"
                  className={`biab-tool-btn min-w-[46px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    backing.loopSectionId
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Repeat
                    className={`w-4 h-4 ${
                      backing.loopSectionId ? 'text-[#2563EB]' : 'text-[#334155]'
                    }`}
                  />
                  <span>Loop</span>
                </button>
              </div>
            </div>

            {/* Tools Group */}
            <div className="flex items-stretch biab-toolbar-bg border border-[#9DA5B2] rounded-[2px]">
              <div className="w-[22px] shrink-0 bg-[#4B525E] text-white flex items-center justify-center">
                <span className="text-[8px] font-semibold [writing-mode:vertical-rl] rotate-180 select-none">
                  Tools
                </span>
              </div>
              <div className="flex items-center gap-0.5 px-1 py-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!editingCell && backing.sections[0]?.chords[0]) {
                      setEditingCell({
                        sectionId: backing.sections[0].id,
                        chordId: backing.sections[0].chords[0].id,
                        draft: backing.sections[0].chords[0].symbol,
                      });
                    }
                    setShowChordHelper((v) => !v);
                  }}
                  title="Apri / chiudi Chord Builder (Tastierino accordi)"
                  className={`biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    showChordHelper ? 'biab-tool-btn-active text-[#1D4ED8]' : 'text-[#1E293B]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                  <span>Accordi</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (activeTargetSectionId) addChordToSection(activeTargetSectionId);
                  }}
                  title="Aggiungi una battuta alla sezione corrente"
                  className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-[#16A34A]" />
                  <span>+ Battuta</span>
                </button>

                <button
                  type="button"
                  onClick={addSection}
                  title="Aggiungi una nuova sezione (A / B / C)"
                  className="biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#1E293B] cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-4 h-4 text-[#7C3AED]" />
                  <span>+ Sezione</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBarsPerRowDesktop((prev) => (prev === 4 ? 8 : 4))}
                  title="Cambia layout griglia tra 4 e 8 battute per riga"
                  className={`biab-tool-btn hidden xl:flex min-w-[50px] px-2 py-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    barsPerRowDesktop === 8
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Columns2 className="w-4 h-4 text-[#0284C7]" />
                  <span>{barsPerRowDesktop} / riga</span>
                </button>
              </div>
            </div>

            {/* Views & Pro Drawers Group */}
            <div className="flex-1 flex items-stretch biab-toolbar-bg border border-[#9DA5B2] rounded-[2px] overflow-x-auto">
              <div className="w-[22px] shrink-0 bg-[#4B525E] text-white flex items-center justify-center">
                <span className="text-[8px] font-semibold [writing-mode:vertical-rl] rotate-180 select-none">
                  Views
                </span>
              </div>
              <div className="flex items-center gap-0.5 px-1 py-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeNotationViewMode(
                      notationViewMode === 'chords' ? 'split' : 'chords'
                    )
                  }
                  title="Mostra / nascondi Spartito Melodia MusicXML con cursore sincronizzato"
                  className={`biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                    notationViewMode !== 'chords'
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <FileMusic className="w-4 h-4 text-[#2563EB]" />
                  <span>Spartito</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowKeyboard((v) => !v)}
                  title="Mostra / nascondi tastiera pianoforte live"
                  className={`biab-tool-btn min-w-[52px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    showKeyboard ? 'biab-tool-btn-active text-[#1D4ED8]' : 'text-[#1E293B]'
                  }`}
                >
                  <Keyboard className="w-4 h-4 text-[#1E293B]" />
                  <span>Tastiera</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDrawer('metronomo')}
                  title="Apri / chiudi Metronomo & Tempo Trainer"
                  className={`biab-tool-btn min-w-[60px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    openDrawers.metronomo
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Activity className="w-4 h-4 text-[#0284C7]" />
                  <span>Metronomo</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDrawer('drum')}
                  title="Apri / chiudi Drum Machine & Sequencer Poliritmico"
                  className={`biab-tool-btn min-w-[56px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    openDrawers.drum
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Grid3X3 className="w-4 h-4 text-[#16A34A]" />
                  <span>Drum Seq</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDrawer('preset')}
                  title="Apri / chiudi Libreria Basi, Groove e Salvataggi"
                  className={`biab-tool-btn min-w-[54px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    openDrawers.preset
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Disc3 className="w-4 h-4 text-[#7C3AED]" />
                  <span>Libreria</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDrawer('realtracks')}
                  title="Apri / chiudi Assegnazione Strumenti RealTracks"
                  className={`biab-tool-btn min-w-[56px] px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    openDrawers.realtracks
                      ? 'biab-tool-btn-active text-[#1D4ED8]'
                      : 'text-[#1E293B]'
                  }`}
                >
                  <Piano className="w-4 h-4 text-[#EA580C]" />
                  <span>Strumenti</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT DOCKED BAND-IN-A-BOX MIXER & FX RACK (Exact Screenshot 2 Top-Right Panel) */}
        <BiabMixerPanel
          backing={backing}
          onChangeBacking={onChangeBacking}
          drumEnabled={drumEnabled}
          onToggleDrumEnabled={onToggleDrumEnabled}
          drumMasterVolume={drumMasterVolume}
          onChangeDrumMasterVolume={onChangeDrumMasterVolume}
          metronome={metronome}
          onChangeMetronome={onChangeMetronome}
          bassState={bassState}
          chordState={chordState}
          guitarState={guitarState}
          onAuditionBass={auditionBass}
          onAuditionChord={auditionChord}
          onAuditionGuitar={auditionGuitar}
          humanize={humanize}
          onChangeHumanize={onChangeHumanize}
          dynamicVariation={dynamicVariation}
          onChangeDynamicVariation={onChangeDynamicVariation}
          rhythmVariation={rhythmVariation}
          onChangeRhythmVariation={onChangeRhythmVariation}
          bandReverbLevel={bandReverbLevel}
          onChangeBandReverbLevel={onChangeBandReverbLevel}
          multibandMode={multibandMode}
          resolvedMultibandPreset={resolvedMultibandPreset}
          onChangeMultibandMode={onChangeMultibandMode}
          resolvedBassFx={resolvedBassFx}
          resolvedKeysFx={resolvedKeysFx}
          resolvedGuitarFx={resolvedGuitarFx}
          drumStyleLabel={activeStylePreset?.name ?? 'Custom Kit'}
        />
      </div>

      {/* 3. LIVE INTERACTIVE BAND-IN-A-BOX PIANO KEYBOARD BAR (Exact Position Above Chord Sheet!) */}
      {showKeyboard && (
        <BiabKeyboardStrip
          chordSymbol={displayedCurrentChord}
          chordInstrument={backing.chordInstrument}
          chordVoicingRegister={backing.chordVoicingRegister}
          bassOctaveShift={backing.bassOctaveShift}
          isPlaying={isPlaying}
        />
      )}

      {/* 4. OPTIONAL CHORD BUILDER BAR (Opens cleanly above the white chord sheet) */}
      {showChordHelper && selectedSlot && parsedSelectedParts && (
        <div className="bg-[#EEF1F6] border-b border-[#9DA5B2] px-3 py-2.5 flex flex-col gap-2 text-[#181C22]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Chord Builder:</span>
              <strong className="font-display text-sm text-[#1D4ED8]">
                {selectedSlot.chord.symbol}
              </strong>
              <span className="font-mono-tabular text-slate-500">
                ({selectedSlot.chord.beats} beat)
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                    ...c,
                    beats: Math.max(1, c.beats - 1),
                  }))
                }
                className="h-7 px-2 rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#E2E8F0] text-xs font-mono-tabular cursor-pointer"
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
                className="h-7 px-2 rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#E2E8F0] text-xs font-mono-tabular cursor-pointer"
              >
                +1b
              </button>
              <button
                type="button"
                onClick={() => duplicateChord(selectedSlot.sec.id, selectedSlot.chord)}
                className="h-7 px-2 rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#E2E8F0] text-xs flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Duplica</span>
              </button>
              {selectedSlot.sec.chords.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeChord(selectedSlot.sec.id, selectedSlot.chord.id)}
                  className="h-7 px-2 rounded-sm border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs text-[#B91C1C] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Elimina</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowChordHelper(false)}
                aria-label="Chiudi Chord Builder"
                className="w-7 h-7 flex items-center justify-center rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#E2E8F0] text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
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
                  className={`h-7 rounded-sm text-xs font-mono-tabular font-semibold border cursor-pointer ${
                    parsedSelectedParts.quality !== 'NC' &&
                    parsedSelectedParts.root === r
                      ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                      : 'bg-white text-[#1E293B] border-[#B3BAC4] hover:bg-[#DBEAFE]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-8 gap-1">
              {QUALITIES.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    const sym =
                      q.suffix === 'NC'
                        ? 'NC'
                        : `${
                            parsedSelectedParts.root === 'NC'
                              ? 'C'
                              : parsedSelectedParts.root
                          }${q.suffix}${
                            parsedSelectedParts.slash
                              ? `/${parsedSelectedParts.slash}`
                              : ''
                          }`;
                    updateChordSlot(selectedSlot.sec.id, selectedSlot.chord.id, (c) => ({
                      ...c,
                      symbol: sym,
                    }));
                  }}
                  className={`h-7 rounded-sm text-xs font-mono-tabular border cursor-pointer ${
                    (q.suffix === 'NC'
                      ? parsedSelectedParts.quality === 'NC'
                      : parsedSelectedParts.quality === q.suffix)
                      ? 'bg-[#2563EB] text-white border-[#1D4ED8] font-semibold'
                      : 'bg-white text-[#1E293B] border-[#B3BAC4] hover:bg-[#DBEAFE]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4B. PRACTICE STUDIO BAR (Ramp & Gap Trainer directly tailored for the full Backing Track!) */}
      {showPracticeBar && (
        <div className="bg-[#EEF1F6] border-b border-[#9DA5B2] px-3 py-2.5 flex flex-col gap-2 text-[#181C22]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                Practice Base
              </span>
              <div className="flex items-center rounded-[2px] border border-[#9DA5B2] bg-[#DCE1E9] p-0.5 gap-0.5">
                {(
                  [
                    { id: 'fixed', label: 'Fisso', icon: Lock },
                    { id: 'ramp', label: 'Ramp (Accelera)', icon: TrendingUp },
                    { id: 'gap', label: 'Gap (Silenzio)', icon: EyeOff },
                  ] as Array<{
                    id: TempoVariationMode;
                    label: string;
                    icon: React.FC<{ className?: string }>;
                  }>
                ).map((m) => {
                  const Icon = m.icon;
                  const active = trainer.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onChangeTrainer((prev) => {
                          if (m.id === 'ramp' && prev.mode !== 'ramp') {
                            // Align start BPM to current song BPM if not playing so Ramp feels immediate
                            return {
                              ...prev,
                              mode: 'ramp',
                              rampStartBpm: bpm,
                              rampTargetBpm: Math.min(360, bpm + 20),
                            };
                          }
                          return { ...prev, mode: m.id };
                        })
                      }
                      className={`h-7 px-2.5 rounded-[2px] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? m.id === 'gap'
                            ? 'bg-[#D97706] text-white shadow-xs'
                            : 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[#334155] hover:bg-white/80'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-slate-600 hidden sm:inline">
                Si applica all&rsquo;intera band (Basso, Piano, Chitarra, Batteria e Click)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowPracticeBar(false)}
              aria-label="Chiudi barra Practice"
              className="w-7 h-7 flex items-center justify-center rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#E2E8F0] text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {trainer.mode === 'fixed' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 bg-white border border-[#CBD2DC] rounded-[2px] px-2.5 py-1.5">
              <span>
                Tempo fisso a <strong className="font-mono-tabular text-[#0F172A]">{bpm} BPM</strong>. Scegli{' '}
                <strong className="text-[#1D4ED8]">Ramp</strong> per accelerare progressivamente la base o{' '}
                <strong className="text-[#B45309]">Gap</strong> per zittire la band a cicli e allenare il timing interno.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const startVal = Math.max(40, Math.round(bpm * 0.75));
                    onChangeTrainer((prev) => ({
                      ...prev,
                      mode: 'ramp',
                      rampStartBpm: startVal,
                      rampTargetBpm: bpm,
                      rampStepBpm: 4,
                      rampEveryBars: 4,
                    }));
                  }}
                  className="h-6 px-2 rounded-[2px] border border-[#93C5FD] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-semibold text-[#1D4ED8] cursor-pointer"
                >
                  Studia 75% → 100%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((prev) => ({
                      ...prev,
                      mode: 'gap',
                      gapPlayBars: 3,
                      gapMuteBars: 1,
                    }))
                  }
                  className="h-6 px-2 rounded-[2px] border border-[#FCD34D] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[11px] font-semibold text-[#92400E] cursor-pointer"
                >
                  Gap 3+1 battute
                </button>
              </div>
            </div>
          )}

          {trainer.mode === 'ramp' && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#CBD2DC] rounded-[2px] px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Start BPM */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Inizio</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampStartBpm: Math.max(40, p.rampStartBpm - 2),
                        }))
                      }
                      aria-label="Riduci BPM inizio ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[34px] text-center font-mono-tabular text-xs font-bold text-[#0F172A]">
                      {trainer.rampStartBpm}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampStartBpm: Math.min(360, p.rampStartBpm + 2),
                        }))
                      }
                      aria-label="Aumenta BPM inizio ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Target BPM */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Target</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampTargetBpm: Math.max(40, p.rampTargetBpm - 2),
                        }))
                      }
                      aria-label="Riduci BPM target ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[34px] text-center font-mono-tabular text-xs font-bold text-[#1D4ED8]">
                      {trainer.rampTargetBpm}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampTargetBpm: Math.min(360, p.rampTargetBpm + 2),
                        }))
                      }
                      aria-label="Aumenta BPM target ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Step BPM */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Passo</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampStepBpm: Math.max(1, p.rampStepBpm - 1),
                        }))
                      }
                      aria-label="Riduci passo BPM"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[36px] text-center font-mono-tabular text-xs font-bold text-[#0F172A]">
                      ±{trainer.rampStepBpm}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampStepBpm: Math.min(25, p.rampStepBpm + 1),
                        }))
                      }
                      aria-label="Aumenta passo BPM"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Every N Bars */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Ogni</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampEveryBars: Math.max(1, p.rampEveryBars - 1),
                        }))
                      }
                      aria-label="Riduci intervallo battute ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center font-mono-tabular text-xs font-bold text-[#0F172A]">
                      {trainer.rampEveryBars} bar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          rampEveryBars: Math.min(32, p.rampEveryBars + 1),
                        }))
                      }
                      aria-label="Aumenta intervallo battute ramp"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Backing Track Ramp Presets */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((p) => ({
                      ...p,
                      rampStartBpm: Math.max(40, Math.round(bpm * 0.75)),
                      rampTargetBpm: bpm,
                      rampStepBpm: 4,
                      rampEveryBars: 4,
                    }))
                  }
                  title="Parte al 75% del tempo attuale fino al 100% ogni 4 battute"
                  className="h-6 px-2 rounded-[2px] border border-[#93C5FD] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[10px] font-semibold text-[#1D4ED8] cursor-pointer"
                >
                  75%→100%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((p) => ({
                      ...p,
                      rampStartBpm: bpm,
                      rampTargetBpm: Math.min(360, bpm + 24),
                      rampStepBpm: 4,
                      rampEveryBars: 4,
                    }))
                  }
                  className="h-6 px-2 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[10px] font-mono-tabular font-semibold text-slate-700 cursor-pointer"
                >
                  +4 / 4 bar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((p) => ({
                      ...p,
                      rampStartBpm: bpm,
                      rampTargetBpm: Math.min(360, bpm + 30),
                      rampStepBpm: 5,
                      rampEveryBars: 8,
                    }))
                  }
                  className="h-6 px-2 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[10px] font-mono-tabular font-semibold text-slate-700 cursor-pointer"
                >
                  +5 / 8 bar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((p) => ({
                      ...p,
                      rampStartBpm: bpm,
                      rampTargetBpm: Math.min(360, bpm + 24),
                      rampStepBpm: 4,
                      rampEveryBars: 12,
                    }))
                  }
                  title="Accelera ad ogni chorus di 12 battute (Blues)"
                  className="h-6 px-2 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[10px] font-mono-tabular font-semibold text-slate-700 cursor-pointer"
                >
                  +4 / 12 bar
                </button>
              </div>
            </div>
          )}

          {trainer.mode === 'gap' && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#CBD2DC] rounded-[2px] px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Play Bars */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Band ON</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          gapPlayBars: Math.max(1, p.gapPlayBars - 1),
                        }))
                      }
                      aria-label="Riduci battute band ON"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center font-mono-tabular text-xs font-bold text-[#15803D]">
                      {trainer.gapPlayBars} bar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          gapPlayBars: Math.min(16, p.gapPlayBars + 1),
                        }))
                      }
                      aria-label="Aumenta battute band ON"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Mute Bars */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">Silenzio</span>
                  <div className="flex items-center border border-[#B3BAC4] rounded-[2px] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          gapMuteBars: Math.max(1, p.gapMuteBars - 1),
                        }))
                      }
                      aria-label="Riduci battute silenzio"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center font-mono-tabular text-xs font-bold text-[#B45309]">
                      {trainer.gapMuteBars} bar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          gapMuteBars: Math.min(16, p.gapMuteBars + 1),
                        }))
                      }
                      aria-label="Aumenta battute silenzio"
                      className="w-6 h-6 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Gap Mute Scope: All Silent vs Keep Click */}
                <button
                  type="button"
                  onClick={() =>
                    onChangeTrainer((p) => ({
                      ...p,
                      gapScope: p.gapScope === 'keep_click' ? 'all' : 'keep_click',
                    }))
                  }
                  title="Scegli se zittire tutto o lasciare il solo click durante le battute di pausa della band"
                  className={`h-6 px-2 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    trainer.gapScope === 'keep_click'
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]'
                  }`}
                >
                  {trainer.gapScope === 'keep_click' ? (
                    <>
                      <Volume2 className="w-3 h-3" />
                      <span>Solo Band muta (Click ON)</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3 h-3" />
                      <span>Silenzio Totale (Band + Click)</span>
                    </>
                  )}
                </button>
              </div>

              {/* Quick Gap Presets */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { play: 3, mute: 1, label: '3 + 1' },
                    { play: 4, mute: 2, label: '4 + 2' },
                    { play: 4, mute: 4, label: '4 + 4 (Trading)' },
                    { play: 7, mute: 1, label: '7 + 1' },
                  ] as const
                ).map((preset) => {
                  const isMatch =
                    trainer.gapPlayBars === preset.play &&
                    trainer.gapMuteBars === preset.mute;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onChangeTrainer((p) => ({
                          ...p,
                          gapPlayBars: preset.play,
                          gapMuteBars: preset.mute,
                        }))
                      }
                      className={`h-6 px-2 rounded-[2px] border text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                        isMatch
                          ? 'bg-[#D97706] border-[#B45309] text-white'
                          : 'bg-[#F8FAFC] border-[#B3BAC4] text-slate-700 hover:bg-[#FEF3C7]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* LIVE DRUMMER COUNT-IN BANNER (When counting in before bar 1) */}
      {live.isCountingIn && (
        <div className="bg-[#FEF3C7] border-b border-[#F59E0B] px-4 py-2 flex items-center justify-between gap-3 text-[#92400E]">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <Drum className="w-4 h-4 text-[#D97706]" />
            <span>Count-in Batterista:</span>
            <span className="font-mono-tabular text-lg text-[#B45309]">
              {live.countInBeat} / {live.countInTotalBeats || beatsPerBar}
            </span>
          </div>
          <div className="text-xs font-semibold">
            Ingresso sul 1 →{' '}
            <strong className="font-display text-sm text-[#1E3A8A]">
              {live.nextChordSymbol ?? firstChordTransposed}
            </strong>
          </div>
        </div>
      )}

      {/* LIVE PRACTICE STATUS BANNER (Always visible during Play when Ramp or Gap is active) */}
      {live.isPlaying && !live.isCountingIn && trainer.mode === 'gap' && (
        <div
          className={`border-b px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${
            live.isGapMuted
              ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
              : 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A]'
          }`}
        >
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 shrink-0" />
            {live.isGapMuted ? (
              <span>
                GAP SILENZIO — TIENI IL TEMPO! · Battuta{' '}
                <strong className="font-mono-tabular">
                  {live.gapPhaseBar}/{live.gapPhaseTotal}
                </strong>{' '}
                {trainer.gapScope === 'keep_click'
                  ? '(Band muta · Click attivo)'
                  : '(Band + Batteria + Click muti)'}
              </span>
            ) : (
              <span>
                GAP · BAND ATTIVA · Battuta{' '}
                <strong className="font-mono-tabular">
                  {live.gapPhaseBar}/{live.gapPhaseTotal}
                </strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowPracticeBar(true)}
            className="text-[11px] underline hover:opacity-80 cursor-pointer"
          >
            Modifica Gap
          </button>
        </div>
      )}

      {live.isPlaying && !live.isCountingIn && trainer.mode === 'ramp' && (
        <div className="bg-[#EFF6FF] border-b border-[#93C5FD] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#1E3A8A]">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 shrink-0 text-[#2563EB]" />
            <span>
              RAMP BASE ·{' '}
              <strong className="font-mono-tabular">
                {bpm} → {trainer.rampTargetBpm} BPM
              </strong>{' '}
              ·{' '}
              {live.rampTargetReached
                ? 'Target raggiunto!'
                : `${trainer.rampTargetBpm >= bpm ? '+' : '-'}${trainer.rampStepBpm} BPM tra ${live.rampBarsRemaining} ${
                    live.rampBarsRemaining === 1 ? 'battuta' : 'battute'
                  }`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowPracticeBar(true)}
            className="text-[11px] underline hover:opacity-80 cursor-pointer"
          >
            Modifica Ramp
          </button>
        </div>
      )}

      {/* 4C. SHEET / NOTATION VIEW MODE STRIP (Clean Band-in-a-Box Mode Switcher) */}
      <div className="bg-[#E4E8EE] border-b border-[#9DA5B2] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div
          role="group"
          aria-label="Modalità visualizzazione spartito e accordi"
          className="flex items-center gap-0.5 bg-[#CFD5DF] border border-[#9DA5B2] rounded-[2px] p-0.5"
        >
          {(
            [
              { id: 'chords', label: 'Foglio Accordi' },
              { id: 'split', label: 'Diviso (Spartito + Accordi)' },
              { id: 'notation', label: 'Solo Spartito' },
            ] as Array<{ id: NotationViewMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeNotationViewMode(mode.id)}
              className={`h-6 px-2.5 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                notationViewMode === mode.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#334155] hover:bg-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          {activeNotationScore && notationViewMode === 'chords' && (
            <button
              type="button"
              onClick={() => onChangeNotationViewMode('split')}
              className="text-[#1D4ED8] hover:underline font-semibold cursor-pointer whitespace-nowrap"
            >
              Spartito pronto: {activeNotationScore.title} →
            </button>
          )}
          <span className="font-mono-tabular text-slate-600 whitespace-nowrap">
            {totalBars} battute · {backing.sections.length}{' '}
            {backing.sections.length === 1 ? 'sezione' : 'sezioni'}
          </span>
        </div>
      </div>

      {/* 4D. LAZY-LOADED MUSICXML NOTATION & SYNCHRONIZED CURSOR PANEL */}
      {notationViewMode !== 'chords' && (
        <Suspense
          fallback={
            <div className="bg-white border-b border-[#9DA5B2] px-4 py-8 text-center text-xs font-semibold text-[#1E3A8A]">
              Caricamento motore spartiti MusicXML...
            </div>
          }
        >
          <NotationScorePanel
            songTitle={songTitle}
            score={activeNotationScore}
            loadingExternalScore={loadingNotationScore}
            onLoadScore={onLoadNotationScore}
            onSyncScoreChords={onSyncScoreChords}
            onOpenEwldBrowser={onOpenEwldBrowser}
            onOpenShareModal={onOpenShareModal}
            readingOffset={readingOffset}
            onChangeReadingOffset={onChangeReadingOffset}
            assignmentNote={assignmentNote}
            onDismissAssignmentNote={onDismissAssignmentNote}
            accompanimentEnabled={accompanimentEnabled}
            onToggleAccompaniment={onToggleAccompaniment}
            melodyConfig={melodyConfig}
            onChangeMelodyConfig={onChangeMelodyConfig}
            midiDirectMode={midiDirectMode}
            onToggleMidiDirectMode={onToggleMidiDirectMode}
            backingTransposeSemitones={backing.transposeSemitones}
            beatsPerBar={beatsPerBar}
            beatUnit={beatUnit}
            stepsPerBeat={stepsPerBeat}
            bpm={bpm}
            isPlaying={isPlaying}
            onTogglePlay={onTogglePlay}
            live={live}
            compactHeight={notationViewMode === 'split'}
          />
        </Suspense>
      )}

      {/* 5. FULL-WIDTH HIGH-CONTRAST BAND-IN-A-BOX CHORD SHEET (Authentic White & Soft-Gray Alternating Bars + Blue/Green Part Markers!) */}
      {notationViewMode !== 'notation' && (
      <div className="bg-white flex flex-col">
        {/* Quiet 1-line helper bar above the sheet */}
        <div className="bg-[#F1F3F7] border-b border-[#CBD2DC] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span>
            Clicca una battuta per scrivere l&rsquo;accordo (es.{' '}
            <strong className="font-mono-tabular text-[#0F172A]">Dm7</strong> o{' '}
            <strong className="font-mono-tabular text-[#0F172A]">Dm7 G7</strong>) ·{' '}
            <strong className="font-mono-tabular text-[#0F172A]">Invio</strong> /{' '}
            <strong className="font-mono-tabular text-[#0F172A]">Tab</strong> avanza ·
            Clicca i marker blu/verdi{' '}
            <strong className="text-[#1D4ED8]">a</strong>/
            <strong className="text-[#15803D]">b</strong> per mettere in Loop la sezione
          </span>
        </div>

        {/* Chord Sheet Sections */}
        <div className="flex flex-col divide-y divide-[#CBD2DC]">
          {backing.sections.map((sec, sIdx) => {
            const shortLetter = getSectionShortLetter(sec.name, sIdx).toLowerCase();
            const isPartB = sIdx % 2 === 1;
            const isSectionLooping = backing.loopSectionId === sec.id;
            const startBarNum = sectionBarOffsets[sIdx] ?? 1;
            const colsPerRow = barsPerRowDesktop;

            return (
              <div key={sec.id} className="flex flex-col">
                {/* Compact Band-in-a-Box Section Bar */}
                <div className="bg-[#E8ECF2] border-b border-[#CBD2DC] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono-tabular text-[10px] font-bold text-white ${
                        isPartB ? 'bg-[#15803D]' : 'bg-[#2563EB]'
                      }`}
                    >
                      {startBarNum}
                      {shortLetter}
                    </span>
                    <span className="font-semibold text-[#1E293B]">
                      {sec.name}
                      {sec.repeats > 1 ? ` · ${sec.repeats}x` : ''}
                    </span>
                    {isSectionLooping && (
                      <span className="font-mono-tabular font-semibold text-[#B45309]">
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
                      className={`h-6 px-2 rounded-[2px] text-[10px] font-semibold border flex items-center gap-1 cursor-pointer ${
                        isSectionLooping
                          ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]'
                          : 'bg-white border-[#B3BAC4] text-slate-600 hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      <span>Loop</span>
                    </button>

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
                      className="h-6 px-2 rounded-[2px] text-[10px] font-mono-tabular font-semibold border border-[#B3BAC4] bg-white text-slate-700 hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      {sec.repeats}x
                    </button>

                    <button
                      type="button"
                      onClick={() => addChordToSection(sec.id)}
                      className="h-6 px-2 rounded-[2px] text-[10px] font-semibold border border-[#B3BAC4] bg-white text-slate-700 hover:bg-[#DBEAFE] hover:text-[#1D4ED8] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Battuta</span>
                    </button>

                    {backing.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection(sec.id)}
                        aria-label={`Elimina ${sec.name}`}
                        className="w-6 h-6 flex items-center justify-center rounded-[2px] border border-[#B3BAC4] bg-white text-slate-500 hover:text-[#DC2626] hover:border-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* High-Contrast Band-in-a-Box Chord Bar Grid */}
                <div
                  className={`grid grid-cols-2 sm:grid-cols-4 ${
                    colsPerRow === 8 ? 'xl:grid-cols-8' : 'xl:grid-cols-4'
                  } bg-white`}
                >
                  {sec.chords.map((slot, idx) => {
                    const barNum = startBarNum + idx;
                    const rowIndex = Math.floor(idx / colsPerRow);
                    const isAltRow = rowIndex % 2 === 1;
                    const isFirstInSection = idx === 0;
                    const isLastInSection = idx === sec.chords.length - 1;
                    const displaySymbol = transposeChordSymbol(
                      slot.symbol,
                      backing.transposeSemitones
                    );
                    const isPlayingThis =
                      live.isPlaying &&
                      !live.isCountingIn &&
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
                        className={`relative flex items-stretch border-r border-b border-[#C5CCD6] cursor-text transition-colors ${
                          colsPerRow === 8 ? 'min-h-[58px]' : 'min-h-[68px]'
                        } ${
                          isPlayingThis
                            ? live.isGapMuted
                              ? 'bg-[#FEF3C7] ring-2 ring-inset ring-[#D97706]'
                              : 'bg-[#DBEAFE] ring-2 ring-inset ring-[#2563EB]'
                            : isEditing
                              ? 'bg-[#EFF6FF] ring-2 ring-inset ring-[#1D4ED8]'
                              : isAltRow
                                ? 'bg-[#F2F4F8] hover:bg-[#E8EFFA]'
                                : 'bg-white hover:bg-[#F0F6FF]'
                        }`}
                      >
                        {/* Authentic Band-in-a-Box Left Part Marker Box on First Bar of Section (Blue 'a' / Green 'b') */}
                        {isFirstInSection ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeBacking((prev) => ({
                                ...prev,
                                loopSectionId:
                                  prev.loopSectionId === sec.id ? null : sec.id,
                              }));
                            }}
                            title={`Marker Sezione ${shortLetter.toUpperCase()} — clicca per attivare/disattivare Loop`}
                            className={`w-[24px] shrink-0 flex flex-col items-center justify-end pb-1.5 text-[10px] font-mono-tabular font-bold text-white cursor-pointer select-none ${
                              isPartB
                                ? 'bg-[#15803D] hover:bg-[#166534]'
                                : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                            }`}
                          >
                            <span>
                              {barNum}
                              {shortLetter}
                            </span>
                          </button>
                        ) : (
                          <div className="w-[22px] shrink-0 flex flex-col items-center justify-end pb-1.5 text-[10px] font-mono-tabular text-[#64748B] select-none">
                            <span>{barNum}</span>
                          </div>
                        )}

                        {/* Opening Repeat Barline Sign (|:) on First Bar when repeats > 1 */}
                        {isFirstInSection && sec.repeats > 1 && (
                          <div
                            aria-hidden="true"
                            className="flex items-center pl-1 pr-0.5 text-[#0F172A] font-bold text-lg select-none"
                          >
                            |:
                          </div>
                        )}

                        {/* Main Chord Cell Body */}
                        <div className="flex-1 min-w-0 px-2 py-2 flex flex-col justify-center">
                          {isEditing ? (
                            <input
                              ref={cellInputRef}
                              type="text"
                              value={editingCell.draft}
                              aria-label={`Modifica accordo battuta ${barNum}`}
                              onChange={(e) =>
                                setEditingCell((cur) =>
                                  cur ? { ...cur, draft: e.target.value } : null
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Tab') {
                                  e.preventDefault();
                                  commitCellDraft(
                                    sec.id,
                                    slot.id,
                                    editingCell.draft,
                                    true
                                  );
                                } else if (e.key === 'Escape') {
                                  setEditingCell(null);
                                }
                              }}
                              onBlur={() => {
                                if (!showChordHelper) {
                                  commitCellDraft(
                                    sec.id,
                                    slot.id,
                                    editingCell.draft,
                                    false
                                  );
                                }
                              }}
                              className="w-full bg-white font-display text-xl font-bold text-[#1D4ED8] focus:outline-none border border-[#2563EB] rounded-[2px] px-1.5 py-0.5"
                            />
                          ) : (
                            <div className="flex items-center justify-between gap-1 min-w-0">
                              <BiabChordSymbol
                                symbol={displaySymbol}
                                compact={colsPerRow === 8}
                              />
                              {slot.beats !== beatsPerBar && (
                                <span className="text-[10px] font-mono-tabular font-semibold text-[#B45309] shrink-0">
                                  {slot.beats}b
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Closing Repeat Sign (:|) & Repeat Count on Last Bar */}
                        {isLastInSection && sec.repeats > 1 && (
                          <div
                            aria-hidden="true"
                            className="flex flex-col items-end justify-center pr-1.5 text-[#0F172A] select-none"
                          >
                            <span className="text-[9px] font-mono-tabular font-bold text-[#B91C1C] leading-none">
                              {sec.repeats}x
                            </span>
                            <span className="font-bold text-lg leading-none">:|</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}
    </section>
  );
};
