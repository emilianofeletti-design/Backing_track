import {
  BackingPreset,
  BackingSection,
  BassInstrumentId,
  BassPatternStyle,
  ChordInstrumentId,
  ChordSlot,
  CompingPatternStyle,
  GuitarInstrumentId,
  MultibandPresetId,
} from '../types/audio';

export interface RawJazzStandardSegment {
  Chords: string;
}

export interface RawJazzStandardSection {
  Label?: string;
  Repeats?: number;
  MainSegment?: RawJazzStandardSegment;
  Endings?: RawJazzStandardSegment[];
}

export interface RawJazzStandard {
  Title: string;
  Composer?: string;
  Key?: string;
  Rhythm?: string;
  TimeSignature?: string;
  Sections: RawJazzStandardSection[];
}

export type StandardCategoryFilter =
  | 'all'
  | 'swing'
  | 'bossa_latin'
  | 'ballad'
  | 'waltz'
  | 'funk_rock';

const JAZZ_STANDARDS_URLS = [
  'https://cdn.jsdelivr.net/gh/mikeoliphant/JazzStandards@main/JazzStandards.json',
  'https://raw.githubusercontent.com/mikeoliphant/JazzStandards/main/JazzStandards.json',
];

let cachedStandards: RawJazzStandard[] | null = null;
let fetchPromise: Promise<RawJazzStandard[]> | null = null;

export async function loadOpenRealBook(): Promise<RawJazzStandard[]> {
  if (cachedStandards) return cachedStandards;
  if (fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    for (const url of JAZZ_STANDARDS_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const json = (await res.json()) as RawJazzStandard[];
        if (Array.isArray(json) && json.length > 0) {
          cachedStandards = json.filter(
            (s) => s && typeof s.Title === 'string' && Array.isArray(s.Sections)
          );
          return cachedStandards;
        }
      } catch {
        // Try next mirror
      }
    }
    throw new Error('Impossibile scaricare la libreria open-source da GitHub.');
  })();

  try {
    return await fetchPromise;
  } catch (err) {
    fetchPromise = null;
    throw err;
  }
}

export function categorizeStandard(s: RawJazzStandard): Exclude<StandardCategoryFilter, 'all'> {
  const r = (s.Rhythm || '').toLowerCase();
  const ts = (s.TimeSignature || '4/4').trim();
  if (ts.startsWith('3/') || r.includes('waltz')) return 'waltz';
  if (r.includes('bossa') || r.includes('latin') || r.includes('samba') || r.includes('afro')) {
    return 'bossa_latin';
  }
  if (r.includes('ballad') || r.includes('medium slow')) return 'ballad';
  if (r.includes('funk') || r.includes('rock') || r.includes('pop') || r.includes('even')) {
    return 'funk_rock';
  }
  return 'swing';
}

function cleanChordToken(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\(([A-G][#b]?[^)]*)\)/g, '')
    .replace(/\(([^)]+)\)/g, '$1')
    .replace(/[()]/g, '')
    .replace(/²/g, '6')
    .replace(/∆/g, 'maj7')
    .replace(/Δ/g, 'maj7')
    .replace(/\^7?/g, 'maj7')
    .replace(/^%$/, '')
    .trim();
  if (!cleaned) return '';
  // Normalize 07 -> dim7 and 0 -> dim for readability
  if (/^[A-G][#b]?07(\/[A-G][#b]?)?$/.test(cleaned)) {
    return cleaned.replace('07', 'dim7');
  }
  if (/^[A-G][#b]?0(\/[A-G][#b]?)?$/.test(cleaned)) {
    return cleaned.replace('0', 'dim');
  }
  return cleaned;
}

function parseBarsString(
  chordsStr: string,
  beatsPerBar: number,
  idPrefix: string,
  fallbackSymbol = 'Cmaj7'
): ChordSlot[] {
  const bars = chordsStr
    .split('|')
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  const slots: ChordSlot[] = [];
  let lastSymbol = fallbackSymbol;
  let idx = 0;

  for (const bar of bars) {
    const rawTokens = bar.split(',').map((t) => cleanChordToken(t));
    const nonEmpty = rawTokens.filter((t) => t.length > 0);

    if (nonEmpty.length === 0) {
      slots.push({
        id: `${idPrefix}-${idx++}`,
        symbol: lastSymbol,
        beats: beatsPerBar,
      });
      continue;
    }

    if (nonEmpty.length === 1) {
      lastSymbol = nonEmpty[0];
      slots.push({
        id: `${idPrefix}-${idx++}`,
        symbol: nonEmpty[0],
        beats: beatsPerBar,
      });
      continue;
    }

    // Split bar evenly across chords (e.g. 2 chords in 4/4 -> 2+2 beats; 3 chords in 4/4 -> 2+1+1 beats)
    const count = Math.min(beatsPerBar, nonEmpty.length);
    const baseBeats = Math.floor(beatsPerBar / count);
    const remainder = beatsPerBar - baseBeats * count;

    for (let i = 0; i < count; i++) {
      const sym = nonEmpty[i] || lastSymbol;
      lastSymbol = sym;
      slots.push({
        id: `${idPrefix}-${idx++}`,
        symbol: sym,
        beats: baseBeats + (i === 0 ? remainder : 0),
      });
    }
  }

  return slots;
}

function mapRhythmToBandStyle(
  rhythmRaw: string,
  beatsPerBar: number,
  beatUnit: 4 | 8 = 4
): {
  drumPresetId: string;
  bpm: number;
  swing: number;
  bassInstrument: BassInstrumentId;
  chordInstrument: ChordInstrumentId;
  guitarInstrument: GuitarInstrumentId;
  bassStyle: BassPatternStyle;
  compingStyle: CompingPatternStyle;
  guitarStyle: CompingPatternStyle;
  guitarVolume: number;
  bandReverbOverride: number;
  multibandPreset: Exclude<MultibandPresetId, 'auto'>;
} {
  const r = rhythmRaw.toLowerCase();

  if (beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0) {
    if (beatsPerBar === 12) {
      const isGospel = r.includes('gospel') || r.includes('soul');
      return {
        drumPresetId: isGospel ? 'gospel-soul-12-8' : 'slow-blues-12-8',
        bpm: 156,
        swing: 0,
        bassInstrument: isGospel ? 'jazz_bass' : 'double_bass',
        chordInstrument: isGospel ? 'hammond_organ' : 'rhodes_73',
        guitarInstrument: isGospel ? 'gretsch_hollow' : 'jazz_guitar',
        bassStyle: 'walking',
        compingStyle: isGospel ? 'neo_soul_rub' : 'blues_shuffle_comp',
        guitarStyle: 'blues_shuffle_comp',
        guitarVolume: 0.62,
        bandReverbOverride: 54,
        multibandPreset: 'warm_jazz',
      };
    }

    const isBluesRock = r.includes('blues') || r.includes('rock');
    return {
      drumPresetId: isBluesRock ? 'blues-rock-6-8' : 'ballad-6-8-soul',
      bpm: 148,
      swing: 0,
      bassInstrument: 'jazz_bass',
      chordInstrument: 'rhodes_73',
      guitarInstrument: isBluesRock ? 'gretsch_hollow' : 'archtop_acoustic',
      bassStyle: 'root_fifth',
      compingStyle: isBluesRock ? 'blues_shuffle_comp' : 'neo_soul_rub',
      guitarStyle: 'arpeggio',
      guitarVolume: 0.64,
      bandReverbOverride: 58,
      multibandPreset: 'ballad_wide',
    };
  }

  if (beatsPerBar === 3 || r.includes('waltz')) {
    return {
      drumPresetId: 'jazz-waltz-3-4',
      bpm: 134,
      swing: 0,
      bassInstrument: 'double_bass',
      chordInstrument: 'upright_piano',
      guitarInstrument: 'jazz_guitar',
      bassStyle: 'walking',
      compingStyle: 'jazz_comp',
      guitarStyle: 'acoustic_strum',
      guitarVolume: 0.54,
      bandReverbOverride: 54,
      multibandPreset: 'warm_jazz',
    };
  }

  if (r.includes('bossa') || r.includes('latin') || r.includes('samba') || r.includes('afro')) {
    return {
      drumPresetId: 'afro-cuban-clave',
      bpm: r.includes('samba') ? 168 : 126,
      swing: 0,
      bassInstrument: 'double_bass',
      chordInstrument: 'grand_piano',
      guitarInstrument: 'archtop_acoustic',
      bassStyle: 'bossa_latin',
      compingStyle: 'pad_whole',
      guitarStyle: 'bossa_comp',
      guitarVolume: 0.72,
      bandReverbOverride: 52,
      multibandPreset: 'warm_jazz',
    };
  }

  if (r.includes('ballad') || r.includes('slow')) {
    return {
      drumPresetId: 'ballad-soft-brushes',
      bpm: 72,
      swing: 8,
      bassInstrument: 'double_bass',
      chordInstrument: 'rhodes_73',
      guitarInstrument: 'jazz_guitar',
      bassStyle: 'root_fifth',
      compingStyle: 'pad_whole',
      guitarStyle: 'arpeggio',
      guitarVolume: 0.52,
      bandReverbOverride: 62,
      multibandPreset: 'ballad_wide',
    };
  }

  if (r.includes('funk')) {
    return {
      drumPresetId: 'funk-pocket',
      bpm: 104,
      swing: 16,
      bassInstrument: 'jazz_bass',
      chordInstrument: 'rhodes_73',
      guitarInstrument: 'funk_guitar',
      bassStyle: 'funk_sync',
      compingStyle: 'neo_soul_rub',
      guitarStyle: 'funk_stabs',
      guitarVolume: 0.76,
      bandReverbOverride: 38,
      multibandPreset: 'punch_funk',
    };
  }

  if (r.includes('rock') || r.includes('pop') || r.includes('even')) {
    return {
      drumPresetId: 'savana-pop-groove',
      bpm: 112,
      swing: 0,
      bassInstrument: 'jazz_bass',
      chordInstrument: 'cp80',
      guitarInstrument: 'gretsch_hollow',
      bassStyle: 'root_fifth',
      compingStyle: 'pop_quarters',
      guitarStyle: 'acoustic_strum',
      guitarVolume: 0.64,
      bandReverbOverride: 44,
      multibandPreset: 'modern_pop',
    };
  }

  if (r.includes('up tempo')) {
    return {
      drumPresetId: 'jazz-swing-ride',
      bpm: 168,
      swing: 0,
      bassInstrument: 'double_bass',
      chordInstrument: 'grand_piano',
      guitarInstrument: 'jazz_guitar',
      bassStyle: 'walking',
      compingStyle: 'jazz_comp',
      guitarStyle: 'pop_quarters',
      guitarVolume: 0.56,
      bandReverbOverride: 48,
      multibandPreset: 'warm_jazz',
    };
  }

  // Medium / Medium Up Swing default
  return {
    drumPresetId: 'jazz-swing-ride',
    bpm: r.includes('medium up') ? 148 : 124,
    swing: 0,
    bassInstrument: 'double_bass',
    chordInstrument: 'grand_piano',
    guitarInstrument: 'jazz_guitar',
    bassStyle: 'walking',
    compingStyle: 'jazz_comp',
    guitarStyle: 'pop_quarters',
    guitarVolume: 0.56,
    bandReverbOverride: 48,
    multibandPreset: 'warm_jazz',
  };
}

export function parseTimeSignatureBeats(ts?: string): { beatsPerBar: number; beatUnit: 4 | 8 } {
  const clean = (ts || '4/4').trim();
  const [numStr, denStr] = clean.split('/');
  const num = parseInt(numStr || '4', 10);
  const den = parseInt(denStr || '4', 10);
  const beatUnit: 4 | 8 = den === 8 ? 8 : 4;
  const maxBeats = beatUnit === 8 ? 12 : 7;
  const beatsPerBar = Number.isNaN(num) ? 4 : Math.max(2, Math.min(maxBeats, num));
  return { beatsPerBar, beatUnit };
}

export function convertStandardToBackingPreset(song: RawJazzStandard): {
  preset: BackingPreset;
  beatsPerBar: number;
  beatUnit: 4 | 8;
} {
  const { beatsPerBar, beatUnit } = parseTimeSignatureBeats(song.TimeSignature);
  const style = mapRhythmToBandStyle(song.Rhythm || 'Medium Swing', beatsPerBar, beatUnit);

  const sections: BackingSection[] = [];
  const slug = song.Title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28);
  let lastChordFallback = song.Key?.trim() || 'Cmaj7';

  song.Sections.forEach((sec, sIdx) => {
    const label = sec.Label ? `Sezione ${sec.Label}` : `Sezione ${sIdx + 1}`;
    const mainStr = sec.MainSegment?.Chords ?? '';
    const endings = sec.Endings ?? [];

    if (endings.length >= 2) {
      // Unroll 1st & 2nd endings cleanly so Band-in-a-Box playback plays exact form
      endings.forEach((endSeg, eIdx) => {
        const combined = [mainStr, endSeg.Chords].filter(Boolean).join('|');
        const chords = parseBarsString(
          combined,
          beatsPerBar,
          `${slug}-s${sIdx}-e${eIdx}`,
          lastChordFallback
        );
        if (chords.length > 0) {
          lastChordFallback = chords[chords.length - 1].symbol;
          sections.push({
            id: `${slug}-sec-${sIdx}-${eIdx}`,
            name: `${label} (${eIdx + 1}° finale)`,
            repeats: 1,
            chords,
          });
        }
      });
    } else {
      const combined = endings.length === 1
        ? [mainStr, endings[0].Chords].filter(Boolean).join('|')
        : mainStr;
      const chords = parseBarsString(
        combined,
        beatsPerBar,
        `${slug}-s${sIdx}`,
        lastChordFallback
      );
      if (chords.length > 0) {
        lastChordFallback = chords[chords.length - 1].symbol;
        // Note: in mikeoliphant/JazzStandards, Repeats: 1 means "repeat once" (play 2x total)
        const totalPlays =
          typeof sec.Repeats === 'number' && sec.Repeats > 0
            ? Math.min(4, sec.Repeats + 1)
            : 1;
        sections.push({
          id: `${slug}-sec-${sIdx}`,
          name: label,
          repeats: totalPlays,
          chords,
        });
      }
    }
  });

  if (sections.length === 0) {
    sections.push({
      id: `${slug}-fallback`,
      name: 'Sezione A',
      repeats: 1,
      chords: [
        { id: `${slug}-f1`, symbol: 'Dm7', beats: beatsPerBar },
        { id: `${slug}-f2`, symbol: 'G7', beats: beatsPerBar },
        { id: `${slug}-f3`, symbol: 'Cmaj7', beats: beatsPerBar },
        { id: `${slug}-f4`, symbol: 'A7', beats: beatsPerBar },
      ],
    });
  }

  const preset: BackingPreset = {
    id: `std-${slug}`,
    name: song.Title,
    genre: `${song.Rhythm || 'Jazz'}${song.Key ? ` · ${song.Key}` : ''}`,
    description: song.Composer
      ? `${song.Composer} — ${song.TimeSignature || '4/4'}`
      : song.TimeSignature || '4/4',
    drumPresetId: style.drumPresetId,
    bpmOverride: style.bpm,
    swingOverride: style.swing,
    bandReverbOverride: style.bandReverbOverride,
    multibandPreset: style.multibandPreset,
    backing: {
      enabled: true,
      transposeSemitones: 0,
      bassEnabled: true,
      bassInstrument: style.bassInstrument,
      bassVolume: 0.9,
      bassMuted: false,
      bassSolo: false,
      bassStyle: style.bassStyle,
      bassOctaveShift: 0,
      chordEnabled: true,
      chordInstrument: style.chordInstrument,
      chordVolume: 0.74,
      chordMuted: false,
      chordSolo: false,
      compingStyle: style.compingStyle,
      chordVoicingRegister: 0,
      guitarEnabled: true,
      guitarInstrument: style.guitarInstrument,
      guitarVolume: style.guitarVolume,
      guitarMuted: false,
      guitarSolo: false,
      guitarStyle: style.guitarStyle,
      guitarVoicingRegister: 0,
      loopSectionId: null,
      sections,
    },
  };

  return { preset, beatsPerBar, beatUnit };
}
