import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Grid3X3,
  Music,
  Play,
  Square,
} from 'lucide-react';
import {
  audioEngine,
  resolveAutoMultibandPreset,
} from './audio/sampleEngine';
import {
  bandEngine,
  resolveAutoBassFx,
  resolveAutoGuitarFx,
  resolveAutoKeysFx,
} from './audio/bandEngine';
import { BACKING_PRESETS, cloneBackingConfig } from './audio/backingPresets';
import {
  PRESET_STYLES,
  buildTracksFromPreset,
  createEmptyTracks,
} from './audio/presets';
import {
  getStepsPerBeatForSubdivision,
  useKronoScheduler,
} from './hooks/useKronoScheduler';
import {
  BackingTrackStudio,
  BottomDrawerId,
  NotationViewMode,
} from './components/BackingTrackStudio';
import type {
  OpenEwldCatalogEntry,
  ParsedMusicXmlScore,
} from './audio/musicXmlLoader';
import {
  ShareReadingOffset,
  parseScoreShareUrl,
  resolveSharedScore,
} from './audio/shareLink';
import { OfflineIndicator } from './components/PWAInstallButton';

const BiabRealTracksDrawer = lazy(() =>
  import('./components/BiabRealTracksDrawer').then((m) => ({
    default: m.BiabRealTracksDrawer,
  }))
);
const RealBookModal = lazy(() =>
  import('./components/RealBookModal').then((m) => ({
    default: m.RealBookModal,
  }))
);
const OpenEwldModal = lazy(() =>
  import('./components/OpenEwldModal').then((m) => ({
    default: m.OpenEwldModal,
  }))
);
const ShareScoreModal = lazy(() =>
  import('./components/ShareScoreModal').then((m) => ({
    default: m.ShareScoreModal,
  }))
);
const MetronomeConsole = lazy(() =>
  import('./components/MetronomeConsole').then((m) => ({
    default: m.MetronomeConsole,
  }))
);
const DrumMachine = lazy(() =>
  import('./components/DrumMachine').then((m) => ({
    default: m.DrumMachine,
  }))
);
const PresetLibrary = lazy(() =>
  import('./components/PresetLibrary').then((m) => ({
    default: m.PresetLibrary,
  }))
);
import {
  BackingPreset,
  BackingSection,
  BackingTrackConfig,
  BeatAccent,
  ChordSlot,
  DrumKitId,
  DrumTrack,
  GuitarInstrumentId,
  MelodyPlaybackConfig,
  MetronomeConfig,
  MultibandPresetId,
  PresetStyle,
  SavedUserPattern,
  StepVelocity,
  SwingDivision,
  TempoTrainerConfig,
} from './types/audio';

const SAVED_STORAGE_KEY = 'krono.savedPatterns.v1';

type MobileTab = 'basi' | 'metronomo' | 'drum' | 'preset';
type ProDrawerId = BottomDrawerId;

function buildDefaultAccents(beats: number, beatUnit: 4 | 8 | 16 = 4): BeatAccent[] {
  const isCompound = beatUnit === 8 && beats >= 6 && beats % 3 === 0;
  return Array.from({ length: beats }, (_, i) => {
    if (i === 0) return 'accent';
    if (isCompound) return i % 3 === 0 ? 'normal' : 'soft';
    if (beats === 5) return i === 3 ? 'normal' : 'soft';
    if (beats === 7) return i === 2 || i === 4 ? 'normal' : 'soft';
    return 'normal';
  });
}

function resolveDefaultSubdivisionForMeter(
  beatsPerBar: number,
  beatUnit: 4 | 8 | 16,
  preferredSub?: MetronomeConfig['subdivision']
): MetronomeConfig['subdivision'] {
  if (beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0) {
    return '1/4'; // 1 step = 1 eighth note so 6/8 (12) and 12/8 (24) stay 100% free of duple 16th-note clashes
  }
  if (beatUnit === 8) {
    return beatsPerBar * 2 <= 64 ? '1/8' : '1/4';
  }
  if (preferredSub) {
    const spb = getStepsPerBeatForSubdivision(preferredSub);
    if (beatsPerBar * spb <= 64) return preferredSub;
  }
  return beatsPerBar >= 5 ? '1/8' : '1/16';
}

function resolveDrumTracksForMeter(
  preferredPreset: PresetStyle,
  targetBeats: number,
  targetUnit: 4 | 8 | 16,
  preferredSub?: MetronomeConfig['subdivision'],
  preferredBars: 1 | 2 = 1
): {
  tracks: DrumTrack[];
  subdivision: MetronomeConfig['subdivision'];
  stepCount: number;
  barMultiplier: 1 | 2;
  swing: number;
  swingDivision: SwingDivision;
  presetId: string | null;
} {
  if (
    preferredPreset.beatsPerBar === targetBeats &&
    preferredPreset.beatUnit === targetUnit
  ) {
    const spb = getStepsPerBeatForSubdivision(preferredPreset.subdivision);
    const bars: 1 | 2 = preferredPreset.stepCount > targetBeats * spb ? 2 : 1;
    return {
      tracks: buildTracksFromPreset(preferredPreset),
      subdivision: preferredPreset.subdivision,
      stepCount: preferredPreset.stepCount,
      barMultiplier: bars,
      swing: preferredPreset.swing,
      swingDivision:
        preferredPreset.swingDivision ??
        (preferredPreset.subdivision === '1/8' ? '1/8' : '1/16'),
      presetId: preferredPreset.id,
    };
  }

  const meterCandidates = PRESET_STYLES.filter(
    (p) => p.beatsPerBar === targetBeats && p.beatUnit === targetUnit
  );
  const matchingPreset =
    meterCandidates.find((p) => p.kit === preferredPreset.kit) ?? meterCandidates[0];
  if (matchingPreset) {
    const spb = getStepsPerBeatForSubdivision(matchingPreset.subdivision);
    const bars: 1 | 2 = matchingPreset.stepCount > targetBeats * spb ? 2 : 1;
    return {
      tracks: buildTracksFromPreset(matchingPreset),
      subdivision: matchingPreset.subdivision,
      stepCount: matchingPreset.stepCount,
      barMultiplier: bars,
      swing: matchingPreset.swing,
      swingDivision:
        matchingPreset.swingDivision ??
        (matchingPreset.subdivision === '1/8' ? '1/8' : '1/16'),
      presetId: matchingPreset.id,
    };
  }

  const resolvedSub = resolveDefaultSubdivisionForMeter(
    targetBeats,
    targetUnit,
    preferredSub
  );
  const spb = getStepsPerBeatForSubdivision(resolvedSub);
  const singleBarLen = targetBeats * spb;
  const bars: 1 | 2 = singleBarLen * 2 <= 32 ? 2 : preferredBars === 2 && singleBarLen * 2 <= 64 ? 2 : 1;
  const gridLen = Math.min(64, singleBarLen * bars);
  return {
    tracks: buildMeterDefaultTracks(targetBeats, targetUnit, spb, gridLen),
    subdivision: resolvedSub,
    stepCount: gridLen,
    barMultiplier: bars,
    swing: targetUnit === 8 && targetBeats % 3 === 0 ? 0 : preferredPreset.swing,
    swingDivision: resolvedSub === '1/8' ? '1/8' : '1/16',
    presetId: null,
  };
}

function buildMeterDefaultTracks(
  beatsPerBar: number,
  beatUnit: 4 | 8 | 16,
  stepsPerBeat: number,
  gridLen: number
): DrumTrack[] {
  const isCompound = beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0;
  const pulseSteps = isCompound ? stepsPerBeat * 3 : stepsPerBeat;
  const base = createEmptyTracks(gridLen);
  return base.map((track) => {
    const steps = new Array(64).fill(0) as StepVelocity[];
    for (let i = 0; i < gridLen && i < 64; i++) {
      const beatInBar = Math.floor(i / stepsPerBeat) % beatsPerBar;
      const isStepOnBeat = i % stepsPerBeat === 0;
      const isPulseStart = i % pulseSteps === 0;
      const pulseIdx = Math.floor(i / pulseSteps) % Math.max(1, Math.round(beatsPerBar / 3));

      if (track.id === 'kick') {
        if (beatInBar === 0 && isStepOnBeat) steps[i] = 3;
        else if (isCompound && pulseIdx === 2 && isPulseStart) steps[i] = 2;
        else if (!isCompound && beatsPerBar >= 4 && beatInBar === 2 && isStepOnBeat) steps[i] = 2;
      } else if (track.id === 'snare') {
        if (isCompound) {
          if (isPulseStart && pulseIdx % 2 === 1) steps[i] = 3;
        } else if (beatsPerBar >= 4 && (beatInBar === 1 || beatInBar === 3) && isStepOnBeat) {
          steps[i] = 3;
        } else if (beatsPerBar === 3 && beatInBar === 2 && isStepOnBeat) {
          steps[i] = 2;
        } else if (beatsPerBar === 2 && beatInBar === 1 && isStepOnBeat) {
          steps[i] = 3;
        }
      } else if (track.id === 'hihat_closed') {
        if (isCompound) {
          if (isPulseStart) steps[i] = 3;
          else if (isStepOnBeat) steps[i] = 2;
        } else if (isStepOnBeat || (stepsPerBeat >= 2 && i % Math.max(1, Math.floor(stepsPerBeat / 2)) === 0)) {
          steps[i] = isStepOnBeat ? 2 : 1;
        }
      }
    }
    return { ...track, trackSteps: gridLen, steps };
  });
}

function rescaleSectionsToMeter(
  sections: BackingSection[],
  oldBeatsPerBar: number,
  newBeatsPerBar: number
): BackingSection[] {
  if (oldBeatsPerBar === newBeatsPerBar || oldBeatsPerBar <= 0 || newBeatsPerBar <= 0) {
    return sections;
  }
  return sections.map((sec) => {
    const nextChords: ChordSlot[] = [];
    let accOld = 0;
    let barGroup: ChordSlot[] = [];

    const flushGroup = () => {
      if (barGroup.length === 0) return;
      const groupSum = barGroup.reduce((s, c) => s + Math.max(1, c.beats), 0);
      if (barGroup.length === 1) {
        nextChords.push({ ...barGroup[0], beats: newBeatsPerBar });
      } else {
        let assigned = 0;
        barGroup.forEach((slot, idx) => {
          const isLast = idx === barGroup.length - 1;
          const scaled = isLast
            ? Math.max(1, newBeatsPerBar - assigned)
            : Math.max(1, Math.round((slot.beats / groupSum) * newBeatsPerBar));
          const remainBefore = Math.max(0, barGroup.length - 1 - idx);
          const safeBeats = isLast
            ? Math.max(1, newBeatsPerBar - assigned)
            : Math.min(scaled, Math.max(1, newBeatsPerBar - assigned - remainBefore));
          assigned += safeBeats;
          nextChords.push({ ...slot, beats: safeBeats });
        });
      }
      barGroup = [];
      accOld = 0;
    };

    for (const ch of sec.chords) {
      barGroup.push(ch);
      accOld += Math.max(1, ch.beats);
      if (accOld >= oldBeatsPerBar) {
        flushGroup();
      }
    }
    flushGroup();

    return {
      ...sec,
      chords: nextChords.length > 0 ? nextChords : sec.chords,
    };
  });
}

function isStyleCompatibleWithMeter(
  bp: BackingPreset | undefined,
  beatsPerBar: number,
  beatUnit: 4 | 8 | 16
): boolean {
  if (!bp) return false;
  const dp = PRESET_STYLES.find((p) => p.id === bp.drumPresetId);
  const bpBeats = bp.beatsPerBarOverride ?? dp?.beatsPerBar ?? 4;
  const bpUnit = bp.beatUnitOverride ?? dp?.beatUnit ?? 4;
  return bpBeats === beatsPerBar && bpUnit === beatUnit;
}

function findBestBandStyleForMeter(
  beatsPerBar: number,
  beatUnit: 4 | 8 | 16,
  hintText = ''
): BackingPreset | undefined {
  const hint = hintText.toLowerCase();
  const candidates = BACKING_PRESETS.filter((bp) =>
    isStyleCompatibleWithMeter(bp, beatsPerBar, beatUnit)
  );
  if (candidates.length === 0) return undefined;
  if (beatUnit === 8 && beatsPerBar === 6) {
    if (/jig|irish|celtic|nottingham|reel|hornpipe|folk|trad/.test(hint)) {
      return (
        candidates.find((c) => c.id.includes('jig')) ??
        candidates.find((c) => c.id.includes('folk')) ??
        candidates[0]
      );
    }
    if (/folk|acoustic|guitar|classtab|valzer|chanson/.test(hint)) {
      return candidates.find((c) => c.id.includes('folk')) ?? candidates[0];
    }
  }
  if (beatUnit === 8 && beatsPerBar === 12) {
    if (/gospel|soul|organ|church|spiritual/.test(hint)) {
      return candidates.find((c) => c.id.includes('gospel')) ?? candidates[0];
    }
    if (/rock|ballad|pop/.test(hint)) {
      return candidates.find((c) => c.id.includes('rock')) ?? candidates[0];
    }
  }
  return candidates[0];
}

/**
 * Normalizes legacy saved BackingTrackConfig JSONs (e.g. from before Guitar was split out of Piano/Keys)
 * so existing saved patterns in localStorage or imported files always play cleanly with valid instruments.
 */
function normalizeBackingConfig(
  raw: Partial<BackingTrackConfig>
): BackingTrackConfig {
  const fallback = cloneBackingConfig(BACKING_PRESETS[0].backing);
  const legacyChordId = raw.chordInstrument as string | undefined;
  const wasLegacyGuitar =
    legacyChordId === 'acoustic_guitar' || legacyChordId === 'funk_guitar';

  const merged: BackingTrackConfig = {
    ...fallback,
    ...raw,
    chordInstrument: wasLegacyGuitar
      ? 'rhodes_73'
      : raw.chordInstrument ?? fallback.chordInstrument,
    chordEnabled: wasLegacyGuitar
      ? false
      : raw.chordEnabled ?? fallback.chordEnabled,
    guitarEnabled:
      typeof raw.guitarEnabled === 'boolean'
        ? raw.guitarEnabled
        : wasLegacyGuitar
          ? raw.chordEnabled ?? true
          : fallback.guitarEnabled,
    guitarInstrument:
      raw.guitarInstrument ??
      (wasLegacyGuitar
        ? (legacyChordId as GuitarInstrumentId)
        : fallback.guitarInstrument),
    guitarVolume:
      typeof raw.guitarVolume === 'number'
        ? raw.guitarVolume
        : wasLegacyGuitar
          ? raw.chordVolume ?? 0.65
          : fallback.guitarVolume,
    guitarMuted:
      typeof raw.guitarMuted === 'boolean'
        ? raw.guitarMuted
        : wasLegacyGuitar
          ? Boolean(raw.chordMuted)
          : fallback.guitarMuted,
    guitarSolo:
      typeof raw.guitarSolo === 'boolean'
        ? raw.guitarSolo
        : wasLegacyGuitar
          ? Boolean(raw.chordSolo)
          : false,
    guitarStyle:
      raw.guitarStyle ??
      (wasLegacyGuitar
        ? raw.compingStyle ?? 'acoustic_strum'
        : 'auto'),
    guitarVoicingRegister:
      raw.guitarVoicingRegister === -1 ||
      raw.guitarVoicingRegister === 0 ||
      raw.guitarVoicingRegister === 1
        ? raw.guitarVoicingRegister
        : 0,
    bassFxPreset: raw.bassFxPreset ?? 'auto',
    keysFxPreset: raw.keysFxPreset ?? 'auto',
    guitarFxPreset: raw.guitarFxPreset ?? 'auto',
    sections:
      Array.isArray(raw.sections) && raw.sections.length > 0
        ? raw.sections.filter(
            (sec) => sec && Array.isArray(sec.chords) && sec.chords.length > 0
          )
        : fallback.sections,
  };

  if (merged.sections.length === 0) {
    merged.sections = fallback.sections;
  }
  return cloneBackingConfig(merged);
}

export default function App() {
  const initialBackingPreset = BACKING_PRESETS[0];
  const initialPreset =
    PRESET_STYLES.find((p) => p.id === initialBackingPreset.drumPresetId) ??
    PRESET_STYLES[0];

  const [songTitle, setSongTitle] = useState<string>(initialBackingPreset.name);
  const [songSubtitle, setSongSubtitle] = useState<string>(initialBackingPreset.genre);
  const [realBookOpen, setRealBookOpen] = useState<boolean>(false);
  const [ewldModalOpen, setEwldModalOpen] = useState<boolean>(false);
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [readingOffset, setReadingOffset] = useState<ShareReadingOffset>(0);
  const [assignmentNote, setAssignmentNote] = useState<string | null>(null);
  const [notationViewMode, setNotationViewMode] = useState<NotationViewMode>('chords');
  const [activeNotationScore, setActiveNotationScore] =
    useState<ParsedMusicXmlScore | null>(null);
  const [loadingNotationScore, setLoadingNotationScore] = useState<boolean>(false);
  const notationFetchSeqRef = useRef<number>(0);

  const [melodyConfig, setMelodyConfig] = useState<MelodyPlaybackConfig>(() => {
    try {
      const raw = localStorage.getItem('krono.melodyConfig.v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MelodyPlaybackConfig>;
        return {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          instrument: parsed.instrument ?? 'grand_piano',
          volume:
            typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
              ? Math.max(0, Math.min(1, parsed.volume))
              : 0.85,
        };
      }
    } catch {
      // Ignore storage error
    }
    return { enabled: true, instrument: 'grand_piano', volume: 0.85 };
  });

  useEffect(() => {
    try {
      localStorage.setItem('krono.melodyConfig.v1', JSON.stringify(melodyConfig));
    } catch {
      // Ignore quota errors
    }
  }, [melodyConfig]);

  const [midiDirectMode, setMidiDirectMode] = useState<boolean>(false);
  const lastMidiSessionIdRef = useRef<string | null>(null);

  const midiDirectTimeline = activeNotationScore?.midiMeta?.directTimeline ?? null;
  const hasMidiDirectTimeline = Boolean(
    midiDirectTimeline && midiDirectTimeline.tracks.length > 0
  );
  const effectiveMidiDirectMode = midiDirectMode && hasMidiDirectTimeline;

  useEffect(() => {
    const dt = activeNotationScore?.midiMeta?.directTimeline;
    const sessId = activeNotationScore?.midiMeta?.sessionId ?? null;
    if (dt && dt.tracks.length > 0 && sessId) {
      if (sessId !== lastMidiSessionIdRef.current) {
        lastMidiSessionIdRef.current = sessId;
        bandEngine.silenceAll();
        setMidiDirectMode(true);
      }
    } else {
      lastMidiSessionIdRef.current = null;
      setMidiDirectMode(false);
    }
  }, [activeNotationScore]);

  const melodyTrack = useMemo(
    () =>
      activeNotationScore && activeNotationScore.melodyNotes.length > 0
        ? {
            notes: activeNotationScore.melodyNotes,
            totalBeats: activeNotationScore.totalMelodyBeats,
          }
        : null,
    [activeNotationScore]
  );

  // Pro sections collapsed by default on desktop for a clean Band-in-a-Box first impression
  const [openDrawers, setOpenDrawers] = useState<Record<ProDrawerId, boolean>>({
    realtracks: false,
    metronomo: false,
    drum: false,
    preset: false,
  });

  const [bpm, setBpm] = useState<number>(
    initialBackingPreset.bpmOverride ?? initialPreset.bpm
  );
  const [metronome, setMetronome] = useState<MetronomeConfig>({
    enabled: false,
    volume: 0.72,
    kit: 'woodblock',
    beatsPerBar: initialPreset.beatsPerBar,
    beatUnit: initialPreset.beatUnit,
    subdivision: initialPreset.subdivision,
    beatAccents: buildDefaultAccents(initialPreset.beatsPerBar, initialPreset.beatUnit),
  });

  const [trainer, setTrainer] = useState<TempoTrainerConfig>({
    mode: 'fixed',
    rampStartBpm: 90,
    rampTargetBpm: 140,
    rampStepBpm: 4,
    rampEveryBars: 4,
    gapPlayBars: 3,
    gapMuteBars: 1,
    gapScope: 'all',
  });

  const [accompanimentEnabled, setAccompanimentEnabled] = useState<boolean>(true);
  const [drumEnabled, setDrumEnabled] = useState<boolean>(true);
  const [drumKit, setDrumKit] = useState<DrumKitId>(initialPreset.kit);
  const [drumMasterVolume, setDrumMasterVolume] = useState<number>(0.88);
  const [barMultiplier, setBarMultiplier] = useState<1 | 2>(() => {
    const spb = getStepsPerBeatForSubdivision(initialPreset.subdivision);
    return initialPreset.stepCount > initialPreset.beatsPerBar * spb ? 2 : 1;
  });
  const [stepCount, setStepCount] = useState<number>(initialPreset.stepCount);
  const [swing, setSwing] = useState<number>(
    initialBackingPreset.swingOverride ?? initialPreset.swing
  );
  const [swingDivision, setSwingDivision] = useState<SwingDivision>(
    initialPreset.swingDivision ?? '1/16'
  );
  const [humanize, setHumanize] = useState<number>(
    initialBackingPreset.humanizeOverride ?? initialPreset.humanize ?? 48
  );
  const [dynamicVariation, setDynamicVariation] = useState<number>(
    initialBackingPreset.dynamicVariationOverride ?? initialPreset.dynamicVariation ?? 44
  );
  const [rhythmVariation, setRhythmVariation] = useState<number>(
    initialBackingPreset.rhythmVariationOverride ?? initialPreset.rhythmVariation ?? 36
  );
  const [roomLevel, setRoomLevel] = useState<number>(initialPreset.roomLevel ?? 40);
  const [bandReverbLevel, setBandReverbLevel] = useState<number>(
    initialBackingPreset.bandReverbOverride ?? 48
  );
  const [multibandMode, setMultibandMode] = useState<MultibandPresetId>('auto');
  const [countInEnabled, setCountInEnabled] = useState<boolean>(true);
  const [tracks, setTracks] = useState<DrumTrack[]>(() =>
    buildTracksFromPreset(initialPreset)
  );
  const [backing, setBacking] = useState<BackingTrackConfig>(() =>
    cloneBackingConfig(initialBackingPreset.backing)
  );
  const [activeBackingPresetId, setActiveBackingPresetId] = useState<string | null>(
    initialBackingPreset.id
  );
  const [activeStyleId, setActiveStyleId] = useState<string | null>(
    initialBackingPreset.id
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialPreset.id
  );
  const [clockResetKey, setClockResetKey] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>('basi');

  const activeStylePreset = BACKING_PRESETS.find((p) => p.id === activeStyleId);
  const resolvedMultibandPreset =
    multibandMode === 'auto'
      ? resolveAutoMultibandPreset(drumKit, activeStylePreset?.multibandPreset)
      : multibandMode;

  const resolvedBassFx =
    !backing.bassFxPreset || backing.bassFxPreset === 'auto'
      ? resolveAutoBassFx(backing.bassInstrument, backing.bassStyle)
      : backing.bassFxPreset;
  const resolvedKeysFx =
    !backing.keysFxPreset || backing.keysFxPreset === 'auto'
      ? resolveAutoKeysFx(backing.chordInstrument, backing.compingStyle)
      : backing.keysFxPreset;
  const resolvedGuitarFx =
    !backing.guitarFxPreset || backing.guitarFxPreset === 'auto'
      ? resolveAutoGuitarFx(backing.guitarInstrument, backing.guitarStyle)
      : backing.guitarFxPreset;

  useEffect(() => {
    audioEngine.setRoomLevel(roomLevel);
  }, [roomLevel]);

  useEffect(() => {
    audioEngine.setBandReverbLevel(bandReverbLevel);
  }, [bandReverbLevel]);

  useEffect(() => {
    audioEngine.setMultibandPreset(resolvedMultibandPreset);
  }, [resolvedMultibandPreset]);

  useEffect(() => {
    bandEngine.setBassFxPreset(resolvedBassFx);
  }, [resolvedBassFx]);

  useEffect(() => {
    bandEngine.setKeysFxPreset(resolvedKeysFx);
  }, [resolvedKeysFx]);

  useEffect(() => {
    bandEngine.setGuitarFxPreset(resolvedGuitarFx);
  }, [resolvedGuitarFx]);

  const [savedPatterns, setSavedPatterns] = useState<SavedUserPattern[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedPatterns));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPatterns]);

  const trackSubSteps =
    notationViewMode !== 'chords' ||
    openDrawers.drum ||
    mobileTab === 'drum' ||
    openDrawers.metronomo ||
    mobileTab === 'metronomo';

  const effectiveBacking = useMemo(
    () => (accompanimentEnabled ? backing : { ...backing, enabled: false }),
    [accompanimentEnabled, backing]
  );
  const effectiveDrumEnabled = accompanimentEnabled && drumEnabled;

  const { isPlaying, live, togglePlay } = useKronoScheduler({
    bpm,
    setBpm,
    metronome,
    trainer,
    drumEnabled: effectiveDrumEnabled,
    drumKit,
    drumMasterVolume,
    stepCount,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    tracks,
    backing: effectiveBacking,
    countInEnabled,
    clockResetKey,
    melodyTrack,
    melodyConfig,
    midiDirectMode: effectiveMidiDirectMode,
    midiDirectTimeline,
    trackSubSteps,
  });

  // Spacebar toggles master transport
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay]);

  const toggleDrawer = useCallback((id: ProDrawerId) => {
    setOpenDrawers((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const openAndJumpToDrawer = useCallback((id: ProDrawerId, anchorId: string) => {
    setOpenDrawers((prev) => ({ ...prev, [id]: true }));
    requestAnimationFrame(() => {
      const el = document.getElementById(anchorId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleChangeMetronome = useCallback(
    (updater: (prev: MetronomeConfig) => MetronomeConfig) => {
      const next = updater(metronome);
      const meterChanged =
        next.beatsPerBar !== metronome.beatsPerBar ||
        next.beatUnit !== metronome.beatUnit;
      const subChanged = next.subdivision !== metronome.subdivision;

      let resolvedSub = next.subdivision;
      if (meterChanged && !subChanged) {
        resolvedSub = resolveDefaultSubdivisionForMeter(
          next.beatsPerBar,
          next.beatUnit,
          next.subdivision
        );
      }

      const finalMetronome: MetronomeConfig = {
        ...next,
        subdivision: resolvedSub,
        beatAccents:
          meterChanged &&
          next.beatAccents.length !== next.beatsPerBar
            ? buildDefaultAccents(next.beatsPerBar, next.beatUnit)
            : next.beatAccents,
      };
      setMetronome(finalMetronome);

      if (meterChanged) {
        setBacking((prev) => ({
          ...prev,
          sections: rescaleSectionsToMeter(
            prev.sections,
            metronome.beatsPerBar,
            finalMetronome.beatsPerBar
          ),
        }));
      }

      if (meterChanged || subChanged) {
        const stepsPerBeat = getStepsPerBeatForSubdivision(resolvedSub);
        const nextBars: 1 | 2 =
          finalMetronome.beatsPerBar * stepsPerBeat * barMultiplier > 64
            ? 1
            : barMultiplier;
        const nextGridLen = Math.min(
          64,
          finalMetronome.beatsPerBar * stepsPerBeat * nextBars
        );
        setBarMultiplier(nextBars);
        setStepCount(nextGridLen);
        setActivePresetId(null);

        if (meterChanged) {
          const matchingDrum = PRESET_STYLES.find(
            (p) =>
              p.beatsPerBar === finalMetronome.beatsPerBar &&
              p.beatUnit === finalMetronome.beatUnit
          );
          if (matchingDrum) {
            const matchSpb = getStepsPerBeatForSubdivision(matchingDrum.subdivision);
            const matchBars: 1 | 2 =
              matchingDrum.stepCount > finalMetronome.beatsPerBar * matchSpb ? 2 : 1;
            setBarMultiplier(matchBars);
            setStepCount(matchingDrum.stepCount);
            setMetronome((curr) => ({
              ...curr,
              subdivision: matchingDrum.subdivision,
            }));
            setTracks(buildTracksFromPreset(matchingDrum));
            setActivePresetId(matchingDrum.id);
          } else {
            setTracks(
              buildMeterDefaultTracks(
                finalMetronome.beatsPerBar,
                finalMetronome.beatUnit,
                stepsPerBeat,
                nextGridLen
              )
            );
          }
        } else {
          setTracks((currTracks) =>
            currTracks.map((t) => ({
              ...t,
              trackSteps: nextGridLen,
            }))
          );
        }
        setClockResetKey((k) => k + 1);
      }
    },
    [metronome, barMultiplier]
  );

  const handleSelectPreset = useCallback(
    (preset: PresetStyle) => {
      const spb = getStepsPerBeatForSubdivision(preset.subdivision);
      const presetBars: 1 | 2 =
        preset.stepCount > preset.beatsPerBar * spb ? 2 : 1;
      const meterChanged =
        preset.beatsPerBar !== metronome.beatsPerBar ||
        preset.beatUnit !== metronome.beatUnit;

      audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(preset.kit);
      setBpm(preset.bpm);
      setTrainer((prev) =>
        prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
      );
      setDrumKit(preset.kit);
      setBarMultiplier(presetBars);
      setStepCount(preset.stepCount);
      setSwing(preset.swing);
      setSwingDivision(
        preset.swingDivision ?? (preset.subdivision === '1/8' ? '1/8' : '1/16')
      );
      setHumanize(preset.humanize ?? 25);
      if (typeof preset.dynamicVariation === 'number') {
        setDynamicVariation(preset.dynamicVariation);
      }
      if (typeof preset.rhythmVariation === 'number') {
        setRhythmVariation(preset.rhythmVariation);
      }
      setRoomLevel(preset.roomLevel ?? 35);
      setTracks(buildTracksFromPreset(preset));
      setDrumEnabled(true);
      setActivePresetId(preset.id);
      setActiveBackingPresetId(null);
      setActiveStyleId(null);
      if (meterChanged && preset.beatsPerBar !== metronome.beatsPerBar) {
        setBacking((prev) => ({
          ...prev,
          sections: rescaleSectionsToMeter(
            prev.sections,
            metronome.beatsPerBar,
            preset.beatsPerBar
          ),
        }));
      }
      setMetronome((prev) => ({
        ...prev,
        beatsPerBar: preset.beatsPerBar,
        beatUnit: preset.beatUnit,
        subdivision: preset.subdivision,
        beatAccents: buildDefaultAccents(preset.beatsPerBar, preset.beatUnit),
      }));
      setClockResetKey((k) => k + 1);
    },
    [metronome.beatUnit, metronome.beatsPerBar]
  );

  /**
   * Band-in-a-Box STYLE ONLY change:
   * Updates drums, groove, bass/chord instruments & comping style while preserving the loaded song's
   * chord sheet, transpose, section loop, and mixer volumes/mutes. Adapts meter & rescales chords
   * unless a loaded notation score locks the bar signature (in which case drums stay meter-locked).
   */
  const handleApplyBandStyleOnly = useCallback(
    (bp: BackingPreset) => {
      const drumPreset =
        PRESET_STYLES.find((p) => p.id === bp.drumPresetId) ?? PRESET_STYLES[0];
      const currentBeats = metronome.beatsPerBar;
      const currentUnit = metronome.beatUnit;
      const styleBeats = bp.beatsPerBarOverride ?? drumPreset.beatsPerBar;
      const styleUnit = bp.beatUnitOverride ?? drumPreset.beatUnit;

      const meterLockedByScore = Boolean(activeNotationScore);
      const targetBeats = meterLockedByScore ? currentBeats : styleBeats;
      const targetUnit = meterLockedByScore ? currentUnit : styleUnit;
      const meterChanged = targetBeats !== currentBeats || targetUnit !== currentUnit;

      const drumPlan = resolveDrumTracksForMeter(
        drumPreset,
        targetBeats,
        targetUnit,
        metronome.subdivision,
        barMultiplier
      );

      audioEngine.ensureContext();
      bandEngine.silenceAll();
      setMidiDirectMode(false);
      audioEngine.prewarmDrumKit(drumPreset.kit);
      void bandEngine.prewarmInstrument(bp.backing.bassInstrument);
      if (bp.backing.chordEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.chordInstrument);
      }
      if (bp.backing.guitarEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.guitarInstrument);
      }

      if (meterChanged && targetUnit !== currentUnit) {
        setBpm((prev) =>
          targetUnit === 8
            ? Math.max(108, Math.min(240, Math.round(prev * 1.75)))
            : Math.max(58, Math.min(180, Math.round(prev / 1.75)))
        );
      }

      setDrumKit(drumPreset.kit);
      setBarMultiplier(drumPlan.barMultiplier);
      setStepCount(drumPlan.stepCount);
      setSwing(
        targetUnit === 8 && targetBeats % 3 === 0
          ? 0
          : bp.swingOverride ?? drumPlan.swing
      );
      setSwingDivision(drumPlan.swingDivision);
      setHumanize(bp.humanizeOverride ?? drumPreset.humanize ?? 42);
      setDynamicVariation(bp.dynamicVariationOverride ?? drumPreset.dynamicVariation ?? 42);
      setRhythmVariation(bp.rhythmVariationOverride ?? drumPreset.rhythmVariation ?? 34);
      setRoomLevel(drumPreset.roomLevel ?? 35);
      if (typeof bp.bandReverbOverride === 'number') {
        setBandReverbLevel(bp.bandReverbOverride);
      }
      setTracks(drumPlan.tracks);
      setActivePresetId(drumPlan.presetId);
      setActiveStyleId(bp.id);

      setBacking((prev) => ({
        ...prev,
        enabled: true,
        sections:
          meterChanged && targetBeats !== currentBeats
            ? rescaleSectionsToMeter(prev.sections, currentBeats, targetBeats)
            : prev.sections,
        bassInstrument: bp.backing.bassInstrument,
        bassStyle: bp.backing.bassStyle,
        chordEnabled: bp.backing.chordEnabled,
        chordInstrument: bp.backing.chordInstrument,
        compingStyle: bp.backing.compingStyle,
        chordVoicingRegister: bp.backing.chordVoicingRegister,
        guitarEnabled: bp.backing.guitarEnabled,
        guitarInstrument: bp.backing.guitarInstrument,
        guitarStyle: bp.backing.guitarStyle,
        guitarVoicingRegister: bp.backing.guitarVoicingRegister,
      }));

      setMetronome((prev) => ({
        ...prev,
        beatsPerBar: targetBeats,
        beatUnit: targetUnit,
        subdivision: drumPlan.subdivision,
        beatAccents: meterChanged
          ? buildDefaultAccents(targetBeats, targetUnit)
          : prev.beatAccents,
      }));
      setClockResetKey((k) => k + 1);
    },
    [
      activeNotationScore,
      barMultiplier,
      metronome.beatUnit,
      metronome.beatsPerBar,
      metronome.subdivision,
    ]
  );

  const applyBackingPresetWithMeter = useCallback(
    (
      bp: BackingPreset,
      meterOverride?: { beatsPerBar: number; beatUnit: 4 | 8 },
      preserveMixer = false
    ) => {
      const drumPreset =
        PRESET_STYLES.find((p) => p.id === bp.drumPresetId) ?? PRESET_STYLES[0];
      const resolvedBeats =
        meterOverride?.beatsPerBar ?? bp.beatsPerBarOverride ?? drumPreset.beatsPerBar;
      const resolvedUnit =
        meterOverride?.beatUnit ?? bp.beatUnitOverride ?? drumPreset.beatUnit;

      const drumPlan = resolveDrumTracksForMeter(
        drumPreset,
        resolvedBeats,
        resolvedUnit,
        drumPreset.subdivision,
        2
      );

      audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(drumPreset.kit);
      if (bp.backing.bassEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.bassInstrument);
      }
      if (bp.backing.chordEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.chordInstrument);
      }
      if (bp.backing.guitarEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.guitarInstrument);
      }

      setSongTitle(bp.name);
      setSongSubtitle(bp.genre);
      setBpm(bp.bpmOverride ?? drumPreset.bpm);
      setTrainer((prev) =>
        prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
      );
      setDrumKit(drumPreset.kit);
      setBarMultiplier(drumPlan.barMultiplier);
      setStepCount(drumPlan.stepCount);
      setSwing(
        resolvedUnit === 8 && resolvedBeats % 3 === 0
          ? 0
          : bp.swingOverride ?? drumPlan.swing
      );
      setSwingDivision(drumPlan.swingDivision);
      setHumanize(bp.humanizeOverride ?? drumPreset.humanize ?? 42);
      setDynamicVariation(bp.dynamicVariationOverride ?? drumPreset.dynamicVariation ?? 42);
      setRhythmVariation(bp.rhythmVariationOverride ?? drumPreset.rhythmVariation ?? 34);
      setRoomLevel(drumPreset.roomLevel ?? 35);
      if (typeof bp.bandReverbOverride === 'number') {
        setBandReverbLevel(bp.bandReverbOverride);
      }
      setTracks(drumPlan.tracks);
      setDrumEnabled(true);
      setActivePresetId(drumPlan.presetId);

      const cloned = cloneBackingConfig(bp.backing);
      setBacking((prev) =>
        preserveMixer
          ? {
              ...cloned,
              bassEnabled: prev.bassEnabled,
              bassVolume: prev.bassVolume,
              bassMuted: prev.bassMuted,
              bassSolo: prev.bassSolo,
              chordEnabled: prev.chordEnabled,
              chordVolume: prev.chordVolume,
              chordMuted: prev.chordMuted,
              chordSolo: prev.chordSolo,
              guitarEnabled: prev.guitarEnabled,
              guitarVolume: prev.guitarVolume,
              guitarMuted: prev.guitarMuted,
              guitarSolo: prev.guitarSolo,
            }
          : cloned
      );

      const isFactoryPreset = BACKING_PRESETS.some((p) => p.id === bp.id);
      setActiveBackingPresetId(isFactoryPreset ? bp.id : null);
      setActiveStyleId(isFactoryPreset ? bp.id : null);
      setMetronome((prev) => ({
        ...prev,
        beatsPerBar: resolvedBeats,
        beatUnit: resolvedUnit,
        subdivision: drumPlan.subdivision,
        beatAccents: buildDefaultAccents(resolvedBeats, resolvedUnit),
      }));
      notationFetchSeqRef.current += 1;
      setLoadingNotationScore(false);
      setActiveNotationScore(null);
      setClockResetKey((k) => k + 1);
    },
    []
  );

  const handleSelectBackingPreset = useCallback(
    (bp: BackingPreset) => {
      applyBackingPresetWithMeter(bp, undefined, false);
    },
    [applyBackingPresetWithMeter]
  );

  const handleSelectRealBookStandard = useCallback(
    (
      bp: BackingPreset,
      meter: { beatsPerBar: number; beatUnit: 4 | 8 },
      options: {
        keepCurrentStyle: boolean;
        matchedEwldEntry?: OpenEwldCatalogEntry;
        openNotation?: boolean;
      }
    ) => {
      if (options.keepCurrentStyle) {
        // Load ONLY the song (chords, sections, title, meter) and KEEP current band style, instruments & BPM
        const cloned = cloneBackingConfig(bp.backing);
        const meterChanged =
          meter.beatsPerBar !== metronome.beatsPerBar ||
          meter.beatUnit !== metronome.beatUnit;

        setSongTitle(bp.name);
        setSongSubtitle(bp.genre);
        setActiveBackingPresetId(null);
        setBacking((prev) => ({
          ...prev,
          enabled: true,
          transposeSemitones: 0,
          loopSectionId: null,
          sections: cloned.sections,
        }));

        if (meterChanged) {
          const curPreset =
            PRESET_STYLES.find((p) => p.id === activePresetId) ??
            PRESET_STYLES.find((p) => p.kit === drumKit) ??
            PRESET_STYLES[0];
          const drumPlan = resolveDrumTracksForMeter(
            curPreset,
            meter.beatsPerBar,
            meter.beatUnit,
            metronome.subdivision,
            barMultiplier
          );
          setBarMultiplier(drumPlan.barMultiplier);
          setStepCount(drumPlan.stepCount);
          setTracks(drumPlan.tracks);
          setActivePresetId(drumPlan.presetId);
          if (meter.beatUnit === 8 && meter.beatsPerBar % 3 === 0) {
            setSwing(0);
          }
          setMetronome((prev) => ({
            ...prev,
            beatsPerBar: meter.beatsPerBar,
            beatUnit: meter.beatUnit,
            subdivision: drumPlan.subdivision,
            beatAccents: buildDefaultAccents(meter.beatsPerBar, meter.beatUnit),
          }));
        }
        setClockResetKey((k) => k + 1);
      } else {
        // Adopt standard's suggested style while preserving user mixer volumes/mutes
        applyBackingPresetWithMeter(bp, meter, true);
      }

      // Synchronize or clear melody score so a previous song/demo never lingers
      const seq = ++notationFetchSeqRef.current;
      if (options.matchedEwldEntry) {
        const entry = options.matchedEwldEntry;
        setActiveNotationScore(null);
        setLoadingNotationScore(true);
        if (options.openNotation) {
          setNotationViewMode((curr) => (curr === 'chords' ? 'split' : curr));
        }
        import('./audio/musicXmlLoader')
          .then(({ fetchOpenEwldScore }) => fetchOpenEwldScore(entry))
          .then((parsed) => {
            if (seq !== notationFetchSeqRef.current) return;
            setActiveNotationScore(parsed);
            setLoadingNotationScore(false);
            // Lock backing chords & meter to the MusicXML score when chords are present and notation was opened
            if (options.openNotation && parsed.hasChords && parsed.sections.length > 0) {
              setBacking((prev) => ({
                ...prev,
                enabled: true,
                transposeSemitones: 0,
                loopSectionId: null,
                sections: parsed.sections.map((sec) => ({
                  ...sec,
                  chords: sec.chords.map((c) => ({ ...c })),
                })),
              }));
              setClockResetKey((k) => k + 1);
            }
          })
          .catch(() => {
            if (seq !== notationFetchSeqRef.current) return;
            setLoadingNotationScore(false);
          });
      } else {
        setLoadingNotationScore(false);
        setActiveNotationScore(null);
      }

      setMobileTab('basi');
    },
    [
      activePresetId,
      applyBackingPresetWithMeter,
      barMultiplier,
      drumKit,
      metronome.beatUnit,
      metronome.beatsPerBar,
      metronome.subdivision,
    ]
  );

  const handleChangeBacking = useCallback(
    (updater: (prev: BackingTrackConfig) => BackingTrackConfig) => {
      setActiveBackingPresetId(null);
      setBacking(updater);
    },
    []
  );

  const handleChangeBarMultiplier = useCallback(
    (nextBars: 1 | 2) => {
      const stepsPerBeat = getStepsPerBeatForSubdivision(metronome.subdivision);
      const singleBarLen = metronome.beatsPerBar * stepsPerBeat;
      const nextCount = Math.min(64, singleBarLen * nextBars);
      setBarMultiplier(nextBars);
      setStepCount(nextCount);
      setActivePresetId(null);
      setTracks((prev) =>
        prev.map((t) => {
          const nextSteps = [...t.steps];
          if (nextSteps.length < 64) {
            while (nextSteps.length < 64) nextSteps.push(0);
          }
          if (nextBars === 2 && singleBarLen <= 32) {
            const bar2Empty = nextSteps
              .slice(singleBarLen, singleBarLen * 2)
              .every((v) => v === 0);
            if (bar2Empty) {
              for (let i = 0; i < singleBarLen; i++) {
                nextSteps[singleBarLen + i] = nextSteps[i] ?? 0;
              }
            }
          }
          return {
            ...t,
            steps: nextSteps,
            trackSteps: nextCount,
          };
        })
      );
    },
    [metronome.beatsPerBar, metronome.subdivision]
  );

  const handleSavePattern = useCallback(
    (name: string) => {
      const entry: SavedUserPattern = {
        id: `pat-${Date.now()}`,
        name,
        createdAt: Date.now(),
        bpm,
        swing,
        swingDivision,
        humanize,
        dynamicVariation,
        rhythmVariation,
        roomLevel,
        bandReverbLevel,
        multibandMode,
        stepCount,
        kit: drumKit,
        beatsPerBar: metronome.beatsPerBar,
        beatUnit: metronome.beatUnit,
        subdivision: metronome.subdivision,
        tracks: tracks.map((t) => ({ ...t, steps: [...t.steps] })),
        backing: cloneBackingConfig(backing),
      };
      setSavedPatterns((prev) => [entry, ...prev]);
    },
    [
      bpm,
      swing,
      swingDivision,
      humanize,
      dynamicVariation,
      rhythmVariation,
      roomLevel,
      bandReverbLevel,
      multibandMode,
      stepCount,
      drumKit,
      metronome.beatsPerBar,
      metronome.beatUnit,
      metronome.subdivision,
      tracks,
      backing,
    ]
  );

  const handleLoadSaved = useCallback(
    (saved: SavedUserPattern) => {
      const resolvedSub = saved.subdivision ?? metronome.subdivision;
      const spb = getStepsPerBeatForSubdivision(resolvedSub);
      audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(saved.kit);
      setSongTitle(saved.name);
      setSongSubtitle('Base salvata nel browser');
      setBpm(saved.bpm);
      setTrainer((prev) =>
        prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
      );
      setSwing(saved.swing);
      if (saved.swingDivision) setSwingDivision(saved.swingDivision);
      if (typeof saved.humanize === 'number') setHumanize(saved.humanize);
      if (typeof saved.dynamicVariation === 'number') {
        setDynamicVariation(saved.dynamicVariation);
      }
      if (typeof saved.rhythmVariation === 'number') {
        setRhythmVariation(saved.rhythmVariation);
      }
      if (typeof saved.roomLevel === 'number') setRoomLevel(saved.roomLevel);
      if (typeof saved.bandReverbLevel === 'number') {
        setBandReverbLevel(saved.bandReverbLevel);
      }
      if (saved.multibandMode) {
        setMultibandMode(saved.multibandMode);
      }
      setStepCount(saved.stepCount);
      setDrumKit(saved.kit);
      setTracks(
        saved.tracks.map((t) => ({
          ...t,
          steps: t.steps
            .slice(0, 64)
            .concat(new Array(64).fill(0))
            .slice(0, 64) as DrumTrack['steps'],
        }))
      );
      if (saved.backing) {
        const normalized = normalizeBackingConfig(saved.backing);
        setBacking(normalized);
        if (normalized.enabled) {
          if (normalized.bassEnabled) {
            void bandEngine.prewarmInstrument(normalized.bassInstrument);
          }
          if (normalized.chordEnabled) {
            void bandEngine.prewarmInstrument(normalized.chordInstrument);
          }
          if (normalized.guitarEnabled) {
            void bandEngine.prewarmInstrument(normalized.guitarInstrument);
          }
        }
      }
      setDrumEnabled(true);
      setActivePresetId(null);
      setActiveBackingPresetId(null);
      setActiveStyleId(null);
      setBarMultiplier(saved.stepCount > saved.beatsPerBar * spb ? 2 : 1);
      setMetronome((prev) => ({
        ...prev,
        beatsPerBar: saved.beatsPerBar,
        beatUnit: saved.beatUnit,
        subdivision: resolvedSub,
        beatAccents: buildDefaultAccents(saved.beatsPerBar, saved.beatUnit),
      }));
      notationFetchSeqRef.current += 1;
      setLoadingNotationScore(false);
      setActiveNotationScore(null);
      setClockResetKey((k) => k + 1);
    },
    [metronome.subdivision]
  );

  const handleDeleteSaved = useCallback((id: string) => {
    setSavedPatterns((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleExportCurrent = useCallback(() => {
    const payload: SavedUserPattern = {
      id: `export-${Date.now()}`,
      name: songTitle || 'KRONO Base',
      createdAt: Date.now(),
      bpm,
      swing,
      swingDivision,
      humanize,
      dynamicVariation,
      rhythmVariation,
      roomLevel,
      bandReverbLevel,
      multibandMode,
      stepCount,
      kit: drumKit,
      beatsPerBar: metronome.beatsPerBar,
      beatUnit: metronome.beatUnit,
      subdivision: metronome.subdivision,
      tracks,
      backing: cloneBackingConfig(backing),
    };
    return JSON.stringify(payload, null, 2);
  }, [
    songTitle,
    bpm,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    roomLevel,
    bandReverbLevel,
    multibandMode,
    stepCount,
    drumKit,
    metronome.beatsPerBar,
    metronome.beatUnit,
    metronome.subdivision,
    tracks,
    backing,
  ]);

  const handleImportJson = useCallback(
    (raw: string): boolean => {
      try {
        const parsed = JSON.parse(raw) as Partial<SavedUserPattern>;
        if (!parsed || !Array.isArray(parsed.tracks)) return false;

        const nextStepCount =
          typeof parsed.stepCount === 'number'
            ? Math.max(4, Math.min(64, parsed.stepCount))
            : 16;

        const base = createEmptyTracks(nextStepCount);
        const merged = base.map((def) => {
          const match = parsed.tracks?.find((t) => t.id === def.id);
          if (!match) return def;
          return {
            ...def,
            volume: typeof match.volume === 'number' ? match.volume : def.volume,
            muted: Boolean(match.muted),
            solo: Boolean(match.solo),
            trackSteps:
              typeof match.trackSteps === 'number'
                ? Math.max(3, Math.min(64, match.trackSteps))
                : nextStepCount,
            steps: Array.isArray(match.steps)
              ? (match.steps
                  .slice(0, 64)
                  .concat(new Array(64).fill(0))
                  .slice(0, 64) as DrumTrack['steps'])
              : def.steps,
          };
        });

        const nextBeats =
          typeof parsed.beatsPerBar === 'number'
            ? Math.max(1, Math.min(16, parsed.beatsPerBar))
            : metronome.beatsPerBar;
        const nextUnit: 4 | 8 | 16 =
          parsed.beatUnit === 4 || parsed.beatUnit === 8 || parsed.beatUnit === 16
            ? parsed.beatUnit
            : metronome.beatUnit;
        const nextSub = parsed.subdivision ?? metronome.subdivision;
        const spb = getStepsPerBeatForSubdivision(nextSub);

        if (parsed.name) {
          setSongTitle(parsed.name);
          setSongSubtitle('Importata da JSON');
        }
        if (typeof parsed.bpm === 'number') {
          setBpm(Math.max(20, Math.min(360, parsed.bpm)));
        }
        setTrainer((prev) =>
          prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
        );
        if (typeof parsed.swing === 'number') {
          setSwing(Math.max(0, Math.min(75, parsed.swing)));
        }
        if (parsed.swingDivision === '1/8' || parsed.swingDivision === '1/16') {
          setSwingDivision(parsed.swingDivision);
        }
        if (typeof parsed.humanize === 'number') {
          setHumanize(Math.max(0, Math.min(100, parsed.humanize)));
        }
        if (typeof parsed.dynamicVariation === 'number') {
          setDynamicVariation(Math.max(0, Math.min(100, parsed.dynamicVariation)));
        }
        if (typeof parsed.rhythmVariation === 'number') {
          setRhythmVariation(Math.max(0, Math.min(100, parsed.rhythmVariation)));
        }
        if (typeof parsed.roomLevel === 'number') {
          setRoomLevel(Math.max(0, Math.min(100, parsed.roomLevel)));
        }
        if (typeof parsed.bandReverbLevel === 'number') {
          setBandReverbLevel(Math.max(0, Math.min(100, parsed.bandReverbLevel)));
        }
        if (parsed.multibandMode) {
          setMultibandMode(parsed.multibandMode);
        }
        setStepCount(nextStepCount);
        setBarMultiplier(nextStepCount > nextBeats * spb ? 2 : 1);
        if (parsed.kit) {
          setDrumKit(parsed.kit);
        }
        setMetronome((prev) => ({
          ...prev,
          beatsPerBar: nextBeats,
          beatUnit: nextUnit,
          subdivision: nextSub,
          beatAccents: buildDefaultAccents(nextBeats, nextUnit),
        }));
        setTracks(merged);
        if (parsed.backing && Array.isArray(parsed.backing.sections) && parsed.backing.sections.length > 0) {
          const normalized = normalizeBackingConfig(parsed.backing);
          setBacking(normalized);
        }
        setDrumEnabled(true);
        setActivePresetId(null);
        setActiveBackingPresetId(null);
        setActiveStyleId(null);
        notationFetchSeqRef.current += 1;
        setLoadingNotationScore(false);
        setActiveNotationScore(null);
        setClockResetKey((k) => k + 1);
        return true;
      } catch {
        return false;
      }
    },
    [metronome.beatsPerBar, metronome.beatUnit, metronome.subdivision]
  );

  const handleStopPlayback = useCallback(() => {
    if (isPlaying) {
      togglePlay();
    }
  }, [isPlaying, togglePlay]);

  const handleNewSong = useCallback(() => {
    const stamp = Date.now();
    const beats = metronome.beatsPerBar;
    setSongTitle('Nuovo Brano');
    setSongSubtitle('Foglio accordi personalizzato');
    setActiveBackingPresetId(null);
    setBacking((prev) => ({
      ...prev,
      enabled: true,
      transposeSemitones: 0,
      loopSectionId: null,
      sections: [
        {
          id: `sec-${stamp}-a`,
          name: 'Sezione A',
          repeats: 1,
          chords: [
            { id: `ch-${stamp}-1`, symbol: 'Cmaj7', beats },
            { id: `ch-${stamp}-2`, symbol: 'Am7', beats },
            { id: `ch-${stamp}-3`, symbol: 'Dm7', beats },
            { id: `ch-${stamp}-4`, symbol: 'G7', beats },
            { id: `ch-${stamp}-5`, symbol: 'Cmaj7', beats },
            { id: `ch-${stamp}-6`, symbol: 'Fmaj7', beats },
            { id: `ch-${stamp}-7`, symbol: 'Dm7', beats },
            { id: `ch-${stamp}-8`, symbol: 'G7', beats },
          ],
        },
      ],
    }));
    notationFetchSeqRef.current += 1;
    setLoadingNotationScore(false);
    setActiveNotationScore(null);
    setClockResetKey((k) => k + 1);
  }, [metronome.beatsPerBar]);

  const handleExportJsonFile = useCallback(() => {
    const raw = handleExportCurrent();
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const slug = (songTitle || 'krono-base')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'krono-base'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [handleExportCurrent, songTitle]);

  const handleToggleCountIn = useCallback(() => {
    setCountInEnabled((v) => !v);
  }, []);

  const handleToggleAccompaniment = useCallback(() => {
    setAccompanimentEnabled((prev) => {
      if (prev) {
        bandEngine.silenceAll();
      }
      return !prev;
    });
  }, []);

  const handleToggleDrumEnabled = useCallback(() => {
    setDrumEnabled((v) => !v);
  }, []);

  const handleToggleMidiDirectMode = useCallback(() => {
    if (!hasMidiDirectTimeline) return;
    bandEngine.silenceAll();
    setMidiDirectMode((prev) => !prev);
  }, [hasMidiDirectTimeline]);

  const handleOpenRealBook = useCallback(() => {
    setRealBookOpen(true);
  }, []);

  const handleCloseRealBook = useCallback(() => {
    setRealBookOpen(false);
  }, []);

  const handleOpenEwldBrowser = useCallback(() => {
    setEwldModalOpen(true);
  }, []);

  const handleCloseEwldBrowser = useCallback(() => {
    setEwldModalOpen(false);
  }, []);

  const alignMeterAndStyleForScore = useCallback(
    (score: ParsedMusicXmlScore, rescaleExistingChords: boolean) => {
      const timeSigChanged =
        score.beatsPerBar !== metronome.beatsPerBar ||
        score.beatUnit !== metronome.beatUnit;

      let resolvedSub = metronome.subdivision;
      let spb = getStepsPerBeatForSubdivision(resolvedSub);
      if (score.beatsPerBar * spb > 64 || (timeSigChanged && score.beatUnit === 8)) {
        resolvedSub = resolveDefaultSubdivisionForMeter(
          score.beatsPerBar,
          score.beatUnit,
          metronome.subdivision
        );
        spb = getStepsPerBeatForSubdivision(resolvedSub);
      }

      const currentStyle = BACKING_PRESETS.find((p) => p.id === activeStyleId);
      const needsStyleSwitch =
        timeSigChanged || !isStyleCompatibleWithMeter(currentStyle, score.beatsPerBar, score.beatUnit);
      const matchedBandStyle = needsStyleSwitch
        ? findBestBandStyleForMeter(
            score.beatsPerBar,
            score.beatUnit,
            `${score.title} ${score.sourceLabel}`
          )
        : undefined;

      if (matchedBandStyle) {
        const drumPreset =
          PRESET_STYLES.find((p) => p.id === matchedBandStyle.drumPresetId) ??
          PRESET_STYLES[0];
        const drumPlan = resolveDrumTracksForMeter(
          drumPreset,
          score.beatsPerBar,
          score.beatUnit,
          drumPreset.subdivision,
          barMultiplier
        );

        audioEngine.prewarmDrumKit(drumPreset.kit);
        void bandEngine.prewarmInstrument(matchedBandStyle.backing.bassInstrument);
        if (matchedBandStyle.backing.chordEnabled) {
          void bandEngine.prewarmInstrument(matchedBandStyle.backing.chordInstrument);
        }
        if (matchedBandStyle.backing.guitarEnabled) {
          void bandEngine.prewarmInstrument(matchedBandStyle.backing.guitarInstrument);
        }

        setDrumKit(drumPreset.kit);
        setBarMultiplier(drumPlan.barMultiplier);
        setStepCount(drumPlan.stepCount);
        setSwing(
          score.beatUnit === 8 && score.beatsPerBar % 3 === 0
            ? 0
            : matchedBandStyle.swingOverride ?? drumPlan.swing
        );
        setSwingDivision(drumPlan.swingDivision);
        setTracks(drumPlan.tracks);
        setActivePresetId(drumPlan.presetId);
        setActiveStyleId(matchedBandStyle.id);

        setBacking((prev) => ({
          ...prev,
          sections: rescaleExistingChords
            ? rescaleSectionsToMeter(prev.sections, metronome.beatsPerBar, score.beatsPerBar)
            : prev.sections,
          bassInstrument: matchedBandStyle.backing.bassInstrument,
          bassStyle: matchedBandStyle.backing.bassStyle,
          chordInstrument: matchedBandStyle.backing.chordInstrument,
          compingStyle: matchedBandStyle.backing.compingStyle,
          chordVoicingRegister: matchedBandStyle.backing.chordVoicingRegister,
          guitarInstrument: matchedBandStyle.backing.guitarInstrument,
          guitarStyle: matchedBandStyle.backing.guitarStyle,
          guitarVoicingRegister: matchedBandStyle.backing.guitarVoicingRegister,
        }));

        setMetronome((prev) => ({
          ...prev,
          beatsPerBar: score.beatsPerBar,
          beatUnit: score.beatUnit,
          subdivision: drumPlan.subdivision,
          beatAccents: buildDefaultAccents(score.beatsPerBar, score.beatUnit),
        }));
      } else if (timeSigChanged || resolvedSub !== metronome.subdivision) {
        const matchingDrum = PRESET_STYLES.find(
          (p) =>
            p.beatsPerBar === score.beatsPerBar && p.beatUnit === score.beatUnit
        );
        if (matchingDrum) {
          const matchSpb = getStepsPerBeatForSubdivision(matchingDrum.subdivision);
          const nextBars: 1 | 2 =
            matchingDrum.stepCount > score.beatsPerBar * matchSpb ? 2 : 1;
          setDrumKit(matchingDrum.kit);
          setBarMultiplier(nextBars);
          setStepCount(matchingDrum.stepCount);
          setSwing(matchingDrum.swing);
          setTracks(buildTracksFromPreset(matchingDrum));
          setActivePresetId(matchingDrum.id);
          resolvedSub = matchingDrum.subdivision;
        } else {
          const nextBars: 1 | 2 =
            score.beatsPerBar * spb * barMultiplier > 64 ? 1 : barMultiplier;
          const nextGridLen = Math.min(64, score.beatsPerBar * spb * nextBars);
          setBarMultiplier(nextBars);
          setStepCount(nextGridLen);
          setTracks(
            buildMeterDefaultTracks(
              score.beatsPerBar,
              score.beatUnit,
              spb,
              nextGridLen
            )
          );
          setActivePresetId(null);
        }
        if (timeSigChanged) {
          setActiveStyleId(null);
          if (rescaleExistingChords) {
            setBacking((prev) => ({
              ...prev,
              sections: rescaleSectionsToMeter(
                prev.sections,
                metronome.beatsPerBar,
                score.beatsPerBar
              ),
            }));
          }
        }
        setMetronome((prev) => ({
          ...prev,
          beatsPerBar: score.beatsPerBar,
          beatUnit: score.beatUnit,
          subdivision: resolvedSub,
          beatAccents: buildDefaultAccents(score.beatsPerBar, score.beatUnit),
        }));
      }
    },
    [
      activeStyleId,
      barMultiplier,
      metronome.beatUnit,
      metronome.beatsPerBar,
      metronome.subdivision,
    ]
  );

  const handleSyncScoreChords = useCallback(
    (score: ParsedMusicXmlScore) => {
      setSongTitle(score.title);
      setSongSubtitle(`${score.composer} · ${score.sourceLabel}`);
      setActiveBackingPresetId(null);

      if (typeof score.bpm === 'number') {
        setBpm(score.bpm);
        setTrainer((prev) =>
          prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
        );
      }

      setBacking((prev) => ({
        ...prev,
        enabled: true,
        transposeSemitones: 0,
        loopSectionId: null,
        sections: score.sections.map((sec) => ({
          ...sec,
          chords: sec.chords.map((c) => ({ ...c })),
        })),
      }));

      alignMeterAndStyleForScore(score, false);
      setClockResetKey((k) => k + 1);
    },
    [alignMeterAndStyleForScore]
  );

  const handleLoadNotationScore = useCallback(
    (score: ParsedMusicXmlScore, applyChords: boolean) => {
      notationFetchSeqRef.current += 1;
      setLoadingNotationScore(false);
      setActiveNotationScore(score);
      if (applyChords) {
        handleSyncScoreChords(score);
      } else {
        // Keep backing chords when requested, while aligning title, BPM, meter, and chord bar lengths so cursor, melody & band stay 100% synced.
        setSongTitle(score.title);
        setSongSubtitle(`${score.composer} · ${score.sourceLabel}`);
        if (typeof score.bpm === 'number') {
          setBpm(score.bpm);
          setTrainer((prev) =>
            prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
          );
        }
        alignMeterAndStyleForScore(score, true);
        setClockResetKey((k) => k + 1);
      }
    },
    [alignMeterAndStyleForScore, handleSyncScoreChords]
  );

  const handleSelectEwldScore = useCallback(
    (score: ParsedMusicXmlScore, options: { applyChordsToBacking: boolean }) => {
      handleLoadNotationScore(score, options.applyChordsToBacking);
      setNotationViewMode((curr) => (curr === 'chords' ? 'split' : curr));
      setMobileTab('basi');
    },
    [handleLoadNotationScore]
  );

  const handleCloseRealTracks = useCallback(() => {
    toggleDrawer('realtracks');
  }, [toggleDrawer]);

  const handleOpenShareModal = useCallback(() => {
    setShareModalOpen(true);
  }, []);

  const handleCloseShareModal = useCallback(() => {
    setShareModalOpen(false);
  }, []);

  const handleDismissAssignmentNote = useCallback(() => {
    setAssignmentNote(null);
  }, []);

  // Hydrate direct shared score links (e.g. teacher assigning homework via ?src=ewld&path=...&bpm=105&read=2&note=...)
  const shareInitDoneRef = useRef(false);
  useEffect(() => {
    if (shareInitDoneRef.current) return;
    shareInitDoneRef.current = true;

    const parsedLink = parseScoreShareUrl(
      window.location.search,
      window.location.hash
    );
    if (!parsedLink) return;

    setNotationViewMode(parsedLink.viewMode);
    setMobileTab('basi');
    setLoadingNotationScore(true);

    if (parsedLink.readingOffset !== undefined) {
      setReadingOffset(parsedLink.readingOffset);
    }
    if (parsedLink.assignmentNote) {
      setAssignmentNote(parsedLink.assignmentNote);
    }
    if (
      parsedLink.melodyEnabled !== undefined ||
      parsedLink.melodyInstrument !== undefined
    ) {
      setMelodyConfig((prev) => ({
        ...prev,
        enabled: parsedLink.melodyEnabled ?? prev.enabled,
        instrument: parsedLink.melodyInstrument ?? prev.instrument,
      }));
    }

    const seq = ++notationFetchSeqRef.current;
    resolveSharedScore(parsedLink)
      .then((score) => {
        if (seq !== notationFetchSeqRef.current) return;
        setActiveNotationScore(score);
        setLoadingNotationScore(false);
        if (score.hasChords && score.sections.length > 0) {
          handleSyncScoreChords(score);
        } else {
          setSongTitle(score.title);
          setSongSubtitle(`${score.composer} · ${score.sourceLabel}`);
          if (typeof score.bpm === 'number') {
            setBpm(score.bpm);
          }
          alignMeterAndStyleForScore(score, true);
        }
        // Apply teacher's explicit BPM & transposition AFTER score sync so they override defaults
        if (typeof parsedLink.bpm === 'number') {
          setBpm(parsedLink.bpm);
        }
        if (typeof parsedLink.transposeSemitones === 'number') {
          setBacking((prev) => ({
            ...prev,
            transposeSemitones: parsedLink.transposeSemitones ?? prev.transposeSemitones,
          }));
        }
      })
      .catch(() => {
        if (seq !== notationFetchSeqRef.current) return;
        setLoadingNotationScore(false);
      });
  }, [alignMeterAndStyleForScore, handleSyncScoreChords]);

  const handleChangeTracks = useCallback(
    (updater: React.SetStateAction<DrumTrack[]>) => {
      setActivePresetId(null);
      setTracks(updater);
    },
    []
  );

  const handlePresetApplyBandStyle = useCallback(
    (bp: BackingPreset) => {
      handleApplyBandStyleOnly(bp);
      setMobileTab('basi');
    },
    [handleApplyBandStyleOnly]
  );

  const handlePresetSelectBacking = useCallback(
    (bp: BackingPreset) => {
      handleSelectBackingPreset(bp);
      setMobileTab('basi');
    },
    [handleSelectBackingPreset]
  );

  const handlePresetSelectDrum = useCallback(
    (preset: PresetStyle) => {
      handleSelectPreset(preset);
      setMobileTab('drum');
    },
    [handleSelectPreset]
  );

  const handlePresetLoadSaved = useCallback(
    (saved: SavedUserPattern) => {
      handleLoadSaved(saved);
      setMobileTab(saved.backing?.enabled ? 'basi' : 'drum');
    },
    [handleLoadSaved]
  );

  const showMetronomoDrawer = mobileTab === 'metronomo' || openDrawers.metronomo;
  const showDrumDrawer = mobileTab === 'drum' || openDrawers.drum;
  const showPresetDrawer = mobileTab === 'preset' || openDrawers.preset;

  return (
    <div className="min-h-screen bg-[#D6DAE0] text-[#181C22] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 (Classic Band-in-a-Box Studio Header) */}
      <header className="sticky top-0 z-30 h-11 md:h-12 border-b border-[#1E3A8A] bg-gradient-to-b from-[#2B63B8] to-[#1D4ED8] text-white shadow-sm">
        <div className="w-full h-full px-3 sm:px-5 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#basi"
            className="font-display text-base sm:text-lg font-extrabold tracking-[0.14em] text-white whitespace-nowrap shrink-0 hover:text-[#BAE6FD] transition-colors"
          >
            KRONO
          </a>

          {/* Zone 2: Concise single-line menu links */}
          <nav
            aria-label="Sezioni principali"
            className="hidden md:flex items-center gap-6 text-xs font-semibold text-blue-100"
          >
            <a
              href="#basi"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Foglio Accordi
            </a>
            <button
              type="button"
              onClick={() => setRealBookOpen(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ~4.000 Brani
            </button>
            <button
              type="button"
              onClick={() => openAndJumpToDrawer('realtracks', 'pro-realtracks')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              RealTracks
            </button>
            <button
              type="button"
              onClick={() => openAndJumpToDrawer('metronomo', 'pro-metronomo')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Metronomo
            </button>
            <button
              type="button"
              onClick={() => openAndJumpToDrawer('drum', 'pro-drum')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Drum Machine
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={togglePlay}
              className={`h-8 px-3.5 rounded-[3px] text-xs font-display font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPlaying
                  ? 'bg-[#DC2626] border-[#FCA5A5] text-white hover:bg-[#B91C1C]'
                  : 'bg-[#16A34A] border-[#86EFAC] text-white hover:bg-[#15803D]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop · {bpm} BPM</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play · {bpm} BPM</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Band-in-a-Box Desktop Studio Workspace */}
      <main className="flex-1 w-full px-1.5 sm:px-2.5 py-2 pb-20 md:pb-4 flex flex-col gap-2.5">
        {/* Primary View: Authentic Band-in-a-Box Workbench, Mixer, Keyboard & White Chord Sheet */}
        <div className={mobileTab === 'basi' ? 'block' : 'hidden md:block'}>
          <BackingTrackStudio
            songTitle={songTitle}
            songSubtitle={songSubtitle}
            onRenameSong={setSongTitle}
            onNewSong={handleNewSong}
            onSaveSong={handleSavePattern}
            onExportJson={handleExportJsonFile}
            onImportJsonFile={handleImportJson}
            bpm={bpm}
            onChangeBpm={setBpm}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            onStopPlayback={handleStopPlayback}
            countInEnabled={countInEnabled}
            onToggleCountIn={handleToggleCountIn}
            backing={backing}
            onChangeBacking={handleChangeBacking}
            backingPresets={BACKING_PRESETS}
            activeStyleId={activeStyleId}
            onApplyBandStyle={handleApplyBandStyleOnly}
            onOpenRealBook={handleOpenRealBook}
            beatsPerBar={metronome.beatsPerBar}
            beatUnit={metronome.beatUnit}
            live={live}
            accompanimentEnabled={accompanimentEnabled}
            onToggleAccompaniment={handleToggleAccompaniment}
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={handleToggleDrumEnabled}
            drumMasterVolume={drumMasterVolume}
            onChangeDrumMasterVolume={setDrumMasterVolume}
            metronome={metronome}
            onChangeMetronome={handleChangeMetronome}
            trainer={trainer}
            onChangeTrainer={setTrainer}
            humanize={humanize}
            onChangeHumanize={setHumanize}
            dynamicVariation={dynamicVariation}
            onChangeDynamicVariation={setDynamicVariation}
            rhythmVariation={rhythmVariation}
            onChangeRhythmVariation={setRhythmVariation}
            bandReverbLevel={bandReverbLevel}
            onChangeBandReverbLevel={setBandReverbLevel}
            multibandMode={multibandMode}
            resolvedMultibandPreset={resolvedMultibandPreset}
            onChangeMultibandMode={setMultibandMode}
            resolvedBassFx={resolvedBassFx}
            resolvedKeysFx={resolvedKeysFx}
            resolvedGuitarFx={resolvedGuitarFx}
            openDrawers={openDrawers}
            onToggleDrawer={toggleDrawer}
            notationViewMode={notationViewMode}
            onChangeNotationViewMode={setNotationViewMode}
            activeNotationScore={activeNotationScore}
            loadingNotationScore={loadingNotationScore}
            onLoadNotationScore={handleLoadNotationScore}
            onSyncScoreChords={handleSyncScoreChords}
            onOpenEwldBrowser={handleOpenEwldBrowser}
            onOpenShareModal={handleOpenShareModal}
            readingOffset={readingOffset}
            onChangeReadingOffset={setReadingOffset}
            assignmentNote={assignmentNote}
            onDismissAssignmentNote={handleDismissAssignmentNote}
            melodyConfig={melodyConfig}
            onChangeMelodyConfig={setMelodyConfig}
            hasMidiDirectTimeline={hasMidiDirectTimeline}
            midiDirectMode={effectiveMidiDirectMode}
            onToggleMidiDirectMode={handleToggleMidiDirectMode}
            stepsPerBeat={getStepsPerBeatForSubdivision(metronome.subdivision)}
          />
        </div>

        {/* Bottom Docked RealTracks Catalog Drawer (Lazy-loaded & mounted only when open) */}
        {openDrawers.realtracks && (
          <div id="pro-realtracks">
            <Suspense
              fallback={
                <div className="rounded-[3px] border border-[#9DA5B2] bg-[#EFF2F6] px-4 py-3 text-xs text-slate-600">
                  Caricamento RealTracks...
                </div>
              }
            >
              <BiabRealTracksDrawer
                backing={backing}
                onChangeBacking={handleChangeBacking}
                onClose={handleCloseRealTracks}
              />
            </Suspense>
          </div>
        )}

        {/* Desktop Compact Band-in-a-Box Bottom Panel Toggle Strip */}
        <div className="hidden md:grid md:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => toggleDrawer('realtracks')}
            aria-expanded={openDrawers.realtracks}
            className={`min-h-[42px] px-3 py-2 rounded-[3px] border biab-toolbar-bg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              openDrawers.realtracks
                ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'border-[#9DA5B2] hover:border-[#64748B]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {openDrawers.realtracks ? (
                <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-xs font-bold text-[#181C22] truncate">
                  RealTracks &amp; Strumenti
                </div>
                <div className="text-[10px] font-mono-tabular text-slate-600 truncate">
                  Catalogo campionati &amp; Auto FX
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('metronomo')}
            aria-expanded={openDrawers.metronomo}
            className={`min-h-[42px] px-3 py-2 rounded-[3px] border biab-toolbar-bg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              openDrawers.metronomo
                ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'border-[#9DA5B2] hover:border-[#64748B]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {openDrawers.metronomo ? (
                <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-xs font-bold text-[#181C22] truncate">
                  Metronomo &amp; Trainer
                </div>
                <div className="text-[10px] font-mono-tabular text-slate-600 truncate">
                  {metronome.beatsPerBar}/{metronome.beatUnit} · {bpm} BPM ·{' '}
                  {trainer.mode === 'ramp'
                    ? `Ramp → ${trainer.rampTargetBpm}`
                    : trainer.mode === 'gap'
                      ? `Gap ${trainer.gapPlayBars}+${trainer.gapMuteBars}`
                      : metronome.enabled
                        ? 'Click ON'
                        : 'Click OFF'}
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('drum')}
            aria-expanded={openDrawers.drum}
            className={`min-h-[42px] px-3 py-2 rounded-[3px] border biab-toolbar-bg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              openDrawers.drum
                ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'border-[#9DA5B2] hover:border-[#64748B]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {openDrawers.drum ? (
                <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-xs font-bold text-[#181C22] truncate">
                  Drum Machine &amp; Sequencer
                </div>
                <div className="text-[10px] font-mono-tabular text-slate-600 truncate">
                  {stepCount} step · Swing {swing}% · Humanize {humanize}%
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('preset')}
            aria-expanded={openDrawers.preset}
            className={`min-h-[42px] px-3 py-2 rounded-[3px] border biab-toolbar-bg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              openDrawers.preset
                ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'border-[#9DA5B2] hover:border-[#64748B]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {openDrawers.preset ? (
                <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-xs font-bold text-[#181C22] truncate">
                  Libreria Basi &amp; JSON
                </div>
                <div className="text-[10px] font-mono-tabular text-slate-600 truncate">
                  {BACKING_PRESETS.length} basi · {PRESET_STYLES.length} groove ·{' '}
                  {savedPatterns.length} salvati
                </div>
              </div>
            </div>
          </button>
        </div>

        {/* Pro Drawer 1: Metronomo & Tempo Trainer (Mounted & lazy-loaded only when open) */}
        {showMetronomoDrawer && (
          <div
            id="pro-metronomo"
            className={mobileTab === 'metronomo' ? 'block' : 'hidden md:block'}
          >
            <Suspense
              fallback={
                <div className="rounded-[3px] border border-[#9DA5B2] bg-[#EFF2F6] px-4 py-3 text-xs text-slate-600">
                  Caricamento Metronomo...
                </div>
              }
            >
              <MetronomeConsole
                bpm={bpm}
                onChangeBpm={setBpm}
                metronome={metronome}
                onChangeMetronome={handleChangeMetronome}
                trainer={trainer}
                onChangeTrainer={setTrainer}
                live={live}
                onTogglePlay={togglePlay}
                drumEnabled={drumEnabled}
                onToggleDrumEnabled={handleToggleDrumEnabled}
                isVisible={showMetronomoDrawer}
              />
            </Suspense>
          </div>
        )}

        {/* Pro Drawer 2: Drum Machine & Sequencer Poliritmico (Mounted & lazy-loaded only when open) */}
        {showDrumDrawer && (
          <div
            id="pro-drum"
            className={mobileTab === 'drum' ? 'block' : 'hidden md:block'}
          >
            <Suspense
              fallback={
                <div className="rounded-[3px] border border-[#9DA5B2] bg-[#EFF2F6] px-4 py-3 text-xs text-slate-600">
                  Caricamento Drum Machine...
                </div>
              }
            >
              <DrumMachine
                drumEnabled={drumEnabled}
                onToggleDrumEnabled={handleToggleDrumEnabled}
                drumKit={drumKit}
                onChangeDrumKit={setDrumKit}
                drumMasterVolume={drumMasterVolume}
                onChangeDrumMasterVolume={setDrumMasterVolume}
                stepCount={stepCount}
                barMultiplier={barMultiplier}
                onChangeBarMultiplier={handleChangeBarMultiplier}
                beatsPerBar={metronome.beatsPerBar}
                beatUnit={metronome.beatUnit}
                subdivision={metronome.subdivision}
                stepsPerBeat={getStepsPerBeatForSubdivision(metronome.subdivision)}
                swing={swing}
                onChangeSwing={setSwing}
                swingDivision={swingDivision}
                onChangeSwingDivision={setSwingDivision}
                humanize={humanize}
                onChangeHumanize={setHumanize}
                dynamicVariation={dynamicVariation}
                onChangeDynamicVariation={setDynamicVariation}
                rhythmVariation={rhythmVariation}
                onChangeRhythmVariation={setRhythmVariation}
                roomLevel={roomLevel}
                onChangeRoomLevel={setRoomLevel}
                tracks={tracks}
                onChangeTracks={handleChangeTracks}
                currentStep={live.currentStep}
                isPlaying={isPlaying}
                onSavePattern={handleSavePattern}
              />
            </Suspense>
          </div>
        )}

        {/* Pro Drawer 3: Libreria Basi, Groove & Salvataggi (Mounted & lazy-loaded only when open) */}
        {showPresetDrawer && (
          <div
            id="pro-libreria"
            className={mobileTab === 'preset' ? 'block' : 'hidden md:block'}
          >
            <Suspense
              fallback={
                <div className="rounded-[3px] border border-[#9DA5B2] bg-[#EFF2F6] px-4 py-3 text-xs text-slate-600">
                  Caricamento Libreria...
                </div>
              }
            >
              <PresetLibrary
                backingPresets={BACKING_PRESETS}
                activeBackingPresetId={activeBackingPresetId}
                activeStyleId={activeStyleId}
                onApplyBandStyle={handlePresetApplyBandStyle}
                onSelectBackingPreset={handlePresetSelectBacking}
                presets={PRESET_STYLES}
                activePresetId={activePresetId}
                onSelectPreset={handlePresetSelectDrum}
                savedPatterns={savedPatterns}
                onLoadSaved={handlePresetLoadSaved}
                onDeleteSaved={handleDeleteSaved}
                onExportCurrent={handleExportCurrent}
                onImportJson={handleImportJson}
              />
            </Suspense>
          </div>
        )}
      </main>

      {/* Open-Source GitHub Real Book Modal (1,382 Standards — mounted & lazy-loaded only when open) */}
      {realBookOpen && (
        <Suspense fallback={null}>
          <RealBookModal
            open={realBookOpen}
            onClose={handleCloseRealBook}
            onSelectStandard={handleSelectRealBookStandard}
          />
        </Suspense>
      )}

      {/* Open-Source Multi-Library Sheet Music Modal (lazy-loaded) */}
      {ewldModalOpen && (
        <Suspense fallback={null}>
          <OpenEwldModal
            open={ewldModalOpen}
            onClose={handleCloseEwldBrowser}
            onSelectScore={handleSelectEwldScore}
          />
        </Suspense>
      )}

      {/* Teacher / Student Direct Score Link Share Modal (lazy-loaded) */}
      {shareModalOpen && (
        <Suspense fallback={null}>
          <ShareScoreModal
            open={shareModalOpen}
            onClose={handleCloseShareModal}
            score={activeNotationScore}
            bpm={bpm}
            transposeSemitones={backing.transposeSemitones}
            readingOffset={readingOffset}
            melodyConfig={melodyConfig}
          />
        </Suspense>
      )}

      {/* Offline PWA Status Indicator */}
      <OfflineIndicator />

      {/* Desktop Quiet Status Footer */}
      <footer className="hidden md:block border-t border-[#9DA5B2] bg-[#E2E6EC] py-1.5 px-4">
        <div className="w-full flex items-center justify-between text-[11px] text-slate-600">
          <span>KRONO · Studio Desktop Basi Musicali, Metronomo &amp; Drum Machine</span>
          <span>
            Spazio: Play/Stop · Invio/Tab: Battuta successiva · Click Marker a/b: Loop
          </span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Bar */}
      <nav
        aria-label="Navigazione Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#262B33] border-t border-[#4B525E] grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setMobileTab('basi')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'basi' ? 'text-[#38BDF8]' : 'text-slate-300'
          }`}
        >
          <Music className="w-5 h-5" />
          <span className="text-[10px] font-medium">Foglio</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('metronomo')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'metronomo' ? 'text-[#38BDF8]' : 'text-slate-300'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[10px] font-medium">Metronomo</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('drum')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'drum' ? 'text-[#38BDF8]' : 'text-slate-300'
          }`}
        >
          <Grid3X3 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Batteria</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('preset')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'preset' ? 'text-[#38BDF8]' : 'text-slate-300'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px] font-medium">Libreria</span>
        </button>
      </nav>
    </div>
  );
}
