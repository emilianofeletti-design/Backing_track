import { audioEngine } from './sampleEngine';
import {
  BAND_INSTRUMENT_MANIFESTS,
  BandInstrumentId,
  BandInstrumentManifest,
  SampleZoneSpec,
  VelocityTier,
  resolveBandSampleUrls,
} from './bandSampleManifest';
import {
  BassFxPresetId,
  BassInstrumentId,
  BassPatternStyle,
  ChordInstrumentId,
  CompingPatternStyle,
  GuitarFxPresetId,
  GuitarInstrumentId,
  KeysFxPresetId,
} from '../types/audio';

export type InstrumentLoadState = 'idle' | 'loading' | 'ready' | 'error';

export type ResolvedBassFxId = Exclude<BassFxPresetId, 'auto'>;
export type ResolvedKeysFxId = Exclude<KeysFxPresetId, 'auto'>;
export type ResolvedGuitarFxId = Exclude<GuitarFxPresetId, 'auto'>;

interface BassFxSpec {
  id: ResolvedBassFxId;
  label: string;
  shortLabel: string;
  hpHz: number;
  driveWet: number; // 0..0.75
  driveAmount: number; // 1..4.5
  lowShelfHz: number;
  lowShelfDb: number;
  midHz: number;
  midDb: number;
  midQ: number;
  lpHz: number;
  compThreshold: number;
  compRatio: number;
  compAttack: number;
  compRelease: number;
  makeupGain: number;
  roomSend: number;
  plateSend: number;
}

interface KeysFxSpec {
  id: ResolvedKeysFxId;
  label: string;
  shortLabel: string;
  hpHz: number;
  driveWet: number;
  driveAmount: number;
  midHz: number;
  midDb: number;
  airHz: number;
  airDb: number;
  lpHz: number;
  compThreshold: number;
  compRatio: number;
  compAttack: number;
  compRelease: number;
  chorusMix: number; // 0..0.55
  chorusRateHz: number;
  chorusDepthSec: number;
  makeupGain: number;
  roomSend: number;
  plateSend: number;
}

interface GuitarFxSpec {
  id: ResolvedGuitarFxId;
  label: string;
  shortLabel: string;
  hpHz: number;
  driveWet: number;
  driveAmount: number;
  bodyHz: number;
  bodyDb: number;
  presHz: number;
  presDb: number;
  cabLpHz: number;
  compThreshold: number;
  compRatio: number;
  compAttack: number;
  compRelease: number;
  chorusMix: number;
  chorusRateHz: number;
  delayMix: number;
  delayTimeSec: number;
  delayFeedback: number;
  makeupGain: number;
  roomSend: number;
  plateSend: number;
}

export const BASS_FX_SPECS: Record<ResolvedBassFxId, BassFxSpec> = {
  upright_wood: {
    id: 'upright_wood',
    label: 'Acoustic Mic Warmth',
    shortLabel: 'Acoustic Mic',
    hpHz: 38,
    driveWet: 0.12,
    driveAmount: 1.5,
    lowShelfHz: 115,
    lowShelfDb: 2.8,
    midHz: 860,
    midDb: 1.8,
    midQ: 1.0,
    lpHz: 4600,
    compThreshold: -21,
    compRatio: 2.6,
    compAttack: 0.016,
    compRelease: 0.16,
    makeupGain: 1.08,
    roomSend: 0.22,
    plateSend: 0.12,
  },
  vintage_tube: {
    id: 'vintage_tube',
    label: 'Ampeg B-15 Tube',
    shortLabel: 'Ampeg Tube',
    hpHz: 35,
    driveWet: 0.28,
    driveAmount: 2.2,
    lowShelfHz: 96,
    lowShelfDb: 3.4,
    midHz: 680,
    midDb: 1.6,
    midQ: 1.0,
    lpHz: 3400,
    compThreshold: -22,
    compRatio: 3.6,
    compAttack: 0.014,
    compRelease: 0.15,
    makeupGain: 1.12,
    roomSend: 0.13,
    plateSend: 0.07,
  },
  funk_punch: {
    id: 'funk_punch',
    label: 'Tight FET Funk Comp',
    shortLabel: 'FET Funk',
    hpHz: 40,
    driveWet: 0.18,
    driveAmount: 1.8,
    lowShelfHz: 84,
    lowShelfDb: 2.4,
    midHz: 1380,
    midDb: 3.2,
    midQ: 1.1,
    lpHz: 6800,
    compThreshold: -24,
    compRatio: 5.2,
    compAttack: 0.006,
    compRelease: 0.11,
    makeupGain: 1.18,
    roomSend: 0.09,
    plateSend: 0.04,
  },
  rock_drive: {
    id: 'rock_drive',
    label: 'SVT Rock Drive',
    shortLabel: 'SVT Drive',
    hpHz: 42,
    driveWet: 0.42,
    driveAmount: 3.4,
    lowShelfHz: 92,
    lowShelfDb: 2.6,
    midHz: 820,
    midDb: 3.0,
    midQ: 1.15,
    lpHz: 4400,
    compThreshold: -23,
    compRatio: 4.5,
    compAttack: 0.009,
    compRelease: 0.13,
    makeupGain: 1.15,
    roomSend: 0.14,
    plateSend: 0.06,
  },
  dub_sub: {
    id: 'dub_sub',
    label: 'Deep Dub Sub Cab',
    shortLabel: 'Dub Sub',
    hpHz: 30,
    driveWet: 0.22,
    driveAmount: 1.8,
    lowShelfHz: 68,
    lowShelfDb: 5.2,
    midHz: 320,
    midDb: -1.8,
    midQ: 0.9,
    lpHz: 1150,
    compThreshold: -21,
    compRatio: 4.0,
    compAttack: 0.018,
    compRelease: 0.18,
    makeupGain: 1.14,
    roomSend: 0.08,
    plateSend: 0.06,
  },
  dry: {
    id: 'dry',
    label: 'Clean Direct DI',
    shortLabel: 'Direct DI',
    hpHz: 34,
    driveWet: 0,
    driveAmount: 1.0,
    lowShelfHz: 100,
    lowShelfDb: 0.8,
    midHz: 800,
    midDb: 0,
    midQ: 1.0,
    lpHz: 12000,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.15,
    makeupGain: 1.0,
    roomSend: 0.06,
    plateSend: 0.02,
  },
};

export const KEYS_FX_SPECS: Record<ResolvedKeysFxId, KeysFxSpec> = {
  concert_hall: {
    id: 'concert_hall',
    label: 'Concert Grand Polish',
    shortLabel: 'Grand Polish',
    hpHz: 86,
    driveWet: 0.06,
    driveAmount: 1.3,
    midHz: 2400,
    midDb: 1.0,
    airHz: 6200,
    airDb: 2.2,
    lpHz: 15500,
    compThreshold: -20,
    compRatio: 2.1,
    compAttack: 0.018,
    compRelease: 0.2,
    chorusMix: 0,
    chorusRateHz: 0.35,
    chorusDepthSec: 0.001,
    makeupGain: 1.06,
    roomSend: 0.22,
    plateSend: 0.86,
  },
  rhodes_suitcase: {
    id: 'rhodes_suitcase',
    label: 'Suitcase Vibrato & Shimmer',
    shortLabel: 'Suitcase FX',
    hpHz: 94,
    driveWet: 0.18,
    driveAmount: 1.9,
    midHz: 2700,
    midDb: 1.8,
    airHz: 5400,
    airDb: 1.4,
    lpHz: 11800,
    compThreshold: -22,
    compRatio: 2.8,
    compAttack: 0.012,
    compRelease: 0.17,
    chorusMix: 0.28,
    chorusRateHz: 0.45,
    chorusDepthSec: 0.0028,
    makeupGain: 1.08,
    roomSend: 0.18,
    plateSend: 0.74,
  },
  wurli_bark: {
    id: 'wurli_bark',
    label: 'Reed Amp Tube Bark',
    shortLabel: 'Tube Bark',
    hpHz: 110,
    driveWet: 0.34,
    driveAmount: 2.9,
    midHz: 1450,
    midDb: 2.6,
    airHz: 4800,
    airDb: 1.0,
    lpHz: 8800,
    compThreshold: -23,
    compRatio: 3.4,
    compAttack: 0.009,
    compRelease: 0.14,
    chorusMix: 0.14,
    chorusRateHz: 0.55,
    chorusDepthSec: 0.0018,
    makeupGain: 1.1,
    roomSend: 0.16,
    plateSend: 0.56,
  },
  hammond_leslie: {
    id: 'hammond_leslie',
    label: 'Leslie Rotary Tube Cab',
    shortLabel: 'Leslie Cab',
    hpHz: 92,
    driveWet: 0.38,
    driveAmount: 3.2,
    midHz: 1200,
    midDb: 1.8,
    airHz: 4200,
    airDb: 1.5,
    lpHz: 6200,
    compThreshold: -22,
    compRatio: 3.2,
    compAttack: 0.01,
    compRelease: 0.15,
    chorusMix: 0.46,
    chorusRateHz: 5.4,
    chorusDepthSec: 0.0032,
    makeupGain: 1.1,
    roomSend: 0.2,
    plateSend: 0.52,
  },
  neo_soul_lush: {
    id: 'neo_soul_lush',
    label: 'Neo-Soul Velvet Chorus',
    shortLabel: 'Velvet Chorus',
    hpHz: 96,
    driveWet: 0.22,
    driveAmount: 2.0,
    midHz: 520,
    midDb: 1.6,
    airHz: 4500,
    airDb: -1.4,
    lpHz: 6800,
    compThreshold: -23,
    compRatio: 3.0,
    compAttack: 0.015,
    compRelease: 0.2,
    chorusMix: 0.42,
    chorusRateHz: 0.36,
    chorusDepthSec: 0.0036,
    makeupGain: 1.08,
    roomSend: 0.2,
    plateSend: 0.92,
  },
  vibe_motor: {
    id: 'vibe_motor',
    label: 'Vibrafono Air & Shimmer',
    shortLabel: 'Vibes Air',
    hpHz: 115,
    driveWet: 0.05,
    driveAmount: 1.2,
    midHz: 2200,
    midDb: 0.8,
    airHz: 6600,
    airDb: 2.6,
    lpHz: 15000,
    compThreshold: -20,
    compRatio: 2.0,
    compAttack: 0.02,
    compRelease: 0.22,
    chorusMix: 0.18,
    chorusRateHz: 0.5,
    chorusDepthSec: 0.0018,
    makeupGain: 1.05,
    roomSend: 0.24,
    plateSend: 0.96,
  },
  dry: {
    id: 'dry',
    label: 'Clean Studio Direct',
    shortLabel: 'Studio Direct',
    hpHz: 92,
    driveWet: 0,
    driveAmount: 1.0,
    midHz: 2400,
    midDb: 0,
    airHz: 6000,
    airDb: 0,
    lpHz: 16000,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.16,
    chorusMix: 0,
    chorusRateHz: 0.4,
    chorusDepthSec: 0.001,
    makeupGain: 1.0,
    roomSend: 0.12,
    plateSend: 0.32,
  },
};

export const GUITAR_FX_SPECS: Record<ResolvedGuitarFxId, GuitarFxSpec> = {
  jazz_polytone: {
    id: 'jazz_polytone',
    label: 'Polytone Jazz Amp',
    shortLabel: 'Polytone Amp',
    hpHz: 122,
    driveWet: 0.2,
    driveAmount: 1.9,
    bodyHz: 245,
    bodyDb: 2.8,
    presHz: 1650,
    presDb: 1.0,
    cabLpHz: 3900,
    compThreshold: -22,
    compRatio: 3.1,
    compAttack: 0.014,
    compRelease: 0.16,
    chorusMix: 0.08,
    chorusRateHz: 0.38,
    delayMix: 0.08,
    delayTimeSec: 0.14,
    delayFeedback: 0.14,
    makeupGain: 1.12,
    roomSend: 0.18,
    plateSend: 0.62,
  },
  funk_clean_comp: {
    id: 'funk_clean_comp',
    label: '1176 Funk + Twin Cab',
    shortLabel: '1176 Funk',
    hpHz: 168,
    driveWet: 0.18,
    driveAmount: 1.8,
    bodyHz: 340,
    bodyDb: -2.0,
    presHz: 3050,
    presDb: 3.2,
    cabLpHz: 6800,
    compThreshold: -26,
    compRatio: 5.8,
    compAttack: 0.004,
    compRelease: 0.09,
    chorusMix: 0.06,
    chorusRateHz: 0.55,
    delayMix: 0,
    delayTimeSec: 0.11,
    delayFeedback: 0.08,
    makeupGain: 1.24,
    roomSend: 0.12,
    plateSend: 0.34,
  },
  acoustic_studio: {
    id: 'acoustic_studio',
    label: 'Condenser Mic & Air',
    shortLabel: 'Acoustic Mic',
    hpHz: 118,
    driveWet: 0.08,
    driveAmount: 1.3,
    bodyHz: 270,
    bodyDb: -2.2,
    presHz: 5800,
    presDb: 2.8,
    cabLpHz: 14500,
    compThreshold: -21,
    compRatio: 2.8,
    compAttack: 0.014,
    compRelease: 0.16,
    chorusMix: 0.14,
    chorusRateHz: 0.35,
    delayMix: 0.06,
    delayTimeSec: 0.18,
    delayFeedback: 0.12,
    makeupGain: 1.1,
    roomSend: 0.22,
    plateSend: 0.78,
  },
  blues_tweed: {
    id: 'blues_tweed',
    label: 'Fender Tweed + Slap',
    shortLabel: 'Tweed Crunch',
    hpHz: 136,
    driveWet: 0.42,
    driveAmount: 3.5,
    bodyHz: 280,
    bodyDb: 1.6,
    presHz: 2050,
    presDb: 2.8,
    cabLpHz: 4800,
    compThreshold: -23,
    compRatio: 3.8,
    compAttack: 0.009,
    compRelease: 0.14,
    chorusMix: 0,
    chorusRateHz: 0.4,
    delayMix: 0.2,
    delayTimeSec: 0.118,
    delayFeedback: 0.18,
    makeupGain: 1.16,
    roomSend: 0.2,
    plateSend: 0.68,
  },
  studio_chorus: {
    id: 'studio_chorus',
    label: 'JC-120 Chorus + Tape',
    shortLabel: 'JC-120 Chorus',
    hpHz: 142,
    driveWet: 0.14,
    driveAmount: 1.5,
    bodyHz: 260,
    bodyDb: -1.0,
    presHz: 2900,
    presDb: 2.2,
    cabLpHz: 8400,
    compThreshold: -22,
    compRatio: 3.4,
    compAttack: 0.01,
    compRelease: 0.15,
    chorusMix: 0.38,
    chorusRateHz: 0.48,
    delayMix: 0.22,
    delayTimeSec: 0.265,
    delayFeedback: 0.24,
    makeupGain: 1.14,
    roomSend: 0.18,
    plateSend: 0.82,
  },
  dry: {
    id: 'dry',
    label: 'Clean Direct DI',
    shortLabel: 'Direct DI',
    hpHz: 130,
    driveWet: 0,
    driveAmount: 1.0,
    bodyHz: 250,
    bodyDb: 0,
    presHz: 2400,
    presDb: 0,
    cabLpHz: 15000,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.15,
    makeupGain: 1.0,
    chorusMix: 0,
    chorusRateHz: 0.4,
    delayMix: 0,
    delayTimeSec: 0.15,
    delayFeedback: 0.1,
    roomSend: 0.1,
    plateSend: 0.28,
  },
};

export const BASS_FX_OPTIONS: Array<{ id: BassFxPresetId; label: string }> = [
  { id: 'auto', label: 'Auto (per strumento)' },
  { id: 'upright_wood', label: 'Acoustic Mic Warmth' },
  { id: 'vintage_tube', label: 'Ampeg B-15 Tube' },
  { id: 'funk_punch', label: 'Tight FET Funk Comp' },
  { id: 'rock_drive', label: 'SVT Rock Drive' },
  { id: 'dub_sub', label: 'Deep Dub Sub Cab' },
  { id: 'dry', label: 'Clean Direct DI' },
];

export const KEYS_FX_OPTIONS: Array<{ id: KeysFxPresetId; label: string }> = [
  { id: 'auto', label: 'Auto (per strumento)' },
  { id: 'concert_hall', label: 'Concert Grand Polish' },
  { id: 'rhodes_suitcase', label: 'Suitcase Vibrato & Shimmer' },
  { id: 'wurli_bark', label: 'Reed Amp Tube Bark' },
  { id: 'hammond_leslie', label: 'Leslie Rotary Tube Cab' },
  { id: 'neo_soul_lush', label: 'Neo-Soul Velvet Chorus' },
  { id: 'vibe_motor', label: 'Vibrafono Air & Shimmer' },
  { id: 'dry', label: 'Clean Studio Direct' },
];

export const GUITAR_FX_OPTIONS: Array<{ id: GuitarFxPresetId; label: string }> = [
  { id: 'auto', label: 'Auto (per strumento)' },
  { id: 'jazz_polytone', label: 'Polytone Jazz Amp' },
  { id: 'funk_clean_comp', label: '1176 Funk + Twin Cab' },
  { id: 'acoustic_studio', label: 'Condenser Mic & Air' },
  { id: 'blues_tweed', label: 'Fender Tweed + Slap' },
  { id: 'studio_chorus', label: 'JC-120 Chorus + Tape' },
  { id: 'dry', label: 'Clean Direct DI' },
];

export function resolveAutoBassFx(
  instrument: BassInstrumentId,
  bassStyle?: BassPatternStyle
): ResolvedBassFxId {
  if (instrument === 'double_bass') return 'upright_wood';
  if (instrument === 'slap_bass' || bassStyle === 'slap_pop' || bassStyle === 'funk_sync') {
    return 'funk_punch';
  }
  if (instrument === 'rickenbacker_pick' || bassStyle === 'rock_8ths') {
    return 'rock_drive';
  }
  if (instrument === 'fretless_warm' || bassStyle === 'reggae_dub') {
    return 'dub_sub';
  }
  if (instrument === 'synth_sub') return 'funk_punch';
  return 'vintage_tube';
}

export function resolveAutoKeysFx(
  instrument: ChordInstrumentId,
  compStyle?: CompingPatternStyle
): ResolvedKeysFxId {
  if (instrument === 'hammond_organ') return 'hammond_leslie';
  if (instrument === 'vibraphone') return 'vibe_motor';
  if (instrument === 'wurlitzer' || instrument === 'pianet_t') return 'wurli_bark';
  if (instrument === 'warm_pad' || compStyle === 'neo_soul_rub') return 'neo_soul_lush';
  if (instrument === 'rhodes_73') return 'rhodes_suitcase';
  return 'concert_hall';
}

export function resolveAutoGuitarFx(
  instrument: GuitarInstrumentId,
  guitarStyle?: CompingPatternStyle
): ResolvedGuitarFxId {
  if (instrument === 'acoustic_guitar' || instrument === 'archtop_acoustic') {
    return 'acoustic_studio';
  }
  if (instrument === 'jazz_guitar') return 'jazz_polytone';
  if (instrument === 'gretsch_hollow') {
    if (guitarStyle === 'blues_shuffle_comp' || guitarStyle === 'pop_quarters') {
      return 'blues_tweed';
    }
    if (guitarStyle === 'arpeggio' || guitarStyle === 'neo_soul_rub') {
      return 'studio_chorus';
    }
    return 'blues_tweed';
  }
  if (guitarStyle === 'funk_stabs' || guitarStyle === 'reggae_skank') {
    return 'funk_clean_comp';
  }
  if (guitarStyle === 'arpeggio' || guitarStyle === 'neo_soul_rub') {
    return 'studio_chorus';
  }
  return 'funk_clean_comp';
}

const tubeCurveCache = new Map<string, Float32Array<ArrayBuffer>>();

function getAsymmetricTubeCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = amount.toFixed(1);
  const cached = tubeCurveCache.get(key);
  if (cached) return cached;
  const n = 1024;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(1, amount);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Asymmetric vacuum-tube curve adds warm 2nd harmonic richness without brittle fuzz
    const asym = x >= 0 ? Math.tanh(x * k * 1.12) : Math.tanh(x * k * 0.92);
    curve[i] = asym / Math.max(0.4, norm);
  }
  tubeCurveCache.set(key, curve);
  return curve;
}

interface ActiveVoice {
  stop: (atTime: number) => void;
  startTime: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Trims leading silence from melodic instrument samples so attacks lock to the drum grid
 * with microsecond accuracy without losing natural pluck/hammer onset.
 */
function trimInstrumentOnset(ctx: AudioContext, decoded: AudioBuffer): AudioBuffer {
  const numCh = decoded.numberOfChannels;
  const sr = decoded.sampleRate;
  const origLen = decoded.length;

  let onset = 0;
  const threshold = 0.0028;
  outer: for (let i = 0; i < Math.min(origLen, sr * 0.4); i++) {
    for (let ch = 0; ch < numCh; ch++) {
      if (Math.abs(decoded.getChannelData(ch)[i]) > threshold) {
        onset = Math.max(0, i - 16);
        break outer;
      }
    }
  }

  // Cap overly long 20s Rhodes/Piano tails to 5.5s for crisp memory usage
  const maxLen = Math.min(origLen - onset, Math.floor(sr * 5.5));
  if (onset === 0 && maxLen === origLen) return decoded;

  const out = ctx.createBuffer(numCh, Math.max(1, maxLen), sr);
  for (let ch = 0; ch < numCh; ch++) {
    const src = decoded.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < maxLen; i++) {
      dst[i] = src[onset + i];
    }
    // 0.35ms micro fade-in
    const ramp = Math.min(maxLen, 16);
    for (let i = 0; i < ramp; i++) {
      dst[i] *= i / ramp;
    }
  }
  return out;
}

/**
 * Multi-sample + DSP Web Audio band engine for Bass, Rhodes, Piano, Upright, Wurlitzer,
 * Pianet, CP80, Acoustic & Funk Guitars, Vibraphone, Hammond B3 & Analog Synth.
 * Features exponential velocity curves, velocity-sensitive dynamic filtering,
 * round-robin sample alternation, and instrument-specific studio tone shaping.
 */
export class KronoBandEngine {
  private bufferCache: Map<string, AudioBuffer> = new Map();
  private fetchPromises: Map<string, Promise<AudioBuffer | null>> = new Map();
  private instrumentStates: Map<BandInstrumentId, InstrumentLoadState> = new Map();
  private loadPromises: Map<BandInstrumentId, Promise<void>> = new Map();
  private stateListeners: Set<() => void> = new Set();
  private rrCounter: Map<string, number> = new Map();

  // Persistent per-category studio FX channel strips (created lazily once AudioContext exists)
  private busCtx: AudioContext | null = null;
  private bassToneBus: GainNode | null = null;
  private chordToneBus: GainNode | null = null;
  private guitarToneBus: GainNode | null = null;

  private activeBassFx: ResolvedBassFxId = 'vintage_tube';
  private activeKeysFx: ResolvedKeysFxId = 'rhodes_suitcase';
  private activeGuitarFx: ResolvedGuitarFxId = 'funk_clean_comp';

  // Bass FX rack nodes
  private bassNodes: {
    hp: BiquadFilterNode;
    dryGain: GainNode;
    driveGain: GainNode;
    shaper: WaveShaperNode;
    lowShelf: BiquadFilterNode;
    midPeak: BiquadFilterNode;
    lpf: BiquadFilterNode;
    comp: DynamicsCompressorNode;
    makeup: GainNode;
    room: GainNode;
    plate: GainNode;
  } | null = null;

  // Keys FX rack nodes (Tube warmth + EQ + Comp + Stereo Modulated Chorus/Leslie)
  private keysNodes: {
    hp: BiquadFilterNode;
    dryGain: GainNode;
    driveGain: GainNode;
    shaper: WaveShaperNode;
    midPeak: BiquadFilterNode;
    airShelf: BiquadFilterNode;
    lpf: BiquadFilterNode;
    comp: DynamicsCompressorNode;
    chorusMix: GainNode;
    chorusLfo: OscillatorNode;
    chorusDepthL: GainNode;
    chorusDepthR: GainNode;
    makeup: GainNode;
    room: GainNode;
    plate: GainNode;
  } | null = null;

  // Guitar FX rack nodes (Amp Tube Drive + Speaker Cab EQ + 1176 Comp + Stereo Chorus + Tape Slapback Delay)
  private guitarNodes: {
    hp: BiquadFilterNode;
    dryGain: GainNode;
    driveGain: GainNode;
    shaper: WaveShaperNode;
    bodyPeak: BiquadFilterNode;
    presPeak: BiquadFilterNode;
    cabLpf: BiquadFilterNode;
    comp: DynamicsCompressorNode;
    chorusMix: GainNode;
    chorusLfo: OscillatorNode;
    delayNode: DelayNode;
    delayFb: GainNode;
    delayMix: GainNode;
    makeup: GainNode;
    room: GainNode;
    plate: GainNode;
  } | null = null;

  private activeBassVoice: ActiveVoice | null = null;
  private activeChordVoices: ActiveVoice[] = [];
  private activeGuitarVoices: ActiveVoice[] = [];

  public subscribeLoadState(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.stateListeners.forEach((fn) => fn());
  }

  public getInstrumentState(id: BandInstrumentId): InstrumentLoadState {
    const manifest = BAND_INSTRUMENT_MANIFESTS[id];
    if (!manifest || manifest.zones.length === 0) return 'ready';
    return this.instrumentStates.get(id) ?? 'idle';
  }

  public setBassFxPreset(preset: ResolvedBassFxId) {
    this.activeBassFx = preset;
    this.applyBassFxParams();
  }

  public setKeysFxPreset(preset: ResolvedKeysFxId) {
    this.activeKeysFx = preset;
    this.applyKeysFxParams();
  }

  public setGuitarFxPreset(preset: ResolvedGuitarFxId) {
    this.activeGuitarFx = preset;
    this.applyGuitarFxParams();
  }

  private applyBassFxParams() {
    if (!this.busCtx || !this.bassNodes) return;
    const now = this.busCtx.currentTime;
    const sp = BASS_FX_SPECS[this.activeBassFx] ?? BASS_FX_SPECS.vintage_tube;
    const n = this.bassNodes;

    n.hp.frequency.setTargetAtTime(sp.hpHz, now, 0.025);
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet * 0.55, now, 0.025);
    n.driveGain.gain.setTargetAtTime(sp.driveWet, now, 0.025);
    n.shaper.curve = getAsymmetricTubeCurve(sp.driveAmount);

    n.lowShelf.frequency.setTargetAtTime(sp.lowShelfHz, now, 0.025);
    n.lowShelf.gain.setTargetAtTime(sp.lowShelfDb, now, 0.025);
    n.midPeak.frequency.setTargetAtTime(sp.midHz, now, 0.025);
    n.midPeak.Q.setTargetAtTime(sp.midQ, now, 0.025);
    n.midPeak.gain.setTargetAtTime(sp.midDb, now, 0.025);
    n.lpf.frequency.setTargetAtTime(sp.lpHz, now, 0.025);

    n.comp.threshold.setTargetAtTime(sp.compThreshold, now, 0.025);
    n.comp.ratio.setTargetAtTime(sp.compRatio, now, 0.025);
    n.comp.attack.setTargetAtTime(sp.compAttack, now, 0.025);
    n.comp.release.setTargetAtTime(sp.compRelease, now, 0.025);

    n.makeup.gain.setTargetAtTime(sp.makeupGain, now, 0.025);
    n.room.gain.setTargetAtTime(sp.roomSend, now, 0.03);
    n.plate.gain.setTargetAtTime(sp.plateSend, now, 0.03);
  }

  private applyKeysFxParams() {
    if (!this.busCtx || !this.keysNodes) return;
    const now = this.busCtx.currentTime;
    const sp = KEYS_FX_SPECS[this.activeKeysFx] ?? KEYS_FX_SPECS.rhodes_suitcase;
    const n = this.keysNodes;

    n.hp.frequency.setTargetAtTime(sp.hpHz, now, 0.025);
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet * 0.5, now, 0.025);
    n.driveGain.gain.setTargetAtTime(sp.driveWet, now, 0.025);
    n.shaper.curve = getAsymmetricTubeCurve(sp.driveAmount);

    n.midPeak.frequency.setTargetAtTime(sp.midHz, now, 0.025);
    n.midPeak.gain.setTargetAtTime(sp.midDb, now, 0.025);
    n.airShelf.frequency.setTargetAtTime(sp.airHz, now, 0.025);
    n.airShelf.gain.setTargetAtTime(sp.airDb, now, 0.025);
    n.lpf.frequency.setTargetAtTime(sp.lpHz, now, 0.025);

    n.comp.threshold.setTargetAtTime(sp.compThreshold, now, 0.025);
    n.comp.ratio.setTargetAtTime(sp.compRatio, now, 0.025);
    n.comp.attack.setTargetAtTime(sp.compAttack, now, 0.025);
    n.comp.release.setTargetAtTime(sp.compRelease, now, 0.025);

    n.chorusMix.gain.setTargetAtTime(sp.chorusMix, now, 0.035);
    n.chorusLfo.frequency.setTargetAtTime(sp.chorusRateHz, now, 0.08);
    n.chorusDepthL.gain.setTargetAtTime(sp.chorusDepthSec, now, 0.04);
    n.chorusDepthR.gain.setTargetAtTime(-sp.chorusDepthSec, now, 0.04);

    n.makeup.gain.setTargetAtTime(sp.makeupGain, now, 0.025);
    n.room.gain.setTargetAtTime(sp.roomSend, now, 0.03);
    n.plate.gain.setTargetAtTime(sp.plateSend, now, 0.03);
  }

  private applyGuitarFxParams() {
    if (!this.busCtx || !this.guitarNodes) return;
    const now = this.busCtx.currentTime;
    const sp = GUITAR_FX_SPECS[this.activeGuitarFx] ?? GUITAR_FX_SPECS.funk_clean_comp;
    const n = this.guitarNodes;

    n.hp.frequency.setTargetAtTime(sp.hpHz, now, 0.025);
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet * 0.55, now, 0.025);
    n.driveGain.gain.setTargetAtTime(sp.driveWet, now, 0.025);
    n.shaper.curve = getAsymmetricTubeCurve(sp.driveAmount);

    n.bodyPeak.frequency.setTargetAtTime(sp.bodyHz, now, 0.025);
    n.bodyPeak.gain.setTargetAtTime(sp.bodyDb, now, 0.025);
    n.presPeak.frequency.setTargetAtTime(sp.presHz, now, 0.025);
    n.presPeak.gain.setTargetAtTime(sp.presDb, now, 0.025);
    n.cabLpf.frequency.setTargetAtTime(sp.cabLpHz, now, 0.025);

    n.comp.threshold.setTargetAtTime(sp.compThreshold, now, 0.025);
    n.comp.ratio.setTargetAtTime(sp.compRatio, now, 0.025);
    n.comp.attack.setTargetAtTime(sp.compAttack, now, 0.025);
    n.comp.release.setTargetAtTime(sp.compRelease, now, 0.025);

    n.chorusMix.gain.setTargetAtTime(sp.chorusMix, now, 0.035);
    n.chorusLfo.frequency.setTargetAtTime(sp.chorusRateHz, now, 0.06);

    n.delayNode.delayTime.setTargetAtTime(sp.delayTimeSec, now, 0.06);
    n.delayFb.gain.setTargetAtTime(sp.delayFeedback, now, 0.04);
    n.delayMix.gain.setTargetAtTime(sp.delayMix, now, 0.035);

    n.makeup.gain.setTargetAtTime(sp.makeupGain, now, 0.025);
    n.room.gain.setTargetAtTime(sp.roomSend, now, 0.03);
    n.plate.gain.setTargetAtTime(sp.plateSend, now, 0.03);
  }

  private ensureBuses(): {
    ctx: AudioContext;
    bassBus: GainNode;
    chordBus: GainNode;
    guitarBus: GainNode;
  } | null {
    const buses = audioEngine.getBandBuses();
    if (!buses) return null;
    const { ctx, dryBus, roomSend, bandReverbSend } = buses;

    if (
      this.busCtx !== ctx ||
      !this.bassToneBus ||
      !this.chordToneBus ||
      !this.guitarToneBus
    ) {
      this.busCtx = ctx;
      const now = ctx.currentTime;

      // ── 1. BASS STUDIO CHANNEL STRIP (HPF -> Parallel Tube Preamp -> EQ -> Opto/FET Comp -> Sends) ──
      const bassIn = ctx.createGain();
      const bassHp = ctx.createBiquadFilter();
      bassHp.type = 'highpass';
      bassHp.Q.setValueAtTime(0.707, now);

      const bassDry = ctx.createGain();
      const bassDriveGain = ctx.createGain();
      const bassShaper = ctx.createWaveShaper();
      bassShaper.oversample = '2x';
      const bassSum = ctx.createGain();

      const bassLowShelf = ctx.createBiquadFilter();
      bassLowShelf.type = 'lowshelf';
      const bassMidPeak = ctx.createBiquadFilter();
      bassMidPeak.type = 'peaking';
      const bassLpf = ctx.createBiquadFilter();
      bassLpf.type = 'lowpass';
      bassLpf.Q.setValueAtTime(0.707, now);

      const bassComp = ctx.createDynamicsCompressor();
      bassComp.knee.setValueAtTime(10, now);
      const bassMakeup = ctx.createGain();
      const bassRoom = ctx.createGain();
      const bassPlate = ctx.createGain();

      bassIn.connect(bassHp);
      bassHp.connect(bassDry);
      bassHp.connect(bassShaper);
      bassShaper.connect(bassDriveGain);
      bassDry.connect(bassSum);
      bassDriveGain.connect(bassSum);
      bassSum.connect(bassLowShelf);
      bassLowShelf.connect(bassMidPeak);
      bassMidPeak.connect(bassLpf);
      bassLpf.connect(bassComp);
      bassComp.connect(bassMakeup);
      bassMakeup.connect(dryBus);
      bassMakeup.connect(bassRoom);
      bassRoom.connect(roomSend);
      bassMakeup.connect(bassPlate);
      bassPlate.connect(bandReverbSend);

      this.bassToneBus = bassIn;
      this.bassNodes = {
        hp: bassHp,
        dryGain: bassDry,
        driveGain: bassDriveGain,
        shaper: bassShaper,
        lowShelf: bassLowShelf,
        midPeak: bassMidPeak,
        lpf: bassLpf,
        comp: bassComp,
        makeup: bassMakeup,
        room: bassRoom,
        plate: bassPlate,
      };

      // ── 2. PIANO / KEYS STUDIO CHANNEL STRIP (HPF -> Preamp -> EQ -> Comp -> Stereo Chorus/Leslie -> Sends) ──
      const chordIn = ctx.createGain();
      const keysHp = ctx.createBiquadFilter();
      keysHp.type = 'highpass';
      keysHp.Q.setValueAtTime(0.707, now);

      const keysDry = ctx.createGain();
      const keysDriveGain = ctx.createGain();
      const keysShaper = ctx.createWaveShaper();
      keysShaper.oversample = '2x';
      const keysSum = ctx.createGain();

      const keysMid = ctx.createBiquadFilter();
      keysMid.type = 'peaking';
      keysMid.Q.setValueAtTime(0.85, now);
      const keysAir = ctx.createBiquadFilter();
      keysAir.type = 'highshelf';
      const keysLpf = ctx.createBiquadFilter();
      keysLpf.type = 'lowpass';
      keysLpf.Q.setValueAtTime(0.707, now);

      const keysComp = ctx.createDynamicsCompressor();
      keysComp.knee.setValueAtTime(12, now);

      // Persistent Stereo Modulated Chorus / Leslie Rack
      const keysChorusMix = ctx.createGain();
      const keysDelayL = ctx.createDelay(0.06);
      keysDelayL.delayTime.setValueAtTime(0.014, now);
      const keysDelayR = ctx.createDelay(0.06);
      keysDelayR.delayTime.setValueAtTime(0.019, now);
      const keysChorusLfo = ctx.createOscillator();
      keysChorusLfo.type = 'sine';
      keysChorusLfo.frequency.setValueAtTime(0.45, now);
      const keysDepthL = ctx.createGain();
      const keysDepthR = ctx.createGain();
      keysChorusLfo.connect(keysDepthL);
      keysChorusLfo.connect(keysDepthR);
      keysDepthL.connect(keysDelayL.delayTime);
      keysDepthR.connect(keysDelayR.delayTime);
      keysChorusLfo.start(now);

      const keysPanL = ctx.createStereoPanner();
      keysPanL.pan.setValueAtTime(-0.76, now);
      const keysPanR = ctx.createStereoPanner();
      keysPanR.pan.setValueAtTime(0.76, now);

      const keysMakeup = ctx.createGain();
      const keysRoom = ctx.createGain();
      const keysPlate = ctx.createGain();

      chordIn.connect(keysHp);
      keysHp.connect(keysDry);
      keysHp.connect(keysShaper);
      keysShaper.connect(keysDriveGain);
      keysDry.connect(keysSum);
      keysDriveGain.connect(keysSum);
      keysSum.connect(keysMid);
      keysMid.connect(keysAir);
      keysAir.connect(keysLpf);
      keysLpf.connect(keysComp);

      keysComp.connect(keysMakeup);
      keysComp.connect(keysDelayL);
      keysComp.connect(keysDelayR);
      keysDelayL.connect(keysPanL);
      keysDelayR.connect(keysPanR);
      keysPanL.connect(keysChorusMix);
      keysPanR.connect(keysChorusMix);
      keysChorusMix.connect(keysMakeup);

      keysMakeup.connect(dryBus);
      keysMakeup.connect(keysRoom);
      keysRoom.connect(roomSend);
      keysMakeup.connect(keysPlate);
      keysPlate.connect(bandReverbSend);

      this.chordToneBus = chordIn;
      this.keysNodes = {
        hp: keysHp,
        dryGain: keysDry,
        driveGain: keysDriveGain,
        shaper: keysShaper,
        midPeak: keysMid,
        airShelf: keysAir,
        lpf: keysLpf,
        comp: keysComp,
        chorusMix: keysChorusMix,
        chorusLfo: keysChorusLfo,
        chorusDepthL: keysDepthL,
        chorusDepthR: keysDepthR,
        makeup: keysMakeup,
        room: keysRoom,
        plate: keysPlate,
      };

      // ── 3. GUITAR STUDIO AMP + CAB + FX STRIP (HPF -> Tube Amp -> Cab EQ -> 1176 Comp -> Chorus + Tape Slapback -> Sends) ──
      const guitarIn = ctx.createGain();
      const gtrHp = ctx.createBiquadFilter();
      gtrHp.type = 'highpass';
      gtrHp.Q.setValueAtTime(0.707, now);

      const gtrDry = ctx.createGain();
      const gtrDriveGain = ctx.createGain();
      const gtrShaper = ctx.createWaveShaper();
      gtrShaper.oversample = '2x';
      const gtrSum = ctx.createGain();

      const gtrBody = ctx.createBiquadFilter();
      gtrBody.type = 'peaking';
      gtrBody.Q.setValueAtTime(0.95, now);
      const gtrPres = ctx.createBiquadFilter();
      gtrPres.type = 'peaking';
      gtrPres.Q.setValueAtTime(0.9, now);
      const gtrCabLpf = ctx.createBiquadFilter();
      gtrCabLpf.type = 'lowpass';
      gtrCabLpf.Q.setValueAtTime(0.85, now);

      const gtrComp = ctx.createDynamicsCompressor();
      gtrComp.knee.setValueAtTime(9, now);

      // Stereo JC-120 Chorus
      const gtrChorusMix = ctx.createGain();
      const gtrChDelayL = ctx.createDelay(0.05);
      gtrChDelayL.delayTime.setValueAtTime(0.012, now);
      const gtrChDelayR = ctx.createDelay(0.05);
      gtrChDelayR.delayTime.setValueAtTime(0.017, now);
      const gtrChLfo = ctx.createOscillator();
      gtrChLfo.type = 'sine';
      gtrChLfo.frequency.setValueAtTime(0.48, now);
      const gtrChDepthL = ctx.createGain();
      gtrChDepthL.gain.setValueAtTime(0.0024, now);
      const gtrChDepthR = ctx.createGain();
      gtrChDepthR.gain.setValueAtTime(-0.0024, now);
      gtrChLfo.connect(gtrChDepthL);
      gtrChLfo.connect(gtrChDepthR);
      gtrChDepthL.connect(gtrChDelayL.delayTime);
      gtrChDepthR.connect(gtrChDelayR.delayTime);
      gtrChLfo.start(now);

      const gtrChPanL = ctx.createStereoPanner();
      gtrChPanL.pan.setValueAtTime(-0.7, now);
      const gtrChPanR = ctx.createStereoPanner();
      gtrChPanR.pan.setValueAtTime(0.7, now);

      // Damped Studio Slapback / Tape Echo
      const gtrDelayNode = ctx.createDelay(0.6);
      gtrDelayNode.delayTime.setValueAtTime(0.14, now);
      const gtrDelayLp = ctx.createBiquadFilter();
      gtrDelayLp.type = 'lowpass';
      gtrDelayLp.frequency.setValueAtTime(2600, now);
      const gtrDelayFb = ctx.createGain();
      const gtrDelayMix = ctx.createGain();
      const gtrDelayPan = ctx.createStereoPanner();
      gtrDelayPan.pan.setValueAtTime(-0.28, now); // Answer opposite guitar's +0.22 pan for lush studio stereo!

      const gtrMakeup = ctx.createGain();
      const gtrRoom = ctx.createGain();
      const gtrPlate = ctx.createGain();

      guitarIn.connect(gtrHp);
      gtrHp.connect(gtrDry);
      gtrHp.connect(gtrShaper);
      gtrShaper.connect(gtrDriveGain);
      gtrDry.connect(gtrSum);
      gtrDriveGain.connect(gtrSum);
      gtrSum.connect(gtrBody);
      gtrBody.connect(gtrPres);
      gtrPres.connect(gtrCabLpf);
      gtrCabLpf.connect(gtrComp);

      gtrComp.connect(gtrMakeup);

      gtrComp.connect(gtrChDelayL);
      gtrComp.connect(gtrChDelayR);
      gtrChDelayL.connect(gtrChPanL);
      gtrChDelayR.connect(gtrChPanR);
      gtrChPanL.connect(gtrChorusMix);
      gtrChPanR.connect(gtrChorusMix);
      gtrChorusMix.connect(gtrMakeup);

      gtrComp.connect(gtrDelayNode);
      gtrDelayNode.connect(gtrDelayLp);
      gtrDelayLp.connect(gtrDelayFb);
      gtrDelayFb.connect(gtrDelayNode);
      gtrDelayLp.connect(gtrDelayPan);
      gtrDelayPan.connect(gtrDelayMix);
      gtrDelayMix.connect(gtrMakeup);

      gtrMakeup.connect(dryBus);
      gtrMakeup.connect(gtrRoom);
      gtrRoom.connect(roomSend);
      gtrMakeup.connect(gtrPlate);
      gtrPlate.connect(bandReverbSend);

      this.guitarToneBus = guitarIn;
      this.guitarNodes = {
        hp: gtrHp,
        dryGain: gtrDry,
        driveGain: gtrDriveGain,
        shaper: gtrShaper,
        bodyPeak: gtrBody,
        presPeak: gtrPres,
        cabLpf: gtrCabLpf,
        comp: gtrComp,
        chorusMix: gtrChorusMix,
        chorusLfo: gtrChLfo,
        delayNode: gtrDelayNode,
        delayFb: gtrDelayFb,
        delayMix: gtrDelayMix,
        makeup: gtrMakeup,
        room: gtrRoom,
        plate: gtrPlate,
      };

      this.applyBassFxParams();
      this.applyKeysFxParams();
      this.applyGuitarFxParams();
    }

    return {
      ctx,
      bassBus: this.bassToneBus,
      chordBus: this.chordToneBus,
      guitarBus: this.guitarToneBus,
    };
  }

  private async fetchZoneBuffer(specPath: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(specPath);
    if (cached) return cached;

    const existing = this.fetchPromises.get(specPath);
    if (existing) return existing;

    const ctx = audioEngine.ensureContext();
    const promise = (async () => {
      const urls = resolveBandSampleUrls(specPath);
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const trimmed = trimInstrumentOnset(ctx, decoded);
          this.bufferCache.set(specPath, trimmed);
          return trimmed;
        } catch {
          // Try next mirror or fallback format
        }
      }
      return null;
    })();

    this.fetchPromises.set(specPath, promise);
    promise.then((buf) => {
      if (!buf) {
        this.fetchPromises.delete(specPath);
      }
    });
    return promise;
  }

  public prewarmInstrument(id: BandInstrumentId): Promise<void> {
    const manifest = BAND_INSTRUMENT_MANIFESTS[id];
    if (!manifest || manifest.zones.length === 0) {
      this.instrumentStates.set(id, 'ready');
      return Promise.resolve();
    }

    const existing = this.loadPromises.get(id);
    if (existing) return existing;

    audioEngine.ensureContext();
    this.instrumentStates.set(id, 'loading');
    this.notifyListeners();

    const task = (async () => {
      // Wave 1: Load core 'med' velocity zones first so real samples appear immediately
      const medTasks = manifest.zones.map((z) => this.fetchZoneBuffer(z.paths.med));
      const medResults = await Promise.allSettled(medTasks);
      const anySuccess = medResults.some(
        (r) => r.status === 'fulfilled' && r.value !== null
      );

      this.instrumentStates.set(id, anySuccess ? 'ready' : 'error');
      if (!anySuccess) {
        this.loadPromises.delete(id);
      }
      this.notifyListeners();

      if (!anySuccess) return;

      // Wave 2: Load expressive 'soft', 'hard', and round-robin alternates silently in background
      const extraTasks: Array<Promise<AudioBuffer | null>> = [];
      for (const z of manifest.zones) {
        if (z.paths.soft && z.paths.soft !== z.paths.med) {
          extraTasks.push(this.fetchZoneBuffer(z.paths.soft));
        }
        if (z.paths.hard && z.paths.hard !== z.paths.med) {
          extraTasks.push(this.fetchZoneBuffer(z.paths.hard));
        }
        if (z.paths.altMed) {
          extraTasks.push(this.fetchZoneBuffer(z.paths.altMed));
        }
        if (z.paths.altHard) {
          extraTasks.push(this.fetchZoneBuffer(z.paths.altHard));
        }
      }
      await Promise.allSettled(extraTasks);
    })();

    this.loadPromises.set(id, task);
    return task;
  }

  private pickNearestZone(
    manifest: BandInstrumentManifest,
    targetMidi: number,
    velocity: number
  ): { buffer: AudioBuffer; playbackRate: number } | null {
    if (manifest.zones.length === 0) return null;

    const tier: VelocityTier =
      velocity < 0.48 ? 'soft' : velocity > 0.78 ? 'hard' : 'med';

    // Sort candidate zones by pitch distance
    const sorted: Array<{ zone: SampleZoneSpec; dist: number }> = manifest.zones
      .map((zone) => ({ zone, dist: Math.abs(zone.midi - targetMidi) }))
      .sort((a, b) => a.dist - b.dist);

    for (const { zone } of sorted) {
      const rrKey = `${manifest.id}:${zone.midi}`;
      const rrIdx = (this.rrCounter.get(rrKey) ?? 0) + 1;
      const useAlt = rrIdx % 2 === 0;

      let preferred = zone.paths.med;
      if (tier === 'soft' && zone.paths.soft) {
        preferred = zone.paths.soft;
      } else if (tier === 'hard') {
        if (useAlt && zone.paths.altHard && this.bufferCache.has(zone.paths.altHard)) {
          preferred = zone.paths.altHard;
        } else if (zone.paths.hard) {
          preferred = zone.paths.hard;
        }
      } else if (useAlt && zone.paths.altMed && this.bufferCache.has(zone.paths.altMed)) {
        preferred = zone.paths.altMed;
      }

      const buf =
        this.bufferCache.get(preferred) ?? this.bufferCache.get(zone.paths.med);
      if (buf) {
        this.rrCounter.set(rrKey, rrIdx);
        const semitoneDelta = targetMidi - zone.midi;
        // Subtle natural micro-detune prevents synthetic phasing on repeated strikes
        const microDetuneCents =
          manifest.category === 'bass'
            ? (Math.random() * 2 - 1) * 1.1
            : (Math.random() * 2 - 1) * 2.4;
        const playbackRate = Math.pow(2, (semitoneDelta + microDetuneCents / 100) / 12);
        return { buffer: buf, playbackRate };
      }
    }

    return null;
  }

  /**
   * Computes expressive velocity-controlled low-pass cutoff from the instrument manifest.
   */
  private computeDynamicCutoff(manifest: BandInstrumentManifest, safeVel: number): number {
    const [softHz, hardHz] = manifest.dynamicFilterHz;
    return softHz + (hardHz - softHz) * Math.pow(safeVel, 1.28);
  }

  /**
   * High-quality physical DSP engine:
   * Primary engine for Hammond B3 Organ, Analog Moog Sub, Warm Analog Pad,
   * and zero-latency fallback while samples download.
   */
  private triggerDspVoice(
    ctx: AudioContext,
    dest: AudioNode,
    manifest: BandInstrumentManifest,
    midi: number,
    time: number,
    durationSec: number,
    gainLevel: number,
    safeVel: number,
    pan: number
  ): ActiveVoice {
    const freq = midiToFreq(midi);
    const out = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const stoppableNodes: AudioScheduledSourceNode[] = [];

    let finalDest: AudioNode = dest;
    if (pan !== 0 && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), time);
      out.connect(panner);
      panner.connect(dest);
      finalDest = panner;
    } else {
      out.connect(dest);
    }
    void finalDest;

    const dynCutoff = this.computeDynamicCutoff(manifest, safeVel);

    if (manifest.flavor === 'hammond_organ') {
      // Authentic Hammond B3 9-drawbar additive tonewheel voice + key click + rotary shimmer
      const drawbars: Array<{ ratio: number; level: number }> = [
        { ratio: 0.5, level: 0.34 }, // 16' Sub-octave
        { ratio: 1.0, level: 0.44 }, // 8' Fundamental
        { ratio: 1.4983, level: 0.2 }, // 5-1/3' Quint
        { ratio: 2.0, level: 0.24 }, // 4' Octave
        { ratio: 3.0, level: 0.12 + safeVel * 0.1 }, // 2-2/3' Twelfth (opens on harder accents)
        { ratio: 4.0, level: 0.08 + safeVel * 0.08 }, // 2' Super-octave
      ];

      const mixNode = ctx.createGain();
      mixNode.gain.setValueAtTime(0.46, time);

      for (const db of drawbars) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * db.ratio, time);
        const g = ctx.createGain();
        g.gain.setValueAtTime(db.level, time);
        osc.connect(g);
        g.connect(mixNode);
        osc.start(time);
        stoppableNodes.push(osc);
      }

      // Crisp 11ms vintage tonewheel key-click transient
      const clickOsc = ctx.createOscillator();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(freq * 4.5, time);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.0001, time);
      clickGain.gain.linearRampToValueAtTime(0.22 * safeVel, time + 0.002);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.014);
      clickOsc.connect(clickGain);
      clickGain.connect(mixNode);
      clickOsc.start(time);
      clickOsc.stop(time + 0.02);

      // Gentle Leslie rotary cabinet warmth + AM/filter shimmer (~5.5 Hz)
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6200, dynCutoff), time);
      filter.Q.setValueAtTime(0.9, time);

      const rotaryLfo = ctx.createOscillator();
      rotaryLfo.type = 'sine';
      rotaryLfo.frequency.setValueAtTime(5.4 + (midi % 5) * 0.06, time);
      const rotaryFilterDepth = ctx.createGain();
      rotaryFilterDepth.gain.setValueAtTime(420, time);
      rotaryLfo.connect(rotaryFilterDepth);
      rotaryFilterDepth.connect(filter.frequency);
      rotaryLfo.start(time);
      stoppableNodes.push(rotaryLfo);

      const rotaryAmp = ctx.createGain();
      rotaryAmp.gain.setValueAtTime(0.92, time);
      const rotaryAmpDepth = ctx.createGain();
      rotaryAmpDepth.gain.setValueAtTime(0.09, time);
      rotaryLfo.connect(rotaryAmpDepth);
      rotaryAmpDepth.connect(rotaryAmp.gain);

      mixNode.connect(filter);
      filter.connect(rotaryAmp);
      rotaryAmp.connect(out);

      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * 0.56, time + 0.006);
      out.gain.setValueAtTime(gainLevel * 0.52, time + Math.max(0.02, durationSec * 0.85));
    } else if (manifest.category === 'bass') {
      // Upgraded Analog Moog-style ladder synth bass (and bass fallback)
      const isSynth = manifest.id === 'synth_sub';
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const oscSub = ctx.createOscillator();

      osc1.type = isSynth ? 'sawtooth' : 'triangle';
      osc2.type = isSynth ? 'sawtooth' : 'sine';
      oscSub.type = 'sine';

      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(isSynth ? freq * 1.0032 : freq, time);
      oscSub.frequency.setValueAtTime(isSynth ? freq * 0.5 : freq, time);

      const mix1 = ctx.createGain();
      mix1.gain.setValueAtTime(isSynth ? 0.42 : 0.5, time);
      const mix2 = ctx.createGain();
      mix2.gain.setValueAtTime(isSynth ? 0.32 : 0.45, time);
      const mixSub = ctx.createGain();
      mixSub.gain.setValueAtTime(isSynth ? 0.48 : 0.25, time);

      filter.type = 'lowpass';
      const peakCut = Math.max(320, dynCutoff * (isSynth ? 1.55 : 1.15));
      const sustainCut = Math.max(150, dynCutoff * (isSynth ? 0.36 : 0.52));
      filter.frequency.setValueAtTime(peakCut, time);
      filter.frequency.exponentialRampToValueAtTime(
        sustainCut,
        time + Math.min(0.24, Math.max(0.06, durationSec * 0.65))
      );
      filter.Q.setValueAtTime(isSynth ? 3.4 : 1.1, time);

      osc1.connect(mix1);
      osc2.connect(mix2);
      oscSub.connect(mixSub);
      mix1.connect(filter);
      mix2.connect(filter);
      mixSub.connect(filter);
      filter.connect(out);

      const attack = 0.005 + (1 - safeVel) * 0.007;
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * 0.92, time + attack);
      out.gain.exponentialRampToValueAtTime(
        Math.max(0.001, gainLevel * 0.58),
        time + Math.max(0.05, durationSec * 0.8)
      );

      osc1.start(time);
      osc2.start(time);
      oscSub.start(time);
      stoppableNodes.push(osc1, osc2, oscSub);
    } else {
      // Warm Analog Poly Chorus Pad (or temporary melodic fallback)
      const isPad = manifest.id === 'warm_pad';
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();

      osc1.type = isPad ? 'sawtooth' : 'triangle';
      osc2.type = isPad ? 'sawtooth' : 'sine';
      osc3.type = isPad ? 'triangle' : 'sine';

      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(isPad ? freq * 1.0038 : freq * 2, time);
      osc3.frequency.setValueAtTime(isPad ? freq * 0.9964 : freq, time);

      const mix2 = ctx.createGain();
      mix2.gain.setValueAtTime(isPad ? 0.38 : 0.2, time);
      const mix3 = ctx.createGain();
      mix3.gain.setValueAtTime(isPad ? 0.35 : 0.15, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isPad ? dynCutoff * 0.85 : dynCutoff, time);
      filter.Q.setValueAtTime(isPad ? 1.0 : 0.7, time);
      if (!isPad) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(550, dynCutoff * 0.4),
          time + 0.35
        );
      }

      osc1.connect(filter);
      osc2.connect(mix2);
      mix2.connect(filter);
      osc3.connect(mix3);
      mix3.connect(filter);
      filter.connect(out);

      const attack = isPad ? 0.085 : 0.006 + (1 - safeVel) * 0.006;
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * (isPad ? 0.33 : 0.4), time + attack);
      if (!isPad) {
        out.gain.exponentialRampToValueAtTime(
          Math.max(0.001, gainLevel * 0.18),
          time + Math.max(0.12, durationSec)
        );
      }

      osc1.start(time);
      osc2.start(time);
      osc3.start(time);
      stoppableNodes.push(osc1, osc2, osc3);
    }

    const autoStopTime = time + Math.max(0.03, durationSec);
    const autoRel = manifest.releaseSec;
    try {
      out.gain.setValueAtTime(Math.max(0.0001, gainLevel * 0.38), autoStopTime);
      out.gain.exponentialRampToValueAtTime(0.0001, autoStopTime + autoRel);
      stoppableNodes.forEach((o) => o.stop(autoStopTime + autoRel + 0.025));
    } catch {
      // Ignore scheduling edge
    }

    let earlyStopped = false;
    const stop = (atTime: number) => {
      if (earlyStopped) return;
      earlyStopped = true;
      const safeAt = Math.max(time + 0.01, atTime);
      const rel = manifest.monophonic ? 0.03 : Math.min(0.075, manifest.releaseSec);
      try {
        out.gain.cancelScheduledValues(safeAt);
        out.gain.setValueAtTime(Math.max(0.0001, gainLevel * 0.38), safeAt);
        out.gain.exponentialRampToValueAtTime(0.0001, safeAt + rel);
        stoppableNodes.forEach((o) => o.stop(safeAt + rel + 0.025));
      } catch {
        // Already stopped
      }
    };

    return { stop, startTime: time };
  }

  public triggerNote(
    instrumentId: BandInstrumentId,
    midi: number,
    time: number,
    durationSec: number,
    velocity = 0.78,
    volume = 0.85,
    pan = 0
  ) {
    if (volume <= 0.001 || velocity <= 0.001) return;

    const buses = this.ensureBuses();
    if (!buses) return;
    const { ctx, bassBus, chordBus, guitarBus } = buses;

    const manifest = BAND_INSTRUMENT_MANIFESTS[instrumentId];
    if (!manifest) return;
    const dest =
      manifest.category === 'bass'
        ? bassBus
        : manifest.category === 'guitar'
          ? guitarBus
          : chordBus;

    if (manifest.zones.length > 0 && this.getInstrumentState(instrumentId) === 'idle') {
      void this.prewarmInstrument(instrumentId);
    }

    // Legato mono cutoff for Bass so low frequencies stay clean and punchy
    if (manifest.monophonic && this.activeBassVoice) {
      if (time >= this.activeBassVoice.startTime) {
        this.activeBassVoice.stop(Math.max(ctx.currentTime + 0.002, time - 0.008));
      }
      this.activeBassVoice = null;
    }

    const safeVel = Math.max(0.08, Math.min(1.0, velocity));
    // Expressive exponential velocity curve (real dynamic contrast between ghost notes & accents!)
    const expressiveVel = Math.pow(safeVel, 1.46);
    const finalGain = expressiveVel * volume * manifest.gainTrim;

    const matched = this.pickNearestZone(manifest, midi, safeVel);
    if (!matched) {
      const voice = this.triggerDspVoice(
        ctx,
        dest,
        manifest,
        midi,
        time,
        durationSec,
        finalGain,
        safeVel,
        pan
      );
      if (manifest.monophonic) {
        this.activeBassVoice = voice;
      } else if (manifest.category === 'guitar') {
        this.trackGuitarVoice(voice, time);
      } else {
        this.trackChordVoice(voice, time);
      }
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = matched.buffer;
    src.playbackRate.setValueAtTime(matched.playbackRate, time);

    const env = ctx.createGain();
    // Soft hits bloom gently (8–10ms), hard accents snap crisply (2.5ms)
    const attackSec = 0.0025 + (1 - safeVel) * 0.0075;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(finalGain, time + attackSec);

    let lastNode: AudioNode = src;
    const extraOscsToStop: OscillatorNode[] = [];

    // Per-note velocity-controlled dynamic low-pass filter (eliminates flat timbre!)
    const dynFilter = ctx.createBiquadFilter();
    dynFilter.type = 'lowpass';
    dynFilter.frequency.setValueAtTime(this.computeDynamicCutoff(manifest, safeVel), time);
    dynFilter.Q.setValueAtTime(manifest.category === 'bass' ? 0.78 : 0.65, time);
    lastNode.connect(dynFilter);
    lastNode = dynFilter;

    // Instrument-specific studio EQ & character shaping
    switch (manifest.flavor) {
      case 'fretless_warm': {
        const body = ctx.createBiquadFilter();
        body.type = 'peaking';
        body.frequency.setValueAtTime(190, time);
        body.Q.setValueAtTime(1.0, time);
        body.gain.setValueAtTime(2.2, time);
        lastNode.connect(body);
        lastNode = body;
        break;
      }
      case 'jazz_bass': {
        const growl = ctx.createBiquadFilter();
        growl.type = 'peaking';
        growl.frequency.setValueAtTime(720, time);
        growl.Q.setValueAtTime(1.15, time);
        growl.gain.setValueAtTime(1.8 + safeVel * 1.4, time);
        lastNode.connect(growl);
        lastNode = growl;
        break;
      }
      case 'double_bass': {
        const wood = ctx.createBiquadFilter();
        wood.type = 'peaking';
        wood.frequency.setValueAtTime(138, time);
        wood.Q.setValueAtTime(0.95, time);
        wood.gain.setValueAtTime(2.5, time);
        const finger = ctx.createBiquadFilter();
        finger.type = 'peaking';
        finger.frequency.setValueAtTime(920, time);
        finger.Q.setValueAtTime(1.2, time);
        finger.gain.setValueAtTime(1.4 * safeVel, time);
        lastNode.connect(wood);
        wood.connect(finger);
        lastNode = finger;
        break;
      }
      case 'rickenbacker_pick': {
        const clank = ctx.createBiquadFilter();
        clank.type = 'peaking';
        clank.frequency.setValueAtTime(1850, time);
        clank.Q.setValueAtTime(1.1, time);
        clank.gain.setValueAtTime(2.0 + safeVel * 1.8, time);
        lastNode.connect(clank);
        lastNode = clank;
        break;
      }
      case 'slap_bass': {
        const pop = ctx.createBiquadFilter();
        pop.type = 'peaking';
        pop.frequency.setValueAtTime(2450, time);
        pop.Q.setValueAtTime(1.0, time);
        pop.gain.setValueAtTime(2.2 + safeVel * 2.8, time);
        const scoop = ctx.createBiquadFilter();
        scoop.type = 'peaking';
        scoop.frequency.setValueAtTime(420, time);
        scoop.Q.setValueAtTime(1.2, time);
        scoop.gain.setValueAtTime(-2.2, time);
        lastNode.connect(scoop);
        scoop.connect(pop);
        lastNode = pop;
        break;
      }
      case 'rhodes': {
        // Warm vintage Rhodes tine shimmer + gentle bell highlight on harder hits
        const warmth = ctx.createBiquadFilter();
        warmth.type = 'peaking';
        warmth.frequency.setValueAtTime(280, time);
        warmth.Q.setValueAtTime(0.9, time);
        warmth.gain.setValueAtTime(1.6, time);
        const tine = ctx.createBiquadFilter();
        tine.type = 'peaking';
        tine.frequency.setValueAtTime(2700, time);
        tine.Q.setValueAtTime(1.1, time);
        tine.gain.setValueAtTime(safeVel > 0.65 ? (safeVel - 0.65) * 6.5 : 0, time);
        lastNode.connect(warmth);
        warmth.connect(tine);
        lastNode = tine;
        break;
      }
      case 'upright_piano': {
        const woody = ctx.createBiquadFilter();
        woody.type = 'peaking';
        woody.frequency.setValueAtTime(340, time);
        woody.Q.setValueAtTime(0.9, time);
        woody.gain.setValueAtTime(1.8, time);
        lastNode.connect(woody);
        lastNode = woody;
        break;
      }
      case 'wurlitzer':
      case 'pianet_t': {
        const reedBark = ctx.createBiquadFilter();
        reedBark.type = 'peaking';
        reedBark.frequency.setValueAtTime(1400, time);
        reedBark.Q.setValueAtTime(1.1, time);
        reedBark.gain.setValueAtTime(1.2 + safeVel * 2.0, time);
        lastNode.connect(reedBark);
        lastNode = reedBark;
        break;
      }
      case 'acoustic_guitar':
      case 'archtop_acoustic': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(124, time);
        const body = ctx.createBiquadFilter();
        body.type = 'peaking';
        body.frequency.setValueAtTime(195, time);
        body.Q.setValueAtTime(1.0, time);
        body.gain.setValueAtTime(manifest.flavor === 'archtop_acoustic' ? 1.5 : 1.9, time);
        const air = ctx.createBiquadFilter();
        air.type = 'highshelf';
        air.frequency.setValueAtTime(5200, time);
        air.gain.setValueAtTime(1.8 * safeVel, time);
        lastNode.connect(hp);
        hp.connect(body);
        body.connect(air);
        lastNode = air;
        break;
      }
      case 'funk_guitar': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(175, time);
        const chime = ctx.createBiquadFilter();
        chime.type = 'peaking';
        chime.frequency.setValueAtTime(3100, time);
        chime.Q.setValueAtTime(1.1, time);
        chime.gain.setValueAtTime(2.4 * safeVel, time);
        lastNode.connect(hp);
        hp.connect(chime);
        lastNode = chime;
        break;
      }
      case 'gretsch_hollow': {
        // Filter'Tron hollowbody twang + resonant maple top sparkle on harder accents
        const twang = ctx.createBiquadFilter();
        twang.type = 'peaking';
        twang.frequency.setValueAtTime(2150, time);
        twang.Q.setValueAtTime(1.05, time);
        twang.gain.setValueAtTime(1.4 + safeVel * 2.0, time);
        lastNode.connect(twang);
        lastNode = twang;
        break;
      }
      case 'jazz_guitar': {
        // Real Archtop Hollowbody neck pickup: light warm wood focus without over-darkening real samples
        const hollowWood = ctx.createBiquadFilter();
        hollowWood.type = 'peaking';
        hollowWood.frequency.setValueAtTime(260, time);
        hollowWood.Q.setValueAtTime(0.95, time);
        hollowWood.gain.setValueAtTime(1.6, time);
        lastNode.connect(hollowWood);
        lastNode = hollowWood;
        break;
      }
      case 'vibraphone': {
        // Authentic 5.1 Hz motor fan tremolo on sustained vibraphone notes
        if (durationSec > 0.25) {
          const tremGain = ctx.createGain();
          tremGain.gain.setValueAtTime(0.9, time);
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(5.1, time);
          const depth = ctx.createGain();
          depth.gain.setValueAtTime(0.001, time);
          depth.gain.linearRampToValueAtTime(0.14, time + 0.18);
          lfo.connect(depth);
          depth.connect(tremGain.gain);
          lfo.start(time);
          extraOscsToStop.push(lfo);
          lastNode.connect(tremGain);
          lastNode = tremGain;
        }
        break;
      }
      default:
        break;
    }

    lastNode.connect(env);

    // Subtle stereo panning (with Rhodes subtle stereo width modulation on sustained chords)
    if (ctx.createStereoPanner && (pan !== 0 || manifest.flavor === 'rhodes')) {
      const panner = ctx.createStereoPanner();
      const basePan = Math.max(-0.9, Math.min(0.9, pan));
      panner.pan.setValueAtTime(basePan, time);
      if (manifest.flavor === 'rhodes' && durationSec > 0.35) {
        const tremPanLfo = ctx.createOscillator();
        tremPanLfo.type = 'sine';
        tremPanLfo.frequency.setValueAtTime(3.6, time);
        const panDepth = ctx.createGain();
        panDepth.gain.setValueAtTime(0.16, time);
        tremPanLfo.connect(panDepth);
        panDepth.connect(panner.pan);
        tremPanLfo.start(time);
        extraOscsToStop.push(tremPanLfo);
      }
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    src.start(time);

    const releaseStart = time + Math.max(0.03, durationSec);
    const releaseEnd = releaseStart + manifest.releaseSec;

    let stopped = false;
    const stop = (atTime: number) => {
      if (stopped) return;
      stopped = true;
      const safeAt = Math.max(time + 0.01, atTime);
      const rel = manifest.monophonic ? 0.03 : manifest.releaseSec;
      try {
        env.gain.cancelScheduledValues(safeAt);
        env.gain.setValueAtTime(finalGain, safeAt);
        env.gain.exponentialRampToValueAtTime(0.0001, safeAt + rel);
        src.stop(safeAt + rel + 0.02);
        extraOscsToStop.forEach((o) => o.stop(safeAt + rel + 0.02));
      } catch {
        // Already stopped
      }
    };

    try {
      env.gain.setValueAtTime(finalGain, releaseStart);
      env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
      src.stop(releaseEnd + 0.02);
      extraOscsToStop.forEach((o) => o.stop(releaseEnd + 0.02));
    } catch {
      // Ignore invalid scheduling edge
    }

    const voice: ActiveVoice = { stop, startTime: time };
    if (manifest.monophonic) {
      this.activeBassVoice = voice;
    } else if (manifest.category === 'guitar') {
      this.trackGuitarVoice(voice, time);
    } else {
      this.trackChordVoice(voice, time);
    }
  }

  private trackChordVoice(voice: ActiveVoice, currentTime: number) {
    this.activeChordVoices = this.activeChordVoices.filter(
      (v) => currentTime - v.startTime < 6
    );
    this.activeChordVoices.push(voice);
    if (this.activeChordVoices.length > 28) {
      const oldest = this.activeChordVoices.shift();
      oldest?.stop(currentTime);
    }
  }

  private trackGuitarVoice(voice: ActiveVoice, currentTime: number) {
    this.activeGuitarVoices = this.activeGuitarVoices.filter(
      (v) => currentTime - v.startTime < 6
    );
    this.activeGuitarVoices.push(voice);
    if (this.activeGuitarVoices.length > 24) {
      const oldest = this.activeGuitarVoices.shift();
      oldest?.stop(currentTime);
    }
  }

  public silenceAll(atTime?: number) {
    const t = atTime ?? (this.busCtx ? this.busCtx.currentTime : 0);
    if (this.activeBassVoice) {
      this.activeBassVoice.stop(t);
      this.activeBassVoice = null;
    }
    for (const v of this.activeChordVoices) {
      v.stop(t);
    }
    this.activeChordVoices = [];
    for (const v of this.activeGuitarVoices) {
      v.stop(t);
    }
    this.activeGuitarVoices = [];
  }
}

export const bandEngine = new KronoBandEngine();
