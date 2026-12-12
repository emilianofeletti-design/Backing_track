import { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/sampleEngine';
import { bandEngine } from '../audio/bandEngine';
import {
  getBassEventForStep,
  getChordVoicing,
  getCompEventForStep,
  parseChordSymbol,
  resolveAutoStyles,
  transposeChordSymbol,
} from '../audio/harmony';
import {
  BackingTrackConfig,
  ChordSlot,
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  MelodyPlaybackConfig,
  MetronomeConfig,
  StepVelocity,
  Subdivision,
  SwingDivision,
  TempoTrainerConfig,
} from '../types/audio';
import type { MelodyNoteEvent } from '../audio/musicXmlLoader';
import type { DirectMidiTimeline } from '../audio/midiScoreLoader';

export interface SchedulerMelodyTrack {
  notes: MelodyNoteEvent[];
  totalBeats: number;
}

export type LiveVariationTag = 'fill' | 'rhythm' | 'dynamic' | null;

interface VisualTickEvent {
  time: number;
  beat: number;
  sub: number;
  bar: number;
  step: number;
  isGapMuted: boolean;
  gapPhaseBar: number;
  gapPhaseTotal: number;
  rampBarsRemaining: number;
  rampTargetReached: boolean;
  isCountingIn: boolean;
  countInBeat: number;
  countInTotalBeats: number;
  variationTag: LiveVariationTag;
  activeSectionId: string | null;
  activeSectionName: string;
  activeChordId: string | null;
  activeChordSymbol: string | null;
  nextChordSymbol: string | null;
  barInSection: number;
}

export interface SchedulerLiveState {
  isPlaying: boolean;
  isCountingIn: boolean;
  countInBeat: number; // 1..beatsPerBar during count-in, 0 otherwise
  countInTotalBeats: number;
  currentBeat: number; // 0-indexed beat in bar, -1 when stopped
  currentSub: number;
  currentBar: number;
  currentStep: number; // 0-indexed master drum step, -1 when stopped
  isGapMuted: boolean;
  gapPhaseBar: number;
  gapPhaseTotal: number;
  rampBarsRemaining: number;
  rampTargetReached: boolean;
  variationTag: LiveVariationTag;
  activeSectionId: string | null;
  activeSectionName: string;
  activeChordId: string | null;
  activeChordSymbol: string | null;
  nextChordSymbol: string | null;
  barInSection: number;
}

interface UseKronoSchedulerProps {
  bpm: number;
  setBpm: React.Dispatch<React.SetStateAction<number>>;
  metronome: MetronomeConfig;
  trainer: TempoTrainerConfig;
  countInEnabled: boolean;
  drumEnabled: boolean;
  drumKit: DrumKitId;
  drumMasterVolume: number;
  stepCount: number;
  swing: number;
  swingDivision: SwingDivision;
  humanize: number;
  dynamicVariation: number;
  rhythmVariation: number;
  tracks: DrumTrack[];
  backing: BackingTrackConfig;
  clockResetKey: number;
  /** Optional parsed sheet music melody timeline (notes sorted by startBeat) */
  melodyTrack?: SchedulerMelodyTrack | null;
  melodyConfig?: MelodyPlaybackConfig;
  /** Direct multi-track GM SoundFont MIDI playback (bypasses BIAB chord generator & drum sequencer) */
  midiDirectMode?: boolean;
  midiDirectTimeline?: DirectMidiTimeline | null;
  /** When false (Drum Machine & Metronome collapsed), skips intermediate 16th-note React state commits for 4x smoother UI */
  trackSubSteps?: boolean;
}

type FillType =
  | 'tom_cascade'
  | 'snare_roll'
  | 'syncopated_kick_snare'
  | 'funk_pocket'
  | 'jazz_comp_fill'
  | 'cymbal_build';

interface BarPlan {
  fillType: FillType | null;
  fillStartStep: number;
  hadFillThisBar: boolean;
  crashOnBeatOne: boolean;
}

interface FlattenedChordSpan {
  sectionId: string;
  sectionName: string;
  repeatStart: number;
  start: number;
  end: number;
  steps: number;
  chord: ChordSlot;
}

interface ResolvedBackingStep {
  sectionId: string;
  sectionName: string;
  barInSection: number;
  chord: ChordSlot;
  nextChord: ChordSlot;
  stepInChord: number;
  chordTotalSteps: number;
}

interface CachedTimeline {
  sectionsRef: BackingTrackConfig['sections'];
  loopSectionId: string | null;
  stepsPerBeat: number;
  spans: FlattenedChordSpan[];
  totalSteps: number;
}

let cachedTimeline: CachedTimeline | null = null;

function getFlattenedTimeline(
  stepsPerBeat: number,
  backing: BackingTrackConfig
): { spans: FlattenedChordSpan[]; totalSteps: number } {
  if (
    cachedTimeline &&
    cachedTimeline.sectionsRef === backing.sections &&
    cachedTimeline.loopSectionId === backing.loopSectionId &&
    cachedTimeline.stepsPerBeat === stepsPerBeat
  ) {
    return { spans: cachedTimeline.spans, totalSteps: cachedTimeline.totalSteps };
  }

  const validSections = backing.sections.filter((sec) => sec.chords.length > 0);
  if (validSections.length === 0) {
    cachedTimeline = {
      sectionsRef: backing.sections,
      loopSectionId: backing.loopSectionId,
      stepsPerBeat,
      spans: [],
      totalSteps: 0,
    };
    return { spans: [], totalSteps: 0 };
  }

  const loopMatch = backing.loopSectionId
    ? validSections.find((sec) => sec.id === backing.loopSectionId)
    : undefined;

  const activeSections = loopMatch ? [loopMatch] : validSections;
  const spans: FlattenedChordSpan[] = [];
  let cursor = 0;

  for (const sec of activeSections) {
    const reps = loopMatch ? 1 : Math.max(1, Math.min(8, sec.repeats));
    for (let r = 0; r < reps; r++) {
      const repeatStart = cursor;
      for (const ch of sec.chords) {
        const steps = Math.max(1, Math.round(ch.beats * stepsPerBeat));
        spans.push({
          sectionId: sec.id,
          sectionName: sec.name,
          repeatStart,
          start: cursor,
          end: cursor + steps,
          steps,
          chord: ch,
        });
        cursor += steps;
      }
    }
  }

  cachedTimeline = {
    sectionsRef: backing.sections,
    loopSectionId: backing.loopSectionId,
    stepsPerBeat,
    spans,
    totalSteps: cursor,
  };
  return { spans, totalSteps: cursor };
}

function resolveBackingAtStep(
  stepIdx: number,
  stepsPerBeat: number,
  stepsPerBar: number,
  backing: BackingTrackConfig
): ResolvedBackingStep | null {
  const { spans, totalSteps } = getFlattenedTimeline(stepsPerBeat, backing);
  if (spans.length === 0 || totalSteps === 0) return null;

  const pos = ((stepIdx % totalSteps) + totalSteps) % totalSteps;

  // Binary search O(log N) across sorted non-overlapping chord spans
  let lo = 0;
  let hi = spans.length - 1;
  let matchIdx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const sp = spans[mid];
    if (pos < sp.start) {
      hi = mid - 1;
    } else if (pos >= sp.end) {
      lo = mid + 1;
    } else {
      matchIdx = mid;
      break;
    }
  }

  const cur = spans[matchIdx];
  const next = spans[(matchIdx + 1) % spans.length];
  const barInSection = Math.floor((pos - cur.repeatStart) / Math.max(1, stepsPerBar)) + 1;

  return {
    sectionId: cur.sectionId,
    sectionName: cur.sectionName,
    barInSection,
    chord: cur.chord,
    nextChord: next.chord,
    stepInChord: pos - cur.start,
    chordTotalSteps: cur.steps,
  };
}

/**
 * Binary search returning first index in sorted timeline events where startBeat >= minBeat - eps.
 */
function lowerBoundBeat<T extends { startBeat: number }>(items: T[], minBeat: number): number {
  let lo = 0;
  let hi = items.length;
  const target = minBeat - 0.0005;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].startBeat < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function mapGmDrumToVoice(gmNote: number): { voice: DrumTrackId; trim: number } {
  if (gmNote === 35 || gmNote === 36) return { voice: 'kick', trim: 1.0 };
  if (gmNote === 38 || gmNote === 40) return { voice: 'snare', trim: 0.95 };
  if (
    gmNote === 37 ||
    gmNote === 39 ||
    gmNote === 54 ||
    gmNote === 56 ||
    gmNote === 70 ||
    gmNote === 75 ||
    gmNote === 76 ||
    gmNote === 77
  ) {
    return { voice: 'clap', trim: 0.72 };
  }
  if (gmNote === 42 || gmNote === 44 || gmNote === 69) {
    return { voice: 'hihat_closed', trim: 0.85 };
  }
  if (gmNote === 46 || gmNote === 49 || gmNote === 52 || gmNote === 55 || gmNote === 57) {
    return { voice: 'hihat_open', trim: 0.82 };
  }
  if (gmNote === 41 || gmNote === 43) return { voice: 'tom_low', trim: 0.9 };
  if (gmNote === 45 || gmNote === 47 || gmNote === 48 || gmNote === 50) {
    return { voice: 'tom_mid', trim: 0.9 };
  }
  if (gmNote === 51 || gmNote === 53 || gmNote === 59) {
    return { voice: 'ride', trim: 0.85 };
  }
  return { voice: 'hihat_closed', trim: 0.52 };
}

export function getStepsPerBeatForSubdivision(sub: Subdivision): number {
  switch (sub) {
    case '1/4':
      return 1;
    case '1/8':
      return 2;
    case '1/8T':
      return 3;
    case '1/16':
      return 4;
    case '1/8D':
      return 4; // dotted 8th sits on 16th-note grid
    case '5':
      return 5;
  }
}

function pickRandomFillType(kit: DrumKitId): FillType {
  if (kit === 'acoustic') {
    const jazzTypes: FillType[] = [
      'jazz_comp_fill',
      'snare_roll',
      'cymbal_build',
      'syncopated_kick_snare',
    ];
    return jazzTypes[Math.floor(Math.random() * jazzTypes.length)];
  }
  const types: FillType[] = [
    'tom_cascade',
    'snare_roll',
    'syncopated_kick_snare',
    'funk_pocket',
    'cymbal_build',
  ];
  return types[Math.floor(Math.random() * types.length)];
}

function getFillHit(
  fillType: FillType,
  voice: DrumTrackId,
  fillStep: number,
  fillLen: number
): StepVelocity {
  const pos = fillLen <= 1 ? 1 : fillStep / (fillLen - 1);

  if (fillLen === 2) {
    if (fillType === 'tom_cascade') {
      if (fillStep === 0 && voice === 'tom_mid') return 3;
      if (fillStep === 1 && (voice === 'tom_low' || voice === 'kick')) {
        return voice === 'tom_low' ? 3 : 2;
      }
      return 0;
    }
    if (fillType === 'syncopated_kick_snare') {
      if (fillStep === 0 && voice === 'tom_mid') return 2;
      if (fillStep === 1 && (voice === 'tom_low' || voice === 'kick')) {
        return voice === 'tom_low' ? 3 : 2;
      }
      return 0;
    }
    if (fillType === 'jazz_comp_fill') {
      if (fillStep === 0 && voice === 'snare') return 2;
      if (fillStep === 1 && (voice === 'kick' || voice === 'ride')) return 2;
      return 0;
    }
  }

  if (fillType === 'jazz_comp_fill') {
    if (voice === 'snare') {
      if (fillStep === 0) return 2;
      if (fillStep === fillLen - 1) return 3;
      return fillStep % 2 === 1 ? 1 : 2;
    }
    if (voice === 'kick' && fillStep === Math.floor(fillLen / 2)) return 2;
    if (voice === 'tom_mid' && fillStep === fillLen - 2 && fillLen >= 3) return 2;
    if (voice === 'ride' && fillStep === 0) return 2;
    return 0;
  }

  if (fillType === 'cymbal_build') {
    if (voice === 'snare') {
      return fillStep === fillLen - 1 ? 3 : pos > 0.5 ? 2 : 1;
    }
    if (voice === 'kick' && (fillStep === 0 || fillStep === fillLen - 1)) return 2;
    if (voice === 'hihat_open' && fillStep === fillLen - 1) return 3;
    return 0;
  }

  if (fillType === 'tom_cascade') {
    if (fillStep === 0 && voice === 'snare') return 3;
    if (fillStep > 0 && pos < 0.52 && voice === 'tom_mid') return 3;
    if (pos >= 0.52 && pos < 0.85 && voice === 'tom_low') return 3;
    if (fillStep === fillLen - 1 && (voice === 'tom_low' || voice === 'kick')) {
      return voice === 'tom_low' ? 3 : 2;
    }
    return 0;
  }

  if (fillType === 'snare_roll') {
    if (voice === 'snare') {
      if (fillStep === fillLen - 1) return 3;
      return fillStep % 2 === 0 ? 2 : 1;
    }
    if (voice === 'kick' && fillStep === 0) return 2;
    return 0;
  }

  if (fillType === 'syncopated_kick_snare') {
    if (fillStep === 0 && voice === 'snare') return 3;
    if (fillStep === Math.floor(fillLen / 2) && voice === 'kick') return 3;
    if (fillStep === fillLen - 1 && (voice === 'tom_low' || voice === 'snare')) {
      return 3;
    }
    if (fillStep > 0 && fillStep < fillLen - 1 && fillStep % 2 === 1 && voice === 'tom_mid') {
      return 2;
    }
    return 0;
  }

  // funk_pocket
  if (voice === 'snare') {
    if (fillStep === 0) return 1;
    if (fillStep === fillLen - 1) return 3;
    return fillStep % 2 === 0 ? 2 : 1;
  }
  if (voice === 'kick' && (fillStep === 1 || fillStep === fillLen - 2)) return 2;
  if (voice === 'hihat_open' && fillStep === fillLen - 1) return 2;
  return 0;
}

const INITIAL_LIVE_STATE: SchedulerLiveState = {
  isPlaying: false,
  isCountingIn: false,
  countInBeat: 0,
  countInTotalBeats: 4,
  currentBeat: -1,
  currentSub: 0,
  currentBar: 1,
  currentStep: -1,
  isGapMuted: false,
  gapPhaseBar: 0,
  gapPhaseTotal: 0,
  rampBarsRemaining: 0,
  rampTargetReached: false,
  variationTag: null,
  activeSectionId: null,
  activeSectionName: '',
  activeChordId: null,
  activeChordSymbol: null,
  nextChordSymbol: null,
  barInSection: 1,
};

export function useKronoScheduler({
  bpm,
  setBpm,
  metronome,
  trainer,
  countInEnabled,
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
  clockResetKey,
  melodyTrack = null,
  melodyConfig,
  midiDirectMode = false,
  midiDirectTimeline = null,
  trackSubSteps = true,
}: UseKronoSchedulerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [live, setLive] = useState<SchedulerLiveState>(INITIAL_LIVE_STATE);

  // Mutable refs for sample-accurate scheduler access without re-creating timers
  const stateRef = useRef({
    bpm,
    metronome,
    trainer,
    countInEnabled,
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
    melodyTrack,
    melodyConfig,
    midiDirectMode,
    midiDirectTimeline,
    trackSubSteps,
  });

  stateRef.current = {
    bpm,
    metronome,
    trainer,
    countInEnabled,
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
    melodyTrack,
    melodyConfig,
    midiDirectMode,
    midiDirectTimeline,
    trackSubSteps,
  };

  // Single unified master step clock guarantees metronome, drums & backing band NEVER drift out of phase
  const clockRef = useRef<{
    running: boolean;
    timerId: number | ReturnType<typeof setInterval>;
    worker: Worker | null;
    workerUrl: string | null;
    rafId: number;
    nextStepTime: number;
    globalStep: number;
    countInStepsRemaining: number;
    countInTotalSteps: number;
    activeBpm: number;
    wasGapMuted: boolean;
    visualQueue: VisualTickEvent[];
    visualQueueHead: number;
    lastCommittedLive: SchedulerLiveState;
    barPlan: BarPlan;
    prevVoicing: number[] | null;
    lastChordKey: string | null;
    prevGuitarVoicing: number[] | null;
    lastGuitarChordKey: string | null;
  }>({
    running: false,
    timerId: 0,
    worker: null,
    workerUrl: null,
    rafId: 0,
    nextStepTime: 0,
    globalStep: 0,
    countInStepsRemaining: 0,
    countInTotalSteps: 0,
    activeBpm: bpm,
    wasGapMuted: false,
    visualQueue: [],
    visualQueueHead: 0,
    lastCommittedLive: INITIAL_LIVE_STATE,
    barPlan: {
      fillType: null,
      fillStartStep: 0,
      hadFillThisBar: false,
      crashOnBeatOne: false,
    },
    prevVoicing: null,
    lastChordKey: null,
    prevGuitarVoicing: null,
    lastGuitarChordKey: null,
  });

  const startTokenRef = useRef(0);

  // 280ms hardware lookahead cushions against GC / SVG scroll / OS jitter without perceptible transport latency
  const scheduleAheadTime = 0.28;
  const lookaheadIntervalMs = 25;

  const stopTimerSource = useCallback(() => {
    const clk = clockRef.current;
    if (clk.timerId) {
      clearInterval(clk.timerId);
      clk.timerId = 0;
    }
    if (clk.worker) {
      try {
        clk.worker.postMessage('stop');
        clk.worker.terminate();
      } catch {
        // Ignore worker shutdown error
      }
      clk.worker = null;
    }
    if (clk.workerUrl) {
      try {
        URL.revokeObjectURL(clk.workerUrl);
      } catch {
        // Ignore
      }
      clk.workerUrl = null;
    }
  }, []);

  const schedulerTick = useCallback(() => {
    const clk = clockRef.current;
    if (!clk.running) return;
    const ctx = audioEngine.ensureContext();
    const s = stateRef.current;

    const stepsPerBeat = getStepsPerBeatForSubdivision(s.metronome.subdivision);
    const stepsPerBar = Math.max(1, s.metronome.beatsPerBar * stepsPerBeat);
    const safeStepCount = Math.max(1, s.stepCount);

    // Graceful stall recovery: if OS sleep or extreme main-thread freeze left nextStepTime >180ms
    // behind real audio time, re-anchor cleanly instead of firing a machine-gun burst of late notes.
    if (clk.nextStepTime < ctx.currentTime - 0.18) {
      clk.nextStepTime = ctx.currentTime + 0.06;
    }

    let stepsScheduledThisTick = 0;
    while (
      clk.nextStepTime < ctx.currentTime + scheduleAheadTime &&
      stepsScheduledThisTick < 24
    ) {
      stepsScheduledThisTick += 1;
      // ── 0. Authentic Live Drummer Stick Count-In (1 full bar before Bar 1 Beat 1) ──
      if (clk.countInStepsRemaining > 0) {
        const countStepIdx = clk.countInTotalSteps - clk.countInStepsRemaining;
        const countBeat = Math.floor(countStepIdx / stepsPerBeat);
        const countSub = countStepIdx % stepsPerBeat;
        const curBpm = clk.activeBpm;
        const baseStepDur = 60 / curBpm / stepsPerBeat;
        const isCompoundCountIn =
          s.metronome.beatUnit === 8 &&
          s.metronome.beatsPerBar >= 6 &&
          s.metronome.beatsPerBar % 3 === 0;
        const countFastCompound = isCompoundCountIn && (s.metronome.beatsPerBar >= 9 || curBpm >= 165);

        if (countSub === 0 && (!countFastCompound || countBeat % 3 === 0)) {
          const hum = s.humanize / 100;
          const microJitter = hum > 0 ? (Math.random() * 2 - 1) * 0.0025 * hum : 0;
          const triggerTime = Math.max(
            ctx.currentTime + 0.002,
            clk.nextStepTime + microJitter
          );
          const isAccent = isCompoundCountIn
            ? countBeat % 3 === 0 && (countBeat === 0 || countBeat === s.metronome.beatsPerBar - 3)
            : countBeat === 0 || countBeat === s.metronome.beatsPerBar - 1;
          const withHatFoot = isCompoundCountIn
            ? Math.floor(countBeat / 3) % 2 === 1 && countBeat % 3 === 0
            : countBeat % 2 === 1;
          const stickVol = Math.max(0.76, s.drumMasterVolume) * (isCompoundCountIn && countBeat % 3 !== 0 ? 0.58 : 1);
          audioEngine.triggerDrumstickCountIn(
            triggerTime,
            isAccent,
            withHatFoot,
            s.drumKit,
            stickVol
          );
        }

        // Play pickup/anacrusis melody notes (startBeat < 0) right at the end of Count-In!
        const useDirectMidiDuringCountIn = Boolean(
          s.midiDirectMode && s.midiDirectTimeline && s.midiDirectTimeline.totalBeats > 0
        );
        if (
          !useDirectMidiDuringCountIn &&
          s.melodyTrack &&
          s.melodyTrack.notes.length > 0 &&
          s.melodyConfig?.enabled &&
          s.melodyConfig.volume > 0.001
        ) {
          const stepBeats = 1 / stepsPerBeat;
          const winStart = -clk.countInStepsRemaining * stepBeats;
          const winEnd = winStart + stepBeats;
          const notes = s.melodyTrack.notes;
          let idx = lowerBoundBeat(notes, winStart);
          const beatDurSec = 60 / curBpm;
          while (idx < notes.length && notes[idx].startBeat < winEnd - 0.0005) {
            const n = notes[idx++];
            if (n.startBeat >= 0) break;
            const frac = (n.startBeat - winStart) / stepBeats;
            const triggerTime = Math.max(
              ctx.currentTime + 0.002,
              clk.nextStepTime + frac * baseStepDur
            );
            const durSec = Math.max(0.055, n.durationBeats * beatDurSec * 0.94);
            const midi = Math.max(
              24,
              Math.min(108, n.midi + s.backing.transposeSemitones)
            );
            bandEngine.triggerMelodyNote(
              s.melodyConfig.instrument,
              midi,
              triggerTime,
              durSec,
              n.velocity,
              s.melodyConfig.volume
            );
          }
        }

        const firstSlot = s.backing.sections.find((sec) => sec.chords.length > 0)?.chords[0];
        const firstChord = firstSlot
          ? transposeChordSymbol(firstSlot.symbol, s.backing.transposeSemitones)
          : null;

        clk.visualQueue.push({
          time: clk.nextStepTime,
          beat: countBeat,
          sub: countSub,
          bar: 0,
          step: -1,
          isGapMuted: false,
          gapPhaseBar: 0,
          gapPhaseTotal: 0,
          rampBarsRemaining:
            s.trainer.mode === 'ramp' ? Math.max(1, s.trainer.rampEveryBars) : 0,
          rampTargetReached: false,
          isCountingIn: true,
          countInBeat: countFastCompound ? Math.floor(countBeat / 3) + 1 : countBeat + 1,
          countInTotalBeats: countFastCompound
            ? Math.max(1, Math.round(s.metronome.beatsPerBar / 3))
            : s.metronome.beatsPerBar,
          variationTag: null,
          activeSectionId: null,
          activeSectionName: 'Count-in',
          activeChordId: null,
          activeChordSymbol: null,
          nextChordSymbol: firstChord,
          barInSection: 0,
        });

        clk.nextStepTime += baseStepDur;
        clk.countInStepsRemaining -= 1;
        continue;
      }

      const stepIdx = clk.globalStep;
      const stepInBar = stepIdx % stepsPerBar;
      const currentBeat = Math.floor(stepInBar / stepsPerBeat);
      const currentSub = stepInBar % stepsPerBeat;
      const currentBar = Math.floor(stepIdx / stepsPerBar);
      const displayStep = stepIdx % safeStepCount;

      const rhythmProb = s.rhythmVariation / 100;
      const dynProb = s.dynamicVariation / 100;

      // Determine Gap Training mute state (applies cleanly to Drums + Bass + Piano + Guitar, and Metronome unless keep_click)
      let isGapMuted = false;
      let gapPhaseBar = 0;
      let gapPhaseTotal = 0;
      if (s.trainer.mode === 'gap') {
        const playBars = Math.max(1, s.trainer.gapPlayBars);
        const muteBars = Math.max(1, s.trainer.gapMuteBars);
        const cycle = playBars + muteBars;
        const posInCycle = currentBar % cycle;
        isGapMuted = posInCycle >= playBars;
        if (isGapMuted) {
          gapPhaseBar = posInCycle - playBars + 1;
          gapPhaseTotal = muteBars;
        } else {
          gapPhaseBar = posInCycle + 1;
          gapPhaseTotal = playBars;
        }
      }

      // On exact transition into a Gap-muted bar, cleanly silence ringing band tails so the gap is razor-tight
      if (isGapMuted && !clk.wasGapMuted) {
        bandEngine.silenceAll(clk.nextStepTime);
      }
      clk.wasGapMuted = isGapMuted;

      const isCompoundMeter =
        s.metronome.beatUnit === 8 &&
        s.metronome.beatsPerBar >= 6 &&
        s.metronome.beatsPerBar % 3 === 0;

      // Plan musical phrasing & fills at the start of each bar
      if (stepInBar === 0) {
        const prevHadFill = clk.barPlan.hadFillThisBar;
        const fillBeatCount = isCompoundMeter ? 2 : 1;
        const fillLen = Math.max(1, Math.min(stepsPerBar - 1, stepsPerBeat * fillBeatCount));
        const fillStartStep = Math.max(1, stepsPerBar - fillLen);

        let shouldFill = false;
        if (!isGapMuted && rhythmProb > 0 && stepsPerBar >= 4) {
          const phraseWeight = isCompoundMeter
            ? currentBar % 4 === 3
              ? 0.72
              : currentBar % 2 === 1
                ? 0.2
                : 0
            : currentBar % 4 === 3
              ? 0.92
              : currentBar % 2 === 1
                ? 0.45
                : 0.14;
          shouldFill = Math.random() < rhythmProb * phraseWeight;
        }

        clk.barPlan = {
          fillType: shouldFill ? pickRandomFillType(s.drumKit) : null,
          fillStartStep,
          hadFillThisBar: shouldFill,
          crashOnBeatOne: stepIdx > 0 && prevHadFill && !isGapMuted,
        };
      }

      // Tempo Ramp check at bar boundary (drives unified clock: Metronome + Drums + Bass + Piano + Guitar)
      if (
        stepIdx > 0 &&
        stepInBar === 0 &&
        s.trainer.mode === 'ramp' &&
        s.trainer.rampEveryBars > 0 &&
        currentBar % s.trainer.rampEveryBars === 0 &&
        clk.activeBpm !== s.trainer.rampTargetBpm
      ) {
        const goingUp = s.trainer.rampTargetBpm > clk.activeBpm;
        const delta = goingUp
          ? Math.abs(s.trainer.rampStepBpm)
          : -Math.abs(s.trainer.rampStepBpm);
        const nextBpm = goingUp
          ? Math.min(s.trainer.rampTargetBpm, clk.activeBpm + delta)
          : Math.max(s.trainer.rampTargetBpm, clk.activeBpm + delta);

        if (nextBpm !== clk.activeBpm) {
          clk.activeBpm = nextBpm;
          setBpm(nextBpm);
        }
      }

      const rampTargetReached =
        s.trainer.mode === 'ramp' && clk.activeBpm === s.trainer.rampTargetBpm;
      const rampBarsRemaining =
        s.trainer.mode === 'ramp' && !rampTargetReached && s.trainer.rampEveryBars > 0
          ? s.trainer.rampEveryBars - (currentBar % s.trainer.rampEveryBars)
          : 0;

      const curBpm = clk.activeBpm;
      const baseStepDur = 60 / curBpm / stepsPerBeat;

      // 1. Trigger Metronome click on exact unified step timestamp
      const keepClickInGap = isGapMuted && s.trainer.gapScope === 'keep_click';
      const shouldPlayMetronome =
        (s.metronome.enabled && !isGapMuted) || keepClickInGap;

      if (shouldPlayMetronome) {
        const beatAccent = s.metronome.beatAccents[currentBeat] ?? 'normal';
        const clickVol = Math.max(keepClickInGap ? 0.62 : 0, s.metronome.volume);
        if (currentSub === 0) {
          if (beatAccent !== 'mute') {
            const role =
              beatAccent === 'accent'
                ? 'accent'
                : beatAccent === 'soft'
                  ? 'sub'
                  : 'normal';
            audioEngine.triggerMetronome(
              clk.nextStepTime,
              s.metronome.kit,
              role,
              clickVol * (beatAccent === 'soft' ? 0.65 : 1)
            );
          }
        } else if (s.metronome.enabled) {
          const shouldPlaySub =
            s.metronome.subdivision !== '1/8D' || currentSub === 3;
          if (shouldPlaySub && beatAccent !== 'mute') {
            audioEngine.triggerMetronome(
              clk.nextStepTime,
              s.metronome.kit,
              'sub',
              clickVol * 0.72
            );
          }
        }
      }

      // Shared musical groove breath & 4-bar phrase dynamic arc (drives Drums + Bass + Keys/Guitar together!)
      const masterHum = s.humanize / 100;
      const inFillWindow =
        clk.barPlan.fillType !== null &&
        stepInBar >= clk.barPlan.fillStartStep;
      const phraseBreath = Math.sin(stepIdx * 0.37) * 0.0045 * masterHum;
      // 4-to-8 bar organic dynamic swell + subtle arrival lift on beat 1 after a fill
      const phraseWave = Math.sin(currentBar * 0.82 + (stepInBar / stepsPerBar) * 0.82);
      const dynamicArc = 1 + phraseWave * 0.17 * dynProb;
      const sectionArrivalLift =
        stepInBar === 0 && clk.barPlan.crashOnBeatOne ? 1 + 0.08 * Math.max(0.4, dynProb) : 1;

      const useDirectMidi = Boolean(
        s.midiDirectMode &&
          s.midiDirectTimeline &&
          s.midiDirectTimeline.totalBeats > 0 &&
          s.midiDirectTimeline.tracks.length > 0
      );

      // 2. Trigger Drum Machine tracks (bypassed in Direct SoundFont MIDI mode)
      let stepVariationTag: LiveVariationTag =
        !useDirectMidi && inFillWindow && !isGapMuted ? 'fill' : null;
      if (!useDirectMidi && s.drumEnabled && !isGapMuted) {
        const hum = masterHum;
        const swingAmt = s.swing / 100;
        const anySolo = s.tracks.some((t) => t.solo);

        const isSwungUpbeat =
          !isCompoundMeter &&
          s.swing > 0 &&
          ((stepsPerBeat === 2 && currentSub === 1) ||
            (stepsPerBeat === 4 &&
              ((s.swingDivision === '1/16' && currentSub % 2 === 1) ||
                (s.swingDivision === '1/8' && currentSub >= 2))));

        const isOpenHatEligibleStep = isCompoundMeter
          ? currentSub === 0 && currentBeat % 3 === 2
          : stepsPerBeat === 3
            ? currentSub === 2
            : stepsPerBeat >= 2 &&
              (currentSub === stepsPerBeat - 1 ||
                (stepsPerBeat === 4 && currentSub === 2));

        let openHatBarkThisStep = false;
        if (!inFillWindow && rhythmProb > 0 && isOpenHatEligibleStep) {
          const chTrack = s.tracks.find((t) => t.id === 'hihat_closed');
          const ohTrack = s.tracks.find((t) => t.id === 'hihat_open');
          if (chTrack && ohTrack && !ohTrack.muted && (!anySolo || ohTrack.solo)) {
            const chStep = chTrack.steps[stepIdx % Math.max(1, chTrack.trackSteps)] ?? 0;
            const ohStep = ohTrack.steps[stepIdx % Math.max(1, ohTrack.trackSteps)] ?? 0;
            if (chStep > 0 && ohStep === 0 && Math.random() < rhythmProb * 0.18) {
              openHatBarkThisStep = true;
              stepVariationTag = stepVariationTag ?? 'rhythm';
            }
          }
        }

        for (const track of s.tracks) {
          if (track.muted) continue;
          if (anySolo && !track.solo) continue;

          const trackLen = Math.max(1, track.trackSteps);
          const trackStepIdx = stepIdx % trackLen;
          let velocity: StepVelocity = track.steps[trackStepIdx] ?? 0;
          let extraGainMod = 1.0;

          if (inFillWindow && clk.barPlan.fillType) {
            const fillLen = Math.max(1, stepsPerBar - clk.barPlan.fillStartStep);
            const fillStep = stepInBar - clk.barPlan.fillStartStep;
            const fillVel = getFillHit(clk.barPlan.fillType, track.id, fillStep, fillLen);

            if (track.id === 'hihat_closed') {
              velocity = 0;
            } else if (fillVel > 0) {
              velocity = fillVel;
            }
          } else {
            if (
              stepInBar === 0 &&
              clk.barPlan.crashOnBeatOne &&
              track.id === 'hihat_open'
            ) {
              velocity = 3;
              stepVariationTag = stepVariationTag ?? 'fill';
            }

            if (openHatBarkThisStep) {
              if (track.id === 'hihat_closed') velocity = 0;
              if (track.id === 'hihat_open') velocity = 2;
            }

            if (rhythmProb > 0) {
              const snareGhostSlot = isCompoundMeter
                ? currentSub === 0 && currentBeat % 3 === 2
                : stepsPerBeat === 3
                  ? currentSub === 2
                  : currentSub % 2 === 1;
              const kickPickupSlot = isCompoundMeter
                ? currentSub === 0 &&
                  (currentBeat === s.metronome.beatsPerBar - 1 ||
                    currentBeat === Math.floor(s.metronome.beatsPerBar / 2) - 1)
                : stepInBar === stepsPerBar - 1 ||
                  stepInBar === Math.floor(stepsPerBar / 2) - 1;

              if (
                track.id === 'snare' &&
                velocity === 0 &&
                stepInBar > 0 &&
                snareGhostSlot &&
                Math.random() < rhythmProb * (isCompoundMeter ? 0.15 : 0.24)
              ) {
                velocity = 1;
                extraGainMod *= 0.86;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                track.id === 'kick' &&
                velocity === 0 &&
                kickPickupSlot &&
                Math.random() < rhythmProb * (isCompoundMeter ? 0.16 : 0.22)
              ) {
                velocity = 2;
                extraGainMod *= 0.88;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                track.id === 'kick' &&
                velocity > 0 &&
                velocity < 3 &&
                stepInBar !== 0 &&
                (isCompoundMeter ? currentBeat % 3 !== 0 : currentSub !== 0) &&
                Math.random() < rhythmProb * 0.14
              ) {
                velocity = 0;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                !isCompoundMeter &&
                (track.id === 'clap' || track.id === 'tom_low') &&
                velocity === 0 &&
                currentSub === 2 &&
                track.steps.some((v) => v > 0) &&
                Math.random() < rhythmProb * 0.09
              ) {
                velocity = 1;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              }
            }
          }

          if (velocity > 0) {
            if (dynProb > 0 && !inFillWindow) {
              if (track.id === 'snare' && velocity === 2 && Math.random() < dynProb * 0.16) {
                velocity = Math.random() < 0.5 ? 3 : 1;
                stepVariationTag = stepVariationTag ?? 'dynamic';
              } else if (track.id === 'ride' && velocity === 2 && Math.random() < dynProb * 0.22) {
                velocity = 3;
                stepVariationTag = stepVariationTag ?? 'dynamic';
              } else if (
                track.id === 'hihat_closed' &&
                velocity === 2 &&
                Math.random() < dynProb * 0.24
              ) {
                velocity = isCompoundMeter
                  ? currentSub === 0 && currentBeat % 3 === 0
                    ? 3
                    : 1
                  : currentSub === 0
                    ? 3
                    : 1;
                stepVariationTag = stepVariationTag ?? 'dynamic';
              }
            }

            const baseVelGain =
              velocity === 3 ? 1.0 : velocity === 2 ? 0.72 : 0.27;

            let timingOffset = 0;
            let velScale = extraGainMod;
            let microPitch = 1.0;

            if (swingAmt > 0) {
              if (
                isSwungUpbeat &&
                (track.id === 'hihat_closed' ||
                  track.id === 'ride' ||
                  (track.id === 'snare' && velocity === 1))
              ) {
                velScale *= 1 - swingAmt * 0.3;
              } else if (
                !isCompoundMeter &&
                currentSub === 0 &&
                (track.id === 'hihat_closed' || track.id === 'ride')
              ) {
                velScale *= 1 + swingAmt * 0.12;
              }
            }

            if (hum > 0) {
              timingOffset += phraseBreath;

              if (track.id === 'snare') {
                if (velocity === 3) {
                  timingOffset += hum * 0.011 + (Math.random() * 2 - 1) * 0.004 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.14 * hum;
                } else if (velocity === 1) {
                  timingOffset += (Math.random() * 2 - 1) * 0.012 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.28 * hum;
                } else {
                  timingOffset += hum * 0.004 + (Math.random() * 2 - 1) * 0.007 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.2 * hum;
                }
              } else if (
                track.id === 'hihat_closed' ||
                track.id === 'hihat_open' ||
                track.id === 'ride'
              ) {
                const isStrongHand = isCompoundMeter
                  ? currentSub === 0 && currentBeat % 3 === 0
                  : stepsPerBeat === 3
                    ? currentSub === 0
                    : currentSub % 2 === 0;
                const handDyn = isStrongHand ? 1 + 0.1 * hum : 1 - 0.18 * hum;
                const jitter = isStrongHand ? 0.0045 : 0.009;
                timingOffset += (Math.random() * 2 - 1) * jitter * hum;
                velScale *= handDyn * (1 + (Math.random() * 2 - 1) * 0.2 * hum);
              } else if (track.id === 'kick') {
                if (!isCompoundMeter && currentSub % 2 === 1) {
                  timingOffset -= 0.0025 * hum;
                }
                timingOffset += (Math.random() * 2 - 1) * 0.0042 * hum;
                velScale *= 1 + (Math.random() * 2 - 1) * 0.14 * hum;
              } else {
                timingOffset += (Math.random() * 2 - 1) * 0.008 * hum;
                velScale *= 1 + (Math.random() * 2 - 1) * 0.22 * hum;
              }

              microPitch *=
                1 +
                (Math.random() * 2 - 1) * 0.014 * hum +
                (velocity === 3 ? 0.006 * hum : velocity === 1 ? -0.009 * hum : 0);
            }

            if (dynProb > 0) {
              const hitDynRange = track.id === 'kick' ? 0.18 : 0.3;
              const hitMod = 1 + (Math.random() * 2 - 1) * hitDynRange * dynProb;
              velScale *= dynamicArc * hitMod;
              microPitch *= 1 + (Math.random() * 2 - 1) * 0.012 * dynProb;
              if (!stepVariationTag && Math.abs(hitMod - 1) > 0.14) {
                stepVariationTag = 'dynamic';
              }
            }

            const triggerTime = Math.max(
              ctx.currentTime + 0.002,
              clk.nextStepTime + timingOffset
            );

            audioEngine.triggerDrum(
              triggerTime,
              s.drumKit,
              track.id,
              track.volume * baseVelGain * velScale * s.drumMasterVolume,
              velocity,
              microPitch
            );
          }
        }
      }

      // 3. Trigger Synchronized Backing Band (Bass & Piano/Guitar Chords)
      const resolvedBacking = resolveBackingAtStep(
        stepIdx,
        stepsPerBeat,
        stepsPerBar,
        s.backing
      );

      let activeSectionId: string | null = null;
      let activeSectionName = '';
      let activeChordId: string | null = null;
      let activeChordSymbol: string | null = null;
      let nextChordSymbol: string | null = null;
      let barInSection = 1;

      if (resolvedBacking) {
        activeSectionId = resolvedBacking.sectionId;
        activeSectionName = resolvedBacking.sectionName;
        activeChordId = resolvedBacking.chord.id;
        barInSection = resolvedBacking.barInSection;

        const transposedCur = transposeChordSymbol(
          resolvedBacking.chord.symbol,
          s.backing.transposeSemitones
        );
        const transposedNext = transposeChordSymbol(
          resolvedBacking.nextChord.symbol,
          s.backing.transposeSemitones
        );
        activeChordSymbol = transposedCur;
        nextChordSymbol = transposedNext;

        const parsedCur = parseChordSymbol(transposedCur);
        const parsedNext = parseChordSymbol(transposedNext);

        // Recompute voice-led Piano/Keys voicing on chord boundary
        const phraseCycle = Math.floor(currentBar / 4) % 3;
        const chordKey = `${resolvedBacking.chord.id}:${transposedCur}:${s.backing.chordVoicingRegister}:${rhythmProb > 0.25 ? phraseCycle : 0}`;
        let currentVoicing = clk.prevVoicing;
        if (clk.lastChordKey !== chordKey || resolvedBacking.stepInChord === 0) {
          const varShift =
            rhythmProb > 0.25 ? (phraseCycle === 1 ? 1 : phraseCycle === 2 ? -1 : 0) : 0;
          currentVoicing = getChordVoicing(
            parsedCur,
            clk.prevVoicing,
            s.backing.chordVoicingRegister,
            varShift
          );
          if (currentVoicing.length > 0) {
            clk.prevVoicing = currentVoicing;
          }
          clk.lastChordKey = chordKey;
        }

        // Recompute independent voice-led Guitar voicing (slightly staggered inversion so Piano + Guitar don't mask each other)
        const guitarKey = `${resolvedBacking.chord.id}:${transposedCur}:${s.backing.guitarVoicingRegister}:${rhythmProb > 0.25 ? phraseCycle : 0}`;
        let currentGuitarVoicing = clk.prevGuitarVoicing;
        if (clk.lastGuitarChordKey !== guitarKey || resolvedBacking.stepInChord === 0) {
          const gVarShift =
            rhythmProb > 0.25 ? (phraseCycle === 2 ? 1 : phraseCycle === 1 ? -1 : 0) : 0;
          currentGuitarVoicing = getChordVoicing(
            parsedCur,
            clk.prevGuitarVoicing,
            s.backing.guitarVoicingRegister,
            gVarShift
          );
          if (currentGuitarVoicing.length > 0) {
            clk.prevGuitarVoicing = currentGuitarVoicing;
          }
          clk.lastGuitarChordKey = guitarKey;
        }

        if (!useDirectMidi && s.backing.enabled && !isGapMuted) {
          const bandHum = masterHum;
          const anyBandSolo =
            s.backing.bassSolo || s.backing.chordSolo || s.backing.guitarSolo;
          const playBass =
            s.backing.bassEnabled &&
            !s.backing.bassMuted &&
            (!anyBandSolo || s.backing.bassSolo);
          const playChord =
            s.backing.chordEnabled &&
            !s.backing.chordMuted &&
            (!anyBandSolo || s.backing.chordSolo);
          const playGuitar =
            s.backing.guitarEnabled &&
            !s.backing.guitarMuted &&
            (!anyBandSolo || s.backing.guitarSolo);

          const autoStyles = resolveAutoStyles(
            s.drumKit,
            s.swing,
            s.metronome.beatsPerBar,
            s.metronome.subdivision,
            s.metronome.beatUnit
          );
          const bassStyle =
            s.backing.bassStyle === 'auto' ? autoStyles.bass : s.backing.bassStyle;
          const compStyle =
            s.backing.compingStyle === 'auto' ? autoStyles.comp : s.backing.compingStyle;
          const guitarStyle =
            s.backing.guitarStyle === 'auto' ? autoStyles.guitar : s.backing.guitarStyle;

          const isBandFillBar = clk.barPlan.hadFillThisBar;

          if (playBass && !parsedCur.isNoChord) {
            const bassEv = getBassEventForStep({
              chord: parsedCur,
              nextChord: parsedNext,
              style: bassStyle,
              stepInChord: resolvedBacking.stepInChord,
              chordTotalSteps: resolvedBacking.chordTotalSteps,
              stepInBar,
              stepsPerBeat,
              beatsPerBar: s.metronome.beatsPerBar,
              beatUnit: s.metronome.beatUnit,
              octaveShift: s.backing.bassOctaveShift,
              barIndex: currentBar,
              rhythmVariation: s.rhythmVariation,
              isFillBar: isBandFillBar,
            });
            if (bassEv) {
              // Subtle pocket layback on non-downbeats + breath + human jitter
              const pocketLayback = currentBeat > 0 ? 0.0022 * bandHum : 0;
              const bassMicroOffset =
                bandHum > 0
                  ? phraseBreath + pocketLayback + (Math.random() * 2 - 1) * 0.0048 * bandHum
                  : 0;
              const velJitter =
                1 + (Math.random() * 2 - 1) * (0.11 * bandHum + 0.14 * dynProb);
              const fillBoost = inFillWindow ? 1.06 : 1;
              const finalBassVel = Math.max(
                0.15,
                Math.min(
                  1.0,
                  bassEv.velocity * dynamicArc * sectionArrivalLift * velJitter * fillBoost
                )
              );
              const triggerTime = Math.max(
                ctx.currentTime + 0.002,
                clk.nextStepTime + bassMicroOffset
              );
              // Subtle note-length humanization so bass grooves breathe
              const durHuman =
                bandHum > 0 && !bassEv.isGhost
                  ? 1 + (Math.random() * 2 - 1) * 0.08 * bandHum
                  : 1;
              bandEngine.triggerNote(
                s.backing.bassInstrument,
                bassEv.midi,
                triggerTime,
                Math.max(0.05, bassEv.durationSteps * baseStepDur * durHuman),
                finalBassVel,
                s.backing.bassVolume,
                0
              );
            }
          }

          // 3b. Trigger Piano / Keys / Organ / Vibes (panned gently left-center when Guitar is also playing)
          if (playChord && currentVoicing && currentVoicing.length > 0 && !parsedCur.isNoChord) {
            const compEv = getCompEventForStep({
              voicing: currentVoicing,
              style: compStyle,
              stepInChord: resolvedBacking.stepInChord,
              chordTotalSteps: resolvedBacking.chordTotalSteps,
              stepInBar,
              stepsPerBeat,
              beatsPerBar: s.metronome.beatsPerBar,
              beatUnit: s.metronome.beatUnit,
              barIndex: currentBar,
              rhythmVariation: s.rhythmVariation,
              isFillBar: isBandFillBar,
            });
            if (compEv) {
              const canDropWeakComp =
                rhythmProb > 0.2 &&
                resolvedBacking.stepInChord > 0 &&
                !inFillWindow &&
                compStyle !== 'pad_whole' &&
                compStyle !== 'arpeggio' &&
                compEv.velocity < 0.72 &&
                Math.random() < rhythmProb * 0.14;

              if (!canDropWeakComp) {
                const defaultSpread =
                  compStyle === 'arpeggio' ? 0 : 0.0045 + 0.004 * bandHum;
                const strumStep = compEv.rollSpread ?? defaultSpread;

                const pocketOffset =
                  bandHum > 0 && !compEv.isGhost ? 0.003 * bandHum : 0;
                const chordMicroOffset =
                  bandHum > 0
                    ? phraseBreath + pocketOffset + (Math.random() * 2 - 1) * 0.006 * bandHum
                    : 0;

                const orderedNotes =
                  compEv.strumDir === 'up'
                    ? [...compEv.notes].reverse()
                    : compEv.notes;
                const noteCount = orderedNotes.length;
                // Natural polyphonic headroom scaling so 4-5 note jazz chords match single-note loudness without clipping
                const polyGainScale = 1 / Math.pow(Math.max(1, noteCount), 0.36);
                const fillLift = inFillWindow ? 1.07 : 1;
                const chordDyn =
                  dynamicArc *
                  sectionArrivalLift *
                  fillLift *
                  (1 + (Math.random() * 2 - 1) * 0.14 * dynProb);
                const stereoCenter = playGuitar ? -0.18 : 0;

                orderedNotes.forEach((midi, nIdx) => {
                  const isTopNote =
                    compEv.strumDir === 'up' ? nIdx === 0 : nIdx === noteCount - 1;
                  const isBottomNote =
                    compEv.strumDir === 'up' ? nIdx === noteCount - 1 : nIdx === 0;
                  const voiceContour =
                    noteCount > 2
                      ? isTopNote
                        ? 1.08
                        : isBottomNote
                          ? 0.98
                          : 0.9
                      : 1.0;

                  const noteVelHuman =
                    bandHum > 0 ? 1 + (Math.random() * 2 - 1) * 0.12 * bandHum : 1;
                  const finalChordVel = Math.max(
                    0.14,
                    Math.min(1.0, compEv.velocity * chordDyn * voiceContour * noteVelHuman)
                  );
                  const strumJitter =
                    bandHum > 0 ? (Math.random() * 2 - 1) * 0.0018 * bandHum : 0;
                  const triggerTime = Math.max(
                    ctx.currentTime + 0.002,
                    clk.nextStepTime + chordMicroOffset + nIdx * strumStep + strumJitter
                  );
                  const pitchIdx =
                    compEv.strumDir === 'up' ? noteCount - 1 - nIdx : nIdx;
                  const pan =
                    stereoCenter +
                    (noteCount > 1 ? ((pitchIdx / (noteCount - 1)) - 0.5) * 0.28 : 0);

                  bandEngine.triggerNote(
                    s.backing.chordInstrument,
                    midi,
                    triggerTime,
                    Math.max(0.055, compEv.durationSteps * baseStepDur),
                    finalChordVel,
                    s.backing.chordVolume * polyGainScale,
                    pan
                  );
                });
              }
            }
          }

          // 3c. Trigger Independent Guitar Track (panned gently right-center with authentic down/up strum physics)
          if (
            playGuitar &&
            currentGuitarVoicing &&
            currentGuitarVoicing.length > 0 &&
            !parsedCur.isNoChord
          ) {
            const guitarEv = getCompEventForStep({
              voicing: currentGuitarVoicing,
              style: guitarStyle,
              stepInChord: resolvedBacking.stepInChord,
              chordTotalSteps: resolvedBacking.chordTotalSteps,
              stepInBar,
              stepsPerBeat,
              beatsPerBar: s.metronome.beatsPerBar,
              beatUnit: s.metronome.beatUnit,
              barIndex: currentBar,
              rhythmVariation: s.rhythmVariation,
              isFillBar: isBandFillBar,
            });
            if (guitarEv) {
              const canDropWeakGuitar =
                rhythmProb > 0.2 &&
                resolvedBacking.stepInChord > 0 &&
                !inFillWindow &&
                guitarStyle !== 'pad_whole' &&
                guitarStyle !== 'arpeggio' &&
                guitarEv.velocity < 0.72 &&
                Math.random() < rhythmProb * 0.14;

              if (!canDropWeakGuitar) {
                const defaultGtrSpread =
                  guitarStyle === 'arpeggio'
                    ? 0
                    : s.backing.guitarInstrument === 'acoustic_guitar'
                      ? 0.013
                      : s.backing.guitarInstrument === 'jazz_guitar'
                        ? 0.0095
                        : 0.0072;
                const strumStep = guitarEv.rollSpread ?? defaultGtrSpread;

                const pocketOffset =
                  bandHum > 0 && !guitarEv.isGhost ? 0.0024 * bandHum : 0;
                const gtrMicroOffset =
                  bandHum > 0
                    ? phraseBreath + pocketOffset + (Math.random() * 2 - 1) * 0.0055 * bandHum
                    : 0;

                const orderedNotes =
                  guitarEv.strumDir === 'up'
                    ? [...guitarEv.notes].reverse()
                    : guitarEv.notes;
                const noteCount = orderedNotes.length;
                // Natural polyphonic headroom scaling so full guitar strums stay crisp and distortion-free
                const polyGainScale = 1 / Math.pow(Math.max(1, noteCount), 0.36);
                const fillLift = inFillWindow ? 1.07 : 1;
                const gtrDyn =
                  dynamicArc *
                  sectionArrivalLift *
                  fillLift *
                  (1 + (Math.random() * 2 - 1) * 0.14 * dynProb);
                const stereoCenter = playChord ? 0.22 : 0.06;

                orderedNotes.forEach((midi, nIdx) => {
                  const isLeadString = nIdx === 0 || nIdx === noteCount - 1;
                  const stringContour = noteCount > 2 ? (isLeadString ? 1.04 : 0.92) : 1.0;
                  const noteVelHuman =
                    bandHum > 0 ? 1 + (Math.random() * 2 - 1) * 0.12 * bandHum : 1;
                  const finalGtrVel = Math.max(
                    0.14,
                    Math.min(1.0, guitarEv.velocity * gtrDyn * stringContour * noteVelHuman)
                  );
                  const strumJitter =
                    bandHum > 0 ? (Math.random() * 2 - 1) * 0.0018 * bandHum : 0;
                  const triggerTime = Math.max(
                    ctx.currentTime + 0.002,
                    clk.nextStepTime + gtrMicroOffset + nIdx * strumStep + strumJitter
                  );
                  const pitchIdx =
                    guitarEv.strumDir === 'up' ? noteCount - 1 - nIdx : nIdx;
                  const pan =
                    stereoCenter +
                    (noteCount > 1 ? ((pitchIdx / (noteCount - 1)) - 0.5) * 0.18 : 0);

                  bandEngine.triggerNote(
                    s.backing.guitarInstrument,
                    midi,
                    triggerTime,
                    Math.max(0.05, guitarEv.durationSteps * baseStepDur),
                    finalGtrVel,
                    s.backing.guitarVolume * polyGainScale,
                    pan
                  );
                });
              }
            }
          }
        }
      }

      // Compute phase-locked step duration (including musical Swing) before melody & clock advance
      let stepDur = baseStepDur;
      if (s.swing > 0) {
        const swingRatio = (s.swing / 100) * 0.48; // 66% -> ~2:1 exact triplet ratio
        if (stepsPerBeat === 2) {
          stepDur =
            currentSub % 2 === 0
              ? baseStepDur * (1 + swingRatio)
              : baseStepDur * (1 - swingRatio);
        } else if (stepsPerBeat === 4) {
          if (s.swingDivision === '1/8') {
            stepDur =
              currentSub < 2
                ? baseStepDur * (1 + swingRatio)
                : baseStepDur * (1 - swingRatio);
          } else {
            stepDur =
              currentSub % 2 === 0
                ? baseStepDur * (1 + swingRatio)
                : baseStepDur * (1 - swingRatio);
          }
        } else if (stepsPerBeat === 3) {
          if (currentSub === 0) stepDur = baseStepDur * (1 + swingRatio * 0.32);
          else if (currentSub === 2) stepDur = baseStepDur * (1 - swingRatio * 0.32);
        }
      }

      // 4. Trigger Synchronized Direct SoundFont MIDI Player OR Sheet Music Lead Melody
      if (useDirectMidi && !isGapMuted && s.midiDirectTimeline) {
        const timeline = s.midiDirectTimeline;
        const totalMidiBeats = timeline.totalBeats;
        const stepSizeBeats = 1 / stepsPerBeat;
        const rawSongBeat =
          currentBar * s.metronome.beatsPerBar + currentBeat + currentSub * stepSizeBeats;
        const winStart =
          ((rawSongBeat % totalMidiBeats) + totalMidiBeats) % totalMidiBeats;
        const winEnd = winStart + stepSizeBeats;
        const beatDurSec = 60 / curBpm;
        const trackCount = timeline.tracks.length;
        const trackMasterScale = trackCount <= 2 ? 0.92 : trackCount <= 5 ? 0.78 : 0.68;

        const scheduleDirectSlice = (
          sliceStart: number,
          sliceEnd: number,
          beatOffsetFromWinStart: number
        ) => {
          for (const tr of timeline.tracks) {
            let tIdx = lowerBoundBeat(tr.notes, sliceStart);
            while (tIdx < tr.notes.length && tr.notes[tIdx].startBeat < sliceEnd - 0.0005) {
              const ev = tr.notes[tIdx++];
              const fracInStep =
                (ev.startBeat - sliceStart + beatOffsetFromWinStart) / stepSizeBeats;
              const triggerTime = Math.max(
                ctx.currentTime + 0.002,
                clk.nextStepTime + Math.max(0, Math.min(0.999, fracInStep)) * stepDur
              );
              const durSec = Math.max(0.05, ev.durationBeats * beatDurSec * 0.95);
              const transposedMidi = Math.max(
                24,
                Math.min(108, ev.midi + s.backing.transposeSemitones)
              );
              const vol = Math.min(1.0, tr.volume * trackMasterScale);
              bandEngine.triggerGmMidiNote(
                tr.program,
                transposedMidi,
                triggerTime,
                durSec,
                Math.max(0.14, Math.min(1.0, ev.velocity * dynamicArc)),
                vol,
                tr.pan
              );
            }
          }

          if (timeline.drumHits.length > 0 && s.drumMasterVolume > 0.001) {
            let dIdx = lowerBoundBeat(timeline.drumHits, sliceStart);
            while (
              dIdx < timeline.drumHits.length &&
              timeline.drumHits[dIdx].startBeat < sliceEnd - 0.0005
            ) {
              const hit = timeline.drumHits[dIdx++];
              const fracInStep =
                (hit.startBeat - sliceStart + beatOffsetFromWinStart) / stepSizeBeats;
              const triggerTime = Math.max(
                ctx.currentTime + 0.002,
                clk.nextStepTime + Math.max(0, Math.min(0.999, fracInStep)) * stepDur
              );
              const mapped = mapGmDrumToVoice(hit.gmNote);
              const velStep: StepVelocity =
                hit.velocity < 0.45 ? 1 : hit.velocity > 0.78 ? 3 : 2;
              audioEngine.triggerDrum(
                triggerTime,
                s.drumKit,
                mapped.voice,
                s.drumMasterVolume * hit.velocity * mapped.trim * 0.82,
                velStep,
                1.0
              );
            }
          }
        };

        if (winEnd <= totalMidiBeats) {
          scheduleDirectSlice(winStart, winEnd, 0);
        } else {
          scheduleDirectSlice(winStart, totalMidiBeats, 0);
          scheduleDirectSlice(0, winEnd - totalMidiBeats, totalMidiBeats - winStart);
        }
      } else if (
        !useDirectMidi &&
        !isGapMuted &&
        s.melodyTrack &&
        s.melodyTrack.notes.length > 0 &&
        s.melodyTrack.totalBeats > 0 &&
        s.melodyConfig?.enabled &&
        s.melodyConfig.volume > 0.001
      ) {
        const notes = s.melodyTrack.notes;
        const totalScoreBeats = s.melodyTrack.totalBeats;
        const stepSizeBeats = 1 / stepsPerBeat;
        const rawSongBeat =
          currentBar * s.metronome.beatsPerBar + currentBeat + currentSub * stepSizeBeats;
        const winStart =
          ((rawSongBeat % totalScoreBeats) + totalScoreBeats) % totalScoreBeats;
        const winEnd = winStart + stepSizeBeats;
        const beatDurSec = 60 / curBpm;

        let nIdx = lowerBoundBeat(notes, winStart);
        while (nIdx < notes.length && notes[nIdx].startBeat < winEnd - 0.0005) {
          const n = notes[nIdx++];
          if (n.startBeat < 0) continue;

          const fracInStep = Math.max(0, Math.min(0.999, (n.startBeat - winStart) / stepSizeBeats));
          let extraOffsetSec = 0;

          // Subtle authentic Jazz swing on written straight 8th-note offbeats when playing Jazz triplet feel (1/8T) or 1/4 + swing (only on quarter-beat meters)
          if (s.metronome.beatUnit === 4) {
            const beatFrac = ((n.startBeat % 1) + 1) % 1;
            const isWrittenEighthOffbeat = Math.abs(beatFrac - 0.5) < 0.045;
            if (isWrittenEighthOffbeat) {
              if (s.metronome.subdivision === '1/8T') {
                // Nudge straight 0.5 eighth toward natural 0.63 jazz swing feel
                extraOffsetSec += 0.13 * beatDurSec;
              } else if (stepsPerBeat === 1 && s.swing > 0) {
                extraOffsetSec += (s.swing / 100) * 0.24 * beatDurSec;
              }
            }
          }

          const microHuman =
            masterHum > 0 ? phraseBreath + (Math.random() * 2 - 1) * 0.004 * masterHum : 0;
          const triggerTime = Math.max(
            ctx.currentTime + 0.002,
            clk.nextStepTime + fracInStep * stepDur + extraOffsetSec + microHuman
          );
          const durSec = Math.max(0.055, n.durationBeats * beatDurSec * 0.94);
          const transposedMidi = Math.max(
            24,
            Math.min(108, n.midi + s.backing.transposeSemitones)
          );
          const velHuman =
            masterHum > 0 ? 1 + (Math.random() * 2 - 1) * 0.07 * masterHum : 1;
          const finalVel = Math.max(
            0.2,
            Math.min(1.0, n.velocity * dynamicArc * velHuman)
          );

          bandEngine.triggerMelodyNote(
            s.melodyConfig.instrument,
            transposedMidi,
            triggerTime,
            durSec,
            finalVel,
            s.melodyConfig.volume
          );
        }
      }

      clk.visualQueue.push({
        time: clk.nextStepTime,
        beat: currentBeat,
        sub: currentSub,
        bar: currentBar + 1,
        step: displayStep,
        isGapMuted,
        gapPhaseBar,
        gapPhaseTotal,
        rampBarsRemaining,
        rampTargetReached,
        isCountingIn: false,
        countInBeat: 0,
        countInTotalBeats: s.metronome.beatsPerBar,
        variationTag: stepVariationTag,
        activeSectionId,
        activeSectionName,
        activeChordId,
        activeChordSymbol,
        nextChordSymbol,
        barInSection,
      });

      clk.nextStepTime += stepDur;
      clk.globalStep += 1;
    }
  }, [setBpm]);

  // Keep activeBpm synced immediately when BPM changes
  useEffect(() => {
    if (stateRef.current.trainer.mode !== 'ramp' || !clockRef.current.running) {
      clockRef.current.activeBpm = bpm;
    }
  }, [bpm]);

  // Silently unlock AudioContext and prewarm Wave 1 samples on first user interaction before Play is clicked
  useEffect(() => {
    if (audioEngine.isContextReady()) return;
    let done = false;
    const warmOnce = () => {
      if (done) return;
      done = true;
      window.removeEventListener('pointerdown', warmOnce, true);
      window.removeEventListener('keydown', warmOnce, true);

      audioEngine.ensureContext();
      void audioEngine.resumeIfSuspended();
      const s = stateRef.current;
      audioEngine.prewarmDrumKit(s.drumKit);
      if (s.midiDirectMode && s.midiDirectTimeline) {
        void bandEngine.prewarmGmPrograms(s.midiDirectTimeline.programsUsed);
      } else {
        if (s.backing.enabled) {
          if (s.backing.bassEnabled) void bandEngine.prewarmInstrument(s.backing.bassInstrument);
          if (s.backing.chordEnabled) void bandEngine.prewarmInstrument(s.backing.chordInstrument);
          if (s.backing.guitarEnabled) void bandEngine.prewarmInstrument(s.backing.guitarInstrument);
        }
        if (s.melodyConfig?.enabled) {
          void bandEngine.prewarmMelodyInstrument(s.melodyConfig.instrument);
        }
      }
    };
    window.addEventListener('pointerdown', warmOnce, { capture: true, passive: true });
    window.addEventListener('keydown', warmOnce, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', warmOnce, true);
      window.removeEventListener('keydown', warmOnce, true);
    };
  }, []);

  // Prewarm selected drum kit whenever AudioContext exists (even while paused, so hits are instant)
  useEffect(() => {
    if (clockRef.current.running || audioEngine.isContextReady()) {
      audioEngine.prewarmDrumKit(drumKit);
    }
  }, [drumKit]);

  // Prewarm selected band, melody & direct MIDI GM instruments gently whenever AudioContext exists
  useEffect(() => {
    if (clockRef.current.running || audioEngine.isContextReady()) {
      if (midiDirectMode && midiDirectTimeline) {
        void bandEngine.prewarmGmPrograms(midiDirectTimeline.programsUsed);
      } else {
        if (backing.enabled) {
          if (backing.bassEnabled) void bandEngine.prewarmInstrument(backing.bassInstrument);
          if (backing.chordEnabled) void bandEngine.prewarmInstrument(backing.chordInstrument);
          if (backing.guitarEnabled) void bandEngine.prewarmInstrument(backing.guitarInstrument);
        }
        if (melodyConfig?.enabled) {
          void bandEngine.prewarmMelodyInstrument(melodyConfig.instrument);
        }
      }
    }
  }, [
    backing.enabled,
    backing.bassEnabled,
    backing.bassInstrument,
    backing.chordEnabled,
    backing.chordInstrument,
    backing.guitarEnabled,
    backing.guitarInstrument,
    melodyConfig?.enabled,
    melodyConfig?.instrument,
    midiDirectMode,
    midiDirectTimeline,
  ]);

  // Clean phase-locked resync whenever a preset is loaded or meter/subdivision changes
  const prevResetKeyRef = useRef(clockResetKey);
  useEffect(() => {
    if (prevResetKeyRef.current === clockResetKey) return;
    prevResetKeyRef.current = clockResetKey;

    const clk = clockRef.current;
    clk.activeBpm = stateRef.current.bpm;
    clk.wasGapMuted = false;
    clk.prevVoicing = null;
    clk.lastChordKey = null;
    clk.prevGuitarVoicing = null;
    clk.lastGuitarChordKey = null;

    if (clk.running) {
      const ctx = audioEngine.ensureContext();
      bandEngine.silenceAll(ctx.currentTime);
      audioEngine.prewarmDrumKit(stateRef.current.drumKit);
      if (stateRef.current.midiDirectMode && stateRef.current.midiDirectTimeline) {
        void bandEngine.prewarmGmPrograms(stateRef.current.midiDirectTimeline.programsUsed);
      } else if (stateRef.current.backing.enabled) {
        if (stateRef.current.backing.bassEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.bassInstrument);
        }
        if (stateRef.current.backing.chordEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.chordInstrument);
        }
        if (stateRef.current.backing.guitarEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.guitarInstrument);
        }
      }
      clk.globalStep = 0;
      clk.countInStepsRemaining = 0;
      clk.countInTotalSteps = 0;
      clk.visualQueue = [];
      clk.visualQueueHead = 0;
      clk.nextStepTime = ctx.currentTime + 0.04;
      const resetLive: SchedulerLiveState = {
        ...INITIAL_LIVE_STATE,
        isPlaying: true,
        currentBeat: 0,
        currentStep: 0,
      };
      clk.lastCommittedLive = resetLive;
      setLive(resetLive);
      schedulerTick();
    }
  }, [clockResetKey, schedulerTick]);

  const stop = useCallback(() => {
    startTokenRef.current += 1;
    const clk = clockRef.current;
    clk.running = false;
    clk.wasGapMuted = false;
    clk.countInStepsRemaining = 0;
    clk.countInTotalSteps = 0;
    clk.prevVoicing = null;
    clk.lastChordKey = null;
    clk.prevGuitarVoicing = null;
    clk.lastGuitarChordKey = null;
    stopTimerSource();
    if (clk.rafId) cancelAnimationFrame(clk.rafId);
    clk.visualQueue = [];
    clk.visualQueueHead = 0;
    clk.lastCommittedLive = INITIAL_LIVE_STATE;
    audioEngine.setPlaybackActive(false);
    bandEngine.setPlaybackActive(false);
    bandEngine.silenceAll();
    setIsPlaying(false);
    setLive(INITIAL_LIVE_STATE);
  }, [stopTimerSource]);

  const start = useCallback(() => {
    const token = ++startTokenRef.current;
    const ctx = audioEngine.ensureContext();
    audioEngine.setPlaybackActive(true);
    bandEngine.setPlaybackActive(true);

    audioEngine.prewarmDrumKit(stateRef.current.drumKit);
    audioEngine.prewarmMetronomeBuffers();
    if (stateRef.current.midiDirectMode && stateRef.current.midiDirectTimeline) {
      void bandEngine.prewarmGmPrograms(stateRef.current.midiDirectTimeline.programsUsed);
    } else {
      if (stateRef.current.backing.enabled) {
        if (stateRef.current.backing.bassEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.bassInstrument);
        }
        if (stateRef.current.backing.chordEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.chordInstrument);
        }
        if (stateRef.current.backing.guitarEnabled) {
          void bandEngine.prewarmInstrument(stateRef.current.backing.guitarInstrument);
        }
      }
      if (stateRef.current.melodyConfig?.enabled) {
        void bandEngine.prewarmMelodyInstrument(stateRef.current.melodyConfig.instrument);
      }
    }

    const clk = clockRef.current;
    stopTimerSource();
    if (clk.rafId) cancelAnimationFrame(clk.rafId);

    setIsPlaying(true);

    const launchClock = (activeCtx: AudioContext) => {
      if (startTokenRef.current !== token) return;

      const initialBpm =
        stateRef.current.trainer.mode === 'ramp'
          ? stateRef.current.trainer.rampStartBpm
          : stateRef.current.bpm;

      if (stateRef.current.trainer.mode === 'ramp') {
        setBpm(initialBpm);
      }

      const stepsPerBeat = getStepsPerBeatForSubdivision(
        stateRef.current.metronome.subdivision
      );
      const stepsPerBar = Math.max(
        1,
        stateRef.current.metronome.beatsPerBar * stepsPerBeat
      );
      const countInSteps = stateRef.current.countInEnabled ? stepsPerBar : 0;

      // 120ms initial runway prevents cold-start scheduling overlap on beat 1
      const startTime = activeCtx.currentTime + 0.12;
      clk.running = true;
      clk.activeBpm = initialBpm;
      clk.wasGapMuted = false;
      clk.nextStepTime = startTime;
      clk.globalStep = 0;
      clk.countInStepsRemaining = countInSteps;
      clk.countInTotalSteps = countInSteps;
      clk.visualQueue = [];
      clk.visualQueueHead = 0;
      clk.lastCommittedLive = INITIAL_LIVE_STATE;
      clk.prevVoicing = null;
      clk.lastChordKey = null;
      clk.prevGuitarVoicing = null;
      clk.lastGuitarChordKey = null;
      clk.barPlan = {
        fillType: null,
        fillStartStep: 0,
        hadFillThisBar: false,
        crashOnBeatOne: false,
      };

      schedulerTick();

      // Off-main-thread Web Worker clock resists DOM/scroll jank & background tab timer throttling
      let workerStarted = false;
      if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
        try {
          const blob = new Blob(
            [
              `let id=0;self.onmessage=function(e){if(e.data==='stop'){if(id){clearInterval(id);id=0;}}else{if(id)clearInterval(id);id=setInterval(function(){self.postMessage(1);},${lookaheadIntervalMs});}};`,
            ],
            { type: 'application/javascript' }
          );
          const url = URL.createObjectURL(blob);
          const worker = new Worker(url);
          worker.onmessage = () => schedulerTick();
          worker.onerror = () => {
            // Seamless fallback to main-thread interval if worker fails
            if (clk.running && !clk.timerId) {
              clk.timerId = setInterval(schedulerTick, lookaheadIntervalMs);
            }
          };
          worker.postMessage('start');
          clk.worker = worker;
          clk.workerUrl = url;
          workerStarted = true;
        } catch {
          workerStarted = false;
        }
      }
      if (!workerStarted) {
        clk.timerId = setInterval(schedulerTick, lookaheadIntervalMs);
      }

      const drawLoop = () => {
        if (!clk.running) return;
        const now = audioEngine.currentTime;

        let latest: VisualTickEvent | null = null;
        const q = clk.visualQueue;
        let head = clk.visualQueueHead;
        while (head < q.length && q[head].time <= now + 0.01) {
          latest = q[head];
          head++;
        }
        if (head > 0) {
          if (head >= q.length) {
            q.length = 0;
            clk.visualQueueHead = 0;
          } else {
            clk.visualQueueHead = head;
          }
        }

        if (latest) {
          const prev = clk.lastCommittedLive;
          const needSub = stateRef.current.trackSubSteps;
          const stepChanged =
            prev.currentStep !== latest.step || prev.currentSub !== latest.sub;
          const shouldCommit =
            (needSub && stepChanged) ||
            !prev.isPlaying ||
            prev.currentBeat !== latest.beat ||
            prev.currentBar !== latest.bar ||
            prev.isCountingIn !== latest.isCountingIn ||
            prev.countInBeat !== latest.countInBeat ||
            prev.activeChordId !== latest.activeChordId ||
            prev.activeChordSymbol !== latest.activeChordSymbol ||
            prev.activeSectionId !== latest.activeSectionId ||
            prev.isGapMuted !== latest.isGapMuted ||
            prev.gapPhaseBar !== latest.gapPhaseBar ||
            prev.rampBarsRemaining !== latest.rampBarsRemaining ||
            prev.rampTargetReached !== latest.rampTargetReached ||
            prev.variationTag !== latest.variationTag;

          if (shouldCommit) {
            const nextState: SchedulerLiveState = {
              isPlaying: true,
              isCountingIn: latest.isCountingIn,
              countInBeat: latest.countInBeat,
              countInTotalBeats: latest.countInTotalBeats,
              currentBeat: latest.beat,
              currentSub: latest.sub,
              currentBar: latest.bar,
              isGapMuted: latest.isGapMuted,
              gapPhaseBar: latest.gapPhaseBar,
              gapPhaseTotal: latest.gapPhaseTotal,
              rampBarsRemaining: latest.rampBarsRemaining,
              rampTargetReached: latest.rampTargetReached,
              currentStep: latest.step,
              variationTag: latest.variationTag,
              activeSectionId: latest.activeSectionId,
              activeSectionName: latest.activeSectionName,
              activeChordId: latest.activeChordId,
              activeChordSymbol: latest.activeChordSymbol,
              nextChordSymbol: latest.nextChordSymbol,
              barInSection: latest.barInSection,
            };
            clk.lastCommittedLive = nextState;
            setLive(nextState);
          }
        }

        clk.rafId = requestAnimationFrame(drawLoop);
      };
      clk.rafId = requestAnimationFrame(drawLoop);
    };

    if (ctx.state === 'suspended') {
      void audioEngine.resumeIfSuspended().then(() => {
        launchClock(ctx);
      });
    } else {
      launchClock(ctx);
    }
  }, [schedulerTick, setBpm, stopTimerSource]);

  const togglePlay = useCallback(() => {
    if (clockRef.current.running) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  useEffect(() => {
    return () => {
      startTokenRef.current += 1;
      const clk = clockRef.current;
      clk.running = false;
      stopTimerSource();
      if (clk.rafId) cancelAnimationFrame(clk.rafId);
      audioEngine.setPlaybackActive(false);
      bandEngine.setPlaybackActive(false);
      bandEngine.silenceAll();
    };
  }, [stopTimerSource]);

  return {
    isPlaying,
    live,
    start,
    stop,
    togglePlay,
  };
}
