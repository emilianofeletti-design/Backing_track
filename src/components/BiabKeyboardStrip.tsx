import React, { useMemo } from 'react';
import { getChordVoicing, parseChordSymbol } from '../audio/harmony';
import { audioEngine } from '../audio/sampleEngine';
import { bandEngine } from '../audio/bandEngine';
import { ChordInstrumentId } from '../types/audio';

interface BiabKeyboardStripProps {
  chordSymbol: string;
  chordInstrument: ChordInstrumentId;
  chordVoicingRegister: -1 | 0 | 1;
  bassOctaveShift: -1 | 0 | 1;
  isPlaying: boolean;
}

const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const START_MIDI = 36; // C2
const END_MIDI = 96; // C7 (61 keys, authentic Band-in-a-Box span)

interface KeySpec {
  midi: number;
  isBlack: boolean;
  whiteIndex: number; // position among white keys
  label?: string;
}

const KEY_SPECS: KeySpec[] = (() => {
  const specs: KeySpec[] = [];
  let whiteIdx = 0;
  for (let m = START_MIDI; m <= END_MIDI; m++) {
    const pc = m % 12;
    const isBlack = !WHITE_PCS.has(pc);
    if (!isBlack) {
      specs.push({
        midi: m,
        isBlack: false,
        whiteIndex: whiteIdx,
        label: pc === 0 ? `C${Math.floor(m / 12) - 1}` : undefined,
      });
      whiteIdx++;
    } else {
      specs.push({
        midi: m,
        isBlack: true,
        whiteIndex: whiteIdx - 1,
      });
    }
  }
  return specs;
})();

const WHITE_KEYS = KEY_SPECS.filter((k) => !k.isBlack);
const BLACK_KEYS = KEY_SPECS.filter((k) => k.isBlack);
const TOTAL_WHITE = WHITE_KEYS.length; // 36 white keys

export const BiabKeyboardStrip: React.FC<BiabKeyboardStripProps> = React.memo(({
  chordSymbol,
  chordInstrument,
  chordVoicingRegister,
  bassOctaveShift,
}) => {
  const { bassMidi, chordMidis } = useMemo(() => {
    const parsed = parseChordSymbol(chordSymbol);
    if (parsed.isNoChord) {
      return { bassMidi: null as number | null, chordMidis: new Set<number>() };
    }
    const rawBass = 36 + parsed.bassPc + bassOctaveShift * 12;
    const clampedBass = Math.max(START_MIDI, Math.min(55, rawBass));
    const voicing = getChordVoicing(parsed, null, chordVoicingRegister);
    return {
      bassMidi: clampedBass,
      chordMidis: new Set<number>(voicing),
    };
  }, [chordSymbol, chordVoicingRegister, bassOctaveShift]);

  const handlePlayKey = (midi: number) => {
    const ctx = audioEngine.ensureContext();
    void bandEngine.prewarmInstrument(chordInstrument);
    bandEngine.triggerNote(chordInstrument, midi, ctx.currentTime + 0.01, 0.7, 0.85, 0.85, 0);
  };

  return (
    <div
      aria-label="Tastiera live accordi"
      className="relative w-full h-[30px] sm:h-[34px] bg-[#1E232A] border-t border-b border-[#7B8390] select-none overflow-hidden"
    >
      {/* White keys */}
      <div className="flex w-full h-full">
        {WHITE_KEYS.map((k) => {
          const isBass = bassMidi === k.midi;
          const isChord = chordMidis.has(k.midi);
          return (
            <button
              key={k.midi}
              type="button"
              onClick={() => handlePlayKey(k.midi)}
              title={`Nota MIDI ${k.midi}`}
              className={`relative flex-1 h-full border-r border-[#94A3B8] last:border-r-0 transition-colors cursor-pointer ${
                isBass
                  ? 'bg-[#22C55E] hover:bg-[#16A34A]'
                  : isChord
                    ? 'bg-[#3B82F6] hover:bg-[#2563EB]'
                    : 'bg-white hover:bg-[#E2E8F0]'
              }`}
            >
              {k.label && (
                <span
                  className={`hidden md:block absolute bottom-0.5 inset-x-0 text-[8px] font-mono-tabular leading-none text-center pointer-events-none ${
                    isBass || isChord ? 'text-white font-bold' : 'text-slate-400'
                  }`}
                >
                  {k.label}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Black keys overlay */}
      <div className="pointer-events-none absolute inset-0">
        {BLACK_KEYS.map((k) => {
          const leftPct = ((k.whiteIndex + 0.68) / TOTAL_WHITE) * 100;
          const widthPct = (0.64 / TOTAL_WHITE) * 100;
          const isBass = bassMidi === k.midi;
          const isChord = chordMidis.has(k.midi);
          return (
            <button
              key={k.midi}
              type="button"
              onClick={() => handlePlayKey(k.midi)}
              title={`Nota MIDI ${k.midi}`}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              className={`pointer-events-auto absolute top-0 h-[60%] rounded-b-[2px] border border-[#0F172A] transition-colors cursor-pointer ${
                isBass
                  ? 'bg-[#16A34A]'
                  : isChord
                    ? 'bg-[#1D4ED8]'
                    : 'bg-[#11151B] hover:bg-[#334155]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
});
