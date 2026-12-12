import { BassInstrumentId, ChordInstrumentId, GuitarInstrumentId } from '../types/audio';

export type BandInstrumentId = BassInstrumentId | ChordInstrumentId | GuitarInstrumentId;

export type VelocityTier = 'soft' | 'med' | 'hard';

export interface SampleZoneSpec {
  /** Concert MIDI pitch of the recorded sample (e.g. 28 = E1, 60 = C4) */
  midi: number;
  /** Paths for velocity tiers + optional round-robin alternates for organic realism */
  paths: {
    soft?: string;
    med: string;
    altMed?: string;
    hard?: string;
    altHard?: string;
  };
}

export interface BandInstrumentManifest {
  id: BandInstrumentId;
  label: string;
  source: string;
  category: 'bass' | 'chord' | 'guitar';
  /** Gain trim so all instruments sit cleanly together in the mix */
  gainTrim: number;
  /** Default amp release in seconds */
  releaseSec: number;
  /** Velocity-to-brightness dynamic filter range [softHz, hardHz] */
  dynamicFilterHz: [number, number];
  /** Optional tone flavor applied when scheduling or decoding */
  flavor:
    | 'jazz_bass'
    | 'double_bass'
    | 'rickenbacker_pick'
    | 'slap_bass'
    | 'fretless_warm'
    | 'synth_sub'
    | 'rhodes'
    | 'grand_piano'
    | 'upright_piano'
    | 'wurlitzer'
    | 'pianet_t'
    | 'cp80'
    | 'acoustic_guitar'
    | 'archtop_acoustic'
    | 'funk_guitar'
    | 'jazz_guitar'
    | 'gretsch_hollow'
    | 'vibraphone'
    | 'hammond_organ'
    | 'warm_pad';
  /** Monophonic legato (bass) vs polyphonic (chords/guitar) */
  monophonic: boolean;
  /** Empty for DSP-synthesized instruments like synth_sub / hammond_organ / warm_pad */
  zones: SampleZoneSpec[];
}

const GROWLY_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/karoryfer.growlybass@master/sustain/';
const GROWLY_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/karoryfer.growlybass/master/sustain/';

const RICK_PICK_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/Project16Rickenbacker4001@master/Fingered%20and%20Picked/Samples/';
const RICK_PICK_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/Project16Rickenbacker4001/master/Fingered%20and%20Picked/Samples/';

const RICK_SLAP_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/Project16Rickenbacker4001@master/Slapped/Samples/';
const RICK_SLAP_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/Project16Rickenbacker4001/master/Slapped/Samples/';

const OVATION_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/OvationGuitar@master/samples/';
const OVATION_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/OvationGuitar/master/samples/';

const FUNKY_GTR_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/DamiensFunkyGuitar@master/samples/';
const FUNKY_GTR_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/DamiensFunkyGuitar/master/samples/';

const SALAMANDER_CDN =
  'https://cdn.jsdelivr.net/gh/tambien/Piano@master/audio/';
const SALAMANDER_RAW =
  'https://raw.githubusercontent.com/tambien/Piano/master/audio/';

const SHINY_ELEC_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/karoryfer.shinyguitar/master/Samples/electric/';
const SHINY_ACOUS_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/karoryfer.shinyguitar/master/Samples/acoustic/';
const GRETSCH_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/karoryfer.black-and-green-guitars/master/Samples/green/ord/';

const SMPL_PAGES = 'https://smpldsnds.github.io/';
const SMPL_CDN = 'https://cdn.jsdelivr.net/gh/smpldsnds/';

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Resolves a manifest sample specifier into ordered mirror URLs (handles .ogg -> .m4a Safari fallback for smpldsnds).
 */
export function resolveBandSampleUrls(specPath: string): string[] {
  if (specPath.startsWith('growly:')) {
    const file = encodeURIComponent(specPath.slice('growly:'.length));
    return [`${GROWLY_CDN}${file}`, `${GROWLY_RAW}${file}`];
  }
  if (specPath.startsWith('rickpick:')) {
    const file = encodeURIComponent(specPath.slice('rickpick:'.length));
    return [`${RICK_PICK_CDN}${file}`, `${RICK_PICK_RAW}${file}`];
  }
  if (specPath.startsWith('rickslap:')) {
    const file = encodeURIComponent(specPath.slice('rickslap:'.length));
    return [`${RICK_SLAP_CDN}${file}`, `${RICK_SLAP_RAW}${file}`];
  }
  if (specPath.startsWith('ovation:')) {
    const file = encodeURIComponent(specPath.slice('ovation:'.length));
    return [`${OVATION_CDN}${file}`, `${OVATION_RAW}${file}`];
  }
  if (specPath.startsWith('funkgtr:')) {
    const file = encodeURIComponent(specPath.slice('funkgtr:'.length));
    return [`${FUNKY_GTR_CDN}${file}`, `${FUNKY_GTR_RAW}${file}`];
  }
  if (specPath.startsWith('salamander:')) {
    const file = encodeURIComponent(specPath.slice('salamander:'.length));
    return [`${SALAMANDER_CDN}${file}`, `${SALAMANDER_RAW}${file}`];
  }
  if (specPath.startsWith('shinyelec:')) {
    const file = encodeURIComponent(specPath.slice('shinyelec:'.length));
    return [`${SHINY_ELEC_RAW}${file}`];
  }
  if (specPath.startsWith('shinyacous:')) {
    const file = encodeURIComponent(specPath.slice('shinyacous:'.length));
    return [`${SHINY_ACOUS_RAW}${file}`];
  }
  if (specPath.startsWith('gretsch:')) {
    const file = encodeURIComponent(specPath.slice('gretsch:'.length));
    return [`${GRETSCH_RAW}${file}`];
  }
  if (specPath.startsWith('smpl:')) {
    const rel = specPath.slice('smpl:'.length);
    const encodedOgg = encodePathSegments(`${rel}.ogg`);
    const encodedM4a = encodePathSegments(`${rel}.m4a`);
    return [
      `${SMPL_PAGES}${encodedOgg}`,
      `${SMPL_CDN}${encodedOgg.replace('/', '@main/')}`,
      `${SMPL_PAGES}${encodedM4a}`,
    ];
  }
  return [specPath];
}

export const BAND_INSTRUMENT_MANIFESTS: Record<BandInstrumentId, BandInstrumentManifest> = {
  // 1. Squier Jazz Bass (Karoryfer Growlybass, CC0) — 3 velocity layers + round-robin rr1/rr2
  jazz_bass: {
    id: 'jazz_bass',
    label: 'Squier Jazz Bass',
    source: 'Karoryfer CC0 · 3-Vel RR',
    category: 'bass',
    gainTrim: 1.15,
    releaseSec: 0.085,
    dynamicFilterHz: [950, 4200],
    flavor: 'jazz_bass',
    monophonic: true,
    zones: [
      { midi: 25, paths: { soft: 'growly:db2_p_rr1.wav', med: 'growly:db2_f_rr1.wav', altMed: 'growly:db2_f_rr2.wav', hard: 'growly:db2_ff_rr1.wav', altHard: 'growly:db2_ff_rr2.wav' } },
      { midi: 28, paths: { soft: 'growly:e2_p_rr1.wav', med: 'growly:e2_f_rr1.wav', altMed: 'growly:e2_f_rr2.wav', hard: 'growly:e2_ff_rr1.wav', altHard: 'growly:e2_ff_rr2.wav' } },
      { midi: 30, paths: { soft: 'growly:gb2_p_rr1.wav', med: 'growly:gb2_f_rr1.wav', altMed: 'growly:gb2_f_rr2.wav', hard: 'growly:gb2_ff_rr1.wav', altHard: 'growly:gb2_ff_rr2.wav' } },
      { midi: 33, paths: { soft: 'growly:a2_p_rr1.wav', med: 'growly:a2_f_rr1.wav', altMed: 'growly:a2_f_rr2.wav', hard: 'growly:a2_ff_rr1.wav', altHard: 'growly:a2_ff_rr2.wav' } },
      { midi: 36, paths: { soft: 'growly:c3_p_rr1.wav', med: 'growly:c3_f_rr1.wav', altMed: 'growly:c3_f_rr2.wav', hard: 'growly:c3_ff_rr1.wav', altHard: 'growly:c3_ff_rr2.wav' } },
      { midi: 39, paths: { soft: 'growly:eb3_p_rr1.wav', med: 'growly:eb3_f_rr1.wav', altMed: 'growly:eb3_f_rr2.wav', hard: 'growly:eb3_ff_rr1.wav', altHard: 'growly:eb3_ff_rr2.wav' } },
      { midi: 42, paths: { soft: 'growly:gb3_p_rr1.wav', med: 'growly:gb3_f_rr1.wav', altMed: 'growly:gb3_f_rr2.wav', hard: 'growly:gb3_ff_rr1.wav', altHard: 'growly:gb3_ff_rr2.wav' } },
      { midi: 45, paths: { soft: 'growly:a3_p_rr1.wav', med: 'growly:a3_f_rr1.wav', altMed: 'growly:a3_f_rr2.wav', hard: 'growly:a3_ff_rr1.wav', altHard: 'growly:a3_ff_rr2.wav' } },
      { midi: 48, paths: { soft: 'growly:c4_p_rr1.wav', med: 'growly:c4_f_rr1.wav', altMed: 'growly:c4_f_rr2.wav', hard: 'growly:c4_ff_rr1.wav', altHard: 'growly:c4_ff_rr2.wav' } },
      { midi: 51, paths: { soft: 'growly:eb4_p_rr1.wav', med: 'growly:eb4_f_rr1.wav', altMed: 'growly:eb4_f_rr2.wav', hard: 'growly:eb4_ff_rr1.wav', altHard: 'growly:eb4_ff_rr2.wav' } },
    ],
  },

  // 2. 1958 Otto Rubner Acoustic Double Bass Pizzicato (D. Smolken, CC0) — 3 velocity layers (p/m/f) + round-robin a/b
  double_bass: {
    id: 'double_bass',
    label: 'Contrabbasso 1958',
    source: 'D. Smolken CC0 · 3-Vel RR',
    category: 'bass',
    gainTrim: 1.24,
    releaseSec: 0.145,
    dynamicFilterHz: [820, 3200],
    flavor: 'double_bass',
    monophonic: true,
    zones: [
      { midi: 24, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_fb' } },
      { midi: 27, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_fb' } },
      { midi: 31, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_fb' } },
      { midi: 34, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_fb' } },
      { midi: 38, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_fb' } },
      { midi: 41, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_fb' } },
      { midi: 45, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_fb' } },
      { midi: 48, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_fb' } },
      { midi: 52, paths: { soft: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_pa', med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_ma', altMed: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_mb', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_fa', altHard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_fb' } },
    ],
  },

  // 3. Rickenbacker 4001 Picked Bass (Project16 CC0) — punchy pick attack with round-robin _1/_2/_3
  rickenbacker_pick: {
    id: 'rickenbacker_pick',
    label: 'Rickenbacker 4001 Pick',
    source: 'Project16 CC0 · RR',
    category: 'bass',
    gainTrim: 1.08,
    releaseSec: 0.08,
    dynamicFilterHz: [1200, 5200],
    flavor: 'rickenbacker_pick',
    monophonic: true,
    zones: [
      { midi: 28, paths: { med: 'rickpick:Picked1#E1_1.wav', altMed: 'rickpick:Picked1#E1_2.wav', hard: 'rickpick:Picked1#E1_3.wav' } },
      { midi: 31, paths: { med: 'rickpick:Picked1#G1_1.wav', altMed: 'rickpick:Picked1#G1_2.wav', hard: 'rickpick:Picked1#G1_3.wav' } },
      { midi: 33, paths: { med: 'rickpick:Picked1#A1_1.wav', altMed: 'rickpick:Picked1#A1_2.wav', hard: 'rickpick:Picked1#A1_3.wav' } },
      { midi: 36, paths: { med: 'rickpick:Picked1#C2_1.wav', altMed: 'rickpick:Picked1#C2_2.wav', hard: 'rickpick:Picked1#C2_3.wav' } },
      { midi: 38, paths: { med: 'rickpick:Picked1#D2_1.wav', altMed: 'rickpick:Picked1#D2_2.wav', hard: 'rickpick:Picked1#D2_3.wav' } },
      { midi: 40, paths: { med: 'rickpick:Picked1#E2_1.wav', altMed: 'rickpick:Picked1#E2_2.wav', hard: 'rickpick:Picked1#E2_3.wav' } },
      { midi: 43, paths: { med: 'rickpick:Picked1#G2_1.wav', altMed: 'rickpick:Picked1#G2_2.wav', hard: 'rickpick:Picked1#G2_3.wav' } },
      { midi: 45, paths: { med: 'rickpick:Picked1#A2_1.wav', altMed: 'rickpick:Picked1#A2_2.wav', hard: 'rickpick:Picked1#A2_3.wav' } },
      { midi: 48, paths: { med: 'rickpick:Picked1#C3_1.wav', altMed: 'rickpick:Picked1#C3_2.wav', hard: 'rickpick:Picked1#C3_3.wav' } },
      { midi: 52, paths: { med: 'rickpick:Picked1#E3_1.wav', altMed: 'rickpick:Picked1#E3_2.wav', hard: 'rickpick:Picked1#E3_3.wav' } },
    ],
  },

  // 4. Rickenbacker 4001 Slap Bass (Project16 CC0) — crisp funky thumb/pop attack + round-robin
  slap_bass: {
    id: 'slap_bass',
    label: 'Rickenbacker Slap Funk',
    source: 'Project16 CC0 · Slap RR',
    category: 'bass',
    gainTrim: 1.06,
    releaseSec: 0.075,
    dynamicFilterHz: [1450, 6800],
    flavor: 'slap_bass',
    monophonic: true,
    zones: [
      { midi: 28, paths: { med: 'rickslap:Slap1#Long-E1_1.wav', altMed: 'rickslap:Slap1#Long-E1_2.wav', hard: 'rickslap:Slap1#Long-E1_3.wav' } },
      { midi: 31, paths: { med: 'rickslap:Slap1#Long-G1_1.wav', altMed: 'rickslap:Slap1#Long-G1_2.wav', hard: 'rickslap:Slap1#Long-G1_3.wav' } },
      { midi: 33, paths: { med: 'rickslap:Slap1#Long-A1_1.wav', altMed: 'rickslap:Slap1#Long-A1_2.wav', hard: 'rickslap:Slap1#Long-A1_3.wav' } },
      { midi: 36, paths: { med: 'rickslap:Slap1#Long-C2_1.wav', altMed: 'rickslap:Slap1#Long-C2_2.wav', hard: 'rickslap:Slap1#Long-C2_3.wav' } },
      { midi: 38, paths: { med: 'rickslap:Slap1#Long-D2_1.wav', altMed: 'rickslap:Slap1#Long-D2_2.wav', hard: 'rickslap:Slap1#Long-D2_3.wav' } },
      { midi: 40, paths: { med: 'rickslap:Slap1#Long-E2_1.wav', altMed: 'rickslap:Slap1#Long-E2_2.wav', hard: 'rickslap:Slap1#Long-E2_3.wav' } },
      { midi: 43, paths: { med: 'rickslap:Slap1#Long-G2_1.wav', altMed: 'rickslap:Slap1#Long-G2_2.wav', hard: 'rickslap:Slap1#Long-G2_3.wav' } },
      { midi: 45, paths: { med: 'rickslap:Slap1#Long-A2_1.wav', altMed: 'rickslap:Slap1#Long-A2_2.wav', hard: 'rickslap:Slap1#Long-A2_3.wav' } },
      { midi: 48, paths: { med: 'rickslap:Slap1#Long-C3_1.wav', altMed: 'rickslap:Slap1#Long-C3_2.wav', hard: 'rickslap:Slap1#Long-C3_3.wav' } },
      { midi: 52, paths: { med: 'rickslap:Slap1#Long-E3_1.wav', altMed: 'rickslap:Slap1#Long-E3_2.wav', hard: 'rickslap:Slap1#Long-E3_3.wav' } },
    ],
  },

  // 5. Warm Dub / Precision Bass (Karoryfer pp/p soft fingered layers + warm vintage cab)
  fretless_warm: {
    id: 'fretless_warm',
    label: 'Warm Dub / Precision',
    source: 'Karoryfer Soft Cab · RR',
    category: 'bass',
    gainTrim: 1.18,
    releaseSec: 0.12,
    dynamicFilterHz: [620, 1750],
    flavor: 'fretless_warm',
    monophonic: true,
    zones: [
      { midi: 25, paths: { soft: 'growly:db2_pp_rr1.wav', med: 'growly:db2_p_rr1.wav', altMed: 'growly:db2_p_rr2.wav' } },
      { midi: 28, paths: { soft: 'growly:e2_pp_rr1.wav', med: 'growly:e2_p_rr1.wav', altMed: 'growly:e2_p_rr2.wav' } },
      { midi: 30, paths: { soft: 'growly:gb2_pp_rr1.wav', med: 'growly:gb2_p_rr1.wav', altMed: 'growly:gb2_p_rr2.wav' } },
      { midi: 33, paths: { soft: 'growly:a2_pp_rr1.wav', med: 'growly:a2_p_rr1.wav', altMed: 'growly:a2_p_rr2.wav' } },
      { midi: 36, paths: { soft: 'growly:c3_pp_rr1.wav', med: 'growly:c3_p_rr1.wav', altMed: 'growly:c3_p_rr2.wav' } },
      { midi: 39, paths: { soft: 'growly:eb3_pp_rr1.wav', med: 'growly:eb3_p_rr1.wav', altMed: 'growly:eb3_p_rr2.wav' } },
      { midi: 42, paths: { soft: 'growly:gb3_pp_rr1.wav', med: 'growly:gb3_p_rr1.wav', altMed: 'growly:gb3_p_rr2.wav' } },
      { midi: 45, paths: { soft: 'growly:a3_pp_rr1.wav', med: 'growly:a3_p_rr1.wav', altMed: 'growly:a3_p_rr2.wav' } },
      { midi: 48, paths: { soft: 'growly:c4_pp_rr1.wav', med: 'growly:c4_p_rr1.wav', altMed: 'growly:c4_p_rr2.wav' } },
      { midi: 51, paths: { soft: 'growly:eb4_pp_rr1.wav', med: 'growly:eb4_p_rr1.wav', altMed: 'growly:eb4_p_rr2.wav' } },
    ],
  },

  // 6. Analog Moog-style Sub Synth Bass (zero-download physical synth)
  synth_sub: {
    id: 'synth_sub',
    label: 'Analog Moog Sub',
    source: 'DSP Ladder Engine',
    category: 'bass',
    gainTrim: 0.96,
    releaseSec: 0.09,
    dynamicFilterHz: [420, 2600],
    flavor: 'synth_sub',
    monophonic: true,
    zones: [],
  },

  // 7. 1977 Fender Rhodes Mk I Stage 73 Stereo (jRhodes3d) — 3 velocity layers + subtle stereo tremolo
  rhodes_73: {
    id: 'rhodes_73',
    label: "Fender Rhodes '77",
    source: 'jRhodes3d Stereo · 3-Vel',
    category: 'chord',
    gainTrim: 1.0,
    releaseSec: 0.2,
    dynamicFilterHz: [1800, 11000],
    flavor: 'rhodes',
    monophonic: false,
    zones: [
      { midi: 35, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_035__B1_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_035__B1_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_035__B1_4-ST' } },
      { midi: 40, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_040__E2_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_040__E2_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_040__E2_4-ST' } },
      { midi: 45, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_045__A2_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_045__A2_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_045__A2_4-ST' } },
      { midi: 50, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_050__D3_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_050__D3_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_050__D3_4-ST' } },
      { midi: 55, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_055__G3_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_055__G3_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_055__G3_4-ST' } },
      { midi: 59, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_059__B3_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_059__B3_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_059__B3_4-ST' } },
      { midi: 62, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_062__D4_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_062__D4_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_062__D4_4-ST' } },
      { midi: 65, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_065__F4_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_065__F4_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_065__F4_4-ST' } },
      { midi: 71, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_071__B4_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_071__B4_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_071__B4_4-ST' } },
      { midi: 76, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_076__E5_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_076__E5_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_076__E5_4-ST' } },
      { midi: 81, paths: { soft: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_081__A5_2-ST', med: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_081__A5_3-ST', hard: 'smpl:sfzinstruments-jlearman-jrhodes3d/jRhodes3d-st/A_081__A5_4-ST' } },
    ],
  },

  // 8. Yamaha C5 Salamander Concert Grand Piano (CC-BY 3.0) — 3 true velocity layers (v4 PP / v10 MF / v15 FF) across every minor 3rd!
  grand_piano: {
    id: 'grand_piano',
    label: 'Yamaha C5 Concert Grand',
    source: 'Salamander · PP/MF/FF',
    category: 'chord',
    gainTrim: 1.04,
    releaseSec: 0.28,
    dynamicFilterHz: [1800, 14000],
    flavor: 'grand_piano',
    monophonic: false,
    zones: [
      { midi: 36, paths: { soft: 'salamander:C2v4.mp3', med: 'salamander:C2v10.mp3', hard: 'salamander:C2v15.mp3' } },
      { midi: 39, paths: { soft: 'salamander:Ds2v4.mp3', med: 'salamander:Ds2v10.mp3', hard: 'salamander:Ds2v15.mp3' } },
      { midi: 42, paths: { soft: 'salamander:Fs2v4.mp3', med: 'salamander:Fs2v10.mp3', hard: 'salamander:Fs2v15.mp3' } },
      { midi: 45, paths: { soft: 'salamander:A2v4.mp3', med: 'salamander:A2v10.mp3', hard: 'salamander:A2v15.mp3' } },
      { midi: 48, paths: { soft: 'salamander:C3v4.mp3', med: 'salamander:C3v10.mp3', hard: 'salamander:C3v15.mp3' } },
      { midi: 51, paths: { soft: 'salamander:Ds3v4.mp3', med: 'salamander:Ds3v10.mp3', hard: 'salamander:Ds3v15.mp3' } },
      { midi: 54, paths: { soft: 'salamander:Fs3v4.mp3', med: 'salamander:Fs3v10.mp3', hard: 'salamander:Fs3v15.mp3' } },
      { midi: 57, paths: { soft: 'salamander:A3v4.mp3', med: 'salamander:A3v10.mp3', hard: 'salamander:A3v15.mp3' } },
      { midi: 60, paths: { soft: 'salamander:C4v4.mp3', med: 'salamander:C4v10.mp3', hard: 'salamander:C4v15.mp3' } },
      { midi: 63, paths: { soft: 'salamander:Ds4v4.mp3', med: 'salamander:Ds4v10.mp3', hard: 'salamander:Ds4v15.mp3' } },
      { midi: 66, paths: { soft: 'salamander:Fs4v4.mp3', med: 'salamander:Fs4v10.mp3', hard: 'salamander:Fs4v15.mp3' } },
      { midi: 69, paths: { soft: 'salamander:A4v4.mp3', med: 'salamander:A4v10.mp3', hard: 'salamander:A4v15.mp3' } },
      { midi: 72, paths: { soft: 'salamander:C5v4.mp3', med: 'salamander:C5v10.mp3', hard: 'salamander:C5v15.mp3' } },
      { midi: 75, paths: { soft: 'salamander:Ds5v4.mp3', med: 'salamander:Ds5v10.mp3', hard: 'salamander:Ds5v15.mp3' } },
      { midi: 78, paths: { soft: 'salamander:Fs5v4.mp3', med: 'salamander:Fs5v10.mp3', hard: 'salamander:Fs5v15.mp3' } },
      { midi: 81, paths: { soft: 'salamander:A5v4.mp3', med: 'salamander:A5v10.mp3', hard: 'salamander:A5v15.mp3' } },
    ],
  },

  // 9. Yamaha Studio Upright Piano (VCSL CC0) — warm intimate studio vertical with 3 velocities + round-robin!
  upright_piano: {
    id: 'upright_piano',
    label: 'Yamaha Upright Piano',
    source: 'VCSL CC0 · 3-Vel RR',
    category: 'chord',
    gainTrim: 1.02,
    releaseSec: 0.22,
    dynamicFilterHz: [1450, 9500],
    flavor: 'upright_piano',
    monophonic: false,
    zones: [
      { midi: 36, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C2_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C2_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C2_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C2_vl3_rr1' } },
      { midi: 43, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G2_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G2_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G2_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G2_vl3_rr1' } },
      { midi: 48, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C3_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C3_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C3_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C3_vl3_rr1' } },
      { midi: 55, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G3_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G3_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G3_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G3_vl3_rr1' } },
      { midi: 60, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C4_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C4_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C4_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C4_vl3_rr1' } },
      { midi: 67, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G4_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G4_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G4_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G4_vl3_rr1' } },
      { midi: 72, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C5_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C5_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C5_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_C5_vl3_rr1' } },
      { midi: 79, paths: { soft: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G5_vl1_rr1', med: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G5_vl2_rr1', altMed: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G5_vl2_rr2', hard: 'smpl:sgossner-vcsl/Chordophones/Zithers/Upright Piano, Yamaha/Sustains/Upright1_Sus_G5_vl3_rr1' } },
    ],
  },

  // 10. Wurlitzer EP200 (Greg Sullivan)
  wurlitzer: {
    id: 'wurlitzer',
    label: 'Wurlitzer EP200',
    source: 'G. Sullivan EP · Reed',
    category: 'chord',
    gainTrim: 0.98,
    releaseSec: 0.14,
    dynamicFilterHz: [1650, 9200],
    flavor: 'wurlitzer',
    monophonic: false,
    zones: [
      { midi: 40, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/e2mp' } },
      { midi: 45, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/a2mp' } },
      { midi: 48, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/c2f', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/c2ff' } },
      { midi: 51, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/eb3mp' } },
      { midi: 56, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/ab3mp', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/ab3f' } },
      { midi: 61, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/db4mp', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/db4f' } },
      { midi: 66, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/gb4mp' } },
      { midi: 71, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/b4mp' } },
      { midi: 73, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/db5mp', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/db5f' } },
      { midi: 79, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/g5mp', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/wurlitzer-ep200/samples/g5f' } },
    ],
  },

  // 11. Hohner Pianet T '78 (Greg Sullivan CC0) — vintage soul/reggae/funk electro-mechanical EP
  pianet_t: {
    id: 'pianet_t',
    label: "Hohner Pianet T '78",
    source: 'G. Sullivan CC0 · 2-Vel',
    category: 'chord',
    gainTrim: 0.96,
    releaseSec: 0.16,
    dynamicFilterHz: [1500, 8800],
    flavor: 'pianet_t',
    monophonic: false,
    zones: [
      { midi: 41, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/41_F2_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/41_F2_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/41_F2_FF' } },
      { midi: 45, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/45_A2_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/45_A2_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/45_A2_FF' } },
      { midi: 49, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/49_C#3_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/49_C#3_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/49_C#3_FF' } },
      { midi: 57, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/57_A3_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/57_A3_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/57_A3_FF' } },
      { midi: 61, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/61_C#4_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/61_C#4_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/61_C#4_FF' } },
      { midi: 65, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/65_F4_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/65_F4_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/65_F4_FF' } },
      { midi: 69, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/69_A4_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/69_A4_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/69_A4_FF' } },
      { midi: 73, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/73_C#5_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/73_C#5_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/73_C#5_FF' } },
      { midi: 77, paths: { soft: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/77_F5_P', med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/77_F5_P', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/planet-t/samples/77_F5_FF' } },
    ],
  },

  // 12. Yamaha CP80 Electric Grand (Greg Sullivan)
  cp80: {
    id: 'cp80',
    label: 'Yamaha CP80',
    source: 'G. Sullivan EP · 2-Vel',
    category: 'chord',
    gainTrim: 0.94,
    releaseSec: 0.19,
    dynamicFilterHz: [1850, 11500],
    flavor: 'cp80',
    monophonic: false,
    zones: [
      { midi: 35, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/035-B1-F', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/035-B1-FF' } },
      { midi: 42, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/042-F#2-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/042-F#2-F' } },
      { midi: 46, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/046-A#2-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/046-A#2-F' } },
      { midi: 50, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/050-D3-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/050-D3-F' } },
      { midi: 53, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/053-F3-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/053-F3-F' } },
      { midi: 57, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/057-A3-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/057-A3-FF' } },
      { midi: 60, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/060-C4-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/060-C4-F' } },
      { midi: 63, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/063-D#4-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/063-D#4-F' } },
      { midi: 68, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/068-G#4-MP', hard: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/068-G#4-F' } },
      { midi: 72, paths: { med: 'smpl:sfzinstruments-greg-sullivan-e-pianos/cp80/samples/072-C5-F' } },
    ],
  },

  // 13. Ovation Acoustic Steel-String Guitar (S. Christian Collins CC0) — real acoustic strumming & arpeggios
  acoustic_guitar: {
    id: 'acoustic_guitar',
    label: 'Ovation Acustica',
    source: 'Ovation CC0 · Steel',
    category: 'guitar',
    gainTrim: 0.96,
    releaseSec: 0.24,
    dynamicFilterHz: [1900, 11800],
    flavor: 'acoustic_guitar',
    monophonic: false,
    zones: [
      { midi: 52, paths: { med: 'ovation:oe1.wav' } },
      { midi: 55, paths: { med: 'ovation:oe4.wav' } },
      { midi: 57, paths: { med: 'ovation:oa1.wav' } },
      { midi: 60, paths: { med: 'ovation:oa4.wav' } },
      { midi: 62, paths: { med: 'ovation:od1.wav' } },
      { midi: 65, paths: { med: 'ovation:od4.wav' } },
      { midi: 67, paths: { med: 'ovation:og1.wav' } },
      { midi: 70, paths: { med: 'ovation:og4.wav' } },
      { midi: 72, paths: { med: 'ovation:ob2.wav' } },
      { midi: 76, paths: { med: 'ovation:ohe1.wav' } },
    ],
  },

  // 14. Clean Electric Funk Guitar (DamiensFunkyGuitar, WAV)
  funk_guitar: {
    id: 'funk_guitar',
    label: 'Strat Clean / Funk',
    source: 'Damiens Guitar · 2-Vel',
    category: 'guitar',
    gainTrim: 0.92,
    releaseSec: 0.085,
    dynamicFilterHz: [1750, 10400],
    flavor: 'funk_guitar',
    monophonic: false,
    zones: [
      { midi: 40, paths: { soft: 'funkgtr:E2p.wav', med: 'funkgtr:E2p.wav', hard: 'funkgtr:E2f.wav' } },
      { midi: 43, paths: { soft: 'funkgtr:G2p.wav', med: 'funkgtr:G2p.wav', hard: 'funkgtr:G2f.wav' } },
      { midi: 46, paths: { soft: 'funkgtr:A#2p.wav', med: 'funkgtr:A#2p.wav', hard: 'funkgtr:A#2f.wav' } },
      { midi: 49, paths: { soft: 'funkgtr:C#3p.wav', med: 'funkgtr:C#3p.wav', hard: 'funkgtr:C#3f.wav' } },
      { midi: 52, paths: { soft: 'funkgtr:E3p.wav', med: 'funkgtr:E3p.wav', hard: 'funkgtr:E3f.wav' } },
      { midi: 55, paths: { soft: 'funkgtr:G3p.wav', med: 'funkgtr:G3p.wav', hard: 'funkgtr:G3f.wav' } },
      { midi: 58, paths: { soft: 'funkgtr:A#3p.wav', med: 'funkgtr:A#3p.wav', hard: 'funkgtr:A#3f.wav' } },
      { midi: 61, paths: { soft: 'funkgtr:C#4p.wav', med: 'funkgtr:C#4p.wav', hard: 'funkgtr:C#4f.wav' } },
      { midi: 64, paths: { soft: 'funkgtr:E4p.wav', med: 'funkgtr:E4p.wav', hard: 'funkgtr:E4f.wav' } },
      { midi: 67, paths: { soft: 'funkgtr:G4p.wav', med: 'funkgtr:G4p.wav', hard: 'funkgtr:G4f.wav' } },
      { midi: 70, paths: { soft: 'funkgtr:A#4p.wav', med: 'funkgtr:A#4p.wav', hard: 'funkgtr:A#4f.wav' } },
    ],
  },

  // 14b. Real Archtop Jazz Hollowbody Electric (Karoryfer Shinyguitar CC0) — 3 velocity tiers (vl1/vl2/vl4) + RR!
  jazz_guitar: {
    id: 'jazz_guitar',
    label: 'Archtop Jazz Hollow',
    source: 'Shinyguitar CC0 · 3-Vel RR',
    category: 'guitar',
    gainTrim: 1.06,
    releaseSec: 0.24,
    dynamicFilterHz: [1350, 5600],
    flavor: 'jazz_guitar',
    monophonic: false,
    zones: [
      { midi: 40, paths: { soft: 'shinyelec:e2_vl1_rr1_2.wav', med: 'shinyelec:e2_vl2_rr1_2.wav', altMed: 'shinyelec:e2_vl2_rr2_2.wav', hard: 'shinyelec:e2_vl4_rr1_2.wav', altHard: 'shinyelec:e2_vl4_rr2_2.wav' } },
      { midi: 42, paths: { soft: 'shinyelec:gb2_vl1_rr1_2.wav', med: 'shinyelec:gb2_vl2_rr1_2.wav', altMed: 'shinyelec:gb2_vl2_rr2_2.wav', hard: 'shinyelec:gb2_vl4_rr1_2.wav', altHard: 'shinyelec:gb2_vl4_rr2_2.wav' } },
      { midi: 45, paths: { soft: 'shinyelec:a2_vl1_rr1_2.wav', med: 'shinyelec:a2_vl2_rr1_2.wav', altMed: 'shinyelec:a2_vl2_rr2_2.wav', hard: 'shinyelec:a2_vl4_rr1_2.wav', altHard: 'shinyelec:a2_vl4_rr2_2.wav' } },
      { midi: 48, paths: { soft: 'shinyelec:c3_vl1_rr1_2.wav', med: 'shinyelec:c3_vl2_rr1_2.wav', altMed: 'shinyelec:c3_vl2_rr2_2.wav', hard: 'shinyelec:c3_vl4_rr1_2.wav', altHard: 'shinyelec:c3_vl4_rr2_2.wav' } },
      { midi: 51, paths: { soft: 'shinyelec:eb3_vl1_rr1_2.wav', med: 'shinyelec:eb3_vl2_rr1_2.wav', altMed: 'shinyelec:eb3_vl2_rr2_2.wav', hard: 'shinyelec:eb3_vl4_rr1_2.wav', altHard: 'shinyelec:eb3_vl4_rr2_2.wav' } },
      { midi: 54, paths: { soft: 'shinyelec:gb3_vl1_rr1_2.wav', med: 'shinyelec:gb3_vl2_rr1_2.wav', altMed: 'shinyelec:gb3_vl2_rr2_2.wav', hard: 'shinyelec:gb3_vl4_rr1_2.wav', altHard: 'shinyelec:gb3_vl4_rr2_2.wav' } },
      { midi: 57, paths: { soft: 'shinyelec:a3_vl1_rr1_2.wav', med: 'shinyelec:a3_vl2_rr1_2.wav', altMed: 'shinyelec:a3_vl2_rr2_2.wav', hard: 'shinyelec:a3_vl4_rr1_2.wav', altHard: 'shinyelec:a3_vl4_rr2_2.wav' } },
      { midi: 60, paths: { soft: 'shinyelec:c4_vl1_rr1_2.wav', med: 'shinyelec:c4_vl2_rr1_2.wav', altMed: 'shinyelec:c4_vl2_rr2_2.wav', hard: 'shinyelec:c4_vl4_rr1_2.wav', altHard: 'shinyelec:c4_vl4_rr2_2.wav' } },
      { midi: 63, paths: { soft: 'shinyelec:eb4_vl1_rr1_2.wav', med: 'shinyelec:eb4_vl2_rr1_2.wav', altMed: 'shinyelec:eb4_vl2_rr2_2.wav', hard: 'shinyelec:eb4_vl4_rr1_2.wav', altHard: 'shinyelec:eb4_vl4_rr2_2.wav' } },
      { midi: 66, paths: { soft: 'shinyelec:gb4_vl1_rr1_2.wav', med: 'shinyelec:gb4_vl2_rr1_2.wav', altMed: 'shinyelec:gb4_vl2_rr2_2.wav', hard: 'shinyelec:gb4_vl4_rr1_2.wav', altHard: 'shinyelec:gb4_vl4_rr2_2.wav' } },
      { midi: 69, paths: { soft: 'shinyelec:a4_vl1_rr1_2.wav', med: 'shinyelec:a4_vl2_rr1_2.wav', altMed: 'shinyelec:a4_vl2_rr2_2.wav', hard: 'shinyelec:a4_vl4_rr1_2.wav', altHard: 'shinyelec:a4_vl4_rr2_2.wav' } },
      { midi: 72, paths: { soft: 'shinyelec:c5_vl1_rr1_2.wav', med: 'shinyelec:c5_vl2_rr1_2.wav', altMed: 'shinyelec:c5_vl2_rr2_2.wav', hard: 'shinyelec:c5_vl4_rr1_2.wav', altHard: 'shinyelec:c5_vl4_rr2_2.wav' } },
      { midi: 75, paths: { soft: 'shinyelec:eb5_vl1_rr1_2.wav', med: 'shinyelec:eb5_vl2_rr1_2.wav', altMed: 'shinyelec:eb5_vl2_rr2_2.wav', hard: 'shinyelec:eb5_vl4_rr1_2.wav', altHard: 'shinyelec:eb5_vl4_rr2_2.wav' } },
    ],
  },

  // 14c. Real Miked Acoustic Archtop Guitar (Karoryfer Shinyguitar CC0) — 3 velocity tiers + RR for dynamic strums/Bossa/Ballads!
  archtop_acoustic: {
    id: 'archtop_acoustic',
    label: 'Archtop Acustica 3-Vel',
    source: 'Shinyguitar Mic · 3-Vel RR',
    category: 'guitar',
    gainTrim: 1.08,
    releaseSec: 0.25,
    dynamicFilterHz: [1650, 10800],
    flavor: 'archtop_acoustic',
    monophonic: false,
    zones: [
      { midi: 40, paths: { soft: 'shinyacous:e2_vl1_rr1_1.wav', med: 'shinyacous:e2_vl2_rr1_1.wav', altMed: 'shinyacous:e2_vl2_rr2_1.wav', hard: 'shinyacous:e2_vl4_rr1_1.wav', altHard: 'shinyacous:e2_vl4_rr2_1.wav' } },
      { midi: 42, paths: { soft: 'shinyacous:gb2_vl1_rr1_1.wav', med: 'shinyacous:gb2_vl2_rr1_1.wav', altMed: 'shinyacous:gb2_vl2_rr2_1.wav', hard: 'shinyacous:gb2_vl4_rr1_1.wav', altHard: 'shinyacous:gb2_vl4_rr2_1.wav' } },
      { midi: 45, paths: { soft: 'shinyacous:a2_vl1_rr1_1.wav', med: 'shinyacous:a2_vl2_rr1_1.wav', altMed: 'shinyacous:a2_vl2_rr2_1.wav', hard: 'shinyacous:a2_vl4_rr1_1.wav', altHard: 'shinyacous:a2_vl4_rr2_1.wav' } },
      { midi: 48, paths: { soft: 'shinyacous:c3_vl1_rr1_1.wav', med: 'shinyacous:c3_vl2_rr1_1.wav', altMed: 'shinyacous:c3_vl2_rr2_1.wav', hard: 'shinyacous:c3_vl4_rr1_1.wav', altHard: 'shinyacous:c3_vl4_rr2_1.wav' } },
      { midi: 51, paths: { soft: 'shinyacous:eb3_vl1_rr1_1.wav', med: 'shinyacous:eb3_vl2_rr1_1.wav', altMed: 'shinyacous:eb3_vl2_rr2_1.wav', hard: 'shinyacous:eb3_vl4_rr1_1.wav', altHard: 'shinyacous:eb3_vl4_rr2_1.wav' } },
      { midi: 54, paths: { soft: 'shinyacous:gb3_vl1_rr1_1.wav', med: 'shinyacous:gb3_vl2_rr1_1.wav', altMed: 'shinyacous:gb3_vl2_rr2_1.wav', hard: 'shinyacous:gb3_vl4_rr1_1.wav', altHard: 'shinyacous:gb3_vl4_rr2_1.wav' } },
      { midi: 57, paths: { soft: 'shinyacous:a3_vl1_rr1_1.wav', med: 'shinyacous:a3_vl2_rr1_1.wav', altMed: 'shinyacous:a3_vl2_rr2_1.wav', hard: 'shinyacous:a3_vl4_rr1_1.wav', altHard: 'shinyacous:a3_vl4_rr2_1.wav' } },
      { midi: 60, paths: { soft: 'shinyacous:c4_vl1_rr1_1.wav', med: 'shinyacous:c4_vl2_rr1_1.wav', altMed: 'shinyacous:c4_vl2_rr2_1.wav', hard: 'shinyacous:c4_vl4_rr1_1.wav', altHard: 'shinyacous:c4_vl4_rr2_1.wav' } },
      { midi: 63, paths: { soft: 'shinyacous:eb4_vl1_rr1_1.wav', med: 'shinyacous:eb4_vl2_rr1_1.wav', altMed: 'shinyacous:eb4_vl2_rr2_1.wav', hard: 'shinyacous:eb4_vl4_rr1_1.wav', altHard: 'shinyacous:eb4_vl4_rr2_1.wav' } },
      { midi: 66, paths: { soft: 'shinyacous:gb4_vl1_rr1_1.wav', med: 'shinyacous:gb4_vl2_rr1_1.wav', altMed: 'shinyacous:gb4_vl2_rr2_1.wav', hard: 'shinyacous:gb4_vl4_rr1_1.wav', altHard: 'shinyacous:gb4_vl4_rr2_1.wav' } },
      { midi: 69, paths: { soft: 'shinyacous:a4_vl1_rr1_1.wav', med: 'shinyacous:a4_vl2_rr1_1.wav', altMed: 'shinyacous:a4_vl2_rr2_1.wav', hard: 'shinyacous:a4_vl4_rr1_1.wav', altHard: 'shinyacous:a4_vl4_rr2_1.wav' } },
      { midi: 72, paths: { soft: 'shinyacous:c5_vl1_rr1_1.wav', med: 'shinyacous:c5_vl2_rr1_1.wav', altMed: 'shinyacous:c5_vl2_rr2_1.wav', hard: 'shinyacous:c5_vl4_rr1_1.wav', altHard: 'shinyacous:c5_vl4_rr2_1.wav' } },
      { midi: 75, paths: { soft: 'shinyacous:eb5_vl1_rr1_1.wav', med: 'shinyacous:eb5_vl2_rr1_1.wav', altMed: 'shinyacous:eb5_vl2_rr2_1.wav', hard: 'shinyacous:eb5_vl4_rr1_1.wav', altHard: 'shinyacous:eb5_vl4_rr2_1.wav' } },
    ],
  },

  // 14d. Gretsch Anniversary Hollowbody Electric (Karoryfer Black & Green Guitars) — 3 velocity tiers (p/mf/f) + RR!
  gretsch_hollow: {
    id: 'gretsch_hollow',
    label: 'Gretsch Hollowbody',
    source: 'Gretsch CC0 · 3-Vel RR',
    category: 'guitar',
    gainTrim: 1.0,
    releaseSec: 0.19,
    dynamicFilterHz: [1600, 8600],
    flavor: 'gretsch_hollow',
    monophonic: false,
    zones: [
      { midi: 40, paths: { soft: 'gretsch:twang_e3_p_rr1.wav', med: 'gretsch:twang_e3_mf_rr1.wav', altMed: 'gretsch:twang_e3_mf_rr2.wav', hard: 'gretsch:twang_e3_f_rr1.wav', altHard: 'gretsch:twang_e3_f_rr2.wav' } },
      { midi: 43, paths: { soft: 'gretsch:twang_g3_p_rr1.wav', med: 'gretsch:twang_g3_mf_rr1.wav', altMed: 'gretsch:twang_g3_mf_rr2.wav', hard: 'gretsch:twang_g3_f_rr1.wav', altHard: 'gretsch:twang_g3_f_rr2.wav' } },
      { midi: 45, paths: { soft: 'gretsch:twang_a3_p_rr1.wav', med: 'gretsch:twang_a3_mf_rr1.wav', altMed: 'gretsch:twang_a3_mf_rr2.wav', hard: 'gretsch:twang_a3_f_rr1.wav', altHard: 'gretsch:twang_a3_f_rr2.wav' } },
      { midi: 48, paths: { soft: 'gretsch:twang_c4_p_rr1.wav', med: 'gretsch:twang_c4_mf_rr1.wav', altMed: 'gretsch:twang_c4_mf_rr2.wav', hard: 'gretsch:twang_c4_f_rr1.wav', altHard: 'gretsch:twang_c4_f_rr2.wav' } },
      { midi: 50, paths: { soft: 'gretsch:twang_d4_p_rr1.wav', med: 'gretsch:twang_d4_mf_rr1.wav', altMed: 'gretsch:twang_d4_mf_rr2.wav', hard: 'gretsch:twang_d4_f_rr1.wav', altHard: 'gretsch:twang_d4_f_rr2.wav' } },
      { midi: 52, paths: { soft: 'gretsch:twang_e4_p_rr1.wav', med: 'gretsch:twang_e4_mf_rr1.wav', altMed: 'gretsch:twang_e4_mf_rr2.wav', hard: 'gretsch:twang_e4_f_rr1.wav', altHard: 'gretsch:twang_e4_f_rr2.wav' } },
      { midi: 55, paths: { soft: 'gretsch:twang_g4_p_rr1.wav', med: 'gretsch:twang_g4_mf_rr1.wav', altMed: 'gretsch:twang_g4_mf_rr2.wav', hard: 'gretsch:twang_g4_f_rr1.wav', altHard: 'gretsch:twang_g4_f_rr2.wav' } },
      { midi: 57, paths: { soft: 'gretsch:twang_a4_p_rr1.wav', med: 'gretsch:twang_a4_mf_rr1.wav', altMed: 'gretsch:twang_a4_mf_rr2.wav', hard: 'gretsch:twang_a4_f_rr1.wav', altHard: 'gretsch:twang_a4_f_rr2.wav' } },
      { midi: 60, paths: { soft: 'gretsch:twang_c5_p_rr1.wav', med: 'gretsch:twang_c5_mf_rr1.wav', altMed: 'gretsch:twang_c5_mf_rr2.wav', hard: 'gretsch:twang_c5_f_rr1.wav', altHard: 'gretsch:twang_c5_f_rr2.wav' } },
      { midi: 64, paths: { soft: 'gretsch:twang_e5_p_rr1.wav', med: 'gretsch:twang_e5_mf_rr1.wav', altMed: 'gretsch:twang_e5_mf_rr2.wav', hard: 'gretsch:twang_e5_f_rr1.wav', altHard: 'gretsch:twang_e5_f_rr2.wav' } },
      { midi: 67, paths: { soft: 'gretsch:twang_g5_p_rr1.wav', med: 'gretsch:twang_g5_mf_rr1.wav', altMed: 'gretsch:twang_g5_mf_rr2.wav', hard: 'gretsch:twang_g5_f_rr1.wav', altHard: 'gretsch:twang_g5_f_rr2.wav' } },
      { midi: 69, paths: { soft: 'gretsch:twang_a5_p_rr1.wav', med: 'gretsch:twang_a5_mf_rr1.wav', altMed: 'gretsch:twang_a5_mf_rr2.wav', hard: 'gretsch:twang_a5_f_rr1.wav', altHard: 'gretsch:twang_a5_f_rr2.wav' } },
      { midi: 72, paths: { soft: 'gretsch:twang_c6_p_rr1.wav', med: 'gretsch:twang_c6_mf_rr1.wav', altMed: 'gretsch:twang_c6_mf_rr2.wav', hard: 'gretsch:twang_c6_f_rr1.wav', altHard: 'gretsch:twang_c6_f_rr2.wav' } },
    ],
  },

  // 15. Acoustic Vibraphone (VCSL CC0) — Soft & Hard Mallets velocity layers + warm vibrato
  vibraphone: {
    id: 'vibraphone',
    label: 'Vibrafono Jazz',
    source: 'VCSL CC0 · Soft/Hard',
    category: 'chord',
    gainTrim: 1.04,
    releaseSec: 0.42,
    dynamicFilterHz: [1900, 10800],
    flavor: 'vibraphone',
    monophonic: false,
    zones: [
      { midi: 41, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_F2_v2_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_F2_v2_rr1_Main' } },
      { midi: 45, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_A2_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_A2_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_A2_v3_rr1_Main' } },
      { midi: 48, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_C3_v1_rr2_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_C3_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_C3_v3_rr1_Main' } },
      { midi: 52, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_E3_v1_rr2_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_E3_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_E3_v3_rr1_Main' } },
      { midi: 55, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_G3_v2_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_G3_v2_rr1_Main' } },
      { midi: 59, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_B3_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_B3_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_B3_v3_rr1_Main' } },
      { midi: 62, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_D4_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_D4_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_D4_v3_rr1_Main' } },
      { midi: 65, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_F4_v2_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_F4_v2_rr1_Main' } },
      { midi: 69, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_A4_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_A4_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_A4_v3_rr1_Main' } },
      { midi: 72, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_C5_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_C5_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_C5_v3_rr1_Main' } },
      { midi: 76, paths: { soft: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_E5_v1_rr1_Main', med: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_E5_v2_rr1_Main', hard: 'smpl:sgossner-vcsl/Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/Vibes_hard_E5_v3_rr1_Main' } },
    ],
  },

  // 16. Hammond B3 Tonewheel Organ (Zero-download additive 9-drawbar + key click + rotary modulation DSP)
  hammond_organ: {
    id: 'hammond_organ',
    label: 'Hammond B3 Organ',
    source: 'Tonewheel + Leslie 122',
    category: 'chord',
    gainTrim: 0.82,
    releaseSec: 0.065,
    dynamicFilterHz: [1750, 3650],
    flavor: 'hammond_organ',
    monophonic: false,
    zones: [],
  },

  // 17. Warm Analog Poly Pad (zero-download physical synth pad)
  warm_pad: {
    id: 'warm_pad',
    label: 'Warm Analog Pad',
    source: 'DSP Poly Chorus',
    category: 'chord',
    gainTrim: 0.74,
    releaseSec: 0.38,
    dynamicFilterHz: [900, 4200],
    flavor: 'warm_pad',
    monophonic: false,
    zones: [],
  },
};

export const BASS_INSTRUMENT_OPTIONS: Array<{
  id: BassInstrumentId;
  label: string;
  desc: string;
}> = [
  { id: 'jazz_bass', label: 'Squier Jazz Bass', desc: 'Elettrico 3-vel + round-robin · Karoryfer CC0' },
  { id: 'double_bass', label: 'Contrabbasso 1958', desc: 'Pizzicato acustico 3-vel RR · Smolken CC0' },
  { id: 'rickenbacker_pick', label: 'Rickenbacker 4001 Pick', desc: 'Plettro rock/pop reale RR · Project16 CC0' },
  { id: 'slap_bass', label: 'Rickenbacker Slap Funk', desc: 'Slap & pop funk reale RR · Project16 CC0' },
  { id: 'fretless_warm', label: 'Warm Dub / Precision', desc: 'Finger morbido pp/p & cabinet caldo' },
  { id: 'synth_sub', label: 'Analog Moog Sub', desc: 'Sub analogico ladder filtrato (DSP)' },
];

export const CHORD_INSTRUMENT_OPTIONS: Array<{
  id: ChordInstrumentId;
  label: string;
  desc: string;
}> = [
  { id: 'rhodes_73', label: "Fender Rhodes '77", desc: 'Mark I Stage 73 stereo · jRhodes3d' },
  { id: 'grand_piano', label: 'Yamaha C5 Concert Grand', desc: 'Coda da concerto 3-vel PP/MF/FF · Salamander' },
  { id: 'upright_piano', label: 'Yamaha Upright Piano', desc: 'Verticale da studio 3-vel RR · VCSL CC0' },
  { id: 'wurlitzer', label: 'Wurlitzer EP200', desc: 'Vintage reed piano · G. Sullivan' },
  { id: 'pianet_t', label: "Hohner Pianet T '78", desc: 'EP elettromeccanico vintage · G. Sullivan' },
  { id: 'cp80', label: 'Yamaha CP80', desc: 'Electric Grand anni 80 · G. Sullivan' },
  { id: 'vibraphone', label: 'Vibrafono Jazz', desc: 'Battenti morbidi/duri reali · VCSL CC0' },
  { id: 'hammond_organ', label: 'Hammond B3 Organ', desc: 'Organo tonewheel + rotary stereo (DSP)' },
  { id: 'warm_pad', label: 'Warm Analog Pad', desc: 'Tappeto polifonico stereo caldo (DSP)' },
];

export const GUITAR_INSTRUMENT_OPTIONS: Array<{
  id: GuitarInstrumentId;
  label: string;
  desc: string;
}> = [
  { id: 'jazz_guitar', label: 'Archtop Jazz Hollow', desc: 'Hollowbody reale 3-vel RR · Shinyguitar CC0' },
  { id: 'gretsch_hollow', label: 'Gretsch Hollowbody', desc: 'Gretsch Anniversary 3-vel RR · Blues/Rock/Soul' },
  { id: 'funk_guitar', label: 'Strat Clean / Funk', desc: 'Chitarra elettrica clean/funk · WAV 2-vel' },
  { id: 'archtop_acoustic', label: 'Archtop Acustica 3-Vel', desc: 'Acustica microfonata 3-vel RR · Shinyguitar CC0' },
  { id: 'acoustic_guitar', label: 'Ovation Acustica', desc: 'Chitarra acustica steel brillante · CC0' },
];
