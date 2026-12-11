import { BassInstrumentId, ChordInstrumentId } from '../types/audio';

export type BandInstrumentId = BassInstrumentId | ChordInstrumentId;

export type VelocityTier = 'soft' | 'med' | 'hard';

export interface SampleZoneSpec {
  /** Concert MIDI pitch of the recorded sample (e.g. 28 = E1, 60 = C4) */
  midi: number;
  /** Paths for velocity tiers: med is required, soft/hard optional */
  paths: {
    soft?: string;
    med: string;
    hard?: string;
  };
}

export interface BandInstrumentManifest {
  id: BandInstrumentId;
  label: string;
  source: string;
  category: 'bass' | 'chord';
  /** Gain trim so all instruments sit cleanly together in the mix */
  gainTrim: number;
  /** Default amp release in seconds */
  releaseSec: number;
  /** Optional tone flavor applied when scheduling or decoding */
  flavor:
    | 'jazz_bass'
    | 'double_bass'
    | 'fretless_warm'
    | 'synth_sub'
    | 'rhodes'
    | 'grand_piano'
    | 'wurlitzer'
    | 'cp80'
    | 'funk_guitar'
    | 'warm_pad';
  /** Monophonic legato (bass) vs polyphonic (chords) */
  monophonic: boolean;
  /** Empty for DSP-synthesized instruments like synth_sub / warm_pad */
  zones: SampleZoneSpec[];
}

const GROWLY_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/karoryfer.growlybass@master/sustain/';
const GROWLY_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/karoryfer.growlybass/master/sustain/';

const FUNKY_GTR_CDN =
  'https://cdn.jsdelivr.net/gh/sfzinstruments/DamiensFunkyGuitar@master/samples/';
const FUNKY_GTR_RAW =
  'https://raw.githubusercontent.com/sfzinstruments/DamiensFunkyGuitar/master/samples/';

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
    const file = specPath.slice('growly:'.length);
    return [`${GROWLY_CDN}${file}`, `${GROWLY_RAW}${file}`];
  }
  if (specPath.startsWith('funkgtr:')) {
    const file = encodeURIComponent(specPath.slice('funkgtr:'.length));
    return [`${FUNKY_GTR_CDN}${file}`, `${FUNKY_GTR_RAW}${file}`];
  }
  if (specPath.startsWith('smpl:')) {
    const rel = specPath.slice('smpl:'.length);
    const encodedOgg = encodePathSegments(`${rel}.ogg`);
    const encodedM4a = encodePathSegments(`${rel}.m4a`);
    // Try primary Pages CDN (.ogg), then jsDelivr (.ogg), then Pages (.m4a for Safari)
    return [
      `${SMPL_PAGES}${encodedOgg}`,
      `${SMPL_CDN}${encodedOgg.replace('/', '@main/')}`,
      `${SMPL_PAGES}${encodedM4a}`,
    ];
  }
  return [specPath];
}

export const BAND_INSTRUMENT_MANIFESTS: Record<BandInstrumentId, BandInstrumentManifest> = {
  // 1. Squier Jazz Bass (Karoryfer Growlybass, CC0)
  // Note: Karoryfer named low E string e2 (written pitch), concert pitch is E1 (MIDI 28).
  jazz_bass: {
    id: 'jazz_bass',
    label: 'Squier Jazz Bass',
    source: 'Karoryfer CC0',
    category: 'bass',
    gainTrim: 1.12,
    releaseSec: 0.085,
    flavor: 'jazz_bass',
    monophonic: true,
    zones: [
      { midi: 25, paths: { soft: 'growly:db2_p_rr1.wav', med: 'growly:db2_f_rr1.wav', hard: 'growly:db2_ff_rr1.wav' } },
      { midi: 28, paths: { soft: 'growly:e2_p_rr1.wav', med: 'growly:e2_f_rr1.wav', hard: 'growly:e2_ff_rr1.wav' } },
      { midi: 30, paths: { soft: 'growly:gb2_p_rr1.wav', med: 'growly:gb2_f_rr1.wav', hard: 'growly:gb2_ff_rr1.wav' } },
      { midi: 33, paths: { soft: 'growly:a2_p_rr1.wav', med: 'growly:a2_f_rr1.wav', hard: 'growly:a2_ff_rr1.wav' } },
      { midi: 36, paths: { soft: 'growly:c3_p_rr1.wav', med: 'growly:c3_f_rr1.wav', hard: 'growly:c3_ff_rr1.wav' } },
      { midi: 39, paths: { soft: 'growly:eb3_p_rr1.wav', med: 'growly:eb3_f_rr1.wav', hard: 'growly:eb3_ff_rr1.wav' } },
      { midi: 42, paths: { soft: 'growly:gb3_p_rr1.wav', med: 'growly:gb3_f_rr1.wav', hard: 'growly:gb3_ff_rr1.wav' } },
      { midi: 45, paths: { soft: 'growly:a3_p_rr1.wav', med: 'growly:a3_f_rr1.wav', hard: 'growly:a3_ff_rr1.wav' } },
      { midi: 48, paths: { soft: 'growly:c4_p_rr1.wav', med: 'growly:c4_f_rr1.wav', hard: 'growly:c4_ff_rr1.wav' } },
      { midi: 51, paths: { soft: 'growly:eb4_p_rr1.wav', med: 'growly:eb4_f_rr1.wav', hard: 'growly:eb4_ff_rr1.wav' } },
    ],
  },

  // 2. 1958 Otto Rubner Acoustic Double Bass Pizzicato (D. Smolken, CC0)
  double_bass: {
    id: 'double_bass',
    label: 'Contrabbasso 1958',
    source: 'D. Smolken CC0',
    category: 'bass',
    gainTrim: 1.18,
    releaseSec: 0.14,
    flavor: 'double_bass',
    monophonic: true,
    zones: [
      { midi: 24, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c1_fa' } },
      { midi: 27, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_eb1_fa' } },
      { midi: 31, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_g1_fa' } },
      { midi: 34, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_bb1_fa' } },
      { midi: 38, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_d2_fa' } },
      { midi: 41, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_f2_fa' } },
      { midi: 45, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_a2_fa' } },
      { midi: 48, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_c3_fa' } },
      { midi: 52, paths: { med: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_ma', hard: 'smpl:sfzinstruments-dsmolken-double-bass/pizz/pizz_e3_fa' } },
    ],
  },

  // 3. Warm Dub / Fretless-style Bass (uses Karoryfer soft fingered layer + warm cabinet LP)
  fretless_warm: {
    id: 'fretless_warm',
    label: 'Warm Dub / Precision',
    source: 'Karoryfer Soft Cab',
    category: 'bass',
    gainTrim: 1.15,
    releaseSec: 0.11,
    flavor: 'fretless_warm',
    monophonic: true,
    zones: [
      { midi: 25, paths: { med: 'growly:db2_p_rr1.wav' } },
      { midi: 28, paths: { med: 'growly:e2_p_rr1.wav' } },
      { midi: 30, paths: { med: 'growly:gb2_p_rr1.wav' } },
      { midi: 33, paths: { med: 'growly:a2_p_rr1.wav' } },
      { midi: 36, paths: { med: 'growly:c3_p_rr1.wav' } },
      { midi: 39, paths: { med: 'growly:eb3_p_rr1.wav' } },
      { midi: 42, paths: { med: 'growly:gb3_p_rr1.wav' } },
      { midi: 45, paths: { med: 'growly:a3_p_rr1.wav' } },
      { midi: 48, paths: { med: 'growly:c4_p_rr1.wav' } },
      { midi: 51, paths: { med: 'growly:eb4_p_rr1.wav' } },
    ],
  },

  // 4. Analog Moog-style Sub Synth Bass (zero-download physical synth)
  synth_sub: {
    id: 'synth_sub',
    label: 'Analog Sub Synth',
    source: 'DSP Engine',
    category: 'bass',
    gainTrim: 0.92,
    releaseSec: 0.08,
    flavor: 'synth_sub',
    monophonic: true,
    zones: [],
  },

  // 5. 1977 Fender Rhodes Mk I Stage 73 Stereo (jRhodes3d)
  rhodes_73: {
    id: 'rhodes_73',
    label: "Fender Rhodes '77",
    source: 'jRhodes3d Stereo',
    category: 'chord',
    gainTrim: 0.95,
    releaseSec: 0.18,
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

  // 6. Steinway Grand Piano (SplendidGrandPiano)
  grand_piano: {
    id: 'grand_piano',
    label: 'Steinway Grand Piano',
    source: 'Splendid Grand',
    category: 'chord',
    gainTrim: 0.9,
    releaseSec: 0.22,
    flavor: 'grand_piano',
    monophonic: false,
    zones: [
      { midi: 36, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF C2', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF C2' } },
      { midi: 40, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF E2', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF E2' } },
      { midi: 43, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF G2', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF G2' } },
      { midi: 46, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF A#2', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF A#2' } },
      { midi: 48, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF C3', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF C3' } },
      { midi: 52, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF E3', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF E3' } },
      { midi: 55, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF G3', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF G3' } },
      { midi: 57, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF A3', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF A3' } },
      { midi: 60, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/MF C4', hard: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF C4' } },
      { midi: 64, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF E4' } },
      { midi: 67, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF G4' } },
      { midi: 70, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF A#4' } },
      { midi: 73, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF C#5' } },
      { midi: 76, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF E5' } },
      { midi: 79, paths: { med: 'smpl:sfzinstruments-splendid-grand-piano/samples/FF G5' } },
    ],
  },

  // 7. Wurlitzer EP200 (Greg Sullivan)
  wurlitzer: {
    id: 'wurlitzer',
    label: 'Wurlitzer EP200',
    source: 'G. Sullivan EP',
    category: 'chord',
    gainTrim: 0.94,
    releaseSec: 0.14,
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

  // 8. Yamaha CP80 Electric Grand (Greg Sullivan)
  cp80: {
    id: 'cp80',
    label: 'Yamaha CP80',
    source: 'G. Sullivan EP',
    category: 'chord',
    gainTrim: 0.92,
    releaseSec: 0.18,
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

  // 9. Clean Electric Funk Guitar (DamiensFunkyGuitar, WAV)
  funk_guitar: {
    id: 'funk_guitar',
    label: 'Strat Clean / Funk',
    source: 'Damiens Guitar',
    category: 'chord',
    gainTrim: 0.9,
    releaseSec: 0.09,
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

  // 10. Warm Analog Poly Pad (zero-download physical synth pad)
  warm_pad: {
    id: 'warm_pad',
    label: 'Warm Analog Pad',
    source: 'DSP Engine',
    category: 'chord',
    gainTrim: 0.72,
    releaseSec: 0.35,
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
  { id: 'jazz_bass', label: 'Squier Jazz Bass', desc: 'Basso elettrico reale · Karoryfer CC0' },
  { id: 'double_bass', label: 'Contrabbasso 1958', desc: 'Pizzicato acustico · Smolken CC0' },
  { id: 'fretless_warm', label: 'Warm Dub / Precision', desc: 'Finger morbido & cabinet caldo' },
  { id: 'synth_sub', label: 'Analog Sub Synth', desc: 'Sub analogico immediato (DSP)' },
];

export const CHORD_INSTRUMENT_OPTIONS: Array<{
  id: ChordInstrumentId;
  label: string;
  desc: string;
}> = [
  { id: 'rhodes_73', label: "Fender Rhodes '77", desc: 'Mark I Stage 73 stereo · jRhodes3d' },
  { id: 'grand_piano', label: 'Steinway Grand Piano', desc: 'Coda da concerto · Splendid Grand' },
  { id: 'wurlitzer', label: 'Wurlitzer EP200', desc: 'Vintage reed piano · G. Sullivan' },
  { id: 'cp80', label: 'Yamaha CP80', desc: 'Electric Grand anni 80 · G. Sullivan' },
  { id: 'funk_guitar', label: 'Strat Clean / Funk', desc: 'Chitarra elettrica reale · WAV' },
  { id: 'warm_pad', label: 'Warm Analog Pad', desc: 'Tappeto polifonico caldo (DSP)' },
];
