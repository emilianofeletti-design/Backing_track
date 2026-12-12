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
import {
  ParsedMusicXmlScore,
  extractMusicXmlFromArrayBuffer,
  parseMusicXmlScore,
} from './musicXmlLoader';

// ============================================================================
// Shared Types & Caching Helpers
// ============================================================================

export type ExternalScoreSource =
  | 'openewld'
  | 'nottingham'
  | 'improvisor_melody'
  | 'musetrainer';

export interface NottinghamCategoryMeta {
  id: string;
  file: string;
  label: string;
  defaultBpm: number;
}

export interface NottinghamCatalogEntry {
  id: string;
  title: string;
  categoryId: string;
  categoryLabel: string;
  file: string;
  tuneIndex: number; // X: index or sequential index within file
  meter: string;
  keyLabel: string;
  defaultBpm: number;
  rawAbc: string;
}

export interface ImproVisorCatalogEntry {
  id: string;
  title: string;
  artistOrFolder: string;
  kind: 'melody' | 'transcription' | 'solo' | 'imaginary';
  path: string;
}

export interface MuseTrainerCatalogEntry {
  id: string;
  title: string;
  composer: string;
  path: string;
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const IMPROVISOR_TREE_URL =
  'https://api.github.com/repos/Impro-Visor/Impro-Visor/git/trees/master?recursive=1';
const MUSETRAINER_TREE_URL =
  'https://api.github.com/repos/musetrainer/library/git/trees/master?recursive=1';

const IMPROVISOR_CACHE_KEY = 'krono.improVisorTree.v1';
const MUSETRAINER_CACHE_KEY = 'krono.museTrainerTree.v1';

export const NOTTINGHAM_CATEGORIES: NottinghamCategoryMeta[] = [
  { id: 'waltzes', file: 'waltzes.abc', label: 'Valzer (3/4)', defaultBpm: 126 },
  { id: 'jigs', file: 'jigs.abc', label: 'Jigs (6/8)', defaultBpm: 92 },
  { id: 'reelsa-c', file: 'reelsa-c.abc', label: 'Reels A–C', defaultBpm: 120 },
  { id: 'reelsd-g', file: 'reelsd-g.abc', label: 'Reels D–G', defaultBpm: 120 },
  { id: 'reelsh-l', file: 'reelsh-l.abc', label: 'Reels H–L', defaultBpm: 120 },
  { id: 'reelsm-q', file: 'reelsm-q.abc', label: 'Reels M–Q', defaultBpm: 120 },
  { id: 'reelsr-t', file: 'reelsr-t.abc', label: 'Reels R–T', defaultBpm: 120 },
  { id: 'reelsu-z', file: 'reelsu-z.abc', label: 'Reels U–Z', defaultBpm: 120 },
  { id: 'hpps', file: 'hpps.abc', label: 'Hornpipes', defaultBpm: 116 },
  { id: 'ashover', file: 'ashover.abc', label: 'Ashover Folk', defaultBpm: 118 },
  { id: 'playford', file: 'playford.abc', label: 'Playford', defaultBpm: 114 },
  { id: 'morris', file: 'morris.abc', label: 'Morris Dances', defaultBpm: 118 },
  { id: 'slip', file: 'slip.abc', label: 'Slip Jigs (9/8)', defaultBpm: 86 },
  { id: 'xmas', file: 'xmas.abc', label: 'Natale / Carols', defaultBpm: 112 },
];

const nottinghamCategoryCache = new Map<string, NottinghamCatalogEntry[]>();
let improVisorMemoryCache: {
  melodies: ImproVisorCatalogEntry[];
  imaginary: ImproVisorCatalogEntry[];
} | null = null;
let museTrainerMemoryCache: MuseTrainerCatalogEntry[] | null = null;
const rawTextCache = new Map<string, string>();
const museTrainerXmlCache = new Map<string, string>();

function encodeGithubPath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitCamelCaseTitle(raw: string): string {
  return raw
    .replace(/\.ls$/i, '')
    .replace(/\.mxl$/i, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithMirrorsText(urls: string[]): Promise<string> {
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    lastErr instanceof Error ? lastErr.message : 'Errore di rete nel download'
  );
}

// ============================================================================
// Chord Symbol -> MusicXML <harmony> Helper (shared by ABC & Impro-Visor)
// ============================================================================

interface HarmonyXmlParts {
  rootStep: string;
  rootAlter: number;
  kind: string;
  kindText: string;
  bassStep?: string;
  bassAlter?: number;
}

function parseChordSymbolToHarmonyXml(rawSymbol: string): HarmonyXmlParts | null {
  const cleaned = rawSymbol
    .trim()
    .replace(/^NC$/i, '')
    .replace(/^N\.C\.$/i, '')
    .replace(/^\//, '');
  if (!cleaned) return null;

  // Split optional slash bass (e.g. C/E, F9/C, Dm7/G)
  let mainPart = cleaned;
  let bassStep: string | undefined;
  let bassAlter = 0;

  const slashIdx = cleaned.indexOf('/');
  if (slashIdx > 0) {
    mainPart = cleaned.slice(0, slashIdx);
    const bassRaw = cleaned.slice(slashIdx + 1).trim();
    const bassMatch = /^([A-Ga-g])([#b]?)/.exec(bassRaw);
    if (bassMatch) {
      bassStep = bassMatch[1].toUpperCase();
      bassAlter = bassMatch[2] === '#' ? 1 : bassMatch[2] === 'b' ? -1 : 0;
    }
  }

  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(mainPart);
  if (!m) return null;

  const rootStep = m[1].toUpperCase();
  const rootAlter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const rawSuffix = (m[3] || '').trim();

  // Map common Jazz / Impro-Visor / Folk suffixes to MusicXML <kind>
  let kind = 'major';
  let kindText = rawSuffix;

  if (!rawSuffix || rawSuffix === 'maj') {
    kind = 'major';
    kindText = '';
  } else if (/^(m|min|-)$/.test(rawSuffix)) {
    kind = 'minor';
    kindText = 'm';
  } else if (/^(m7b5|min7b5|-7b5|ø|ø7|h|h7|m9b5)$/.test(rawSuffix)) {
    kind = 'half-diminished';
    kindText = 'm7b5';
  } else if (/^(dim7|o7|07)$/.test(rawSuffix)) {
    kind = 'diminished-seventh';
    kindText = 'dim7';
  } else if (/^(dim|o|0)$/.test(rawSuffix)) {
    kind = 'diminished';
    kindText = 'dim';
  } else if (/^(aug|\+)$/.test(rawSuffix)) {
    kind = 'augmented';
    kindText = 'aug';
  } else if (/^(mMaj7|mM7|minMaj7|-M7)$/.test(rawSuffix)) {
    kind = 'major-minor';
    kindText = 'mMaj7';
  } else if (/^(maj13|M13|\^13)$/.test(rawSuffix)) {
    kind = 'major-13th';
    kindText = 'maj13';
  } else if (/^(maj9|M9|\^9)$/.test(rawSuffix)) {
    kind = 'major-ninth';
    kindText = 'maj9';
  } else if (/^(maj7|M7|\^7|Δ7|Δ|maj7#11|M7#11)$/.test(rawSuffix)) {
    kind = 'major-seventh';
    kindText = rawSuffix.includes('#11') ? 'maj7#11' : 'maj7';
  } else if (/^(m13|min13|-13)$/.test(rawSuffix)) {
    kind = 'minor-13th';
    kindText = 'm13';
  } else if (/^(m11|min11|-11)$/.test(rawSuffix)) {
    kind = 'minor-11th';
    kindText = 'm11';
  } else if (/^(m9|min9|-9)$/.test(rawSuffix)) {
    kind = 'minor-ninth';
    kindText = 'm9';
  } else if (/^(m7|min7|-7)$/.test(rawSuffix)) {
    kind = 'minor-seventh';
    kindText = 'm7';
  } else if (/^(m6|min6|-6|m69)$/.test(rawSuffix)) {
    kind = 'minor-sixth';
    kindText = 'm6';
  } else if (/^(6|69)$/.test(rawSuffix)) {
    kind = 'major-sixth';
    kindText = rawSuffix;
  } else if (/^(sus2)$/.test(rawSuffix)) {
    kind = 'suspended-second';
    kindText = 'sus2';
  } else if (/^(sus4|sus|7sus4|7sus|9sus4|13sus4)$/.test(rawSuffix)) {
    kind = 'suspended-fourth';
    kindText = rawSuffix;
  } else if (/^13/.test(rawSuffix)) {
    kind = 'dominant-13th';
    kindText = rawSuffix;
  } else if (/^11/.test(rawSuffix)) {
    kind = 'dominant-11th';
    kindText = rawSuffix;
  } else if (/^9/.test(rawSuffix)) {
    kind = 'dominant-ninth';
    kindText = rawSuffix;
  } else if (/^7/.test(rawSuffix) || rawSuffix.includes('7')) {
    kind = 'dominant';
    kindText = rawSuffix;
  } else if (rawSuffix.startsWith('m') || rawSuffix.startsWith('-')) {
    kind = 'minor';
    kindText = rawSuffix;
  } else {
    kind = 'major';
    kindText = rawSuffix;
  }

  return { rootStep, rootAlter, kind, kindText, bassStep, bassAlter };
}

function renderHarmonyXml(rawSymbol: string): string {
  const h = parseChordSymbolToHarmonyXml(rawSymbol);
  if (!h) return '';
  const rootAlterXml = h.rootAlter ? `<root-alter>${h.rootAlter}</root-alter>` : '';
  const bassXml = h.bassStep
    ? `<bass><bass-step>${h.bassStep}</bass-step>${
        h.bassAlter ? `<bass-alter>${h.bassAlter}</bass-alter>` : ''
      }</bass>`
    : '';
  const textAttr = h.kindText ? ` text="${escapeXml(h.kindText)}"` : '';
  return `<harmony><root><root-step>${h.rootStep}</root-step>${rootAlterXml}</root><kind${textAttr}>${h.kind}</kind>${bassXml}</harmony>`;
}

// ============================================================================
// Quantized Note/Duration -> MusicXML Decomposition (divisions = 24 per quarter)
// ============================================================================

const DIVISIONS = 24; // cleanly divides quarters(24), eighths(12), 16ths(6), 32nds(3), triplets(8, 16, 4)

interface DurationChunk {
  ticks: number;
  type: string;
  dot: boolean;
  triplet?: boolean;
}

const STANDARD_DURATIONS: DurationChunk[] = [
  { ticks: 96, type: 'whole', dot: false },
  { ticks: 72, type: 'half', dot: true },
  { ticks: 48, type: 'half', dot: false },
  { ticks: 36, type: 'quarter', dot: true },
  { ticks: 24, type: 'quarter', dot: false },
  { ticks: 18, type: 'eighth', dot: true },
  { ticks: 16, type: 'quarter', dot: false, triplet: true },
  { ticks: 12, type: 'eighth', dot: false },
  { ticks: 9, type: '16th', dot: true },
  { ticks: 8, type: 'eighth', dot: false, triplet: true },
  { ticks: 6, type: '16th', dot: false },
  { ticks: 4, type: '16th', dot: false, triplet: true },
  { ticks: 3, type: '32nd', dot: false },
];

function decomposeTicks(totalTicks: number): DurationChunk[] {
  const out: DurationChunk[] = [];
  let rem = Math.max(3, Math.round(totalTicks));
  let guard = 0;
  while (rem >= 3 && guard < 8) {
    guard++;
    const match =
      STANDARD_DURATIONS.find((d) => d.ticks <= rem) ??
      STANDARD_DURATIONS[STANDARD_DURATIONS.length - 1];
    out.push(match);
    rem -= match.ticks;
  }
  return out;
}

interface ScoreEvent {
  rest: boolean;
  step?: string;
  alter?: number;
  octave?: number;
  ticks: number;
  chord?: string;
  tieStart?: boolean;
  tieStop?: boolean;
}

function renderScoreEventXml(ev: ScoreEvent): string {
  const chunks = decomposeTicks(ev.ticks);
  let xml = '';
  chunks.forEach((chunk, idx) => {
    const harmonyXml = idx === 0 && ev.chord ? renderHarmonyXml(ev.chord) : '';
    const isStart = (idx === 0 && Boolean(ev.tieStart)) || idx < chunks.length - 1;
    const isStop = (idx === chunks.length - 1 && Boolean(ev.tieStop)) || idx > 0;
    const timeModXml = chunk.triplet
      ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
      : '';

    if (ev.rest || !ev.step) {
      xml += `${harmonyXml}<note><rest/><duration>${chunk.ticks}</duration><type>${chunk.type}</type>${
        chunk.dot ? '<dot/>' : ''
      }${timeModXml}</note>`;
      return;
    }

    const tieXml = `${isStop ? '<tie type="stop"/>' : ''}${
      isStart ? '<tie type="start"/>' : ''
    }`;
    const notationsXml =
      isStart || isStop
        ? `<notations>${isStop ? '<tied type="stop"/>' : ''}${
            isStart ? '<tied type="start"/>' : ''
          }</notations>`
        : '';

    xml += `${harmonyXml}<note><pitch><step>${ev.step}</step>${
      ev.alter ? `<alter>${ev.alter}</alter>` : ''
    }<octave>${ev.octave ?? 4}</octave></pitch><duration>${chunk.ticks}</duration>${tieXml}<type>${
      chunk.type
    }</type>${chunk.dot ? '<dot/>' : ''}${timeModXml}${notationsXml}</note>`;
  });
  return xml;
}

// ============================================================================
// 1. NOTTINGHAM MUSIC DATABASE (jukedeck/nottingham-dataset) — ABC -> MusicXML
// ============================================================================

const ABC_KEY_FIFTHS: Record<string, { fifths: number; mode: 'major' | 'minor' }> = {
  C: { fifths: 0, mode: 'major' },
  G: { fifths: 1, mode: 'major' },
  D: { fifths: 2, mode: 'major' },
  A: { fifths: 3, mode: 'major' },
  E: { fifths: 4, mode: 'major' },
  B: { fifths: 5, mode: 'major' },
  'F#': { fifths: 6, mode: 'major' },
  Gb: { fifths: -6, mode: 'major' },
  Db: { fifths: -5, mode: 'major' },
  Ab: { fifths: -4, mode: 'major' },
  Eb: { fifths: -3, mode: 'major' },
  Bb: { fifths: -2, mode: 'major' },
  F: { fifths: -1, mode: 'major' },
  Am: { fifths: 0, mode: 'minor' },
  Em: { fifths: 1, mode: 'minor' },
  Bm: { fifths: 2, mode: 'minor' },
  'F#m': { fifths: 3, mode: 'minor' },
  'C#m': { fifths: 4, mode: 'minor' },
  'G#m': { fifths: 5, mode: 'minor' },
  Dm: { fifths: -1, mode: 'minor' },
  Gm: { fifths: -2, mode: 'minor' },
  Cm: { fifths: -3, mode: 'minor' },
  Fm: { fifths: -4, mode: 'minor' },
  Bbm: { fifths: -5, mode: 'minor' },
  Ebm: { fifths: -6, mode: 'minor' },
};

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

function keySignatureAlterMap(fifths: number): Record<string, number> {
  const map: Record<string, number> = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  if (fifths > 0) {
    for (let i = 0; i < Math.min(7, fifths); i++) map[SHARP_ORDER[i]] = 1;
  } else if (fifths < 0) {
    for (let i = 0; i < Math.min(7, -fifths); i++) map[FLAT_ORDER[i]] = -1;
  }
  return map;
}

function parseAbcKey(rawKey: string): {
  fifths: number;
  mode: 'major' | 'minor';
  label: string;
} {
  const k = rawKey.trim().replace(/\s+/g, '');
  const m = /^([A-G][#b]?)(m|min|dor|mix|maj)?/i.exec(k);
  if (!m) return { fifths: 0, mode: 'major', label: 'C' };
  const root = m[1][0].toUpperCase() + (m[1][1] ?? '');
  const modeStr = (m[2] || '').toLowerCase();

  if (modeStr === 'm' || modeStr === 'min') {
    const info = ABC_KEY_FIFTHS[`${root}m`] ?? { fifths: 0, mode: 'minor' as const };
    return { ...info, label: `${root}m` };
  }
  if (modeStr === 'dor') {
    // Dorian = minor key + 1 sharp
    const minInfo = ABC_KEY_FIFTHS[`${root}m`] ?? { fifths: 0, mode: 'minor' as const };
    return { fifths: Math.min(7, minInfo.fifths + 1), mode: 'minor', label: `${root} dor` };
  }
  if (modeStr === 'mix') {
    // Mixolydian = major key - 1 sharp
    const majInfo = ABC_KEY_FIFTHS[root] ?? { fifths: 0, mode: 'major' as const };
    return { fifths: Math.max(-7, majInfo.fifths - 1), mode: 'major', label: `${root} mix` };
  }
  const majInfo = ABC_KEY_FIFTHS[root] ?? { fifths: 0, mode: 'major' as const };
  return { ...majInfo, label: root };
}

function parseAbcMeter(rawMeter: string): {
  beats: number;
  beatType: 4 | 8;
  label: string;
} {
  const m = rawMeter.trim();
  if (m === 'C') return { beats: 4, beatType: 4, label: '4/4' };
  if (m === 'C|' || m === '2/2') return { beats: 4, beatType: 4, label: '4/4' };
  const match = /^(\d+)\s*\/\s*(\d+)$/.exec(m);
  if (!match) return { beats: 4, beatType: 4, label: '4/4' };
  let num = parseInt(match[1], 10);
  let den = parseInt(match[2], 10);
  if (den === 2) {
    // Convert cut time (2/2) cleanly to 4/4 for KRONO backing band
    num = Math.min(8, num * 2);
    den = 4;
  }
  const beatType: 4 | 8 = den === 8 ? 8 : 4;
  const beats = Math.max(2, Math.min(beatType === 8 ? 12 : 7, num));
  return { beats, beatType, label: `${beats}/${beatType}` };
}

function parseAbcDefaultLength(rawL: string | undefined, beats: number, beatType: number): number {
  if (rawL) {
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(rawL.trim());
    if (m) {
      const n = parseInt(m[1], 10);
      const d = parseInt(m[2], 10);
      if (n > 0 && d > 0) {
        // 1 quarter = 24 ticks -> 1 whole = 96 ticks
        return (96 * n) / d;
      }
    }
  }
  // Standard ABC rule: M < 0.75 => L:1/16, otherwise L:1/8 (Nottingham uses L:1/8 mostly, 1/4 for some waltzes)
  const ratio = beats / beatType;
  return ratio < 0.75 ? 12 : 12; // default 1/8 note (12 ticks)
}

function parseAbcFractionSuffix(str: string, startIdx: number): { mult: number; nextIdx: number } {
  let i = startIdx;
  let numStr = '';
  while (i < str.length && /[0-9]/.test(str[i])) {
    numStr += str[i++];
  }
  let mult = numStr ? parseInt(numStr, 10) : 1;
  while (i < str.length && str[i] === '/') {
    i++;
    let denStr = '';
    while (i < str.length && /[0-9]/.test(str[i])) {
      denStr += str[i++];
    }
    const den = denStr ? parseInt(denStr, 10) : 2;
    if (den > 0) mult /= den;
  }
  return { mult, nextIdx: i };
}

export function splitNottinghamAbcFile(
  rawText: string,
  meta: NottinghamCategoryMeta
): NottinghamCatalogEntry[] {
  const chunks = rawText.split(/(?=^X:\s*\d+)/m);
  const entries: NottinghamCatalogEntry[] = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const block = chunks[idx].trim();
    if (!block || !/^X:/m.test(block)) continue;

    const xMatch = /^X:\s*(\d+)/m.exec(block);
    const tMatch = /^T:\s*(.+)$/m.exec(block);
    const mMatch = /^M:\s*(.+)$/m.exec(block);
    const kMatch = /^K:\s*(.+)$/m.exec(block);

    const title = (tMatch?.[1] || `${meta.label} #${idx + 1}`).trim();
    const meter = parseAbcMeter(mMatch?.[1] || '4/4').label;
    const keyInfo = parseAbcKey(kMatch?.[1] || 'G');
    const tuneNum = xMatch ? parseInt(xMatch[1], 10) : idx + 1;

    entries.push({
      id: `nott-${meta.id}-${tuneNum}-${idx}`,
      title,
      categoryId: meta.id,
      categoryLabel: meta.label,
      file: meta.file,
      tuneIndex: tuneNum,
      meter,
      keyLabel: keyInfo.label,
      defaultBpm: meta.defaultBpm,
      rawAbc: block,
    });
  }

  return entries;
}

export async function loadNottinghamCategory(
  categoryId: string
): Promise<NottinghamCatalogEntry[]> {
  const existing = nottinghamCategoryCache.get(categoryId);
  if (existing) return existing;

  const meta =
    NOTTINGHAM_CATEGORIES.find((c) => c.id === categoryId) ??
    NOTTINGHAM_CATEGORIES[0];

  const text = await fetchWithMirrorsText([
    `https://cdn.jsdelivr.net/gh/jukedeck/nottingham-dataset@master/ABC_cleaned/${meta.file}`,
    `https://raw.githubusercontent.com/jukedeck/nottingham-dataset/master/ABC_cleaned/${meta.file}`,
  ]);

  const entries = splitNottinghamAbcFile(text, meta);
  nottinghamCategoryCache.set(categoryId, entries);
  return entries;
}

export function convertNottinghamAbcToScore(
  entry: NottinghamCatalogEntry
): ParsedMusicXmlScore {
  const lines = entry.rawAbc.split(/\r?\n/);
  let title = entry.title;
  let meterRaw = '4/4';
  let lengthRaw: string | undefined;
  let keyRaw = 'G';
  const bodyLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/%.*$/, '').trim();
    if (!line) continue;
    if (/^[A-Za-z]:/.test(line)) {
      const code = line[0];
      const val = line.slice(2).trim();
      if (code === 'T' && !title) title = val;
      else if (code === 'M') meterRaw = val;
      else if (code === 'L') lengthRaw = val;
      else if (code === 'K') keyRaw = val;
      continue;
    }
    bodyLines.push(line);
  }

  const meter = parseAbcMeter(meterRaw);
  const keyInfo = parseAbcKey(keyRaw);
  const baseKeyAlters = keySignatureAlterMap(keyInfo.fifths);
  const unitTicks = parseAbcDefaultLength(lengthRaw, meter.beats, meter.beatType);
  const measureTicks = Math.round(meter.beats * (DIVISIONS * (4 / meter.beatType)));

  // Join body lines (handling trailing \ line continuation)
  const body = bodyLines.join(' ').replace(/\\\s*/g, ' ');

  // Split into bars cleanly while discarding volta markers [1 / [2 gracefully
  // Also strip inline meter/key changes like [M:2/4] or M:2/4 for consistent grid alignment
  const cleanedBody = body
    .replace(/\[[MLK]:[^\]]+\]/g, ' ')
    .replace(/\bM:\d+\/\d+/g, ' ')
    .replace(/![^!]+!/g, ' ')
    .replace(/\{[^}]*\}/g, ''); // strip grace notes

  const rawBars = cleanedBody.split(/\s*(?::\|\|:|\|\]|\|\||:\||\|:|\|)\s*/);
  const measuresXml: string[] = [];
  let measureNum = 0;

  for (const rawBar of rawBars) {
    const barStr = rawBar.replace(/\[\d+/g, '').trim();
    if (!barStr) continue;

    const events: ScoreEvent[] = [];
    const barAccidentalMap: Record<string, number> = { ...baseKeyAlters };
    let pendingChord: string | undefined;
    let tupletRemain = 0;
    let tupletFactor = 1;
    let i = 0;

    while (i < barStr.length) {
      const ch = barStr[i];

      // Whitespace or slur/tie decorations
      if (/\s/.test(ch) || ch === '~' || ch === '.' || ch === 'H' || ch === 'u' || ch === 'v' || ch === '-' || ch === ')') {
        i++;
        continue;
      }

      // Chord symbol "..."
      if (ch === '"') {
        const endQ = barStr.indexOf('"', i + 1);
        if (endQ > i) {
          const sym = barStr.slice(i + 1, endQ).trim();
          if (sym && /^[A-G]/i.test(sym)) {
            pendingChord = sym;
          }
          i = endQ + 1;
          continue;
        }
        i++;
        continue;
      }

      // Tuplet (3 -> 3 notes in time of 2
      if (ch === '(' && i + 1 < barStr.length && /[2-9]/.test(barStr[i + 1])) {
        const n = parseInt(barStr[i + 1], 10);
        tupletRemain = n;
        tupletFactor = n === 3 ? 2 / 3 : 2 / n;
        i += 2;
        continue;
      }

      if (ch === '(') {
        i++;
        continue;
      }

      // Broken rhythm > or <
      if (ch === '>' || ch === '<') {
        if (events.length > 0) {
          const prev = events[events.length - 1];
          prev.ticks = Math.max(3, Math.round(prev.ticks * (ch === '>' ? 1.5 : 0.5)));
        }
        i++;
        continue;
      }

      // Inline chord bracket [CEG] -> take first playable note inside
      if (ch === '[') {
        const closeIdx = barStr.indexOf(']', i + 1);
        if (closeIdx > i) {
          const inside = barStr.slice(i + 1, closeIdx);
          const noteM = /([\^_=]*)([A-Ga-g])([',]*)/.exec(inside);
          const afterFrac = parseAbcFractionSuffix(barStr, closeIdx + 1);
          if (noteM) {
            const letter = noteM[2];
            const step = letter.toUpperCase();
            let octave = letter === letter.toLowerCase() ? 5 : 4;
            for (const o of noteM[3]) {
              if (o === "'") octave++;
              if (o === ',') octave--;
            }
            let alter = barAccidentalMap[step] ?? 0;
            if (noteM[1]) {
              alter = noteM[1].includes('^^')
                ? 2
                : noteM[1].includes('^')
                  ? 1
                  : noteM[1].includes('__')
                    ? -2
                    : noteM[1].includes('_')
                      ? -1
                      : 0;
              barAccidentalMap[step] = alter;
            }
            const ticks = Math.max(3, Math.round(unitTicks * afterFrac.mult));
            events.push({ rest: false, step, alter, octave, ticks, chord: pendingChord });
            pendingChord = undefined;
          }
          i = afterFrac.nextIdx;
          continue;
        }
        i++;
        continue;
      }

      // Rest z / x / Z
      if (ch === 'z' || ch === 'x' || ch === 'Z') {
        const frac = parseAbcFractionSuffix(barStr, i + 1);
        let ticks = Math.round(unitTicks * frac.mult * (tupletRemain > 0 ? tupletFactor : 1));
        if (ch === 'Z') ticks = measureTicks;
        if (tupletRemain > 0) tupletRemain--;
        events.push({
          rest: true,
          ticks: Math.max(3, ticks),
          chord: pendingChord,
        });
        pendingChord = undefined;
        i = frac.nextIdx;
        continue;
      }

      // Accidental ^, ^^, _, __, =
      let explicitAlter: number | null = null;
      if (ch === '^' || ch === '_' || ch === '=') {
        let accStr = '';
        while (i < barStr.length && (barStr[i] === '^' || barStr[i] === '_' || barStr[i] === '=')) {
          accStr += barStr[i++];
        }
        explicitAlter =
          accStr === '^^' ? 2 : accStr === '^' ? 1 : accStr === '__' ? -2 : accStr === '_' ? -1 : 0;
      }

      if (i < barStr.length && /[A-Ga-g]/.test(barStr[i])) {
        const letter = barStr[i++];
        const step = letter.toUpperCase();
        let octave = letter === letter.toLowerCase() ? 5 : 4;
        while (i < barStr.length && (barStr[i] === "'" || barStr[i] === ',')) {
          if (barStr[i] === "'") octave++;
          else octave--;
          i++;
        }

        const frac = parseAbcFractionSuffix(barStr, i);
        i = frac.nextIdx;

        let alter = barAccidentalMap[step] ?? 0;
        if (explicitAlter !== null) {
          alter = explicitAlter;
          barAccidentalMap[step] = alter;
        }

        const factor = tupletRemain > 0 ? tupletFactor : 1;
        if (tupletRemain > 0) tupletRemain--;

        const ticks = Math.max(3, Math.round(unitTicks * frac.mult * factor));
        events.push({
          rest: false,
          step,
          alter,
          octave: Math.max(2, Math.min(7, octave)),
          ticks,
          chord: pendingChord,
        });
        pendingChord = undefined;
        continue;
      }

      i++;
    }

    if (events.length === 0) continue;

    // Detect pickup measure (first bar noticeably shorter than full bar)
    const barSum = events.reduce((s, e) => s + e.ticks, 0);
    const isPickup = measureNum === 0 && barSum < measureTicks * 0.78;

    // Pad slightly short full bars with a clean rest so OSMD never complains
    if (!isPickup && barSum < measureTicks - 2) {
      events.push({ rest: true, ticks: measureTicks - barSum });
    } else if (!isPickup && barSum > measureTicks + 2) {
      // Trim overflow cleanly
      let acc = 0;
      const trimmed: ScoreEvent[] = [];
      for (const ev of events) {
        if (acc >= measureTicks) break;
        const remain = measureTicks - acc;
        trimmed.push(ev.ticks > remain ? { ...ev, ticks: remain } : ev);
        acc += Math.min(ev.ticks, remain);
      }
      events.length = 0;
      events.push(...trimmed);
    }

    const isCompoundMeter = meter.beatType === 8 && meter.beats >= 6 && meter.beats % 3 === 0;
    const quarterTempo = isCompoundMeter ? Math.round(entry.defaultBpm * 1.5) : entry.defaultBpm;
    const attrXml =
      measureNum === 0
        ? `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${keyInfo.fifths}</fifths><mode>${keyInfo.mode}</mode></key><time><beats>${meter.beats}</beats><beat-type>${meter.beatType}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>${isCompoundMeter ? '<beat-unit-dot/>' : ''}<per-minute>${entry.defaultBpm}</per-minute></metronome></direction-type><sound tempo="${quarterTempo}"/></direction>`
        : '';

    const numAttr = isPickup ? '0" implicit="yes' : String(measureNum + (measuresXml.length > 0 && measuresXml[0].includes('implicit="yes"') ? 0 : 1));
    measuresXml.push(
      `<measure number="${numAttr}">${attrXml}${events.map(renderScoreEventXml).join('')}</measure>`
    );
    measureNum++;
    if (measureNum >= 96) break;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${escapeXml(title)}</work-title></work>
  <identification><creator type="composer">Nottingham Traditional (${escapeXml(entry.categoryLabel)})</creator></identification>
  <part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>
  <part id="P1">${measuresXml.join('')}</part>
</score-partwise>`;

  return parseMusicXmlScore(xml, {
    id: entry.id,
    fallbackTitle: title,
    fallbackComposer: `Nottingham Folk (${entry.categoryLabel})`,
    sourceLabel: 'Nottingham Folk DB (Pubblico Dominio)',
    shareRef: {
      source: 'nott',
      categoryId: entry.categoryId,
      tuneIndex: entry.tuneIndex,
    },
  });
}

// ============================================================================
// 2. IMPRO-VISOR (Impro-Visor/Impro-Visor) — .ls Melodies/Solos & Imaginary Book
// ============================================================================

function parseImproVisorPaths(paths: string[]): {
  melodies: ImproVisorCatalogEntry[];
  imaginary: ImproVisorCatalogEntry[];
} {
  const melodies: ImproVisorCatalogEntry[] = [];
  const imaginary: ImproVisorCatalogEntry[] = [];

  for (const p of paths) {
    if (!p.endsWith('.ls')) continue;
    const filename = p.split('/').pop() || p;

    if (p.startsWith('leadsheets/imaginary-book/')) {
      imaginary.push({
        id: `iv-ib-${filename}`,
        title: splitCamelCaseTitle(filename),
        artistOrFolder: 'Imaginary Book',
        kind: 'imaginary',
        path: p,
      });
    } else if (p.startsWith('leadsheets/melodies/')) {
      melodies.push({
        id: `iv-mel-${filename}`,
        title: splitCamelCaseTitle(filename),
        artistOrFolder: 'Melodia Jazz',
        kind: 'melody',
        path: p,
      });
    } else if (p.startsWith('leadsheets/transcriptions/')) {
      const parts = p.split('/');
      const artist = parts.length >= 4 ? splitCamelCaseTitle(parts[2]) : 'Trascrizione';
      melodies.push({
        id: `iv-tr-${p}`,
        title: splitCamelCaseTitle(filename),
        artistOrFolder: `Trascrizione · ${artist}`,
        kind: 'transcription',
        path: p,
      });
    } else if (p.startsWith('leadsheets/solos/')) {
      melodies.push({
        id: `iv-sol-${filename}`,
        title: splitCamelCaseTitle(filename),
        artistOrFolder: 'Assolo Jazz',
        kind: 'solo',
        path: p,
      });
    }
  }

  melodies.sort((a, b) => a.title.localeCompare(b.title));
  imaginary.sort((a, b) => a.title.localeCompare(b.title));
  return { melodies, imaginary };
}

export async function loadImproVisorCatalog(): Promise<{
  melodies: ImproVisorCatalogEntry[];
  imaginary: ImproVisorCatalogEntry[];
}> {
  if (improVisorMemoryCache) return improVisorMemoryCache;

  try {
    const raw = localStorage.getItem(IMPROVISOR_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { savedAt?: number; paths?: string[] };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < CACHE_TTL_MS &&
        Array.isArray(parsed.paths) &&
        parsed.paths.length > 200
      ) {
        improVisorMemoryCache = parseImproVisorPaths(parsed.paths);
        return improVisorMemoryCache;
      }
    }
  } catch {
    // Ignore cache parse error
  }

  const res = await fetch(IMPROVISOR_TREE_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub API Impro-Visor HTTP ${res.status}`);
  const data = (await res.json()) as {
    tree?: Array<{ path?: string; type?: string }>;
  };
  const paths = (data.tree ?? [])
    .filter(
      (n) =>
        n.type === 'blob' &&
        typeof n.path === 'string' &&
        n.path.startsWith('leadsheets/') &&
        n.path.endsWith('.ls') &&
        (n.path.startsWith('leadsheets/imaginary-book/') ||
          n.path.startsWith('leadsheets/melodies/') ||
          n.path.startsWith('leadsheets/transcriptions/') ||
          n.path.startsWith('leadsheets/solos/'))
    )
    .map((n) => n.path as string);

  improVisorMemoryCache = parseImproVisorPaths(paths);
  try {
    localStorage.setItem(
      IMPROVISOR_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), paths })
    );
  } catch {
    // Ignore quota errors
  }

  return improVisorMemoryCache;
}

async function fetchImproVisorRawLs(repoPath: string): Promise<string> {
  const cached = rawTextCache.get(repoPath);
  if (cached) return cached;
  const encoded = encodeGithubPath(repoPath);
  const text = await fetchWithMirrorsText([
    `https://cdn.jsdelivr.net/gh/Impro-Visor/Impro-Visor@master/${encoded}`,
    `https://raw.githubusercontent.com/Impro-Visor/Impro-Visor/master/${encoded}`,
  ]);
  rawTextCache.set(repoPath, text);
  return text;
}

interface ParsedImproVisorLs {
  title: string;
  composer: string;
  beatsPerBar: number;
  beatUnit: 4 | 8;
  fifths: number;
  bpm: number;
  styleName: string;
  chordBars: Array<{ sectionLabel?: string; tokens: string[] }>;
  melodyTokens: string[];
}

function stripNestedParensBlock(text: string, startIdx: number): number {
  let depth = 0;
  for (let i = startIdx; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth <= 0) return i + 1;
    }
  }
  return text.length;
}

function normalizeImproVisorChordToken(raw: string): string {
  const t = raw.trim();
  if (!t || t === '/' || t === 'NC') return t;
  return t
    .replace(/([A-G][#b]?)M7/g, '$1maj7')
    .replace(/([A-G][#b]?)M9/g, '$1maj9')
    .replace(/([A-G][#b]?)M13/g, '$1maj13')
    .replace(/([A-G][#b]?)o7/g, '$1dim7')
    .replace(/([A-G][#b]?)o(?![a-z0-9])/g, '$1dim')
    .replace(/([A-G][#b]?)h7/g, '$1m7b5')
    .replace(/([A-G][#b]?)h(?![a-z0-9])/g, '$1m7b5');
}

function parseImproVisorLsText(raw: string, fallbackTitle: string): ParsedImproVisorLs {
  const titleM = /\(title\s+([^)\r\n]*)\)/i.exec(raw);
  const compM = /\(composer\s+([^)\r\n]*)\)/i.exec(raw);
  const meterM = /\(meter\s+(\d+)\s+(\d+)\)/i.exec(raw);
  const keyM = /\(key\s+(-?\d+)\)/i.exec(raw);
  const tempoM = /\(tempo\s+([\d.]+)\)/i.exec(raw);
  const styleM = /\(style\s+([a-zA-Z0-9_-]+)/i.exec(raw);

  const rawTitle = titleM?.[1]?.trim();
  const title =
    rawTitle && !/^untitled(\s+(score|part|lead\s*sheet))?$/i.test(rawTitle)
      ? rawTitle
      : fallbackTitle;
  const rawComp = compM?.[1]?.trim();
  const composer =
    rawComp && !/^untitled/i.test(rawComp) ? rawComp : 'Impro-Visor Library';
  const rawBeats = meterM ? parseInt(meterM[1], 10) : 4;
  const rawUnit = meterM ? parseInt(meterM[2], 10) : 4;
  const beatUnit: 4 | 8 = rawUnit === 8 ? 8 : 4;
  const beatsPerBar = Math.max(2, Math.min(beatUnit === 8 ? 12 : 7, rawBeats || 4));
  const fifths = keyM ? Math.max(-7, Math.min(7, parseInt(keyM[1], 10) || 0)) : 0;
  const bpmRaw = tempoM ? Math.round(parseFloat(tempoM[1])) : 132;
  const bpm = Number.isFinite(bpmRaw) ? Math.max(52, Math.min(240, bpmRaw)) : 132;
  const styleName = (styleM?.[1] || 'swing').toLowerCase();

  // Locate (part (type chords) ...) and (part (type melody) ...)
  const partRegex = /\(part\b/gi;
  const partStarts: number[] = [];
  let pm: RegExpExecArray | null;
  while ((pm = partRegex.exec(raw)) !== null) {
    partStarts.push(pm.index);
  }

  let chordsBody = '';
  let melodyBody = '';

  for (let i = 0; i < partStarts.length; i++) {
    const start = partStarts[i];
    const headerEnd = stripNestedParensBlock(raw, start);
    const header = raw.slice(start, headerEnd);
    const nextStart = i + 1 < partStarts.length ? partStarts[i + 1] : raw.length;
    const body = raw.slice(headerEnd, nextStart);

    if (/\(type\s+chords\)/i.test(header)) {
      chordsBody = body;
      // Fallback: some roadmap-only files store chords inside (chord X 480) inside header
      if (!chordsBody.includes('|') && /\(chord\s+/i.test(header)) {
        const chordMatches = Array.from(header.matchAll(/\(chord\s+([^\s)]+)\s+(\d+)\)/gi));
        const generatedBars: string[] = [];
        let acc = 0;
        let currentBar: string[] = [];
        const barDur = beatsPerBar * 120;
        for (const cm of chordMatches) {
          const sym = cm[1];
          const dur = parseInt(cm[2], 10) || barDur;
          currentBar.push(sym);
          acc += dur;
          while (acc >= barDur) {
            generatedBars.push(currentBar.join(' '));
            acc -= barDur;
            currentBar = acc > 0 ? [sym] : [];
          }
        }
        if (currentBar.length > 0) generatedBars.push(currentBar.join(' '));
        chordsBody = generatedBars.join(' | ');
      }
    } else if (/\(type\s+melody\)/i.test(header) && !melodyBody) {
      melodyBody = body;
    }
  }

  // Parse chord bars, preserving (section ...) markers
  const chordBars: Array<{ sectionLabel?: string; tokens: string[] }> = [];
  let pendingSectionLabel: string | undefined;
  let secCount = 0;

  // Replace (section ...) with a sentinel token we can spot cleanly
  const chordsWithMarkers = chordsBody.replace(/\(section\b[^)]*(?:\([^)]*\)[^)]*)*\)/gi, () => {
    secCount++;
    return ` __SEC_${secCount}__ `;
  });

  const barStrings = chordsWithMarkers.split('|');
  for (const rawBar of barStrings) {
    let trimmed = rawBar.trim();
    if (!trimmed) continue;
    const secMarker = /__SEC_(\d+)__/.exec(trimmed);
    if (secMarker) {
      const idx = parseInt(secMarker[1], 10);
      pendingSectionLabel = `Sezione ${String.fromCharCode(64 + ((idx - 1) % 26) + 1)}`;
      trimmed = trimmed.replace(/__SEC_\d+__/g, '').trim();
    }
    if (!trimmed) continue;
    const tokens = trimmed
      .split(/\s+/)
      .map((t) => normalizeImproVisorChordToken(t))
      .filter((t) => t.length > 0 && !t.startsWith('(') && !t.endsWith(')'));
    if (tokens.length > 0) {
      chordBars.push({ sectionLabel: pendingSectionLabel, tokens });
      pendingSectionLabel = undefined;
    }
  }

  // Parse melody tokens (ignore parenthesized directives)
  const cleanMelody = melodyBody.replace(/\([^)]*\)/g, ' ');
  const melodyTokens = cleanMelody
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => /^[a-gr]/i.test(t));

  return {
    title,
    composer,
    beatsPerBar,
    beatUnit,
    fifths,
    bpm,
    styleName,
    chordBars,
    melodyTokens,
  };
}

function parseImproVisorDurationTicks(durStr: string): number {
  if (!durStr) return 24; // default quarter
  const parts = durStr.split('+');
  let total = 0;
  for (const part of parts) {
    const m = /^(\d+)(?:\/(\d+))?$/.exec(part);
    if (!m) continue;
    const denom = parseInt(m[1], 10);
    const tuplet = m[2] ? parseInt(m[2], 10) : 1;
    if (denom <= 0) continue;
    // whole = 96 ticks; /3 means triplet (2/3 of normal value)
    let ticks = 96 / denom;
    if (tuplet === 3) ticks = (ticks * 2) / 3;
    else if (tuplet > 1) ticks = (ticks * 2) / tuplet;
    total += ticks;
  }
  return Math.max(3, Math.round(total || 24));
}

function parseImproVisorMelodyToken(token: string): ScoreEvent | null {
  // Examples: r2+4+8, g8, g8/3, f+4/3, eb+4/3, c#8, a-8, c++8, bb4
  if (/^r/i.test(token)) {
    const durPart = token.slice(1);
    return { rest: true, ticks: parseImproVisorDurationTicks(durPart) };
  }

  const m = /^([a-g])(#|b)?(\+*|-*)([\d+/]*)$/i.exec(token);
  if (!m) return null;

  const step = m[1].toUpperCase();
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octMod = m[3] || '';
  // Impro-Visor baseline octave: c..b is octave 4 (middle C = C4), + raises octave, - lowers octave
  let octave = 4;
  for (const ch of octMod) {
    if (ch === '+') octave++;
    else if (ch === '-') octave--;
  }
  octave = Math.max(2, Math.min(7, octave));

  const ticks = parseImproVisorDurationTicks(m[4] || '4');
  return { rest: false, step, alter, octave, ticks };
}

function chordBarToBeatMap(
  tokens: string[],
  beatsPerBar: number,
  beatUnit: 4 | 8,
  lastChord: string
): { chordAtTick: Map<number, string>; lastChord: string } {
  const ticksPerBeat = Math.round(DIVISIONS * (4 / beatUnit));
  const chordAtTick = new Map<number, string>();
  let curr = lastChord;

  const count = Math.min(beatsPerBar, Math.max(1, tokens.length));
  const baseBeats = Math.floor(beatsPerBar / count);
  const rem = beatsPerBar - baseBeats * count;

  let beatCursor = 0;
  for (let i = 0; i < count; i++) {
    const tok = tokens[i];
    if (tok && tok !== '/' && tok !== 'NC') {
      curr = tok;
      chordAtTick.set(beatCursor * ticksPerBeat, curr);
    } else if (i === 0 && tok !== 'NC') {
      chordAtTick.set(0, curr);
    }
    beatCursor += baseBeats + (i === 0 ? rem : 0);
  }

  return { chordAtTick, lastChord: curr };
}

export async function fetchImproVisorMelodyScore(
  entry: ImproVisorCatalogEntry
): Promise<ParsedMusicXmlScore> {
  const raw = await fetchImproVisorRawLs(entry.path);
  const parsed = parseImproVisorLsText(raw, entry.title);
  const measureTicks = Math.round(
    parsed.beatsPerBar * (DIVISIONS * (4 / parsed.beatUnit))
  );

  // Convert melody tokens into a flat timeline of ScoreEvents split cleanly on measure boundaries
  const rawEvents: ScoreEvent[] = [];
  for (const tok of parsed.melodyTokens) {
    const ev = parseImproVisorMelodyToken(tok);
    if (ev) rawEvents.push(ev);
  }

  // Cap very long multi-chorus files cleanly (max 80 measures = ~2.5 choruses so OSMD renders instantaneously!)
  const maxBars = Math.min(80, Math.max(parsed.chordBars.length, 16));
  const barEvents: ScoreEvent[][] = [];
  let evIdx = 0;
  let remainingFromCurrent: ScoreEvent | null = null;

  for (let b = 0; b < maxBars; b++) {
    const eventsInBar: ScoreEvent[] = [];
    let filled = 0;

    while (filled < measureTicks) {
      const nextEv: ScoreEvent | null =
        remainingFromCurrent ?? (evIdx < rawEvents.length ? rawEvents[evIdx++] : null);
      remainingFromCurrent = null;

      if (!nextEv) {
        eventsInBar.push({ rest: true, ticks: measureTicks - filled });
        filled = measureTicks;
        break;
      }

      const space = measureTicks - filled;
      if (nextEv.ticks <= space) {
        eventsInBar.push(nextEv);
        filled += nextEv.ticks;
      } else {
        // Split across barline with tie
        eventsInBar.push({
          ...nextEv,
          ticks: space,
          tieStart: !nextEv.rest,
        });
        remainingFromCurrent = {
          ...nextEv,
          ticks: nextEv.ticks - space,
          tieStop: !nextEv.rest,
        };
        filled = measureTicks;
      }
    }

    barEvents.push(eventsInBar);
    if (evIdx >= rawEvents.length && !remainingFromCurrent && b + 1 >= parsed.chordBars.length) {
      break;
    }
  }

  // Overlay chords from parsed.chordBars (wrapping if solo has 2 choruses over 1 chorus of chords)
  const measuresXml: string[] = [];
  let lastChord = 'Cmaj7';

  for (let b = 0; b < barEvents.length; b++) {
    const barChords =
      parsed.chordBars.length > 0
        ? parsed.chordBars[b % parsed.chordBars.length]
        : null;

    const events = barEvents[b];
    if (barChords) {
      const { chordAtTick, lastChord: nextLast } = chordBarToBeatMap(
        barChords.tokens,
        parsed.beatsPerBar,
        parsed.beatUnit,
        lastChord
      );
      lastChord = nextLast;

      // Attach each chord symbol to the event whose onset is closest to that beat tick
      let tickPos = 0;
      const onsets = events.map((ev) => {
        const start = tickPos;
        tickPos += ev.ticks;
        return start;
      });
      for (const [targetTick, sym] of chordAtTick.entries()) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let k = 0; k < onsets.length; k++) {
          const dist = Math.abs(onsets[k] - targetTick);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = k;
          }
        }
        if (!events[bestIdx].chord) {
          events[bestIdx] = { ...events[bestIdx], chord: sym };
        }
      }
    }

    const attrXml =
      b === 0
        ? `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${parsed.fifths}</fifths></key><time><beats>${parsed.beatsPerBar}</beats><beat-type>${parsed.beatUnit}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${parsed.bpm}</per-minute></metronome></direction-type><sound tempo="${parsed.bpm}"/></direction>`
        : '';

    const rehearsalXml =
      barChords?.sectionLabel && b < parsed.chordBars.length
        ? `<direction placement="above"><direction-type><rehearsal>${escapeXml(
            barChords.sectionLabel.replace(/^Sezione\s+/, '')
          )}</rehearsal></direction-type></direction>`
        : '';

    measuresXml.push(
      `<measure number="${b + 1}">${attrXml}${rehearsalXml}${events
        .map(renderScoreEventXml)
        .join('')}</measure>`
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${escapeXml(parsed.title)}</work-title></work>
  <identification><creator type="composer">${escapeXml(
    parsed.composer || entry.artistOrFolder
  )}</creator></identification>
  <part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>
  <part id="P1">${measuresXml.join('')}</part>
</score-partwise>`;

  return parseMusicXmlScore(xml, {
    id: entry.id,
    fallbackTitle: parsed.title,
    fallbackComposer: parsed.composer || entry.artistOrFolder,
    sourceLabel: 'Impro-Visor Jazz (Open-Source GPL)',
    shareRef: {
      source: 'iv',
      path: entry.path,
      kind:
        entry.kind === 'transcription' || entry.kind === 'solo'
          ? entry.kind
          : 'melody',
    },
  });
}

function mapImproVisorStyleToBand(
  styleRaw: string,
  beatsPerBar: number,
  beatUnit: 4 | 8,
  bpm: number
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
  genreLabel: string;
} {
  const s = styleRaw.toLowerCase();
  if (beatUnit === 8 && beatsPerBar >= 6 && beatsPerBar % 3 === 0) {
    const eighthBpm = Math.min(360, Math.round(bpm * 2));
    if (beatsPerBar === 12) {
      return {
        drumPresetId: s.includes('gospel') ? 'gospel-soul-12-8' : 'slow-blues-12-8',
        bpm: eighthBpm,
        swing: 0,
        bassInstrument: 'double_bass',
        chordInstrument: 'rhodes_73',
        guitarInstrument: 'jazz_guitar',
        bassStyle: 'walking',
        compingStyle: 'blues_shuffle_comp',
        guitarStyle: 'blues_shuffle_comp',
        guitarVolume: 0.6,
        bandReverbOverride: 54,
        multibandPreset: 'warm_jazz',
        genreLabel: '12/8 Blues / Soul',
      };
    }
    return {
      drumPresetId: s.includes('rock') || s.includes('blues') ? 'blues-rock-6-8' : 'ballad-6-8-soul',
      bpm: eighthBpm,
      swing: 0,
      bassInstrument: 'double_bass',
      chordInstrument: 'rhodes_73',
      guitarInstrument: 'jazz_guitar',
      bassStyle: 'root_fifth',
      compingStyle: 'neo_soul_rub',
      guitarStyle: 'arpeggio',
      guitarVolume: 0.58,
      bandReverbOverride: 58,
      multibandPreset: 'ballad_wide',
      genreLabel: `${beatsPerBar}/8 Groove`,
    };
  }
  if (beatsPerBar === 3 || s.includes('waltz')) {
    return {
      drumPresetId: 'jazz-waltz-3-4',
      bpm,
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
      genreLabel: 'Jazz Waltz',
    };
  }
  if (s.includes('latin') || s.includes('bossa') || s.includes('samba') || s.includes('afro')) {
    return {
      drumPresetId: 'afro-cuban-clave',
      bpm,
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
      genreLabel: 'Bossa / Latin',
    };
  }
  if (s.includes('ballad') || bpm <= 82) {
    return {
      drumPresetId: 'ballad-soft-brushes',
      bpm,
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
      genreLabel: 'Ballad',
    };
  }
  if (s.includes('rock') || s.includes('pop') || s.includes('funk') || s.includes('even')) {
    return {
      drumPresetId: s.includes('funk') ? 'funk-pocket' : 'savana-pop-groove',
      bpm,
      swing: s.includes('funk') ? 16 : 0,
      bassInstrument: 'jazz_bass',
      chordInstrument: s.includes('funk') ? 'rhodes_73' : 'cp80',
      guitarInstrument: s.includes('funk') ? 'funk_guitar' : 'gretsch_hollow',
      bassStyle: s.includes('funk') ? 'funk_sync' : 'root_fifth',
      compingStyle: s.includes('funk') ? 'neo_soul_rub' : 'pop_quarters',
      guitarStyle: s.includes('funk') ? 'funk_stabs' : 'acoustic_strum',
      guitarVolume: 0.68,
      bandReverbOverride: 42,
      multibandPreset: s.includes('funk') ? 'punch_funk' : 'modern_pop',
      genreLabel: s.includes('funk') ? 'Funk' : 'Pop / Rock',
    };
  }
  return {
    drumPresetId: 'jazz-swing-ride',
    bpm,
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
    genreLabel: 'Swing',
  };
}

export async function fetchImproVisorBackingPreset(
  entry: ImproVisorCatalogEntry
): Promise<{
  preset: BackingPreset;
  beatsPerBar: number;
  beatUnit: 4 | 8;
}> {
  const raw = await fetchImproVisorRawLs(entry.path);
  const parsed = parseImproVisorLsText(raw, entry.title);
  const style = mapImproVisorStyleToBand(
    parsed.styleName,
    parsed.beatsPerBar,
    parsed.beatUnit,
    parsed.bpm
  );

  const stamp = Date.now();
  const sections: BackingSection[] = [];
  let lastChord = 'Cmaj7';

  // Group into 8-bar sections (or 12 bars for blues)
  const barsPerSection = parsed.chordBars.length === 12 ? 12 : 8;
  for (let start = 0; start < parsed.chordBars.length; start += barsPerSection) {
    const slice = parsed.chordBars.slice(start, start + barsPerSection);
    const secIdx = Math.floor(start / barsPerSection);
    const letter = String.fromCharCode(65 + (secIdx % 26));
    const chords: ChordSlot[] = [];

    slice.forEach((bar, relIdx) => {
      const count = Math.min(parsed.beatsPerBar, Math.max(1, bar.tokens.length));
      const baseBeats = Math.floor(parsed.beatsPerBar / count);
      const rem = parsed.beatsPerBar - baseBeats * count;

      for (let i = 0; i < count; i++) {
        const tok = bar.tokens[i];
        const sym = tok && tok !== '/' ? tok : lastChord;
        if (sym !== 'NC') lastChord = sym;
        chords.push({
          id: `iv-${stamp}-${start + relIdx}-${i}`,
          symbol: sym,
          beats: baseBeats + (i === 0 ? rem : 0),
        });
      }
    });

    if (chords.length > 0) {
      sections.push({
        id: `iv-sec-${stamp}-${secIdx}`,
        name: `Sezione ${letter}`,
        repeats: 1,
        chords,
      });
    }
  }

  if (sections.length === 0) {
    sections.push({
      id: `iv-sec-${stamp}-fallback`,
      name: 'Sezione A',
      repeats: 1,
      chords: [
        { id: `iv-fb-1`, symbol: 'Dm7', beats: parsed.beatsPerBar },
        { id: `iv-fb-2`, symbol: 'G7', beats: parsed.beatsPerBar },
        { id: `iv-fb-3`, symbol: 'Cmaj7', beats: parsed.beatsPerBar },
        { id: `iv-fb-4`, symbol: 'A7', beats: parsed.beatsPerBar },
      ],
    });
  }

  const preset: BackingPreset = {
    id: `iv-${entry.id}`,
    name: parsed.title,
    genre: `${style.genreLabel} · Imaginary Book`,
    description: `${parsed.composer} — ${parsed.beatsPerBar}/${parsed.beatUnit}`,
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

  return {
    preset,
    beatsPerBar: parsed.beatsPerBar,
    beatUnit: parsed.beatUnit,
  };
}

// ============================================================================
// 3. MUSETRAINER PUBLIC-DOMAIN MUSICXML (musetrainer/library) — 69 .mxl Scores
// ============================================================================

function parseMuseTrainerPaths(paths: string[]): MuseTrainerCatalogEntry[] {
  return paths
    .filter((p) => p.toLowerCase().endsWith('.mxl'))
    .map((p) => {
      const clean = p
        .replace(/^scores\//i, '')
        .replace(/\.mxl$/i, '')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const parts = clean.split(/\s*-\s*/);
      const title = parts[0]?.trim() || clean;
      const composer = parts.length > 1 ? parts.slice(1).join(' · ').trim() : 'Pubblico Dominio';
      return {
        id: `mt-${p}`,
        title,
        composer,
        path: p,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function loadMuseTrainerCatalog(): Promise<MuseTrainerCatalogEntry[]> {
  if (museTrainerMemoryCache) return museTrainerMemoryCache;

  try {
    const raw = localStorage.getItem(MUSETRAINER_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { savedAt?: number; paths?: string[] };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < CACHE_TTL_MS &&
        Array.isArray(parsed.paths) &&
        parsed.paths.length > 20
      ) {
        museTrainerMemoryCache = parseMuseTrainerPaths(parsed.paths);
        return museTrainerMemoryCache;
      }
    }
  } catch {
    // Ignore cache error
  }

  const res = await fetch(MUSETRAINER_TREE_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub API MuseTrainer HTTP ${res.status}`);
  const data = (await res.json()) as {
    tree?: Array<{ path?: string; type?: string }>;
  };
  const paths = (data.tree ?? [])
    .filter(
      (n) =>
        n.type === 'blob' &&
        typeof n.path === 'string' &&
        n.path.toLowerCase().endsWith('.mxl')
    )
    .map((n) => n.path as string);

  museTrainerMemoryCache = parseMuseTrainerPaths(paths);
  try {
    localStorage.setItem(
      MUSETRAINER_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), paths })
    );
  } catch {
    // Ignore quota errors
  }

  return museTrainerMemoryCache;
}

export async function fetchMuseTrainerScore(
  entry: MuseTrainerCatalogEntry
): Promise<ParsedMusicXmlScore> {
  const cachedXml = museTrainerXmlCache.get(entry.path);
  if (cachedXml) {
    return parseMusicXmlScore(cachedXml, {
      id: entry.id,
      fallbackTitle: entry.title,
      fallbackComposer: entry.composer,
      sourceLabel: 'MuseTrainer (Pubblico Dominio)',
      shareRef: { source: 'mt', path: entry.path },
    });
  }

  const encoded = encodeGithubPath(entry.path);
  const urls = [
    `https://cdn.jsdelivr.net/gh/musetrainer/library@master/${encoded}`,
    `https://raw.githubusercontent.com/musetrainer/library/master/${encoded}`,
  ];

  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      const xml = await extractMusicXmlFromArrayBuffer(buf, entry.path);
      museTrainerXmlCache.set(entry.path, xml);
      return parseMusicXmlScore(xml, {
        id: entry.id,
        fallbackTitle: entry.title,
        fallbackComposer: entry.composer,
        sourceLabel: 'MuseTrainer (Pubblico Dominio)',
        shareRef: { source: 'mt', path: entry.path },
      });
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `Impossibile scaricare "${entry.title}" (${
      lastErr instanceof Error ? lastErr.message : 'errore di rete'
    }).`
  );
}
