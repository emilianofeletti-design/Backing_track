import JSZip from 'jszip';
import { BackingSection, ChordSlot } from '../types/audio';
import type { MidiScoreMeta } from './midiScoreLoader';
import { parseChordSymbol } from './harmony';

export interface MelodyNoteEvent {
  /** Beat offset from Bar 1 Beat 1 (in score beatUnit beats; pickup/anacrusis notes have startBeat < 0) */
  startBeat: number;
  /** Total sustained duration in beats (tied notes across beats/bars are merged cleanly) */
  durationBeats: number;
  /** Concert MIDI pitch (C4 = 60) */
  midi: number;
  /** Natural musical velocity 0..1 */
  velocity: number;
}

export type MidiRepoId =
  | 'classtab'
  | 'pop'
  | 'rock'
  | 'pianooo'
  | 'classical'
  | 'chopin'
  | 'bach'
  | 'joplin';

export type ScoreShareRef =
  | { source: 'ewld'; path: string }
  | { source: 'nott'; categoryId: string; tuneIndex: number }
  | { source: 'iv'; path: string; kind: 'melody' | 'transcription' | 'solo' }
  | { source: 'mt'; path: string }
  | { source: 'midi'; repoId: MidiRepoId; path: string }
  | { source: 'demo'; id: string };

export interface ParsedMusicXmlScore {
  id: string;
  title: string;
  composer: string;
  xml: string;
  sourceLabel: string;
  shareRef?: ScoreShareRef;
  midiMeta?: MidiScoreMeta;
  beatsPerBar: number;
  beatUnit: 4 | 8;
  bpm?: number;
  keyLabel?: string;
  pickupBeats: number;
  measureCount: number;
  hasChords: boolean;
  sections: BackingSection[];
  melodyNotes: MelodyNoteEvent[];
  totalMelodyBeats: number;
}

export interface OpenEwldCatalogEntry {
  id: string;
  title: string;
  composer: string;
  path: string;
  featuredRank?: number;
}

export interface BuiltinDemoScoreMeta {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  keyLabel: string;
  bpm: number;
  xml: string;
}

const OPEN_EWLD_TREE_URL =
  'https://api.github.com/repos/00sapo/OpenEWLD/git/trees/master?recursive=1';
const OPEN_EWLD_CACHE_KEY = 'krono.openEwldCatalog.v1';
const OPEN_EWLD_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const FEATURED_EWLD_PATHS: string[] = [
  "dataset/Andy_Razaf-Fats_Waller-Harry_Brooks/Ain't_Misbehavin'/Ain't_Misbehavin'.mxl",
  'dataset/Andy_Razaf-Fats_Waller/Honeysuckle_Rose/Honeysuckle_Rose.mxl',
  'dataset/Ben_Bernie-Kenneth_Casey-Maceo_Pinkard/Sweet_Georgia_Brown/Sweet_Georgia_Brown.mxl',
  'dataset/Bennie_Moten-Buster_Moten/Moten_Swing/Moten_Swing.mxl',
  'dataset/Al_Dubin-Harry_Warren/I_Only_Have_Eyes_for_You/I_Only_Have_Eyes_for_You.mxl',
  'dataset/Al_Dubin-Harry_Warren/September_in_the_Rain/September_in_the_Rain.mxl',
  "dataset/Al_Dubin-Harry_Warren/Lulu's_Back_in_Town/Lulu's_Back_in_Town.mxl",
  'dataset/Al_Jolson-B.G._DeSylva-Vincent_Rose/Avalon/Avalon.mxl',
  'dataset/B.G._DeSylva-Ballard_MacDonald-George_Gershwin/Somebody_Loves_Me/Somebody_Loves_Me.mxl',
  'dataset/Andy_Razaf-Fats_Waller-Harry_Brooks/(What_Did_I_Do_to_Be_So)_Black_and_Blue?/(What_Did_I_Do_to_Be_So)_Black_and_Blue?.mxl',
  'dataset/Ben_Pollack-George_Brunies-Leon_Roppolo-Mel_Stitzel-Paul_Mares-Walter_Melrose/Tin_Roof_Blues/Tin_Roof_Blues.mxl',
  "dataset/Billy_Meyers-Elmer_Schoebel-Ernie_Erdman-Gus_Kahn/Nobody's_Sweetheart/Nobody's_Sweetheart.mxl",
  'dataset/Charles_N._Daniels-Gus_Arnheim-Harry_Tobias/Sweet_and_Lovely/Sweet_and_Lovely.mxl',
  'dataset/Al_Lewis-Larry_Stock-Vincent_Rose/Blueberry_Hill/Blueberry_Hill.mxl',
  'dataset/Al_Dubin-Harry_Warren/The_Boulevard_of_Broken_Dreams/The_Boulevard_of_Broken_Dreams.mxl',
  "dataset/Al_Dubin-Harry_Warren/We're_in_the_Money/We're_in_the_Money.mxl",
  'dataset/Bert_Kalmar-Harry_Ruby-Herbert_Stothart/I_Wanna_Be_Loved_by_You/I_Wanna_Be_Loved_by_You.mxl',
  'dataset/Al_Dubin-Dave_Franklin/Anniversary_Waltz/Anniversary_Waltz.mxl',
  'dataset/Al_Dubin-Harry_Warren/Shadow_Waltz/Shadow_Waltz.mxl',
  'dataset/B.G._DeSylva-George_Gershwin/Do_It_Again/Do_It_Again.mxl',
  'dataset/Billy_Hill/The_Glory_of_Love/The_Glory_of_Love.mxl',
  "dataset/Bert_Kalmar-Harry_Ruby/Nevertheless_(I'm_in_Love_with_You)/Nevertheless_(I'm_in_Love_with_You).mxl",
];

const FEATURED_PATH_RANK = new Map<string, number>(
  FEATURED_EWLD_PATHS.map((p, idx) => [p, idx])
);

let catalogMemoryCache: OpenEwldCatalogEntry[] | null = null;
const scoreXmlMemoryCache = new Map<string, string>();

function cleanHumanSegment(raw: string): string {
  return raw
    .replace(/\.mxl$/i, '')
    .replace(/\.musicxml$/i, '')
    .replace(/\.xml$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s*-\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pathToCatalogEntry(repoPath: string): OpenEwldCatalogEntry {
  // Expected shape: dataset/<Composer>/<Song>/<Song>.mxl
  const parts = repoPath.split('/');
  const composerRaw = parts.length >= 3 ? parts[1] : 'Tradizionale';
  const titleRaw = parts.length >= 4 ? parts[2] : parts[parts.length - 1];
  const featuredRank = FEATURED_PATH_RANK.get(repoPath);

  return {
    id: `ewld-${repoPath}`,
    title: cleanHumanSegment(titleRaw),
    composer: cleanHumanSegment(composerRaw),
    path: repoPath,
    featuredRank,
  };
}

function encodeGithubPath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function normalizeScoreTitle(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTitleMatchKeys(rawTitle: string): string[] {
  const full = normalizeScoreTitle(rawTitle);
  const noParens = normalizeScoreTitle(rawTitle.replace(/\([^)]*\)/g, ' '));
  const stripArticle = (s: string) => s.replace(/^(the|a|an)\s+/, '');
  const candidates = [
    full,
    noParens,
    stripArticle(full),
    stripArticle(noParens),
  ];
  const unique: string[] = [];
  for (const k of candidates) {
    if (k.length >= 3 && !unique.includes(k)) {
      unique.push(k);
    }
  }
  return unique;
}

export function buildOpenEwldTitleIndex(
  entries: OpenEwldCatalogEntry[]
): Map<string, OpenEwldCatalogEntry> {
  const map = new Map<string, OpenEwldCatalogEntry>();
  for (const entry of entries) {
    for (const key of getTitleMatchKeys(entry.title)) {
      if (!map.has(key)) {
        map.set(key, entry);
      }
    }
  }
  return map;
}

export function findMatchingOpenEwldEntry(
  title: string,
  index: Map<string, OpenEwldCatalogEntry>
): OpenEwldCatalogEntry | undefined {
  if (!title || index.size === 0) return undefined;
  for (const key of getTitleMatchKeys(title)) {
    const found = index.get(key);
    if (found) return found;
  }
  return undefined;
}

/**
 * Loads the ~502 public-domain MusicXML lead sheets from 00sapo/OpenEWLD on GitHub.
 * Uses localStorage 7-day cache + verified curated fallback if offline or rate-limited.
 */
export async function loadOpenEwldCatalog(): Promise<{
  entries: OpenEwldCatalogEntry[];
  fromFallback: boolean;
}> {
  if (catalogMemoryCache && catalogMemoryCache.length > 0) {
    return { entries: catalogMemoryCache, fromFallback: false };
  }

  try {
    const rawCached = localStorage.getItem(OPEN_EWLD_CACHE_KEY);
    if (rawCached) {
      const parsed = JSON.parse(rawCached) as {
        savedAt?: number;
        paths?: string[];
      };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < OPEN_EWLD_CACHE_TTL_MS &&
        Array.isArray(parsed.paths) &&
        parsed.paths.length > 50
      ) {
        const entries = parsed.paths.map(pathToCatalogEntry);
        catalogMemoryCache = entries;
        return { entries, fromFallback: false };
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }

  try {
    const res = await fetch(OPEN_EWLD_TREE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status}`);
    }
    const data = (await res.json()) as {
      tree?: Array<{ path?: string; type?: string }>;
    };
    const paths = (data.tree ?? [])
      .filter(
        (node) =>
          node.type === 'blob' &&
          typeof node.path === 'string' &&
          node.path.startsWith('dataset/') &&
          node.path.toLowerCase().endsWith('.mxl')
      )
      .map((node) => node.path as string);

    if (paths.length > 0) {
      const entries = paths.map(pathToCatalogEntry);
      catalogMemoryCache = entries;
      try {
        localStorage.setItem(
          OPEN_EWLD_CACHE_KEY,
          JSON.stringify({ savedAt: Date.now(), paths })
        );
      } catch {
        // Ignore quota errors
      }
      return { entries, fromFallback: false };
    }
  } catch {
    // Fall back gracefully to curated verified jazz subset
  }

  const fallbackEntries = FEATURED_EWLD_PATHS.map(pathToCatalogEntry);
  return { entries: fallbackEntries, fromFallback: true };
}

/**
 * Extracts raw MusicXML text from either a compressed .mxl (ZIP) ArrayBuffer or plain UTF-8 .xml/.musicxml.
 */
export async function extractMusicXmlFromArrayBuffer(
  buffer: ArrayBuffer,
  filename = 'score.xml'
): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const isZipMagic =
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (isZipMagic || filename.toLowerCase().endsWith('.mxl')) {
    const zip = await JSZip.loadAsync(buffer);
    let rootXmlPath: string | null = null;

    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      try {
        const containerXml = await containerFile.async('string');
        const doc = new DOMParser().parseFromString(
          containerXml,
          'application/xml'
        );
        const rootfileEl = doc.querySelector('rootfile');
        const fullPath = rootfileEl?.getAttribute('full-path');
        if (fullPath && zip.file(fullPath)) {
          rootXmlPath = fullPath;
        }
      } catch {
        // Fallback to scanning zip entries below
      }
    }

    if (!rootXmlPath) {
      const candidates = Object.keys(zip.files).filter(
        (name) =>
          !zip.files[name].dir &&
          !name.toUpperCase().startsWith('META-INF/') &&
          /\.(xml|musicxml)$/i.test(name)
      );
      rootXmlPath = candidates[0] ?? null;
    }

    if (!rootXmlPath) {
      throw new Error('Archivio .mxl non valido: nessun file MusicXML trovato.');
    }

    const xmlFile = zip.file(rootXmlPath);
    if (!xmlFile) {
      throw new Error('Impossibile leggere il file MusicXML interno.');
    }
    return xmlFile.async('string');
  }

  const decoder = new TextDecoder('utf-8');
  return decoder.decode(bytes);
}

export async function extractMusicXmlFromFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return extractMusicXmlFromArrayBuffer(buffer, file.name);
}

/**
 * Downloads and parses a public-domain .mxl lead sheet from 00sapo/OpenEWLD via jsDelivr CDN (with raw GitHub fallback).
 */
export async function fetchOpenEwldScore(
  entry: OpenEwldCatalogEntry
): Promise<ParsedMusicXmlScore> {
  const cachedXml = scoreXmlMemoryCache.get(entry.path);
  const shareRef: ScoreShareRef = { source: 'ewld', path: entry.path };
  if (cachedXml) {
    return parseMusicXmlScore(cachedXml, {
      id: entry.id,
      fallbackTitle: entry.title,
      fallbackComposer: entry.composer,
      sourceLabel: 'OpenEWLD (Pubblico Dominio)',
      shareRef,
    });
  }

  const encodedPath = encodeGithubPath(entry.path);
  const urls = [
    `https://cdn.jsdelivr.net/gh/00sapo/OpenEWLD@master/${encodedPath}`,
    `https://raw.githubusercontent.com/00sapo/OpenEWLD/master/${encodedPath}`,
  ];

  let lastError: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const buffer = await res.arrayBuffer();
      const xml = await extractMusicXmlFromArrayBuffer(buffer, entry.path);
      scoreXmlMemoryCache.set(entry.path, xml);
      return parseMusicXmlScore(xml, {
        id: entry.id,
        fallbackTitle: entry.title,
        fallbackComposer: entry.composer,
        sourceLabel: 'OpenEWLD (Pubblico Dominio)',
        shareRef,
      });
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Impossibile scaricare "${entry.title}" da OpenEWLD (${
      lastError instanceof Error ? lastError.message : 'errore di rete'
    }).`
  );
}

// ============================================================================
// MusicXML Harmonic & Structural Parser -> KRONO BackingSection[]
// ============================================================================

const FIFTHS_TO_MAJOR_KEY: Record<number, string> = {
  [-7]: 'Cb',
  [-6]: 'Gb',
  [-5]: 'Db',
  [-4]: 'Ab',
  [-3]: 'Eb',
  [-2]: 'Bb',
  [-1]: 'F',
  0: 'C',
  1: 'G',
  2: 'D',
  3: 'A',
  4: 'E',
  5: 'B',
  6: 'F#',
  7: 'C#',
};

const FIFTHS_TO_MINOR_KEY: Record<number, string> = {
  [-7]: 'Abm',
  [-6]: 'Ebm',
  [-5]: 'Bbm',
  [-4]: 'Fm',
  [-3]: 'Cm',
  [-2]: 'Gm',
  [-1]: 'Dm',
  0: 'Am',
  1: 'Em',
  2: 'Bm',
  3: 'F#m',
  4: 'C#m',
  5: 'G#m',
  6: 'D#m',
  7: 'A#m',
};

function alterToAccidental(alter: number): string {
  if (alter >= 2) return '##';
  if (alter === 1) return '#';
  if (alter === -1) return 'b';
  if (alter <= -2) return 'bb';
  return '';
}

function mapMusicXmlKindToSuffix(kindValue: string, kindText: string): string {
  const k = kindValue.trim().toLowerCase();
  const text = kindText.trim();

  switch (k) {
    case 'major':
      return '';
    case 'minor':
      return 'm';
    case 'augmented':
      return 'aug';
    case 'diminished':
      return 'dim';
    case 'dominant':
      return '7';
    case 'major-seventh':
      return 'maj7';
    case 'minor-seventh':
      return 'm7';
    case 'diminished-seventh':
      return 'dim7';
    case 'augmented-seventh':
      return '7#5';
    case 'half-diminished':
      return 'm7b5';
    case 'major-minor':
      return 'mMaj7';
    case 'major-sixth':
      return '6';
    case 'minor-sixth':
      return 'm6';
    case 'dominant-ninth':
      return '9';
    case 'major-ninth':
      return 'maj9';
    case 'minor-ninth':
      return 'm9';
    case 'dominant-11th':
      return '11';
    case 'major-11th':
      return 'maj11';
    case 'minor-11th':
      return 'm11';
    case 'dominant-13th':
      return '13';
    case 'major-13th':
      return 'maj13';
    case 'minor-13th':
      return 'm13';
    case 'suspended-second':
      return 'sus2';
    case 'suspended-fourth':
      return 'sus4';
    case 'power':
      return '5';
    case 'none':
      return 'NC';
    default:
      if (text) {
        if (text === '-' || text === 'min') return 'm';
        if (text === '-7' || text === 'min7') return 'm7';
        if (text === '^7' || text === 'Δ' || text === 'Δ7') return 'maj7';
        if (text === 'ø' || text === 'ø7') return 'm7b5';
        if (text === 'o' || text === 'o7') return 'dim7';
        return text;
      }
      return '';
  }
}

function parseHarmonyElement(harmonyEl: Element): string | null {
  const rootStep = harmonyEl
    .querySelector('root > root-step')
    ?.textContent?.trim()
    .toUpperCase();
  if (!rootStep) {
    const kindVal = harmonyEl.querySelector('kind')?.textContent?.trim().toLowerCase();
    if (kindVal === 'none') return 'NC';
    return null;
  }

  const rootAlterNum = Number(
    harmonyEl.querySelector('root > root-alter')?.textContent?.trim() ?? '0'
  );
  const rootAcc = Number.isFinite(rootAlterNum)
    ? alterToAccidental(Math.round(rootAlterNum))
    : '';

  const kindEl = harmonyEl.querySelector('kind');
  const kindVal = kindEl?.textContent?.trim() ?? 'major';
  const kindText = kindEl?.getAttribute('text') ?? '';
  let suffix = mapMusicXmlKindToSuffix(kindVal, kindText);
  if (suffix === 'NC') return 'NC';

  // Parse <degree> alterations (e.g., b5, #5, b9, #9, #11, b13)
  const degreeEls = Array.from(harmonyEl.querySelectorAll('degree'));
  for (const deg of degreeEls) {
    const degType = deg.querySelector('degree-type')?.textContent?.trim().toLowerCase();
    const degValue = Number(deg.querySelector('degree-value')?.textContent?.trim() ?? '0');
    const degAlter = Number(deg.querySelector('degree-alter')?.textContent?.trim() ?? '0');
    if (degType === 'subtract' || !Number.isFinite(degValue)) continue;

    if (degValue === 5 && degAlter === -1 && !suffix.includes('b5')) {
      suffix += 'b5';
    } else if (degValue === 5 && degAlter === 1 && !suffix.includes('#5') && suffix !== 'aug') {
      suffix += '#5';
    } else if (degValue === 9 && degAlter === -1 && !suffix.includes('b9')) {
      suffix += 'b9';
    } else if (degValue === 9 && degAlter === 1 && !suffix.includes('#9')) {
      suffix += '#9';
    } else if (degValue === 11 && degAlter === 1 && !suffix.includes('#11')) {
      suffix += '#11';
    } else if (degValue === 13 && degAlter === -1 && !suffix.includes('b13')) {
      suffix += 'b13';
    }
  }

  const bassStep = harmonyEl
    .querySelector('bass > bass-step')
    ?.textContent?.trim()
    .toUpperCase();
  let slash = '';
  if (bassStep) {
    const bassAlterNum = Number(
      harmonyEl.querySelector('bass > bass-alter')?.textContent?.trim() ?? '0'
    );
    const bassAcc = Number.isFinite(bassAlterNum)
      ? alterToAccidental(Math.round(bassAlterNum))
      : '';
    const bassName = `${bassStep}${bassAcc}`;
    if (bassName !== `${rootStep}${rootAcc}`) {
      slash = `/${bassName}`;
    }
  }

  return `${rootStep}${rootAcc}${suffix}${slash}`;
}

function normalizeMusicXmlChordWord(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  s = s.replace(/²/g, '6');
  s = s.replace(/∆/g, 'maj7').replace(/Δ/g, 'maj7');
  // Unwrap parenthesized alterations (e.g. E7(#5) -> E7#5, Bm7(b5) -> Bm7b5, G7(b9) -> G7b9)
  s = s.replace(/\(([#b]?\d+[#b]?)\)/g, '$1');
  s = s.replace(/\((maj7|m7|dim7|aug7)\)/g, '$1');
  s = s.replace(/[()]/g, '');
  return s.trim();
}

function isLikelyMusicXmlChordText(raw: string): boolean {
  const t = raw.trim();
  if (!t || t.split(/\s+/).length > 2) return false;
  if (
    /^(allegro|andante|adagio|presto|moderato|largo|vivace|lento|tempo|rit|rall|accel|fine|coda|segno|da capo|dal segno|p|pp|ppp|f|ff|fff|mp|mf|sfz|fp|solo|tutti|intro|outro|verse|chorus|bridge|melody|swing|bossa|ballad|waltz|rubato|colla parte|legato|staccato|pizz|arco|simile|cresc|dim)$/i.test(
      t
    )
  ) {
    return false;
  }
  if (!/^[A-Ga-g]([#b]|##|bb)?/i.test(t) && !/^(NC|N\.C\.?)$/i.test(t)) {
    return false;
  }
  const cleaned = normalizeMusicXmlChordWord(t);
  if (!cleaned) return false;
  const parsed = parseChordSymbol(cleaned);
  return !parsed.isNoChord && parsed.intervals.length > 0;
}

export function parseMusicXmlScore(
  xml: string,
  options?: {
    id?: string;
    fallbackTitle?: string;
    fallbackComposer?: string;
    sourceLabel?: string;
    shareRef?: ScoreShareRef;
  }
): ParsedMusicXmlScore {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Il file MusicXML contiene errori di sintassi e non può essere aperto.');
  }

  const workTitle =
    doc.querySelector('work > work-title')?.textContent?.trim() ||
    doc.querySelector('movement-title')?.textContent?.trim() ||
    options?.fallbackTitle ||
    'Spartito MusicXML';

  const composerEl =
    doc.querySelector('identification > creator[type="composer"]') ||
    doc.querySelector('identification > creator');
  const composer =
    composerEl?.textContent?.trim() || options?.fallbackComposer || 'Autore sconosciuto';

  // Extract raw embedded tempo metadata (final BPM is scaled once <time> beat-type is known)
  const rawSoundTempoAttr = doc.querySelector('sound[tempo]')?.getAttribute('tempo');
  const rawPerMinuteText = doc.querySelector('metronome > per-minute')?.textContent?.trim();
  const rawBeatUnitText = doc.querySelector('metronome > beat-unit')?.textContent?.trim().toLowerCase();
  const hasMetronomeDot = doc.querySelector('metronome > beat-unit-dot') !== null;
  let bpm: number | undefined;

  // Extract initial key signature label
  let keyLabel: string | undefined;
  const firstFifths = doc.querySelector('attributes > key > fifths')?.textContent?.trim();
  const firstMode = doc.querySelector('attributes > key > mode')?.textContent?.trim().toLowerCase();
  if (firstFifths !== undefined) {
    const fifthsNum = Number(firstFifths);
    if (Number.isFinite(fifthsNum)) {
      keyLabel =
        firstMode === 'minor'
          ? FIFTHS_TO_MINOR_KEY[fifthsNum] ?? 'Am'
          : FIFTHS_TO_MAJOR_KEY[fifthsNum] ?? 'C';
    }
  }

  const firstPart = doc.querySelector('part');
  const measureEls = firstPart ? Array.from(firstPart.querySelectorAll(':scope > measure')) : [];

  let divisions = 1;
  let beatsPerBar = 4;
  let beatUnit: 4 | 8 = 4;
  let firstTimeCaptured = false;

  let pickupBeats = 0;
  let hasAnyHarmony = false;
  let lastChordSymbol = keyLabel ? (keyLabel.endsWith('m') ? `${keyLabel}7` : `${keyLabel}maj7`) : 'Cmaj7';

  interface ParsedMeasureChords {
    rehearsal?: string;
    slots: Array<{ symbol: string; beats: number }>;
  }

  const STEP_TO_SEMITONE: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };

  interface RawTimedNote {
    startBeat: number;
    durationBeats: number;
    midi: number;
    velocity: number;
    tieStart: boolean;
    tieStop: boolean;
  }

  const parsedMeasures: ParsedMeasureChords[] = [];
  const rawTimedNotes: RawTimedNote[] = [];
  let runningMeasureStartBeat = 0;

  for (let mIdx = 0; mIdx < measureEls.length; mIdx++) {
    const mEl = measureEls[mIdx];

    // Read <attributes>
    const divText = mEl.querySelector('attributes > divisions')?.textContent?.trim();
    if (divText) {
      const d = Number(divText);
      if (Number.isFinite(d) && d > 0) divisions = d;
    }

    const timeEl = mEl.querySelector('attributes > time');
    if (timeEl) {
      const timeSym = timeEl.getAttribute('symbol')?.toLowerCase();
      if (timeSym === 'cut') {
        if (!firstTimeCaptured) {
          beatsPerBar = 4;
          beatUnit = 4;
          firstTimeCaptured = true;
        }
      } else if (timeSym === 'common') {
        if (!firstTimeCaptured) {
          beatsPerBar = 4;
          beatUnit = 4;
          firstTimeCaptured = true;
        }
      }
    }

    const beatsText = mEl.querySelector('attributes > time > beats')?.textContent?.trim();
    const beatTypeText = mEl.querySelector('attributes > time > beat-type')?.textContent?.trim();
    if (beatsText && beatTypeText) {
      let b = Number(beatsText);
      let bt = Number(beatTypeText);
      if (Number.isFinite(b) && b >= 1 && b <= 12) {
        if (bt === 2) {
          // Convert cut time / alla breve (e.g. 2/2) cleanly to quarter-note meter (4/4) for KRONO band engine
          b = Math.min(12, b * 2);
          bt = 4;
        }
        if (bt === 4 || bt === 8) {
          if (!firstTimeCaptured) {
            beatsPerBar = Math.round(b);
            beatUnit = bt as 4 | 8;
            firstTimeCaptured = true;
          }
        }
      }
    }

    const ticksPerBeat = divisions * (4 / beatUnit);
    const fullMeasureTicks = Math.max(1, Math.round(beatsPerBar * ticksPerBeat));

    const rehearsal = mEl
      .querySelector('direction > direction-type > rehearsal')
      ?.textContent?.trim();

    let cursorTicks = 0;
    let lastNoteOnsetTicks = 0;
    let maxTicks = 0;
    const rawHarmonies: Array<{ tick: number; symbol: string }> = [];
    const measureNotes: Array<{
      tickOffset: number;
      durTicks: number;
      midi: number;
      staff: number;
      tieStart: boolean;
      tieStop: boolean;
    }> = [];

    for (const child of Array.from(mEl.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'harmony') {
        const sym = parseHarmonyElement(child);
        if (sym) {
          const offsetText = child.querySelector('offset')?.textContent?.trim();
          const offsetTicks = offsetText && Number.isFinite(Number(offsetText)) ? Number(offsetText) : 0;
          const tick = Math.max(0, cursorTicks + offsetTicks);
          rawHarmonies.push({ tick, symbol: sym });
          hasAnyHarmony = true;
        }
      } else if (tag === 'direction') {
        // Read chord symbols written as <words> inside direction-type
        const wordsEls = Array.from(child.querySelectorAll('direction-type > words, words'));
        for (const wEl of wordsEls) {
          const text = wEl.textContent?.trim();
          if (text && isLikelyMusicXmlChordText(text)) {
            const sym = normalizeMusicXmlChordWord(text);
            if (sym) {
              const offsetText = child.querySelector('offset')?.textContent?.trim();
              const offsetTicks = offsetText && Number.isFinite(Number(offsetText)) ? Number(offsetText) : 0;
              const tick = Math.max(0, cursorTicks + offsetTicks);
              rawHarmonies.push({ tick, symbol: sym });
              hasAnyHarmony = true;
            }
          }
        }
      } else if (tag === 'note') {
        const isChordTone = child.querySelector('chord') !== null;
        const isGrace = child.querySelector('grace') !== null;
        const isRest = child.querySelector('rest') !== null;
        if (isGrace) continue;

        const dur = Number(child.querySelector('duration')?.textContent?.trim() ?? '0');
        const safeDur = Number.isFinite(dur) && dur > 0 ? dur : 0;
        const onsetTicks = isChordTone ? lastNoteOnsetTicks : cursorTicks;

        if (!isRest && safeDur > 0) {
          const stepStr = child.querySelector('pitch > step')?.textContent?.trim().toUpperCase();
          const octNum = Number(child.querySelector('pitch > octave')?.textContent?.trim() ?? '4');
          const alterNum = Number(child.querySelector('pitch > alter')?.textContent?.trim() ?? '0');
          const staffNum = Number(child.querySelector('staff')?.textContent?.trim() ?? '1');

          if (stepStr && stepStr in STEP_TO_SEMITONE && Number.isFinite(octNum)) {
            const semitone = STEP_TO_SEMITONE[stepStr] + (Number.isFinite(alterNum) ? Math.round(alterNum) : 0);
            const midi = Math.max(21, Math.min(108, (Math.round(octNum) + 1) * 12 + semitone));
            const tieEls = Array.from(child.querySelectorAll('tie'));
            const tieStart = tieEls.some((t) => t.getAttribute('type') === 'start');
            const tieStop = tieEls.some((t) => t.getAttribute('type') === 'stop');

            measureNotes.push({
              tickOffset: onsetTicks,
              durTicks: safeDur,
              midi,
              staff: Number.isFinite(staffNum) ? staffNum : 1,
              tieStart,
              tieStop,
            });
          }
        }

        if (!isChordTone) {
          lastNoteOnsetTicks = cursorTicks;
          if (safeDur > 0) {
            cursorTicks += safeDur;
            if (cursorTicks > maxTicks) maxTicks = cursorTicks;
          }
        }
      } else if (tag === 'forward') {
        const dur = Number(child.querySelector('duration')?.textContent?.trim() ?? '0');
        if (Number.isFinite(dur) && dur > 0) {
          cursorTicks += dur;
          if (cursorTicks > maxTicks) maxTicks = cursorTicks;
        }
      } else if (tag === 'backup') {
        const dur = Number(child.querySelector('duration')?.textContent?.trim() ?? '0');
        if (Number.isFinite(dur) && dur > 0) {
          cursorTicks = Math.max(0, cursorTicks - dur);
        }
      }
    }

    // Detect pickup/anacrusis measure (measure 0 or implicit="yes" or clearly partial length)
    const measureNumAttr = mEl.getAttribute('number') ?? '';
    const isImplicit = mEl.getAttribute('implicit') === 'yes';
    if (
      mIdx === 0 &&
      (isImplicit ||
        measureNumAttr === '0' ||
        (maxTicks > 0 && maxTicks < fullMeasureTicks * 0.88))
    ) {
      pickupBeats = Number((maxTicks / ticksPerBeat).toFixed(3));
      // Place pickup notes just before beat 0 (so they sound at the end of Count-In & on loop pickup!)
      for (const n of measureNotes) {
        const relBeat = n.tickOffset / ticksPerBeat;
        const durBeats = Math.max(0.06, n.durTicks / ticksPerBeat);
        rawTimedNotes.push({
          startBeat: relBeat - pickupBeats,
          durationBeats: durBeats,
          midi: n.midi,
          velocity: n.staff === 1 ? 0.78 : 0.56,
          tieStart: n.tieStart,
          tieStop: n.tieStop,
        });
      }
      if (rawHarmonies.length > 0) {
        lastChordSymbol = rawHarmonies[rawHarmonies.length - 1].symbol;
      }
      continue;
    }

    // Store measure notes aligned strictly to Bar 1 Beat 1 = 0
    for (const n of measureNotes) {
      const beatInBar = n.tickOffset / ticksPerBeat;
      const durBeats = Math.max(0.06, n.durTicks / ticksPerBeat);
      // Musical phrasing contour: downbeats & strong beats slightly warmer/accented; left-hand staff softer
      const isDownbeat = Math.abs(beatInBar) < 0.05;
      const isStrongBeat = Math.abs(beatInBar - Math.round(beatInBar)) < 0.05;
      const baseVel = isDownbeat ? 0.88 : isStrongBeat ? 0.81 : 0.74;
      rawTimedNotes.push({
        startBeat: runningMeasureStartBeat + beatInBar,
        durationBeats: durBeats,
        midi: n.midi,
        velocity: n.staff === 1 ? baseVel : baseVel * 0.7,
        tieStart: n.tieStart,
        tieStop: n.tieStop,
      });
    }
    runningMeasureStartBeat += beatsPerBar;

    // Deduplicate harmonies landing on the same tick (keep the last one at that tick)
    rawHarmonies.sort((a, b) => a.tick - b.tick);
    const deduped: Array<{ tick: number; symbol: string }> = [];
    for (const h of rawHarmonies) {
      const snappedBeat = Math.min(
        beatsPerBar - 1,
        Math.max(0, Math.round(h.tick / ticksPerBeat))
      );
      const last = deduped[deduped.length - 1];
      if (last && last.tick === snappedBeat) {
        last.symbol = h.symbol;
      } else {
        deduped.push({ tick: snappedBeat, symbol: h.symbol });
      }
    }

    const measureSlots: Array<{ symbol: string; beats: number }> = [];
    if (deduped.length === 0) {
      measureSlots.push({ symbol: lastChordSymbol, beats: beatsPerBar });
    } else {
      // If first harmony enters after beat 0, carry previous chord until then
      if (deduped[0].tick > 0) {
        measureSlots.push({ symbol: lastChordSymbol, beats: deduped[0].tick });
      }
      for (let i = 0; i < deduped.length; i++) {
        const curBeat = deduped[i].tick;
        const nextBeat =
          i + 1 < deduped.length ? deduped[i + 1].tick : beatsPerBar;
        const spanBeats = Math.max(1, nextBeat - curBeat);
        measureSlots.push({ symbol: deduped[i].symbol, beats: spanBeats });
        lastChordSymbol = deduped[i].symbol;
      }

      // Normalize total beats in this measure to exactly beatsPerBar
      let sum = measureSlots.reduce((acc, s) => acc + s.beats, 0);
      if (sum !== beatsPerBar && measureSlots.length > 0) {
        const diff = beatsPerBar - sum;
        const tail = measureSlots[measureSlots.length - 1];
        tail.beats = Math.max(1, tail.beats + diff);
        sum = measureSlots.reduce((acc, s) => acc + s.beats, 0);
        while (sum > beatsPerBar && measureSlots.length > 1) {
          measureSlots.pop();
          sum = measureSlots.reduce((acc, s) => acc + s.beats, 0);
        }
        if (sum < beatsPerBar && measureSlots.length > 0) {
          measureSlots[measureSlots.length - 1].beats += beatsPerBar - sum;
        }
      }
    }

    parsedMeasures.push({ rehearsal, slots: measureSlots });
  }

  // Build BackingSection[] grouped by rehearsal marks or clean 8-bar sections
  const stamp = Date.now();
  const sections: BackingSection[] = [];
  const hasRehearsalMarks = parsedMeasures.some((m) => Boolean(m.rehearsal));

  if (parsedMeasures.length === 0) {
    sections.push({
      id: `sec-xml-${stamp}-0`,
      name: 'Sezione A',
      repeats: 1,
      chords: [
        { id: `ch-xml-${stamp}-0`, symbol: lastChordSymbol, beats: beatsPerBar },
        { id: `ch-xml-${stamp}-1`, symbol: lastChordSymbol, beats: beatsPerBar },
        { id: `ch-xml-${stamp}-2`, symbol: lastChordSymbol, beats: beatsPerBar },
        { id: `ch-xml-${stamp}-3`, symbol: lastChordSymbol, beats: beatsPerBar },
      ],
    });
  } else if (hasRehearsalMarks) {
    let currentChords: ChordSlot[] = [];
    let currentName = 'Sezione A';
    let secIdx = 0;

    const flush = () => {
      if (currentChords.length === 0) return;
      sections.push({
        id: `sec-xml-${stamp}-${secIdx}`,
        name: currentName,
        repeats: 1,
        chords: currentChords,
      });
      secIdx += 1;
      currentChords = [];
    };

    parsedMeasures.forEach((m, mIdx) => {
      if (m.rehearsal && currentChords.length > 0) {
        flush();
      }
      if (m.rehearsal) {
        currentName =
          m.rehearsal.length <= 2
            ? `Sezione ${m.rehearsal.toUpperCase()}`
            : m.rehearsal;
      }
      m.slots.forEach((slot, sIdx) => {
        currentChords.push({
          id: `ch-xml-${stamp}-${mIdx}-${sIdx}`,
          symbol: slot.symbol,
          beats: slot.beats,
        });
      });
    });
    flush();
  } else {
    // Group cleanly into 8-measure sections (or 12 bars if total is 12-bar blues)
    const barsPerSection = parsedMeasures.length === 12 ? 12 : 8;
    for (let start = 0; start < parsedMeasures.length; start += barsPerSection) {
      const slice = parsedMeasures.slice(start, start + barsPerSection);
      const secIdx = Math.floor(start / barsPerSection);
      const letter = String.fromCharCode(65 + (secIdx % 26));
      const chords: ChordSlot[] = [];
      slice.forEach((m, relIdx) => {
        m.slots.forEach((slot, sIdx) => {
          chords.push({
            id: `ch-xml-${stamp}-${start + relIdx}-${sIdx}`,
            symbol: slot.symbol,
            beats: slot.beats,
          });
        });
      });
      sections.push({
        id: `sec-xml-${stamp}-${secIdx}`,
        name: `Sezione ${letter}`,
        repeats: 1,
        chords,
      });
    }
  }

  // Merge tied notes (<tie type="start"/> -> <tie type="stop"/>) and sort chronologically
  rawTimedNotes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
  const melodyNotes: MelodyNoteEvent[] = [];
  const activeTieByMidi = new Map<number, MelodyNoteEvent>();

  for (const n of rawTimedNotes) {
    const existingTie = n.tieStop ? activeTieByMidi.get(n.midi) : undefined;
    if (existingTie) {
      existingTie.durationBeats += n.durationBeats;
      if (!n.tieStart) {
        activeTieByMidi.delete(n.midi);
      }
      continue;
    }

    const ev: MelodyNoteEvent = {
      startBeat: Number(n.startBeat.toFixed(4)),
      durationBeats: Number(n.durationBeats.toFixed(4)),
      midi: n.midi,
      velocity: n.velocity,
    };
    melodyNotes.push(ev);
    if (n.tieStart) {
      activeTieByMidi.set(n.midi, ev);
    }
  }

  const totalMelodyBeats = Math.max(beatsPerBar, runningMeasureStartBeat);

  // Convert MusicXML tempo (always quarter-notes/min in <sound tempo>, or beat-unit in <metronome>)
  // to KRONO scheduler BPM (1 beat = 1/beatUnit note; e.g. eighth-notes/min when beatUnit === 8).
  const parsedSoundTempo = rawSoundTempoAttr !== null && rawSoundTempoAttr !== undefined
    ? Number(rawSoundTempoAttr)
    : NaN;
  const parsedPerMinute = rawPerMinuteText ? Number(rawPerMinuteText) : NaN;
  if (Number.isFinite(parsedSoundTempo) && parsedSoundTempo >= 24 && parsedSoundTempo <= 360) {
    const scaled = beatUnit === 8 ? parsedSoundTempo * 2 : parsedSoundTempo;
    bpm = Math.max(30, Math.min(360, Math.round(scaled)));
  } else if (Number.isFinite(parsedPerMinute) && parsedPerMinute >= 24 && parsedPerMinute <= 360) {
    const unitQuarters =
      rawBeatUnitText === 'whole'
        ? 4
        : rawBeatUnitText === 'half'
          ? 2
          : rawBeatUnitText === 'eighth'
            ? 0.5
            : rawBeatUnitText === '16th'
              ? 0.25
              : rawBeatUnitText === 'dotted-quarter'
                ? 1.5
                : 1;
    const dotMult = hasMetronomeDot && rawBeatUnitText !== 'dotted-quarter' ? 1.5 : 1;
    const quarterBpm = parsedPerMinute * unitQuarters * dotMult;
    const scaled = beatUnit === 8 ? quarterBpm * 2 : quarterBpm;
    bpm = Math.max(30, Math.min(360, Math.round(scaled)));
  }

  return {
    id: options?.id ?? `xml-${stamp}`,
    title: workTitle,
    composer,
    xml,
    sourceLabel: options?.sourceLabel ?? 'File MusicXML',
    shareRef: options?.shareRef,
    beatsPerBar,
    beatUnit,
    bpm,
    keyLabel,
    pickupBeats,
    measureCount: parsedMeasures.length,
    hasChords: hasAnyHarmony,
    sections,
    melodyNotes,
    totalMelodyBeats,
  };
}

// ============================================================================
// Compact MusicXML Builder for Instant Offline Public-Domain & Jazz Demo Scores
// ============================================================================

interface DemoNoteSpec {
  step?: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
  alter?: -1 | 0 | 1;
  octave?: number;
  duration: number; // in 8th notes (divisions = 2 -> 1=eighth, 2=quarter, 3=dotted quarter, 4=half, 6=dotted half, 8=whole)
  rest?: boolean;
  tieStart?: boolean;
  tieStop?: boolean;
  chord?: { root: string; alter?: number; kind: string; text?: string };
}

function durationToTypeAndDot(dur: number): { type: string; dot: boolean } {
  switch (dur) {
    case 1:
      return { type: 'eighth', dot: false };
    case 2:
      return { type: 'quarter', dot: false };
    case 3:
      return { type: 'quarter', dot: true };
    case 4:
      return { type: 'half', dot: false };
    case 6:
      return { type: 'half', dot: true };
    case 8:
    default:
      return { type: 'whole', dot: false };
  }
}

function buildDemoMusicXml(spec: {
  title: string;
  composer: string;
  fifths: number;
  bpm: number;
  measures: DemoNoteSpec[][];
}): string {
  const measureStrings = spec.measures.map((events, idx) => {
    const attrBlock =
      idx === 0
        ? `
      <attributes>
        <divisions>2</divisions>
        <key><fifths>${spec.fifths}</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${spec.bpm}</per-minute></metronome></direction-type>
        <sound tempo="${spec.bpm}"/>
      </direction>`
        : '';

    const body = events
      .map((ev) => {
        const harmonyBlock = ev.chord
          ? `
      <harmony>
        <root>
          <root-step>${ev.chord.root}</root-step>${
              ev.chord.alter ? `<root-alter>${ev.chord.alter}</root-alter>` : ''
            }
        </root>
        <kind${ev.chord.text ? ` text="${ev.chord.text}"` : ''}>${ev.chord.kind}</kind>
      </harmony>`
          : '';

        const { type, dot } = durationToTypeAndDot(ev.duration);
        if (ev.rest || !ev.step) {
          return `${harmonyBlock}
      <note>
        <rest/>
        <duration>${ev.duration}</duration>
        <type>${type}</type>${dot ? '<dot/>' : ''}
      </note>`;
        }

        const tieXml = `${ev.tieStop ? '<tie type="stop"/>' : ''}${
          ev.tieStart ? '<tie type="start"/>' : ''
        }`;
        const tiedNotations =
          ev.tieStart || ev.tieStop
            ? `<notations>${ev.tieStop ? '<tied type="stop"/>' : ''}${
                ev.tieStart ? '<tied type="start"/>' : ''
              }</notations>`
            : '';

        return `${harmonyBlock}
      <note>
        <pitch>
          <step>${ev.step}</step>${
            ev.alter ? `<alter>${ev.alter}</alter>` : ''
          }
          <octave>${ev.octave ?? 4}</octave>
        </pitch>
        <duration>${ev.duration}</duration>${tieXml}
        <type>${type}</type>${dot ? '<dot/>' : ''}${tiedNotations}
      </note>`;
      })
      .join('');

    const barline =
      idx === spec.measures.length - 1
        ? `<barline location="right"><bar-style>light-heavy</bar-style></barline>`
        : '';

    return `
    <measure number="${idx + 1}">${attrBlock}${body}${barline}
    </measure>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${spec.title}</work-title></work>
  <identification>
    <creator type="composer">${spec.composer}</creator>
  </identification>
  <part-list>
    <score-part id="P1"><part-name>Melody</part-name></score-part>
  </part-list>
  <part id="P1">${measureStrings.join('')}
  </part>
</score-partwise>`;
}

export const BUILTIN_DEMO_SCORES: BuiltinDemoScoreMeta[] = [
  {
    id: 'demo-bb-jazz-blues',
    title: 'KRONO Bb Jazz Blues',
    composer: 'KRONO Studio (Demo Offline)',
    subtitle: '12-bar Swing Blues in Bb · Melodia + Accordi',
    keyLabel: 'Bb',
    bpm: 126,
    xml: buildDemoMusicXml({
      title: 'KRONO Bb Jazz Blues',
      composer: 'KRONO Studio',
      fifths: -2,
      bpm: 126,
      measures: [
        // 1: Bb7
        [
          { step: 'F', octave: 4, duration: 2, chord: { root: 'B', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'F', octave: 5, duration: 2 },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'C', octave: 5, duration: 1 },
        ],
        // 2: Eb7
        [
          { step: 'D', alter: -1, octave: 5, duration: 3, chord: { root: 'E', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'G', octave: 4, duration: 2 },
          { rest: true, duration: 2 },
        ],
        // 3: Bb7
        [
          { step: 'F', octave: 4, duration: 2, chord: { root: 'B', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'F', octave: 5, duration: 2 },
          { step: 'G', octave: 5, duration: 2 },
        ],
        // 4: Fm7 | Bb7
        [
          { step: 'A', alter: -1, octave: 5, duration: 2, chord: { root: 'F', kind: 'minor-seventh', text: 'm7' } },
          { step: 'F', octave: 5, duration: 2 },
          { step: 'D', octave: 5, duration: 2, chord: { root: 'B', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 5: Eb7
        [
          { step: 'G', octave: 4, duration: 2, chord: { root: 'E', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'D', alter: -1, octave: 5, duration: 1 },
          { step: 'E', alter: -1, octave: 5, duration: 2 },
          { step: 'D', alter: -1, octave: 5, duration: 2 },
        ],
        // 6: Edim7
        [
          { step: 'C', octave: 5, duration: 2, chord: { root: 'E', kind: 'diminished-seventh', text: 'dim7' } },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
          { step: 'G', octave: 4, duration: 4 },
        ],
        // 7: Bb7
        [
          { step: 'F', octave: 4, duration: 2, chord: { root: 'B', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'C', octave: 5, duration: 1 },
          { step: 'D', octave: 5, duration: 4 },
        ],
        // 8: G7
        [
          { step: 'F', octave: 5, duration: 2, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'B', octave: 4, duration: 1 },
          { step: 'A', alter: -1, octave: 4, duration: 2 },
          { step: 'G', octave: 4, duration: 2 },
        ],
        // 9: Cm7
        [
          { step: 'E', alter: -1, octave: 5, duration: 2, chord: { root: 'C', kind: 'minor-seventh', text: 'm7' } },
          { step: 'C', octave: 5, duration: 1 },
          { step: 'B', alter: -1, octave: 4, duration: 1 },
          { step: 'G', octave: 4, duration: 2 },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 10: F7
        [
          { step: 'A', octave: 4, duration: 2, chord: { root: 'F', kind: 'dominant', text: '7' } },
          { step: 'C', octave: 5, duration: 1 },
          { step: 'E', alter: -1, octave: 5, duration: 1 },
          { step: 'D', octave: 5, duration: 2 },
          { step: 'C', octave: 5, duration: 2 },
        ],
        // 11: Bb7 | G7
        [
          { step: 'B', alter: -1, octave: 4, duration: 4, chord: { root: 'B', alter: -1, kind: 'dominant', text: '7' } },
          { step: 'D', octave: 5, duration: 2, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { step: 'B', octave: 4, duration: 2 },
        ],
        // 12: Cm7 | F7
        [
          { step: 'C', octave: 5, duration: 2, chord: { root: 'C', kind: 'minor-seventh', text: 'm7' } },
          { step: 'E', alter: -1, octave: 5, duration: 2 },
          { step: 'F', octave: 5, duration: 2, chord: { root: 'F', kind: 'dominant', text: '7' } },
          { rest: true, duration: 2 },
        ],
      ],
    }),
  },
  {
    id: 'demo-when-the-saints',
    title: 'When The Saints Go Marching In',
    composer: 'Tradizionale (Pubblico Dominio)',
    subtitle: '16-bar New Orleans Swing in F · Melodia + Accordi',
    keyLabel: 'F',
    bpm: 136,
    xml: buildDemoMusicXml({
      title: 'When The Saints Go Marching In',
      composer: 'Tradizionale (Pubblico Dominio)',
      fifths: -1,
      bpm: 136,
      measures: [
        // 1: F6
        [
          { rest: true, duration: 2, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
          { step: 'F', octave: 4, duration: 2 },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 2: F6
        [
          { step: 'C', octave: 5, duration: 8, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
        ],
        // 3: F6
        [
          { rest: true, duration: 2, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
          { step: 'F', octave: 4, duration: 2 },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 4: F6
        [
          { step: 'C', octave: 5, duration: 8, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
        ],
        // 5: F6
        [
          { rest: true, duration: 2, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
          { step: 'F', octave: 4, duration: 2 },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 6: F6
        [
          { step: 'C', octave: 5, duration: 4, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
          { step: 'A', octave: 4, duration: 4 },
        ],
        // 7: C7
        [
          { step: 'F', octave: 4, duration: 4, chord: { root: 'C', kind: 'dominant', text: '7' } },
          { step: 'A', octave: 4, duration: 4 },
        ],
        // 8: C7
        [
          { step: 'G', octave: 4, duration: 6, chord: { root: 'C', kind: 'dominant', text: '7' } },
          { rest: true, duration: 2 },
        ],
        // 9: F7
        [
          { rest: true, duration: 2, chord: { root: 'F', kind: 'dominant', text: '7' } },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'G', octave: 4, duration: 2 },
        ],
        // 10: Bbmaj7
        [
          { step: 'F', octave: 4, duration: 4, chord: { root: 'B', alter: -1, kind: 'major-seventh', text: 'maj7' } },
          { step: 'F', octave: 4, duration: 2 },
          { step: 'A', octave: 4, duration: 2 },
        ],
        // 11: Bbm6
        [
          { step: 'C', octave: 5, duration: 4, chord: { root: 'B', alter: -1, kind: 'minor-sixth', text: 'm6' } },
          { step: 'C', octave: 5, duration: 2 },
          { step: 'B', alter: -1, octave: 4, duration: 2 },
        ],
        // 12: F6 | D7
        [
          { step: 'A', octave: 4, duration: 6, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
          { step: 'A', octave: 4, duration: 2, chord: { root: 'D', kind: 'dominant', text: '7' } },
        ],
        // 13: G7
        [
          { step: 'B', alter: -1, octave: 4, duration: 4, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { step: 'C', octave: 5, duration: 4 },
        ],
        // 14: C7
        [
          { step: 'A', octave: 4, duration: 4, chord: { root: 'C', kind: 'dominant', text: '7' } },
          { step: 'G', octave: 4, duration: 4 },
        ],
        // 15: F6
        [
          { step: 'F', octave: 4, duration: 8, chord: { root: 'F', kind: 'major-sixth', text: '6' } },
        ],
        // 16: C7
        [
          { rest: true, duration: 4, chord: { root: 'C', kind: 'dominant', text: '7' } },
          { step: 'G', octave: 4, duration: 2 },
          { step: 'C', octave: 5, duration: 2 },
        ],
      ],
    }),
  },
  {
    id: 'demo-ii-v-i-etude',
    title: 'KRONO II-V-I Swing Etude',
    composer: 'KRONO Studio (Demo Offline)',
    subtitle: '8-bar Jazz Line in C · Ideale per studio & trasposizione Bb/Eb',
    keyLabel: 'C',
    bpm: 120,
    xml: buildDemoMusicXml({
      title: 'KRONO II-V-I Swing Etude',
      composer: 'KRONO Studio',
      fifths: 0,
      bpm: 120,
      measures: [
        // 1: Dm7
        [
          { step: 'D', octave: 4, duration: 1, chord: { root: 'D', kind: 'minor-seventh', text: 'm7' } },
          { step: 'F', octave: 4, duration: 1 },
          { step: 'A', octave: 4, duration: 1 },
          { step: 'C', octave: 5, duration: 1 },
          { step: 'E', octave: 5, duration: 2 },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'C', octave: 5, duration: 1 },
        ],
        // 2: G7
        [
          { step: 'B', octave: 4, duration: 1, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { step: 'A', alter: -1, octave: 4, duration: 1 },
          { step: 'G', octave: 4, duration: 1 },
          { step: 'F', octave: 4, duration: 1 },
          { step: 'E', octave: 4, duration: 2 },
          { step: 'F', octave: 4, duration: 2 },
        ],
        // 3: Cmaj7
        [
          { step: 'G', octave: 4, duration: 2, chord: { root: 'C', kind: 'major-seventh', text: 'maj7' } },
          { step: 'B', octave: 4, duration: 1 },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'E', octave: 5, duration: 4 },
        ],
        // 4: A7
        [
          { step: 'G', octave: 5, duration: 2, chord: { root: 'A', kind: 'dominant', text: '7' } },
          { step: 'F', octave: 5, duration: 1 },
          { step: 'E', octave: 5, duration: 1 },
          { step: 'C', alter: 1, octave: 5, duration: 2 },
          { step: 'E', octave: 5, duration: 2 },
        ],
        // 5: Dm7
        [
          { step: 'F', octave: 5, duration: 2, chord: { root: 'D', kind: 'minor-seventh', text: 'm7' } },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'C', octave: 5, duration: 1 },
          { step: 'A', octave: 4, duration: 2 },
          { step: 'C', octave: 5, duration: 2 },
        ],
        // 6: G7
        [
          { step: 'B', octave: 4, duration: 2, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { step: 'D', octave: 5, duration: 1 },
          { step: 'F', octave: 5, duration: 1 },
          { step: 'A', alter: -1, octave: 5, duration: 2 },
          { step: 'G', octave: 5, duration: 2 },
        ],
        // 7: Em7 | A7
        [
          { step: 'G', octave: 5, duration: 2, chord: { root: 'E', kind: 'minor-seventh', text: 'm7' } },
          { step: 'E', octave: 5, duration: 2 },
          { step: 'C', alter: 1, octave: 5, duration: 2, chord: { root: 'A', kind: 'dominant', text: '7' } },
          { step: 'G', octave: 4, duration: 2 },
        ],
        // 8: Dm7 | G7
        [
          { step: 'A', octave: 4, duration: 2, chord: { root: 'D', kind: 'minor-seventh', text: 'm7' } },
          { step: 'C', octave: 5, duration: 2 },
          { step: 'B', octave: 4, duration: 2, chord: { root: 'G', kind: 'dominant', text: '7' } },
          { rest: true, duration: 2 },
        ],
      ],
    }),
  },
];

export function getParsedDemoScore(demoId: string): ParsedMusicXmlScore {
  const meta =
    BUILTIN_DEMO_SCORES.find((d) => d.id === demoId) ?? BUILTIN_DEMO_SCORES[0];
  return parseMusicXmlScore(meta.xml, {
    id: meta.id,
    fallbackTitle: meta.title,
    fallbackComposer: meta.composer,
    sourceLabel: 'Demo Offline',
    shareRef: { source: 'demo', id: meta.id },
  });
}
