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
    .trim();
}

export function parseChordSymbol(rawSymbol: string): ParsedChord {
  const symbol = cleanChordParens(rawSymbol.trim());
  const upper = symbol.toUpperCase();
  if (!symbol || upper === 'NC' || upper === 'N.C.' || upper === 'N.C' || symbol === '-' || upper === 'X') {
    return {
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
    // Minor family (supports m7, -7, min7, m6, m6/9, m9, m11, mMaj7, m7b5, m7#5)
    thirdInterval = 3;
    if (q.includes('maj7') || q.includes('^7') || q.includes('δ') || q.includes('Δ')) {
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
    if (q.includes('maj7') || q.includes('^7') || q.includes('δ') || q.includes('Δ')) {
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

  return {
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
}

function semitoneToName(pc: number, preferSharp: boolean): string {
  const norm = ((pc % 12) + 12) % 12;
  return preferSharp ? SHARP_NAMES[norm] : FLAT_NAMES[norm];
}

export function transposeChordSymbol(rawSymbol: string, semitones: number): string {
  if (semitones === 0) return rawSymbol;
  const trimmed = rawSymbol.trim();
  const upper = trimmed.toUpperCase();
  if (!trimmed || upper === 'NC' || upper === 'N.C.' || upper === 'N.C' || trimmed === '-' || upper === 'X') {
    return trimmed;
  }

  const { mainPart, slashBass } = splitTrailingSlashBass(trimmed);
  const match = mainPart.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) return rawSymbol;

  const rootName = `${match[1].toUpperCase()}${match[2] || ''}`;
  const pc = NOTE_TO_SEMITONE[rootName];
  if (pc === undefined) return rawSymbol;

  const nextPc = (((pc + semitones) % 12) + 12) % 12;
  // Prefer musical sharp keys for E/B/F#/A/D, flat keys for F/Bb/Eb/Ab/Db
  const preferSharp =
    semitones > 0
      ? [2, 4, 6, 9, 11].includes(nextPc)
      : [4, 6, 9, 11].includes(nextPc);

  const nextRoot = semitoneToName(nextPc, preferSharp);
  const rest = match[3] || '';

  if (slashBass) {
    const bName = slashBass[0].toUpperCase() + slashBass.slice(1);
    const bPc = NOTE_TO_SEMITONE[bName];
    if (bPc !== undefined) {
      const nextBassPc = (((bPc + semitones) % 12) + 12) % 12;
      return `${nextRoot}${rest}/${semitoneToName(nextBassPc, preferSharp)}`;
    }
  }

  return `${nextRoot}${rest}`;
}

/**
 * Generates smooth voice-led chord voicings centered around middle C..E4 (MIDI 55..72).
 */
export function getChordVoicing(
  chord: ParsedChord,
  prevVoicing: number[] | null,
  registerShift: -1 | 0 | 1 = 0
): number[] {
  if (chord.isNoChord || chord.intervals.length === 0) return [];

  const targetCenter = 63 + registerShift * 7; // ~Eb4 center

  // Build candidate voicings across octaves 3..4 and pick the one closest to prevVoicing (or targetCenter)
  const coreIntervals =
    chord.intervals.length >= 4
      ? chord.intervals.slice(0, 4)
      : [...chord.intervals, chord.intervals[0] + 12];

  // Generate 3 natural inversions
  const candidates: number[][] = [];
  for (let inv = 0; inv < Math.min(3, coreIntervals.length); inv++) {
    const rotated = [
      ...coreIntervals.slice(inv),
      ...coreIntervals.slice(0, inv).map((n) => n + 12),
    ];
    for (const baseOctave of [48, 55, 60]) {
      const notes = rotated
        .map((iv) => baseOctave + chord.rootPc + iv)
        .map((n) => {
          while (n < 48 + registerShift * 7) n += 12;
          while (n > 77 + registerShift * 7) n -= 12;
          return n;
        })
        .sort((a, b) => a - b);

      // Deduplicate pitches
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
    let dist = Math.abs(center - prevCenter) * 1.4 + Math.abs(center - targetCenter) * 0.6;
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
  subdivision: Subdivision
): {
  bass: Exclude<BassPatternStyle, 'auto'>;
  comp: Exclude<CompingPatternStyle, 'auto'>;
} {
  if (kit === 'acoustic' || (swing > 25 && subdivision === '1/8') || subdivision === '1/8T') {
    if (kit === 'hard_rock_80s') {
      return { bass: 'rock_8ths', comp: 'pop_quarters' };
    }
    return { bass: 'walking', comp: 'jazz_comp' };
  }
  if (kit === 'new_wave_reggae') {
    return { bass: 'reggae_dub', comp: 'reggae_skank' };
  }
  if (kit === 'breakbeat' || kit === 'tr808' || kit === 'open_studio') {
    return { bass: 'funk_sync', comp: 'funk_stabs' };
  }
  if (kit === 'tr909' || kit === 'industrial' || kit === 'cr78' || kit === 'mrk2') {
    return { bass: 'funk_sync', comp: 'pad_whole' };
  }
  if (kit === 'grunge_90s' || kit === 'hard_rock_80s') {
    return { bass: 'rock_8ths', comp: 'pop_quarters' };
  }
  if (beatsPerBar === 5 || beatsPerBar === 7) {
    return { bass: 'root_fifth', comp: 'jazz_comp' };
  }
  return { bass: 'root_fifth', comp: 'pop_quarters' };
}

export interface BassStepEvent {
  midi: number;
  velocity: number; // 0..1
  durationSteps: number;
}

/**
 * Generates a musical bass event for a single grid step inside a chord slot.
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
  octaveShift: -1 | 0 | 1;
}): BassStepEvent | null {
  const {
    chord,
    nextChord,
    style,
    stepInChord,
    chordTotalSteps,
    stepsPerBeat,
    octaveShift,
  } = params;

  if (chord.isNoChord) return null;

  // Base bass register: E1 (28) .. Eb2 (39)
  let root = 36 + chord.bassPc + octaveShift * 12;
  if (root > 43 + octaveShift * 12) root -= 12; // keep G#2+ down in E1..G2 sweet spot
  if (root < 26) root += 12;

  const third = 36 + ((chord.rootPc + chord.thirdInterval) % 12) + octaveShift * 12;
  const fifth = 36 + ((chord.rootPc + chord.fifthInterval) % 12) + octaveShift * 12;
  const flatSeven =
    36 +
    ((chord.rootPc + (chord.seventhInterval ?? 10)) % 12) +
    octaveShift * 12;
  const octave = root + 12;

  let nextRoot = 36 + nextChord.bassPc + octaveShift * 12;
  if (nextRoot > 43 + octaveShift * 12) nextRoot -= 12;
  if (nextRoot < 26) nextRoot += 12;

  const beatInChord = Math.floor(stepInChord / stepsPerBeat);
  const subInBeat = stepInChord % stepsPerBeat;
  const chordTotalBeats = Math.max(1, Math.round(chordTotalSteps / stepsPerBeat));

  if (style === 'pedal') {
    if (stepInChord === 0) {
      return { midi: root, velocity: 0.86, durationSteps: Math.max(1, chordTotalSteps - 0.15) };
    }
    return null;
  }

  if (style === 'walking') {
    if (subInBeat !== 0) {
      // Occasional skip-note ghost before beat 1 or beat 3 in swing/triplet feel
      if (
        stepsPerBeat === 3 &&
        subInBeat === 2 &&
        (beatInChord === 1 || beatInChord === 3) &&
        stepInChord % 7 === 0
      ) {
        return { midi: root, velocity: 0.42, durationSteps: 0.8 };
      }
      return null;
    }

    const isLastBeatOfChord = beatInChord === chordTotalBeats - 1;
    let note = root;
    if (beatInChord === 0) {
      note = root;
    } else if (isLastBeatOfChord && chordTotalBeats >= 2 && !nextChord.isNoChord) {
      // Chromatic or dominant leading-tone approach into next chord's root
      const approachFromBelow = nextRoot - 1;
      const approachFromAbove = nextRoot + 1;
      note =
        Math.abs(approachFromBelow - root) <= Math.abs(approachFromAbove - root)
          ? approachFromBelow
          : approachFromAbove;
    } else if (beatInChord % 4 === 1) {
      note = third <= root + 7 ? third : third - 12;
    } else if (beatInChord % 4 === 2) {
      note = fifth <= root + 9 ? fifth : fifth - 12;
    } else {
      note = flatSeven <= root + 11 ? flatSeven : flatSeven - 12;
    }

    return {
      midi: Math.max(24, Math.min(55, note)),
      velocity: beatInChord === 0 ? 0.9 : 0.78,
      durationSteps: stepsPerBeat * 0.9,
    };
  }

  if (style === 'rock_8ths') {
    const eighthStep =
      stepsPerBeat === 4 ? stepInChord % 2 === 0 : subInBeat === 0 || (stepsPerBeat === 3 && subInBeat === 2);
    if (!eighthStep) return null;

    const eighthIdx =
      stepsPerBeat === 4 ? Math.floor(stepInChord / 2) : stepInChord;
    const isLastEighth = stepInChord >= chordTotalSteps - Math.max(1, Math.floor(stepsPerBeat / 2));
    const midi = isLastEighth && chordTotalBeats >= 2 ? fifth - (fifth > root + 7 ? 12 : 0) : root;

    return {
      midi: Math.max(24, Math.min(54, midi)),
      velocity: eighthIdx % 2 === 0 ? 0.88 : 0.72,
      durationSteps: stepsPerBeat === 4 ? 1.75 : 0.9,
    };
  }

  if (style === 'funk_sync') {
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { midi: root, velocity: 0.95, durationSteps: 2.2 };
      if (pos16 === 3) return { midi: root, velocity: 0.62, durationSteps: 1.1 };
      if (pos16 === 6) return { midi: octave, velocity: 0.82, durationSteps: 1.5 };
      if (pos16 === 8) return { midi: fifth <= root + 8 ? fifth : fifth - 12, velocity: 0.78, durationSteps: 1.6 };
      if (pos16 === 10) return { midi: root, velocity: 0.88, durationSteps: 2.0 };
      if (pos16 === 14) return { midi: flatSeven <= root + 11 ? flatSeven : flatSeven - 12, velocity: 0.74, durationSteps: 1.4 };
      return null;
    }
    if (subInBeat === 0 && beatInChord % 2 === 0) {
      return { midi: root, velocity: 0.9, durationSteps: stepsPerBeat * 1.1 };
    }
    if (subInBeat === stepsPerBeat - 1) {
      return { midi: octave, velocity: 0.76, durationSteps: 0.85 };
    }
    return null;
  }

  if (style === 'bossa_latin') {
    // Classic tumbao / bossa dotted-quarter + eighth root-fifth pattern
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { midi: root, velocity: 0.9, durationSteps: 5.2 };
      if (pos16 === 6) return { midi: fifth - (fifth > root + 7 ? 12 : 0), velocity: 0.74, durationSteps: 1.8 };
      if (pos16 === 8) return { midi: fifth - (fifth > root + 7 ? 12 : 0), velocity: 0.84, durationSteps: 5.2 };
      if (pos16 === 14) return { midi: root, velocity: 0.72, durationSteps: 1.8 };
      return null;
    }
    if (subInBeat === 0) {
      const midi = beatInChord % 2 === 0 ? root : fifth - (fifth > root + 7 ? 12 : 0);
      return { midi, velocity: 0.85, durationSteps: stepsPerBeat * 1.4 };
    }
    return null;
  }

  if (style === 'reggae_dub') {
    if (stepsPerBeat >= 2) {
      if (beatInChord === 0 && subInBeat === 0) {
        return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.1 };
      }
      if (beatInChord % 2 === 1 && subInBeat === Math.floor(stepsPerBeat / 2)) {
        return { midi: fifth - (fifth > root + 7 ? 12 : 0), velocity: 0.76, durationSteps: stepsPerBeat * 0.9 };
      }
      if (beatInChord === 2 && subInBeat === 0) {
        return { midi: root, velocity: 0.88, durationSteps: stepsPerBeat * 0.85 };
      }
    } else if (beatInChord % 2 === 0) {
      return { midi: root, velocity: 0.88, durationSteps: 1.2 };
    }
    return null;
  }

  // 'root_fifth' (Pop / Ballad / Standard)
  if (subInBeat !== 0) {
    // Subtle pickup on the '&' before beat 3 in 16th or 8th grids
    if (
      stepsPerBeat === 4 &&
      beatInChord === 1 &&
      subInBeat === 2 &&
      chordTotalBeats >= 3
    ) {
      return { midi: root, velocity: 0.65, durationSteps: 1.5 };
    }
    return null;
  }

  if (beatInChord === 0) {
    return { midi: root, velocity: 0.92, durationSteps: stepsPerBeat * 1.7 };
  }
  if (beatInChord === 2 && chordTotalBeats >= 3) {
    const fMidi = fifth <= root + 8 ? fifth : fifth - 12;
    return { midi: fMidi, velocity: 0.8, durationSteps: stepsPerBeat * 1.7 };
  }
  if (beatInChord === 3 && chordTotalBeats >= 4 && !nextChord.isNoChord) {
    return { midi: fifth <= root + 8 ? fifth : fifth - 12, velocity: 0.72, durationSteps: stepsPerBeat * 0.9 };
  }
  return null;
}

export interface CompStepEvent {
  notes: number[];
  velocity: number;
  durationSteps: number;
}

/**
 * Generates chord comping / arpeggio / skank events for a grid step inside a chord slot.
 */
export function getCompEventForStep(params: {
  voicing: number[];
  style: Exclude<CompingPatternStyle, 'auto'>;
  stepInChord: number;
  chordTotalSteps: number;
  stepsPerBeat: number;
}): CompStepEvent | null {
  const { voicing, style, stepInChord, chordTotalSteps, stepsPerBeat } = params;
  if (voicing.length === 0) return null;

  const beatInChord = Math.floor(stepInChord / stepsPerBeat);
  const subInBeat = stepInChord % stepsPerBeat;

  if (style === 'pad_whole') {
    if (stepInChord === 0) {
      return {
        notes: voicing,
        velocity: 0.72,
        durationSteps: Math.max(1, chordTotalSteps - 0.15),
      };
    }
    return null;
  }

  if (style === 'pop_quarters') {
    if (subInBeat === 0) {
      return {
        notes: voicing,
        velocity: beatInChord === 0 ? 0.84 : beatInChord === 2 ? 0.74 : 0.64,
        durationSteps: stepsPerBeat * 0.82,
      };
    }
    return null;
  }

  if (style === 'jazz_comp') {
    // Classic Red Garland / Charleston syncopated comping
    if (stepsPerBeat === 3) {
      // Triplet grid (swing/shuffle)
      const pos12 = stepInChord % 12;
      if (pos12 === 0) return { notes: voicing, velocity: 0.8, durationSteps: 2.2 };
      if (pos12 === 5) return { notes: voicing, velocity: 0.68, durationSteps: 1.8 };
      if (pos12 === 11) return { notes: voicing, velocity: 0.62, durationSteps: 1.5 };
      return null;
    }
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.82, durationSteps: 3.0 };
      if (pos16 === 6) return { notes: voicing, velocity: 0.7, durationSteps: 2.0 };
      if (pos16 === 14) return { notes: voicing, velocity: 0.62, durationSteps: 1.5 };
      return null;
    }
    if (stepsPerBeat === 2) {
      const pos8 = stepInChord % 8;
      if (pos8 === 0) return { notes: voicing, velocity: 0.82, durationSteps: 1.6 };
      if (pos8 === 3) return { notes: voicing, velocity: 0.7, durationSteps: 1.2 };
      return null;
    }
    if (beatInChord === 0) {
      return { notes: voicing, velocity: 0.8, durationSteps: 1.5 };
    }
    return null;
  }

  if (style === 'funk_stabs') {
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.85, durationSteps: 1.3 };
      if (pos16 === 4) return { notes: voicing, velocity: 0.72, durationSteps: 0.9 };
      if (pos16 === 7) return { notes: voicing, velocity: 0.66, durationSteps: 0.8 };
      if (pos16 === 10) return { notes: voicing, velocity: 0.8, durationSteps: 1.2 };
      if (pos16 === 14) return { notes: voicing, velocity: 0.65, durationSteps: 0.8 };
      return null;
    }
    if (subInBeat === Math.floor(stepsPerBeat / 2)) {
      return { notes: voicing, velocity: 0.76, durationSteps: 0.85 };
    }
    return null;
  }

  if (style === 'bossa_comp') {
    if (stepsPerBeat === 4) {
      const pos16 = stepInChord % 16;
      if (pos16 === 0) return { notes: voicing, velocity: 0.8, durationSteps: 2.4 };
      if (pos16 === 3) return { notes: voicing, velocity: 0.68, durationSteps: 1.8 };
      if (pos16 === 6) return { notes: voicing, velocity: 0.76, durationSteps: 2.2 };
      if (pos16 === 10) return { notes: voicing, velocity: 0.7, durationSteps: 1.8 };
      if (pos16 === 12) return { notes: voicing, velocity: 0.66, durationSteps: 1.8 };
      return null;
    }
    if (subInBeat === 0 && beatInChord % 2 === 0) {
      return { notes: voicing, velocity: 0.78, durationSteps: stepsPerBeat * 0.9 };
    }
    return null;
  }

  if (style === 'reggae_skank') {
    // Classic crisp offbeat upstroke chops on '&' of every beat (or beats 2 & 4)
    if (stepsPerBeat >= 2) {
      if (subInBeat === Math.floor(stepsPerBeat / 2)) {
        return {
          notes: voicing,
          velocity: beatInChord % 2 === 1 ? 0.86 : 0.74,
          durationSteps: Math.max(0.75, stepsPerBeat * 0.36),
        };
      }
      return null;
    }
    if (beatInChord % 2 === 1) {
      return { notes: voicing, velocity: 0.82, durationSteps: 0.45 };
    }
    return null;
  }

  // 'arpeggio'
  const arpStep = stepsPerBeat === 4 ? stepInChord % 2 === 0 : true;
  if (!arpStep) return null;
  const arpIdx = stepsPerBeat === 4 ? Math.floor(stepInChord / 2) : stepInChord;
  const note = voicing[arpIdx % voicing.length];
  return {
    notes: [note],
    velocity: arpIdx % voicing.length === 0 ? 0.82 : 0.68,
    durationSteps: stepsPerBeat === 4 ? 2.4 : 1.4,
  };
}
