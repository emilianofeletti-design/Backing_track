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
  MelodyInstrumentId,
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
    hpHz: 42,
    driveWet: 0.06,
    driveAmount: 1.2,
    lowShelfHz: 105,
    lowShelfDb: 1.4,
    midHz: 840,
    midDb: 1.0,
    midQ: 0.9,
    lpHz: 4400,
    compThreshold: -18,
    compRatio: 2.3,
    compAttack: 0.018,
    compRelease: 0.16,
    makeupGain: 0.96,
    roomSend: 0.14,
    plateSend: 0.08,
  },
  vintage_tube: {
    id: 'vintage_tube',
    label: 'Ampeg B-15 Tube',
    shortLabel: 'Ampeg Tube',
    hpHz: 38,
    driveWet: 0.16,
    driveAmount: 1.55,
    lowShelfHz: 92,
    lowShelfDb: 1.8,
    midHz: 680,
    midDb: 1.0,
    midQ: 0.9,
    lpHz: 3400,
    compThreshold: -19,
    compRatio: 3.0,
    compAttack: 0.016,
    compRelease: 0.15,
    makeupGain: 0.98,
    roomSend: 0.1,
    plateSend: 0.05,
  },
  funk_punch: {
    id: 'funk_punch',
    label: 'Tight FET Funk Comp',
    shortLabel: 'FET Funk',
    hpHz: 42,
    driveWet: 0.1,
    driveAmount: 1.35,
    lowShelfHz: 82,
    lowShelfDb: 1.4,
    midHz: 1320,
    midDb: 1.6,
    midQ: 0.95,
    lpHz: 6200,
    compThreshold: -20,
    compRatio: 4.0,
    compAttack: 0.008,
    compRelease: 0.11,
    makeupGain: 1.0,
    roomSend: 0.08,
    plateSend: 0.03,
  },
  rock_drive: {
    id: 'rock_drive',
    label: 'SVT Rock Drive',
    shortLabel: 'SVT Drive',
    hpHz: 44,
    driveWet: 0.24,
    driveAmount: 1.9,
    lowShelfHz: 90,
    lowShelfDb: 1.4,
    midHz: 820,
    midDb: 1.6,
    midQ: 0.95,
    lpHz: 4200,
    compThreshold: -20,
    compRatio: 3.6,
    compAttack: 0.011,
    compRelease: 0.13,
    makeupGain: 0.98,
    roomSend: 0.1,
    plateSend: 0.04,
  },
  dub_sub: {
    id: 'dub_sub',
    label: 'Deep Dub Sub Cab',
    shortLabel: 'Dub Sub',
    hpHz: 34,
    driveWet: 0.08,
    driveAmount: 1.25,
    lowShelfHz: 70,
    lowShelfDb: 2.4,
    midHz: 290,
    midDb: -2.2,
    midQ: 0.85,
    lpHz: 1150,
    compThreshold: -18,
    compRatio: 3.2,
    compAttack: 0.02,
    compRelease: 0.18,
    makeupGain: 0.96,
    roomSend: 0.06,
    plateSend: 0.04,
  },
  dry: {
    id: 'dry',
    label: 'Clean Direct DI',
    shortLabel: 'Direct DI',
    hpHz: 36,
    driveWet: 0,
    driveAmount: 1.0,
    lowShelfHz: 100,
    lowShelfDb: 0.4,
    midHz: 800,
    midDb: 0,
    midQ: 0.9,
    lpHz: 12000,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.15,
    makeupGain: 0.92,
    roomSend: 0.05,
    plateSend: 0.02,
  },
};

export const KEYS_FX_SPECS: Record<ResolvedKeysFxId, KeysFxSpec> = {
  concert_hall: {
    id: 'concert_hall',
    label: 'Concert Grand Polish',
    shortLabel: 'Grand Polish',
    hpHz: 96,
    driveWet: 0,
    driveAmount: 1.0,
    midHz: 2400,
    midDb: 0.5,
    airHz: 6500,
    airDb: 1.1,
    lpHz: 14500,
    compThreshold: -17,
    compRatio: 1.9,
    compAttack: 0.02,
    compRelease: 0.2,
    chorusMix: 0,
    chorusRateHz: 0.35,
    chorusDepthSec: 0.001,
    makeupGain: 0.94,
    roomSend: 0.14,
    plateSend: 0.48,
  },
  rhodes_suitcase: {
    id: 'rhodes_suitcase',
    label: 'Suitcase Vibrato & Shimmer',
    shortLabel: 'Suitcase FX',
    hpHz: 104,
    driveWet: 0.09,
    driveAmount: 1.35,
    midHz: 2600,
    midDb: 0.8,
    airHz: 5800,
    airDb: 0.8,
    lpHz: 11200,
    compThreshold: -18,
    compRatio: 2.3,
    compAttack: 0.015,
    compRelease: 0.18,
    chorusMix: 0.18,
    chorusRateHz: 0.45,
    chorusDepthSec: 0.0024,
    makeupGain: 0.95,
    roomSend: 0.12,
    plateSend: 0.42,
  },
  wurli_bark: {
    id: 'wurli_bark',
    label: 'Reed Amp Tube Bark',
    shortLabel: 'Tube Bark',
    hpHz: 116,
    driveWet: 0.16,
    driveAmount: 1.65,
    midHz: 1450,
    midDb: 1.2,
    airHz: 5200,
    airDb: 0.5,
    lpHz: 8400,
    compThreshold: -19,
    compRatio: 2.7,
    compAttack: 0.012,
    compRelease: 0.15,
    chorusMix: 0.1,
    chorusRateHz: 0.55,
    chorusDepthSec: 0.0016,
    makeupGain: 0.96,
    roomSend: 0.11,
    plateSend: 0.34,
  },
  hammond_leslie: {
    id: 'hammond_leslie',
    label: 'Leslie 122 Rotary Cab',
    shortLabel: 'Leslie 122',
    hpHz: 85,
    driveWet: 0.12,
    driveAmount: 1.25,
    midHz: 620,
    midDb: 1.2,
    airHz: 3200,
    airDb: -2.2,
    lpHz: 3900,
    compThreshold: -18,
    compRatio: 2.2,
    compAttack: 0.018,
    compRelease: 0.18,
    chorusMix: 0.38,
    chorusRateHz: 0.85,
    chorusDepthSec: 0.00085,
    makeupGain: 0.96,
    roomSend: 0.22,
    plateSend: 0.34,
  },
  neo_soul_lush: {
    id: 'neo_soul_lush',
    label: 'Neo-Soul Velvet Chorus',
    shortLabel: 'Velvet Chorus',
    hpHz: 104,
    driveWet: 0.1,
    driveAmount: 1.35,
    midHz: 480,
    midDb: 0.8,
    airHz: 4600,
    airDb: -1.2,
    lpHz: 6600,
    compThreshold: -18,
    compRatio: 2.4,
    compAttack: 0.018,
    compRelease: 0.2,
    chorusMix: 0.26,
    chorusRateHz: 0.36,
    chorusDepthSec: 0.003,
    makeupGain: 0.94,
    roomSend: 0.14,
    plateSend: 0.52,
  },
  vibe_motor: {
    id: 'vibe_motor',
    label: 'Vibrafono Air & Shimmer',
    shortLabel: 'Vibes Air',
    hpHz: 120,
    driveWet: 0,
    driveAmount: 1.0,
    midHz: 2200,
    midDb: 0.4,
    airHz: 6600,
    airDb: 1.2,
    lpHz: 14200,
    compThreshold: -17,
    compRatio: 1.8,
    compAttack: 0.022,
    compRelease: 0.22,
    chorusMix: 0.12,
    chorusRateHz: 0.5,
    chorusDepthSec: 0.0016,
    makeupGain: 0.94,
    roomSend: 0.15,
    plateSend: 0.54,
  },
  dry: {
    id: 'dry',
    label: 'Clean Studio Direct',
    shortLabel: 'Studio Direct',
    hpHz: 96,
    driveWet: 0,
    driveAmount: 1.0,
    midHz: 2400,
    midDb: 0,
    airHz: 6000,
    airDb: 0,
    lpHz: 15500,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.16,
    chorusMix: 0,
    chorusRateHz: 0.4,
    chorusDepthSec: 0.001,
    makeupGain: 0.92,
    roomSend: 0.08,
    plateSend: 0.2,
  },
};

export const GUITAR_FX_SPECS: Record<ResolvedGuitarFxId, GuitarFxSpec> = {
  jazz_polytone: {
    id: 'jazz_polytone',
    label: 'Polytone Jazz Amp',
    shortLabel: 'Polytone Amp',
    hpHz: 132,
    driveWet: 0.09,
    driveAmount: 1.35,
    bodyHz: 245,
    bodyDb: 1.2,
    presHz: 1650,
    presDb: 0.6,
    cabLpHz: 3900,
    compThreshold: -18,
    compRatio: 2.6,
    compAttack: 0.016,
    compRelease: 0.17,
    chorusMix: 0.06,
    chorusRateHz: 0.38,
    delayMix: 0.06,
    delayTimeSec: 0.14,
    delayFeedback: 0.12,
    makeupGain: 0.96,
    roomSend: 0.12,
    plateSend: 0.38,
  },
  funk_clean_comp: {
    id: 'funk_clean_comp',
    label: '1176 Funk + Twin Cab',
    shortLabel: '1176 Funk',
    hpHz: 175,
    driveWet: 0.08,
    driveAmount: 1.3,
    bodyHz: 330,
    bodyDb: -2.0,
    presHz: 2950,
    presDb: 1.5,
    cabLpHz: 6600,
    compThreshold: -21,
    compRatio: 4.2,
    compAttack: 0.006,
    compRelease: 0.1,
    chorusMix: 0.05,
    chorusRateHz: 0.55,
    delayMix: 0,
    delayTimeSec: 0.11,
    delayFeedback: 0.08,
    makeupGain: 1.02,
    roomSend: 0.09,
    plateSend: 0.22,
  },
  acoustic_studio: {
    id: 'acoustic_studio',
    label: 'Condenser Mic & Air',
    shortLabel: 'Acoustic Mic',
    hpHz: 128,
    driveWet: 0,
    driveAmount: 1.0,
    bodyHz: 265,
    bodyDb: -2.0,
    presHz: 5600,
    presDb: 1.4,
    cabLpHz: 13800,
    compThreshold: -18,
    compRatio: 2.4,
    compAttack: 0.016,
    compRelease: 0.17,
    chorusMix: 0.1,
    chorusRateHz: 0.35,
    delayMix: 0.05,
    delayTimeSec: 0.18,
    delayFeedback: 0.1,
    makeupGain: 0.96,
    roomSend: 0.14,
    plateSend: 0.44,
  },
  blues_tweed: {
    id: 'blues_tweed',
    label: 'Fender Tweed + Slap',
    shortLabel: 'Tweed Crunch',
    hpHz: 145,
    driveWet: 0.22,
    driveAmount: 1.9,
    bodyHz: 280,
    bodyDb: 0.8,
    presHz: 2050,
    presDb: 1.4,
    cabLpHz: 4600,
    compThreshold: -19,
    compRatio: 3.0,
    compAttack: 0.011,
    compRelease: 0.14,
    chorusMix: 0,
    chorusRateHz: 0.4,
    delayMix: 0.14,
    delayTimeSec: 0.118,
    delayFeedback: 0.15,
    makeupGain: 0.98,
    roomSend: 0.14,
    plateSend: 0.38,
  },
  studio_chorus: {
    id: 'studio_chorus',
    label: 'JC-120 Chorus + Tape',
    shortLabel: 'JC-120 Chorus',
    hpHz: 150,
    driveWet: 0.06,
    driveAmount: 1.2,
    bodyHz: 260,
    bodyDb: -1.2,
    presHz: 2850,
    presDb: 1.1,
    cabLpHz: 8000,
    compThreshold: -18,
    compRatio: 2.6,
    compAttack: 0.012,
    compRelease: 0.16,
    chorusMix: 0.24,
    chorusRateHz: 0.48,
    delayMix: 0.15,
    delayTimeSec: 0.265,
    delayFeedback: 0.18,
    makeupGain: 0.96,
    roomSend: 0.12,
    plateSend: 0.46,
  },
  dry: {
    id: 'dry',
    label: 'Clean Direct DI',
    shortLabel: 'Direct DI',
    hpHz: 135,
    driveWet: 0,
    driveAmount: 1.0,
    bodyHz: 250,
    bodyDb: 0,
    presHz: 2400,
    presDb: 0,
    cabLpHz: 14500,
    compThreshold: -10,
    compRatio: 1.2,
    compAttack: 0.02,
    compRelease: 0.15,
    makeupGain: 0.92,
    chorusMix: 0,
    chorusRateHz: 0.4,
    delayMix: 0,
    delayTimeSec: 0.15,
    delayFeedback: 0.1,
    roomSend: 0.08,
    plateSend: 0.18,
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
  const key = amount.toFixed(2);
  const cached = tubeCurveCache.get(key);
  if (cached) return cached;
  const n = 2048;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(1.0, Math.min(2.2, amount));
  // Unity-gain at x = 0 (slope = 1.0) so drive NEVER adds +10 dB small-signal boost or brittle clipping.
  // Subtle odd+even soft harmonic warmth with DC-neutral centering.
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    const drive = k - 1.0;
    const soft = Math.tanh(x * (1 + drive * 1.15)) / (1 + drive * 1.15);
    const even = drive * 0.045 * (x * x);
    curve[i] = Math.max(-0.98, Math.min(0.98, soft + even * (1 - x * x)));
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
 * Lightweight 2nd-order RBJ biquad filter used once at decode time to pre-bake
 * static instrument EQ curves into cached AudioBuffers instead of creating
 * extra BiquadFilterNodes on every triggered note.
 */
function applyBandBiquad(
  data: Float32Array,
  sr: number,
  type: 'highpass' | 'peaking',
  freq: number,
  q: number,
  gainDb = 0
) {
  const clampedFreq = Math.max(20, Math.min(freq, sr * 0.45));
  const w0 = (2 * Math.PI * clampedFreq) / sr;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Math.max(0.1, q));
  const A = Math.pow(10, gainDb / 40);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  if (type === 'highpass') {
    b0 = (1 + cosw0) / 2;
    b1 = -(1 + cosw0);
    b2 = (1 + cosw0) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw0;
    a2 = 1 - alpha;
  } else {
    b0 = 1 + alpha * A;
    b1 = -2 * cosw0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw0;
    a2 = 1 - alpha / A;
  }

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x0 = data[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    data[i] = y0;
  }
}

type BandFlavor = BandInstrumentManifest['flavor'];

function hasStaticFlavorEq(flavor: BandFlavor): boolean {
  return (
    flavor === 'fretless_warm' ||
    flavor === 'double_bass' ||
    flavor === 'slap_bass' ||
    flavor === 'rhodes' ||
    flavor === 'upright_piano' ||
    flavor === 'acoustic_guitar' ||
    flavor === 'archtop_acoustic' ||
    flavor === 'funk_guitar' ||
    flavor === 'jazz_guitar'
  );
}

function bakeStaticFlavorEq(
  ctx: AudioContext,
  srcBuf: AudioBuffer,
  flavor: BandFlavor
): AudioBuffer {
  if (!hasStaticFlavorEq(flavor)) return srcBuf;
  const numCh = srcBuf.numberOfChannels;
  const sr = srcBuf.sampleRate;
  const len = srcBuf.length;
  const out = ctx.createBuffer(numCh, len, sr);
  for (let ch = 0; ch < numCh; ch++) {
    const dst = out.getChannelData(ch);
    dst.set(srcBuf.getChannelData(ch));
    switch (flavor) {
      case 'fretless_warm':
        applyBandBiquad(dst, sr, 'peaking', 190, 0.85, 1.1);
        break;
      case 'double_bass':
        applyBandBiquad(dst, sr, 'peaking', 142, 0.85, 1.2);
        break;
      case 'slap_bass':
        applyBandBiquad(dst, sr, 'peaking', 420, 1.0, -2.0);
        break;
      case 'rhodes':
        applyBandBiquad(dst, sr, 'peaking', 280, 0.85, 0.8);
        break;
      case 'upright_piano':
        applyBandBiquad(dst, sr, 'peaking', 340, 0.85, 0.9);
        break;
      case 'acoustic_guitar':
        applyBandBiquad(dst, sr, 'highpass', 128, 0.707);
        applyBandBiquad(dst, sr, 'peaking', 195, 0.9, 1.0);
        break;
      case 'archtop_acoustic':
        applyBandBiquad(dst, sr, 'highpass', 128, 0.707);
        applyBandBiquad(dst, sr, 'peaking', 195, 0.9, 0.8);
        break;
      case 'funk_guitar':
        applyBandBiquad(dst, sr, 'highpass', 175, 0.707);
        break;
      case 'jazz_guitar':
        applyBandBiquad(dst, sr, 'peaking', 260, 0.85, 0.8);
        break;
      default:
        break;
    }
  }
  return out;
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
  const scanLimit = Math.min(origLen, Math.floor(sr * 0.4));
  for (let i = 0; i < scanLimit; i += 8) {
    let hit = false;
    for (let ch = 0; ch < numCh; ch++) {
      if (Math.abs(decoded.getChannelData(ch)[i]) > threshold) {
        hit = true;
        break;
      }
    }
    if (hit) {
      const fineStart = Math.max(0, i - 7);
      outer: for (let j = fineStart; j <= i; j++) {
        for (let ch = 0; ch < numCh; ch++) {
          if (Math.abs(decoded.getChannelData(ch)[j]) > threshold) {
            onset = Math.max(0, j - 16);
            break outer;
          }
        }
      }
      break;
    }
  }

  // Cap overly long 20s Rhodes/Piano tails to 5.5s for crisp memory usage
  const maxLen = Math.min(origLen - onset, Math.floor(sr * 5.5));
  if (onset === 0 && maxLen === origLen) return decoded;

  const out = ctx.createBuffer(numCh, Math.max(1, maxLen), sr);
  for (let ch = 0; ch < numCh; ch++) {
    const src = decoded.getChannelData(ch);
    const dst = out.getChannelData(ch);
    dst.set(src.subarray(onset, onset + maxLen));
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
  private bakedFlavorCache: Map<string, AudioBuffer> = new Map();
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
  private melodyToneBus: GainNode | null = null;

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

  // Cached Hammond B3 tonewheel PeriodicWaves (3 register tables with foldback) & busbar contact click
  private hammondWaveCache: {
    ctx: AudioContext;
    low: PeriodicWave;
    mid: PeriodicWave;
    high: PeriodicWave;
  } | null = null;
  private keyClickCache: { ctx: AudioContext; buffer: AudioBuffer } | null = null;

  // Keys FX rack nodes (Tube warmth + EQ + Comp + Stereo Modulated Chorus / True Leslie 122 Rotary)
  private keysNodes: {
    hp: BiquadFilterNode;
    dryGain: GainNode;
    driveGain: GainNode;
    shaper: WaveShaperNode;
    midPeak: BiquadFilterNode;
    airShelf: BiquadFilterNode;
    lpf: BiquadFilterNode;
    comp: DynamicsCompressorNode;
    directGain: GainNode;
    chorusHp: BiquadFilterNode;
    chorusMix: GainNode;
    chorusLfo: OscillatorNode;
    delayL: DelayNode;
    delayR: DelayNode;
    chorusDepthL: GainNode;
    chorusDepthR: GainNode;
    leslieAmDepthL: GainNode;
    leslieAmDepthR: GainNode;
    tremLfo: OscillatorNode;
    tremDepth: GainNode;
    rhodesPanDepth: GainNode;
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
    directGain: GainNode;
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
  private activeMelodyVoices: ActiveVoice[] = [];
  private activeMidiVoices: ActiveVoice[] = [];
  private melodyNoiseBuffer: AudioBuffer | null = null;
  private activeDecodeCount = 0;
  private decodeWaitQueue: Array<() => void> = [];
  private playbackActive = false;
  private idleWaiters: Array<() => void> = [];

  public setPlaybackActive(active: boolean) {
    this.playbackActive = active;
    if (!active && this.idleWaiters.length > 0) {
      const waiters = this.idleWaiters.splice(0, this.idleWaiters.length);
      for (const wake of waiters) wake();
    }
  }

  private async waitWhilePlaying(): Promise<void> {
    if (!this.playbackActive) return;
    await new Promise<void>((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }

  private async runWithDecodeSlot<T>(task: () => Promise<T>): Promise<T> {
    if (this.activeDecodeCount >= 2) {
      await new Promise<void>((resolve) => {
        this.decodeWaitQueue.push(resolve);
      });
    }
    this.activeDecodeCount++;
    try {
      return await task();
    } finally {
      this.activeDecodeCount--;
      const next = this.decodeWaitQueue.shift();
      if (next) next();
    }
  }

  private yieldToMain(delayMs = 16): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, delayMs);
    });
  }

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
    // Strict constant-sum dry/wet balance so drive never adds gain spikes
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet, now, 0.025);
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
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet, now, 0.025);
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

    const isLeslie = this.activeKeysFx === 'hammond_leslie';

    // Gain-compensate direct signal when chorus/Leslie is blended in so RMS stays clean and comb peaks never clip
    n.directGain.gain.setTargetAtTime(isLeslie ? 0.62 : 1 - sp.chorusMix * 0.38, now, 0.035);
    n.chorusHp.frequency.setTargetAtTime(isLeslie ? 340 : 210, now, 0.04);
    n.chorusMix.gain.setTargetAtTime(isLeslie ? 0.44 : sp.chorusMix * 0.72, now, 0.035);
    n.chorusLfo.frequency.setTargetAtTime(sp.chorusRateHz, now, 0.08);
    // Tight horn transit delay for Leslie 122 (zero hollow comb-flanging), wider delay for stereo Rhodes chorus
    n.delayL.delayTime.setTargetAtTime(isLeslie ? 0.0055 : 0.014, now, 0.04);
    n.delayR.delayTime.setTargetAtTime(isLeslie ? 0.0072 : 0.019, now, 0.04);
    n.chorusDepthL.gain.setTargetAtTime(sp.chorusDepthSec, now, 0.04);
    n.chorusDepthR.gain.setTargetAtTime(-sp.chorusDepthSec, now, 0.04);
    // Opposite-phase Stereo Leslie Horn AM swirl nodes (active ONLY for Leslie 122)
    n.leslieAmDepthL.gain.setTargetAtTime(isLeslie ? 0.24 : 0, now, 0.05);
    n.leslieAmDepthR.gain.setTargetAtTime(isLeslie ? -0.24 : 0, now, 0.05);

    // Coherent shared bus tremolo / auto-pan (replaces per-note LFO oscillators!)
    const isVibe = this.activeKeysFx === 'vibe_motor';
    const isRhodes = this.activeKeysFx === 'rhodes_suitcase';
    n.tremLfo.frequency.setTargetAtTime(isVibe ? 5.1 : 3.6, now, 0.04);
    n.tremDepth.gain.setTargetAtTime(isVibe ? 0.12 : 0, now, 0.04);
    n.rhodesPanDepth.gain.setTargetAtTime(isRhodes ? 0.14 : 0, now, 0.04);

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
    n.dryGain.gain.setTargetAtTime(1 - sp.driveWet, now, 0.025);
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

    // Gain-compensate direct signal when chorus/delay are blended in
    n.directGain.gain.setTargetAtTime(
      Math.max(0.72, 1 - sp.chorusMix * 0.34 - sp.delayMix * 0.2),
      now,
      0.035
    );
    n.chorusMix.gain.setTargetAtTime(sp.chorusMix * 0.7, now, 0.035);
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
    melodyBus: GainNode;
  } | null {
    const buses = audioEngine.getBandBuses();
    if (!buses) return null;
    const { ctx, dryBus, roomSend, bandReverbSend } = buses;

    if (
      this.busCtx !== ctx ||
      !this.bassToneBus ||
      !this.chordToneBus ||
      !this.guitarToneBus ||
      !this.melodyToneBus
    ) {
      this.busCtx = ctx;
      const now = ctx.currentTime;

      // ── 1. BASS STUDIO CHANNEL STRIP (Headroom Pad -> HPF -> Clean Parallel Tube Preamp + DC Block -> EQ -> Comp -> Sends) ──
      const bassIn = ctx.createGain();
      bassIn.gain.setValueAtTime(0.78, now); // Clean analog console headroom before saturator/EQ
      const bassHp = ctx.createBiquadFilter();
      bassHp.type = 'highpass';
      bassHp.Q.setValueAtTime(0.707, now);

      const bassDry = ctx.createGain();
      const bassShaperPre = ctx.createGain();
      bassShaperPre.gain.setValueAtTime(0.62, now);
      const bassShaper = ctx.createWaveShaper();
      bassShaper.oversample = '2x';
      const bassShaperPost = ctx.createGain();
      bassShaperPost.gain.setValueAtTime(1 / 0.62, now);
      const bassDcBlock = ctx.createBiquadFilter();
      bassDcBlock.type = 'highpass';
      bassDcBlock.frequency.setValueAtTime(24, now);
      bassDcBlock.Q.setValueAtTime(0.707, now);
      const bassDriveGain = ctx.createGain();
      const bassSum = ctx.createGain();

      const bassLowShelf = ctx.createBiquadFilter();
      bassLowShelf.type = 'lowshelf';
      const bassMidPeak = ctx.createBiquadFilter();
      bassMidPeak.type = 'peaking';
      const bassLpf = ctx.createBiquadFilter();
      bassLpf.type = 'lowpass';
      bassLpf.Q.setValueAtTime(0.707, now);

      const bassComp = ctx.createDynamicsCompressor();
      bassComp.knee.setValueAtTime(12, now);
      const bassMakeup = ctx.createGain();
      const bassRoom = ctx.createGain();
      const bassPlate = ctx.createGain();

      bassIn.connect(bassHp);
      bassHp.connect(bassDry);
      bassHp.connect(bassShaperPre);
      bassShaperPre.connect(bassShaper);
      bassShaper.connect(bassShaperPost);
      bassShaperPost.connect(bassDcBlock);
      bassDcBlock.connect(bassDriveGain);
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

      // ── 2. PIANO / KEYS STUDIO CHANNEL STRIP (Poly Headroom Pad -> HPF -> Clean Tube -> EQ -> Comp -> HPF Chorus -> Sends) ──
      const chordIn = ctx.createGain();
      chordIn.gain.setValueAtTime(0.68, now); // Preserves clean headroom on 4-5 voice jazz/neo-soul chords
      const keysHp = ctx.createBiquadFilter();
      keysHp.type = 'highpass';
      keysHp.Q.setValueAtTime(0.707, now);

      const keysDry = ctx.createGain();
      const keysShaperPre = ctx.createGain();
      keysShaperPre.gain.setValueAtTime(0.55, now);
      const keysShaper = ctx.createWaveShaper();
      keysShaper.oversample = '2x';
      const keysShaperPost = ctx.createGain();
      keysShaperPost.gain.setValueAtTime(1 / 0.55, now);
      const keysDcBlock = ctx.createBiquadFilter();
      keysDcBlock.type = 'highpass';
      keysDcBlock.frequency.setValueAtTime(28, now);
      keysDcBlock.Q.setValueAtTime(0.707, now);
      const keysDriveGain = ctx.createGain();
      const keysSum = ctx.createGain();

      const keysMid = ctx.createBiquadFilter();
      keysMid.type = 'peaking';
      keysMid.Q.setValueAtTime(0.8, now);
      const keysAir = ctx.createBiquadFilter();
      keysAir.type = 'highshelf';
      const keysLpf = ctx.createBiquadFilter();
      keysLpf.type = 'lowpass';
      keysLpf.Q.setValueAtTime(0.707, now);

      const keysComp = ctx.createDynamicsCompressor();
      keysComp.knee.setValueAtTime(14, now);
      const keysDirectGain = ctx.createGain();

      // Persistent Stereo Modulated Chorus / True Leslie 122 Rotary Horn Rack
      const keysChorusHp = ctx.createBiquadFilter();
      keysChorusHp.type = 'highpass';
      keysChorusHp.frequency.setValueAtTime(210, now);
      keysChorusHp.Q.setValueAtTime(0.707, now);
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

      // Opposite-phase Stereo Leslie Horn AM swirl nodes (zeroed for non-Leslie presets)
      const keysLeslieAmL = ctx.createGain();
      keysLeslieAmL.gain.setValueAtTime(1.0, now);
      const keysLeslieAmR = ctx.createGain();
      keysLeslieAmR.gain.setValueAtTime(1.0, now);
      const keysLeslieAmDepthL = ctx.createGain();
      keysLeslieAmDepthL.gain.setValueAtTime(0, now);
      const keysLeslieAmDepthR = ctx.createGain();
      keysLeslieAmDepthR.gain.setValueAtTime(0, now);
      keysChorusLfo.connect(keysLeslieAmDepthL);
      keysChorusLfo.connect(keysLeslieAmDepthR);
      keysLeslieAmDepthL.connect(keysLeslieAmL.gain);
      keysLeslieAmDepthR.connect(keysLeslieAmR.gain);
      keysChorusLfo.start(now);

      const keysPanL = ctx.createStereoPanner();
      keysPanL.pan.setValueAtTime(-0.76, now);
      const keysPanR = ctx.createStereoPanner();
      keysPanR.pan.setValueAtTime(0.76, now);

      const keysMakeup = ctx.createGain();
      // Shared coherent bus tremolo / Rhodes stereo auto-pan (eliminates per-note LFO oscillators)
      const keysTremLfo = ctx.createOscillator();
      keysTremLfo.type = 'sine';
      keysTremLfo.frequency.setValueAtTime(3.6, now);
      const keysTremDepth = ctx.createGain();
      keysTremDepth.gain.setValueAtTime(0, now);
      keysTremLfo.connect(keysTremDepth);
      keysTremDepth.connect(keysMakeup.gain);

      const keysOutPanner = ctx.createStereoPanner();
      keysOutPanner.pan.setValueAtTime(0, now);
      const keysRhodesPanDepth = ctx.createGain();
      keysRhodesPanDepth.gain.setValueAtTime(0, now);
      keysTremLfo.connect(keysRhodesPanDepth);
      keysRhodesPanDepth.connect(keysOutPanner.pan);
      keysTremLfo.start(now);

      const keysRoom = ctx.createGain();
      const keysPlate = ctx.createGain();

      chordIn.connect(keysHp);
      keysHp.connect(keysDry);
      keysHp.connect(keysShaperPre);
      keysShaperPre.connect(keysShaper);
      keysShaper.connect(keysShaperPost);
      keysShaperPost.connect(keysDcBlock);
      keysDcBlock.connect(keysDriveGain);
      keysDry.connect(keysSum);
      keysDriveGain.connect(keysSum);
      keysSum.connect(keysMid);
      keysMid.connect(keysAir);
      keysAir.connect(keysLpf);
      keysLpf.connect(keysComp);

      keysComp.connect(keysDirectGain);
      keysDirectGain.connect(keysMakeup);

      keysComp.connect(keysChorusHp);
      keysChorusHp.connect(keysDelayL);
      keysChorusHp.connect(keysDelayR);
      keysDelayL.connect(keysLeslieAmL);
      keysDelayR.connect(keysLeslieAmR);
      keysLeslieAmL.connect(keysPanL);
      keysLeslieAmR.connect(keysPanR);
      keysPanL.connect(keysChorusMix);
      keysPanR.connect(keysChorusMix);
      keysChorusMix.connect(keysMakeup);

      keysMakeup.connect(keysOutPanner);
      keysOutPanner.connect(dryBus);
      keysOutPanner.connect(keysRoom);
      keysRoom.connect(roomSend);
      keysOutPanner.connect(keysPlate);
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
        directGain: keysDirectGain,
        chorusHp: keysChorusHp,
        chorusMix: keysChorusMix,
        chorusLfo: keysChorusLfo,
        delayL: keysDelayL,
        delayR: keysDelayR,
        chorusDepthL: keysDepthL,
        chorusDepthR: keysDepthR,
        leslieAmDepthL: keysLeslieAmDepthL,
        leslieAmDepthR: keysLeslieAmDepthR,
        tremLfo: keysTremLfo,
        tremDepth: keysTremDepth,
        rhodesPanDepth: keysRhodesPanDepth,
        makeup: keysMakeup,
        room: keysRoom,
        plate: keysPlate,
      };

      // ── 3. GUITAR STUDIO AMP + CAB + FX STRIP (Headroom Pad -> HPF -> Clean Tube -> Cab EQ -> Comp -> HPF Chorus + Slapback -> Sends) ──
      const guitarIn = ctx.createGain();
      guitarIn.gain.setValueAtTime(0.68, now); // Clean headroom for strummed guitar chords
      const gtrHp = ctx.createBiquadFilter();
      gtrHp.type = 'highpass';
      gtrHp.Q.setValueAtTime(0.707, now);

      const gtrDry = ctx.createGain();
      const gtrShaperPre = ctx.createGain();
      gtrShaperPre.gain.setValueAtTime(0.55, now);
      const gtrShaper = ctx.createWaveShaper();
      gtrShaper.oversample = '2x';
      const gtrShaperPost = ctx.createGain();
      gtrShaperPost.gain.setValueAtTime(1 / 0.55, now);
      const gtrDcBlock = ctx.createBiquadFilter();
      gtrDcBlock.type = 'highpass';
      gtrDcBlock.frequency.setValueAtTime(28, now);
      gtrDcBlock.Q.setValueAtTime(0.707, now);
      const gtrDriveGain = ctx.createGain();
      const gtrSum = ctx.createGain();

      const gtrBody = ctx.createBiquadFilter();
      gtrBody.type = 'peaking';
      gtrBody.Q.setValueAtTime(0.85, now);
      const gtrPres = ctx.createBiquadFilter();
      gtrPres.type = 'peaking';
      gtrPres.Q.setValueAtTime(0.85, now);
      const gtrCabLpf = ctx.createBiquadFilter();
      gtrCabLpf.type = 'lowpass';
      gtrCabLpf.Q.setValueAtTime(0.707, now);

      const gtrComp = ctx.createDynamicsCompressor();
      gtrComp.knee.setValueAtTime(11, now);
      const gtrDirectGain = ctx.createGain();

      // Stereo JC-120 Chorus (high-passed at 260 Hz)
      const gtrFxHp = ctx.createBiquadFilter();
      gtrFxHp.type = 'highpass';
      gtrFxHp.frequency.setValueAtTime(260, now);
      gtrFxHp.Q.setValueAtTime(0.707, now);

      const gtrChorusMix = ctx.createGain();
      const gtrChDelayL = ctx.createDelay(0.05);
      gtrChDelayL.delayTime.setValueAtTime(0.012, now);
      const gtrChDelayR = ctx.createDelay(0.05);
      gtrChDelayR.delayTime.setValueAtTime(0.017, now);
      const gtrChLfo = ctx.createOscillator();
      gtrChLfo.type = 'sine';
      gtrChLfo.frequency.setValueAtTime(0.48, now);
      const gtrChDepthL = ctx.createGain();
      gtrChDepthL.gain.setValueAtTime(0.0021, now);
      const gtrChDepthR = ctx.createGain();
      gtrChDepthR.gain.setValueAtTime(-0.0021, now);
      gtrChLfo.connect(gtrChDepthL);
      gtrChLfo.connect(gtrChDepthR);
      gtrChDepthL.connect(gtrChDelayL.delayTime);
      gtrChDepthR.connect(gtrChDelayR.delayTime);
      gtrChLfo.start(now);

      const gtrChPanL = ctx.createStereoPanner();
      gtrChPanL.pan.setValueAtTime(-0.68, now);
      const gtrChPanR = ctx.createStereoPanner();
      gtrChPanR.pan.setValueAtTime(0.68, now);

      // Damped Studio Slapback / Tape Echo
      const gtrDelayNode = ctx.createDelay(0.6);
      gtrDelayNode.delayTime.setValueAtTime(0.14, now);
      const gtrDelayLp = ctx.createBiquadFilter();
      gtrDelayLp.type = 'lowpass';
      gtrDelayLp.frequency.setValueAtTime(2400, now);
      const gtrDelayFb = ctx.createGain();
      const gtrDelayMix = ctx.createGain();
      const gtrDelayPan = ctx.createStereoPanner();
      gtrDelayPan.pan.setValueAtTime(-0.28, now);

      const gtrMakeup = ctx.createGain();
      const gtrRoom = ctx.createGain();
      const gtrPlate = ctx.createGain();

      guitarIn.connect(gtrHp);
      gtrHp.connect(gtrDry);
      gtrHp.connect(gtrShaperPre);
      gtrShaperPre.connect(gtrShaper);
      gtrShaper.connect(gtrShaperPost);
      gtrShaperPost.connect(gtrDcBlock);
      gtrDcBlock.connect(gtrDriveGain);
      gtrDry.connect(gtrSum);
      gtrDriveGain.connect(gtrSum);
      gtrSum.connect(gtrBody);
      gtrBody.connect(gtrPres);
      gtrPres.connect(gtrCabLpf);
      gtrCabLpf.connect(gtrComp);

      gtrComp.connect(gtrDirectGain);
      gtrDirectGain.connect(gtrMakeup);

      gtrComp.connect(gtrFxHp);
      gtrFxHp.connect(gtrChDelayL);
      gtrFxHp.connect(gtrChDelayR);
      gtrChDelayL.connect(gtrChPanL);
      gtrChDelayR.connect(gtrChPanR);
      gtrChPanL.connect(gtrChorusMix);
      gtrChPanR.connect(gtrChorusMix);
      gtrChorusMix.connect(gtrMakeup);

      gtrFxHp.connect(gtrDelayNode);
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
        directGain: gtrDirectGain,
        chorusMix: gtrChorusMix,
        chorusLfo: gtrChLfo,
        delayNode: gtrDelayNode,
        delayFb: gtrDelayFb,
        delayMix: gtrDelayMix,
        makeup: gtrMakeup,
        room: gtrRoom,
        plate: gtrPlate,
      };

      // ── 4. LEAD MELODY STUDIO CHANNEL STRIP (HPF -> Vocal/Lead Presence EQ -> Soft Opto Comp -> Warm Plate/Room Sends) ──
      const melIn = ctx.createGain();
      melIn.gain.setValueAtTime(0.88, now);
      const melHp = ctx.createBiquadFilter();
      melHp.type = 'highpass';
      melHp.frequency.setValueAtTime(115, now);
      melHp.Q.setValueAtTime(0.707, now);

      const melPresence = ctx.createBiquadFilter();
      melPresence.type = 'peaking';
      melPresence.frequency.setValueAtTime(2350, now);
      melPresence.Q.setValueAtTime(0.95, now);
      melPresence.gain.setValueAtTime(2.0, now);

      const melAir = ctx.createBiquadFilter();
      melAir.type = 'highshelf';
      melAir.frequency.setValueAtTime(6800, now);
      melAir.gain.setValueAtTime(1.1, now);

      const melComp = ctx.createDynamicsCompressor();
      melComp.threshold.setValueAtTime(-16, now);
      melComp.knee.setValueAtTime(16, now);
      melComp.ratio.setValueAtTime(2.4, now);
      melComp.attack.setValueAtTime(0.012, now);
      melComp.release.setValueAtTime(0.14, now);

      const melRoom = ctx.createGain();
      melRoom.gain.setValueAtTime(0.2, now);
      const melPlate = ctx.createGain();
      melPlate.gain.setValueAtTime(0.32, now);

      melIn.connect(melHp);
      melHp.connect(melPresence);
      melPresence.connect(melAir);
      melAir.connect(melComp);
      melComp.connect(dryBus);
      melComp.connect(melRoom);
      melRoom.connect(roomSend);
      melComp.connect(melPlate);
      melPlate.connect(bandReverbSend);
      this.melodyToneBus = melIn;

      this.applyBassFxParams();
      this.applyKeysFxParams();
      this.applyGuitarFxParams();
    }

    return {
      ctx,
      bassBus: this.bassToneBus,
      chordBus: this.chordToneBus,
      guitarBus: this.guitarToneBus,
      melodyBus: this.melodyToneBus,
    };
  }

  private getBakedZoneBuffer(
    ctx: AudioContext,
    flavor: BandFlavor,
    specPath: string,
    rawBuf: AudioBuffer
  ): AudioBuffer {
    if (!hasStaticFlavorEq(flavor)) return rawBuf;
    const key = `${flavor}:${specPath}`;
    let baked = this.bakedFlavorCache.get(key);
    if (!baked) {
      baked = bakeStaticFlavorEq(ctx, rawBuf, flavor);
      this.bakedFlavorCache.set(key, baked);
    }
    return baked;
  }

  private async fetchZoneBuffer(
    specPath: string,
    flavor?: BandFlavor
  ): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(specPath);
    if (cached) {
      if (flavor) {
        return this.getBakedZoneBuffer(
          this.busCtx ?? audioEngine.ensureContext(),
          flavor,
          specPath,
          cached
        );
      }
      return cached;
    }

    const existing = this.fetchPromises.get(specPath);
    if (existing) {
      const buf = await existing;
      if (buf && flavor) {
        return this.getBakedZoneBuffer(
          this.busCtx ?? audioEngine.ensureContext(),
          flavor,
          specPath,
          buf
        );
      }
      return buf;
    }

    const ctx = audioEngine.ensureContext();
    const promise = this.runWithDecodeSlot(async () => {
      const urls = resolveBandSampleUrls(specPath);
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const trimmed = trimInstrumentOnset(ctx, decoded);
          this.bufferCache.set(specPath, trimmed);
          if (flavor) {
            this.getBakedZoneBuffer(ctx, flavor, specPath, trimmed);
          }
          // Yield longer when actively playing so scheduler ticks never compete with decode bursts
          await this.yieldToMain(this.playbackActive ? 28 : 14);
          return trimmed;
        } catch {
          // Try next mirror or fallback format
        }
      }
      return null;
    });

    this.fetchPromises.set(specPath, promise);
    promise.then((buf) => {
      if (!buf) {
        this.fetchPromises.delete(specPath);
      }
    });
    const res = await promise;
    if (res && flavor) {
      return this.getBakedZoneBuffer(ctx, flavor, specPath, res);
    }
    return res;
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
      // Wave 1: Load core 'med' velocity zones through the concurrency-limited queue
      let anySuccess = false;
      const medPaths = manifest.zones.map((z) => z.paths.med);
      const medResults = await Promise.allSettled(
        medPaths.map((p) => this.fetchZoneBuffer(p, manifest.flavor))
      );
      anySuccess = medResults.some(
        (r) => r.status === 'fulfilled' && r.value !== null
      );

      this.instrumentStates.set(id, anySuccess ? 'ready' : 'error');
      if (!anySuccess) {
        this.loadPromises.delete(id);
      }
      this.notifyListeners();

      if (!anySuccess) return;

      // Wave 2: Pause expressive 'soft', 'hard', and round-robin alternates during playback
      // so audio streaming never suffers decode/GC jitter; resumes cleanly when transport stops.
      const extraPaths: string[] = [];
      for (const z of manifest.zones) {
        if (z.paths.soft && z.paths.soft !== z.paths.med) {
          extraPaths.push(z.paths.soft);
        }
        if (z.paths.hard && z.paths.hard !== z.paths.med) {
          extraPaths.push(z.paths.hard);
        }
        if (z.paths.altMed) {
          extraPaths.push(z.paths.altMed);
        }
        if (z.paths.altHard) {
          extraPaths.push(z.paths.altHard);
        }
      }
      for (const p of extraPaths) {
        await this.waitWhilePlaying();
        if (this.bufferCache.has(p)) {
          if (this.busCtx) {
            this.getBakedZoneBuffer(this.busCtx, manifest.flavor, p, this.bufferCache.get(p)!);
          }
          continue;
        }
        await this.fetchZoneBuffer(p, manifest.flavor);
        await this.yieldToMain(45);
      }
    })();

    this.loadPromises.set(id, task);
    return task;
  }

  private pickNearestZone(
    ctx: AudioContext,
    manifest: BandInstrumentManifest,
    targetMidi: number,
    velocity: number
  ): { buffer: AudioBuffer; playbackRate: number } | null {
    const zones = manifest.zones;
    const len = zones.length;
    if (len === 0) return null;

    const tier: VelocityTier =
      velocity < 0.48 ? 'soft' : velocity > 0.78 ? 'hard' : 'med';

    // Zero-allocation O(N) scan for the closest pitch zone that has a loaded buffer
    let bestZone: SampleZoneSpec | null = null;
    let bestDist = Infinity;
    let bestBuf: AudioBuffer | null = null;
    let bestPath = '';
    let bestRrKey = '';
    let bestRrIdx = 0;

    for (let i = 0; i < len; i++) {
      const zone = zones[i];
      const dist = Math.abs(zone.midi - targetMidi);
      if (dist >= bestDist) continue;

      const rrKey = `${manifest.id}:${zone.midi}`;
      const rrIdx = (this.rrCounter.get(rrKey) ?? 0) + 1;
      const useAlt = (rrIdx & 1) === 0;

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

      let chosenPath = preferred;
      let buf = this.bufferCache.get(chosenPath);
      if (!buf) {
        chosenPath = zone.paths.med;
        buf = this.bufferCache.get(chosenPath);
      }
      if (buf) {
        bestZone = zone;
        bestDist = dist;
        bestBuf = buf;
        bestPath = chosenPath;
        bestRrKey = rrKey;
        bestRrIdx = rrIdx;
        if (dist === 0) break;
      }
    }

    if (!bestZone || !bestBuf) return null;

    const readyBuffer = this.getBakedZoneBuffer(ctx, manifest.flavor, bestPath, bestBuf);
    this.rrCounter.set(bestRrKey, bestRrIdx);
    const semitoneDelta = targetMidi - bestZone.midi;
    const microDetuneCents =
      manifest.category === 'bass'
        ? (Math.random() * 2 - 1) * 1.1
        : (Math.random() * 2 - 1) * 2.4;
    const playbackRate = Math.pow(2, (semitoneDelta + microDetuneCents / 100) / 12);
    return { buffer: readyBuffer, playbackRate };
  }

  /**
   * Computes expressive velocity-controlled low-pass cutoff from the instrument manifest.
   */
  private computeDynamicCutoff(manifest: BandInstrumentManifest, safeVel: number): number {
    const [softHz, hardHz] = manifest.dynamicFilterHz;
    return softHz + (hardHz - softHz) * Math.pow(safeVel, 1.28);
  }

  /**
   * Builds 3 register-tailored Hammond B3 tonewheel PeriodicWaves (base = freq * 0.5)
   * with uncorrelated golden-angle tonewheel phases (smooth, creamy crest factor)
   * and authentic Hammond upper-register foldback.
   */
  private getHammondWaves(ctx: AudioContext): {
    low: PeriodicWave;
    mid: PeriodicWave;
    high: PeriodicWave;
  } {
    if (this.hammondWaveCache && this.hammondWaveCache.ctx === ctx) {
      return this.hammondWaveCache;
    }

    const buildWave = (harmonics: Record<number, number>): PeriodicWave => {
      const real = new Float32Array(17);
      const imag = new Float32Array(17);
      // Decorrelated prime/golden-angle phases mimic independent spinning B3 tonewheels
      const goldenAngle = 2.399963229728653;
      for (const [kStr, amp] of Object.entries(harmonics)) {
        const k = Number(kStr);
        if (k > 0 && k < 17 && amp > 0) {
          const phase = (k * goldenAngle) % (Math.PI * 2);
          real[k] = amp * Math.cos(phase);
          imag[k] = amp * Math.sin(phase);
        }
      }
      return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    };

    // Classic Jimmy Smith / Booker T. warm soul/jazz registration (86 84 21 00 0)
    // Harmonic mapping for f0 = freq * 0.5: 1=16', 2=8', 3=5-1/3', 4=4', 6=2-2/3', 8=2', 10=1-3/5'
    const low = buildWave({
      1: 0.22, // Reduced 16' below G3 so bass guitar stays clear
      2: 1.0,
      3: 0.24,
      4: 0.48,
      6: 0.18,
      8: 0.09,
      10: 0.025,
    });
    const mid = buildWave({
      1: 0.46, // Warm full B3 chest in main chord comping range
      2: 1.0,
      3: 0.34, // Woody hollow 5-1/3' soul warmth
      4: 0.44,
      6: 0.15,
      8: 0.075,
      10: 0.02,
    });
    const high = buildWave({
      1: 0.64, // Authentic Hammond foldback keeps upper notes fat & silky
      2: 1.0,
      3: 0.32,
      4: 0.26,
      6: 0.06,
    });

    this.hammondWaveCache = { ctx, low, mid, high };
    return this.hammondWaveCache;
  }

  /**
   * Pre-generates a 6ms cosine-windowed mechanical contact transient buffer
   * for subtle, woody Hammond B3 busbar key click (never a harsh tonal beep).
   */
  private getKeyClickBuffer(ctx: AudioContext): AudioBuffer {
    if (this.keyClickCache && this.keyClickCache.ctx === ctx) {
      return this.keyClickCache.buffer;
    }
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.006));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 133742;
    for (let i = 0; i < len; i++) {
      // Deterministic PRNG noise shaped by a smooth Hann window
      seed = (seed * 16807) % 2147483647;
      const white = (seed / 1073741823.5) - 1.0;
      const env = Math.sin((Math.PI * i) / (len - 1));
      data[i] = white * env * env;
    }
    this.keyClickCache = { ctx, buffer: buf };
    return buf;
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
    let sustainGain = Math.max(0.0001, gainLevel * 0.38);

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
      // Studio-grade Hammond B3 Tonewheel Organ (PeriodicWave drawbars + 3rd/2nd harmonic percussion + woody key click)
      // All Leslie 122 rotary movement happens coherently on the shared Keys Leslie bus (never competing per-note LFOs!)
      const waves = this.getHammondWaves(ctx);
      const toneOsc = ctx.createOscillator();
      toneOsc.setPeriodicWave(midi < 55 ? waves.low : midi <= 70 ? waves.mid : waves.high);
      // Base frequency is 16' sub-octave (freq * 0.5) so all 9 drawbars sit on exact harmonics
      toneOsc.frequency.setValueAtTime(freq * 0.5, time);
      toneOsc.start(time);
      stoppableNodes.push(toneOsc);

      const voiceMix = ctx.createGain();
      voiceMix.gain.setValueAtTime(0.88, time);
      toneOsc.connect(voiceMix);

      // Authentic B3 Harmonic Percussion (3rd harmonic on mid/low notes, 2nd harmonic above G4 for warmth)
      const percOsc = ctx.createOscillator();
      percOsc.type = 'sine';
      percOsc.frequency.setValueAtTime(midi <= 67 ? freq * 3.0 : freq * 2.0, time);
      const percGain = ctx.createGain();
      const percLevel = 0.085 * Math.pow(safeVel, 1.15);
      percGain.gain.setValueAtTime(0.0001, time);
      percGain.gain.linearRampToValueAtTime(percLevel, time + 0.003);
      percGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.145);
      percOsc.connect(percGain);
      percGain.connect(voiceMix);
      percOsc.start(time);
      percOsc.stop(time + 0.16);

      // Subtle vintage mechanical busbar key-click (6ms band-passed noise, never a pitched chirp!)
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = this.getKeyClickBuffer(ctx);
      const clickBp = ctx.createBiquadFilter();
      clickBp.type = 'bandpass';
      clickBp.frequency.setValueAtTime(1850, time);
      clickBp.Q.setValueAtTime(1.25, time);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.045 * safeVel, time);
      clickSrc.connect(clickBp);
      clickBp.connect(clickGain);
      clickGain.connect(voiceMix);
      clickSrc.start(time);

      // Warm expression swell-pedal lowpass (soft comping is darker/velvet, accents open up warmly)
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3800, dynCutoff), time);
      filter.Q.setValueAtTime(0.65, time);

      voiceMix.connect(filter);
      filter.connect(out);

      sustainGain = Math.max(0.0001, gainLevel * 0.48);
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(sustainGain, time + 0.009);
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
      mix1.gain.setValueAtTime(isSynth ? 0.34 : 0.44, time);
      const mix2 = ctx.createGain();
      mix2.gain.setValueAtTime(isSynth ? 0.26 : 0.38, time);
      const mixSub = ctx.createGain();
      mixSub.gain.setValueAtTime(isSynth ? 0.4 : 0.22, time);

      filter.type = 'lowpass';
      const peakCut = Math.max(320, dynCutoff * (isSynth ? 1.4 : 1.12));
      const sustainCut = Math.max(150, dynCutoff * (isSynth ? 0.38 : 0.52));
      filter.frequency.setValueAtTime(peakCut, time);
      filter.frequency.exponentialRampToValueAtTime(
        sustainCut,
        time + Math.min(0.24, Math.max(0.06, durationSec * 0.65))
      );
      filter.Q.setValueAtTime(isSynth ? 2.0 : 0.95, time);

      osc1.connect(mix1);
      osc2.connect(mix2);
      oscSub.connect(mixSub);
      mix1.connect(filter);
      mix2.connect(filter);
      mixSub.connect(filter);
      filter.connect(out);

      const attack = 0.005 + (1 - safeVel) * 0.007;
      sustainGain = Math.max(0.001, gainLevel * 0.58);
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * 0.92, time + attack);
      out.gain.exponentialRampToValueAtTime(
        sustainGain,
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
      sustainGain = Math.max(0.001, gainLevel * (isPad ? 0.33 : 0.18));
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * (isPad ? 0.33 : 0.4), time + attack);
      if (!isPad) {
        out.gain.exponentialRampToValueAtTime(
          sustainGain,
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
    if (stoppableNodes.length > 0) {
      stoppableNodes[0].onended = () => {
        try {
          filter.disconnect();
          out.disconnect();
          if (finalDest !== dest) finalDest.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }
    try {
      // Hold exact sustainGain until release so there is ZERO gain step or digital click!
      out.gain.setValueAtTime(sustainGain, autoStopTime);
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
      const rel = manifest.monophonic ? 0.028 : Math.min(0.075, manifest.releaseSec);
      try {
        out.gain.cancelScheduledValues(safeAt);
        // Smooth click-free decay from current instantaneous amplitude
        out.gain.setTargetAtTime(0.0001, safeAt, Math.max(0.006, rel * 0.28));
        stoppableNodes.forEach((o) => o.stop(safeAt + rel + 0.035));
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

    const matched = this.pickNearestZone(ctx, manifest, midi, safeVel);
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

    // Per-note velocity-controlled dynamic low-pass filter (static flavor EQ is pre-baked on the buffer!)
    const dynFilter = ctx.createBiquadFilter();
    dynFilter.type = 'lowpass';
    dynFilter.frequency.setValueAtTime(this.computeDynamicCutoff(manifest, safeVel), time);
    dynFilter.Q.setValueAtTime(manifest.category === 'bass' ? 0.78 : 0.65, time);
    src.connect(dynFilter);

    // At most 1 velocity-dynamic accent filter (static boosts/HPFs are pre-baked offline)
    let accentFilter: BiquadFilterNode | null = null;
    switch (manifest.flavor) {
      case 'jazz_bass': {
        accentFilter = ctx.createBiquadFilter();
        accentFilter.type = 'peaking';
        accentFilter.frequency.setValueAtTime(740, time);
        accentFilter.Q.setValueAtTime(0.9, time);
        accentFilter.gain.setValueAtTime(0.8 + safeVel * 0.9, time);
        break;
      }
      case 'double_bass': {
        if (safeVel > 0.25) {
          accentFilter = ctx.createBiquadFilter();
          accentFilter.type = 'peaking';
          accentFilter.frequency.setValueAtTime(920, time);
          accentFilter.Q.setValueAtTime(1.0, time);
          accentFilter.gain.setValueAtTime(0.8 * safeVel, time);
        }
        break;
      }
      case 'rickenbacker_pick': {
        accentFilter = ctx.createBiquadFilter();
        accentFilter.type = 'peaking';
        accentFilter.frequency.setValueAtTime(1850, time);
        accentFilter.Q.setValueAtTime(0.95, time);
        accentFilter.gain.setValueAtTime(1.0 + safeVel * 1.0, time);
        break;
      }
      case 'slap_bass': {
        accentFilter = ctx.createBiquadFilter();
        accentFilter.type = 'peaking';
        accentFilter.frequency.setValueAtTime(2450, time);
        accentFilter.Q.setValueAtTime(0.9, time);
        accentFilter.gain.setValueAtTime(1.1 + safeVel * 1.4, time);
        break;
      }
      case 'rhodes': {
        if (safeVel > 0.68) {
          accentFilter = ctx.createBiquadFilter();
          accentFilter.type = 'peaking';
          accentFilter.frequency.setValueAtTime(2700, time);
          accentFilter.Q.setValueAtTime(0.95, time);
          accentFilter.gain.setValueAtTime((safeVel - 0.68) * 3.2, time);
        }
        break;
      }
      case 'wurlitzer':
      case 'pianet_t': {
        accentFilter = ctx.createBiquadFilter();
        accentFilter.type = 'peaking';
        accentFilter.frequency.setValueAtTime(1400, time);
        accentFilter.Q.setValueAtTime(0.95, time);
        accentFilter.gain.setValueAtTime(0.6 + safeVel * 1.1, time);
        break;
      }
      case 'acoustic_guitar':
      case 'archtop_acoustic': {
        if (safeVel > 0.25) {
          accentFilter = ctx.createBiquadFilter();
          accentFilter.type = 'highshelf';
          accentFilter.frequency.setValueAtTime(5400, time);
          accentFilter.gain.setValueAtTime(0.9 * safeVel, time);
        }
        break;
      }
      case 'funk_guitar': {
        if (safeVel > 0.25) {
          accentFilter = ctx.createBiquadFilter();
          accentFilter.type = 'peaking';
          accentFilter.frequency.setValueAtTime(3000, time);
          accentFilter.Q.setValueAtTime(0.95, time);
          accentFilter.gain.setValueAtTime(1.1 * safeVel, time);
        }
        break;
      }
      case 'gretsch_hollow': {
        accentFilter = ctx.createBiquadFilter();
        accentFilter.type = 'peaking';
        accentFilter.frequency.setValueAtTime(2150, time);
        accentFilter.Q.setValueAtTime(0.95, time);
        accentFilter.gain.setValueAtTime(0.8 + safeVel * 1.0, time);
        break;
      }
      default:
        break;
    }

    if (accentFilter) {
      dynFilter.connect(accentFilter);
      accentFilter.connect(env);
    } else {
      dynFilter.connect(env);
    }

    // Subtle stereo panning (Rhodes auto-pan & Vibraphone fan motor live on the shared Keys bus!)
    let panner: StereoPannerNode | null = null;
    if (ctx.createStereoPanner && pan !== 0) {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, pan)), time);
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    // Disconnect ALL voice subgraph nodes immediately when playback ends (zero AudioNode leak)
    src.onended = () => {
      try {
        src.disconnect();
        dynFilter.disconnect();
        accentFilter?.disconnect();
        env.disconnect();
        panner?.disconnect();
      } catch {
        // Already disconnected
      }
    };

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
      } catch {
        // Already stopped
      }
    };

    try {
      env.gain.setValueAtTime(finalGain, releaseStart);
      env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
      src.stop(releaseEnd + 0.02);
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
    const list = this.activeChordVoices;
    list.push(voice);
    if (list.length > 14) {
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        if (currentTime - list[i].startTime < 4.5) {
          list[write++] = list[i];
        }
      }
      list.length = write;
    }
    if (list.length > 18) {
      const oldest = list.shift();
      oldest?.stop(currentTime);
    }
  }

  private trackGuitarVoice(voice: ActiveVoice, currentTime: number) {
    const list = this.activeGuitarVoices;
    list.push(voice);
    if (list.length > 12) {
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        if (currentTime - list[i].startTime < 4.5) {
          list[write++] = list[i];
        }
      }
      list.length = write;
    }
    if (list.length > 16) {
      const oldest = list.shift();
      oldest?.stop(currentTime);
    }
  }

  private trackMelodyVoice(voice: ActiveVoice, currentTime: number) {
    const list = this.activeMelodyVoices;
    list.push(voice);
    if (list.length > 10) {
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        if (currentTime - list[i].startTime < 4.5) {
          list[write++] = list[i];
        }
      }
      list.length = write;
    }
    if (list.length > 12) {
      const oldest = list.shift();
      oldest?.stop(currentTime);
    }
  }

  private getMelodyNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.melodyNoiseBuffer && this.melodyNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.melodyNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-ish breath texture
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.16) * 1.4));
    }
    this.melodyNoiseBuffer = buf;
    return buf;
  }

  public prewarmMelodyInstrument(id: MelodyInstrumentId): Promise<void> {
    if (
      id === 'grand_piano' ||
      id === 'vibraphone' ||
      id === 'jazz_guitar' ||
      id === 'rhodes_73'
    ) {
      return this.prewarmInstrument(id);
    }
    return Promise.resolve();
  }

  public triggerMelodyNote(
    instrumentId: MelodyInstrumentId,
    midi: number,
    time: number,
    durationSec: number,
    velocity = 0.82,
    volume = 0.85
  ) {
    if (volume <= 0.001 || velocity <= 0.001) return;
    const buses = this.ensureBuses();
    if (!buses) return;
    const { ctx, melodyBus } = buses;

    const safeVel = Math.max(0.12, Math.min(1.0, velocity));
    const safeDur = Math.max(0.055, Math.min(8.0, durationSec));

    // 1. Real Studio Multi-Sampled Lead Instruments routed to Melody Lead Bus
    if (
      instrumentId === 'grand_piano' ||
      instrumentId === 'vibraphone' ||
      instrumentId === 'jazz_guitar' ||
      instrumentId === 'rhodes_73'
    ) {
      const manifest = BAND_INSTRUMENT_MANIFESTS[instrumentId];
      if (!manifest) return;
      if (manifest.zones.length > 0 && this.getInstrumentState(instrumentId) === 'idle') {
        void this.prewarmInstrument(instrumentId);
      }
      const expressiveVel = Math.pow(safeVel, 1.32);
      const finalGain = expressiveVel * volume * manifest.gainTrim * 1.18;
      const matched = this.pickNearestZone(ctx, manifest, midi, safeVel);

      if (!matched) {
        const voice = this.triggerDspVoice(
          ctx,
          melodyBus,
          manifest,
          midi,
          time,
          safeDur,
          finalGain,
          safeVel,
          0.04
        );
        this.trackMelodyVoice(voice, time);
        return;
      }

      const src = ctx.createBufferSource();
      src.buffer = matched.buffer;
      src.playbackRate.setValueAtTime(matched.playbackRate, time);

      const dynFilter = ctx.createBiquadFilter();
      dynFilter.type = 'lowpass';
      dynFilter.frequency.setValueAtTime(
        Math.min(14000, this.computeDynamicCutoff(manifest, safeVel) * 1.14),
        time
      );
      dynFilter.Q.setValueAtTime(0.62, time);

      const env = ctx.createGain();
      const attackSec = 0.002 + (1 - safeVel) * 0.006;
      const releaseSec = Math.min(0.45, Math.max(0.14, manifest.releaseSec));
      const releaseStart = time + safeDur;
      const stopTime = releaseStart + releaseSec + 0.04;

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(finalGain, time + attackSec);
      env.gain.setValueAtTime(finalGain * 0.9, releaseStart);
      env.gain.exponentialRampToValueAtTime(0.0001, releaseStart + releaseSec);

      src.connect(dynFilter);
      dynFilter.connect(env);
      env.connect(melodyBus);

      src.onended = () => {
        try {
          src.disconnect();
          dynFilter.disconnect();
          env.disconnect();
        } catch {
          // Already disconnected
        }
      };

      src.start(time);
      src.stop(stopTime);

      const stop = (atTime: number) => {
        try {
          const t = Math.max(ctx.currentTime, atTime);
          env.gain.cancelScheduledValues(t);
          env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
          src.stop(t + 0.05);
        } catch {
          // Ignore already-stopped source
        }
      };
      this.trackMelodyVoice({ stop, startTime: time }, time);
      return;
    }

    // 2. Expressive Wind & Brass Lead Voices (Tenor Sax, Muted Trumpet, Concert Flute)
    const freq = midiToFreq(midi);
    const oscs: OscillatorNode[] = [];
    const bufSrcs: AudioBufferSourceNode[] = [];
    const env = ctx.createGain();
    const outLevel = Math.pow(safeVel, 1.28) * volume * 0.34;

    if (instrumentId === 'sax_tenor') {
      // Warm Jazz Tenor Sax: reed saw + body triangle + breath formant filter + delayed natural vibrato
      const oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.setValueAtTime(freq, time);

      const oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(freq, time);
      oscWarm.detune.setValueAtTime(-3.5, time);

      const mainMix = ctx.createGain();
      mainMix.gain.setValueAtTime(0.62, time);
      const warmMix = ctx.createGain();
      warmMix.gain.setValueAtTime(0.48, time);

      // Delayed expressive vibrato on notes longer than ~0.24s
      const vibLfo = ctx.createOscillator();
      vibLfo.type = 'sine';
      vibLfo.frequency.setValueAtTime(5.1, time);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0.0001, time);
      if (safeDur > 0.24) {
        vibGain.gain.setValueAtTime(0.0001, time + 0.14);
        vibGain.gain.linearRampToValueAtTime(11, time + Math.min(0.45, safeDur * 0.7));
      }
      vibLfo.connect(vibGain);
      vibGain.connect(oscMain.detune);
      vibGain.connect(oscWarm.detune);

      // Expressive breath-shaped lowpass filter + reed body formant
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const baseCut = Math.min(2850, Math.max(850, freq * (2.6 + safeVel * 1.9)));
      lp.frequency.setValueAtTime(baseCut * 0.58, time);
      lp.frequency.exponentialRampToValueAtTime(baseCut * 1.18, time + 0.048);
      lp.frequency.exponentialRampToValueAtTime(baseCut * 0.88, time + Math.min(0.28, safeDur));
      lp.Q.setValueAtTime(1.15, time);

      const formant = ctx.createBiquadFilter();
      formant.type = 'peaking';
      formant.frequency.setValueAtTime(760, time);
      formant.Q.setValueAtTime(1.35, time);
      formant.gain.setValueAtTime(3.2, time);

      // Subtle reed breath transient (26ms)
      const noise = ctx.createBufferSource();
      noise.buffer = this.getMelodyNoiseBuffer(ctx);
      const noiseBp = ctx.createBiquadFilter();
      noiseBp.type = 'bandpass';
      noiseBp.frequency.setValueAtTime(Math.min(2400, freq * 2.2), time);
      noiseBp.Q.setValueAtTime(2.0, time);
      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(outLevel * 0.14, time);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      noise.connect(noiseBp);
      noiseBp.connect(noiseEnv);
      noiseEnv.connect(melodyBus);

      const attack = 0.024;
      const release = 0.085;
      const relStart = time + Math.max(attack + 0.015, safeDur);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(outLevel, time + attack);
      env.gain.setValueAtTime(outLevel * 0.88, relStart);
      env.gain.exponentialRampToValueAtTime(0.0001, relStart + release);

      oscMain.connect(mainMix);
      oscWarm.connect(warmMix);
      mainMix.connect(lp);
      warmMix.connect(lp);
      lp.connect(formant);
      formant.connect(env);
      env.connect(melodyBus);

      const stopAt = relStart + release + 0.04;
      oscMain.start(time);
      oscWarm.start(time);
      vibLfo.start(time);
      noise.start(time);
      oscMain.stop(stopAt);
      oscWarm.stop(stopAt);
      vibLfo.stop(stopAt);
      noise.stop(time + 0.05);
      oscs.push(oscMain, oscWarm, vibLfo);
      bufSrcs.push(noise);
    } else if (instrumentId === 'trumpet_muted') {
      // Miles-style Harmon Muted Trumpet: warm brass saw/tri + resonant mute formant ~1.65kHz
      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, time);
      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(freq, time);
      oscB.detune.setValueAtTime(2.5, time);

      const mixA = ctx.createGain();
      mixA.gain.setValueAtTime(0.58, time);
      const mixB = ctx.createGain();
      mixB.gain.setValueAtTime(0.36, time);

      const vibLfo = ctx.createOscillator();
      vibLfo.type = 'sine';
      vibLfo.frequency.setValueAtTime(5.3, time);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0.0001, time);
      if (safeDur > 0.25) {
        vibGain.gain.setValueAtTime(0.0001, time + 0.16);
        vibGain.gain.linearRampToValueAtTime(8.5, time + Math.min(0.45, safeDur * 0.72));
      }
      vibLfo.connect(vibGain);
      vibGain.connect(oscA.detune);
      vibGain.connect(oscB.detune);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(340, time);

      const muteFormant = ctx.createBiquadFilter();
      muteFormant.type = 'peaking';
      muteFormant.frequency.setValueAtTime(1680, time);
      muteFormant.Q.setValueAtTime(2.3, time);
      muteFormant.gain.setValueAtTime(5.2, time);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const cut = Math.min(3600, Math.max(1400, freq * (3.4 + safeVel * 2.1)));
      lp.frequency.setValueAtTime(cut * 0.65, time);
      lp.frequency.exponentialRampToValueAtTime(cut, time + 0.025);
      lp.frequency.exponentialRampToValueAtTime(cut * 0.82, time + Math.min(0.24, safeDur));
      lp.Q.setValueAtTime(1.0, time);

      const attack = 0.015;
      const release = 0.075;
      const relStart = time + Math.max(attack + 0.015, safeDur);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(outLevel * 0.92, time + attack);
      env.gain.setValueAtTime(outLevel * 0.82, relStart);
      env.gain.exponentialRampToValueAtTime(0.0001, relStart + release);

      oscA.connect(mixA);
      oscB.connect(mixB);
      mixA.connect(hp);
      mixB.connect(hp);
      hp.connect(muteFormant);
      muteFormant.connect(lp);
      lp.connect(env);
      env.connect(melodyBus);

      const stopAt = relStart + release + 0.04;
      oscA.start(time);
      oscB.start(time);
      vibLfo.start(time);
      oscA.stop(stopAt);
      oscB.stop(stopAt);
      vibLfo.stop(stopAt);
      oscs.push(oscA, oscB, vibLfo);
    } else {
      // Concert Flute: silky sine + subtle 2nd/3rd harmonics + airy chiff + lyrical vibrato
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, time);
      const osc3 = ctx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, time);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.84, time);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.22, time);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.05, time);

      const vibLfo = ctx.createOscillator();
      vibLfo.type = 'sine';
      vibLfo.frequency.setValueAtTime(5.4, time);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0.0001, time);
      if (safeDur > 0.22) {
        vibGain.gain.setValueAtTime(0.0001, time + 0.12);
        vibGain.gain.linearRampToValueAtTime(10.5, time + Math.min(0.42, safeDur * 0.65));
      }
      vibLfo.connect(vibGain);
      vibGain.connect(osc1.detune);
      vibGain.connect(osc2.detune);

      // Gentle airy flute chiff transient
      const chiff = ctx.createBufferSource();
      chiff.buffer = this.getMelodyNoiseBuffer(ctx);
      const chiffBp = ctx.createBiquadFilter();
      chiffBp.type = 'bandpass';
      chiffBp.frequency.setValueAtTime(Math.min(4800, freq * 2.8), time);
      chiffBp.Q.setValueAtTime(2.6, time);
      const chiffEnv = ctx.createGain();
      chiffEnv.gain.setValueAtTime(outLevel * 0.22, time);
      chiffEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
      chiff.connect(chiffBp);
      chiffBp.connect(chiffEnv);
      chiffEnv.connect(melodyBus);

      const attack = 0.028;
      const release = 0.1;
      const relStart = time + Math.max(attack + 0.015, safeDur);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(outLevel * 1.05, time + attack);
      env.gain.setValueAtTime(outLevel * 0.92, relStart);
      env.gain.exponentialRampToValueAtTime(0.0001, relStart + release);

      osc1.connect(g1);
      osc2.connect(g2);
      osc3.connect(g3);
      g1.connect(env);
      g2.connect(env);
      g3.connect(env);
      env.connect(melodyBus);

      const stopAt = relStart + release + 0.04;
      osc1.start(time);
      osc2.start(time);
      osc3.start(time);
      vibLfo.start(time);
      chiff.start(time);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);
      vibLfo.stop(stopAt);
      chiff.stop(time + 0.06);
      oscs.push(osc1, osc2, osc3, vibLfo);
      bufSrcs.push(chiff);
    }

    if (oscs.length > 0) {
      oscs[0].onended = () => {
        try {
          env.disconnect();
          for (const o of oscs) o.disconnect();
          for (const b of bufSrcs) b.disconnect();
        } catch {
          // Already disconnected
        }
      };
    }

    const stop = (atTime: number) => {
      try {
        const t = Math.max(ctx.currentTime, atTime);
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        for (const o of oscs) {
          try {
            o.stop(t + 0.045);
          } catch {
            // Ignore
          }
        }
        for (const b of bufSrcs) {
          try {
            b.stop(t + 0.045);
          } catch {
            // Ignore
          }
        }
      } catch {
        // Ignore
      }
    };
    this.trackMelodyVoice({ stop, startTime: time }, time);
  }

  private trackMidiVoice(voice: ActiveVoice, currentTime: number) {
    const list = this.activeMidiVoices;
    list.push(voice);
    if (list.length > 28) {
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        if (currentTime - list[i].startTime < 6) {
          list[write++] = list[i];
        }
      }
      list.length = write;
    }
    if (list.length > 36) {
      const oldest = list.shift();
      oldest?.stop(currentTime);
    }
  }

  private resolveGmVoice(
    program: number
  ):
    | { kind: 'band'; id: BandInstrumentId; gainMul: number }
    | { kind: 'wind'; id: MelodyInstrumentId; gainMul: number }
    | { kind: 'bowed_string'; gainMul: number }
    | { kind: 'synth_lead'; gainMul: number } {
    const p = Math.max(0, Math.min(127, Math.round(program)));
    if (p <= 1) return { kind: 'band', id: 'grand_piano', gainMul: 0.72 };
    if (p <= 3) return { kind: 'band', id: 'upright_piano', gainMul: 0.72 };
    if (p === 4) return { kind: 'band', id: 'rhodes_73', gainMul: 0.72 };
    if (p === 5) return { kind: 'band', id: 'wurlitzer', gainMul: 0.72 };
    if (p <= 7) return { kind: 'band', id: 'pianet_t', gainMul: 0.68 };
    if (p <= 15) return { kind: 'band', id: 'vibraphone', gainMul: 0.68 };
    if (p <= 23) return { kind: 'band', id: 'hammond_organ', gainMul: 0.6 };
    if (p === 24) return { kind: 'band', id: 'acoustic_guitar', gainMul: 0.72 };
    if (p === 25) return { kind: 'band', id: 'archtop_acoustic', gainMul: 0.72 };
    if (p <= 27) return { kind: 'band', id: 'jazz_guitar', gainMul: 0.72 };
    if (p === 28) return { kind: 'band', id: 'funk_guitar', gainMul: 0.68 };
    if (p <= 31) return { kind: 'band', id: 'gretsch_hollow', gainMul: 0.72 };
    if (p === 32) return { kind: 'band', id: 'double_bass', gainMul: 0.74 };
    if (p === 33) return { kind: 'band', id: 'jazz_bass', gainMul: 0.72 };
    if (p === 34) return { kind: 'band', id: 'rickenbacker_pick', gainMul: 0.72 };
    if (p === 35) return { kind: 'band', id: 'fretless_warm', gainMul: 0.72 };
    if (p <= 37) return { kind: 'band', id: 'slap_bass', gainMul: 0.72 };
    if (p <= 39) return { kind: 'band', id: 'synth_sub', gainMul: 0.7 };
    if (p <= 43) return { kind: 'bowed_string', gainMul: 0.56 };
    if (p === 44) return { kind: 'bowed_string', gainMul: 0.5 };
    if (p === 45) return { kind: 'band', id: 'jazz_guitar', gainMul: 0.65 };
    if (p === 46) return { kind: 'band', id: 'acoustic_guitar', gainMul: 0.68 };
    if (p === 47) return { kind: 'band', id: 'double_bass', gainMul: 0.66 };
    if (p <= 55) return { kind: 'band', id: 'warm_pad', gainMul: 0.55 };
    if (p <= 63) return { kind: 'wind', id: 'trumpet_muted', gainMul: 0.64 };
    if (p <= 71) return { kind: 'wind', id: 'sax_tenor', gainMul: 0.64 };
    if (p <= 79) return { kind: 'wind', id: 'flute', gainMul: 0.66 };
    if (p <= 87) return { kind: 'synth_lead', gainMul: 0.58 };
    if (p <= 95) return { kind: 'band', id: 'warm_pad', gainMul: 0.54 };
    if (p <= 103) return { kind: 'band', id: 'vibraphone', gainMul: 0.6 };
    if (p <= 111) return { kind: 'band', id: 'acoustic_guitar', gainMul: 0.65 };
    return { kind: 'band', id: 'vibraphone', gainMul: 0.58 };
  }

  public prewarmGmPrograms(programs: number[]): Promise<void> {
    const ids = new Set<BandInstrumentId>();
    for (const p of programs) {
      const resolved = this.resolveGmVoice(p);
      if (resolved.kind === 'band') {
        const manifest = BAND_INSTRUMENT_MANIFESTS[resolved.id];
        if (manifest && manifest.zones.length > 0) {
          ids.add(resolved.id);
        }
      }
    }
    const tasks: Array<Promise<void>> = [];
    for (const id of ids) {
      tasks.push(this.prewarmInstrument(id));
    }
    return Promise.allSettled(tasks).then(() => undefined);
  }

  public triggerGmMidiNote(
    program: number,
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
    const { ctx, bassBus, chordBus, guitarBus, melodyBus } = buses;

    const resolved = this.resolveGmVoice(program);
    const safeVel = Math.max(0.08, Math.min(1.0, velocity));
    const safeDur = Math.max(0.05, Math.min(8.5, durationSec));
    const safePan = Math.max(-0.85, Math.min(0.85, pan));

    if (resolved.kind === 'wind') {
      this.triggerMelodyNote(
        resolved.id,
        midi,
        time,
        safeDur,
        safeVel,
        volume * resolved.gainMul
      );
      return;
    }

    if (resolved.kind === 'bowed_string' || resolved.kind === 'synth_lead') {
      const freq = midiToFreq(midi);
      const isLead = resolved.kind === 'synth_lead';
      const out = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = isLead ? 'square' : 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(isLead ? -5 : -6.5, time);
      osc2.detune.setValueAtTime(isLead ? 5 : 6.5, time);

      const mix2 = ctx.createGain();
      mix2.gain.setValueAtTime(isLead ? 0.35 : 0.65, time);

      filter.type = 'lowpass';
      const cutoff = isLead
        ? Math.min(4600, Math.max(1200, freq * (3.2 + safeVel * 2.2)))
        : Math.min(3400, Math.max(900, freq * (2.6 + safeVel * 1.8)));
      filter.frequency.setValueAtTime(cutoff * 0.75, time);
      filter.frequency.exponentialRampToValueAtTime(cutoff, time + (isLead ? 0.015 : 0.055));
      filter.Q.setValueAtTime(isLead ? 1.4 : 0.75, time);

      const attack = isLead ? 0.008 : 0.042;
      const release = isLead ? 0.09 : 0.22;
      const peakGain = Math.pow(safeVel, 1.32) * volume * resolved.gainMul * 0.24;
      const relStart = time + Math.max(attack + 0.015, safeDur);

      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(peakGain, time + attack);
      out.gain.setValueAtTime(peakGain * 0.86, relStart);
      out.gain.exponentialRampToValueAtTime(0.0001, relStart + release);

      let destNode: AudioNode = isLead ? melodyBus : chordBus;
      let panner: StereoPannerNode | null = null;
      if (safePan !== 0 && ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(safePan, time);
        out.connect(panner);
        panner.connect(destNode);
      } else {
        out.connect(destNode);
      }

      osc1.connect(filter);
      osc2.connect(mix2);
      mix2.connect(filter);
      filter.connect(out);

      const stopAt = relStart + release + 0.03;
      osc1.start(time);
      osc2.start(time);
      osc1.stop(stopAt);
      osc2.stop(stopAt);

      osc1.onended = () => {
        try {
          osc1.disconnect();
          osc2.disconnect();
          mix2.disconnect();
          filter.disconnect();
          out.disconnect();
          panner?.disconnect();
        } catch {
          // Already disconnected
        }
      };

      const stop = (atTime: number) => {
        try {
          const safeAt = Math.max(ctx.currentTime, atTime);
          out.gain.cancelScheduledValues(safeAt);
          out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), safeAt);
          out.gain.exponentialRampToValueAtTime(0.0001, safeAt + 0.05);
          osc1.stop(safeAt + 0.06);
          osc2.stop(safeAt + 0.06);
        } catch {
          // Ignore
        }
      };
      this.trackMidiVoice({ stop, startTime: time }, time);
      return;
    }

    const manifest = BAND_INSTRUMENT_MANIFESTS[resolved.id];
    if (!manifest) return;
    if (manifest.zones.length > 0 && this.getInstrumentState(resolved.id) === 'idle') {
      void this.prewarmInstrument(resolved.id);
    }

    const dest =
      manifest.category === 'bass'
        ? bassBus
        : manifest.category === 'guitar'
          ? guitarBus
          : chordBus;

    const expressiveVel = Math.pow(safeVel, 1.38);
    const finalGain = expressiveVel * volume * manifest.gainTrim * resolved.gainMul;
    const matched = this.pickNearestZone(ctx, manifest, midi, safeVel);

    if (!matched) {
      const voice = this.triggerDspVoice(
        ctx,
        dest,
        manifest,
        midi,
        time,
        safeDur,
        finalGain,
        safeVel,
        safePan
      );
      this.trackMidiVoice(voice, time);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = matched.buffer;
    src.playbackRate.setValueAtTime(matched.playbackRate, time);

    const dynFilter = ctx.createBiquadFilter();
    dynFilter.type = 'lowpass';
    dynFilter.frequency.setValueAtTime(this.computeDynamicCutoff(manifest, safeVel), time);
    dynFilter.Q.setValueAtTime(manifest.category === 'bass' ? 0.78 : 0.65, time);

    const env = ctx.createGain();
    const attackSec = 0.003 + (1 - safeVel) * 0.006;
    const releaseSec = Math.min(0.42, Math.max(0.1, manifest.releaseSec));
    const releaseStart = time + safeDur;
    const releaseEnd = releaseStart + releaseSec;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(finalGain, time + attackSec);
    env.gain.setValueAtTime(finalGain * 0.92, releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    let panner: StereoPannerNode | null = null;
    src.connect(dynFilter);
    dynFilter.connect(env);
    if (safePan !== 0 && ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(safePan, time);
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    src.onended = () => {
      try {
        src.disconnect();
        dynFilter.disconnect();
        env.disconnect();
        panner?.disconnect();
      } catch {
        // Already disconnected
      }
    };

    try {
      src.start(time);
      src.stop(releaseEnd + 0.03);
    } catch {
      // Ignore scheduling edge
    }

    const stop = (atTime: number) => {
      try {
        const safeAt = Math.max(ctx.currentTime, atTime);
        env.gain.cancelScheduledValues(safeAt);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), safeAt);
        env.gain.exponentialRampToValueAtTime(0.0001, safeAt + 0.04);
        src.stop(safeAt + 0.05);
      } catch {
        // Already stopped
      }
    };
    this.trackMidiVoice({ stop, startTime: time }, time);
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
    for (const v of this.activeMelodyVoices) {
      v.stop(t);
    }
    this.activeMelodyVoices = [];
    for (const v of this.activeMidiVoices) {
      v.stop(t);
    }
    this.activeMidiVoices = [];
  }
}

export const bandEngine = new KronoBandEngine();
