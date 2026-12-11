import React, { useCallback, useEffect, useState } from 'react';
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
import { BackingTrackStudio } from './components/BackingTrackStudio';
import { RealBookModal } from './components/RealBookModal';
import { MetronomeConsole } from './components/MetronomeConsole';
import { DrumMachine } from './components/DrumMachine';
import { PresetLibrary } from './components/PresetLibrary';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  BackingPreset,
  BackingTrackConfig,
  BeatAccent,
  DrumKitId,
  DrumTrack,
  GuitarInstrumentId,
  MetronomeConfig,
  MultibandPresetId,
  PresetStyle,
  SavedUserPattern,
  SwingDivision,
  TempoTrainerConfig,
} from './types/audio';

const SAVED_STORAGE_KEY = 'krono.savedPatterns.v1';

type MobileTab = 'basi' | 'metronomo' | 'drum' | 'preset';
type ProDrawerId = 'metronomo' | 'drum' | 'preset';

function buildDefaultAccents(beats: number): BeatAccent[] {
  return Array.from({ length: beats }, (_, i) => (i === 0 ? 'accent' : 'normal'));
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

  // Pro sections collapsed by default on desktop for a clean Band-in-a-Box first impression
  const [openDrawers, setOpenDrawers] = useState<Record<ProDrawerId, boolean>>({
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
    beatAccents: buildDefaultAccents(initialPreset.beatsPerBar),
  });

  const [trainer, setTrainer] = useState<TempoTrainerConfig>({
    mode: 'fixed',
    rampStartBpm: 90,
    rampTargetBpm: 140,
    rampStepBpm: 4,
    rampEveryBars: 4,
    gapPlayBars: 2,
    gapMuteBars: 2,
  });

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

  const { isPlaying, live, togglePlay, triggerManualFill } = useKronoScheduler({
    bpm,
    setBpm,
    metronome,
    trainer,
    drumEnabled,
    drumKit,
    drumMasterVolume,
    stepCount,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    tracks,
    backing,
    countInEnabled,
    clockResetKey,
  });

  // Spacebar toggles master transport, F arms a coordinated Band + Drum Fill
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
      } else if (e.code === 'KeyF' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        triggerManualFill();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, triggerManualFill]);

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
      if (meterChanged && !subChanged && next.beatUnit === 8) {
        if (next.beatsPerBar >= 9) {
          resolvedSub = '1/4';
        } else if (resolvedSub === '1/16' || resolvedSub === '5') {
          resolvedSub = '1/8';
        }
      }

      const finalMetronome: MetronomeConfig = {
        ...next,
        subdivision: resolvedSub,
      };
      setMetronome(finalMetronome);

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
        setTracks((currTracks) =>
          currTracks.map((t) => ({
            ...t,
            trackSteps: nextGridLen,
          }))
        );
        setClockResetKey((k) => k + 1);
      }
    },
    [metronome, barMultiplier]
  );

  const handleSelectPreset = useCallback((preset: PresetStyle) => {
    const spb = getStepsPerBeatForSubdivision(preset.subdivision);
    const presetBars: 1 | 2 =
      preset.stepCount > preset.beatsPerBar * spb ? 2 : 1;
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
    setMetronome((prev) => ({
      ...prev,
      beatsPerBar: preset.beatsPerBar,
      beatUnit: preset.beatUnit,
      subdivision: preset.subdivision,
      beatAccents: buildDefaultAccents(preset.beatsPerBar),
    }));
    setClockResetKey((k) => k + 1);
  }, []);

  /**
   * Band-in-a-Box STYLE ONLY change:
   * Updates drums, groove, bass/chord instruments & comping style while STRICTLY preserving
   * the loaded song's title, chord sheet, meter, BPM, transpose, section loop, and mixer volumes/mutes.
   */
  const handleApplyBandStyleOnly = useCallback(
    (bp: BackingPreset) => {
      const drumPreset =
        PRESET_STYLES.find((p) => p.id === bp.drumPresetId) ?? PRESET_STYLES[0];
      const currentBeats = metronome.beatsPerBar;
      const currentUnit = metronome.beatUnit;

      let resolvedSub = drumPreset.subdivision;
      let spb = getStepsPerBeatForSubdivision(resolvedSub);
      if (currentBeats * spb > 64) {
        resolvedSub = currentUnit === 8 && currentBeats >= 9 ? '1/4' : '1/8';
        spb = getStepsPerBeatForSubdivision(resolvedSub);
      }

      const meterMatchesPreset =
        currentBeats === drumPreset.beatsPerBar &&
        currentUnit === drumPreset.beatUnit &&
        resolvedSub === drumPreset.subdivision;

      const nextGridLen = meterMatchesPreset
        ? drumPreset.stepCount
        : Math.min(64, currentBeats * spb);
      const nextBars: 1 | 2 = nextGridLen > currentBeats * spb ? 2 : 1;

      audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(drumPreset.kit);
      void bandEngine.prewarmInstrument(bp.backing.bassInstrument);
      if (bp.backing.chordEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.chordInstrument);
      }
      if (bp.backing.guitarEnabled) {
        void bandEngine.prewarmInstrument(bp.backing.guitarInstrument);
      }

      setDrumKit(drumPreset.kit);
      setBarMultiplier(nextBars);
      setStepCount(nextGridLen);
      setSwing(bp.swingOverride ?? drumPreset.swing);
      setSwingDivision(
        drumPreset.swingDivision ??
          (resolvedSub === '1/8' ? '1/8' : '1/16')
      );
      setHumanize(bp.humanizeOverride ?? drumPreset.humanize ?? 42);
      setDynamicVariation(bp.dynamicVariationOverride ?? drumPreset.dynamicVariation ?? 42);
      setRhythmVariation(bp.rhythmVariationOverride ?? drumPreset.rhythmVariation ?? 34);
      setRoomLevel(drumPreset.roomLevel ?? 35);
      if (typeof bp.bandReverbOverride === 'number') {
        setBandReverbLevel(bp.bandReverbOverride);
      }
      setTracks(
        buildTracksFromPreset(drumPreset).map((t) =>
          meterMatchesPreset ? t : { ...t, trackSteps: nextGridLen }
        )
      );
      setActivePresetId(drumPreset.id);
      setActiveStyleId(bp.id);

      setBacking((prev) => ({
        ...prev,
        enabled: true,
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
        subdivision: resolvedSub,
      }));
      setClockResetKey((k) => k + 1);
    },
    [metronome.beatsPerBar, metronome.beatUnit]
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

      let resolvedSub = drumPreset.subdivision;
      let spb = getStepsPerBeatForSubdivision(resolvedSub);
      if (resolvedBeats * spb > 64) {
        resolvedSub = resolvedUnit === 8 && resolvedBeats >= 9 ? '1/4' : '1/8';
        spb = getStepsPerBeatForSubdivision(resolvedSub);
      }

      const customMeter =
        resolvedBeats !== drumPreset.beatsPerBar ||
        resolvedUnit !== drumPreset.beatUnit ||
        resolvedSub !== drumPreset.subdivision;

      const nextGridLen = customMeter
        ? Math.min(64, resolvedBeats * spb)
        : drumPreset.stepCount;
      const presetBars: 1 | 2 = nextGridLen > resolvedBeats * spb ? 2 : 1;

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
      setBarMultiplier(presetBars);
      setStepCount(nextGridLen);
      setSwing(bp.swingOverride ?? drumPreset.swing);
      setSwingDivision(
        drumPreset.swingDivision ??
          (resolvedSub === '1/8' ? '1/8' : '1/16')
      );
      setHumanize(bp.humanizeOverride ?? drumPreset.humanize ?? 42);
      setDynamicVariation(bp.dynamicVariationOverride ?? drumPreset.dynamicVariation ?? 42);
      setRhythmVariation(bp.rhythmVariationOverride ?? drumPreset.rhythmVariation ?? 34);
      setRoomLevel(drumPreset.roomLevel ?? 35);
      if (typeof bp.bandReverbOverride === 'number') {
        setBandReverbLevel(bp.bandReverbOverride);
      }
      setTracks(
        buildTracksFromPreset(drumPreset).map((t) =>
          customMeter ? { ...t, trackSteps: nextGridLen } : t
        )
      );
      setDrumEnabled(true);
      setActivePresetId(drumPreset.id);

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
        subdivision: resolvedSub,
        beatAccents: buildDefaultAccents(resolvedBeats),
      }));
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
      options: { keepCurrentStyle: boolean }
    ) => {
      if (options.keepCurrentStyle) {
        // Load ONLY the song (chords, sections, title, meter) and KEEP current band style, drums, instruments & BPM
        const cloned = cloneBackingConfig(bp.backing);
        let resolvedSub = metronome.subdivision;
        let spb = getStepsPerBeatForSubdivision(resolvedSub);
        if (meter.beatsPerBar * spb > 64) {
          resolvedSub = meter.beatUnit === 8 && meter.beatsPerBar >= 9 ? '1/4' : '1/8';
          spb = getStepsPerBeatForSubdivision(resolvedSub);
        }
        const meterChanged =
          meter.beatsPerBar !== metronome.beatsPerBar ||
          meter.beatUnit !== metronome.beatUnit ||
          resolvedSub !== metronome.subdivision;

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
          const nextBars: 1 | 2 =
            meter.beatsPerBar * spb * barMultiplier > 64 ? 1 : barMultiplier;
          const nextGridLen = Math.min(64, meter.beatsPerBar * spb * nextBars);
          setBarMultiplier(nextBars);
          setStepCount(nextGridLen);
          setTracks((curr) =>
            curr.map((t) => ({ ...t, trackSteps: nextGridLen }))
          );
          setMetronome((prev) => ({
            ...prev,
            beatsPerBar: meter.beatsPerBar,
            beatUnit: meter.beatUnit,
            subdivision: resolvedSub,
            beatAccents: buildDefaultAccents(meter.beatsPerBar),
          }));
        }
        setClockResetKey((k) => k + 1);
      } else {
        // Adopt standard's suggested style while preserving user mixer volumes/mutes
        applyBackingPresetWithMeter(bp, meter, true);
      }
      setMobileTab('basi');
    },
    [applyBackingPresetWithMeter, barMultiplier, metronome.beatUnit, metronome.beatsPerBar, metronome.subdivision]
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
        beatAccents: buildDefaultAccents(saved.beatsPerBar),
      }));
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
          setBpm(Math.max(20, Math.min(300, parsed.bpm)));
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
          beatAccents: buildDefaultAccents(nextBeats),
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
        setClockResetKey((k) => k + 1);
        return true;
      } catch {
        return false;
      }
    },
    [metronome.beatsPerBar, metronome.beatUnit, metronome.subdivision]
  );

  return (
    <div className="min-h-screen bg-[#08090C] cyber-grid-bg text-[#E6EDF3] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-13 md:h-15 border-b border-white/10 bg-[#08090C]/90 backdrop-blur-md">
        <div className="w-full h-full px-4 sm:px-6 xl:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#basi"
            className="font-display text-xl font-bold tracking-[0.18em] text-white whitespace-nowrap shrink-0 hover:text-[#00F0FF] transition-colors"
          >
            KRONO
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Sezioni principali"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
          >
            <a
              href="#basi"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Foglio Accordi
            </a>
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
            <button
              type="button"
              onClick={() => openAndJumpToDrawer('preset', 'pro-libreria')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Libreria
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={togglePlay}
              className={`min-h-[38px] px-4 py-1.5 rounded-md text-xs font-display font-semibold tracking-wider flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPlaying
                  ? 'bg-[#FF2A6D] text-white hover:bg-[#FF2A6D]/90'
                  : 'bg-[#00F0FF] text-[#08090C] hover:bg-[#33F3FF]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Ferma · {bpm} BPM</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Avvia · {bpm} BPM</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Desktop Studio Workspace */}
      <main className="flex-1 w-full px-3 sm:px-6 xl:px-8 py-4 pb-20 md:pb-8 flex flex-col gap-4">
        {/* Primary Basic View: Band-in-a-Box Chord Sheet & 4-Channel Band */}
        <div className={mobileTab === 'basi' ? 'block' : 'hidden md:block'}>
          <BackingTrackStudio
            songTitle={songTitle}
            songSubtitle={songSubtitle}
            onRenameSong={setSongTitle}
            onSaveSong={handleSavePattern}
            bpm={bpm}
            onChangeBpm={setBpm}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            countInEnabled={countInEnabled}
            onToggleCountIn={() => setCountInEnabled((v) => !v)}
            backing={backing}
            onChangeBacking={handleChangeBacking}
            backingPresets={BACKING_PRESETS}
            activeStyleId={activeStyleId}
            onApplyBandStyle={handleApplyBandStyleOnly}
            onOpenRealBook={() => setRealBookOpen(true)}
            beatsPerBar={metronome.beatsPerBar}
            beatUnit={metronome.beatUnit}
            live={live}
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
            drumMasterVolume={drumMasterVolume}
            onChangeDrumMasterVolume={setDrumMasterVolume}
            metronome={metronome}
            onChangeMetronome={handleChangeMetronome}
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
            onTriggerFill={triggerManualFill}
          />
        </div>

        {/* Desktop Horizontal Pro Dock Strip (all 3 drawers side-by-side for wide monitors) */}
        <div className="hidden md:grid md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => toggleDrawer('metronomo')}
            aria-expanded={openDrawers.metronomo}
            className={`min-h-[52px] px-4 py-3 rounded-xl border bg-[#0F1218] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              openDrawers.metronomo
                ? 'border-[#00F0FF]/55 bg-[#00F0FF]/6'
                : 'border-white/10 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {openDrawers.metronomo ? (
                <ChevronDown className="w-4 h-4 text-[#00F0FF] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-white truncate">
                  Metronomo & Trainer (Pro)
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  {metronome.beatsPerBar}/{metronome.beatUnit} · {bpm} BPM ·{' '}
                  {metronome.enabled ? 'Click Attivo' : 'Click Spento'} ·{' '}
                  {trainer.mode === 'fixed'
                    ? 'Fisso'
                    : trainer.mode === 'ramp'
                      ? 'Ramp'
                      : 'Gap'}
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('drum')}
            aria-expanded={openDrawers.drum}
            className={`min-h-[52px] px-4 py-3 rounded-xl border bg-[#0F1218] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              openDrawers.drum
                ? 'border-[#00F0FF]/55 bg-[#00F0FF]/6'
                : 'border-white/10 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {openDrawers.drum ? (
                <ChevronDown className="w-4 h-4 text-[#00F0FF] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-white truncate">
                  Drum Machine & Sequencer (Pro)
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  {stepCount} step · Swing {swing}% · Humanize {humanize}%
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('preset')}
            aria-expanded={openDrawers.preset}
            className={`min-h-[52px] px-4 py-3 rounded-xl border bg-[#0F1218] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              openDrawers.preset
                ? 'border-[#00F0FF]/55 bg-[#00F0FF]/6'
                : 'border-white/10 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {openDrawers.preset ? (
                <ChevronDown className="w-4 h-4 text-[#00F0FF] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-white truncate">
                  Libreria Basi & JSON (Pro)
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  {BACKING_PRESETS.length} basi · {PRESET_STYLES.length} groove ·{' '}
                  {savedPatterns.length} salvati
                </div>
              </div>
            </div>
          </button>
        </div>

        {/* Pro Drawer 1: Metronomo & Tempo Trainer */}
        <div
          id="pro-metronomo"
          className={
            mobileTab === 'metronomo'
              ? 'block'
              : openDrawers.metronomo
                ? 'hidden md:block'
                : 'hidden'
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
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
            isVisible={mobileTab === 'metronomo' || openDrawers.metronomo}
          />
        </div>

        {/* Pro Drawer 2: Drum Machine & Sequencer Poliritmico */}
        <div
          id="pro-drum"
          className={
            mobileTab === 'drum'
              ? 'block'
              : openDrawers.drum
                ? 'hidden md:block'
                : 'hidden'
          }
        >
          <DrumMachine
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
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
            onChangeTracks={(updater) => {
              setActivePresetId(null);
              setTracks(updater);
            }}
            currentStep={live.currentStep}
            isPlaying={isPlaying}
            onSavePattern={handleSavePattern}
          />
        </div>

        {/* Pro Drawer 3: Libreria Basi, Groove & Salvataggi */}
        <div
          id="pro-libreria"
          className={
            mobileTab === 'preset'
              ? 'block'
              : openDrawers.preset
                ? 'hidden md:block'
                : 'hidden'
          }
        >
          <PresetLibrary
            backingPresets={BACKING_PRESETS}
            activeBackingPresetId={activeBackingPresetId}
            activeStyleId={activeStyleId}
            onApplyBandStyle={(bp) => {
              handleApplyBandStyleOnly(bp);
              setMobileTab('basi');
            }}
            onSelectBackingPreset={(bp) => {
              handleSelectBackingPreset(bp);
              setMobileTab('basi');
            }}
            presets={PRESET_STYLES}
            activePresetId={activePresetId}
            onSelectPreset={(preset) => {
              handleSelectPreset(preset);
              setMobileTab('drum');
            }}
            savedPatterns={savedPatterns}
            onLoadSaved={(saved) => {
              handleLoadSaved(saved);
              setMobileTab(saved.backing?.enabled ? 'basi' : 'drum');
            }}
            onDeleteSaved={handleDeleteSaved}
            onExportCurrent={handleExportCurrent}
            onImportJson={handleImportJson}
          />
        </div>
      </main>

      {/* Open-Source GitHub Real Book Modal (1,382 Standards) */}
      <RealBookModal
        open={realBookOpen}
        onClose={() => setRealBookOpen(false)}
        onSelectStandard={handleSelectRealBookStandard}
      />

      {/* Offline PWA Status Indicator */}
      <OfflineIndicator />

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-white/8 py-3.5 px-6 xl:px-8">
        <div className="w-full flex items-center justify-between text-xs text-slate-500">
          <span>KRONO · Studio Desktop Basi Musicali, Metronomo & Drum Machine</span>
          <span>Spazio: Avvia/Ferma · F: Fill Band · Invio/Tab: Battuta successiva · T: Tap Tempo</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Bar (<= 56px, well under 15% mobile height cap) */}
      <nav
        aria-label="Navigazione Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#08090C]/95 backdrop-blur-md border-t border-white/12 grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setMobileTab('basi')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'basi' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <Music className="w-5 h-5" />
          <span className="text-[10px] font-medium">Foglio</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('metronomo')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'metronomo' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[10px] font-medium">Metronomo</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('drum')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'drum' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <Grid3X3 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Batteria</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('preset')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'preset' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px] font-medium">Libreria</span>
        </button>
      </nav>
    </div>
  );
}
