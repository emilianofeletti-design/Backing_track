import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Loader2, Search, X } from 'lucide-react';
import {
  RawJazzStandard,
  StandardCategoryFilter,
  categorizeStandard,
  convertStandardToBackingPreset,
  loadOpenRealBook,
} from '../audio/openRealBook';
import { BackingPreset } from '../types/audio';

interface RealBookModalProps {
  open: boolean;
  onClose: () => void;
  onSelectStandard: (
    preset: BackingPreset,
    meter: { beatsPerBar: number; beatUnit: 4 | 8 },
    options: { keepCurrentStyle: boolean }
  ) => void;
}

const CATEGORIES: Array<{ id: StandardCategoryFilter; label: string }> = [
  { id: 'all', label: 'Tutti' },
  { id: 'swing', label: 'Swing' },
  { id: 'bossa_latin', label: 'Bossa & Latin' },
  { id: 'ballad', label: 'Ballad' },
  { id: 'waltz', label: 'Valzer 3/4' },
  { id: 'funk_rock', label: 'Funk & Pop' },
];

const FEATURED_TITLES = [
  'Autumn Leaves',
  'Blue Bossa',
  'All The Things You Are',
  'Fly Me To The Moon',
  'So What',
  'Take The A Train',
  'Summertime',
  'Misty',
  'Blue Monk',
  'Cantaloupe Island',
  'Black Orpheus',
  'Satin Doll',
];

export const RealBookModal: React.FC<RealBookModalProps> = ({
  open,
  onClose,
  onSelectStandard,
}) => {
  const [standards, setStandards] = useState<RawJazzStandard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<StandardCategoryFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [keepCurrentStyle, setKeepCurrentStyle] = useState(true);

  useEffect(() => {
    if (!open || standards.length > 0) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadOpenRealBook()
      .then((list) => {
        if (!cancelled) {
          setStandards(list);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Errore di rete nel caricamento da GitHub.'
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, standards.length]);

  useEffect(() => {
    setVisibleLimit(60);
  }, [query, category]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = standards.filter((s) => {
      if (category !== 'all' && categorizeStandard(s) !== category) return false;
      if (!q) return true;
      return (
        s.Title.toLowerCase().includes(q) ||
        (s.Composer || '').toLowerCase().includes(q) ||
        (s.Rhythm || '').toLowerCase().includes(q) ||
        (s.Key || '').toLowerCase().includes(q)
      );
    });

    if (!q && category === 'all') {
      // Float iconic practice standards to the top when browsing unfiltered
      const featuredSet = new Map(
        FEATURED_TITLES.map((t, i) => [t.toLowerCase(), i])
      );
      return [...list].sort((a, b) => {
        const fa = featuredSet.get(a.Title.toLowerCase());
        const fb = featuredSet.get(b.Title.toLowerCase());
        if (fa !== undefined && fb !== undefined) return fa - fb;
        if (fa !== undefined) return -1;
        if (fb !== undefined) return 1;
        return a.Title.localeCompare(b.Title);
      });
    }

    return list;
  }, [standards, query, category]);

  if (!open) return null;

  const displayed = filtered.slice(0, visibleLimit);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Open-Source Jazz Standards da GitHub"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[86vh] bg-[#0F1218] border border-white/12 rounded-xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#00F0FF] shrink-0" />
              <span className="truncate">Open Real Book (GitHub)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {standards.length > 0
                ? `${standards.length} brani gratuiti da mikeoliphant/JazzStandards pronti da suonare.`
                : 'Progressioni open-source da GitHub pronte da caricare sul foglio accordi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria standard"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md border border-white/10 bg-[#151922] text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-4 border-b border-white/8 flex flex-col gap-3 bg-[#08090C]/60">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca titolo, autore, stile o tonalità (es. Autumn Leaves, Bossa, Miles Davis)..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg bg-[#151922] border border-white/12 focus:border-[#00F0FF] text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[34px] px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#00F0FF]'
                      : 'bg-[#151922] border-white/8 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Song vs Style Independence Toggle */}
            <div
              role="group"
              aria-label="Comportamento stile al caricamento del brano"
              className="flex items-center gap-1 bg-[#151922] border border-white/10 rounded-md p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setKeepCurrentStyle(true)}
                className={`min-h-[30px] px-2.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  keepCurrentStyle
                    ? 'bg-[#00F0FF]/18 text-[#00F0FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Mantieni stile attuale
              </button>
              <button
                type="button"
                onClick={() => setKeepCurrentStyle(false)}
                className={`min-h-[30px] px-2.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  !keepCurrentStyle
                    ? 'bg-[#00F0FF]/18 text-[#00F0FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Adatta stile suggerito
              </button>
            </div>
          </div>
        </div>

        {/* Song List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-[#00F0FF]" />
              <span>Caricamento catalogo open-source da GitHub...</span>
            </div>
          ) : error ? (
            <div className="py-10 text-center flex flex-col items-center gap-3">
              <p className="text-sm text-[#FF2A6D]">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setStandards([]);
                  setError(null);
                  setLoading(true);
                  loadOpenRealBook()
                    .then((list) => {
                      setStandards(list);
                      setLoading(false);
                    })
                    .catch((e) => {
                      setError(e instanceof Error ? e.message : 'Errore di rete');
                      setLoading(false);
                    });
                }}
                className="min-h-[40px] px-4 rounded-md bg-[#151922] border border-white/15 text-xs font-medium text-white hover:border-[#00F0FF] cursor-pointer"
              >
                Riprova
              </button>
            </div>
          ) : displayed.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Nessun brano trovato per &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {displayed.map((song, idx) => {
                const preview = (song.Sections[0]?.MainSegment?.Chords || '')
                  .split('|')
                  .slice(0, 4)
                  .join(' | ');

                return (
                  <button
                    key={`${song.Title}-${idx}`}
                    type="button"
                    onClick={() => {
                      const converted = convertStandardToBackingPreset(song);
                      onSelectStandard(
                        converted.preset,
                        {
                          beatsPerBar: converted.beatsPerBar,
                          beatUnit: converted.beatUnit,
                        },
                        { keepCurrentStyle }
                      );
                      onClose();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-white/8 bg-[#08090C]/70 hover:bg-[#151922] hover:border-[#00F0FF]/50 text-left transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-display font-semibold text-white truncate">
                        {song.Title}
                      </div>
                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        {song.Composer && <span>{song.Composer}</span>}
                        {song.Composer && <span aria-hidden="true">·</span>}
                        <span>{song.Rhythm || 'Swing'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-slate-300">
                          {song.TimeSignature || '4/4'}
                        </span>
                        {song.Key && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-[#00F0FF]">
                              {song.Key}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {preview && (
                      <div className="text-[11px] font-mono-tabular text-slate-500 sm:text-right truncate max-w-full sm:max-w-[240px]">
                        {preview}
                      </div>
                    )}
                  </button>
                );
              })}

              {filtered.length > visibleLimit && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((v) => v + 80)}
                  className="mt-2 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Mostra altri ({filtered.length - visibleLimit} rimanenti)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
