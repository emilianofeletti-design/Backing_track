import { audioEngine } from './sampleEngine';
import {
  BAND_INSTRUMENT_MANIFESTS,
  BandInstrumentId,
  BandInstrumentManifest,
  SampleZoneSpec,
  VelocityTier,
  resolveBandSampleUrls,
} from './bandSampleManifest';

export type InstrumentLoadState = 'idle' | 'loading' | 'ready' | 'error';

interface ActiveVoice {
  stop: (atTime: number) => void;
  startTime: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Trims leading silence from melodic instrument samples so attacks lock to the drum grid
 * with microsecond accuracy without losing natural pluck/hammer onset.
 */
function trimInstrumentOnset(ctx: AudioContext, decoded: AudioBuffer): AudioBuffer {
  const numCh = decoded.numberOfChannels;
  const sr = decoded.sampleRate;
  const origLen = decoded.length;

  let onset = 0;
  const threshold = 0.0028;
  outer: for (let i = 0; i < Math.min(origLen, sr * 0.4); i++) {
    for (let ch = 0; ch < numCh; ch++) {
      if (Math.abs(decoded.getChannelData(ch)[i]) > threshold) {
        onset = Math.max(0, i - 16);
        break outer;
      }
    }
  }

  // Cap overly long 20s Rhodes/Piano tails to 5.5s for crisp memory usage
  const maxLen = Math.min(origLen - onset, Math.floor(sr * 5.5));
  if (onset === 0 && maxLen === origLen) return decoded;

  const out = ctx.createBuffer(numCh, Math.max(1, maxLen), sr);
  for (let ch = 0; ch < numCh; ch++) {
    const src = decoded.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < maxLen; i++) {
      dst[i] = src[onset + i];
    }
    // 0.35ms micro fade-in
    const ramp = Math.min(maxLen, 16);
    for (let i = 0; i < ramp; i++) {
      dst[i] *= i / ramp;
    }
  }
  return out;
}

/**
 * Multi-sample Web Audio band engine for Bass, Rhodes, Piano, Wurlitzer, CP80 & Guitar.
 * Shares AudioContext, master compressor, and studio room convolver with KronoAudioEngine.
 */
export class KronoBandEngine {
  private bufferCache: Map<string, AudioBuffer> = new Map();
  private fetchPromises: Map<string, Promise<AudioBuffer | null>> = new Map();
  private instrumentStates: Map<BandInstrumentId, InstrumentLoadState> = new Map();
  private loadPromises: Map<BandInstrumentId, Promise<void>> = new Map();
  private stateListeners: Set<() => void> = new Set();

  // Persistent per-category tone buses (created lazily once AudioContext exists)
  private busCtx: AudioContext | null = null;
  private bassToneBus: GainNode | null = null;
  private chordToneBus: GainNode | null = null;

  private activeBassVoice: ActiveVoice | null = null;
  private activeChordVoices: ActiveVoice[] = [];

  public subscribeLoadState(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.stateListeners.forEach((fn) => fn());
  }

  public getInstrumentState(id: BandInstrumentId): InstrumentLoadState {
    const manifest = BAND_INSTRUMENT_MANIFESTS[id];
    if (manifest.zones.length === 0) return 'ready';
    return this.instrumentStates.get(id) ?? 'idle';
  }

  private ensureBuses(): {
    ctx: AudioContext;
    bassBus: GainNode;
    chordBus: GainNode;
  } | null {
    const buses = audioEngine.getBandBuses();
    if (!buses) return null;
    const { ctx, dryBus, roomSend } = buses;

    if (this.busCtx !== ctx || !this.bassToneBus || !this.chordToneBus) {
      this.busCtx = ctx;

      // Bass channel: gentle sub-32Hz cleanup + warm 90Hz cab shelf + glue into dryBus (very light room)
      const bassIn = ctx.createGain();
      bassIn.gain.setValueAtTime(1.0, ctx.currentTime);

      const bassHp = ctx.createBiquadFilter();
      bassHp.type = 'highpass';
      bassHp.frequency.setValueAtTime(34, ctx.currentTime);
      bassHp.Q.setValueAtTime(0.707, ctx.currentTime);

      const bassWarmth = ctx.createBiquadFilter();
      bassWarmth.type = 'lowshelf';
      bassWarmth.frequency.setValueAtTime(105, ctx.currentTime);
      bassWarmth.gain.setValueAtTime(2.8, ctx.currentTime);

      const bassRoom = ctx.createGain();
      bassRoom.gain.setValueAtTime(0.12, ctx.currentTime);

      bassIn.connect(bassHp);
      bassHp.connect(bassWarmth);
      bassWarmth.connect(dryBus);
      bassWarmth.connect(bassRoom);
      bassRoom.connect(roomSend);
      this.bassToneBus = bassIn;

      // Chord channel: clean 105Hz highpass so chords never mud up the bass, stereo room send
      const chordIn = ctx.createGain();
      chordIn.gain.setValueAtTime(1.0, ctx.currentTime);

      const chordHp = ctx.createBiquadFilter();
      chordHp.type = 'highpass';
      chordHp.frequency.setValueAtTime(105, ctx.currentTime);
      chordHp.Q.setValueAtTime(0.707, ctx.currentTime);

      const chordAir = ctx.createBiquadFilter();
      chordAir.type = 'peaking';
      chordAir.frequency.setValueAtTime(2800, ctx.currentTime);
      chordAir.Q.setValueAtTime(0.8, ctx.currentTime);
      chordAir.gain.setValueAtTime(1.4, ctx.currentTime);

      const chordRoom = ctx.createGain();
      chordRoom.gain.setValueAtTime(0.55, ctx.currentTime);

      chordIn.connect(chordHp);
      chordHp.connect(chordAir);
      chordAir.connect(dryBus);
      chordAir.connect(chordRoom);
      chordRoom.connect(roomSend);
      this.chordToneBus = chordIn;
    }

    return {
      ctx,
      bassBus: this.bassToneBus,
      chordBus: this.chordToneBus,
    };
  }

  private async fetchZoneBuffer(specPath: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(specPath);
    if (cached) return cached;

    const existing = this.fetchPromises.get(specPath);
    if (existing) return existing;

    const ctx = audioEngine.ensureContext();
    const promise = (async () => {
      const urls = resolveBandSampleUrls(specPath);
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const trimmed = trimInstrumentOnset(ctx, decoded);
          this.bufferCache.set(specPath, trimmed);
          return trimmed;
        } catch {
          // Try next mirror or fallback format
        }
      }
      return null;
    })();

    this.fetchPromises.set(specPath, promise);
    promise.then((buf) => {
      if (!buf) {
        this.fetchPromises.delete(specPath);
      }
    });
    return promise;
  }

  public prewarmInstrument(id: BandInstrumentId): Promise<void> {
    const manifest = BAND_INSTRUMENT_MANIFESTS[id];
    if (!manifest || manifest.zones.length === 0) {
      this.instrumentStates.set(id, 'ready');
      return Promise.resolve();
    }

    const existing = this.loadPromises.get(id);
    if (existing) return existing;

    audioEngine.ensureContext();
    this.instrumentStates.set(id, 'loading');
    this.notifyListeners();

    const task = (async () => {
      // Wave 1: Load core 'med' velocity zones first so real samples appear immediately
      const medTasks = manifest.zones.map((z) => this.fetchZoneBuffer(z.paths.med));
      const medResults = await Promise.allSettled(medTasks);
      const anySuccess = medResults.some(
        (r) => r.status === 'fulfilled' && r.value !== null
      );

      this.instrumentStates.set(id, anySuccess ? 'ready' : 'error');
      if (!anySuccess) {
        this.loadPromises.delete(id);
      }
      this.notifyListeners();

      if (!anySuccess) return;

      // Wave 2: Load expressive 'soft' & 'hard' velocity layers silently in background
      const extraTasks: Array<Promise<AudioBuffer | null>> = [];
      for (const z of manifest.zones) {
        if (z.paths.soft) extraTasks.push(this.fetchZoneBuffer(z.paths.soft));
        if (z.paths.hard) extraTasks.push(this.fetchZoneBuffer(z.paths.hard));
      }
      await Promise.allSettled(extraTasks);
    })();

    this.loadPromises.set(id, task);
    return task;
  }

  private pickNearestZone(
    manifest: BandInstrumentManifest,
    targetMidi: number,
    velocity: number
  ): { buffer: AudioBuffer; playbackRate: number } | null {
    if (manifest.zones.length === 0) return null;

    const tier: VelocityTier =
      velocity < 0.45 ? 'soft' : velocity > 0.82 ? 'hard' : 'med';

    // Sort candidate zones by pitch distance
    const sorted: Array<{ zone: SampleZoneSpec; dist: number }> = manifest.zones
      .map((zone) => ({ zone, dist: Math.abs(zone.midi - targetMidi) }))
      .sort((a, b) => a.dist - b.dist);

    for (const { zone } of sorted) {
      const preferred =
        (tier === 'soft' && zone.paths.soft) ||
        (tier === 'hard' && zone.paths.hard) ||
        zone.paths.med;
      const buf =
        this.bufferCache.get(preferred) ?? this.bufferCache.get(zone.paths.med);
      if (buf) {
        const semitoneDelta = targetMidi - zone.midi;
        const playbackRate = Math.pow(2, semitoneDelta / 12);
        return { buffer: buf, playbackRate };
      }
    }

    return null;
  }

  /**
   * High-quality physical DSP fallback (and primary voice for synth_sub / warm_pad).
   */
  private triggerDspFallback(
    ctx: AudioContext,
    dest: AudioNode,
    manifest: BandInstrumentManifest,
    midi: number,
    time: number,
    durationSec: number,
    gainLevel: number
  ): ActiveVoice {
    const freq = midiToFreq(midi);
    const out = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    const oscs: OscillatorNode[] = [];

    if (manifest.category === 'bass') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = manifest.id === 'synth_sub' ? 'sawtooth' : 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq, time);

      const subMix = ctx.createGain();
      subMix.gain.setValueAtTime(0.65, time);
      const bodyMix = ctx.createGain();
      bodyMix.gain.setValueAtTime(manifest.id === 'synth_sub' ? 0.52 : 0.48, time);

      filter.type = 'lowpass';
      const cutoff =
        manifest.id === 'double_bass'
          ? 620
          : manifest.id === 'fretless_warm'
            ? 740
            : 1250;
      filter.frequency.setValueAtTime(cutoff * 2.1, time);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(140, cutoff * 0.45),
        time + Math.min(0.28, durationSec)
      );
      filter.Q.setValueAtTime(manifest.id === 'synth_sub' ? 3.2 : 1.1, time);

      osc1.connect(bodyMix);
      osc2.connect(subMix);
      bodyMix.connect(filter);
      subMix.connect(filter);
      filter.connect(out);
      out.connect(dest);

      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * 0.9, time + 0.008);
      out.gain.exponentialRampToValueAtTime(
        Math.max(0.001, gainLevel * 0.55),
        time + Math.max(0.05, durationSec * 0.8)
      );

      osc1.start(time);
      osc2.start(time);
      oscs.push(osc1, osc2);
    } else {
      const isPad = manifest.id === 'warm_pad';
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = isPad ? 'sawtooth' : 'triangle';
      osc2.type = isPad ? 'sawtooth' : 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(isPad ? freq * 1.004 : freq * 2, time);

      const mix2 = ctx.createGain();
      mix2.gain.setValueAtTime(isPad ? 0.45 : 0.22, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isPad ? 1650 : 2800, time);
      if (!isPad) {
        filter.frequency.exponentialRampToValueAtTime(900, time + 0.35);
      }

      osc1.connect(filter);
      osc2.connect(mix2);
      mix2.connect(filter);
      filter.connect(out);
      out.connect(dest);

      const attack = isPad ? 0.075 : 0.008;
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(gainLevel * (isPad ? 0.34 : 0.42), time + attack);
      if (!isPad) {
        out.gain.exponentialRampToValueAtTime(
          Math.max(0.001, gainLevel * 0.16),
          time + Math.max(0.12, durationSec)
        );
      }

      osc1.start(time);
      osc2.start(time);
      oscs.push(osc1, osc2);
    }

    const autoStopTime = time + Math.max(0.03, durationSec);
    const autoRel = manifest.releaseSec;
    try {
      out.gain.setValueAtTime(Math.max(0.0001, gainLevel * 0.4), autoStopTime);
      out.gain.exponentialRampToValueAtTime(0.0001, autoStopTime + autoRel);
      oscs.forEach((o) => o.stop(autoStopTime + autoRel + 0.02));
    } catch {
      // Ignore scheduling edge
    }

    let earlyStopped = false;
    const stop = (atTime: number) => {
      if (earlyStopped) return;
      earlyStopped = true;
      const safeAt = Math.max(time + 0.01, atTime);
      const rel = manifest.monophonic ? 0.032 : Math.min(0.08, manifest.releaseSec);
      try {
        out.gain.cancelScheduledValues(safeAt);
        out.gain.setValueAtTime(Math.max(0.0001, gainLevel * 0.4), safeAt);
        out.gain.exponentialRampToValueAtTime(0.0001, safeAt + rel);
        oscs.forEach((o) => o.stop(safeAt + rel + 0.02));
      } catch {
        // Already stopped
      }
    };

    return { stop, startTime: time };
  }

  public triggerNote(
    instrumentId: BandInstrumentId,
    midi: number,
    time: number,
    durationSec: number,
    velocity = 0.78,
    volume = 0.85,
    pan = 0
  ) {
    if (volume <= 0.001 || velocity <= 0.001) return;

    const buses = this.ensureBuses();
    if (!buses) return;
    const { ctx, bassBus, chordBus } = buses;

    const manifest = BAND_INSTRUMENT_MANIFESTS[instrumentId];
    const dest = manifest.category === 'bass' ? bassBus : chordBus;

    if (manifest.zones.length > 0 && this.getInstrumentState(instrumentId) === 'idle') {
      void this.prewarmInstrument(instrumentId);
    }

    // Legato mono cutoff for Bass so low frequencies stay clean and punchy
    if (manifest.monophonic && this.activeBassVoice) {
      if (time >= this.activeBassVoice.startTime) {
        this.activeBassVoice.stop(Math.max(ctx.currentTime + 0.002, time - 0.008));
      }
      this.activeBassVoice = null;
    }

    const safeVel = Math.max(0.1, Math.min(1.0, velocity));
    const finalGain = safeVel * volume * manifest.gainTrim;

    const matched = this.pickNearestZone(manifest, midi, safeVel);
    if (!matched) {
      const voice = this.triggerDspFallback(
        ctx,
        dest,
        manifest,
        midi,
        time,
        durationSec,
        finalGain
      );
      if (manifest.monophonic) {
        this.activeBassVoice = voice;
      } else {
        this.trackChordVoice(voice, time);
      }
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = matched.buffer;
    src.playbackRate.setValueAtTime(matched.playbackRate, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(finalGain, time + 0.004);

    let lastNode: AudioNode = src;

    // Instrument-specific musical tone shaping
    if (manifest.flavor === 'fretless_warm') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1150, time);
      lp.Q.setValueAtTime(0.9, time);
      lastNode.connect(lp);
      lastNode = lp;
    } else if (manifest.flavor === 'jazz_bass') {
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.setValueAtTime(680, time);
      peak.Q.setValueAtTime(1.1, time);
      peak.gain.setValueAtTime(2.5, time);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, time);
      lastNode.connect(peak);
      peak.connect(lp);
      lastNode = lp;
    } else if (manifest.flavor === 'funk_guitar') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(160, time);
      lastNode.connect(hp);
      lastNode = hp;
    }

    lastNode.connect(env);

    if (pan !== 0 && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), time);
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    src.start(time);

    const releaseStart = time + Math.max(0.03, durationSec);
    const releaseEnd = releaseStart + manifest.releaseSec;

    let stopped = false;
    const stop = (atTime: number) => {
      if (stopped) return;
      stopped = true;
      const safeAt = Math.max(time + 0.01, atTime);
      const rel = manifest.monophonic ? 0.032 : manifest.releaseSec;
      try {
        env.gain.cancelScheduledValues(safeAt);
        env.gain.setValueAtTime(finalGain, safeAt);
        env.gain.exponentialRampToValueAtTime(0.0001, safeAt + rel);
        src.stop(safeAt + rel + 0.02);
      } catch {
        // Already stopped
      }
    };

    try {
      env.gain.setValueAtTime(finalGain, releaseStart);
      env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
      src.stop(releaseEnd + 0.02);
    } catch {
      // Ignore invalid scheduling edge
    }

    const voice: ActiveVoice = { stop, startTime: time };
    if (manifest.monophonic) {
      this.activeBassVoice = voice;
    } else {
      this.trackChordVoice(voice, time);
    }
  }

  private trackChordVoice(voice: ActiveVoice, currentTime: number) {
    this.activeChordVoices = this.activeChordVoices.filter(
      (v) => currentTime - v.startTime < 6
    );
    this.activeChordVoices.push(voice);
    if (this.activeChordVoices.length > 26) {
      const oldest = this.activeChordVoices.shift();
      oldest?.stop(currentTime);
    }
  }

  public silenceAll(atTime?: number) {
    const t = atTime ?? (this.busCtx ? this.busCtx.currentTime : 0);
    if (this.activeBassVoice) {
      this.activeBassVoice.stop(t);
      this.activeBassVoice = null;
    }
    for (const v of this.activeChordVoices) {
      v.stop(t);
    }
    this.activeChordVoices = [];
  }
}

export const bandEngine = new KronoBandEngine();
