import type { MidiRepoId, ScoreShareRef, ParsedMusicXmlScore } from './musicXmlLoader';
import type { MelodyInstrumentId } from '../types/audio';

export type ShareReadingOffset = 0 | 2 | 9;
export type ShareViewMode = 'notation' | 'split';

export interface ShareScoreLinkParams {
  shareRef: ScoreShareRef;
  bpm?: number;
  transposeSemitones?: number;
  readingOffset?: ShareReadingOffset;
  melodyEnabled?: boolean;
  melodyInstrument?: MelodyInstrumentId;
  viewMode?: ShareViewMode;
  assignmentNote?: string;
}

export interface ParsedShareLink {
  shareRef: ScoreShareRef;
  bpm?: number;
  transposeSemitones?: number;
  readingOffset?: ShareReadingOffset;
  melodyEnabled?: boolean;
  melodyInstrument?: MelodyInstrumentId;
  viewMode: ShareViewMode;
  assignmentNote?: string;
}

const VALID_MELODY_INSTRUMENTS = new Set<MelodyInstrumentId>([
  'grand_piano',
  'sax_tenor',
  'trumpet_muted',
  'flute',
  'vibraphone',
  'jazz_guitar',
  'rhodes_73',
]);

const VALID_MIDI_REPOS = new Set<MidiRepoId>([
  'classtab',
  'pop',
  'rock',
  'pianooo',
  'classical',
  'chopin',
  'bach',
  'joplin',
]);

const MIDI_REPO_ALLOWED_PREFIX: Record<MidiRepoId, string> = {
  classtab: 'midi/',
  pop: '',
  rock: '',
  pianooo: 'public/',
  classical: 'dataset/classical_music_midi/',
  chopin: 'scores_midi/',
  bach: 'data/midi/',
  joplin: '',
};

/**
 * Strictly validates repository-relative file paths so shared links can NEVER fetch arbitrary URLs or traverse directories.
 */
function isSafeRepoPath(raw: string, allowedPrefix: string, allowedExt: RegExp): boolean {
  if (!raw || raw.length > 260) return false;
  if (raw.includes('..') || raw.includes('://') || raw.includes('\\') || raw.startsWith('/')) {
    return false;
  }
  if (allowedPrefix && !raw.startsWith(allowedPrefix)) return false;
  if (!allowedExt.test(raw)) return false;
  return /^[\p{L}\p{N}_.\-/()'?,\s+&!★–—@[\]]+$/u.test(raw);
}

/**
 * Builds a clean, self-contained shareable URL pointing directly to an open-source score + study settings.
 */
export function buildScoreShareUrl(params: ShareScoreLinkParams): string {
  const qs = new URLSearchParams();
  const ref = params.shareRef;
  qs.set('src', ref.source);

  if (ref.source === 'ewld' || ref.source === 'mt') {
    qs.set('path', ref.path);
  } else if (ref.source === 'midi') {
    qs.set('repo', ref.repoId);
    qs.set('path', ref.path);
  } else if (ref.source === 'iv') {
    qs.set('path', ref.path);
    qs.set('kind', ref.kind);
  } else if (ref.source === 'nott') {
    qs.set('cat', ref.categoryId);
    qs.set('idx', String(ref.tuneIndex));
  } else if (ref.source === 'demo') {
    qs.set('id', ref.id);
  }

  if (typeof params.bpm === 'number' && Number.isFinite(params.bpm)) {
    qs.set('bpm', String(Math.round(Math.max(40, Math.min(260, params.bpm)))));
  }
  if (typeof params.transposeSemitones === 'number' && params.transposeSemitones !== 0) {
    qs.set('tr', String(Math.max(-6, Math.min(6, Math.round(params.transposeSemitones)))));
  }
  if (params.readingOffset === 2 || params.readingOffset === 9) {
    qs.set('read', String(params.readingOffset));
  }
  if (typeof params.melodyEnabled === 'boolean') {
    qs.set('mel', params.melodyEnabled ? '1' : '0');
  }
  if (params.melodyInstrument && VALID_MELODY_INSTRUMENTS.has(params.melodyInstrument)) {
    qs.set('minst', params.melodyInstrument);
  }
  if (params.viewMode) {
    qs.set('view', params.viewMode);
  }
  const cleanNote = (params.assignmentNote ?? '').trim().slice(0, 180);
  if (cleanNote) {
    qs.set('note', cleanNote);
  }

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?${qs.toString()}`;
}

/**
 * Parses and strictly validates incoming ?src=... (or #share=...) deep-link parameters.
 */
export function parseScoreShareUrl(search: string, hash = ''): ParsedShareLink | null {
  let rawQuery = search.startsWith('?') ? search.slice(1) : search;
  if (!rawQuery && hash.startsWith('#share=')) {
    rawQuery = hash.slice('#share='.length);
  }
  if (!rawQuery) return null;

  const qs = new URLSearchParams(rawQuery);
  const src = qs.get('src');
  if (!src) return null;

  let shareRef: ScoreShareRef | null = null;

  if (src === 'ewld') {
    const path = qs.get('path') ?? '';
    if (isSafeRepoPath(path, 'dataset/', /\.mxl$/i)) {
      shareRef = { source: 'ewld', path };
    }
  } else if (src === 'mt') {
    const path = qs.get('path') ?? '';
    if (isSafeRepoPath(path, 'scores/', /\.mxl$/i)) {
      shareRef = { source: 'mt', path };
    }
  } else if (src === 'iv') {
    const path = qs.get('path') ?? '';
    const kindRaw = qs.get('kind');
    const kind: 'melody' | 'transcription' | 'solo' =
      kindRaw === 'transcription' || kindRaw === 'solo' ? kindRaw : 'melody';
    if (isSafeRepoPath(path, 'leadsheets/', /\.ls$/i)) {
      shareRef = { source: 'iv', path, kind };
    }
  } else if (src === 'nott') {
    const cat = (qs.get('cat') ?? '').trim();
    const idx = Number(qs.get('idx'));
    if (/^[a-z0-9-]+$/.test(cat) && Number.isInteger(idx) && idx >= 0 && idx < 5000) {
      shareRef = { source: 'nott', categoryId: cat, tuneIndex: idx };
    }
  } else if (src === 'midi') {
    const repoRaw = (qs.get('repo') ?? '').trim() as MidiRepoId;
    const path = qs.get('path') ?? '';
    if (
      VALID_MIDI_REPOS.has(repoRaw) &&
      isSafeRepoPath(path, MIDI_REPO_ALLOWED_PREFIX[repoRaw], /\.(mid|midi)$/i)
    ) {
      shareRef = { source: 'midi', repoId: repoRaw, path };
    }
  } else if (src === 'demo') {
    const id = (qs.get('id') ?? '').trim();
    if (/^[a-z0-9-]+$/.test(id) && id.length <= 64) {
      shareRef = { source: 'demo', id };
    }
  }

  if (!shareRef) return null;

  const bpmRaw = qs.get('bpm');
  const bpmNum = bpmRaw !== null ? Number(bpmRaw) : NaN;
  const bpm =
    Number.isFinite(bpmNum) && bpmNum >= 40 && bpmNum <= 260
      ? Math.round(bpmNum)
      : undefined;

  const trRaw = qs.get('tr');
  const trNum = trRaw !== null ? Number(trRaw) : NaN;
  const transposeSemitones =
    Number.isFinite(trNum) && trNum >= -6 && trNum <= 6
      ? Math.round(trNum)
      : undefined;

  const readRaw = qs.get('read');
  const readingOffset: ShareReadingOffset | undefined =
    readRaw === '2' ? 2 : readRaw === '9' ? 9 : readRaw === '0' ? 0 : undefined;

  const melRaw = qs.get('mel');
  const melodyEnabled = melRaw === '1' ? true : melRaw === '0' ? false : undefined;

  const minstRaw = qs.get('minst') as MelodyInstrumentId | null;
  const melodyInstrument =
    minstRaw && VALID_MELODY_INSTRUMENTS.has(minstRaw) ? minstRaw : undefined;

  const viewRaw = qs.get('view');
  const viewMode: ShareViewMode = viewRaw === 'split' ? 'split' : 'notation';

  const noteRaw = (qs.get('note') ?? '').trim().slice(0, 180);
  const assignmentNote = noteRaw.length > 0 ? noteRaw : undefined;

  return {
    shareRef,
    bpm,
    transposeSemitones,
    readingOffset,
    melodyEnabled,
    melodyInstrument,
    viewMode,
    assignmentNote,
  };
}

/**
 * Lazily fetches and parses the exact score referenced by a validated share link.
 */
export async function resolveSharedScore(
  parsed: ParsedShareLink
): Promise<ParsedMusicXmlScore> {
  const ref = parsed.shareRef;

  if (ref.source === 'demo') {
    const { getParsedDemoScore } = await import('./musicXmlLoader');
    return getParsedDemoScore(ref.id);
  }

  if (ref.source === 'ewld') {
    const { fetchOpenEwldScore } = await import('./musicXmlLoader');
    const parts = ref.path.split('/');
    const composer = (parts[1] ?? 'Pubblico Dominio').replace(/_/g, ' ');
    const title = (parts[2] ?? parts[parts.length - 1] ?? 'Spartito')
      .replace(/\.mxl$/i, '')
      .replace(/_/g, ' ');
    return fetchOpenEwldScore({
      id: `ewld-${ref.path}`,
      title,
      composer,
      path: ref.path,
    });
  }

  if (ref.source === 'nott') {
    const { loadNottinghamCategory, convertNottinghamAbcToScore } = await import(
      './openSourceCatalogs'
    );
    const list = await loadNottinghamCategory(ref.categoryId);
    const match =
      list.find((e) => e.tuneIndex === ref.tuneIndex) ?? list[0];
    if (!match) {
      throw new Error('Brano Nottingham non trovato nella categoria richiesta.');
    }
    return convertNottinghamAbcToScore(match);
  }

  if (ref.source === 'iv') {
    const { fetchImproVisorMelodyScore } = await import('./openSourceCatalogs');
    const filename = ref.path.split('/').pop() ?? 'Jazz Solo';
    const title = filename.replace(/\.ls$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    return fetchImproVisorMelodyScore({
      id: `iv-${ref.kind}-${filename}`,
      title,
      artistOrFolder: 'Impro-Visor Jazz',
      kind: ref.kind,
      path: ref.path,
    });
  }

  if (ref.source === 'midi') {
    const { fetchOpenSourceMidiByRef } = await import('./openSourceMidiCatalog');
    return fetchOpenSourceMidiByRef(ref.repoId, ref.path);
  }

  // ref.source === 'mt'
  const { fetchMuseTrainerScore } = await import('./openSourceCatalogs');
  const title = ref.path
    .replace(/^scores\//i, '')
    .replace(/\.mxl$/i, '')
    .replace(/_/g, ' ');
  return fetchMuseTrainerScore({
    id: `mt-${ref.path}`,
    title,
    composer: 'Pubblico Dominio',
    path: ref.path,
  });
}
