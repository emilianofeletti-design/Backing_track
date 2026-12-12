import { MelodyInstrumentId } from '../types/audio';
import { ParsedMusicXmlScore, ScoreShareRef, parseMusicXmlScore } from './musicXmlLoader';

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
  totalBars: number;
  leadingSilentBars: number;
  tracks: ParsedMidiTrack[];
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

function computeTrackMetrics(
  notes: RawMidiNote[],
  name: string,
  program: number,
  channel: number,
  songMaxTick: number
): { avgPitch: number; polyphonyRatio: number; melodyScore: number } {
  const sorted = [...notes].sort((a, b) => a.startTick - b.startTick || b.midi - a.midi);
  let pitchSum = 0;
  let overlapCount = 0;
  let activeEnd = -1;

  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    pitchSum += n.midi;
    const dur = Math.max(1, n.endTick - n.startTick);
    if (activeEnd > n.startTick + dur * 0.35) {
      overlapCount++;
    }
    if (n.endTick > activeEnd) activeEnd = n.endTick;
  }

  const avgPitch = sorted.length > 0 ? pitchSum / sorted.length : 60;
  const polyphonyRatio = sorted.length > 0 ? overlapCount / sorted.length : 0;
  const spanTicks =
    sorted.length > 1 ? sorted[sorted.length - 1].endTick - sorted[0].startTick : 0;
  const coverage = songMaxTick > 0 ? Math.min(1, spanTicks / songMaxTick) : 0.5;

  let score = 0;
  if (channel === 9) {
    return { avgPitch, polyphonyRatio, melodyScore: -1000 };
  }

  // Track name hints
  const lower = name.toLowerCase();
  if (/(melod|lead|vocal|voice|sing|theme|solo|cant|voce|tema)/.test(lower)) score += 50;
  if (/(sax|trumpet|tromb|flute|clarinet|oboe|violin|horn|soprano|alto|tenor)/.test(lower)) score += 28;
  if (/(bass|basso|drum|perc|kit|click|metro|chord|comp|pad|string|accomp|left|lh|rhythm)/.test(lower)) {
    score -= 42;
  }

  // GM Program hints
  if (program >= 52 && program <= 87) score += 24; // Voice, Brass, Reeds, Pipes, Synth Lead
  else if (program >= 40 && program <= 43) score += 12; // Solo strings
  else if (program >= 0 && program <= 15) score += 8; // Piano / Vibes
  else if (program >= 24 && program <= 31) score += 6; // Guitar
  else if (program >= 32 && program <= 39) score -= 45; // Bass
  else if (program >= 48 && program <= 51) score -= 18; // String ensemble
  else if (program >= 88 && program <= 127) score -= 24; // Pads / FX / Perc

  // Melodic register & monophony hints
  if (avgPitch >= 58 && avgPitch <= 84) score += 22;
  else if (avgPitch >= 52 && avgPitch < 58) score += 5;
  else if (avgPitch < 48) score -= 35;

  if (polyphonyRatio <= 0.12) score += 26;
  else if (polyphonyRatio <= 0.28) score += 14;
  else if (polyphonyRatio >= 0.55) score -= 22;

  // Coverage and healthy note density
  score += coverage * 16;
  if (sorted.length < 8) score -= 20;
  else if (sorted.length >= 20) score += 10;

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

  let bpm = 120;
  let tempoCaptured = false;
  let beatsPerBar = 4;
  let beatUnit: 4 | 8 = 4;
  let timeSigCaptured = false;
  let fifths: number | null = null;
  let mode: 'major' | 'minor' = 'major';
  let fileTitle = '';
  let fileComposer = '';

  interface RawTrackBucket {
    trackIdx: number;
    name: string;
    channelPrograms: Map<number, number>;
    notesByChannel: Map<number, RawMidiNote[]>;
  }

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
    const channelPrograms = new Map<number, number>();
    const notesByChannel = new Map<number, RawMidiNote[]>();
    // Key = (channel << 8) | pitch -> stack of open note starts
    const activeNotes = new Map<number, Array<{ startTick: number; velocity: number }>>();

    const closeNote = (ch: number, pitch: number, endTick: number) => {
      const key = (ch << 8) | pitch;
      const stack = activeNotes.get(key);
      if (!stack || stack.length === 0) return;
      const open = stack.shift()!;
      const dur = Math.max(1, endTick - open.startTick);
      let list = notesByChannel.get(ch);
      if (!list) {
        list = [];
        notesByChannel.set(ch, list);
      }
      list.push({
        startTick: open.startTick,
        endTick: open.startTick + dur,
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
            if (!trackName) trackName = text;
            if (!fileTitle && parsedTrackIdx === 0) fileTitle = text;
          }
        } else if (metaType === 0x02 && !fileComposer) {
          const copyText = decodeMidiString(data);
          if (copyText && copyText.length <= 64) fileComposer = copyText;
        } else if (metaType === 0x51 && data.length >= 3 && !tempoCaptured) {
          const uspq = (data[0] << 16) | (data[1] << 8) | data[2];
          if (uspq > 0) {
            const rawBpm = Math.round(60_000_000 / uspq);
            bpm = Math.max(40, Math.min(240, rawBpm));
            tempoCaptured = true;
          }
        } else if (metaType === 0x58 && data.length >= 2 && !timeSigCaptured) {
          const num = data[0];
          const den = 1 << data[1];
          if (num >= 1 && num <= 12 && (den === 4 || den === 8)) {
            beatsPerBar = num;
            beatUnit = den;
            timeSigCaptured = true;
          } else if (num >= 1 && num <= 12 && den === 2) {
            beatsPerBar = Math.min(12, num * 2);
            beatUnit = 4;
            timeSigCaptured = true;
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

          if (msgType === 0x90 && d2 > 0) {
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
        notesByChannel,
      });
    }

    parsedTrackIdx++;
    cursor = chunkEnd;
  }

  // Flatten per (track, channel) melodic tracks (excluding channel 9 drums)
  let songMaxTick = 0;
  let songMinTick = Infinity;
  const preliminary: Array<{
    id: string;
    name: string;
    channel: number;
    program: number;
    programName: string;
    notes: RawMidiNote[];
  }> = [];

  for (const bucket of rawBuckets) {
    const channels = Array.from(bucket.notesByChannel.keys()).sort((a, b) => a - b);
    for (const ch of channels) {
      if (ch === 9) continue; // Skip GM drum channel
      const notes = bucket.notesByChannel.get(ch) ?? [];
      if (notes.length === 0) continue;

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
        channel: ch,
        program,
        programName,
        notes,
      });
    }
  }

  if (preliminary.length === 0) {
    throw new Error(
      'Nessuna traccia melodica trovata nel file MIDI (solo batteria o file vuoto).'
    );
  }

  const allHarmonyNotes: RawMidiNote[] = [];
  const scoredTracks: ParsedMidiTrack[] = preliminary.map((t) => {
    for (const n of t.notes) allHarmonyNotes.push(n);
    const m = computeTrackMetrics(t.notes, t.name, t.program, t.channel, songMaxTick);
    return {
      ...t,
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

  const measureTicksMidi = ticksPerQuarter * beatsPerBar * (4 / beatUnit);
  const leadingSilentBars =
    Number.isFinite(songMinTick) && songMinTick >= measureTicksMidi
      ? Math.floor(songMinTick / measureTicksMidi)
      : 0;
  const trimmedMaxTick = Math.max(measureTicksMidi, songMaxTick - leadingSilentBars * measureTicksMidi);
  const totalBars = Math.min(256, Math.max(1, Math.ceil(trimmedMaxTick / measureTicksMidi)));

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
    totalBars,
    leadingSilentBars,
    tracks: scoredTracks,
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
  melodyTrackId: string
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
  const shiftTicks = doc.leadingSilentBars * measureTicksMidi;
  const useFlats = doc.fifths <= 0;

  let prevSymbol = '';
  for (let bar = 0; bar < doc.totalBars; bar++) {
    const barStart = shiftTicks + bar * measureTicksMidi;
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

const DIVISIONS = 12; // 12 ticks per quarter note: 16th=3, 8th-triplet=4, 8th=6, dotted-8th=9, quarter=12, half=24, whole=48

interface QuantizedEvent {
  startTick: number; // relative to bar 0 beat 0, in DIVISIONS grid
  durTick: number;
  midi: number;
}

interface EngravableItem {
  rest: boolean;
  midi?: number;
  ticks: number;
  tieStart?: boolean;
  tieStop?: boolean;
  chord?: HarmonyChordSpec;
}

const DURATION_CHUNKS: Array<{ ticks: number; type: string; dot: boolean; tuplet?: boolean }> = [
  { ticks: 48, type: 'whole', dot: false },
  { ticks: 36, type: 'half', dot: true },
  { ticks: 24, type: 'half', dot: false },
  { ticks: 18, type: 'quarter', dot: true },
  { ticks: 12, type: 'quarter', dot: false },
  { ticks: 9, type: 'eighth', dot: true },
  { ticks: 6, type: 'eighth', dot: false },
  { ticks: 4, type: 'eighth', dot: false, tuplet: true },
  { ticks: 3, type: '16th', dot: false },
];

function snapToMusicalGrid(rawGridTicks: number): number {
  // Snap cleanly to nearest 16th (3) or 8th-triplet (4) boundary
  const nearest16th = Math.round(rawGridTicks / 3) * 3;
  const nearestTriplet = Math.round(rawGridTicks / 4) * 4;
  const err16 = Math.abs(rawGridTicks - nearest16th);
  const errTrip = Math.abs(rawGridTicks - nearestTriplet);
  // Prefer straight 16th/8th unless triplet fit is distinctly closer
  return errTrip + 0.35 < err16 ? nearestTriplet : nearest16th;
}

function decomposeTicksIntoChunks(totalTicks: number): Array<{ ticks: number; type: string; dot: boolean; tuplet?: boolean }> {
  const out: Array<{ ticks: number; type: string; dot: boolean; tuplet?: boolean }> = [];
  let rem = totalTicks;
  while (rem > 0) {
    // Handle remaining 8th-triplet pair (8 ticks = 4 + 4) cleanly
    if (rem === 8) {
      out.push({ ticks: 4, type: 'eighth', dot: false, tuplet: true });
      out.push({ ticks: 4, type: 'eighth', dot: false, tuplet: true });
      break;
    }
    const match = DURATION_CHUNKS.find((c) => c.ticks <= rem && (rem - c.ticks === 0 || rem - c.ticks >= 3));
    if (match) {
      out.push(match);
      rem -= match.ticks;
    } else if (rem >= 3) {
      out.push({ ticks: 3, type: '16th', dot: false });
      rem -= 3;
    } else {
      // Absorb tiny 1-2 tick remainder into last chunk or emit 16th fallback
      if (out.length > 0) {
        out[out.length - 1] = { ...out[out.length - 1], ticks: out[out.length - 1].ticks + rem };
      } else {
        out.push({ ticks: rem, type: '16th', dot: false });
      }
      rem = 0;
    }
  }
  return out;
}

function extractTopVoiceQuantized(
  notes: RawMidiNote[],
  ticksPerQuarter: number,
  shiftTicks: number,
  maxGridTicks: number
): QuantizedEvent[] {
  const scale = DIVISIONS / ticksPerQuarter;

  // Group near-simultaneous note onsets (within ~1/20 beat) and take the highest pitch as the melody voice
  const sorted = [...notes]
    .filter((n) => n.endTick > shiftTicks)
    .sort((a, b) => a.startTick - b.startTick || b.midi - a.midi);

  const grouped: RawMidiNote[] = [];
  const onsetWindow = Math.max(1, Math.round(ticksPerQuarter * 0.08));

  for (const n of sorted) {
    const prev = grouped[grouped.length - 1];
    if (prev && Math.abs(n.startTick - prev.startTick) <= onsetWindow) {
      if (n.midi > prev.midi) {
        grouped[grouped.length - 1] = n;
      }
      continue;
    }
    grouped.push(n);
  }

  const events: QuantizedEvent[] = [];
  for (const n of grouped) {
    const relStart = Math.max(0, (n.startTick - shiftTicks) * scale);
    const relDur = Math.max(3, (n.endTick - n.startTick) * scale);
    const startTick = Math.max(0, snapToMusicalGrid(relStart));
    if (startTick >= maxGridTicks) continue;
    const durTick = Math.max(3, snapToMusicalGrid(relDur));

    // Clamp previous note so melody stays strictly monophonic without overlapping stems
    if (events.length > 0) {
      const prev = events[events.length - 1];
      if (startTick <= prev.startTick) {
        if (n.midi > prev.midi) {
          prev.midi = n.midi;
          prev.durTick = Math.max(prev.durTick, durTick);
        }
        continue;
      }
      if (prev.startTick + prev.durTick > startTick) {
        prev.durTick = Math.max(3, startTick - prev.startTick);
      }
    }

    events.push({
      startTick,
      durTick: Math.min(durTick, maxGridTicks - startTick),
      midi: Math.max(24, Math.min(108, n.midi)),
    });
  }

  return events;
}

function midiPitchToXml(midi: number, useFlats: boolean): { step: string; alter: number; octave: number } {
  const octave = Math.floor(midi / 12) - 1;
  const sp = pcToStepAlter(midi % 12, useFlats);
  return { step: sp.step, alter: sp.alter, octave };
}

function buildMusicXmlFromMidiDoc(
  doc: ParsedMidiDocument,
  track: ParsedMidiTrack
): { xml: string; detectedChordCount: number } {
  const measureGridTicks = Math.round(doc.beatsPerBar * DIVISIONS * (4 / doc.beatUnit));
  const maxGridTicks = doc.totalBars * measureGridTicks;
  const shiftTicks = doc.leadingSilentBars * doc.ticksPerQuarter * doc.beatsPerBar * (4 / doc.beatUnit);
  const useFlats = doc.fifths < 0;
  const clefSign = track.avgPitch < 54 ? 'F' : 'G';
  const clefLine = clefSign === 'F' ? 4 : 2;

  const quantized = extractTopVoiceQuantized(
    track.notes,
    doc.ticksPerQuarter,
    shiftTicks,
    maxGridTicks
  );
  const chordsByBar = inferChordsPerBar(doc, track.id);

  // Slice events cleanly into per-measure item lists with barline ties & gap rests
  const measuresItems: EngravableItem[][] = Array.from({ length: doc.totalBars }, () => []);

  let cursor = 0;
  const pushRestSpan = (fromTick: number, toTick: number) => {
    let pos = fromTick;
    while (pos < toTick) {
      const barIdx = Math.floor(pos / measureGridTicks);
      if (barIdx >= doc.totalBars) break;
      const barEnd = (barIdx + 1) * measureGridTicks;
      const segEnd = Math.min(toTick, barEnd);
      const len = segEnd - pos;
      if (len > 0) {
        measuresItems[barIdx].push({ rest: true, ticks: len });
      }
      pos = segEnd;
    }
  };

  for (const ev of quantized) {
    if (ev.startTick > cursor) {
      pushRestSpan(cursor, ev.startTick);
      cursor = ev.startTick;
    }
    const evStart = Math.max(cursor, ev.startTick);
    const evEnd = Math.min(maxGridTicks, ev.startTick + ev.durTick);
    if (evEnd <= evStart) continue;

    let pos = evStart;
    let segCount = 0;
    while (pos < evEnd) {
      const barIdx = Math.floor(pos / measureGridTicks);
      if (barIdx >= doc.totalBars) break;
      const barEnd = (barIdx + 1) * measureGridTicks;
      const segEnd = Math.min(evEnd, barEnd);
      const len = segEnd - pos;
      if (len > 0) {
        measuresItems[barIdx].push({
          rest: false,
          midi: ev.midi,
          ticks: len,
          tieStop: segCount > 0,
          tieStart: segEnd < evEnd,
        });
        segCount++;
      }
      pos = segEnd;
    }
    cursor = evEnd;
  }

  if (cursor < maxGridTicks) {
    pushRestSpan(cursor, maxGridTicks);
  }

  // Attach inferred bar chords to the first item of each measure
  for (let b = 0; b < doc.totalBars; b++) {
    const chord = chordsByBar.get(b);
    if (chord) {
      if (measuresItems[b].length === 0) {
        measuresItems[b].push({ rest: true, ticks: measureGridTicks, chord });
      } else {
        measuresItems[b][0].chord = chord;
      }
    } else if (measuresItems[b].length === 0) {
      measuresItems[b].push({ rest: true, ticks: measureGridTicks });
    }
  }

  // Render XML measures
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

    const body = items
      .map((item) => {
        const harmonyXml = item.chord
          ? `
      <harmony>
        <root>
          <root-step>${item.chord.rootStep}</root-step>${
            item.chord.rootAlter !== 0 ? `<root-alter>${item.chord.rootAlter}</root-alter>` : ''
          }
        </root>
        <kind${item.chord.text ? ` text="${escapeXml(item.chord.text)}"` : ''}>${item.chord.kind}</kind>
      </harmony>`
          : '';

        const chunks = decomposeTicksIntoChunks(item.ticks);
        return chunks
          .map((chunk, cIdx) => {
            const hPrefix = cIdx === 0 ? harmonyXml : '';
            const timeMod = chunk.tuplet
              ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
              : '';

            if (item.rest || item.midi === undefined) {
              return `${hPrefix}
      <note>
        <rest/>
        <duration>${chunk.ticks}</duration>
        <type>${chunk.type}</type>${chunk.dot ? '<dot/>' : ''}${timeMod}
      </note>`;
            }

            const pitch = midiPitchToXml(item.midi, useFlats);
            const hasTieStop = (cIdx === 0 && Boolean(item.tieStop)) || cIdx > 0;
            const hasTieStart =
              (cIdx === chunks.length - 1 && Boolean(item.tieStart)) ||
              cIdx < chunks.length - 1;

            const tieXml = `${hasTieStop ? '<tie type="stop"/>' : ''}${
              hasTieStart ? '<tie type="start"/>' : ''
            }`;
            const notationsXml =
              hasTieStart || hasTieStop
                ? `<notations>${hasTieStop ? '<tied type="stop"/>' : ''}${
                    hasTieStart ? '<tied type="start"/>' : ''
                  }</notations>`
                : '';

            return `${hPrefix}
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

  return { xml, detectedChordCount: chordsByBar.size };
}

function buildParsedScoreForTrack(
  doc: ParsedMidiDocument,
  trackId: string
): ParsedMusicXmlScore {
  const track = doc.tracks.find((t) => t.id === trackId) ?? doc.tracks[0];
  const { xml, detectedChordCount } = buildMusicXmlFromMidiDoc(doc, track);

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

  const parsed = parseMusicXmlScore(xml, {
    id: `${doc.sessionId}-${track.id}`,
    fallbackTitle: doc.title,
    fallbackComposer: doc.composer,
    sourceLabel:
      detectedChordCount > 0
        ? `${doc.sourcePrefix} · ${track.name} (+${detectedChordCount} accordi rilevati)`
        : `${doc.sourcePrefix} · ${track.name}`,
    shareRef: doc.shareRef,
  });

  return {
    ...parsed,
    bpm: doc.bpm,
    midiMeta: {
      sessionId: doc.sessionId,
      tracks: trackOptions,
      activeTrackId: track.id,
      suggestedInstrument,
      detectedChordCount,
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
