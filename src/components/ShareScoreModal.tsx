import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, GraduationCap, Link2, Share2, X } from 'lucide-react';
import type { ParsedMusicXmlScore } from '../audio/musicXmlLoader';
import {
  ShareReadingOffset,
  ShareViewMode,
  buildScoreShareUrl,
} from '../audio/shareLink';
import type { MelodyPlaybackConfig } from '../types/audio';

interface ShareScoreModalProps {
  open: boolean;
  onClose: () => void;
  score: ParsedMusicXmlScore | null;
  bpm: number;
  transposeSemitones: number;
  readingOffset: ShareReadingOffset;
  melodyConfig: MelodyPlaybackConfig;
}

const READING_LABELS: Record<ShareReadingOffset, string> = {
  0: 'Concert (C)',
  2: 'Bb (+2 · Tromba / Sax Tenore / Clarinetto)',
  9: 'Eb (+9 · Sax Contralto / Baritono)',
};

const MELODY_LABELS: Record<MelodyPlaybackConfig['instrument'], string> = {
  grand_piano: 'Grand Piano',
  sax_tenor: 'Sax Tenore',
  trumpet_muted: 'Tromba Sordina',
  flute: 'Flauto',
  vibraphone: 'Vibrafono',
  jazz_guitar: 'Chitarra Jazz',
  rhodes_73: 'Rhodes 73',
};

export const ShareScoreModal: React.FC<ShareScoreModalProps> = ({
  open,
  onClose,
  score,
  bpm,
  transposeSemitones,
  readingOffset,
  melodyConfig,
}) => {
  const [assignmentNote, setAssignmentNote] = useState('');
  const [includeBpm, setIncludeBpm] = useState(true);
  const [includeTransposition, setIncludeTransposition] = useState(true);
  const [includeMelodyState, setIncludeMelodyState] = useState(true);
  const [viewMode, setViewMode] = useState<ShareViewMode>('notation');
  const [copied, setCopied] = useState(false);
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const shareUrl = useMemo(() => {
    if (!score?.shareRef) return '';
    return buildScoreShareUrl({
      shareRef: score.shareRef,
      bpm: includeBpm ? bpm : undefined,
      transposeSemitones: includeTransposition ? transposeSemitones : undefined,
      readingOffset: includeTransposition ? readingOffset : undefined,
      melodyEnabled: includeMelodyState ? melodyConfig.enabled : undefined,
      melodyInstrument: includeMelodyState ? melodyConfig.instrument : undefined,
      viewMode,
      assignmentNote,
    });
  }, [
    score,
    includeBpm,
    bpm,
    includeTransposition,
    transposeSemitones,
    readingOffset,
    includeMelodyState,
    melodyConfig.enabled,
    melodyConfig.instrument,
    viewMode,
    assignmentNote,
  ]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else if (urlInputRef.current) {
        urlInputRef.current.select();
        document.execCommand('copy');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      if (urlInputRef.current) {
        urlInputRef.current.focus();
        urlInputRef.current.select();
        try {
          document.execCommand('copy');
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2400);
        } catch {
          // User can manually press Ctrl+C on the selected input
        }
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Condividi link spartito per allievi"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#E8ECF1] border border-[#6C7482] rounded-sm shadow-2xl flex flex-col overflow-hidden text-[#181C22]">
        {/* Band-in-a-Box Royal Blue Title Bar */}
        <div className="px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <h2 className="font-display text-sm font-bold tracking-wide truncate">
              Condividi Spartito / Assegna Compito
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra condivisione"
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-[#EFF2F6] flex flex-col gap-3.5 text-xs">
          {!score ? (
            <div className="p-4 rounded-[2px] bg-white border border-[#CBD2DC] text-slate-600 text-center">
              Carica prima uno spartito dalla libreria open-source per generare un link diretto da inviare agli allievi.
            </div>
          ) : !score.shareRef ? (
            <div className="p-4 rounded-[2px] bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] leading-relaxed">
              <p className="font-bold mb-1">File locale dal computer</p>
              <p>
                &ldquo;{score.title}&rdquo; è stato aperto da un file locale sul tuo computer, quindi non ha un indirizzo web pubblico condivisibile. Per inviare un link diretto agli allievi scegli uno degli oltre 1.820 spartiti open-source dalla Libreria Spartiti.
              </p>
            </div>
          ) : (
            <>
              {/* Summary of Score Being Assigned */}
              <div className="p-3 rounded-[2px] bg-white border border-[#B3BAC4] flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[#0F172A] truncate">
                    {score.title}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap">
                    {score.measureCount} battute · {score.beatsPerBar}/{score.beatUnit}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 truncate">
                  {score.composer} · {score.sourceLabel}
                </div>
                <div className="pt-1.5 mt-1 border-t border-[#E2E8F0] flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700">
                  <span>
                    <strong>Tempo:</strong> {bpm} BPM
                  </span>
                  <span>
                    <strong>Lettura:</strong> {READING_LABELS[readingOffset]}
                  </span>
                  {transposeSemitones !== 0 && (
                    <span>
                      <strong>Trasposizione base:</strong>{' '}
                      {transposeSemitones > 0
                        ? `+${transposeSemitones}`
                        : transposeSemitones}{' '}
                      st
                    </span>
                  )}
                  <span>
                    <strong>Melodia:</strong>{' '}
                    {melodyConfig.enabled
                      ? `ON (${MELODY_LABELS[melodyConfig.instrument]})`
                      : 'OFF (solo base)'}
                  </span>
                </div>
              </div>

              {/* Optional Teacher Homework Note */}
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[#1E293B] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Nota / Compito per l&apos;allievo (opzionale)</span>
                </span>
                <input
                  type="text"
                  maxLength={180}
                  value={assignmentNote}
                  onChange={(e) => setAssignmentNote(e.target.value)}
                  placeholder="Es. Studia battute 1–16 a 105 BPM prima con Melodia ON, poi spegni la melodia..."
                  className="w-full min-h-[34px] px-2.5 rounded-[2px] bg-white border border-[#94A3B8] focus:border-[#2563EB] text-xs text-[#181C22] placeholder:text-slate-400 focus:outline-none"
                />
              </label>

              {/* Share Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white border border-[#CBD2DC] rounded-[2px] p-2.5 text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeBpm}
                    onChange={(e) => setIncludeBpm(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                  <span>Includi BPM attuale ({bpm} BPM)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeTransposition}
                    onChange={(e) => setIncludeTransposition(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                  <span>Includi chiave lettura &amp; trasposizione</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeMelodyState}
                    onChange={(e) => setIncludeMelodyState(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                  <span>Includi stato Melodia ({melodyConfig.enabled ? 'ON' : 'OFF'})</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 font-semibold whitespace-nowrap">Vista:</span>
                  <div className="flex items-center rounded-[2px] border border-[#9DA5B2] bg-[#DCE1E9] p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('notation')}
                      className={`h-5 px-2 rounded-[2px] text-[10px] font-semibold cursor-pointer ${
                        viewMode === 'notation'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#334155] hover:bg-white'
                      }`}
                    >
                      Solo Spartito
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('split')}
                      className={`h-5 px-2 rounded-[2px] text-[10px] font-semibold cursor-pointer ${
                        viewMode === 'split'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#334155] hover:bg-white'
                      }`}
                    >
                      Spartito + Accordi
                    </button>
                  </div>
                </div>
              </div>

              {/* Generated Link + 1-Click Copy */}
              <div className="flex flex-col gap-1.5">
                <span className="font-semibold text-[#1E293B] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Link diretto da inviare via WhatsApp, Email o Classroom</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={urlInputRef}
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-h-[36px] px-2.5 rounded-[2px] bg-white border border-[#94A3B8] font-mono-tabular text-[11px] text-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={`min-h-[36px] px-3.5 rounded-[2px] font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                      copied
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copiato!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copia Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 bg-[#DDE2E9] border-t border-[#B3BAC4] flex items-center justify-between text-[10px] text-slate-600">
          <span>Chi apre il link carica automaticamente questo spartito e la base pronta al Play</span>
          <button
            type="button"
            onClick={onClose}
            className="h-6 px-3 rounded-[2px] bg-white border border-[#9DA5B2] hover:bg-[#F8FAFC] text-[#181C22] font-semibold cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
