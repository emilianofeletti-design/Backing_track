import { MelodyInstrumentId } from '../types/audio';
import { ParsedMusicXmlScore, ScoreShareRef, parseMusicXmlScore } from './musicXmlLoader';

export interface DirectMidiNoteEvent {
  startBeat: number;
  durationBeats: number;
  midi: number;
  velocity: number; // 0..1
}

export interface DirectMidiTrack {
  id: string;
  name: string;
  channel: number;
  program: number;
  volume: number; // 0..1
  pan: number; // -1..1
  notes: DirectMidiNoteEvent[];
}

export interface DirectMidiDrumHit {
  startBeat: number;
  gmNote: number;
  velocity: number; // 0..1
}

export interface DirectMidiTimeline {
  totalBeats: number;
  tracks: DirectMidiTrack[];
  drumHits: DirectMidiDrumHit[];
  programsUsed: number[];
}

export interface MidiTrackOption {
  id: string;
  label: string;
  channel: number; // 0-based (9 = drums)
  programName: string;
  noteCount: number;
  avgPitch: number;
  polyphonyRatio: number;
  isRecommendedMelody: boolean;
}

export interface MidiScoreMeta {
  sessionId: string;
  tracks: MidiTrackOption[];
  activeTrackId: string;
  suggestedInstrument?: MelodyInstrumentId;
  detectedChordCount: number;
  directTimeline?: DirectMidiTimeline;
}

interface RawMidiNote {
  startTick: number;
  endTick: number;
  midi: number;
  velocity: number; // 0..127
  channel: number;
}

interface ParsedMidiTrack {
  id: string;
  name: string;
  channel: number;
  program: number;
  programName: string;
  volume: number;
  pan: number;
  notes: RawMidiNote[];
  avgPitch: number;
  polyphonyRatio: number;
  melodyScore: number;
  isRecommendedMelody: boolean;
}

interface ParsedMidiDocument {
  sessionId: string;
  title: string;
  composer: string;
  sourcePrefix: string;
  shareRef?: ScoreShareRef;
  ticksPerQuarter: number;
  bpm: number;
  beatsPerBar: number;
  beatUnit: 4 | 8;
  fifths: number;
  mode: 'major' | 'minor';
  baseOriginTick: number;
  songMaxTick: number;
  tracks: ParsedMidiTrack[];
  drumNotes: RawMidiNote[];
  allHarmonyNotes: RawMidiNote[];
}

// In-memory cache of loaded local MIDI documents so users can switch tracks instantly
const midiDocumentCache = new Map<string, ParsedMidiDocument>();

const GM_PROGRAM_NAMES: string[] = [
  'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano',
  'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavinet',
  'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone',
  'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
  'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ',
  'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
  'Acoustic Guitar (nylon)', 'Acoustic Guitar (steel)', 'Electric Guitar (jazz)', 'Electric Guitar (clean)',
  'Electric Guitar (muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics',
  'Acoustic Bass', 'Electric Bass (finger)', 'Electric Bass (pick)', 'Fretless Bass',
  'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
  'Violin', 'Viola', 'Cello', 'Contrabass',
  'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
  'String Ensemble 1', 'String Ensemble 2', 'SynthStrings 1', 'SynthStrings 2',
  'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
  'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet',
  'French Horn', 'Brass Section', 'SynthBrass 1', 'SynthBrass 2',
  'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax',
  'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
  'Piccolo', 'Flute', 'Recorder', 'Pan Flute',
  'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
  'Lead 1 (square)', 'Lead 2 (sawtooth)', 'Lead 3 (calliope)', 'Lead 4 (chiff)',
  'Lead 5 (charang)', 'Lead 6 (voice)', 'Lead 7 (fifths)', 'Lead 8 (bass + lead)',
  'Pad 1 (new age)', 'Pad 2 (warm)', 'Pad 3 (polysynth)', 'Pad 4 (choir)',
  'Pad 5 (bowed)', 'Pad 6 (metallic)', 'Pad 7 (halo)', 'Pad 8 (sweep)',
  'FX 1 (rain)', 'FX 2 (soundtrack)', 'FX 3 (crystal)', 'FX 4 (atmosphere)',
  'FX 5 (brightness)', 'FX 6 (goblins)', 'FX 7 (echoes)', 'FX 8 (sci-fi)',
  'Sitar', 'Banjo', 'Shamisen', 'Koto',
  'Kalimba', 'Bagpipe', 'Fiddle', 'Shanai',
  'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock',
  'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
  'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet',
  'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot',
];

function gmProgramToMelodyInstrument(program: number, trackName: string): MelodyInstrumentId {
  const lower = trackName.toLowerCase();
  if (/sax|clarinet|oboe|horn/.test(lower) || (program >= 64 && program <= 71)) {
    return 'sax_tenor';
  }
  if (/trumpet|tromb|brass|cornet|flugel/.test(lower) || (program >= 56 && program <= 63)) {
    return 'trumpet_muted';
  }
  if (/flute|piccolo|whistle|ocarina|recorder|violin/.test(lower) || (program >= 72 && program <= 79)) {
    return 'flute';
  }
  if (/vibe|vibraph|marimba|glock|celesta/.test(lower) || (program >= 8 && program <= 15)) {
    return 'vibraphone';
  }
  if (/guitar|chitarra|banjo/.test(lower) || (program >= 24 && program <= 31)) {
    return 'jazz_guitar';
  }
  if (/rhodes|epiano|e\.piano|electric piano|wurli/.test(lower) || program === 4 || program === 5) {
    return 'rhodes_73';
  }
  return 'grand_piano';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeMidiString(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return text.replace(/[\x00-\x1F\x7F]+/g, ' ').trim();
  } catch {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b >= 32 && b !== 127) out += String.fromCharCode(b);
    }
    return out.replace(/\s+/g, ' ').trim();
  }
}

export function isMidiFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mid') || lower.endsWith('.midi') || lower.endsWith('.kar') || lower.endsWith('.rmi')) {
    return true;
  }
  return file.type === 'audio/midi' || file.type === 'audio/x-midi';
}

// ============================================================================
// Binary Standard MIDI File (SMF Format 0 & 1, plus RIFF/RMID) Parser
// ============================================================================

function findMThdOffset(bytes: Uint8Array): number {
  // Normal SMF starts at byte 0 with "MThd"
  if (
    bytes.length >= 14 &&
    bytes[0] === 0x4d &&
    bytes[1] === 0x54 &&
    bytes[2] === 0x68 &&
    bytes[3] === 0x64
  ) {
    return 0;
  }
  // RIFF/RMID container wraps MThd inside a "data" chunk (search first 512 bytes)
  const searchLimit = Math.min(bytes.length - 14, 512);
  for (let i = 0; i <= searchLimit; i++) {
    if (
      bytes[i] === 0x4d &&
      bytes[i + 1] === 0x54 &&
      bytes[i + 2] === 0x68 &&
      bytes[i + 3] === 0x64
    ) {
      return i;
    }
  }
  return -1;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readVarLen(bytes: Uint8Array, pos: number, end: number): { value: number; nextPos: number } {
  let value = 0;
  let p = pos;
  for (let i = 0; i < 4 && p < end; i++) {
    const b = bytes[p++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return { value, nextPos: p };
}

function estimateKeyFromNotes(notes: RawMidiNote[]): { fifths: number; mode: 'major' | 'minor' } {
  if (notes.length === 0) return { fifths: 0, mode: 'major' };
  const hist = new Array<number>(12).fill(0);
  for (const n of notes) {
    const durWeight = Math.max(1, Math.min(8, (n.endTick - n.startTick) / 120));
    hist[n.midi % 12] += durWeight;
  }
  // Krumhansl-Schmuckler major/minor key profiles
  const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const majorPcToFifths: Record<number, number> = {
    0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: -6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1,
  };
  const minorPcToFifths: Record<number, number> = {
    9: 0, 4: 1, 11: 2, 6: 3, 1: 4, 8: 5, 3: -6, 10: -5, 5: -4, 0: -3, 7: -2, 2: -1,
  };

  let bestScore = -Infinity;
  let bestFifths = 0;
  let bestMode: 'major' | 'minor' = 'major';

  for (let tonic = 0; tonic < 12; tonic++) {
    let majScore = 0;
    let minScore = 0;
    for (let pc = 0; pc < 12; pc++) {
      const idx = (pc - tonic + 12) % 12;
      majScore += hist[pc] * majorProfile[idx];
      minScore += hist[pc] * minorProfile[idx];
    }
    if (majScore > bestScore) {
      bestScore = majScore;
      bestFifths = majorPcToFifths[tonic] ?? 0;
      bestMode = 'major';
    }
    if (minScore > bestScore) {
      bestScore = minScore;
      bestFifths = minorPcToFifths[tonic] ?? 0;
      bestMode = 'minor';
    }
  }
  return { fifths: bestFifths, mode: bestMode };
}

function sanitizeTrackName(rawName: string): string {
  const trimmed = rawName.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (/^[-_=*.~#|/\\+]{3,}$/.test(trimmed)) return '';
  if (
    /^(untitled|track\s*\d+|midi(\s*track)?|tempo(\s*track)?|control|copyright|setup|gm\s*setup|gs\s*reset|system|channel\s*\d+)$/i.test(
      trimmed
    )
  ) {
    return '';
  }
  return trimmed;
}

interface TrackScoringContext {
  songMaxTick: number;
  ticksPerQuarter: number;
  measureTicksMidi: number;
  maxMelodicNotes: number;
  songActiveBars: number;
  allLyricTicks: number[];
  trackLyricCount: number;
}

function hasNearbyTick(sortedTicks: number[], target: number, tolerance: number): boolean {
  if (sortedTicks.length === 0) return false;
  let lo = 0;
  let hi = sortedTicks.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const diff = sortedTicks[mid] - target;
    if (Math.abs(diff) <= tolerance) return true;
    if (diff < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

function computeTrackMetrics(
  notes: RawMidiNote[],
  name: string,
  program: number,
  channel: number,
  ctx: TrackScoringContext
): { avgPitch: number; polyphonyRatio: number; melodyScore: number } {
  const {
    songMaxTick,
    ticksPerQuarter,
    measureTicksMidi,
    maxMelodicNotes,
    songActiveBars,
    allLyricTicks,
    trackLyricCount,
  } = ctx;

  const sorted = [...notes].sort((a, b) => a.startTick - b.startTick || b.midi - a.midi);
  let pitchSum = 0;
  let overlapCount = 0;
  let shortCount = 0;
  let off16Count = 0;
  let lyricAlignedCount = 0;
  let activeEnd = -1;
  const step16 = Math.max(1, ticksPerQuarter / 4);
  const tol16 = Math.max(1, ticksPerQuarter * 0.06);
  const shortThresh = ticksPerQuarter * 0.26;
  const lyricTol = Math.max(1, ticksPerQuarter * 0.28);
  const activeBars = new Set<number>();
  const pitchClasses = new Set<number>();

  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    pitchSum += n.midi;
    pitchClasses.add(((n.midi % 12) + 12) % 12);
    if (measureTicksMidi > 0) {
      activeBars.add(Math.floor(n.startTick / measureTicksMidi));
    }
    if (allLyricTicks.length >= 6 && hasNearbyTick(allLyricTicks, n.startTick, lyricTol)) {
      lyricAlignedCount++;
    }
    const dur = Math.max(1, n.endTick - n.startTick);
    if (dur < shortThresh) shortCount++;
    const rem16 = n.startTick % step16;
    if (Math.min(rem16, step16 - rem16) > tol16) off16Count++;
    if (activeEnd > n.startTick + dur * 0.35) {
      overlapCount++;
    }
    if (n.endTick > activeEnd) activeEnd = n.endTick;
  }

  const count = Math.max(1, sorted.length);
  const avgPitch = sorted.length > 0 ? pitchSum / sorted.length : 60;
  const polyphonyRatio = sorted.length > 0 ? overlapCount / sorted.length : 0;
  const shortRatio = shortCount / count;
  const off16Ratio = off16Count / count;
  const lyricMatchRatio = lyricAlignedCount / count;
  const spanTicks =
    sorted.length > 1 ? sorted[sorted.length - 1].endTick - sorted[0].startTick : 0;
  const coverage = songMaxTick > 0 ? Math.min(1, spanTicks / songMaxTick) : 0.5;

  let score = 0;
  if (channel === 9) {
    return { avgPitch, polyphonyRatio, melodyScore: -1000 };
  }

  // Track name hints
  const lower = name.toLowerCase();
  const hasLeadName =
    /(melod|lead|vocal|sing|theme|solo|cant|voce|tema)/.test(lower) ||
    /\bvoice\b(?!\s*[ivx0-9]+\b)/.test(lower);
  if (hasLeadName) score += 50;
  if (/(sax|trumpet|tromb|flute|clarinet|oboe|violin|horn|soprano|alto|tenor)/.test(lower)) score += 26;
  if (/(^up:|(\b|^)(upper|rh|right(\s*hand)?)\b)/.test(lower)) score += 28;
  if (/(bass|basso|drum|perc|\bkit\b|\bchords?\b|\bcomp\b|\bpad\b|string|accomp|\bleft\b|\blh\b|\blower\b|down:|rhythm)/.test(lower)) {
    score -= 42;
  }
  if (/(click|metro|tempo)/.test(lower) && sorted.length < 40) {
    score -= 42;
  }
  // Slightly prefer primary numbered tracks ("MELODY 1", "Staff-1") over secondary fill tracks ("MELODY 4", "Staff-3")
  if (/\b1\b/.test(lower)) score += 5;
  else if (/\b[3-9]\b/.test(lower)) score -= 5;

  // GM Program hints
  if (program >= 52 && program <= 87) score += 22; // Voice, Brass, Reeds, Pipes, Synth Lead
  else if (program >= 40 && program <= 43) score += 12; // Solo strings
  else if (program >= 0 && program <= 15) score += 8; // Piano / Vibes
  else if (program >= 24 && program <= 31) score += 6; // Guitar
  else if (program >= 32 && program <= 39) score -= 45; // Bass
  else if (program >= 48 && program <= 51) score -= 18; // String ensemble
  else if (program >= 112 && program <= 127) score -= 60; // Percussive / Sound Effects
  else if (program >= 88 && program <= 111) score -= 24; // Pads / Synth FX / Ethnic

  // Lyric synchronization hints (strong signal for karaoke/pop vocal lines!)
  if (trackLyricCount >= 8) score += 30;
  else if (allLyricTicks.length >= 8 && sorted.length >= 20 && lyricMatchRatio >= 0.32) {
    score += 28;
  }

  // Melodic register & monophony hints (guard against >C7 SFX/click/cue tracks)
  if (avgPitch > 96) score -= 45;
  else if (avgPitch > 84) score += 8;
  else if (avgPitch >= 62 && avgPitch <= 84) score += 26;
  else if (avgPitch >= 57 && avgPitch < 62) score += 14;
  else if (avgPitch >= 52 && avgPitch < 57) score -= 16;
  else if (avgPitch < 52) score -= 40;

  if (polyphonyRatio <= 0.12) score += 25;
  else if (polyphonyRatio <= 0.28) score += 12;
  else if (polyphonyRatio >= 0.72) score -= 18;
  else if (polyphonyRatio >= 0.58 && avgPitch < 60) score -= 18;
  else if (polyphonyRatio >= 0.45 && sorted.length >= 100 && !hasLeadName && !/(^up:|upper|\brh\b)/.test(lower)) {
    score -= 12;
  }

  // Penalize ornament/staccato burst tracks or heavily off-grid FX tracks
  if (shortRatio > 0.55) score -= 22;
  else if (shortRatio > 0.4) score -= 10;
  if (off16Ratio > 0.25) score -= 16;

  // Guard against tiny stub/harmonic/fill tracks stealing the crown from real leads
  if (sorted.length < 8 && maxMelodicNotes >= 25) score -= 75;
  else if (sorted.length < 20 && maxMelodicNotes >= 60) score -= 52;
  else if (sorted.length < 35 && maxMelodicNotes >= 150 && !hasLeadName) score -= 58;
  else if (sorted.length < 40 && maxMelodicNotes >= 220) score -= 34;
  else if (
    !hasLeadName &&
    trackLyricCount < 8 &&
    maxMelodicNotes >= 400 &&
    sorted.length < Math.min(80, Math.round(maxMelodicNotes * 0.08))
  ) {
    score -= 24;
  }

  // Penalize drone / monotonous bell ostinato tracks with <= 3 pitch classes
  if (pitchClasses.size <= 3 && sorted.length >= 16) score -= 26;
  else if (pitchClasses.size >= 6) score += 8;

  // Active-bar density & relative note participation across the arrangement
  const activeBarRatio = songActiveBars > 0 ? activeBars.size / songActiveBars : 0.5;
  score += activeBarRatio * 18;
  score += coverage * 14;
  score += 24 * Math.min(1, sorted.length / Math.max(40, maxMelodicNotes * 0.35));

  return { avgPitch, polyphonyRatio, melodyScore: score };
}

export interface ParseMidiBufferOptions {
  filename: string;
  fallbackTitle?: string;
  fallbackComposer?: string;
  sourceLabel?: string;
  shareRef?: ScoreShareRef;
}

function parseMidiBuffer(buffer: ArrayBuffer, options: ParseMidiBufferOptions): ParsedMidiDocument {
  const filename = options.filename;
  const bytes = new Uint8Array(buffer);
  const mthdOffset = findMThdOffset(bytes);
  if (mthdOffset < 0) {
    throw new Error('File MIDI non valido: intestazione MThd non trovata.');
  }

  const headerLen = readUint32BE(bytes, mthdOffset + 4);
  if (headerLen < 6 || mthdOffset + 8 + headerLen > bytes.length) {
    throw new Error('Intestazione MIDI danneggiata o incompleta.');
  }

  const trackCount = readUint16BE(bytes, mthdOffset + 10);
  const rawDivision = readUint16BE(bytes, mthdOffset + 12);
  const ticksPerQuarter = (rawDivision & 0x8000) === 0 && rawDivision > 0 ? rawDivision : 480;
  const minValidNoteTicks = Math.max(1, Math.round(ticksPerQuarter * 0.03));

  const tempoEvents: Array<{ tick: number; bpm: number }> = [];
  const timeSigEvents: Array<{ tick: number; beatsPerBar: number; beatUnit: 4 | 8 }> = [];
  let fifths: number | null = null;
  let mode: 'major' | 'minor' = 'major';
  let fileTitle = '';
  let fileComposer = '';

  interface RawTrackBucket {
    trackIdx: number;
    name: string;
    channelPrograms: Map<number, number>;
    channelVolumes: Map<number, number>;
    channelPans: Map<number, number>;
    notesByChannel: Map<number, RawMidiNote[]>;
    lyricCount: number;
  }

  const allLyricTickSet = new Set<number>();
  const rawBuckets: RawTrackBucket[] = [];
  let cursor = mthdOffset + 8 + headerLen;
  let parsedTrackIdx = 0;

  while (cursor + 8 <= bytes.length && parsedTrackIdx < Math.max(trackCount, 64)) {
    const isMTrk =
      bytes[cursor] === 0x4d &&
      bytes[cursor + 1] === 0x54 &&
      bytes[cursor + 2] === 0x72 &&
      bytes[cursor + 3] === 0x6b;

    const chunkLen = readUint32BE(bytes, cursor + 4);
    const chunkStart = cursor + 8;
    const chunkEnd = Math.min(bytes.length, chunkStart + chunkLen);

    if (!isMTrk) {
      cursor = chunkEnd;
      continue;
    }

    let p = chunkStart;
    let absTick = 0;
    let runningStatus = 0;
    let trackName = '';
    let lyricCount = 0;
    const channelPrograms = new Map<number, number>();
    const channelVolumes = new Map<number, number>();
    const channelPans = new Map<number, number>();
    const notesByChannel = new Map<number, RawMidiNote[]>();
    // Key = (channel << 8) | pitch -> stack of open note starts
    const activeNotes = new Map<number, Array<{ startTick: number; velocity: number }>>();

    const closeNote = (ch: number, pitch: number, endTick: number) => {
      const key = (ch << 8) | pitch;
      const stack = activeNotes.get(key);
      if (!stack || stack.length === 0) return;
      const open = stack.shift()!;
      const dur = endTick - open.startTick;
      // Discard zero-duration or tiny < 1/32-beat MIDI glitch notes (preserve crisp drum hits on ch 9)
      if (ch !== 9 && dur < minValidNoteTicks) return;
      let list = notesByChannel.get(ch);
      if (!list) {
        list = [];
        notesByChannel.set(ch, list);
      }
      list.push({
        startTick: open.startTick,
        endTick: open.startTick + Math.max(1, dur),
        midi: pitch,
        velocity: open.velocity,
        channel: ch,
      });
    };

    while (p < chunkEnd) {
      const delta = readVarLen(bytes, p, chunkEnd);
      absTick += delta.value;
      p = delta.nextPos;
      if (p >= chunkEnd) break;

      let status = bytes[p];
      if (status < 0x80) {
        if (runningStatus === 0) {
          p++;
          continue;
        }
        status = runningStatus;
      } else {
        p++;
        if (status < 0xf0) {
          runningStatus = status;
        }
      }

      if (status === 0xff) {
        // Meta event
        if (p >= chunkEnd) break;
        const metaType = bytes[p++];
        const lenInfo = readVarLen(bytes, p, chunkEnd);
        const dataStart = lenInfo.nextPos;
        const dataEnd = Math.min(chunkEnd, dataStart + lenInfo.value);
        const data = bytes.subarray(dataStart, dataEnd);
        p = dataEnd;

        if (metaType === 0x03) {
          const text = decodeMidiString(data);
          if (text) {
            const clean = sanitizeTrackName(text);
            if (!trackName && clean) trackName = clean;
            if (!fileTitle && parsedTrackIdx === 0 && clean) fileTitle = clean;
          }
        } else if (metaType === 0x05) {
          const lyrText = decodeMidiString(data);
          if (lyrText) {
            lyricCount++;
            allLyricTickSet.add(absTick);
          }
        } else if (metaType === 0x02 && !fileComposer) {
          const copyText = decodeMidiString(data);
          if (copyText && copyText.length <= 64) fileComposer = copyText;
        } else if (metaType === 0x51 && data.length >= 3) {
          const uspq = (data[0] << 16) | (data[1] << 8) | data[2];
          if (uspq > 0) {
            const rawBpm = Math.round(60_000_000 / uspq);
            tempoEvents.push({
              tick: absTick,
              bpm: Math.max(40, Math.min(240, rawBpm)),
            });
          }
        } else if (metaType === 0x58 && data.length >= 2) {
          const num = data[0];
          const den = 1 << data[1];
          if (num >= 1 && num <= 12 && (den === 4 || den === 8)) {
            timeSigEvents.push({ tick: absTick, beatsPerBar: num, beatUnit: den });
          } else if (num >= 1 && num <= 12 && den === 2) {
            timeSigEvents.push({
              tick: absTick,
              beatsPerBar: Math.min(12, num * 2),
              beatUnit: 4,
            });
          }
        } else if (metaType === 0x59 && data.length >= 2 && fifths === null) {
          const sfRaw = data[0] > 127 ? data[0] - 256 : data[0];
          if (sfRaw >= -7 && sfRaw <= 7) {
            fifths = sfRaw;
            mode = data[1] === 1 ? 'minor' : 'major';
          }
        } else if (metaType === 0x2f) {
          break;
        }
      } else if (status === 0xf0 || status === 0xf7) {
        // SysEx
        const lenInfo = readVarLen(bytes, p, chunkEnd);
        p = Math.min(chunkEnd, lenInfo.nextPos + lenInfo.value);
      } else {
        const msgType = status & 0xf0;
        const ch = status & 0x0f;
        if (msgType === 0xc0) {
          if (p < chunkEnd) {
            const prog = bytes[p++] & 0x7f;
            if (!channelPrograms.has(ch)) channelPrograms.set(ch, prog);
          }
        } else if (msgType === 0xd0) {
          p = Math.min(chunkEnd, p + 1);
        } else if (
          msgType === 0x80 ||
          msgType === 0x90 ||
          msgType === 0xa0 ||
          msgType === 0xb0 ||
          msgType === 0xe0
        ) {
          if (p + 1 >= chunkEnd) break;
          const d1 = bytes[p++] & 0x7f;
          const d2 = bytes[p++] & 0x7f;

          if (msgType === 0xb0) {
            if (d1 === 7 && !channelVolumes.has(ch)) {
              channelVolumes.set(ch, Math.max(0.28, d2 / 127));
            } else if (d1 === 10 && !channelPans.has(ch)) {
              channelPans.set(ch, Math.max(-0.85, Math.min(0.85, (d2 - 64) / 64)));
            }
          } else if (msgType === 0x90 && d2 > 0) {
            const key = (ch << 8) | d1;
            let stack = activeNotes.get(key);
            if (!stack) {
              stack = [];
              activeNotes.set(key, stack);
            }
            // Prevent stuck overlapping identical pitch
            if (stack.length > 0) {
              closeNote(ch, d1, absTick);
            }
            stack.push({ startTick: absTick, velocity: d2 });
          } else if (msgType === 0x80 || (msgType === 0x90 && d2 === 0)) {
            closeNote(ch, d1, absTick);
          }
        }
      }
    }

    // Flush any hanging notes at end of track
    for (const [key, stack] of activeNotes.entries()) {
      const ch = key >> 8;
      const pitch = key & 0xff;
      while (stack.length > 0) {
        closeNote(ch, pitch, Math.max(absTick, stack[0].startTick + ticksPerQuarter));
      }
    }

    if (notesByChannel.size > 0) {
      rawBuckets.push({
        trackIdx: parsedTrackIdx,
        name: trackName,
        channelPrograms,
        channelVolumes,
        channelPans,
        notesByChannel,
        lyricCount,
      });
    }

    parsedTrackIdx++;
    cursor = chunkEnd;
  }

  // Flatten per (track, channel) melodic tracks + collect channel 9 drum hits
  let songMaxTick = 0;
  let songMinTick = Infinity;
  const drumNotes: RawMidiNote[] = [];
  const preliminary: Array<{
    id: string;
    name: string;
    rawName: string;
    channel: number;
    program: number;
    programName: string;
    volume: number;
    pan: number;
    lyricCount: number;
    notes: RawMidiNote[];
  }> = [];

  for (const bucket of rawBuckets) {
    const channels = Array.from(bucket.notesByChannel.keys()).sort((a, b) => a - b);
    for (const ch of channels) {
      const notes = bucket.notesByChannel.get(ch) ?? [];
      if (notes.length === 0) continue;

      if (ch === 9) {
        for (const n of notes) {
          drumNotes.push(n);
          if (n.startTick < songMinTick) songMinTick = n.startTick;
          if (n.endTick > songMaxTick) songMaxTick = n.endTick;
        }
        continue;
      }

      for (const n of notes) {
        if (n.startTick < songMinTick) songMinTick = n.startTick;
        if (n.endTick > songMaxTick) songMaxTick = n.endTick;
      }

      const program = bucket.channelPrograms.get(ch) ?? 0;
      const programName = GM_PROGRAM_NAMES[program] ?? 'Piano';
      const displayName =
        bucket.name && channels.length === 1
          ? bucket.name
          : bucket.name
            ? `${bucket.name} · ${programName}`
            : programName;

      preliminary.push({
        id: `t${bucket.trackIdx}-ch${ch}`,
        name: displayName,
        rawName: bucket.name,
        channel: ch,
        program,
        programName,
        volume: bucket.channelVolumes.get(ch) ?? 0.85,
        pan: bucket.channelPans.get(ch) ?? 0,
        lyricCount: bucket.lyricCount,
        notes,
      });
    }
  }

  if (preliminary.length === 0) {
    throw new Error(
      'Nessuna traccia melodica trovata nel file MIDI (solo batteria o file vuoto).'
    );
  }

  // Select dominant Time Signature (handles 1/8 pickup bars or 2/4 1-bar intros cleanly)
  let beatsPerBar = 4;
  let beatUnit: 4 | 8 = 4;
  let meterAnchorTick = 0;

  if (timeSigEvents.length > 0) {
    const sortedTs = [...timeSigEvents].sort((a, b) => a.tick - b.tick);
    const dedupTs: typeof sortedTs = [];
    for (const ev of sortedTs) {
      const last = dedupTs[dedupTs.length - 1];
      if (last && last.tick === ev.tick) {
        dedupTs[dedupTs.length - 1] = ev;
      } else {
        dedupTs.push(ev);
      }
    }

    const spanByMeter = new Map<string, number>();
    let bestEv = dedupTs[0];
    let bestMeterSpan = -1;
    for (let i = 0; i < dedupTs.length; i++) {
      const ev = dedupTs[i];
      const nextTick = i + 1 < dedupTs.length ? dedupTs[i + 1].tick : Math.max(songMaxTick, ev.tick + ticksPerQuarter);
      const span = Math.max(0, nextTick - ev.tick);
      const key = `${ev.beatsPerBar}/${ev.beatUnit}`;
      const agg = (spanByMeter.get(key) ?? 0) + span;
      spanByMeter.set(key, agg);
      if (agg > bestMeterSpan) {
        bestMeterSpan = agg;
        bestEv = dedupTs.find((x) => `${x.beatsPerBar}/${x.beatUnit}` === key) ?? ev;
      }
    }
    beatsPerBar = bestEv.beatsPerBar;
    beatUnit = bestEv.beatUnit;
    meterAnchorTick = bestEv.tick;
  }

  // Select longest-span Tempo
  let bpm = 120;
  if (tempoEvents.length > 0) {
    const sortedTempo = [...tempoEvents].sort((a, b) => a.tick - b.tick);
    let bestBpm = sortedTempo[0].bpm;
    let bestTempoSpan = -1;
    for (let i = 0; i < sortedTempo.length; i++) {
      const nextTick = i + 1 < sortedTempo.length ? sortedTempo[i + 1].tick : Math.max(songMaxTick, sortedTempo[i].tick + ticksPerQuarter);
      const span = Math.max(0, nextTick - sortedTempo[i].tick);
      if (span > bestTempoSpan) {
        bestTempoSpan = span;
        bestBpm = sortedTempo[i].bpm;
      }
    }
    bpm = bestBpm;
  }

  const measureTicksMidi = ticksPerQuarter * beatsPerBar * (4 / beatUnit);
  const allHarmonyNotes: RawMidiNote[] = [];
  let maxMelodicNotes = 0;
  const allSongBars = new Set<number>();
  for (const t of preliminary) {
    if (t.notes.length > maxMelodicNotes) maxMelodicNotes = t.notes.length;
    for (const n of t.notes) {
      allHarmonyNotes.push(n);
      if (measureTicksMidi > 0) allSongBars.add(Math.floor(n.startTick / measureTicksMidi));
    }
  }
  const allLyricTicks = Array.from(allLyricTickSet).sort((a, b) => a - b);

  const scoredTracks: ParsedMidiTrack[] = preliminary.map((t) => {
    const m = computeTrackMetrics(t.notes, t.rawName, t.program, t.channel, {
      songMaxTick,
      ticksPerQuarter,
      measureTicksMidi,
      maxMelodicNotes,
      songActiveBars: Math.max(1, allSongBars.size),
      allLyricTicks,
      trackLyricCount: t.lyricCount,
    });
    return {
      id: t.id,
      name: t.name,
      channel: t.channel,
      program: t.program,
      programName: t.programName,
      volume: t.volume,
      pan: t.pan,
      notes: t.notes,
      avgPitch: m.avgPitch,
      polyphonyRatio: m.polyphonyRatio,
      melodyScore: m.melodyScore,
      isRecommendedMelody: false,
    };
  });

  // Sort best melody candidates first while keeping deterministic tie-break
  scoredTracks.sort((a, b) => b.melodyScore - a.melodyScore || b.notes.length - a.notes.length);
  scoredTracks[0].isRecommendedMelody = true;

  // Estimate key signature if MIDI didn't specify one
  if (fifths === null) {
    const est = estimateKeyFromNotes(allHarmonyNotes);
    fifths = est.fifths;
    mode = est.mode;
  }

  // Compute grid-aligned base origin tick preserving exact downbeats after pickup/intro bars
  let baseOriginTick = meterAnchorTick;
  if (Number.isFinite(songMinTick)) {
    if (songMinTick >= meterAnchorTick) {
      const skipBars = Math.floor((songMinTick - meterAnchorTick) / measureTicksMidi);
      baseOriginTick = meterAnchorTick + skipBars * measureTicksMidi;
    } else {
      const backBars = Math.ceil((meterAnchorTick - songMinTick) / measureTicksMidi);
      baseOriginTick = meterAnchorTick - backBars * measureTicksMidi;
    }

    // Detect global half-beat export shifts (common in GuitarPro/Tabledit files with a silent count-in)
    const ticksPerScoreBeat = Math.max(12, Math.round(ticksPerQuarter * (4 / beatUnit)));
    const halfBeatMidi = Math.round(ticksPerScoreBeat / 2);
    if (halfBeatMidi >= 12 && allHarmonyNotes.length >= 20 && measureTicksMidi >= ticksPerScoreBeat) {
      const beatTol = Math.max(2, ticksPerScoreBeat * 0.14);
      let earlyBeforeHalfCount = 0;
      for (const n of allHarmonyNotes) {
        if (n.startTick < baseOriginTick + halfBeatMidi - beatTol) {
          earlyBeforeHalfCount++;
        }
      }
      let drumOnBeat = 0;
      let drumHalfBeat = 0;
      for (const d of drumNotes) {
        const rel = ((d.startTick - baseOriginTick) % ticksPerScoreBeat + ticksPerScoreBeat) % ticksPerScoreBeat;
        if (rel <= beatTol || rel >= ticksPerScoreBeat - beatTol) drumOnBeat++;
        else if (Math.abs(rel - halfBeatMidi) <= beatTol) drumHalfBeat++;
      }
      const drumsAgreeOnBeat = drumNotes.length >= 16 && drumOnBeat > drumHalfBeat * 1.2;

      if (!drumsAgreeOnBeat && earlyBeforeHalfCount <= 2) {
        const tripStep = ticksPerScoreBeat / 3;
        const scoreAlignment = (originShift: number): number => {
          const anchor = baseOriginTick + originShift;
          let sc = 0;
          for (const n of allHarmonyNotes) {
            const w = Math.min(4, Math.max(0.5, (n.endTick - n.startTick) / ticksPerScoreBeat));
            const relStart = n.startTick - anchor;
            const relEnd = n.endTick - anchor;
            const modBar = ((relStart % measureTicksMidi) + measureTicksMidi) % measureTicksMidi;
            if (modBar <= beatTol || modBar >= measureTicksMidi - beatTol) sc += 2.6 * w;
            const modBeat = ((relStart % ticksPerScoreBeat) + ticksPerScoreBeat) % ticksPerScoreBeat;
            if (modBeat <= beatTol || modBeat >= ticksPerScoreBeat - beatTol) {
              sc += 1.0 * w;
            } else if (
              Math.abs(modBeat - tripStep) <= beatTol ||
              Math.abs(modBeat - 2 * tripStep) <= beatTol
            ) {
              sc += 0.45 * w;
            }
            if (
              Math.floor((relStart + beatTol) / measureTicksMidi) <
              Math.floor((relEnd - beatTol) / measureTicksMidi)
            ) {
              sc -= 1.8 * w;
            }
          }
          return sc;
        };
        const scZero = scoreAlignment(0);
        const scHalf = scoreAlignment(halfBeatMidi);
        if (scHalf > Math.max(20, scZero * 1.35)) {
          baseOriginTick += halfBeatMidi;
        }
      }
    }
  }

  const cleanFileTitle = filename
    .replace(/\.(midi|mid|kar|rmi)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isGenericInternalTitle =
    !fileTitle ||
    fileTitle.length < 2 ||
    /^(untitled|track\s*\d+|midi|tempo|control|piano(\s*(right|left|rh|lh))?|right\s*hand|left\s*hand|rh|lh|staff|score|conductor)$/i.test(
      fileTitle
    );

  const resolvedTitle =
    options.fallbackTitle ||
    (!isGenericInternalTitle ? fileTitle : cleanFileTitle || 'Brano MIDI');

  const sessionId = `midi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const doc: ParsedMidiDocument = {
    sessionId,
    title: resolvedTitle,
    composer: options.fallbackComposer || fileComposer || 'File MIDI Locale',
    sourcePrefix: options.sourceLabel || 'File MIDI',
    shareRef: options.shareRef,
    ticksPerQuarter,
    bpm,
    beatsPerBar,
    beatUnit,
    fifths,
    mode,
    baseOriginTick,
    songMaxTick,
    tracks: scoredTracks,
    drumNotes: drumNotes.sort((a, b) => a.startTick - b.startTick),
    allHarmonyNotes,
  };

  // Keep cache bounded to 6 most recent MIDI imports
  if (midiDocumentCache.size >= 6) {
    const oldestKey = midiDocumentCache.keys().next().value;
    if (oldestKey) midiDocumentCache.delete(oldestKey);
  }
  midiDocumentCache.set(sessionId, doc);

  return doc;
}

// ============================================================================
// Automatic Chord Inference from Multi-Track MIDI Harmony + Bass
// ============================================================================

interface HarmonyChordSpec {
  rootStep: string;
  rootAlter: number;
  kind: string;
  text: string;
  symbol: string;
}

const CHORD_TEMPLATES: Array<{
  kind: string;
  text: string;
  intervals: number[];
  bonus: number;
}> = [
  { kind: 'major-seventh', text: 'maj7', intervals: [0, 4, 7, 11], bonus: 0.4 },
  { kind: 'minor-seventh', text: 'm7', intervals: [0, 3, 7, 10], bonus: 0.45 },
  { kind: 'dominant', text: '7', intervals: [0, 4, 7, 10], bonus: 0.45 },
  { kind: 'half-diminished', text: 'm7b5', intervals: [0, 3, 6, 10], bonus: 0.2 },
  { kind: 'diminished-seventh', text: 'dim7', intervals: [0, 3, 6, 9], bonus: 0.15 },
  { kind: 'major-sixth', text: '6', intervals: [0, 4, 7, 9], bonus: 0.15 },
  { kind: 'minor-sixth', text: 'm6', intervals: [0, 3, 7, 9], bonus: 0.15 },
  { kind: 'major', text: '', intervals: [0, 4, 7], bonus: 0.35 },
  { kind: 'minor', text: 'm', intervals: [0, 3, 7], bonus: 0.35 },
  { kind: 'suspended-fourth', text: 'sus4', intervals: [0, 5, 7], bonus: 0.05 },
  { kind: 'augmented', text: 'aug', intervals: [0, 4, 8], bonus: 0.0 },
];

function pcToStepAlter(pc: number, useFlats: boolean): { step: string; alter: number; name: string } {
  const flatTable: Array<[string, number, string]> = [
    ['C', 0, 'C'], ['D', -1, 'Db'], ['D', 0, 'D'], ['E', -1, 'Eb'],
    ['E', 0, 'E'], ['F', 0, 'F'], ['G', -1, 'Gb'], ['G', 0, 'G'],
    ['A', -1, 'Ab'], ['A', 0, 'A'], ['B', -1, 'Bb'], ['B', 0, 'B'],
  ];
  const sharpTable: Array<[string, number, string]> = [
    ['C', 0, 'C'], ['C', 1, 'C#'], ['D', 0, 'D'], ['D', 1, 'D#'],
    ['E', 0, 'E'], ['F', 0, 'F'], ['F', 1, 'F#'], ['G', 0, 'G'],
    ['G', 1, 'G#'], ['A', 0, 'A'], ['B', -1, 'Bb'], ['B', 0, 'B'],
  ];
  const row = (useFlats ? flatTable : sharpTable)[((pc % 12) + 12) % 12];
  return { step: row[0], alter: row[1], name: row[2] };
}

function inferChordsPerBar(
  doc: ParsedMidiDocument,
  melodyTrackId: string,
  originTick: number,
  totalBars: number
): Map<number, HarmonyChordSpec> {
  const result = new Map<number, HarmonyChordSpec>();
  // Only infer chords if there are accompaniment/bass tracks OR the sole track is polyphonic
  const nonMelodyTracks = doc.tracks.filter((t) => t.id !== melodyTrackId);
  const melodyTrack = doc.tracks.find((t) => t.id === melodyTrackId);
  const hasPolyphonicContent =
    nonMelodyTracks.length > 0 || (melodyTrack ? melodyTrack.polyphonyRatio >= 0.25 : false);
  if (!hasPolyphonicContent) return result;

  const sourceNotes =
    nonMelodyTracks.length > 0
      ? nonMelodyTracks.flatMap((t) => t.notes)
      : doc.allHarmonyNotes;
  if (sourceNotes.length < 6) return result;

  const measureTicksMidi = doc.ticksPerQuarter * doc.beatsPerBar * (4 / doc.beatUnit);
  const useFlats = doc.fifths <= 0;

  let prevSymbol = '';
  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = originTick + bar * measureTicksMidi;
    const barEnd = barStart + measureTicksMidi;

    const pcWeights = new Array<number>(12).fill(0);
    const bassWeights = new Array<number>(12).fill(0);
    let distinctPcs = 0;

    for (const n of sourceNotes) {
      if (n.endTick <= barStart || n.startTick >= barEnd) continue;
      const overlapStart = Math.max(barStart, n.startTick);
      const overlapEnd = Math.min(barEnd, n.endTick);
      const overlap = (overlapEnd - overlapStart) / measureTicksMidi;
      if (overlap <= 0.02) continue;

      const pc = n.midi % 12;
      const weight = overlap * (0.5 + n.velocity / 254);
      if (pcWeights[pc] === 0) distinctPcs++;
      pcWeights[pc] += weight;
      if (n.midi < 55) {
        bassWeights[pc] += weight * 1.8;
      }
    }

    if (distinctPcs < 2) continue;

    // Identify strongest bass pitch class (if any)
    let topBassPc = -1;
    let topBassWeight = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (bassWeights[pc] > topBassWeight) {
        topBassWeight = bassWeights[pc];
        topBassPc = pc;
      }
    }

    const totalWeight = pcWeights.reduce((a, b) => a + b, 0);
    if (totalWeight <= 0) continue;

    let bestScore = -Infinity;
    let bestRoot = 0;
    let bestTpl = CHORD_TEMPLATES[0];

    for (let root = 0; root < 12; root++) {
      for (const tpl of CHORD_TEMPLATES) {
        let matched = 0;
        let presentTones = 0;
        const inChord = new Set<number>();
        for (const iv of tpl.intervals) {
          const pc = (root + iv) % 12;
          inChord.add(pc);
          if (pcWeights[pc] > 0.08) {
            presentTones++;
            matched += pcWeights[pc] * (iv === 0 ? 1.25 : iv === 3 || iv === 4 ? 1.15 : 1.0);
          }
        }
        let unmatched = 0;
        for (let pc = 0; pc < 12; pc++) {
          if (!inChord.has(pc)) unmatched += pcWeights[pc];
        }
        const coverageRatio = matched / totalWeight;
        const bassBoost = topBassPc === root ? 0.55 : 0;
        const completeness = presentTones / tpl.intervals.length;
        const score =
          coverageRatio * 2.2 - (unmatched / totalWeight) * 1.2 + completeness * 0.6 + bassBoost + tpl.bonus;

        if (score > bestScore) {
          bestScore = score;
          bestRoot = root;
          bestTpl = tpl;
        }
      }
    }

    if (bestScore >= 1.55) {
      const spelled = pcToStepAlter(bestRoot, useFlats);
      const symbol = `${spelled.name}${bestTpl.text}`;
      // Emit chord on bar 0 or whenever harmony changes
      if (bar === 0 || symbol !== prevSymbol) {
        result.set(bar, {
          rootStep: spelled.step,
          rootAlter: spelled.alter,
          kind: bestTpl.kind,
          text: bestTpl.text,
          symbol,
        });
        prevSymbol = symbol;
      }
    }
  }

  return result;
}

// ============================================================================
// Quantized Monophonic Melody -> Crisp MusicXML Engraving
// ============================================================================

const DIVISIONS = 12; // 12 ticks per quarter note: 16th=3, 8th-triplet=4, 8th=6, qtr-triplet=8, dotted-8th=9, quarter=12

interface QuantizedEvent {
  startTick: number; // relative to bar 0 beat 0, in DIVISIONS grid
  durTick: number;
  midi: number;
}

interface EngravableItem {
  rest: boolean;
  midi?: number;
  ticks: number;
  isTripletBeat: boolean;
  tieStart?: boolean;
  tieStop?: boolean;
  chord?: HarmonyChordSpec;
}

interface DurationChunk {
  ticks: number;
  type: string;
  dot: boolean;
  tuplet?: boolean;
}

const STRAIGHT_CHUNKS: DurationChunk[] = [
  { ticks: 48, type: 'whole', dot: false },
  { ticks: 36, type: 'half', dot: true },
  { ticks: 24, type: 'half', dot: false },
  { ticks: 18, type: 'quarter', dot: true },
  { ticks: 12, type: 'quarter', dot: false },
  { ticks: 9, type: 'eighth', dot: true },
  { ticks: 6, type: 'eighth', dot: false },
  { ticks: 3, type: '16th', dot: false },
];

const TRIPLET_CHUNKS: DurationChunk[] = [
  { ticks: 12, type: 'quarter', dot: false },
  { ticks: 8, type: 'quarter', dot: false, tuplet: true },
  { ticks: 4, type: 'eighth', dot: false, tuplet: true },
];

function decomposeTicksIntoChunks(
  totalTicks: number,
  isTripletBeat: boolean,
  isCompound8 = false
): DurationChunk[] {
  const out: DurationChunk[] = [];
  let rem = totalTicks;
  const table = isTripletBeat ? TRIPLET_CHUNKS : STRAIGHT_CHUNKS;
  const minUnit = isTripletBeat ? 4 : 3;

  while (rem > 0) {
    if (isCompound8 && !isTripletBeat && rem === 72) {
      out.push({ ticks: 36, type: 'half', dot: true }, { ticks: 36, type: 'half', dot: true });
      rem = 0;
      break;
    }
    const match = table.find((c) => c.ticks <= rem && (rem - c.ticks === 0 || rem - c.ticks >= minUnit));
    if (match) {
      out.push(match);
      rem -= match.ticks;
    } else if (rem >= minUnit) {
      out.push(
        isTripletBeat
          ? { ticks: 4, type: 'eighth', dot: false, tuplet: true }
          : { ticks: 3, type: '16th', dot: false }
      );
      rem -= minUnit;
    } else {
      if (out.length > 0) {
        out[out.length - 1] = { ...out[out.length - 1], ticks: out[out.length - 1].ticks + rem };
      } else {
        out.push(
          isTripletBeat
            ? { ticks: rem, type: 'eighth', dot: false, tuplet: true }
            : { ticks: rem, type: '16th', dot: false }
        );
      }
      rem = 0;
    }
  }
  return out;
}

function extractTopVoiceQuantized(
  notes: RawMidiNote[],
  polyphonyRatio: number,
  ticksPerQuarter: number,
  originTick: number,
  maxGridTicks: number,
  measureGridTicks: number,
  isCompound8 = false
): QuantizedEvent[] {
  const scale = DIVISIONS / ticksPerQuarter;

  // 1. Group near-simultaneous / rolled chord onsets keeping the top voice snapped to the chord's earliest beat onset
  const sorted = [...notes]
    .filter((n) => n.endTick > originTick)
    .sort((a, b) => a.startTick - b.startTick || b.midi - a.midi);

  const grouped: RawMidiNote[] = [];
  const onsetWindow = Math.max(1, Math.round(ticksPerQuarter * 0.1));
  const wideRollWindow = Math.max(onsetWindow, Math.round(ticksPerQuarter * 0.15));

  for (const n of sorted) {
    const prev = grouped[grouped.length - 1];
    if (prev) {
      const gapOnset = n.startTick - prev.startTick;
      const isChordOrRoll =
        gapOnset <= onsetWindow || (gapOnset <= wideRollWindow && n.midi - prev.midi >= 7);
      if (isChordOrRoll) {
        if (n.midi > prev.midi) {
          grouped[grouped.length - 1] = {
            ...n,
            startTick: prev.startTick,
            endTick: Math.max(n.endTick, prev.startTick + Math.max(1, n.endTick - n.startTick)),
          };
        } else if (n.midi === prev.midi && n.endTick > prev.endTick) {
          grouped[grouped.length - 1] = { ...prev, endTick: n.endTick };
        }
        continue;
      }
    }
    grouped.push(n);
  }

  // 2. Skyline accompaniment suppression:
  // While an upper melody note is actively sustaining, ignore lower inner/thumb accompaniment voices
  const skyline: RawMidiNote[] = [];
  const overlapMargin = Math.max(1, Math.round(ticksPerQuarter * 0.12));
  const maxSustainGuard = ticksPerQuarter * 8;
  let activeMel: RawMidiNote | null = null;

  for (const n of grouped) {
    if (activeMel) {
      const effectiveEnd = Math.min(activeMel.endTick, activeMel.startTick + maxSustainGuard);
      if (n.startTick + overlapMargin < effectiveEnd && n.midi <= activeMel.midi - 3) {
        continue;
      }
    }
    skyline.push(n);
    activeMel = n;
  }

  // 3. On polyphonic solo tracks (classical guitar / piano), filter 1-2 isolated thumb-bass dips bridging upper melody notes
  const filtered: RawMidiNote[] = [];
  const dipWindow = ticksPerQuarter * 2.5;
  for (let i = 0; i < skyline.length; i++) {
    const cur = skyline[i];
    if (
      polyphonyRatio >= 0.2 &&
      filtered.length > 0 &&
      i + 1 < skyline.length &&
      cur.endTick - cur.startTick < ticksPerQuarter * 1.05
    ) {
      const prevMel = filtered[filtered.length - 1];
      if (
        prevMel.midi - cur.midi >= 13 &&
        cur.startTick - prevMel.startTick <= dipWindow
      ) {
        let returnsUp = false;
        for (let k = i + 1; k <= Math.min(skyline.length - 1, i + 2); k++) {
          const cand = skyline[k];
          if (cand.startTick - cur.startTick > dipWindow) break;
          if (cand.midi - cur.midi >= 12 && Math.abs(cand.midi - prevMel.midi) <= 12) {
            returnsUp = true;
            break;
          }
          if (cand.endTick - cand.startTick >= ticksPerQuarter * 1.05 || prevMel.midi - cand.midi < 12) {
            break;
          }
        }
        if (returnsUp) {
          continue;
        }
      }
    }
    filtered.push(cur);
  }

  if (filtered.length === 0) return [];

  // 4. Remove constant human recording micro-latency offset (e.g. +4..+20 ticks) if consistent across track
  const rawPairs = filtered.map((n) => ({
    rawStart: Math.max(0, (n.startTick - originTick) * scale),
    rawEnd: Math.max(0, (n.endTick - originTick) * scale),
    midi: n.midi,
  }));

  if (rawPairs.length >= 20) {
    const diffs = rawPairs
      .map((p) => p.rawStart - Math.round(p.rawStart / 3) * 3)
      .sort((a, b) => a - b);
    const median = diffs[Math.floor(diffs.length / 2)];
    if (Math.abs(median) >= 0.25 && Math.abs(median) <= 1.25) {
      const withinBand = diffs.filter((d) => Math.abs(d - median) <= 0.45).length;
      if (withinBand / diffs.length >= 0.55) {
        for (const p of rawPairs) {
          p.rawStart = Math.max(0, p.rawStart - median);
          p.rawEnd = Math.max(p.rawStart + 1.5, p.rawEnd - median);
        }
      }
    }
  }

  // 5. Beat-coherent quantization (compound meters group on 18-tick dotted-quarter 16th/8th grid; simple meters pick 16ths or triplets per beat)
  const beatGroupTicks = isCompound8 ? 18 : DIVISIONS;
  const notesByBeat = new Map<number, typeof rawPairs>();
  for (const p of rawPairs) {
    const beatIdx = Math.floor(Math.max(0, p.rawStart + 0.75) / beatGroupTicks);
    let bucket = notesByBeat.get(beatIdx);
    if (!bucket) {
      bucket = [];
      notesByBeat.set(beatIdx, bucket);
    }
    bucket.push(p);
  }

  const beatMode = new Map<number, 'straight' | 'triplet'>();
  for (const [beatIdx, bNotes] of notesByBeat.entries()) {
    if (isCompound8) {
      beatMode.set(beatIdx, 'straight');
      continue;
    }
    const beatStart = beatIdx * DIVISIONS;
    const barEndForBeat = (Math.floor(beatStart / measureGridTicks) + 1) * measureGridTicks;
    if (
      bNotes.length < 2 ||
      beatStart + DIVISIONS > barEndForBeat ||
      beatStart + DIVISIONS > maxGridTicks
    ) {
      beatMode.set(beatIdx, 'straight');
      continue;
    }
    let straightErr = 0;
    let tripletErr = 0;
    const innerTripletSlots = new Set<number>();
    for (const p of bNotes) {
      straightErr += Math.abs(p.rawStart - Math.round(p.rawStart / 3) * 3);
      const tSnap = Math.round(p.rawStart / 4) * 4;
      tripletErr += Math.abs(p.rawStart - tSnap);
      const mod12 = ((tSnap % DIVISIONS) + DIVISIONS) % DIVISIONS;
      if (mod12 === 4 || mod12 === 8) innerTripletSlots.add(mod12);
    }
    // Require genuine triplet evidence (3 notes across triplet slots OR tight 2-note triplet ratio)
    const strongTriplet =
      (bNotes.length >= 3 && innerTripletSlots.size >= 2 && tripletErr + 0.6 < straightErr) ||
      (bNotes.length === 2 &&
        innerTripletSlots.size >= 1 &&
        tripletErr <= 0.85 &&
        tripletErr * 1.65 < straightErr);
    beatMode.set(beatIdx, strongTriplet ? 'triplet' : 'straight');
  }

  const rawQuantized: QuantizedEvent[] = [];
  for (const p of rawPairs) {
    const startBeat = Math.floor(Math.max(0, p.rawStart + 0.75) / beatGroupTicks);
    const startStep = beatMode.get(startBeat) === 'triplet' ? 4 : 3;
    const startTick = Math.max(0, Math.round(p.rawStart / startStep) * startStep);
    if (startTick >= maxGridTicks) continue;

    const endBeat = Math.floor(Math.max(0, p.rawEnd) / beatGroupTicks);
    const endStep = beatMode.get(endBeat) === 'triplet' ? 4 : 3;
    const qEnd = Math.min(
      maxGridTicks,
      Math.max(startTick + startStep, Math.round(p.rawEnd / endStep) * endStep)
    );
    const durTick = Math.max(startStep, qEnd - startTick);

    if (rawQuantized.length > 0) {
      const prev = rawQuantized[rawQuantized.length - 1];
      if (startTick <= prev.startTick) {
        if (p.midi > prev.midi) {
          prev.midi = p.midi;
          prev.durTick = Math.max(prev.durTick, durTick);
        }
        continue;
      }
      if (prev.startTick + prev.durTick > startTick) {
        prev.durTick = startTick - prev.startTick;
      }
    }

    rawQuantized.push({
      startTick,
      durTick: Math.min(durTick, maxGridTicks - startTick),
      midi: Math.max(24, Math.min(108, p.midi)),
    });
  }

  // 6. Clean tiny 1-2 tick gaps, detached quarter notes (9 + rest -> 12), and staccato eighths (3 + 3 -> 6)
  for (let i = 0; i < rawQuantized.length; i++) {
    const cur = rawQuantized[i];
    const next = i + 1 < rawQuantized.length ? rawQuantized[i + 1] : null;
    const gap = next ? next.startTick - (cur.startTick + cur.durTick) : maxGridTicks - (cur.startTick + cur.durTick);
    const staysInCompoundPulse =
      !isCompound8 || Math.floor(cur.startTick / 18) === Math.floor((cur.startTick + 11) / 18);
    if (next && gap > 0 && gap <= 2) {
      cur.durTick += gap;
    } else if (cur.durTick === 9 && cur.startTick % 6 === 0 && gap >= 3 && staysInCompoundPulse) {
      cur.durTick = 12;
    } else if (
      next &&
      cur.durTick === 3 &&
      cur.startTick % 6 === 0 &&
      gap === 3 &&
      next.startTick % 6 === 0
    ) {
      cur.durTick = 6;
    }
  }

  return rawQuantized;
}

function midiPitchToXml(midi: number, useFlats: boolean): { step: string; alter: number; octave: number } {
  const octave = Math.floor(midi / 12) - 1;
  const sp = pcToStepAlter(midi % 12, useFlats);
  return { step: sp.step, alter: sp.alter, octave };
}

function buildMusicXmlFromMidiDoc(
  doc: ParsedMidiDocument,
  track: ParsedMidiTrack
): {
  xml: string;
  detectedChordCount: number;
  skippedLeadingBars: number;
  originTick: number;
  totalBars: number;
} {
  const measureGridTicks = Math.round(doc.beatsPerBar * DIVISIONS * (4 / doc.beatUnit));
  const measureTicksMidi = doc.ticksPerQuarter * doc.beatsPerBar * (4 / doc.beatUnit);

  // Per-track leading silence trimming so late vocal/solo tracks enter near Bar 1 instead of Bar 18
  let trackMinTick = Infinity;
  let trackMaxTick = doc.songMaxTick;
  if (track.notes.length > 0) {
    trackMinTick = Infinity;
    trackMaxTick = 0;
    for (const n of track.notes) {
      if (n.startTick < trackMinTick) trackMinTick = n.startTick;
      if (n.endTick > trackMaxTick) trackMaxTick = n.endTick;
    }
  }
  const rawTrackSkipBars =
    Number.isFinite(trackMinTick) && trackMinTick > doc.baseOriginTick
      ? Math.max(0, Math.floor((trackMinTick - doc.baseOriginTick) / measureTicksMidi))
      : 0;
  const skippedLeadingBars = rawTrackSkipBars >= 2 ? rawTrackSkipBars : 0;
  const originTick = doc.baseOriginTick + skippedLeadingBars * measureTicksMidi;
  const totalBars = Math.min(
    256,
    Math.max(1, Math.ceil((trackMaxTick - originTick) / measureTicksMidi))
  );
  const maxGridTicks = totalBars * measureGridTicks;

  const useFlats = doc.fifths < 0;

  const isCompound8 = doc.beatUnit === 8 && doc.beatsPerBar >= 6 && doc.beatsPerBar % 3 === 0;
  const groupTicks = isCompound8 ? 18 : DIVISIONS;

  const quantized = extractTopVoiceQuantized(
    track.notes,
    track.polyphonyRatio,
    doc.ticksPerQuarter,
    originTick,
    maxGridTicks,
    measureGridTicks,
    isCompound8
  );
  let qPitchSum = 0;
  for (const ev of quantized) qPitchSum += ev.midi;
  const effectiveAvgPitch = quantized.length > 0 ? qPitchSum / quantized.length : track.avgPitch;
  const clefSign = effectiveAvgPitch < 53 ? 'F' : 'G';
  const clefLine = clefSign === 'F' ? 4 : 2;
  const chordsByBar = inferChordsPerBar(doc, track.id, originTick, totalBars);

  // Identify every complete 12-tick beat whose boundaries contain valid triplet subdivisions (% 4 === 0)
  const tripletCandidateBeats = new Set<number>();
  const nonTripletConflictBeats = new Set<number>();
  if (!isCompound8) {
    for (const ev of quantized) {
      const startBeat = Math.floor(ev.startTick / DIVISIONS);
      const startOff = ev.startTick % DIVISIONS;
      if (startOff === 4 || startOff === 8) {
        tripletCandidateBeats.add(startBeat);
      } else if (startOff !== 0) {
        nonTripletConflictBeats.add(startBeat);
      }
      const endTick = ev.startTick + ev.durTick;
      const endBeat = Math.floor(endTick / DIVISIONS);
      const endOff = endTick % DIVISIONS;
      if (endOff === 4 || endOff === 8) {
        tripletCandidateBeats.add(endBeat);
      } else if (endOff !== 0) {
        nonTripletConflictBeats.add(endBeat);
      }
    }
  }
  const tripletBeatSet = new Set<number>();
  for (const b of tripletCandidateBeats) {
    if (nonTripletConflictBeats.has(b)) continue;
    const bStart = b * DIVISIONS;
    const barEndForBeat = (Math.floor(bStart / measureGridTicks) + 1) * measureGridTicks;
    if (bStart + DIVISIONS <= barEndForBeat && bStart + DIVISIONS <= maxGridTicks) {
      tripletBeatSet.add(b);
    }
  }

  // Slice events cleanly into per-measure item lists, splitting on barlines and triplet/compound-pulse boundaries
  const measuresItems: EngravableItem[][] = Array.from({ length: totalBars }, () => []);

  const pushSpan = (fromTick: number, toTick: number, rest: boolean, midi?: number) => {
    let pos = fromTick;
    let segCount = 0;
    while (pos < toTick) {
      const barIdx = Math.floor(pos / measureGridTicks);
      if (barIdx >= totalBars) break;
      const barEnd = (barIdx + 1) * measureGridTicks;
      const groupIdx = Math.floor(pos / groupTicks);
      const nextGroup = (groupIdx + 1) * groupTicks;
      const isTripletBeat = !isCompound8 && tripletBeatSet.has(groupIdx);
      const endsInsideTriplet =
        !isCompound8 && toTick < nextGroup && tripletBeatSet.has(Math.floor(toTick / DIVISIONS));

      let segEnd = Math.min(toTick, barEnd);
      if (isCompound8) {
        // In 6/8, 9/8, 12/8: split only when a note started mid-compound-beat (e.g. tick 6) and crosses into the next dotted-quarter beat (18, 36, 54)
        if (pos % groupTicks !== 0 && segEnd > nextGroup) {
          segEnd = Math.min(segEnd, nextGroup);
        } else if (segEnd - pos > groupTicks && segEnd % groupTicks !== 0) {
          const endGroup = Math.floor(segEnd / groupTicks);
          if (endGroup * groupTicks > pos) {
            segEnd = endGroup * groupTicks;
          }
        }
      } else if (
        isTripletBeat ||
        pos % DIVISIONS !== 0 ||
        (toTick > nextGroup && tripletBeatSet.has(Math.floor((nextGroup + 1) / DIVISIONS))) ||
        endsInsideTriplet
      ) {
        segEnd = Math.min(segEnd, nextGroup);
      } else if (segEnd - pos > DIVISIONS) {
        // Clamp multi-beat segments cleanly to whole beats if end lands mid-beat later,
        // keeping clean 18-tick dotted-quarter notes intact when safe
        const endBeat = Math.floor(segEnd / DIVISIONS);
        if (segEnd % DIVISIONS !== 0 && endBeat * DIVISIONS > pos) {
          const barPos = pos % measureGridTicks;
          const crossesHalfBar44 =
            doc.beatsPerBar === 4 && doc.beatUnit === 4 && barPos === DIVISIONS;
          const isCleanDottedQuarter =
            !rest &&
            segEnd - pos === 18 &&
            !crossesHalfBar44 &&
            !tripletBeatSet.has(groupIdx + 1);
          if (!isCleanDottedQuarter) {
            segEnd = endBeat * DIVISIONS;
          }
        }
      }

      const len = segEnd - pos;
      if (len > 0) {
        measuresItems[barIdx].push({
          rest,
          midi,
          ticks: len,
          isTripletBeat,
          tieStop: !rest && segCount > 0,
          tieStart: !rest && segEnd < toTick,
        });
        segCount++;
      }
      pos = segEnd;
    }
  };

  let cursor = 0;
  for (const ev of quantized) {
    if (ev.startTick > cursor) {
      pushSpan(cursor, ev.startTick, true);
      cursor = ev.startTick;
    }
    const evStart = Math.max(cursor, ev.startTick);
    const evEnd = Math.min(maxGridTicks, ev.startTick + ev.durTick);
    if (evEnd <= evStart) continue;
    pushSpan(evStart, evEnd, false, ev.midi);
    cursor = evEnd;
  }

  if (cursor < maxGridTicks) {
    pushSpan(cursor, maxGridTicks, true);
  }

  // Attach inferred bar chords to the first item of each measure
  for (let b = 0; b < totalBars; b++) {
    const chord = chordsByBar.get(b);
    if (chord) {
      if (measuresItems[b].length === 0) {
        measuresItems[b].push({ rest: true, ticks: measureGridTicks, isTripletBeat: false, chord });
      } else {
        measuresItems[b][0].chord = chord;
      }
    } else if (measuresItems[b].length === 0) {
      measuresItems[b].push({ rest: true, ticks: measureGridTicks, isTripletBeat: false });
    }
  }

  // Render XML measures with flat chunk stream so <tuplet type="start/stop"/> brackets span cleanly
  const measuresXml = measuresItems.map((items, bIdx) => {
    const attrBlock =
      bIdx === 0
        ? `
      <attributes>
        <divisions>${DIVISIONS}</divisions>
        <key><fifths>${doc.fifths}</fifths><mode>${doc.mode}</mode></key>
        <time><beats>${doc.beatsPerBar}</beats><beat-type>${doc.beatUnit}</beat-type></time>
        <clef><sign>${clefSign}</sign><line>${clefLine}</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${doc.bpm}</per-minute></metronome></direction-type>
        <sound tempo="${doc.bpm}"/>
      </direction>`
        : '';

    interface RenderedChunk {
      rest: boolean;
      midi?: number;
      ticks: number;
      type: string;
      dot: boolean;
      tuplet: boolean;
      tupletStart?: boolean;
      tupletStop?: boolean;
      tieStart: boolean;
      tieStop: boolean;
      chord?: HarmonyChordSpec;
    }

    const flatChunks: RenderedChunk[] = [];
    for (const item of items) {
      const chunks = decomposeTicksIntoChunks(item.ticks, item.isTripletBeat, isCompound8);
      chunks.forEach((chunk, cIdx) => {
        flatChunks.push({
          rest: item.rest || item.midi === undefined,
          midi: item.midi,
          ticks: chunk.ticks,
          type: chunk.type,
          dot: chunk.dot,
          tuplet: Boolean(chunk.tuplet),
          tieStart: !item.rest && ((cIdx === chunks.length - 1 && Boolean(item.tieStart)) || cIdx < chunks.length - 1),
          tieStop: !item.rest && ((cIdx === 0 && Boolean(item.tieStop)) || cIdx > 0),
          chord: cIdx === 0 ? item.chord : undefined,
        });
      });
    }

    // Group consecutive tuplet chunks into balanced 12-tick beats for crisp [3] brackets
    let tupletAcc = 0;
    for (let i = 0; i < flatChunks.length; i++) {
      const c = flatChunks[i];
      if (!c.tuplet) {
        tupletAcc = 0;
        continue;
      }
      if (tupletAcc === 0) {
        c.tupletStart = true;
      }
      tupletAcc += c.ticks;
      const nextIsTuplet = i + 1 < flatChunks.length && flatChunks[i + 1].tuplet;
      if (tupletAcc >= DIVISIONS || !nextIsTuplet) {
        c.tupletStop = true;
        tupletAcc = 0;
      }
    }

    const body = flatChunks
      .map((chunk) => {
        const harmonyXml = chunk.chord
          ? `
      <harmony>
        <root>
          <root-step>${chunk.chord.rootStep}</root-step>${
            chunk.chord.rootAlter !== 0 ? `<root-alter>${chunk.chord.rootAlter}</root-alter>` : ''
          }
        </root>
        <kind${chunk.chord.text ? ` text="${escapeXml(chunk.chord.text)}"` : ''}>${chunk.chord.kind}</kind>
      </harmony>`
          : '';

        const timeMod = chunk.tuplet
          ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
          : '';

        const notationsParts: string[] = [];
        if (chunk.tieStop) notationsParts.push('<tied type="stop"/>');
        if (chunk.tieStart) notationsParts.push('<tied type="start"/>');
        if (chunk.tupletStart) notationsParts.push('<tuplet type="start" bracket="yes"/>');
        if (chunk.tupletStop) notationsParts.push('<tuplet type="stop"/>');
        const notationsXml =
          notationsParts.length > 0 ? `<notations>${notationsParts.join('')}</notations>` : '';

        if (chunk.rest || chunk.midi === undefined) {
          return `${harmonyXml}
      <note>
        <rest/>
        <duration>${chunk.ticks}</duration>
        <type>${chunk.type}</type>${chunk.dot ? '<dot/>' : ''}${timeMod}${notationsXml}
      </note>`;
        }

        const pitch = midiPitchToXml(chunk.midi, useFlats);
        const tieXml = `${chunk.tieStop ? '<tie type="stop"/>' : ''}${
          chunk.tieStart ? '<tie type="start"/>' : ''
        }`;

        return `${harmonyXml}
      <note>
        <pitch>
          <step>${pitch.step}</step>${
            pitch.alter !== 0 ? `<alter>${pitch.alter}</alter>` : ''
          }
          <octave>${pitch.octave}</octave>
        </pitch>
        <duration>${chunk.ticks}</duration>${tieXml}
        <type>${chunk.type}</type>${chunk.dot ? '<dot/>' : ''}${timeMod}${notationsXml}
      </note>`;
      })
      .join('');

    const barline =
      bIdx === measuresItems.length - 1
        ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>'
        : '';

    return `
    <measure number="${bIdx + 1}">${attrBlock}${body}${barline}
    </measure>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${escapeXml(doc.title)}</work-title></work>
  <identification>
    <creator type="composer">${escapeXml(doc.composer)}</creator>
  </identification>
  <part-list>
    <score-part id="P1"><part-name>${escapeXml(track.name)}</part-name></score-part>
  </part-list>
  <part id="P1">${measuresXml.join('')}
  </part>
</score-partwise>`;

  return { xml, detectedChordCount: chordsByBar.size, skippedLeadingBars, originTick, totalBars };
}

function buildDirectMidiTimeline(
  doc: ParsedMidiDocument,
  originTick: number,
  totalBars: number
): DirectMidiTimeline {
  const ticksPerScoreBeat = doc.ticksPerQuarter * (4 / doc.beatUnit);
  const totalBeats = Math.max(doc.beatsPerBar, totalBars * doc.beatsPerBar);
  const programSet = new Set<number>();

  const tracks: DirectMidiTrack[] = doc.tracks.map((tr) => {
    programSet.add(tr.program);
    const notes: DirectMidiNoteEvent[] = [];
    const sorted = [...tr.notes].sort((a, b) => a.startTick - b.startTick || a.midi - b.midi);
    for (const n of sorted) {
      const startBeat = (n.startTick - originTick) / ticksPerScoreBeat;
      if (startBeat < -0.02 || startBeat >= totalBeats) continue;
      const rawDurBeats = (n.endTick - n.startTick) / ticksPerScoreBeat;
      const clampedStart = Math.max(0, startBeat);
      const durationBeats = Math.max(0.05, Math.min(totalBeats - clampedStart, rawDurBeats));
      notes.push({
        startBeat: Number(clampedStart.toFixed(4)),
        durationBeats: Number(durationBeats.toFixed(4)),
        midi: n.midi,
        velocity: Math.max(0.12, Math.min(1.0, n.velocity / 127)),
      });
    }
    return {
      id: tr.id,
      name: tr.name,
      channel: tr.channel,
      program: tr.program,
      volume: tr.volume,
      pan: tr.pan,
      notes,
    };
  }).filter((t) => t.notes.length > 0);

  const drumHits: DirectMidiDrumHit[] = [];
  for (const d of doc.drumNotes) {
    const startBeat = (d.startTick - originTick) / ticksPerScoreBeat;
    if (startBeat < -0.02 || startBeat >= totalBeats) continue;
    drumHits.push({
      startBeat: Number(Math.max(0, startBeat).toFixed(4)),
      gmNote: d.midi,
      velocity: Math.max(0.15, Math.min(1.0, d.velocity / 127)),
    });
  }

  return {
    totalBeats,
    tracks,
    drumHits,
    programsUsed: Array.from(programSet),
  };
}

function buildParsedScoreForTrack(
  doc: ParsedMidiDocument,
  trackId: string
): ParsedMusicXmlScore {
  const track = doc.tracks.find((t) => t.id === trackId) ?? doc.tracks[0];
  const { xml, detectedChordCount, skippedLeadingBars, originTick, totalBars } =
    buildMusicXmlFromMidiDoc(doc, track);

  const trackOptions: MidiTrackOption[] = doc.tracks.map((t) => ({
    id: t.id,
    label: `${t.name} (${t.notes.length} note · Ch ${t.channel + 1})`,
    channel: t.channel,
    programName: t.programName,
    noteCount: t.notes.length,
    avgPitch: Math.round(t.avgPitch),
    polyphonyRatio: Number(t.polyphonyRatio.toFixed(2)),
    isRecommendedMelody: t.isRecommendedMelody,
  }));

  const suggestedInstrument = gmProgramToMelodyInstrument(track.program, track.name);
  const skipNote = skippedLeadingBars > 0 ? ` · da batt. ${skippedLeadingBars + 1}` : '';
  const chordNote = detectedChordCount > 0 ? ` (+${detectedChordCount} accordi)` : '';
  const directTimeline = buildDirectMidiTimeline(doc, originTick, totalBars);

  const parsed = parseMusicXmlScore(xml, {
    id: `${doc.sessionId}-${track.id}`,
    fallbackTitle: doc.title,
    fallbackComposer: doc.composer,
    sourceLabel: `${doc.sourcePrefix} · ${track.name}${skipNote}${chordNote}`,
    shareRef: doc.shareRef,
  });

  const schedulerBpm =
    parsed.bpm ?? (doc.beatUnit === 8 ? Math.min(360, Math.round(doc.bpm * 2)) : doc.bpm);

  return {
    ...parsed,
    bpm: schedulerBpm,
    midiMeta: {
      sessionId: doc.sessionId,
      tracks: trackOptions,
      activeTrackId: track.id,
      suggestedInstrument,
      detectedChordCount,
      directTimeline,
    },
  };
}

/**
 * Parses an ArrayBuffer containing a Standard MIDI File (.mid / .midi / .kar / .rmi)
 * from either a local upload or an open-source remote repository.
 */
export function parseMidiArrayBufferToScore(
  buffer: ArrayBuffer,
  options: ParseMidiBufferOptions
): ParsedMusicXmlScore {
  const doc = parseMidiBuffer(buffer, options);
  return buildParsedScoreForTrack(doc, doc.tracks[0].id);
}

/**
 * Parses a local Standard MIDI File (.mid / .midi / .kar / .rmi), auto-detects the melody track
 * and harmony chords, and produces a ready-to-render & playable ParsedMusicXmlScore.
 */
export async function parseMidiFileToScore(file: File): Promise<ParsedMusicXmlScore> {
  const buffer = await file.arrayBuffer();
  return parseMidiArrayBufferToScore(buffer, { filename: file.name });
}

/**
 * Re-renders a previously imported MIDI file using a different melodic track chosen by the user.
 */
export function selectMidiTrackFromSession(
  sessionId: string,
  trackId: string
): ParsedMusicXmlScore | null {
  const doc = midiDocumentCache.get(sessionId);
  if (!doc) return null;
  return buildParsedScoreForTrack(doc, trackId);
}
