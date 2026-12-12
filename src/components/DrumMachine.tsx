import React, { useEffect, useRef, useState } from 'react';
import {
  Shuffle,
  Trash2,
  BookmarkPlus,
  Volume2,
  Layers,
  Minus,
  Plus,
  Upload,
  RotateCcw,
  Library,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { audioEngine } from '../audio/sampleEngine';
import {
  FREE_SAMPLE_CATALOG,
  FreeCatalogSample,
  ROOM_IMPULSE_CATALOG,
} from '../audio/realSampleManifest';
import {
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  RoomImpulseId,
  StepVelocity,
  Subdivision,
  SwingDivision,
} from '../types/audio';
import { FreeSampleBrowserModal } from './FreeSampleBrowserModal';

const CATALOG_BY_VOICE: Record<DrumTrackId, FreeCatalogSample[]> = {
  kick: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'kick'),
  snare: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'snare'),
  hihat_closed: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'hihat_closed'),
  hihat_open: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'hihat_open'),
  clap: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'clap'),
  tom_low: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'tom_low'),
  tom_mid: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'tom_mid'),
  ride: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'ride'),
};

interface DrumMachineProps {
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  drumKit: DrumKitId;
  onChangeDrumKit: (kit: DrumKitId) => void;
  drumMasterVolume: number;
  onChangeDrumMasterVolume: (vol: number) => void;
  stepCount: number;
  barMultiplier: 1 | 2;
  onChangeBarMultiplier: (bars: 1 | 2) => void;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  stepsPerBeat: number;
  swing: number;
  onChangeSwing: (swing: number) => void;
  swingDivision: SwingDivision;
  onChangeSwingDivision: (div: SwingDivision) => void;
  humanize: number;
  onChangeHumanize: (humanize: number) => void;
  dynamicVariation: number;
  onChangeDynamicVariation: (val: number) => void;
  rhythmVariation: number;
  onChangeRhythmVariation: (val: number) => void;
  roomLevel: number;
  onChangeRoomLevel: (room: number) => void;
  tracks: DrumTrack[];
  onChangeTracks: React.Dispatch<React.SetStateAction<DrumTrack[]>>;
  currentStep: number;
  isPlaying: boolean;
  onSavePattern: (name: string) => void;
}

type BrushMode = 'cycle' | 'normal' | 'accent' | 'ghost';

const DRUM_KITS: Array<{ id: DrumKitId; label: string; tag: string }> = [
  { id: 'session_rock', label: 'LA Session Rock', tag: 'Maple 80s · Studio' },
  { id: 'open_studio', label: 'Open Source Studio', tag: 'Close-Mic · Acustico' },
  { id: 'grunge_90s', label: 'Seattle 90s Raw', tag: 'Deep 14x8 · Heavy Room' },
  { id: 'hard_rock_80s', label: 'Sunset Strip 80s', tag: 'Gated Snare · Arena' },
  { id: 'new_wave_reggae', label: 'Reggae-Rock Tight', tag: 'Piccolo 13" · Dry' },
  { id: 'acoustic', label: 'Jazz Vintage Dry', tag: 'Warm · Dark Ride' },
  { id: 'breakbeat', label: 'Breakbeat Vinyl', tag: '70s Funk · Tape Crunch' },
  { id: 'tr909', label: 'Analog 909', tag: 'House · Punch Classic' },
  { id: 'tr808', label: 'Analog 808', tag: 'Sub Sine · Classic' },
  { id: 'cr78', label: 'CR-78 Vintage', tag: '1978 Analog Warm' },
  { id: 'mrk2', label: 'MRK-2 Retro', tag: 'Vintage Rhythm Box' },
  { id: 'industrial', label: 'Cyber Industrial', tag: 'Metallic · Overdrive' },
];

export const DrumMachine: React.FC<DrumMachineProps> = React.memo(({
  drumEnabled,
  onToggleDrumEnabled,
  drumKit,
  onChangeDrumKit,
  drumMasterVolume,
  onChangeDrumMasterVolume,
  stepCount,
  barMultiplier,
  onChangeBarMultiplier,
  beatsPerBar,
  beatUnit,
  subdivision,
  stepsPerBeat,
  swing,
  onChangeSwing,
  swingDivision,
  onChangeSwingDivision,
  humanize,
  onChangeHumanize,
  dynamicVariation,
  onChangeDynamicVariation,
  rhythmVariation,
  onChangeRhythmVariation,
  roomLevel,
  onChangeRoomLevel,
  tracks,
  onChangeTracks,
  currentStep,
  isPlaying,
  onSavePattern,
}) => {
  const [brush, setBrush] = useState<BrushMode>('cycle');
  const [mobilePage, setMobilePage] = useState(0);
  const [desktopPage, setDesktopPage] = useState(0);
  const [autoFollow, setAutoFollow] = useState(true);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [polyrhythmOpen, setPolyrhythmOpen] = useState(false);
  const [customVoices, setCustomVoices] = useState<Record<string, string>>({});
  const [loadingVoices, setLoadingVoices] = useState<Record<string, boolean>>({});
  const [roomImpulse, setRoomImpulse] = useState<RoomImpulseId>('nice_drum_room');
  const [browserModalOpen, setBrowserModalOpen] = useState(false);
  const [browserTrack, setBrowserTrack] = useState<DrumTrackId>('snare');
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetTrackRef = useRef<DrumTrackId | null>(null);
  const voiceSwitchTokenRef = useRef<Record<string, number>>({});

  const openSampleBrowser = (trackId: DrumTrackId) => {
    setBrowserTrack(trackId);
    setBrowserModalOpen(true);
  };

  const mobileTotalPages = Math.ceil(stepCount / 8);
  const desktopTotalPages = Math.ceil(stepCount / 16);

  useEffect(() => {
    if (mobilePage >= mobileTotalPages) setMobilePage(0);
    if (desktopPage >= desktopTotalPages) setDesktopPage(0);
  }, [mobilePage, mobileTotalPages, desktopPage, desktopTotalPages]);

  useEffect(() => {
    if (!isPlaying || !autoFollow || currentStep < 0) return;
    const nextMobPage = Math.floor(currentStep / 8);
    const nextDeskPage = Math.floor(currentStep / 16);
    if (nextMobPage < mobileTotalPages) setMobilePage(nextMobPage);
    if (nextDeskPage < desktopTotalPages) setDesktopPage(nextDeskPage);
  }, [isPlaying, autoFollow, currentStep, mobileTotalPages, desktopTotalPages]);

  const brushVelocity: StepVelocity =
    brush === 'accent' ? 3 : brush === 'ghost' ? 1 : 2;

  const auditionVoice = (
    voice: DrumTrackId,
    vol: number,
    velOverride?: StepVelocity,
    kitOverride?: DrumKitId
  ) => {
    const activeKit = kitOverride ?? drumKit;
    const activeVel: 1 | 2 | 3 =
      (velOverride ?? brushVelocity) === 1
        ? 1
        : (velOverride ?? brushVelocity) === 3
          ? 3
          : 2;
    const ctx = audioEngine.ensureContext();
    audioEngine.prewarmDrumKit(activeKit);
    const velScale = activeVel === 3 ? 1.0 : activeVel === 1 ? 0.34 : 0.74;

    const fire = () => {
      audioEngine.triggerDrum(
        ctx.currentTime + 0.005,
        activeKit,
        voice,
        vol * velScale * drumMasterVolume,
        activeVel
      );
    };

    if (
      audioEngine.hasCustomSample(voice) ||
      audioEngine.hasRealVoiceLoaded(activeKit, voice, activeVel)
    ) {
      fire();
      return;
    }

    // Wait briefly (max 350ms) for the real studio WAV to decode before firing
    void Promise.race([
      audioEngine.ensureVoiceLoaded(activeKit, voice, activeVel),
      new Promise<void>((resolve) => setTimeout(resolve, 350)),
    ]).then(fire);
  };

  const triggerSampleUpload = (voice: DrumTrackId) => {
    uploadTargetTrackRef.current = voice;
    uploadInputRef.current?.click();
  };

  const handleCustomSampleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = uploadTargetTrackRef.current;
    e.target.value = '';
    if (!file || !target) return;
    const ok = await audioEngine.loadCustomSample(target, file);
    if (ok) {
      setCustomVoices((prev) => ({ ...prev, [target]: file.name }));
      auditionVoice(target, 0.9, 2);
    }
  };

  const handleResetCustomSample = (voice: DrumTrackId) => {
    voiceSwitchTokenRef.current[voice] = (voiceSwitchTokenRef.current[voice] ?? 0) + 1;
    audioEngine.clearCustomSample(voice);
    setLoadingVoices((prev) => {
      const copy = { ...prev };
      delete copy[voice];
      return copy;
    });
    setCustomVoices((prev) => {
      const copy = { ...prev };
      delete copy[voice];
      return copy;
    });
  };

  const getTrackSampleSlotInfo = (voice: DrumTrackId) => {
    const list = CATALOG_BY_VOICE[voice];
    const currName = customVoices[voice];
    if (!currName) return { index: 0, total: list.length };
    const foundIdx = list.findIndex((item) => item.name === currName);
    return { index: foundIdx >= 0 ? foundIdx + 1 : 0, total: list.length };
  };

  const cycleTrackSample = async (voice: DrumTrackId, dir: -1 | 1) => {
    const list = CATALOG_BY_VOICE[voice];
    if (list.length === 0) return;

    const totalSlots = list.length + 1; // 0 = Kit Default, 1..N = Free Catalog Samples
    const currName = customVoices[voice];
    const foundIdx = currName ? list.findIndex((item) => item.name === currName) : -1;
    const currSlot = foundIdx >= 0 ? foundIdx + 1 : 0;
    const nextSlot = (currSlot + dir + totalSlots) % totalSlots;

    const token = (voiceSwitchTokenRef.current[voice] ?? 0) + 1;
    voiceSwitchTokenRef.current[voice] = token;
    audioEngine.ensureContext();
    const trackVol = tracks.find((t) => t.id === voice)?.volume ?? 0.85;

    if (nextSlot === 0) {
      audioEngine.clearCustomSample(voice);
      setLoadingVoices((prev) => ({ ...prev, [voice]: false }));
      setCustomVoices((prev) => {
        const copy = { ...prev };
        delete copy[voice];
        return copy;
      });
      if (!isPlaying) {
        auditionVoice(voice, trackVol, 2);
      }
      return;
    }

    const targetItem = list[nextSlot - 1];
    setCustomVoices((prev) => ({ ...prev, [voice]: targetItem.name }));
    setLoadingVoices((prev) => ({ ...prev, [voice]: true }));

    // Prefetch the adjacent sample in the same direction for instant next click
    const lookaheadSlot = (nextSlot + dir + totalSlots) % totalSlots;
    if (lookaheadSlot > 0) {
      audioEngine.prefetchCatalogSample(list[lookaheadSlot - 1].path);
    }

    const ok = await audioEngine.loadCatalogSampleForVoice(voice, targetItem.path);
    if (voiceSwitchTokenRef.current[voice] !== token) return;

    setLoadingVoices((prev) => ({ ...prev, [voice]: false }));
    if (ok && !isPlaying) {
      auditionVoice(voice, trackVol, 2);
    }
  };

  const handleStepClick = (trackId: DrumTrackId, stepIdx: number) => {
    const target = tracks.find((t) => t.id === trackId);
    if (!target) return;

    const curr = target.steps[stepIdx] ?? 0;
    let nextVal: StepVelocity = 0;

    if (brush === 'cycle') {
      if (curr === 0) nextVal = 2;
      else if (curr === 2) nextVal = 3;
      else if (curr === 3) nextVal = 1;
      else nextVal = 0;
    } else if (brush === 'normal') {
      nextVal = curr === 2 ? 0 : 2;
    } else if (brush === 'accent') {
      nextVal = curr === 3 ? 0 : 3;
    } else {
      nextVal = curr === 1 ? 0 : 1;
    }

    onChangeTracks((prev) =>
      prev.map((track) => {
        if (track.id !== trackId) return track;
        const nextSteps = [...track.steps];
        nextSteps[stepIdx] = nextVal;
        return { ...track, steps: nextSteps };
      })
    );

    if (!isPlaying && nextVal > 0) {
      auditionVoice(trackId, target.volume, nextVal);
    }
  };

  const toggleMute = (id: DrumTrackId) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, muted: !t.muted } : t))
    );
  };

  const toggleSolo = (id: DrumTrackId) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, solo: !t.solo } : t))
    );
  };

  const setTrackVolume = (id: DrumTrackId, vol: number) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, volume: vol } : t))
    );
  };

  const setTrackLength = (id: DrumTrackId, len: number) => {
    const clamped = Math.max(3, Math.min(64, len));
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, trackSteps: clamped } : t))
    );
  };

  const handleClearAll = () => {
    onChangeTracks((prev) =>
      prev.map((t) => ({
        ...t,
        steps: new Array(64).fill(0) as StepVelocity[],
        muted: false,
        solo: false,
      }))
    );
  };

  const isCompound8 = beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0;
  const compoundPulseSteps = isCompound8 ? stepsPerBeat * 3 : stepsPerBeat;

  const handleRandomize = () => {
    onChangeTracks((prev) =>
      prev.map((track) => {
        const nextSteps = new Array(64).fill(0) as StepVelocity[];
        const len = track.trackSteps;
        for (let i = 0; i < len; i++) {
          const isBeat = i % stepsPerBeat === 0;
          const isPulseStart = i % compoundPulseSteps === 0;
          const pulseIdx = Math.floor(i / compoundPulseSteps);
          const isBackbeat = isCompound8
            ? isPulseStart && pulseIdx % 2 === 1
            : i % (stepsPerBeat * 2) === stepsPerBeat;
          const isOffbeat = stepsPerBeat >= 2 && i % stepsPerBeat === Math.floor(stepsPerBeat / 2);
          const r = Math.random();

          if (track.id === 'kick') {
            if (i === 0) nextSteps[i] = 3;
            else if (isCompound8) {
              if (isPulseStart && !isBackbeat && r < 0.72) nextSteps[i] = 2;
              else if (i % compoundPulseSteps === 2 * stepsPerBeat && !isBackbeat && r < 0.28) nextSteps[i] = 2;
            } else if (isBeat && r < 0.55) nextSteps[i] = 3;
            else if (!isBackbeat && r < 0.22) nextSteps[i] = 2;
          } else if (track.id === 'snare') {
            if (isBackbeat && r < 0.92) nextSteps[i] = 3;
            else if (isCompound8 && !isPulseStart && isBeat && r < 0.24) nextSteps[i] = 1;
            else if (!isCompound8 && !isBeat && r < 0.22) nextSteps[i] = 1;
          } else if (track.id === 'hihat_closed') {
            if (isCompound8) {
              if (isPulseStart) nextSteps[i] = 3;
              else if (isBeat && r < 0.85) nextSteps[i] = 2;
              else if (r < 0.2) nextSteps[i] = 1;
            } else {
              if (i % 2 === 0 && r < 0.8) nextSteps[i] = 2;
              else if (r < 0.35) nextSteps[i] = 1;
            }
          } else if (track.id === 'hihat_open') {
            if (isCompound8 && i % compoundPulseSteps === stepsPerBeat * 2 && r < 0.25) nextSteps[i] = 2;
            else if (!isCompound8 && isOffbeat && r < 0.22) nextSteps[i] = 2;
          } else if (track.id === 'clap') {
            if (isBackbeat && r < 0.35) nextSteps[i] = 2;
          } else if (track.id === 'tom_low' || track.id === 'tom_mid') {
            if (i > len - 5 && r < 0.28) nextSteps[i] = 2;
          } else if (track.id === 'ride') {
            if (isPulseStart && r < 0.35) nextSteps[i] = 2;
          }
        }
        return { ...track, steps: nextSteps };
      })
    );
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveName.trim();
    if (!trimmed) return;
    onSavePattern(trimmed);
    setSaveName('');
    setShowSavePrompt(false);
  };

  const renderStepCell = (
    track: DrumTrack,
    stepIdx: number,
    isActiveStep: boolean
  ) => {
    const beyondTrackLen = stepIdx >= track.trackSteps;
    const effectiveIdx = stepIdx % Math.max(1, track.trackSteps);
    const vel = track.steps[effectiveIdx] ?? 0;
    const isBeatStart = stepIdx % compoundPulseSteps === 0;

    return (
      <button
        key={stepIdx}
        type="button"
        disabled={beyondTrackLen}
        onClick={() => handleStepClick(track.id, stepIdx)}
        aria-label={`${track.name} step ${stepIdx + 1}: livello ${vel}`}
        className={`relative min-h-[40px] w-full rounded-[3px] border flex flex-col justify-end p-1 transition-all duration-75 ${
          beyondTrackLen
            ? 'bg-[#E2E6EC] border-[#CBD2DC] opacity-40 cursor-not-allowed'
            : isActiveStep
              ? 'border-[#2563EB] bg-[#DBEAFE] ring-1 ring-[#2563EB] cursor-pointer'
              : isBeatStart
                ? 'border-[#9DA5B2] bg-[#EFF3F8] hover:border-[#2563EB] cursor-pointer'
                : 'border-[#CBD2DC] bg-white hover:border-[#60A5FA] cursor-pointer'
        }`}
      >
        <div
          className={`w-full rounded-[2px] transition-all duration-75 ${
            vel === 3
              ? 'h-6 bg-[#DC2626]'
              : vel === 2
                ? 'h-4 bg-[#2563EB]'
                : vel === 1
                  ? 'h-2 bg-[#60A5FA]'
                  : 'h-1 bg-[#DCE2EB]'
          }`}
        />
        {vel === 3 && (
          <span className="absolute top-1 right-1 w-1 h-1 rounded-full bg-[#DC2626]" />
        )}
      </button>
    );
  };

  const mobStart = mobilePage * 8;
  const mobEnd = Math.min(stepCount, mobStart + 8);
  const mobIndices = Array.from({ length: mobEnd - mobStart }, (_, i) => mobStart + i);

  const deskStart = desktopPage * 16;
  const deskEnd = Math.min(stepCount, deskStart + 16);
  const deskIndices = Array.from({ length: deskEnd - deskStart }, (_, i) => deskStart + i);

  const beatStepInterval = stepsPerBeat;

  return (
    <section
      id="sequencer"
      aria-label="Drum Machine Sequencer"
      className="rounded-[3px] border border-[#7B8390] bg-[#EFF2F6] shadow-sm overflow-hidden text-[#181C22]"
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept="audio/*"
        onChange={handleCustomSampleFile}
        className="hidden"
      />

      {/* Band-in-a-Box Royal Blue Module Header */}
      <div className="bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white px-3.5 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-[#1E3A8A]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-sm font-bold tracking-wide">
            Batterista Virtuale &amp; Sequencer
          </h2>
          <button
            type="button"
            onClick={onToggleDrumEnabled}
            className={`h-7 px-2.5 rounded-[2px] text-[11px] font-semibold border transition-colors cursor-pointer ${
              drumEnabled
                ? 'bg-white text-[#1E3A8A] border-white shadow-xs'
                : 'bg-white/10 border-white/25 text-blue-100 hover:bg-white/20'
            }`}
          >
            {drumEnabled ? 'Batteria Attiva' : 'Batteria Muta'}
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openSampleBrowser('snare')}
            className="h-7 px-2.5 rounded-[2px] border border-white/30 bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Library className="w-3.5 h-3.5" />
            <span>Libreria WAV Free</span>
            {Object.keys(customVoices).length > 0 && (
              <span className="px-1.5 rounded-[2px] bg-[#FEF3C7] text-[#92400E] font-mono-tabular text-[10px] font-bold">
                {Object.keys(customVoices).length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setPolyrhythmOpen((v) => !v)}
            className={`h-7 px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              polyrhythmOpen
                ? 'bg-white text-[#1E3A8A] border-white'
                : 'bg-white/10 border-white/25 text-blue-50 hover:bg-white/20'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Poliritmia</span>
          </button>

          <button
            type="button"
            onClick={handleRandomize}
            className="h-7 px-2.5 rounded-[2px] border border-white/25 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Genera Groove</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSavePrompt((v) => !v)}
            className="h-7 px-2.5 rounded-[2px] border border-white/25 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Salva Pattern</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="h-7 px-2.5 rounded-[2px] border border-red-300/40 bg-red-600/30 hover:bg-red-600/60 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Pulisci</span>
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="p-3.5 sm:p-4 flex flex-col gap-4">
        {/* Inline Save Pattern Form */}
        {showSavePrompt && (
          <form
            onSubmit={handleSaveSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-[3px] bg-[#DBEAFE] border border-[#2563EB]"
          >
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Nome del pattern (es. Shuffle LA 86)..."
              maxLength={40}
              autoFocus
              className="flex-1 h-9 px-3 rounded-[2px] bg-white border border-[#93C5FD] text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] outline-none"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="h-9 px-3.5 rounded-[2px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Salva in Memoria
              </button>
              <button
                type="button"
                onClick={() => setShowSavePrompt(false)}
                className="h-9 px-3 rounded-[2px] border border-[#9DA5B2] bg-white hover:bg-[#F8FAFC] text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
              >
                Annulla
              </button>
            </div>
          </form>
        )}

        {/* Kit, Feel/Room, Variations & Grid Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Drum Kit */}
          <div className="flex flex-col gap-2 bg-white border border-[#B3BAC4] rounded-[3px] p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#1E293B] font-semibold">Kit Batteria (Stereo Room)</span>
              <span className="font-mono-tabular font-semibold text-[#1D4ED8]">
                Vol {Math.round(drumMasterVolume * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 max-h-[196px] overflow-y-auto pr-1">
              {DRUM_KITS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => {
                    onChangeDrumKit(k.id);
                    audioEngine.ensureContext();
                    audioEngine.prewarmDrumKit(k.id);
                    if (!isPlaying) {
                      void audioEngine
                        .ensureVoiceLoaded(k.id, 'snare', 2)
                        .then(() => auditionVoice('snare', 0.85, 2, k.id));
                    }
                  }}
                  className={`min-h-[38px] px-2 py-1 rounded-[2px] border text-left transition-colors cursor-pointer ${
                    drumKit === k.id
                      ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1E3A8A]'
                      : 'bg-[#F8FAFC] border-[#CBD2DC] text-slate-700 hover:border-[#93C5FD]'
                  }`}
                >
                  <div className="text-[11px] font-semibold truncate">{k.label}</div>
                  <div className="text-[9px] text-slate-500 truncate">{k.tag}</div>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <Volume2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(drumMasterVolume * 100)}
                aria-label="Volume Batteria"
                onChange={(e) => onChangeDrumMasterVolume(Number(e.target.value) / 100)}
                className="krono-slider w-full"
              />
            </div>
          </div>

          {/* Virtual Drummer Feel: Humanize + Room Ambience + Swing */}
          <div className="flex flex-col gap-2.5 bg-white border border-[#B3BAC4] rounded-[3px] p-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#1E293B] font-semibold">Umanizzazione (Pocket)</span>
                <span className="font-mono-tabular text-[#1D4ED8] font-bold">
                  {humanize}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={humanize}
                aria-label="Umanizzazione batterista"
                onChange={(e) => onChangeHumanize(Number(e.target.value))}
                className="krono-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#1E293B] font-semibold">Ambiente Studio (Room)</span>
                <span className="font-mono-tabular text-[#1D4ED8] font-bold">
                  {roomLevel}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={roomLevel}
                aria-label="Riverbero stanza studio"
                onChange={(e) => onChangeRoomLevel(Number(e.target.value))}
                className="krono-slider w-full"
              />
              <select
                value={roomImpulse}
                aria-label="Tipo di ambiente studio"
                onChange={(e) => {
                  const nextId = e.target.value as RoomImpulseId;
                  setRoomImpulse(nextId);
                  void audioEngine.setRoomImpulse(nextId);
                }}
                className="mt-1 w-full h-8 px-2 rounded-[2px] border border-[#9DA5B2] bg-[#F8FAFC] text-[11px] font-mono-tabular text-[#1E293B] focus:border-[#2563EB] outline-none cursor-pointer"
              >
                {ROOM_IMPULSE_CATALOG.map((ir) => (
                  <option key={ir.id} value={ir.id}>
                    IR: {ir.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#1E293B] font-semibold">Swing Groove</span>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center rounded-[2px] border border-[#9DA5B2] bg-[#DCE1E9] overflow-hidden">
                    {(['1/16', '1/8'] as SwingDivision[]).map((div) => (
                      <button
                        key={div}
                        type="button"
                        onClick={() => onChangeSwingDivision(div)}
                        title={
                          div === '1/16'
                            ? 'Swing sui sedicesimi (Funk / House / Hip-Hop)'
                            : 'Swing sugli ottavi (Rock Shuffle / Jazz)'
                        }
                        className={`px-1.5 py-0.5 text-[10px] font-mono-tabular transition-colors cursor-pointer ${
                          swingDivision === div
                            ? 'bg-[#2563EB] text-white font-bold'
                            : 'text-slate-600 hover:bg-white/70'
                        }`}
                      >
                        {div}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono-tabular text-[#1D4ED8] font-bold w-8 text-right">
                    {swing}%
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={75}
                value={swing}
                aria-label="Percentuale di Swing"
                onChange={(e) => onChangeSwing(Number(e.target.value))}
                className="krono-slider w-full"
              />
            </div>
          </div>

          {/* Live Random Dynamic & Rhythmic Variations */}
          <div className="flex flex-col gap-2.5 bg-white border border-[#B3BAC4] rounded-[3px] p-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#1E293B] font-semibold">Variazione Dinamica</span>
                <span className="font-mono-tabular text-[#1D4ED8] font-bold">
                  {dynamicVariation}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={dynamicVariation}
                aria-label="Variazione dinamica random"
                onChange={(e) => onChangeDynamicVariation(Number(e.target.value))}
                className="krono-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#1E293B] font-semibold">Variazione Ritmica &amp; Fill</span>
                <span className="font-mono-tabular text-[#B45309] font-bold">
                  {rhythmVariation}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={rhythmVariation}
                aria-label="Variazione ritmica e fill random"
                onChange={(e) => onChangeRhythmVariation(Number(e.target.value))}
                className="krono-slider w-full"
              />
            </div>

            <span className="text-[11px] text-slate-500 leading-relaxed">
              Inserisce automaticamente ghost notes, aperture hi-hat, accenti e fill di fine frase mentre suoni.
            </span>
          </div>

          {/* Auto-synced Grid Length & Velocity Brush */}
          <div className="flex flex-col gap-2 bg-white border border-[#B3BAC4] rounded-[3px] p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#1E293B] font-semibold">Griglia</span>
              <span className="font-mono-tabular text-[#1D4ED8] font-bold text-[11px]">
                {stepCount} step · {beatsPerBar}/{beatUnit} ({subdivision})
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChangeBarMultiplier(1)}
                className={`h-8 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer ${
                  barMultiplier === 1
                    ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                    : 'bg-[#F8FAFC] border-[#CBD2DC] text-slate-700 hover:bg-[#EFF6FF]'
                }`}
              >
                1 Batt. ({beatsPerBar * stepsPerBeat})
              </button>
              <button
                type="button"
                disabled={beatsPerBar * stepsPerBeat * 2 > 64}
                onClick={() => onChangeBarMultiplier(2)}
                className={`h-8 rounded-[2px] border text-xs font-semibold transition-colors ${
                  beatsPerBar * stepsPerBeat * 2 > 64
                    ? 'opacity-40 cursor-not-allowed bg-[#E2E8F0] border-[#CBD2DC] text-slate-500'
                    : barMultiplier === 2
                      ? 'bg-[#2563EB] text-white border-[#1D4ED8] cursor-pointer'
                      : 'bg-[#F8FAFC] border-[#CBD2DC] text-slate-700 hover:bg-[#EFF6FF] cursor-pointer'
                }`}
              >
                2 Batt. ({Math.min(64, beatsPerBar * stepsPerBeat * 2)})
              </button>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E2E8F0]">
              <span className="text-[#1E293B] font-semibold">Pennello Step</span>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                {brush === 'cycle'
                  ? 'Auto'
                  : brush === 'accent'
                    ? 'Vel 3'
                    : brush === 'ghost'
                      ? 'Vel 1'
                      : 'Vel 2'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'cycle', label: 'Cicla (Auto)' },
                  { id: 'normal', label: 'Normale' },
                  { id: 'accent', label: 'Accento / Rim' },
                  { id: 'ghost', label: 'Ghost Note' },
                ] as Array<{ id: BrushMode; label: string }>
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBrush(b.id)}
                  className={`h-8 px-2 rounded-[2px] border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    brush === b.id
                      ? b.id === 'accent'
                        ? 'bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]'
                        : 'bg-[#DBEAFE] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-[#F8FAFC] border-[#CBD2DC] text-slate-700 hover:bg-[#EFF6FF]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Page Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#E8ECF2] border border-[#CBD2DC] rounded-[3px] px-2.5 py-1.5">
          <div className="flex md:hidden items-center gap-1 flex-wrap">
            {Array.from({ length: mobileTotalPages }).map((_, p) => {
              const from = p * 8 + 1;
              const to = Math.min(stepCount, (p + 1) * 8);
              const hasPlayhead =
                isPlaying && currentStep >= p * 8 && currentStep < (p + 1) * 8;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setAutoFollow(false);
                    setMobilePage(p);
                  }}
                  className={`h-7 px-2.5 rounded-[2px] text-xs font-mono-tabular border transition-colors cursor-pointer ${
                    mobilePage === p
                      ? 'bg-[#2563EB] text-white border-[#1D4ED8] font-bold'
                      : hasPlayhead
                        ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1D4ED8]'
                        : 'bg-white border-[#B3BAC4] text-slate-700'
                  }`}
                >
                  {from}–{to}
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-2">
            <span className="text-xs text-slate-600 font-mono-tabular font-semibold">
              Griglia {stepCount} step
            </span>
            {desktopTotalPages > 1 && (
              <div className="flex items-center gap-1">
                {Array.from({ length: desktopTotalPages }).map((_, p) => {
                  const from = p * 16 + 1;
                  const to = Math.min(stepCount, (p + 1) * 16);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setAutoFollow(false);
                        setDesktopPage(p);
                      }}
                      className={`h-7 px-2.5 rounded-[2px] text-xs font-mono-tabular border transition-colors cursor-pointer ${
                        desktopPage === p
                          ? 'bg-[#2563EB] text-white border-[#1D4ED8] font-bold'
                          : 'bg-white border-[#B3BAC4] text-slate-700 hover:bg-[#EFF6FF]'
                      }`}
                    >
                      Step {from}–{to}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAutoFollow((v) => !v)}
            className={`h-7 px-2.5 rounded-[2px] text-xs font-semibold border transition-colors cursor-pointer ${
              autoFollow
                ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1D4ED8]'
                : 'bg-white border-[#B3BAC4] text-slate-600'
            }`}
          >
            Segui Playhead: {autoFollow ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Sequencer Tracks Grid */}
        <div className="flex flex-col gap-1.5">
          <div className="hidden md:grid grid-cols-[276px_1fr] lg:grid-cols-[316px_1fr] gap-3 items-center px-1">
            <span className="text-[10px] font-mono-tabular font-semibold text-slate-500">
              TRACCIA / CAMPIONE LIVE / MIX
            </span>
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${deskIndices.length}, minmax(0, 1fr))`,
              }}
            >
              {deskIndices.map((idx) => {
                const isCurr = isPlaying && currentStep === idx;
                return (
                  <div
                    key={idx}
                    className={`text-center text-[11px] font-mono-tabular ${
                      isCurr
                        ? 'text-[#2563EB] font-bold'
                        : idx % beatStepInterval === 0
                          ? 'text-[#1E293B] font-semibold'
                          : 'text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid md:hidden grid-cols-8 gap-1 px-1">
            {mobIndices.map((idx) => {
              const isCurr = isPlaying && currentStep === idx;
              return (
                <div
                  key={idx}
                  className={`text-center text-[11px] font-mono-tabular ${
                    isCurr
                      ? 'text-[#2563EB] font-bold'
                      : idx % beatStepInterval === 0
                        ? 'text-[#1E293B] font-semibold'
                        : 'text-slate-400'
                  }`}
                >
                  {idx + 1}
                </div>
              );
            })}
          </div>

          {tracks.map((track) => {
            const anySolo = tracks.some((t) => t.solo);
            const isSilenced = track.muted || (anySolo && !track.solo);
            const customName = customVoices[track.id];
            const isLoadingSample = Boolean(loadingVoices[track.id]);
            const slotInfo = getTrackSampleSlotInfo(track.id);
            const sampleTooltip = customName
              ? `Campione attivo (${slotInfo.index > 0 ? `${slotInfo.index}/${slotInfo.total}` : 'Custom'}): ${customName} — Clicca per ascoltare`
              : `Kit predefinito — Usa le frecce < > per cambiare campione dal vivo`;

            return (
              <div
                key={track.id}
                className={`rounded-[3px] border p-2 transition-colors ${
                  isSilenced
                    ? 'border-[#CBD2DC] bg-[#E8ECF2] opacity-65'
                    : 'border-[#B3BAC4] bg-white'
                }`}
              >
                {/* Desktop Row Layout */}
                <div className="hidden md:grid grid-cols-[276px_1fr] lg:grid-cols-[316px_1fr] gap-3 items-center">
                  <div className="flex flex-col gap-1.5 pr-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => auditionVoice(track.id, track.volume)}
                        title={sampleTooltip}
                        className="flex items-center gap-2 text-left group cursor-pointer min-w-0 flex-1"
                      >
                        <span
                          className={`w-7 h-7 rounded-[2px] border font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                            customName
                              ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1D4ED8]'
                              : 'bg-[#EFF2F6] border-[#9DA5B2] text-[#1E293B] group-hover:border-[#2563EB] group-hover:text-[#1D4ED8]'
                          }`}
                        >
                          {isLoadingSample ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                          ) : (
                            track.shortName
                          )}
                        </span>
                        <span
                          className={`text-xs font-semibold truncate transition-colors ${
                            customName
                              ? 'text-[#1D4ED8]'
                              : 'text-[#1E293B] group-hover:text-[#2563EB]'
                          }`}
                        >
                          {customName ? customName : track.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void cycleTrackSample(track.id, -1)}
                          title="Campione precedente (cambia mentre suona)"
                          aria-label={`Campione precedente per ${track.name}`}
                          className="w-6 h-6 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-700 hover:text-[#1D4ED8] hover:border-[#2563EB] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void cycleTrackSample(track.id, 1)}
                          title="Campione successivo (cambia mentre suona)"
                          aria-label={`Campione successivo per ${track.name}`}
                          className="w-6 h-6 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-700 hover:text-[#1D4ED8] hover:border-[#2563EB] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMute(track.id)}
                          aria-label={`Mute ${track.name}`}
                          className={`w-6 h-6 rounded-[2px] text-[10px] font-mono-tabular font-bold border transition-colors cursor-pointer ${
                            track.muted
                              ? 'bg-[#DC2626] border-[#B91C1C] text-white'
                              : 'bg-[#F8FAFC] border-[#B3BAC4] text-slate-600 hover:bg-[#FEE2E2]'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSolo(track.id)}
                          aria-label={`Solo ${track.name}`}
                          className={`w-6 h-6 rounded-[2px] text-[10px] font-mono-tabular font-bold border transition-colors cursor-pointer ${
                            track.solo
                              ? 'bg-[#D97706] border-[#B45309] text-white'
                              : 'bg-[#F8FAFC] border-[#B3BAC4] text-slate-600 hover:bg-[#FEF3C7]'
                          }`}
                        >
                          S
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(track.volume * 100)}
                        aria-label={`Volume ${track.name}`}
                        onChange={(e) =>
                          setTrackVolume(track.id, Number(e.target.value) / 100)
                        }
                        className="krono-slider flex-1"
                      />
                      <span className="text-[10px] font-mono-tabular text-slate-500 w-7 text-right shrink-0">
                        {customName
                          ? slotInfo.index > 0
                            ? `${slotInfo.index}/${slotInfo.total}`
                            : 'WAV'
                          : 'Kit'}
                      </span>
                      <button
                        type="button"
                        onClick={() => openSampleBrowser(track.id)}
                        title="Apri libreria campioni WAV Free"
                        aria-label={`Libreria WAV per ${track.name}`}
                        className="w-6 h-6 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-600 hover:text-[#1D4ED8] hover:border-[#2563EB] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        <Library className="w-3 h-3" />
                      </button>
                      {customName ? (
                        <button
                          type="button"
                          onClick={() => handleResetCustomSample(track.id)}
                          title="Ripristina suono del Kit attivo"
                          className="w-6 h-6 rounded-[2px] border border-[#2563EB] bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerSampleUpload(track.id)}
                          title="Carica campione WAV/MP3 personale"
                          className="w-6 h-6 rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-600 hover:text-[#1D4ED8] hover:border-[#2563EB] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <Upload className="w-3 h-3" />
                        </button>
                      )}
                      {polyrhythmOpen && (
                        <div className="flex items-center gap-0.5 bg-[#EFF2F6] border border-[#9DA5B2] rounded-[2px] px-1 py-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setTrackLength(track.id, track.trackSteps - 1)}
                            aria-label={`Riduci step ${track.name}`}
                            className="p-0.5 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-[10px] font-mono-tabular font-bold text-[#1D4ED8] w-4 text-center">
                            {track.trackSteps}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTrackLength(track.id, track.trackSteps + 1)}
                            aria-label={`Aumenta step ${track.name}`}
                            className="p-0.5 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className="grid gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${deskIndices.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {deskIndices.map((idx) =>
                      renderStepCell(
                        track,
                        idx,
                        isPlaying && currentStep === idx
                      )
                    )}
                  </div>
                </div>

                {/* Mobile Stacked Layout */}
                <div className="flex md:hidden flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => auditionVoice(track.id, track.volume)}
                      className="flex items-center gap-2 text-left min-w-0 cursor-pointer flex-1"
                    >
                      <span className="w-8 h-8 rounded-[2px] bg-[#EFF2F6] border border-[#9DA5B2] font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 text-[#1D4ED8]">
                        {isLoadingSample ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                        ) : (
                          track.shortName
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#1E293B] truncate">
                          {track.name}
                        </div>
                        <div
                          className={`text-[10px] font-mono-tabular truncate ${
                            customName ? 'text-[#1D4ED8] font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {customName
                            ? `${slotInfo.index > 0 ? `${slotInfo.index}/${slotInfo.total} · ` : ''}${customName}`
                            : 'Kit attivo'}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void cycleTrackSample(track.id, -1)}
                        aria-label={`Campione precedente per ${track.name}`}
                        className="min-w-[32px] min-h-[34px] rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-700 hover:text-[#1D4ED8] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void cycleTrackSample(track.id, 1)}
                        aria-label={`Campione successivo per ${track.name}`}
                        className="min-w-[32px] min-h-[34px] rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-700 hover:text-[#1D4ED8] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openSampleBrowser(track.id)}
                        aria-label={`Libreria WAV per ${track.name}`}
                        className="min-w-[32px] min-h-[34px] rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-600 hover:text-[#1D4ED8] flex items-center justify-center cursor-pointer"
                      >
                        <Library className="w-3.5 h-3.5" />
                      </button>
                      {customName ? (
                        <button
                          type="button"
                          onClick={() => handleResetCustomSample(track.id)}
                          className="min-w-[32px] min-h-[34px] rounded-[2px] border border-[#2563EB] bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerSampleUpload(track.id)}
                          className="min-w-[32px] min-h-[34px] rounded-[2px] border border-[#B3BAC4] bg-[#F8FAFC] text-slate-600 flex items-center justify-center cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleMute(track.id)}
                        className={`min-w-[32px] min-h-[34px] rounded-[2px] text-xs font-mono-tabular font-bold border cursor-pointer ${
                          track.muted
                            ? 'bg-[#DC2626] border-[#B91C1C] text-white'
                            : 'bg-[#F8FAFC] border-[#B3BAC4] text-slate-600'
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSolo(track.id)}
                        className={`min-w-[32px] min-h-[34px] rounded-[2px] text-xs font-mono-tabular font-bold border cursor-pointer ${
                          track.solo
                            ? 'bg-[#D97706] border-[#B45309] text-white'
                            : 'bg-[#F8FAFC] border-[#B3BAC4] text-slate-600'
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  {polyrhythmOpen && (
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-[10px] font-mono-tabular text-slate-500">Step traccia:</span>
                      <div className="flex items-center gap-1 bg-[#EFF2F6] border border-[#9DA5B2] rounded-[2px] px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => setTrackLength(track.id, track.trackSteps - 1)}
                          className="p-1 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-[11px] font-mono-tabular font-bold text-[#1D4ED8] w-5 text-center">
                          {track.trackSteps}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTrackLength(track.id, track.trackSteps + 1)}
                          className="p-1 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-8 gap-1">
                    {mobIndices.map((idx) =>
                      renderStepCell(
                        track,
                        idx,
                        isPlaying && currentStep === idx
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {browserModalOpen && (
        <FreeSampleBrowserModal
          isOpen={browserModalOpen}
          initialTrack={browserTrack}
          customVoices={customVoices}
          onClose={() => setBrowserModalOpen(false)}
          onAssigned={(voice, sampleLabel) => {
            setCustomVoices((prev) => ({ ...prev, [voice]: sampleLabel }));
            const targetVol = tracks.find((t) => t.id === voice)?.volume ?? 0.85;
            auditionVoice(voice, targetVol, 2);
          }}
          onResetVoice={handleResetCustomSample}
          onUploadLocalFile={triggerSampleUpload}
        />
      )}
    </section>
  );
});
