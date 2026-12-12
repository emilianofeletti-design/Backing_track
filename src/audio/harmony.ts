import {
  BassPatternStyle,
  CompingPatternStyle,
  DrumKitId,
  Subdivision,
} from '../types/audio';

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface ParsedChord {
  symbol: string;
  isNoChord: boolean;
  rootPc: number; // 0..11
  bassPc: number; // 0..11 (same as rootPc unless slash chord)
  quality: string;
  intervals: number[]; // chord tones in semitones from rootPc
  thirdInterval: number;
  fifthInterval: number;
  seventhInterval: number | null;
}

function splitTrailingSlashBass(symbol: string): { mainPart: string; slashBass: string | null } {
  // Match a trailing slash bass note (e.g. "D/F#", "C6/9/G", "Bb7/Ab") without confusing "6/9"
  const m = symbol.match(/^(.*)\/([A-Ga-g][#b]?)$/);
  if (m && m[1].trim().length > 0) {
    return { mainPart: m[1].trim(), slashBass: m[2].trim() };
  }
  return { mainPart: symbol, slashBass: null };
}

function cleanChordParens(raw: string): string {
  // Strip parenthetical *alternate chords* like "(Dm7)" or "(Bb9)" that begin with A-G,
  // while unwrapping harmonic modifiers like "(maj7)", "(b5)", "(#5)", "(b9)", "(#9)", "(#11)", "(b13)", "(add9)"
  return raw
    .replace(/\(([A-G][#b]?[^)]*)\)/g, '')
    .replace(/\(([^)]+)\)/g, '$1')
    .replace(/[()]/g, '')
    .replace(/²/g, '6')
    .trim();
}

const MAX_CHORD_CACHE = 512;
const parseChordCache = new Map<string, ParsedChord>();
const transposeChordCache = new Map<string, string>();

const NO_CHORD_PARSED: ParsedChord = {
  symbol: 'NC',
  isNoChord: true,
  rootPc: 0,
  bassPc: 0,
  quality: '',
  intervals: [],
  thirdInterval: 4,
  fifthInterval: 7,
  seventhInterval: null,
};

export function parseChordSymbol(rawSymbol: string): ParsedChord {
  const cached = parseChordCache.get(rawSymbol);
  if (cached) return cached;

  const symbol = cleanChordParens(rawSymbol.trim());
  const upper = symbol.toUpperCase();
  if (!symbol || upper === 'NC' || upper === 'N.C.' || upper === 'N.C' || symbol === '-' || upper === 'X') {
    if (parseChordCache.size >= MAX_CHORD_CACHE) parseChordCache.clear();
    parseChordCache.set(rawSymbol, NO_CHORD_PARSED);
    return NO_CHORD_PARSED;
  }

  const { mainPart, slashBass } = splitTrailingSlashBass(symbol);
  const rootMatch = mainPart.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!rootMatch) {
    return {
      symbol,
      isNoChord: true,
      rootPc: 0,
      bassPc: 0,
      quality: '',
      intervals: [],
      thirdInterval: 4,
      fifthInterval: 7,
      seventhInterval: null,
    };
  }

  const rootLetter = rootMatch[1].toUpperCase();
  const accidental = rootMatch[2] || '';
  const quality = (rootMatch[3] || '').trim();
  const rootName = `${rootLetter}${accidental}`;
  const rootPc = NOTE_TO_SEMITONE[rootName] ?? 0;

  let bassPc = rootPc;
  if (slashBass) {
    const bName = slashBass[0].toUpperCase() + slashBass.slice(1);
    if (NOTE_TO_SEMITONE[bName] !== undefined) {
      bassPc = NOTE_TO_SEMITONE[bName];
    }
  }

  const fullQuality = quality;
  const q = fullQuality.toLowerCase();

  let intervals: number[] = [0, 4, 7];
  let thirdInterval = 4;
  let fifthInterval = 7;
  let seventhInterval: number | null = null;

  if (q === '5') {
    intervals = [0, 7, 12];
    thirdInterval = 7;
    fifthInterval = 7;
  } else if (q.includes('sus2')) {
    thirdInterval = 2;
    intervals = [0, 2, 7];
  } else if (q.includes('sus')) {
    thirdInterval = 5;
    if (q.includes('13')) {
      seventhInterval = 10;
      intervals = [0, 5, 7, 10, 14, 21];
    } else if (q.includes('9')) {
      seventhInterval = 10;
      intervals = [0, 5, 7, 10, 14];
    } else if (q.includes('7')) {
      seventhInterval = 10;
      intervals = [0, 5, 7, 10];
    } else {
      intervals = [0, 5, 7];
    }
  } else if (q.includes('dim7') || q === 'o7' || q === '07' || q === '°7') {
    thirdInterval = 3;
    fifthInterval = 6;
    seventhInterval = 9;
    intervals = [0, 3, 6, 9];
  } else if (q.includes('dim') || q === 'o' || q === '0' || q === '°') {
    thirdInterval = 3;
    fifthInterval = 6;
    intervals = [0, 3, 6];
  } else if (
    q.includes('m7b5') ||
    q.includes('ø') ||
    q.includes('min7b5') ||
    q === 'h7' ||
    q === 'h' ||
    q === '-7b5'
  ) {
    thirdInterval = 3;
    fifthInterval = 6;
    seventhInterval = 10;
    intervals = [0, 3, 6, 10];
  } else if ((q.startsWith('m') || q.startsWith('-')) && !q.startsWith('maj')) {
    thirdInterval = 3;
    if (q.includes('maj7') || q.includes('^7') || q.includes('δ') || q.includes('Δ') || q.includes('∆')) {
      seventhInterval = 11;
      intervals = [0, 3, 7, 11];
    } else if (q.includes('b5')) {
      fifthInterval = 6;
      seventhInterval = 10;
      intervals = [0, 3, 6, 10];
    } else if (q.includes('#5')) {
      fifthInterval = 8;
      seventhInterval = q.includes('7') || q.includes('9') ? 10 : null;
      intervals = seventhInterval ? [0, 3, 8, 10] : [0, 3, 8];
    } else if (q.includes('6/9') || q.includes('69')) {
      seventhInterval = 9;
      intervals = [0, 3, 7, 9, 14];
    } else if (q.includes('11')) {
      seventhInterval = 10;
      intervals = [0, 3, 7, 10, 14, 17];
    } else if (q.includes('9') && !q.includes('add9')) {
      seventhInterval = 10;
      intervals = [0, 3, 7, 10, 14];
    } else if (q.includes('6')) {
      seventhInterval = 9;
      intervals = [0, 3, 7, 9];
    } else if (q.includes('7')) {
      seventhInterval = 10;
      intervals = [0, 3, 7, 10];
    } else if (q.includes('add9')) {
      intervals = [0, 3, 7, 14];
    } else {
      intervals = [0, 3, 7];
    }
  } else if (
    q.includes('aug') ||
    q === '+' ||
    q.startsWith('+') ||
    q.includes('7#5') ||
    q.includes('7+')
  ) {
    thirdInterval = 4;
    fifthInterval = 8;
    if (q.includes('maj7') || q.includes('^7') || q.includes('δ') || q.includes('Δ') || q.includes('∆')) {
      seventhInterval = 11;
      intervals = [0, 4, 8, 11];
    } else if (q.includes('7') || q.includes('9')) {
      seventhInterval = 10;
      intervals = q.includes('#9')
        ? [0, 4, 8, 10, 15]
        : q.includes('b9')
          ? [0, 4, 8, 10, 13]
          : [0, 4, 8, 10];
    } else {
      intervals = [0, 4, 8];
    }
  } else if (q.includes('maj9') || q.includes('^9') || q.includes('δ9')) {
    seventhInterval = 11;
    intervals = [0, 4, 7, 11, 14];
  } else if (
    q.includes('maj7') ||
    q.includes('δ') ||
    q.includes('Δ') ||
    q.includes('∆') ||
    q.includes('^7') ||
    q === '^'
  ) {
    seventhInterval = 11;
    intervals = q.includes('#11') ? [0, 4, 7, 11, 18] : [0, 4, 7, 11];
  } else if (q.includes('6/9') || q === '69') {
    seventhInterval = 9;
    intervals = [0, 4, 7, 9, 14];
  } else if (q === '6') {
    seventhInterval = 9;
    intervals = [0, 4, 7, 9];
  } else if (q.includes('add9')) {
    intervals = [0, 4, 7, 14];
  } else if (q.includes('b13')) {
    seventhInterval = 10;
    intervals = [0, 4, 8, 10, 13];
  } else if (q.includes('#9')) {
    seventhInterval = 10;
    intervals = [0, 4, 7, 10, 15];
  } else if (q.includes('b9')) {
    seventhInterval = 10;
    intervals = [0, 4, 7, 10, 13];
  } else if (q.includes('alt')) {
    seventhInterval = 10;
    intervals = [0, 4, 8, 10, 15];
  } else if (q.includes('7b5')) {
    fifthInterval = 6;
    seventhInterval = 10;
    intervals = [0, 4, 6, 10];
  } else if (q.includes('13')) {
    seventhInterval = 10;
    intervals = [0, 4, 10, 14, 21];
  } else if (q.includes('9')) {
    seventhInterval = 10;
    intervals = [0, 4, 7, 10, 14];
  } else if (q.includes('7')) {
    seventhInterval = 10;
    intervals = q.includes('#11') ? [0, 4, 7, 10, 18] : [0, 4, 7, 10];
  }

  const result: ParsedChord = {
    symbol,
    isNoChord: false,
    rootPc,
    bassPc,
    quality: fullQuality,
    intervals,
    thirdInterval,
    fifthInterval,
    seventhInterval,
  };
  if (parseChordCache.size >= MAX_CHORD_CACHE) parseChordCache.clear();
  parseChordCache.set(rawSymbol, result);
  return result;
}

function semitoneToName(pc: number, preferSharp: boolean): string {
  const norm = ((pc % 12) + 12) % 12;
  return preferSharp ? SHARP_NAMES[norm] : FLAT_NAMES[norm];
}

export function transposeChordSymbol(rawSymbol: string, semitones: number): string {
  if (semitones === 0) return rawSymbol;
  const cacheKey = `${rawSymbol}\u0000${semitones}`;
  const cached = transposeChordCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const trimmed = rawSymbol.trim();
  const upper = trimmed.toUpperCase();
  if (!trimmed || upper === 'NC' || upper === 'N.C.' || upper === 'N.C' || trimmed === '-' || upper === 'X') {
    if (transposeChordCache.size >= MAX_CHORD_CACHE) transposeChordCache.clear();
    transposeChordCache.set(cacheKey, trimmed);
    return trimmed;
  }

  const { mainPart, slashBass } = splitTrailingSlashBass(trimmed);
  const match = mainPart.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) return rawSymbol;

  const rootName = `${match[1].toUpperCase()}${match[2] || ''}`;
  const pc = NOTE_TO_SEMITONE[rootName];
  if (pc === undefined) return rawSymbol;

  const nextPc = (((pc + semitones) % 12) + 12) % 12;
  const preferSharp =
    semitones > 0
      ? [2, 4, 6, 9, 11].includes(nextPc)
      : [4, 6, 9, 11].includes(nextPc);

  const nextRoot = semitoneToName(nextPc, preferSharp);
  const rest = match[3] || '';

  let out = `${nextRoot}${rest}`;
  if (slashBass) {
    const bName = slashBass[0].toUpperCase() + slashBass.slice(1);
    const bPc = NOTE_TO_SEMITONE[bName];
    if (bPc !== undefined) {
      const nextBassPc = (((bPc + semitones) % 12) + 12) % 12;
      out = `${nextRoot}${rest}/${semitoneToName(nextBassPc, preferSharp)}`;
    }
  }

  if (transposeChordCache.size >= MAX_CHORD_CACHE) transposeChordCache.clear();
  transposeChordCache.set(cacheKey, out);
  return out;
}

/**
 * Generates smooth voice-led chord voicings centered around middle C..E4 (MIDI 55..73).
 * Optionally supports subtle voicing refresh (`variationShift`) on new phrases for organic variety.
 */
export function getChordVoicing(
  chord: ParsedChord,
  prevVoicing: number[] | null,
  registerShift: -1 | 0 | 1 = 0,
  variationShift = 0
): number[] {
  if (chord.isNoChord || chord.intervals.length === 0) return [];

  const targetCenter = 63 + registerShift * 7 + variationShift * 3;

  const coreIntervals =
    chord.intervals.length >= 4
      ? chord.intervals.slice(0, 4)
      : [...chord.intervals, chord.intervals[0] + 12];

  const candidates: number[][] = [];
  for (let inv = 0; inv < Math.min(4, coreIntervals.length); inv++) {
    const rotated = [
      ...coreIntervals.slice(inv),
      ...coreIntervals.slice(0, inv).map((n) => n + 12),
    ];
    for (const baseOctave of [48, 55, 60]) {
      const notes = rotated
        .map((iv) => baseOctave + chord.rootPc + iv)
        .map((n) => {
          while (n < 48 + registerShift * 7) n += 12;
          while (n > 78 + registerShift * 7) n -= 12;
          return n;
        })
        .sort((a, b) => a - b);

      const unique = Array.from(new Set(notes));
      if (unique.length >= 2) candidates.push(unique);
    }
  }

  if (candidates.length === 0) {
    return coreIntervals.map((iv) => 60 + chord.rootPc + iv);
  }

  const prevCenter =
    prevVoicing && prevVoicing.length > 0
      ? prevVoicing.reduce((a, b) => a + b, 0) / prevVoicing.length
      : targetCenter;

  let best = candidates[0];
  let bestScore = Infinity;

  for (const cand of candidates) {
    const center = cand.reduce((a, b) => a + b, 0) / cand.length;
    let dist = Math.abs(center - prevCenter) * 1.35 + Math.abs(center - targetCenter) * 0.65;
    if (prevVoicing && prevVoicing.length > 0) {
      for (const n of cand) {
        const minDelta = Math.min(...prevVoicing.map((p) => Math.abs(p - n)));
        dist += minDelta * 0.45;
      }
    }
    if (dist < bestScore) {
      bestScore = dist;
      best = cand;
    }
  }

  return best;
}

export function resolveAutoStyles(
  kit: DrumKitId,
  swing: number,
  beatsPerBar: number,
  subdivision: Subdivision,
  beatUnit: 4 | 8 | 16 = 4
): {
  bass: Exclude<BassPatternStyle, 'auto'>;
  comp: Exclude<CompingPatternStyle, 'auto'>;
  guitar: Exclude<CompingPatternStyle, 'auto'>;
} {
  const isCompound = beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0;
  if (isCompound) {
    if (kit === 'hard_rock_80s' || kit === 'grunge_90s') {
      return { bass: 'rock_8ths', comp: 'pop_quarters', guitar: 'arpeggio' };
    }
    if (kit === 'open_studio') {
      return { bass: 'motown_soul', comp: 'blues_shuffle_comp', guitar: 'neo_soul_rub' };
    }
    if (kit === 'acoustic') {
      return { bass: 'root_fifth', comp: 'pad_whole', guitar: 'arpeggio' };
    }
    if (kit === 'new_wave_reggae') {
      return { bass: 'reggae_dub', comp: 'reggae_skank', guitar: 'reggae_skank' };
    }
    return { bass: 'root_fifth', comp: 'arpeggio', guitar: 'neo_soul_rub' };
  }
  if (kit === 'acoustic' || (swing > 25 && subdivision === '1/8') || subdivision === '1/8T') {
    if (kit === 'hard_rock_80s') {
      return { bass: 'blues_shuffle', comp: 'blues_shuffle_comp', guitar: 'funk_stabs' };
    }
    return { bass: 'walking', comp: 'jazz_comp', guitar: 'pop_quarters' };
  }
  if (kit === 'new_wave_reggae') {
    return { bass: 'reggae_dub', comp: 'reggae_skank', guitar: 'reggae_skank' };
  }
  if (kit === 'breakbeat' || kit === 'tr808') {
    return { bass: 'funk_sync', comp: 'neo_soul_rub', guitar: 'funk_stabs' };
  }
  if (kit === 'open_studio') {
    return { bass: 'motown_soul', comp: 'neo_soul_rub', guitar: 'funk_stabs' };
  }
  if (kit === 'tr909' || kit === 'industrial' || kit === 'cr78' || kit === 'mrk2') {
    return { bass: 'disco_octaves', comp: 'pad_whole', guitar: 'funk_stabs' };
  }
  if (kit === 'grunge_90s' || kit === 'hard_rock_80s') {
    return { bass: 'rock_8ths', comp: 'pop_quarters', guitar: 'acoustic_strum' };
  }
  if (beatsPerBar === 5 || beatsPerBar === 7) {
    return { bass: 'root_fifth', comp: 'jazz_comp', guitar: 'pad_whole' };
  }
  return { bass: 'root_fifth', comp: 'pop_quarters', guitar: 'acoustic_strum' };
}

export interface BassStepEvent {
  midi: number;
  velocity: number; // 0..1
  durationSteps: number;
  isGhost?: boolean;
}

function clampBassMidi(note: number): number {
  let n = note;
  while (n < 26) n += 12;
  while (n > 56) n -= 12;
  return n;
}

function nearTone(baseRoot: number, pc: number, maxAbove = 8): number {
  const baseOct = Math.floor(baseRoot / 12) * 12;
  let candidate = baseOct + (((pc % 12) + 12) % 12);
  while (candidate < baseRoot - 5) candidate += 12;
  while (candidate > baseRoot + maxAbove) candidate -= 12;
  return clampBassMidi(candidate);
}

/**
 * Generates an expressive, bar-aware bass event for a single grid step inside a chord slot.
 * Supports 12 styles, bar-to-bar A/B phrasing, ghost/dead notes, compound meters (6/8, 9/8, 12/8),
 * and turnaround fills on `isFillBar`.
 */
export function getBassEventForStep(params: {
  chord: ParsedChord;
  nextChord: ParsedChord;
  style: Exclude<BassPatternStyle, 'auto'>;
  stepInChord: number;
  chordTotalSteps: number;
  stepInBar: number;
  stepsPerBeat: number;
  beatsPerBar: number;
  beatUnit?: 4 | 8 | 16;
  octaveShift: -1 | 0 | 1;
  barIndex?: number;
  rhythmVariation?: number;
  isFillBar?: boolean;
}): BassStepEvent | null {
  const {
    chord,
    nextChord,
    style,
    stepInChord,
    chordTotalSteps,
    stepInBar,
    stepsPerBeat,
    beatsPerBar,
    beatUnit = 4,
    octaveShift,
    barIndex = 0,
    rhythmVariation = 0,
    isFillBar = false,
  } = params;

  if (chord.isNoChord) return null;

  // Base bass register: E1 (28) .. G2 (43)
  let root = 36 + chord.bassPc + octaveShift * 12;
  if (root > 43 + octaveShift * 12) root -= 12;
  if (root < 26) root += 12;

  const third = nearTone(root, chord.rootPc + chord.thirdInterval, 6);
  const fifth = nearTone(root, chord.rootPc + chord.fifthInterval, 8);
  const sixth = nearTone(root, chord.rootPc + 9, 10);
  const flatSeven = nearTone(root, chord.rootPc + (chord.seventhInterval ?? 10), 11);
  const octave = clampBassMidi(root + 12);

  let nextRoot = 36 + nextChord.bassPc + octaveShift * 12;
  if (nextRoot > 43 + octaveShift * 12) nextRoot -= 12;
  if (nextRoot < 26) nextRoot += 12;

  const approachNote =
    !nextChord.isNoChord
      ? nextRoot === root
        ? fifth
        : Math.abs(nextRoot - 1 - root) <= Math.abs(nextRoot + 1 - root)
          ? clampBassMidi(nextRoot - 1)
          : clampBassMidi(nextRoot + 1)
      : fifth;

  const beatInChord = Math.floor(stepInChord / stepsPerBeat);
  const subInBeat = stepInChord % stepsPerBeat;
  const chordTotalBeats = Math.max(1, Math.round(chordTotalSteps / stepsPerBeat));
  const stepsPerBar = Math.max(1, beatsPerBar * stepsPerBeat);
  const isLastBeatOfBar = stepInBar >= stepsPerBar - stepsPerBeat;
  const isAltBar = barIndex % 2 === 1;
  const phrasePos = barIndex % 4;
  const varAmt = rhythmVariation / 100;
  const isCompound = beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0;
  const barBeat = Math.floor(stepInBar / stepsPerBeat);
  const subBeatInGroup = isCompound ? barBeat % 3 : beatInChord % 3;
  const compoundGroupIdx = isCompound ? Math.floor(barBeat / 3) : Math.floor(beatInChord / 3);

  // If a chord changes mid-group in compound time, catch the new root cleanly while keeping bar pulse lock
  if (
    isCompound &&
    style !== 'pedal' &&
    style !== 'reggae_dub' &&
    stepInChord === 0 &&
    subInBeat === 0 &&
    subBeatInGroup !== 0
  ) {
    return {
      midi: root,
      velocity: 0.82,
      durationSteps: stepsPerBeat * (subBeatInGroup === 1 ? 1.5 : 0.9),
    };
  }

  // ── 1. PEDAL ──
  if (style === 'pedal') {
    if (stepInChord === 0) {
      return {
        midi: root,
        velocity: 0.88,
        durationSteps: Math.max(1, chordTotalSteps - 0.15),
      };
    }
    if (isFillBar && isLastBeatOfBar && subInBeat === 0 && stepInChord > 0) {
      return { midi: approachNote, velocity: 0.68, durationSteps: stepsPerBeat * 0.9 };
    }
    return null;
  }

  // ── 2. WALKING JAZZ / 12-8 BLUES WALK ──
  if (style === 'walking') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      const isLastEighthOfChord = beatInChord === chordTotalBeats - 1;
      if (isLastEighthOfChord && chordTotalBeats >= 3 && !nextChord.isNoChord) {
        return { midi: approachNote, velocity: 0.78, durationSteps: stepsPerBeat * 0.9 };
      }
      if (isFillBar && isLastBeatOfBar) {
        return { midi: approachNote, velocity: 0.84, durationSteps: stepsPerBeat * 0.9 };
      }
      if (subBeatInGroup === 0) {
        const anchors = isAltBar
          ? [root, third, fifth, flatSeven]
          : [root, fifth, third, fifth];
        const midi = beatInChord === 0 ? root : anchors[compoundGroupIdx % anchors.length];
        return {
          midi: clampBassMidi(midi),
          velocity: beatInChord === 0 ? 0.94 : 0.84,
          durationSteps: stepsPerBeat * 1.8,
        };
      }
      if (subBeatInGroup === 2) {
        const pickups = isAltBar
          ? [fifth, flatSeven, sixth, approachNote]
          : [third, fifth, flatSeven, sixth];
        const midi = pickups[compoundGroupIdx % pickups.length];
        return {
          midi: clampBassMidi(midi),
          velocity: 0.7,
          durationSteps: stepsPerBeat * 0.9,
        };
      }
      if (isAltBar && compoundGroupIdx % 2 === 1) {
        return { midi: third, velocity: 0.66, durationSteps: stepsPerBeat * 0.9 };
      }
      return null;
    }

    // Turnaround fill on last beat of a fill bar: classic triplet/eighth walk-up into next root
    if (isFillBar && isLastBeatOfBar && stepsPerBeat >= 2) {
      if (stepsPerBeat === 3 && (subInBeat === 0 || subInBeat === 2)) {
        return {
          midi: subInBeat === 0 ? clampBassMidi(approachNote - 2) : approachNote,
          velocity: subInBeat === 0 ? 0.78 : 0.86,
          durationSteps: subInBeat === 0 ? 1.8 : 0.95,
        };
      }
      if (stepsPerBeat === 4 && (subInBeat === 0 || subInBeat === 2 || subInBeat === 3)) {
        const midi =
          subInBeat === 0
            ? fifth
            : subInBeat === 2
              ? clampBassMidi(nextRoot - 2)
              : approachNote;
        return {
          midi,
          velocity: subInBeat === 3 ? 0.84 : 0.72,
          durationSteps: subInBeat === 0 ? 1.8 : 0.95,
        };
      }
    }

    if (subInBeat !== 0) {
      // Expressive swing skip-note ghost before beats 2 or 4
      const ghostTrigger =
        stepsPerBeat === 3 &&
        subInBeat === 2 &&
        (beatInChord === 1 || beatInChord === 3) &&
        (phrasePos === 1 || phrasePos === 3 || varAmt > 0.3);
      if (ghostTrigger) {
        return {
          midi: beatInChord === 3 ? approachNote : root,
          velocity: 0.44,
          durationSteps: 0.78,
          isGhost: true,
        };
      }
      return null;
    }

    const isLastBeatOfChord = beatInChord === chordTotalBeats - 1;
    let note = root;
    if (beatInChord === 0) {
      note = root;
    } else if (isLastBeatOfChord && chordTotalBeats >= 2 && !nextChord.isNoChord) {
      note = approachNote;
    } else if (beatInChord % 4 === 1) {
      note = isAltBar ? fifth : third;
    } else if (beatInChord % 4 === 2) {
      note = isAltBar ? sixth : fifth;
    } else {
      note = isAltBar ? third : flatSeven;
    }

    return {
      midi: clampBassMidi(note),
      velocity: beatInChord === 0 ? 0.92 : beatInChord === 2 ? 0.82 : 0.74,
      durationSteps: stepsPerBeat * 0.9,
    };
  }

  // ── 3. BLUES SHUFFLE BOOGIE ──
  if (style === 'blues_shuffle') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      const boogieCycle = isAltBar
        ? [root, root, third, fifth, fifth, sixth, flatSeven, sixth, fifth, third, fifth, approachNote]
        : [root, root, fifth, root, fifth, sixth, flatSeven, sixth, fifth, root, fifth, approachNote];
      if (beatInChord === chordTotalBeats - 1 && chordTotalBeats >= 3 && !nextChord.isNoChord) {
        return { midi: approachNote, velocity: 0.84, durationSteps: stepsPerBeat * 0.88 };
      }
      if (subBeatInGroup === 1 && !(isAltBar && compoundGroupIdx % 2 === 1)) {
        return null;
      }
      const midi = boogieCycle[beatInChord % boogieCycle.length];
      return {
        midi: clampBassMidi(midi),
        velocity: subBeatInGroup === 0 ? (beatInChord === 0 ? 0.94 : 0.84) : 0.7,
        durationSteps: subBeatInGroup === 0 ? stepsPerBeat * 1.75 : stepsPerBeat * 0.88,
      };
    }

    const isTriplet = stepsPerBeat === 3;
    const isBounce = isTriplet
      ? subInBeat === 0 || subInBeat === 2
      : stepsPerBeat === 4
        ? subInBeat === 0 || subInBeat === 3
        : true;
    if (!isBounce) return null;

    // Classic blues boogie line: 1 - 3 - 5 - 6 - b7 - 6 - 5 - 3
    const boogieNotes = isAltBar
      ? [root, third, fifth, flatSeven, sixth, fifth, third, approachNote]
      : [root, third, fifth, sixth, flatSeven, sixth, fifth, third];
    const slotIdx = beatInChord * 2 + (subInBeat === 0 ? 0 : 1);

    if (isFillBar && isLastBeatOfBar) {
      const fillMidi = subInBeat === 0 ? clampBassMidi(nextRoot - 2) : approachNote;
      return {
        midi: fillMidi,
        velocity: subInBeat === 0 ? 0.84 : 0.9,
        durationSteps: subInBeat === 0 ? stepsPerBeat * 0.62 : 0.9,
      };
    }

    const isLastSlot = slotIdx >= chordTotalBeats * 2 - 1 && !nextChord.isNoChord;
    const midi = isLastSlot ? approachNote : boogieNotes[slotIdx % boogieNotes.length];
    return {
      midi: clampBassMidi(midi),
      velocity: subInBeat === 0 ? (beatInChord === 0 ? 0.94 : 0.82) : 0.64,
      durationSteps: subInBeat === 0 ? Math.max(0.85, stepsPerBeat * 0.62) : 0.88,
    };
  }

  // ── 4. MOTOWN / SOUL (Jamerson Pocket) ──
  if (style === 'motown_soul') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (isFillBar && isLastBeatOfBar) {
        return { midi: approachNote, velocity: 0.86, durationSteps: stepsPerBeat * 0.9 };
      }
      if (subBeatInGroup === 0) {
        const midi =
          compoundGroupIdx === 0
            ? root
            : compoundGroupIdx === 1
              ? fifth
              : compoundGroupIdx === 2
                ? root
                : octave;
        return {
          midi: clampBassMidi(midi),
          velocity: compoundGroupIdx === 0 ? 0.95 : 0.84,
          durationSteps: stepsPerBeat * 1.85,
        };
      }
      if (subBeatInGroup === 2) {
        const midi =
          beatInChord === chordTotalBeats - 1 && !nextChord.isNoChord
            ? approachNote
            : isAltBar
              ? sixth
              : fifth;
        return {
          midi: clampBassMidi(midi),
          velocity: 0.74,
          durationSteps: stepsPerBeat * 0.9,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (isFillBar && pos16 >= 12) {
        if (pos16 === 12) return { midi: fifth, velocity: 0.8, durationSteps: 1.8 };
        if (pos16 === 14) return { midi: clampBassMidi(nextRoot - 2), velocity: 0.78, durationSteps: 0.95 };
        if (pos16 === 15) return { midi: approachNote, velocity: 0.88, durationSteps: 0.95 };
        return null;
      }
      if (pos16 === 0) return { midi: root, velocity: 0.95, durationSteps: 4.6 };
      if (pos16 === 5 && isAltBar) return { midi: third, velocity: 0.52, durationSteps: 0.9, isGhost: true };
      if (pos16 === 6) return { midi: fifth, velocity: 0.82, durationSteps: 1.9 };
      if (pos16 === 8) return { midi: isAltBar ? sixth : octave, velocity: 0.84, durationSteps: 1.9 };
      if (pos16 === 10) return { midi: fifth, velocity: 0.76, durationSteps: 1.8 };
      if (pos16 === 12) return { midi: third, velocity: 0.72, durationSteps: 1.8 };
      if (pos16 === 14) return { midi: approachNote, velocity: 0.8, durationSteps: 1.8 };
      return null;
    }
    if (subInBeat === 0) {
      const seq = [root, fifth, octave, approachNote];
      return {
        midi: seq[beatInChord % seq.length],
        velocity: beatInChord === 0 ? 0.92 : 0.78,
        durationSteps: stepsPerBeat * 0.88,
      };
    }
    return null;
  }

  // ── 5. ROCK 8THS ──
  if (style === 'rock_8ths') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (isFillBar && isLastBeatOfBar && !nextChord.isNoChord) {
        return { midi: approachNote, velocity: 0.86, durationSteps: stepsPerBeat * 0.88 };
      }
      if (subBeatInGroup === 0) {
        return {
          midi: compoundGroupIdx === 0 || compoundGroupIdx === 2 ? root : isAltBar ? fifth : root,
          velocity: compoundGroupIdx === 0 ? 0.94 : 0.84,
          durationSteps: stepsPerBeat * 1.85,
        };
      }
      if (subBeatInGroup === 2) {
        const isLastOfChord = beatInChord === chordTotalBeats - 1 && chordTotalBeats >= 3 && !nextChord.isNoChord;
        return {
          midi: clampBassMidi(isLastOfChord && isAltBar ? approachNote : isAltBar ? fifth : root),
          velocity: 0.72,
          durationSteps: stepsPerBeat * 0.9,
        };
      }
      return null;
    }

    if (isFillBar && isLastBeatOfBar && stepsPerBeat === 4) {
      const run = [fifth, flatSeven, octave, approachNote];
      return {
        midi: run[subInBeat % run.length],
        velocity: subInBeat === 0 ? 0.86 : 0.74 + subInBeat * 0.05,
        durationSteps: 0.9,
      };
    }
    const eighthStep =
      stepsPerBeat === 4
        ? stepInChord % 2 === 0
        : subInBeat === 0 || (stepsPerBeat === 3 && subInBeat === 2);
    if (!eighthStep) return null;

    const eighthIdx = stepsPerBeat === 4 ? Math.floor(stepInChord / 2) : stepInChord;
    const isLastEighth = stepInChord >= chordTotalSteps - Math.max(1, Math.floor(stepsPerBeat / 2));
    const isPenultimate = stepInChord >= chordTotalSteps - Math.max(2, stepsPerBeat);
    let midi = root;
    if (isLastEighth && chordTotalBeats >= 2) {
      midi = isAltBar ? approachNote : fifth;
    } else if (isPenultimate && isAltBar && chordTotalBeats >= 3) {
      midi = fifth;
    }

    return {
      midi: clampBassMidi(midi),
      velocity: eighthIdx % 2 === 0 ? (eighthIdx === 0 ? 0.94 : 0.84) : 0.66,
      durationSteps: stepsPerBeat === 4 ? 1.72 : 0.88,
    };
  }

  // ── 6. FUNK SYNCOPATED ──
  if (style === 'funk_sync') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return { midi: root, velocity: beatInChord === 0 ? 0.94 : 0.84, durationSteps: stepsPerBeat * 1.4 };
      }
      if (subBeatInGroup === 2) {
        return {
          midi: isFillBar && isLastBeatOfBar ? approachNote : octave,
          velocity: 0.78,
          durationSteps: stepsPerBeat * 0.82,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (isFillBar && pos16 >= 11) {
        if (pos16 === 11) return { midi: root, velocity: 0.45, durationSteps: 0.7, isGhost: true };
        if (pos16 === 12) return { midi: flatSeven, velocity: 0.82, durationSteps: 1.5 };
        if (pos16 === 14) return { midi: octave, velocity: 0.9, durationSteps: 0.9 };
        if (pos16 === 15) return { midi: approachNote, velocity: 0.84, durationSteps: 0.95 };
        return null;
      }
      if (pos16 === 0) return { midi: root, velocity: 0.96, durationSteps: 2.1 };
      if (pos16 === 3) return { midi: root, velocity: 0.46, durationSteps: 0.8, isGhost: true };
      if (pos16 === 6) return { midi: octave, velocity: 0.84, durationSteps: 1.35 };
      if (pos16 === 8 && !isAltBar) return { midi: fifth, velocity: 0.76, durationSteps: 1.5 };
      if (pos16 === 9 && isAltBar) return { midi: root, velocity: 0.44, durationSteps: 0.7, isGhost: true };
      if (pos16 === 10) return { midi: root, velocity: 0.88, durationSteps: 1.85 };
      if (pos16 === 13 && isAltBar) return { midi: fifth, velocity: 0.68, durationSteps: 0.85 };
      if (pos16 === 14) return { midi: flatSeven, velocity: 0.78, durationSteps: 1.35 };
      return null;
    }
    if (subInBeat === 0 && beatInChord % 2 === 0) {
      return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.05 };
    }
    if (subInBeat === stepsPerBeat - 1) {
      return { midi: octave, velocity: 0.78, durationSteps: 0.82 };
    }
    return null;
  }

  // ── 7. SLAP & POP FUNK ──
  if (style === 'slap_pop') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) return { midi: root, velocity: 0.96, durationSteps: stepsPerBeat * 1.1 };
      if (subBeatInGroup === 1 && isAltBar) {
        return { midi: root, velocity: 0.44, durationSteps: stepsPerBeat * 0.65, isGhost: true };
      }
      if (subBeatInGroup === 2) {
        return { midi: isFillBar && isLastBeatOfBar ? approachNote : octave, velocity: 0.88, durationSteps: stepsPerBeat * 0.78 };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (isFillBar && pos16 >= 10) {
        if (pos16 === 10) return { midi: root, velocity: 0.92, durationSteps: 0.9 };
        if (pos16 === 11) return { midi: root, velocity: 0.42, durationSteps: 0.65, isGhost: true };
        if (pos16 === 12) return { midi: flatSeven, velocity: 0.88, durationSteps: 0.9 };
        if (pos16 === 13) return { midi: octave, velocity: 0.96, durationSteps: 0.85 };
        if (pos16 === 14) return { midi: flatSeven, velocity: 0.78, durationSteps: 0.85 };
        if (pos16 === 15) return { midi: approachNote, velocity: 0.9, durationSteps: 0.9 };
        return null;
      }
      if (pos16 === 0) return { midi: root, velocity: 0.98, durationSteps: 1.5 }; // Thumb
      if (pos16 === 2) return { midi: root, velocity: 0.4, durationSteps: 0.65, isGhost: true }; // Dead thump
      if (pos16 === 3) return { midi: octave, velocity: 0.92, durationSteps: 0.95 }; // Pop!
      if (pos16 === 6) return { midi: root, velocity: 0.82, durationSteps: 1.2 };
      if (pos16 === 7) return { midi: isAltBar ? clampBassMidi(octave + 2) : octave, velocity: 0.86, durationSteps: 0.85 };
      if (pos16 === 10) return { midi: root, velocity: 0.9, durationSteps: 1.4 };
      if (pos16 === 12) return { midi: fifth, velocity: 0.76, durationSteps: 0.9 };
      if (pos16 === 14) return { midi: flatSeven, velocity: 0.9, durationSteps: 1.1 }; // Pop b7!
      return null;
    }
    if (subInBeat === 0) return { midi: root, velocity: 0.94, durationSteps: 0.8 };
    if (subInBeat === stepsPerBeat - 1) return { midi: octave, velocity: 0.88, durationSteps: 0.75 };
    return null;
  }

  // ── 8. DISCO OCTAVES ──
  if (style === 'disco_octaves') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      const isUp = subBeatInGroup === 2;
      return {
        midi: subBeatInGroup === 1 ? root : isUp ? octave : root,
        velocity: isUp ? 0.86 : 0.82,
        durationSteps: stepsPerBeat * 0.82,
      };
    }

    if (stepsPerBeat === 4) {
      if (isFillBar && isLastBeatOfBar) {
        const fill = [root, octave, flatSeven, approachNote];
        return {
          midi: fill[subInBeat % 4],
          velocity: subInBeat % 2 === 1 ? 0.9 : 0.76,
          durationSteps: 0.88,
        };
      }
      if (stepInChord % 2 === 0) {
        const isUpbeat = subInBeat === 2;
        return {
          midi: isUpbeat ? octave : root,
          velocity: isUpbeat ? 0.9 : beatInChord === 0 ? 0.92 : 0.78,
          durationSteps: isUpbeat ? 1.55 : 1.35,
        };
      }
      // Subtle 16th ghost push on '&-a' in alternate bars
      if (isAltBar && beatInChord === 3 && subInBeat === 3) {
        return { midi: approachNote, velocity: 0.72, durationSteps: 0.85 };
      }
      return null;
    }
    if (stepsPerBeat === 2) {
      const isUp = subInBeat === 1;
      return {
        midi: isUp ? octave : root,
        velocity: isUp ? 0.88 : 0.82,
        durationSteps: 0.85,
      };
    }
    return subInBeat === 0 ? { midi: root, velocity: 0.88, durationSteps: 0.9 } : null;
  }

  // ── 9. BOSSA NOVA ──
  if (style === 'bossa_latin') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          midi: compoundGroupIdx % 2 === 0 ? root : fifth,
          velocity: compoundGroupIdx === 0 ? 0.9 : 0.8,
          durationSteps: stepsPerBeat * 1.9,
        };
      }
      if (subBeatInGroup === 2) {
        return {
          midi: isFillBar && isLastBeatOfBar ? approachNote : root,
          velocity: 0.68,
          durationSteps: stepsPerBeat * 0.9,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { midi: root, velocity: 0.9, durationSteps: 5.2 };
      if (pos16 === 6) return { midi: fifth, velocity: 0.7, durationSteps: 1.75 };
      if (pos16 === 8) return { midi: isAltBar ? third : fifth, velocity: 0.84, durationSteps: 5.2 };
      if (pos16 === 14) {
        return {
          midi: isFillBar ? approachNote : root,
          velocity: isFillBar ? 0.8 : 0.68,
          durationSteps: 1.75,
        };
      }
      return null;
    }
    if (subInBeat === 0) {
      const midi = beatInChord % 2 === 0 ? root : fifth;
      return { midi, velocity: beatInChord === 0 ? 0.88 : 0.76, durationSteps: stepsPerBeat * 1.4 };
    }
    return null;
  }

  // ── 10. LATIN SALSA TUMBAO ──
  if (style === 'latin_tumbao') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (beatInChord === 0) return { midi: root, velocity: 0.88, durationSteps: stepsPerBeat * 1.6 };
      if (subBeatInGroup === 2) {
        return {
          midi: beatInChord === chordTotalBeats - 1 && !nextChord.isNoChord ? nextRoot : fifth,
          velocity: 0.84,
          durationSteps: stepsPerBeat * 1.4,
        };
      }
      return null;
    }

    // Classic Afro-Cuban Tumbao: anticipates beat 3 (step 6) and beat 1 (step 14)
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0 && stepInChord === 0) {
        return { midi: root, velocity: 0.88, durationSteps: 3.5 };
      }
      if (pos16 === 6) return { midi: fifth, velocity: 0.84, durationSteps: 4.8 };
      if (pos16 === 12) return { midi: isAltBar ? third : octave, velocity: 0.78, durationSteps: 1.7 };
      if (pos16 === 14) {
        return {
          midi: !nextChord.isNoChord ? nextRoot : root,
          velocity: 0.92,
          durationSteps: 3.6,
        };
      }
      return null;
    }
    if (subInBeat === 0) {
      return {
        midi: beatInChord % 2 === 0 ? root : fifth,
        velocity: 0.86,
        durationSteps: stepsPerBeat * 1.2,
      };
    }
    return null;
  }

  // ── 11. REGGAE DUB ──
  if (style === 'reggae_dub') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.7 };
      if (subBeatInGroup === 2 && isAltBar) return { midi: fifth, velocity: 0.74, durationSteps: stepsPerBeat * 0.9 };
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (isFillBar && pos16 >= 12) {
        if (pos16 === 12) return { midi: fifth, velocity: 0.82, durationSteps: 1.4 };
        if (pos16 === 14) return { midi: flatSeven, velocity: 0.78, durationSteps: 1.4 };
        return null;
      }
      if (pos16 === 0) return { midi: root, velocity: 0.94, durationSteps: 3.4 };
      if (pos16 === 6) return { midi: fifth, velocity: 0.74, durationSteps: 1.8 };
      if (pos16 === 8 && !isAltBar) return { midi: root, velocity: 0.86, durationSteps: 2.2 };
      if (pos16 === 10 && isAltBar) return { midi: third, velocity: 0.78, durationSteps: 2.0 };
      if (pos16 === 14) return { midi: root, velocity: 0.7, durationSteps: 1.4 };
      return null;
    }
    if (stepsPerBeat >= 2) {
      if (beatInChord === 0 && subInBeat === 0) {
        return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.1 };
      }
      if (beatInChord % 2 === 1 && subInBeat === Math.floor(stepsPerBeat / 2)) {
        return { midi: fifth, velocity: 0.76, durationSteps: stepsPerBeat * 0.9 };
      }
      if (beatInChord === 2 && subInBeat === 0) {
        return { midi: root, velocity: 0.86, durationSteps: stepsPerBeat * 0.85 };
      }
    } else if (beatInChord % 2 === 0) {
      return { midi: root, velocity: 0.88, durationSteps: 1.2 };
    }
    return null;
  }

  // ── 12. ROOT–FIFTH (Pop / Ballad / Waltz / 6-8 / 12-8 Standard) ──
  if (isCompound) {
    if (subInBeat !== 0) return null;
    if (subBeatInGroup === 0) {
      const midi = compoundGroupIdx % 2 === 0 ? root : fifth;
      return {
        midi,
        velocity: compoundGroupIdx === 0 ? 0.92 : 0.82,
        durationSteps: stepsPerBeat * 2.4,
      };
    }
    if (subBeatInGroup === 2 && chordTotalBeats >= 3) {
      const isChordEnd = beatInChord === chordTotalBeats - 1 && !nextChord.isNoChord;
      return {
        midi: isChordEnd && (isFillBar || isAltBar) ? approachNote : root,
        velocity: 0.68,
        durationSteps: stepsPerBeat * 0.9,
      };
    }
    return null;
  }

  if (subInBeat !== 0) {
    if (
      stepsPerBeat === 4 &&
      beatInChord === 1 &&
      subInBeat === 2 &&
      chordTotalBeats >= 3
    ) {
      return { midi: root, velocity: 0.64, durationSteps: 1.5 };
    }
    if (isFillBar && isLastBeatOfBar && stepsPerBeat === 4 && subInBeat === 2) {
      return { midi: approachNote, velocity: 0.76, durationSteps: 1.6 };
    }
    return null;
  }

  if (beatInChord === 0) {
    return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.75 };
  }
  if (beatsPerBar === 3 && beatInChord === 2) {
    return {
      midi: isFillBar ? approachNote : fifth,
      velocity: 0.74,
      durationSteps: stepsPerBeat * 0.95,
    };
  }
  if (beatInChord === 2 && chordTotalBeats >= 3) {
    return { midi: fifth, velocity: 0.8, durationSteps: stepsPerBeat * 1.65 };
  }
  if (beatInChord === 3 && chordTotalBeats >= 4 && !nextChord.isNoChord) {
    return {
      midi: isFillBar || isAltBar ? approachNote : fifth,
      velocity: 0.72,
      durationSteps: stepsPerBeat * 0.9,
    };
  }
  return null;
}

export interface CompStepEvent {
  notes: number[];
  velocity: number;
  durationSteps: number;
  /** Guitar strum or piano roll direction */
  strumDir?: 'down' | 'up';
  /** Custom per-note roll spread in seconds (e.g. 0.015s for lush Neo-Soul roll) */
  rollSpread?: number;
  /** Percussive ghost chuck / grace chord */
  isGhost?: boolean;
}

/**
 * Generates expressive, bar-aware chord comping / strumming / arpeggio / montuno events.
 * Supports 12 styles, multi-bar rhythmic cells, strum directions, ghost chucks & turnaround fills.
 */
export function getCompEventForStep(params: {
  voicing: number[];
  style: Exclude<CompingPatternStyle, 'auto'>;
  stepInChord: number;
  chordTotalSteps: number;
  stepInBar?: number;
  stepsPerBeat: number;
  beatsPerBar?: number;
  beatUnit?: 4 | 8 | 16;
  barIndex?: number;
  rhythmVariation?: number;
  isFillBar?: boolean;
}): CompStepEvent | null {
  const {
    voicing,
    style,
    stepInChord,
    chordTotalSteps,
    stepInBar,
    stepsPerBeat,
    beatsPerBar = 4,
    beatUnit = 4,
    barIndex = 0,
    isFillBar = false,
  } = params;
  if (voicing.length === 0) return null;

  const beatInChord = Math.floor(stepInChord / stepsPerBeat);
  const subInBeat = stepInChord % stepsPerBeat;
  const isAltBar = barIndex % 2 === 1;
  const cell = barIndex % 4;
  const isCompound = beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0;
  const barBeat = Math.floor((stepInBar ?? stepInChord) / stepsPerBeat);
  const subBeatInGroup = isCompound ? barBeat % 3 : beatInChord % 3;
  const compoundGroupIdx = isCompound ? Math.floor(barBeat / 3) : Math.floor(beatInChord / 3);

  // Helper: upper 3 notes for light responsive hits / guitar chops
  const upperNotes = voicing.length > 3 ? voicing.slice(1) : voicing;

  // Catch mid-group chord changes smoothly in compound meters while keeping bar alignment
  if (
    isCompound &&
    style !== 'pad_whole' &&
    style !== 'reggae_skank' &&
    style !== 'funk_stabs' &&
    style !== 'arpeggio' &&
    stepInChord === 0 &&
    subInBeat === 0 &&
    subBeatInGroup !== 0
  ) {
    return {
      notes: voicing,
      velocity: 0.74,
      durationSteps: stepsPerBeat * (subBeatInGroup === 1 ? 1.6 : 0.9),
      rollSpread: 0.009,
    };
  }

  // ── 1. PAD WHOLE ──
  if (style === 'pad_whole') {
    if (stepInChord === 0) {
      return {
        notes: voicing,
        velocity: 0.72,
        durationSteps: Math.max(1, chordTotalSteps - 0.15),
        rollSpread: 0.008,
      };
    }
    return null;
  }

  // ── 2. JAZZ COMPING (4 rotating Red Garland / Bill Evans cells!) ──
  if (style === 'jazz_comp') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          notes: compoundGroupIdx % 2 === 0 ? voicing : upperNotes,
          velocity: compoundGroupIdx === 0 ? 0.84 : 0.74,
          durationSteps: stepsPerBeat * 1.9,
          rollSpread: 0.008,
        };
      }
      if (subBeatInGroup === 2 && (isAltBar || isFillBar || compoundGroupIdx % 2 === 1)) {
        return {
          notes: upperNotes,
          velocity: 0.68,
          durationSteps: stepsPerBeat * 0.9,
        };
      }
      return null;
    }

    if (stepsPerBeat === 3) {
      const cycle = beatsPerBar === 3 ? 9 : 12;
      const pos = stepInChord % cycle;
      if (beatsPerBar === 3) {
        // Jazz Waltz 3/4 comping
        if (pos === 0) return { notes: voicing, velocity: 0.82, durationSteps: 2.4, rollSpread: 0.007 };
        if (pos === 5 && !isAltBar) return { notes: upperNotes, velocity: 0.64, durationSteps: 1.8 };
        if (pos === 8 && (isAltBar || isFillBar)) {
          return { notes: voicing, velocity: 0.74, durationSteps: 1.5 };
        }
        return null;
      }
      // 4/4 Swing Triplets: 4 distinct comping rhythms across bars
      if (cell === 0) {
        if (pos === 0) return { notes: voicing, velocity: 0.84, durationSteps: 2.5, rollSpread: 0.007 };
        if (pos === 5) return { notes: upperNotes, velocity: 0.66, durationSteps: 1.6 };
        if (pos === 11) return { notes: voicing, velocity: 0.72, durationSteps: 1.4 };
      } else if (cell === 1) {
        if (pos === 2) return { notes: upperNotes, velocity: 0.64, durationSteps: 2.2 };
        if (pos === 6) return { notes: voicing, velocity: 0.8, durationSteps: 2.4, rollSpread: 0.006 };
        if (pos === 11 && isFillBar) return { notes: voicing, velocity: 0.78, durationSteps: 1.2 };
      } else if (cell === 2) {
        if (pos === 0) return { notes: voicing, velocity: 0.82, durationSteps: 3.2, rollSpread: 0.008 };
        if (pos === 8) return { notes: upperNotes, velocity: 0.68, durationSteps: 2.0 };
      } else {
        if (pos === 0) return { notes: voicing, velocity: 0.78, durationSteps: 1.8 };
        if (pos === 5) return { notes: voicing, velocity: 0.74, durationSteps: 2.4 };
        if (pos === 9 && isFillBar) return { notes: upperNotes, velocity: 0.7, durationSteps: 1.2 };
        if (pos === 11) return { notes: voicing, velocity: 0.82, durationSteps: 1.4 };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (cell === 0 || cell === 2) {
        if (pos16 === 0) return { notes: voicing, velocity: 0.84, durationSteps: 3.2, rollSpread: 0.008 };
        if (pos16 === 6) return { notes: upperNotes, velocity: 0.68, durationSteps: 2.2 };
        if (pos16 === 14) return { notes: voicing, velocity: 0.72, durationSteps: 1.6 };
      } else {
        if (pos16 === 2) return { notes: upperNotes, velocity: 0.66, durationSteps: 2.4 };
        if (pos16 === 8) return { notes: voicing, velocity: 0.8, durationSteps: 2.6, rollSpread: 0.007 };
        if (pos16 === 14 && (isFillBar || cell === 3)) {
          return { notes: voicing, velocity: 0.76, durationSteps: 1.5 };
        }
      }
      return null;
    }

    if (stepsPerBeat === 2) {
      const pos8 = stepInChord % 8;
      if (pos8 === 0) return { notes: voicing, velocity: 0.82, durationSteps: 1.6 };
      if (pos8 === (isAltBar ? 5 : 3)) return { notes: upperNotes, velocity: 0.7, durationSteps: 1.3 };
      if (pos8 === 7 && isFillBar) return { notes: voicing, velocity: 0.76, durationSteps: 0.9 };
      return null;
    }

    if (beatInChord === 0) {
      return { notes: voicing, velocity: 0.8, durationSteps: 1.5 };
    }
    return null;
  }

  // ── 3. NEO-SOUL RUB / ROLLED CHORDS ──
  if (style === 'neo_soul_rub') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (barBeat % 6 === 0) {
        return {
          notes: voicing,
          velocity: 0.84,
          durationSteps: stepsPerBeat * 2.8,
          rollSpread: 0.016,
        };
      }
      if (barBeat % 6 === 3) {
        return {
          notes: voicing,
          velocity: 0.74,
          durationSteps: stepsPerBeat * 2.4,
          rollSpread: 0.013,
        };
      }
      if (subBeatInGroup === 2) {
        return {
          notes: upperNotes,
          velocity: isFillBar ? 0.78 : 0.56,
          durationSteps: stepsPerBeat * 0.9,
          rollSpread: 0.009,
          isGhost: !isFillBar,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) {
        return {
          notes: voicing,
          velocity: 0.84,
          durationSteps: 5.5,
          rollSpread: 0.016, // Lush neo-soul Rhodes chord roll!
        };
      }
      if (pos16 === 6) {
        return {
          notes: upperNotes,
          velocity: 0.54,
          durationSteps: 1.5,
          rollSpread: 0.009,
          isGhost: true,
        };
      }
      if (pos16 === 10) {
        return {
          notes: voicing,
          velocity: 0.74,
          durationSteps: 3.4,
          rollSpread: 0.013,
        };
      }
      if (pos16 === 14 && (isAltBar || isFillBar)) {
        return {
          notes: upperNotes,
          velocity: isFillBar ? 0.82 : 0.64,
          durationSteps: 1.8,
          rollSpread: 0.01,
        };
      }
      return null;
    }
    if (stepInChord === 0) {
      return {
        notes: voicing,
        velocity: 0.82,
        durationSteps: Math.max(1.5, chordTotalSteps * 0.65),
        rollSpread: 0.015,
      };
    }
    if (beatInChord === 2 && subInBeat === 0) {
      return { notes: upperNotes, velocity: 0.68, durationSteps: stepsPerBeat * 1.4, rollSpread: 0.01 };
    }
    return null;
  }

  // ── 4. BLUES SHUFFLE COMPING ──
  if (style === 'blues_shuffle_comp') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          notes: voicing,
          velocity: compoundGroupIdx % 2 === 0 ? 0.86 : 0.78,
          durationSteps: stepsPerBeat * 1.85,
          rollSpread: 0.007,
        };
      }
      if (subBeatInGroup === 2) {
        return {
          notes: isFillBar ? voicing : upperNotes,
          velocity: isFillBar ? 0.84 : 0.68,
          durationSteps: stepsPerBeat * 0.85,
          strumDir: 'up',
        };
      }
      return null;
    }

    if (stepsPerBeat === 3) {
      const pos12 = stepInChord % 12;
      if (pos12 === 0) return { notes: voicing, velocity: 0.86, durationSteps: 2.2, rollSpread: 0.006 };
      if (pos12 === 5) return { notes: upperNotes, velocity: 0.72, durationSteps: 1.2 };
      if (pos12 === 6 && isAltBar) return { notes: voicing, velocity: 0.68, durationSteps: 1.6 };
      if (pos12 === 11) {
        return {
          notes: voicing,
          velocity: isFillBar ? 0.88 : 0.74,
          durationSteps: 1.1,
          strumDir: 'up',
        };
      }
      return null;
    }
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.86, durationSteps: 2.6 };
      if (pos16 === 6) return { notes: upperNotes, velocity: 0.72, durationSteps: 1.4 };
      if (pos16 === 11) return { notes: voicing, velocity: 0.76, durationSteps: 1.4 };
      if (pos16 === 14 && isFillBar) return { notes: voicing, velocity: 0.84, durationSteps: 1.3 };
      return null;
    }
    return subInBeat === 0
      ? { notes: voicing, velocity: beatInChord % 2 === 0 ? 0.82 : 0.66, durationSteps: stepsPerBeat * 0.75 }
      : null;
  }

  // ── 5. GOSPEL / SOUL HAMMOND B3 ORGAN ──
  if (style === 'gospel_organ') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          notes: voicing,
          velocity: compoundGroupIdx % 2 === 0 ? 0.82 : 0.74,
          durationSteps: stepsPerBeat * 2.65,
          rollSpread: 0.013,
        };
      }
      if (subBeatInGroup === 2 && (isAltBar || isFillBar)) {
        return {
          notes: upperNotes,
          velocity: isFillBar ? 0.82 : 0.66,
          durationSteps: stepsPerBeat * 0.9,
          rollSpread: 0.008,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) {
        return { notes: voicing, velocity: 0.8, durationSteps: 5.4, rollSpread: 0.014 };
      }
      if (pos16 === 6) {
        return { notes: upperNotes, velocity: 0.62, durationSteps: 1.5, rollSpread: 0.008 };
      }
      if (pos16 === 8) {
        return { notes: voicing, velocity: 0.76, durationSteps: 4.4, rollSpread: 0.012 };
      }
      if (pos16 === 13 && (isAltBar || isFillBar)) {
        return { notes: upperNotes, velocity: 0.68, durationSteps: 0.9 };
      }
      if (pos16 === 14 && isFillBar) {
        return { notes: voicing, velocity: 0.84, durationSteps: 1.7, rollSpread: 0.01 };
      }
      return null;
    }
    if (subInBeat === 0 && (beatInChord === 0 || beatInChord === 2)) {
      return {
        notes: voicing,
        velocity: beatInChord === 0 ? 0.8 : 0.72,
        durationSteps: stepsPerBeat * 1.85,
        rollSpread: 0.012,
      };
    }
    return null;
  }

  // ── 6. POP QUARTERS (and Compound Pulse Chords in 6/8 & 12/8) ──
  if (style === 'pop_quarters') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          notes: compoundGroupIdx % 2 === 0 ? voicing : upperNotes,
          velocity: compoundGroupIdx === 0 ? 0.86 : 0.74,
          durationSteps: stepsPerBeat * 2.5,
          rollSpread: 0.006,
        };
      }
      if (subBeatInGroup === 2 && isFillBar) {
        return {
          notes: upperNotes,
          velocity: 0.72,
          durationSteps: stepsPerBeat * 0.85,
          rollSpread: 0.005,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4 && isFillBar && stepInChord % 16 === 14) {
      return { notes: voicing, velocity: 0.82, durationSteps: 1.8, rollSpread: 0.006 };
    }
    if (subInBeat === 0) {
      const vel =
        beatInChord === 0
          ? 0.86
          : beatInChord === 2
            ? 0.76
            : isAltBar
              ? 0.68
              : 0.62;
      return {
        notes: beatInChord % 2 === 1 ? upperNotes : voicing,
        velocity: vel,
        durationSteps: stepsPerBeat * 0.82,
        rollSpread: 0.005,
      };
    }
    return null;
  }

  // ── 7. ACOUSTIC GUITAR STRUM (D – D U – U D U / 6-8 D . U D . U) ──
  if (style === 'acoustic_strum') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return {
          notes: compoundGroupIdx % 2 === 0 ? voicing : upperNotes,
          velocity: compoundGroupIdx === 0 ? 0.86 : 0.76,
          durationSteps: stepsPerBeat * 1.85,
          strumDir: 'down',
          rollSpread: 0.012,
        };
      }
      if (subBeatInGroup === 1) {
        return isAltBar && compoundGroupIdx % 2 === 1
          ? {
              notes: upperNotes,
              velocity: 0.52,
              durationSteps: stepsPerBeat * 0.85,
              strumDir: 'up',
              rollSpread: 0.008,
            }
          : null;
      }
      return {
        notes: upperNotes,
        velocity: 0.68,
        durationSteps: stepsPerBeat * 0.88,
        strumDir: 'up',
        rollSpread: 0.009,
      };
    }

    if (beatsPerBar === 3) {
      // Waltz strum: Beat 1 Down, Beat 2 Down, Beat 3 Down + swung '&' Up
      if (subInBeat === 0) {
        return {
          notes: beatInChord === 0 ? voicing : upperNotes,
          velocity: beatInChord === 0 ? 0.86 : 0.68,
          durationSteps: stepsPerBeat * 0.95,
          strumDir: 'down',
          rollSpread: 0.012,
        };
      }
      const waltzUpSub = stepsPerBeat === 3 ? 2 : Math.floor(stepsPerBeat / 2);
      if (beatInChord === 2 && stepsPerBeat >= 2 && subInBeat === waltzUpSub) {
        return {
          notes: upperNotes,
          velocity: 0.6,
          durationSteps: stepsPerBeat * 0.55,
          strumDir: 'up',
          rollSpread: 0.009,
        };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.88, durationSteps: 3.6, strumDir: 'down', rollSpread: 0.013 };
      if (pos16 === 4) return { notes: voicing, velocity: 0.78, durationSteps: 1.9, strumDir: 'down', rollSpread: 0.011 };
      if (pos16 === 6) return { notes: upperNotes, velocity: 0.66, durationSteps: 3.2, strumDir: 'up', rollSpread: 0.009 };
      if (pos16 === 10) return { notes: upperNotes, velocity: 0.72, durationSteps: 1.9, strumDir: 'up', rollSpread: 0.009 };
      if (pos16 === 12) return { notes: voicing, velocity: 0.8, durationSteps: 1.8, strumDir: 'down', rollSpread: 0.011 };
      if (pos16 === 14) return { notes: upperNotes, velocity: isFillBar ? 0.78 : 0.64, durationSteps: 1.7, strumDir: 'up', rollSpread: 0.009 };
      if (pos16 === 15 && isFillBar) return { notes: upperNotes, velocity: 0.56, durationSteps: 0.8, strumDir: 'down', rollSpread: 0.007, isGhost: true };
      return null;
    }

    if (stepsPerBeat === 2) {
      const pos8 = stepInChord % 8;
      if (pos8 === 0) return { notes: voicing, velocity: 0.86, durationSteps: 1.8, strumDir: 'down', rollSpread: 0.013 };
      if (pos8 === 2) return { notes: voicing, velocity: 0.76, durationSteps: 0.95, strumDir: 'down', rollSpread: 0.011 };
      if (pos8 === 3) return { notes: upperNotes, velocity: 0.66, durationSteps: 1.6, strumDir: 'up', rollSpread: 0.009 };
      if (pos8 === 5) return { notes: upperNotes, velocity: 0.7, durationSteps: 0.95, strumDir: 'up', rollSpread: 0.009 };
      if (pos8 === 6) return { notes: voicing, velocity: 0.78, durationSteps: 0.95, strumDir: 'down', rollSpread: 0.011 };
      if (pos8 === 7) return { notes: upperNotes, velocity: 0.64, durationSteps: 0.9, strumDir: 'up', rollSpread: 0.009 };
      return null;
    }

    return subInBeat === 0
      ? { notes: voicing, velocity: 0.82, durationSteps: stepsPerBeat * 0.9, strumDir: 'down', rollSpread: 0.012 }
      : null;
  }

  // ── 8. FUNK STABS (with percussive ghost chucks & alternating strums) ──
  if (style === 'funk_stabs') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0 && compoundGroupIdx % 2 === 1) {
        return { notes: voicing, velocity: 0.82, durationSteps: stepsPerBeat * 0.85, strumDir: 'down', rollSpread: 0.006 };
      }
      if (subBeatInGroup === 2) {
        return { notes: upperNotes, velocity: 0.7, durationSteps: stepsPerBeat * 0.7, strumDir: 'up', rollSpread: 0.005 };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.88, durationSteps: 1.25, strumDir: 'down', rollSpread: 0.006 };
      if (pos16 === 2 && isAltBar) return { notes: upperNotes, velocity: 0.42, durationSteps: 0.55, strumDir: 'up', isGhost: true };
      if (pos16 === 4) return { notes: upperNotes, velocity: 0.74, durationSteps: 0.85, strumDir: 'down', rollSpread: 0.006 };
      if (pos16 === 7) return { notes: upperNotes, velocity: 0.68, durationSteps: 0.78, strumDir: 'up', rollSpread: 0.005 };
      if (pos16 === 10) return { notes: voicing, velocity: 0.84, durationSteps: 1.2, strumDir: 'down', rollSpread: 0.006 };
      if (pos16 === 12 && isFillBar) return { notes: upperNotes, velocity: 0.8, durationSteps: 0.75, strumDir: 'down' };
      if (pos16 === 14) return { notes: upperNotes, velocity: isFillBar ? 0.86 : 0.68, durationSteps: 0.82, strumDir: 'up', rollSpread: 0.005 };
      if (pos16 === 15 && isFillBar) return { notes: upperNotes, velocity: 0.76, durationSteps: 0.75, strumDir: 'down' };
      return null;
    }
    if (subInBeat === Math.floor(stepsPerBeat / 2)) {
      return { notes: upperNotes, velocity: 0.78, durationSteps: 0.85, strumDir: 'up', rollSpread: 0.006 };
    }
    return null;
  }

  // ── 9. BOSSA COMPING (Authentic 2-Bar Clave Cycle) ──
  if (style === 'bossa_comp') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 0) {
        return { notes: voicing, velocity: 0.8, durationSteps: stepsPerBeat * 1.7, rollSpread: 0.009 };
      }
      if (subBeatInGroup === 2) {
        return { notes: upperNotes, velocity: 0.66, durationSteps: stepsPerBeat * 0.9, rollSpread: 0.008 };
      }
      return null;
    }

    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (!isAltBar) {
        // Bar A: 1, 1-a, 2-&, 3-&
        if (pos16 === 0) return { notes: voicing, velocity: 0.82, durationSteps: 2.5, rollSpread: 0.009 };
        if (pos16 === 3) return { notes: upperNotes, velocity: 0.64, durationSteps: 1.9, rollSpread: 0.008 };
        if (pos16 === 6) return { notes: voicing, velocity: 0.76, durationSteps: 2.6, rollSpread: 0.009 };
        if (pos16 === 10) return { notes: upperNotes, velocity: 0.68, durationSteps: 2.2, rollSpread: 0.008 };
        if (pos16 === 14) return { notes: voicing, velocity: 0.72, durationSteps: 1.8, rollSpread: 0.008 };
      } else {
        // Bar B: 1-&, 2-&, 3, 4-&
        if (pos16 === 2) return { notes: upperNotes, velocity: 0.68, durationSteps: 2.2, rollSpread: 0.008 };
        if (pos16 === 6) return { notes: voicing, velocity: 0.78, durationSteps: 2.4, rollSpread: 0.009 };
        if (pos16 === 10) return { notes: upperNotes, velocity: 0.66, durationSteps: 1.9, rollSpread: 0.008 };
        if (pos16 === 12) return { notes: voicing, velocity: 0.76, durationSteps: 2.0, rollSpread: 0.009 };
        if (pos16 === 14 && isFillBar) return { notes: upperNotes, velocity: 0.78, durationSteps: 1.6, rollSpread: 0.008 };
      }
      return null;
    }
    if (subInBeat === 0 && beatInChord % 2 === 0) {
      return { notes: voicing, velocity: 0.78, durationSteps: stepsPerBeat * 0.9, rollSpread: 0.008 };
    }
    return null;
  }

  // ── 10. LATIN SALSA MONTUNO ──
  if (style === 'latin_montuno') {
    const lowThumb = [voicing[0]];
    const highPair = voicing.length >= 3 ? voicing.slice(1) : voicing;
    if (isCompound) {
      if (subInBeat !== 0) return null;
      return subBeatInGroup === 0
        ? { notes: lowThumb, velocity: 0.82, durationSteps: stepsPerBeat * 0.9 }
        : { notes: highPair, velocity: 0.78, durationSteps: stepsPerBeat * 0.88 };
    }
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: lowThumb, velocity: 0.84, durationSteps: 1.7 };
      if (pos16 === 2) return { notes: highPair, velocity: 0.8, durationSteps: 1.6 };
      if (pos16 === 4) return { notes: lowThumb, velocity: 0.74, durationSteps: 1.5 };
      if (pos16 === 6) return { notes: highPair, velocity: 0.88, durationSteps: 2.2 }; // Syncopated anticipation!
      if (pos16 === 10) return { notes: lowThumb, velocity: 0.78, durationSteps: 1.6 };
      if (pos16 === 12) return { notes: highPair, velocity: 0.76, durationSteps: 1.5 };
      if (pos16 === 14) return { notes: voicing, velocity: 0.9, durationSteps: 2.0 };
      return null;
    }
    if (stepsPerBeat === 2) {
      const pos8 = stepInChord % 8;
      return pos8 % 2 === 0
        ? { notes: lowThumb, velocity: 0.8, durationSteps: 0.85 }
        : { notes: highPair, velocity: 0.82, durationSteps: 0.85 };
    }
    return subInBeat === 0 ? { notes: voicing, velocity: 0.82, durationSteps: 0.9 } : null;
  }

  // ── 11. REGGAE SKANK ──
  if (style === 'reggae_skank') {
    if (isCompound) {
      if (subInBeat !== 0) return null;
      if (subBeatInGroup === 1 || subBeatInGroup === 2) {
        return {
          notes: voicing,
          velocity: subBeatInGroup === 1 ? 0.82 : 0.68,
          durationSteps: stepsPerBeat * 0.55,
          strumDir: 'up',
          rollSpread: 0.006,
        };
      }
      return null;
    }
    if (stepsPerBeat === 4) {
      if (subInBeat === 2) {
        return {
          notes: voicing,
          velocity: beatInChord % 2 === 1 ? 0.88 : 0.76,
          durationSteps: 1.15,
          strumDir: 'up',
          rollSpread: 0.006,
        };
      }
      // Subtle reggae double-chop bubble on beat 4-a in alternate/fill bars
      if ((isAltBar || isFillBar) && beatInChord === 3 && subInBeat === 3) {
        return {
          notes: upperNotes,
          velocity: 0.62,
          durationSteps: 0.8,
          strumDir: 'down',
          rollSpread: 0.005,
        };
      }
      return null;
    }
    if (stepsPerBeat >= 2) {
      if (subInBeat === Math.floor(stepsPerBeat / 2)) {
        return {
          notes: voicing,
          velocity: beatInChord % 2 === 1 ? 0.86 : 0.74,
          durationSteps: Math.max(0.75, stepsPerBeat * 0.36),
          strumDir: 'up',
          rollSpread: 0.006,
        };
      }
      return null;
    }
    if (beatInChord % 2 === 1) {
      return { notes: voicing, velocity: 0.82, durationSteps: 0.45, strumDir: 'up' };
    }
    return null;
  }

  // ── 12. ARPEGGIO (Musical Wave Pattern across bars & authentic 6/8-12/8 cycles) ──
  if (isCompound) {
    if (subInBeat !== 0) return null;
    // True 6-note compound wave aligned to the bar pulse (low -> mid -> high -> top -> high -> mid)
    const arpOrder =
      voicing.length >= 4
        ? [0, 1, 2, 3, 2, 1]
        : voicing.length === 3
          ? [0, 1, 2, 1, 2, 1]
          : [0, 1, 0, 1, 0, 1];
    const slot = barBeat % 6;
    const noteIdx = stepInChord === 0 ? 0 : arpOrder[slot];
    const note = voicing[Math.min(voicing.length - 1, noteIdx)];
    return {
      notes: isFillBar && barBeat === 0 ? voicing : [note],
      velocity: slot === 0 ? 0.84 : slot === 3 ? 0.78 : 0.64,
      durationSteps: stepsPerBeat * 1.45,
    };
  }

  const arpStep = stepsPerBeat === 4 ? stepInChord % 2 === 0 : true;
  if (!arpStep) return null;
  const arpIdx = stepsPerBeat === 4 ? Math.floor(stepInChord / 2) : stepInChord;
  // Ascending-descending wave instead of rigid wrap-around
  const waveLen = Math.max(1, voicing.length * 2 - 2);
  const wavePos = arpIdx % waveLen;
  const noteIdx = wavePos < voicing.length ? wavePos : waveLen - wavePos;
  const note = voicing[Math.max(0, Math.min(voicing.length - 1, noteIdx))];
  return {
    notes: isFillBar && arpIdx === 0 ? voicing : [note],
    velocity: arpIdx % voicing.length === 0 ? 0.82 : 0.64 + (noteIdx / Math.max(1, voicing.length)) * 0.12,
    durationSteps: stepsPerBeat === 4 ? 2.6 : 1.5,
  };
}
