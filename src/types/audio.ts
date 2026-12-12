export type BeatAccent = 'accent' | 'normal' | 'soft' | 'mute';

export type Subdivision = '1/4' | '1/8' | '1/8T' | '1/16' | '1/8D' | '5';

export type SwingDivision = '1/16' | '1/8';

export type TempoVariationMode = 'fixed' | 'ramp' | 'gap';

export type MetronomeKitId = 'woodblock' | 'mechanical' | 'rimshot' | 'cyber';

export type DrumKitId =
  | 'session_rock'
  | 'open_studio'
  | 'grunge_90s'
  | 'hard_rock_80s'
  | 'new_wave_reggae'
  | 'acoustic'
  | 'breakbeat'
  | 'tr808'
  | 'tr909'
  | 'cr78'
  | 'mrk2'
  | 'industrial';

export type RoomImpulseId =
  | 'nice_drum_room'
  | 'small_drum_room'
  | 'emt_140_bright'
  | 'emt_140_dark'
  | 'parking_garage';

export type DrumTrackId =
  | 'kick'
  | 'snare'
  | 'hihat_closed'
  | 'hihat_open'
  | 'clap'
  | 'tom_low'
  | 'tom_mid'
  | 'ride';

/** 0 = Off, 1 = Ghost (Soft), 2 = Normal, 3 = Accent */
export type StepVelocity = 0 | 1 | 2 | 3;

export interface DrumTrack {
  id: DrumTrackId;
  name: string;
  shortName: string;
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
  steps: StepVelocity[]; // length up to 32
  trackSteps: number; // 4..32 (supports polyrhythms!)
}

export interface MetronomeConfig {
  enabled: boolean;
  volume: number; // 0..1
  kit: MetronomeKitId;
  beatsPerBar: number; // 1..16
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  beatAccents: BeatAccent[];
}

export type GapMuteScope = 'all' | 'keep_click';

export interface TempoTrainerConfig {
  mode: TempoVariationMode;
  // Ramp mode
  rampStartBpm: number;
  rampTargetBpm: number;
  rampStepBpm: number;
  rampEveryBars: number;
  // Gap / Mute training mode
  gapPlayBars: number;
  gapMuteBars: number;
  gapScope?: GapMuteScope;
}

export interface PresetStyle {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  stepCount: number; // e.g., 16, 20, 12, 32
  swing: number; // 0..75
  swingDivision?: SwingDivision;
  humanize?: number; // 0..100
  dynamicVariation?: number; // 0..100
  rhythmVariation?: number; // 0..100
  roomLevel?: number; // 0..100
  kit: DrumKitId;
  description: string;
  tracks: Record<DrumTrackId, { steps: StepVelocity[]; trackSteps?: number }>;
}

export type MultibandPresetId =
  | 'auto'
  | 'warm_jazz'
  | 'punch_funk'
  | 'rock_glue'
  | 'modern_pop'
  | 'ballad_wide'
  | 'bypass';

export type BassInstrumentId =
  | 'jazz_bass'
  | 'double_bass'
  | 'rickenbacker_pick'
  | 'slap_bass'
  | 'fretless_warm'
  | 'synth_sub';

export type ChordInstrumentId =
  | 'rhodes_73'
  | 'grand_piano'
  | 'upright_piano'
  | 'wurlitzer'
  | 'pianet_t'
  | 'cp80'
  | 'vibraphone'
  | 'hammond_organ'
  | 'warm_pad';

export type GuitarInstrumentId =
  | 'jazz_guitar'
  | 'gretsch_hollow'
  | 'funk_guitar'
  | 'archtop_acoustic'
  | 'acoustic_guitar';

export type MelodyInstrumentId =
  | 'grand_piano'
  | 'sax_tenor'
  | 'trumpet_muted'
  | 'flute'
  | 'vibraphone'
  | 'jazz_guitar'
  | 'rhodes_73';

export interface MelodyPlaybackConfig {
  enabled: boolean;
  instrument: MelodyInstrumentId;
  volume: number; // 0..1
}

export type BassFxPresetId =
  | 'auto'
  | 'upright_wood'
  | 'vintage_tube'
  | 'funk_punch'
  | 'rock_drive'
  | 'dub_sub'
  | 'dry';

export type KeysFxPresetId =
  | 'auto'
  | 'concert_hall'
  | 'rhodes_suitcase'
  | 'wurli_bark'
  | 'hammond_leslie'
  | 'neo_soul_lush'
  | 'vibe_motor'
  | 'dry';

export type GuitarFxPresetId =
  | 'auto'
  | 'jazz_polytone'
  | 'funk_clean_comp'
  | 'acoustic_studio'
  | 'blues_tweed'
  | 'studio_chorus'
  | 'dry';

export type BassPatternStyle =
  | 'auto'
  | 'root_fifth'
  | 'walking'
  | 'blues_shuffle'
  | 'motown_soul'
  | 'rock_8ths'
  | 'funk_sync'
  | 'slap_pop'
  | 'disco_octaves'
  | 'bossa_latin'
  | 'latin_tumbao'
  | 'reggae_dub'
  | 'pedal';

export type CompingPatternStyle =
  | 'auto'
  | 'pad_whole'
  | 'jazz_comp'
  | 'neo_soul_rub'
  | 'blues_shuffle_comp'
  | 'gospel_organ'
  | 'pop_quarters'
  | 'acoustic_strum'
  | 'funk_stabs'
  | 'arpeggio'
  | 'bossa_comp'
  | 'latin_montuno'
  | 'reggae_skank';

export interface ChordSlot {
  id: string;
  symbol: string; // e.g. 'Dm7', 'G7', 'Cmaj7', 'NC'
  beats: number; // duration in beats (1..16)
}

export interface BackingSection {
  id: string;
  name: string;
  repeats: number; // 1..8
  chords: ChordSlot[];
}

export interface BackingTrackConfig {
  enabled: boolean;
  transposeSemitones: number; // -6..+6
  bassEnabled: boolean;
  bassInstrument: BassInstrumentId;
  bassVolume: number; // 0..1
  bassMuted: boolean;
  bassSolo: boolean;
  bassStyle: BassPatternStyle;
  bassOctaveShift: -1 | 0 | 1;
  bassFxPreset?: BassFxPresetId;
  chordEnabled: boolean;
  chordInstrument: ChordInstrumentId;
  chordVolume: number; // 0..1
  chordMuted: boolean;
  chordSolo: boolean;
  compingStyle: CompingPatternStyle;
  chordVoicingRegister: -1 | 0 | 1;
  keysFxPreset?: KeysFxPresetId;
  guitarEnabled: boolean;
  guitarInstrument: GuitarInstrumentId;
  guitarVolume: number; // 0..1
  guitarMuted: boolean;
  guitarSolo: boolean;
  guitarStyle: CompingPatternStyle;
  guitarVoicingRegister: -1 | 0 | 1;
  guitarFxPreset?: GuitarFxPresetId;
  loopSectionId: string | null;
  sections: BackingSection[];
}

export interface BackingPreset {
  id: string;
  name: string;
  genre: string;
  description: string;
  drumPresetId: string;
  bpmOverride?: number;
  swingOverride?: number;
  beatsPerBarOverride?: number;
  beatUnitOverride?: 4 | 8;
  humanizeOverride?: number;
  dynamicVariationOverride?: number;
  rhythmVariationOverride?: number;
  bandReverbOverride?: number; // 0..100
  multibandPreset?: Exclude<MultibandPresetId, 'auto'>;
  backing: BackingTrackConfig;
}

export interface SavedUserPattern {
  id: string;
  name: string;
  createdAt: number;
  bpm: number;
  swing: number;
  swingDivision?: SwingDivision;
  humanize?: number;
  dynamicVariation?: number;
  rhythmVariation?: number;
  roomLevel?: number;
  bandReverbLevel?: number;
  multibandMode?: MultibandPresetId;
  stepCount: number;
  kit: DrumKitId;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision?: Subdivision;
  tracks: DrumTrack[];
  backing?: BackingTrackConfig;
}

