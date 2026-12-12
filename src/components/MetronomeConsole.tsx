import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Minus,
  Plus,
  Volume2,
  VolumeX,
  Hand,
  TrendingUp,
  EyeOff,
  Lock,
  Pencil,
} from 'lucide-react';
import {
  BeatAccent,
  MetronomeConfig,
  MetronomeKitId,
  Subdivision,
  TempoTrainerConfig,
  TempoVariationMode,
} from '../types/audio';
import { SchedulerLiveState } from '../hooks/useKronoScheduler';

interface MetronomeConsoleProps {
  bpm: number;
  onChangeBpm: (next: number) => void;
  metronome: MetronomeConfig;
  onChangeMetronome: (updater: (prev: MetronomeConfig) => MetronomeConfig) => void;
  trainer: TempoTrainerConfig;
  onChangeTrainer: (updater: (prev: TempoTrainerConfig) => TempoTrainerConfig) => void;
  live: SchedulerLiveState;
  onTogglePlay: () => void;
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  isVisible?: boolean;
}

const METRONOME_KITS: Array<{ id: MetronomeKitId; label: string; desc: string }> = [
  { id: 'woodblock', label: 'Legno / Clave', desc: 'Risonanza naturale in palissandro' },
  { id: 'mechanical', label: 'Meccanico', desc: 'Scappamento classico con campanello' },
  { id: 'rimshot', label: 'Rimshot Studio', desc: 'Bacchetta su bordo rullante' },
  { id: 'cyber', label: 'Cyber Pulse', desc: 'Impulso armonico digitale' },
];

const TIME_SIGNATURES: Array<{ num: number; den: 4 | 8 | 16; label: string }> = [
  { num: 2, den: 4, label: '2/4' },
  { num: 3, den: 4, label: '3/4' },
  { num: 4, den: 4, label: '4/4' },
  { num: 5, den: 4, label: '5/4' },
  { num: 6, den: 8, label: '6/8' },
  { num: 7, den: 8, label: '7/8' },
  { num: 9, den: 8, label: '9/8' },
  { num: 12, den: 8, label: '12/8' },
];

const SUBDIVISIONS: Array<{ id: Subdivision; label: string; ratio: string }> = [
  { id: '1/4', label: 'Quarti', ratio: '1x' },
  { id: '1/8', label: 'Ottavi', ratio: '2x' },
  { id: '1/8T', label: 'Terzine', ratio: '3x' },
  { id: '1/16', label: 'Sedicesimi', ratio: '4x' },
  { id: '1/8D', label: 'Ottavo Punt.', ratio: '3:4' },
  { id: '5', label: 'Quintuple', ratio: '5x' },
];

const ACCENT_CYCLE: BeatAccent[] = ['accent', 'normal', 'soft', 'mute'];

function getTempoMarking(bpm: number): string {
  if (bpm < 45) return 'Grave';
  if (bpm < 60) return 'Largo';
  if (bpm < 72) return 'Adagio';
  if (bpm < 96) return 'Andante';
  if (bpm < 116) return 'Moderato';
  if (bpm < 140) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  return 'Presto';
}

interface NumericFieldProps {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className?: string;
}

const NumericField: React.FC<NumericFieldProps> = ({
  value,
  min,
  max,
  onCommit,
  className,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const parsed = parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
        setDraft(cleaned);
        const parsed = parseInt(cleaned, 10);
        if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
          onCommit(parsed);
        }
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
          setFocused(false);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
};

export const MetronomeConsole: React.FC<MetronomeConsoleProps> = React.memo(({
  bpm,
  onChangeBpm,
  metronome,
  onChangeMetronome,
  trainer,
  onChangeTrainer,
  live,
  onTogglePlay,
  drumEnabled,
  onToggleDrumEnabled,
  isVisible = true,
}) => {
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(bpm));
  const [tapCount, setTapCount] = useState(0);
  const bpmInputRef = useRef<HTMLInputElement>(null);
  const selectAllOnEditRef = useRef<boolean>(true);
  const tapTimesRef = useRef<number[]>([]);
  const tapResetTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!editingBpm) {
      setBpmDraft(String(bpm));
    }
  }, [bpm, editingBpm]);

  useEffect(() => {
    if (!editingBpm) return;
    const input = bpmInputRef.current;
    if (!input) return;
    input.focus();
    if (selectAllOnEditRef.current) {
      input.select();
    } else {
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  }, [editingBpm]);

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;

    if (taps.length > 0 && now - taps[taps.length - 1] > 2400) {
      tapTimesRef.current = [now];
      setTapCount(1);
      return;
    }

    taps.push(now);
    if (taps.length > 8) taps.shift();
    setTapCount(taps.length);

    if (taps.length >= 2) {
      let total = 0;
      for (let i = 1; i < taps.length; i++) {
        total += taps[i] - taps[i - 1];
      }
      const avgMs = total / (taps.length - 1);
      const calculated = Math.round(60000 / avgMs);
      const clamped = Math.max(20, Math.min(360, calculated));
      onChangeBpm(clamped);
    }

    if (tapResetTimerRef.current) window.clearTimeout(tapResetTimerRef.current);
    tapResetTimerRef.current = window.setTimeout(() => {
      setTapCount(0);
    }, 2500);
  }, [onChangeBpm]);

  // Keyboard shortcuts: T for Tap Tempo, 0-9 / Numpad to type BPM directly (only when visible), +/- to step BPM
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleTapTempo();
        return;
      }

      if (isVisible && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        selectAllOnEditRef.current = false;
        setBpmDraft(e.key);
        setEditingBpm(true);
        return;
      }

      if (e.key === '+' || e.code === 'NumpadAdd') {
        e.preventDefault();
        onChangeBpm(Math.min(360, bpm + 1));
        return;
      }

      if (e.key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        onChangeBpm(Math.max(20, bpm - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTapTempo, bpm, onChangeBpm, isVisible]);

  const commitBpmDraft = () => {
    setEditingBpm(false);
    const parsed = parseInt(bpmDraft, 10);
    if (!Number.isNaN(parsed)) {
      onChangeBpm(Math.max(20, Math.min(360, parsed)));
    } else {
      setBpmDraft(String(bpm));
    }
  };

  const setTimeSignature = (num: number, den: 4 | 8 | 16) => {
    const isCompound = den === 8 && num >= 6 && num % 3 === 0;
    onChangeMetronome((prev) => {
      const nextAccents: BeatAccent[] = [];
      for (let i = 0; i < num; i++) {
        if (i === 0) nextAccents.push('accent');
        else if (isCompound) nextAccents.push(i % 3 === 0 ? 'normal' : 'soft');
        else if (num === 5) nextAccents.push(i === 3 ? 'normal' : 'soft');
        else if (num === 7) nextAccents.push(i === 2 || i === 4 ? 'normal' : 'soft');
        else nextAccents.push('normal');
      }
      return {
        ...prev,
        beatsPerBar: num,
        beatUnit: den,
        beatAccents: nextAccents,
      };
    });
  };

  const cycleBeatAccent = (idx: number) => {
    onChangeMetronome((prev) => {
      const next = [...prev.beatAccents];
      const curr = next[idx] ?? 'normal';
      const nextVal = ACCENT_CYCLE[(ACCENT_CYCLE.indexOf(curr) + 1) % ACCENT_CYCLE.length];
      next[idx] = nextVal;
      return { ...prev, beatAccents: next };
    });
  };

  return (
    <section
      id="metronomo"
      aria-label="Console Metronomo"
      className="rounded-[3px] border border-[#7B8390] bg-[#EFF2F6] shadow-sm overflow-hidden text-[#181C22]"
    >
      {/* Band-in-a-Box Royal Blue Module Header */}
      <div className="bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3A8A]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-display font-bold tracking-wide">
            Motore Metronomo &amp; Tempo Trainer
          </span>
          <span aria-hidden="true" className="text-blue-200/70">·</span>
          <span className="font-mono-tabular text-blue-100">{getTempoMarking(bpm)}</span>
          <span aria-hidden="true" className="text-blue-200/70">·</span>
          <span className="font-mono-tabular text-blue-100">
            Battuta {live.isPlaying ? live.currentBar : 1}
          </span>
          {live.isPlaying && live.isGapMuted && (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#FEF3C7] text-[#92400E] font-bold text-[10px]">
              Silenzio Attivo
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeMetronome((p) => ({ ...p, enabled: !p.enabled }))
            }
            className={`h-7 px-2.5 rounded-[2px] text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              metronome.enabled
                ? 'bg-white text-[#1E3A8A] border-white shadow-xs'
                : 'bg-white/10 border-white/25 text-blue-100 hover:bg-white/20'
            }`}
          >
            {metronome.enabled ? <Volume2 className="w-3.5 h-3.5 text-[#16A34A]" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>Click {metronome.enabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDrumEnabled}
            className={`h-7 px-2.5 rounded-[2px] text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drumEnabled
                ? 'bg-white text-[#1E3A8A] border-white shadow-xs'
                : 'bg-white/10 border-white/25 text-blue-100 hover:bg-white/20'
            }`}
          >
            Drum {drumEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="p-3.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left/Center Focal Anchor: BPM LCD & Beat Matrix */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-[#CBD2DC] pb-4 lg:pb-0 lg:pr-5">
          {/* Authentic Dark LCD BPM Readout Strip + Stepper Controls */}
          <div className="bg-[#1E232A] border border-[#111419] rounded-[3px] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-white">
            <div className="flex items-baseline gap-3">
              {editingBpm ? (
                <input
                  ref={bpmInputRef}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  aria-label="Inserisci BPM"
                  value={bpmDraft}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                    setBpmDraft(cleaned);
                  }}
                  onBlur={commitBpmDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.code === 'NumpadEnter') {
                      e.preventDefault();
                      commitBpmDraft();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setBpmDraft(String(bpm));
                      setEditingBpm(false);
                    }
                  }}
                  className="w-36 bg-[#13171D] border border-[#38BDF8] rounded-[2px] px-2.5 py-0.5 text-5xl font-mono-tabular font-bold text-[#38BDF8] outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    selectAllOnEditRef.current = true;
                    setBpmDraft(String(bpm));
                    setEditingBpm(true);
                  }}
                  title="Clicca o digita dal tastierino numerico per impostare i BPM"
                  className="text-left group cursor-text focus-visible:outline-2 focus-visible:outline-[#38BDF8] rounded flex items-baseline gap-2"
                >
                  <span className="text-5xl sm:text-6xl font-mono-tabular font-bold tracking-tight text-[#38BDF8] group-hover:text-[#7DD3FC] transition-colors">
                    {bpm}
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#7DD3FC] transition-colors self-center" />
                </button>
              )}
              <div className="flex flex-col">
                <span className="text-xs font-mono-tabular tracking-widest text-slate-300 font-semibold">
                  BPM
                </span>
                <span className="text-xs text-[#93C5FD] font-mono-tabular">
                  {metronome.beatsPerBar}/{metronome.beatUnit}
                </span>
              </div>
            </div>

            {/* Fine & Coarse BPM Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeBpm(Math.max(20, bpm - 5))}
                aria-label="Diminuisci 5 BPM"
                className="min-w-[40px] min-h-[38px] px-2 rounded-[2px] border border-[#526074] bg-[#2D3644] hover:bg-[#3B4758] text-white text-xs font-mono-tabular font-semibold transition-colors cursor-pointer"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.max(20, bpm - 1))}
                aria-label="Diminuisci 1 BPM"
                className="min-w-[40px] min-h-[38px] flex items-center justify-center rounded-[2px] border border-[#526074] bg-[#2D3644] hover:bg-[#3B4758] text-white transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.min(360, bpm + 1))}
                aria-label="Aumenta 1 BPM"
                className="min-w-[40px] min-h-[38px] flex items-center justify-center rounded-[2px] border border-[#526074] bg-[#2D3644] hover:bg-[#3B4758] text-white transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.min(360, bpm + 5))}
                aria-label="Aumenta 5 BPM"
                className="min-w-[40px] min-h-[38px] px-2 rounded-[2px] border border-[#526074] bg-[#2D3644] hover:bg-[#3B4758] text-white text-xs font-mono-tabular font-semibold transition-colors cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          {/* Continuous BPM Slider */}
          <div className="flex flex-col gap-1.5 bg-white border border-[#B3BAC4] rounded-[3px] px-3 py-2.5">
            <input
              type="range"
              min={20}
              max={360}
              value={bpm}
              aria-label="Regola BPM"
              onChange={(e) => onChangeBpm(Number(e.target.value))}
              className="krono-slider w-full"
            />
            <div className="flex justify-between text-[11px] font-mono-tabular text-slate-500">
              <span>20 BPM</span>
              <span>120 BPM</span>
              <span>240 BPM</span>
              <span>360 BPM</span>
            </div>
          </div>

          {/* Interactive Beat Matrix & Visual Pulse */}
          <div className="flex flex-col gap-2 bg-white border border-[#B3BAC4] rounded-[3px] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-[#1E293B]">
                Accenti per battuta (clicca per modificare)
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                Rosso: Accento · Blu: Normale · Basso: Ghost
              </span>
            </div>
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${Math.min(metronome.beatsPerBar, 8)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: metronome.beatsPerBar }).map((_, idx) => {
                const accent = metronome.beatAccents[idx] ?? 'normal';
                const isActive = live.isPlaying && live.currentBeat === idx;

                const barHeightClass =
                  accent === 'accent'
                    ? 'h-9'
                    : accent === 'normal'
                      ? 'h-6'
                      : accent === 'soft'
                        ? 'h-3.5'
                        : 'h-1.5';

                const activeBg =
                  accent === 'accent'
                    ? 'bg-[#DC2626] border-[#B91C1C]'
                    : accent === 'mute'
                      ? 'bg-slate-400 border-slate-500'
                      : 'bg-[#2563EB] border-[#1D4ED8]';

                const idleBg =
                  accent === 'accent'
                    ? 'bg-[#FCA5A5] border-[#F87171]'
                    : accent === 'mute'
                      ? 'bg-[#E2E8F0] border-[#CBD5E1]'
                      : 'bg-[#93C5FD] border-[#60A5FA]';

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => cycleBeatAccent(idx)}
                    aria-label={`Beat ${idx + 1}: ${accent}`}
                    className={`min-h-[54px] rounded-[3px] border flex flex-col items-center justify-end p-1.5 transition-transform duration-75 cursor-pointer ${
                      isActive
                        ? 'border-[#2563EB] bg-[#DBEAFE] scale-[1.03]'
                        : 'border-[#CBD2DC] bg-[#F8FAFC] hover:border-[#93C5FD]'
                    }`}
                  >
                    <div
                      className={`w-full rounded-[2px] border transition-all duration-75 ${barHeightClass} ${
                        isActive ? activeBg : idleBg
                      }`}
                    />
                    <span
                      className={`mt-1 text-[10px] font-mono-tabular leading-none ${
                        isActive ? 'text-[#1E3A8A] font-bold' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Actions Row: Play/Stop + Tap Tempo */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className={`min-h-[44px] rounded-[3px] border font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                live.isPlaying
                  ? 'bg-[#DC2626] border-[#B91C1C] text-white hover:bg-[#B91C1C]'
                  : 'bg-[#16A34A] border-[#15803D] text-white hover:bg-[#15803D]'
              }`}
            >
              {live.isPlaying ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Ferma</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Avvia</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleTapTempo}
              className="min-h-[44px] rounded-[3px] border border-[#9DA5B2] biab-toolbar-bg hover:border-[#2563EB] text-[#1E293B] hover:text-[#1D4ED8] active:scale-[0.98] font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Hand className="w-4 h-4 text-[#2563EB]" />
              <span>
                Tap Tempo{tapCount > 1 ? ` (${tapCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Sound Kit, Meter, Subdivisions & Tempo Trainer */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Metronome Sample Kit & Volume */}
          <div className="flex flex-col gap-2 bg-white border border-[#B3BAC4] rounded-[3px] p-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#1E293B]">
                Suono Campionato Metronomo
              </label>
              <span className="text-xs font-mono-tabular font-semibold text-[#1D4ED8]">
                Vol {Math.round(metronome.volume * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {METRONOME_KITS.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() =>
                    onChangeMetronome((prev) => ({ ...prev, kit: kit.id }))
                  }
                  className={`min-h-[42px] px-2.5 py-1.5 rounded-[2px] border text-left transition-colors cursor-pointer ${
                    metronome.kit === kit.id
                      ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1E3A8A]'
                      : 'bg-[#F8FAFC] border-[#CBD2DC] text-slate-700 hover:border-[#93C5FD]'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap truncate">
                    {kit.label}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {kit.desc}
                  </div>
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(metronome.volume * 100)}
              aria-label="Volume Metronomo"
              onChange={(e) =>
                onChangeMetronome((prev) => ({
                  ...prev,
                  volume: Number(e.target.value) / 100,
                }))
              }
              className="krono-slider w-full mt-1"
            />
          </div>

          {/* Time Signature & Subdivision */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border border-[#B3BAC4] rounded-[3px] p-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1E293B]">
                Metro (Time Signature)
              </span>
              <div className="grid grid-cols-4 gap-1">
                {TIME_SIGNATURES.map((ts) => {
                  const active =
                    metronome.beatsPerBar === ts.num &&
                    metronome.beatUnit === ts.den;
                  return (
                    <button
                      key={ts.label}
                      type="button"
                      onClick={() => setTimeSignature(ts.num, ts.den)}
                      className={`min-h-[34px] rounded-[2px] text-xs font-mono-tabular font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                          : 'bg-[#F8FAFC] text-slate-700 border-[#CBD2DC] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      {ts.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1E293B]">
                Suddivisione
              </span>
              <div className="grid grid-cols-3 gap-1">
                {SUBDIVISIONS.map((sub) => {
                  const active = metronome.subdivision === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        onChangeMetronome((prev) => ({
                          ...prev,
                          subdivision: sub.id,
                        }))
                      }
                      className={`min-h-[34px] px-1 rounded-[2px] text-xs font-mono-tabular border transition-colors flex flex-col items-center justify-center cursor-pointer ${
                        active
                          ? 'bg-[#DBEAFE] text-[#1D4ED8] border-[#2563EB] font-bold'
                          : 'bg-[#F8FAFC] text-slate-700 border-[#CBD2DC] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      <span className="leading-tight">{sub.id}</span>
                      <span className="text-[9px] text-slate-500 leading-tight">
                        {sub.ratio}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tempo Variations / Trainer */}
          <div className="flex flex-col gap-2.5 bg-white border border-[#B3BAC4] rounded-[3px] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1E293B]">
                Variazioni di BPM &amp; Trainer
              </span>
              <div className="flex items-center gap-0.5 p-0.5 rounded-[2px] bg-[#DCE1E9] border border-[#9DA5B2]">
                {(
                  [
                    { id: 'fixed', label: 'Fisso', icon: Lock },
                    { id: 'ramp', label: 'Ramp', icon: TrendingUp },
                    { id: 'gap', label: 'Gap', icon: EyeOff },
                  ] as Array<{
                    id: TempoVariationMode;
                    label: string;
                    icon: React.FC<{ className?: string }>;
                  }>
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = trainer.mode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        onChangeTrainer((prev) => ({ ...prev, mode: mode.id }))
                      }
                      className={`px-2 py-1 rounded-[2px] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? mode.id === 'gap'
                            ? 'bg-[#D97706] text-white'
                            : 'bg-[#2563EB] text-white'
                          : 'text-slate-600 hover:bg-white/80'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {trainer.mode === 'fixed' && (
              <p className="text-xs text-slate-600 leading-relaxed">
                Tempo bloccato su <strong className="font-mono-tabular text-[#0F172A]">{bpm} BPM</strong>. Usa{' '}
                <strong className="text-[#1D4ED8]">Ramp</strong> per accelerare progressivamente base, batteria e metronomo o{' '}
                <strong className="text-[#B45309]">Gap</strong> per allenare il senso del tempo su battute mute.
              </p>
            )}

            {trainer.mode === 'ramp' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                  <span>Inizio BPM</span>
                  <NumericField
                    value={trainer.rampStartBpm}
                    min={20}
                    max={360}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampStartBpm: val }))
                    }
                    className="h-8 px-2 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                  <span>Target BPM</span>
                  <NumericField
                    value={trainer.rampTargetBpm}
                    min={20}
                    max={360}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampTargetBpm: val }))
                    }
                    className="h-8 px-2 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#1D4ED8] focus:border-[#2563EB] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                  <span>Passo (+BPM)</span>
                  <NumericField
                    value={trainer.rampStepBpm}
                    min={1}
                    max={30}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampStepBpm: val }))
                    }
                    className="h-8 px-2 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                  <span>Ogni N Battute</span>
                  <NumericField
                    value={trainer.rampEveryBars}
                    min={1}
                    max={32}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampEveryBars: val }))
                    }
                    className="h-8 px-2 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] outline-none"
                  />
                </label>
              </div>
            )}

            {trainer.mode === 'gap' && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                    <span>Battute Attive (Band ON)</span>
                    <NumericField
                      value={trainer.gapPlayBars}
                      min={1}
                      max={16}
                      onCommit={(val) =>
                        onChangeTrainer((p) => ({ ...p, gapPlayBars: val }))
                      }
                      className="h-8 px-2.5 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#15803D] focus:border-[#2563EB] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                    <span>Battute in Silenzio</span>
                    <NumericField
                      value={trainer.gapMuteBars}
                      min={1}
                      max={16}
                      onCommit={(val) =>
                        onChangeTrainer((p) => ({ ...p, gapMuteBars: val }))
                      }
                      className="h-8 px-2.5 rounded-[2px] bg-[#F8FAFC] border border-[#9DA5B2] font-mono-tabular text-xs font-semibold text-[#B45309] focus:border-[#2563EB] outline-none"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>Durante il silenzio:</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeTrainer((p) => ({
                        ...p,
                        gapScope: p.gapScope === 'keep_click' ? 'all' : 'keep_click',
                      }))
                    }
                    className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold cursor-pointer transition-colors ${
                      trainer.gapScope === 'keep_click'
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                        : 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]'
                    }`}
                  >
                    {trainer.gapScope === 'keep_click'
                      ? 'Solo Band muta (Tieni Click)'
                      : 'Silenzio Totale (Band + Click)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
});
