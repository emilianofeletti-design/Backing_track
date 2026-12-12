import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileMusic, Loader2, Search, X } from 'lucide-react';
import {
  RawJazzStandard,
  StandardCategoryFilter,
  categorizeStandard,
  convertStandardToBackingPreset,
  loadOpenRealBook,
} from '../audio/openRealBook';
import {
  OpenEwldCatalogEntry,
  buildOpenEwldTitleIndex,
  findMatchingOpenEwldEntry,
  loadOpenEwldCatalog,
} from '../audio/musicXmlLoader';
import {
  ImproVisorCatalogEntry,
  fetchImproVisorBackingPreset,
  loadImproVisorCatalog,
} from '../audio/openSourceCatalogs';
import { BackingPreset } from '../types/audio';

interface RealBookModalProps {
  open: boolean;
  onClose: () => void;
  onSelectStandard: (
    preset: BackingPreset,
    meter: { beatsPerBar: number; beatUnit: 4 | 8 },
    options: {
      keepCurrentStyle: boolean;
      matchedEwldEntry?: OpenEwldCatalogEntry;
      openNotation?: boolean;
    }
  ) => void;
}

type SongSourceTab = 'realbook' | 'imaginary';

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
  const [sourceTab, setSourceTab] = useState<SongSourceTab>('realbook');
  const [standards, setStandards] = useState<RawJazzStandard[]>([]);
  const [imaginaryEntries, setImaginaryEntries] = useState<ImproVisorCatalogEntry[]>([]);
  const [ewldEntries, setEwldEntries] = useState<OpenEwldCatalogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingImaginary, setLoadingImaginary] = useState(false);
  const [loadingSongId, setLoadingSongId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<StandardCategoryFilter>('all');
  const [onlyWithScore, setOnlyWithScore] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [keepCurrentStyle, setKeepCurrentStyle] = useState(true);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    if (ewldEntries.length === 0) {
      loadOpenEwldCatalog()
        .then((res) => {
          if (!cancelled) setEwldEntries(res.entries);
        })
        .catch(() => {
          // Non-fatal: chord standards still work even if OpenEWLD index fails
        });
    }

    if (sourceTab === 'realbook' && standards.length === 0) {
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
    }

    if (sourceTab === 'imaginary' && imaginaryEntries.length === 0) {
      setLoadingImaginary(true);
      setError(null);
      loadImproVisorCatalog()
        .then((res) => {
          if (!cancelled) {
            setImaginaryEntries(res.imaginary);
            setLoadingImaginary(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(
              err instanceof Error
                ? err.message
                : 'Errore di rete nel caricamento Imaginary Book.'
            );
            setLoadingImaginary(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [open, sourceTab, standards.length, imaginaryEntries.length, ewldEntries.length]);

  useEffect(() => {
    setVisibleLimit(60);
  }, [query, category, onlyWithScore, sourceTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const ewldTitleIndex = useMemo(
    () => buildOpenEwldTitleIndex(ewldEntries),
    [ewldEntries]
  );

  const matchedRealBookCount = useMemo(() => {
    if (standards.length === 0 || ewldTitleIndex.size === 0) return 0;
    let count = 0;
    for (const s of standards) {
      if (findMatchingOpenEwldEntry(s.Title, ewldTitleIndex)) count += 1;
    }
    return count;
  }, [standards, ewldTitleIndex]);

  const matchedImaginaryCount = useMemo(() => {
    if (imaginaryEntries.length === 0 || ewldTitleIndex.size === 0) return 0;
    let count = 0;
    for (const s of imaginaryEntries) {
      if (findMatchingOpenEwldEntry(s.title, ewldTitleIndex)) count += 1;
    }
    return count;
  }, [imaginaryEntries, ewldTitleIndex]);

  const filteredRealBook = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = standards.filter((s) => {
      if (category !== 'all' && categorizeStandard(s) !== category) return false;
      if (onlyWithScore && !findMatchingOpenEwldEntry(s.Title, ewldTitleIndex)) {
        return false;
      }
      if (!q) return true;
      return (
        s.Title.toLowerCase().includes(q) ||
        (s.Composer || '').toLowerCase().includes(q) ||
        (s.Rhythm || '').toLowerCase().includes(q) ||
        (s.Key || '').toLowerCase().includes(q)
      );
    });

    if (!q && category === 'all') {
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
  }, [standards, query, category, onlyWithScore, ewldTitleIndex]);

  const filteredImaginary = useMemo(() => {
    const q = query.trim().toLowerCase();
    return imaginaryEntries.filter((entry) => {
      if (onlyWithScore && !findMatchingOpenEwldEntry(entry.title, ewldTitleIndex)) {
        return false;
      }
      if (!q) return true;
      return entry.title.toLowerCase().includes(q);
    });
  }, [imaginaryEntries, query, onlyWithScore, ewldTitleIndex]);

  if (!open) return null;

  const handleSelectImaginaryEntry = async (entry: ImproVisorCatalogEntry) => {
    if (loadingSongId) return;
    setLoadingSongId(entry.id);
    setError(null);
    try {
      const converted = await fetchImproVisorBackingPreset(entry);
      const matchedEwld = findMatchingOpenEwldEntry(entry.title, ewldTitleIndex);
      onSelectStandard(
        converted.preset,
        {
          beatsPerBar: converted.beatsPerBar,
          beatUnit: converted.beatUnit,
        },
        {
          keepCurrentStyle,
          matchedEwldEntry: matchedEwld,
          openNotation: onlyWithScore && Boolean(matchedEwld),
        }
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Impossibile scaricare "${entry.title}" da Imaginary Book.`
      );
    } finally {
      setLoadingSongId(null);
    }
  };

  const activeScoreMatchCount =
    sourceTab === 'realbook' ? matchedRealBookCount : matchedImaginaryCount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Open-Source SongPicker da GitHub"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#E8ECF1] border border-[#6C7482] rounded-sm shadow-2xl flex flex-col overflow-hidden text-[#181C22]">
        {/* Classic Band-in-a-Box Blue Title Bar */}
        <div className="px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <h2 className="font-display text-sm font-bold tracking-wide truncate">
              SongPicker Open-Source —{' '}
              {sourceTab === 'realbook'
                ? `Open Real Book (${standards.length || '1.382'} Standard)`
                : `Impro-Visor Imaginary Book (${imaginaryEntries.length || '2.614'} Brani)`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria standard"
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Switcher + Search & Filter Toolbar */}
        <div className="p-3 border-b border-[#B3BAC4] bg-[#EFF2F6] flex flex-col gap-2.5">
          {/* Open-Source Songbook Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSourceTab('realbook')}
                className={`min-h-[30px] px-3 rounded-sm text-xs font-bold border transition-colors cursor-pointer ${
                  sourceTab === 'realbook'
                    ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                    : 'bg-white border-[#9DA5B2] text-[#334155] hover:bg-[#DBEAFE]'
                }`}
              >
                Open Real Book ({standards.length || '1.382'})
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('imaginary')}
                className={`min-h-[30px] px-3 rounded-sm text-xs font-bold border transition-colors cursor-pointer ${
                  sourceTab === 'imaginary'
                    ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                    : 'bg-white border-[#9DA5B2] text-[#334155] hover:bg-[#DBEAFE]'
                }`}
              >
                Imaginary Book — Jazz, Blues, Soul &amp; Pop ({imaginaryEntries.length || '2.614'})
              </button>
            </div>

            {/* Song vs Style Independence Toggle */}
            <div
              role="group"
              aria-label="Comportamento stile al caricamento del brano"
              className="flex items-center gap-0.5 bg-[#DDE2E9] border border-[#9DA5B2] rounded-sm p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setKeepCurrentStyle(true)}
                className={`min-h-[26px] px-2.5 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  keepCurrentStyle
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                Mantieni stile attuale
              </button>
              <button
                type="button"
                onClick={() => setKeepCurrentStyle(false)}
                className={`min-h-[26px] px-2.5 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  !keepCurrentStyle
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                Adatta stile suggerito
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                sourceTab === 'realbook'
                  ? 'Cerca titolo, autore, stile o tonalità (es. Autumn Leaves, Bossa, Miles Davis)...'
                  : "Cerca tra 2.614 brani Imaginary Book (es. Ain't No Sunshine, 12-Bar Blues, Giant Steps, Beatles)..."
              }
              className="w-full min-h-[36px] pl-9 pr-3 rounded-sm bg-white border border-[#94A3B8] focus:border-[#2563EB] text-xs sm:text-sm text-[#181C22] placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {sourceTab === 'realbook' &&
              CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[30px] px-2.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}

            <button
              type="button"
              onClick={() => setOnlyWithScore((v) => !v)}
              title="Mostra solo i brani che hanno anche lo spartito melodia MusicXML disponibile"
              className={`min-h-[30px] px-2.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors flex items-center gap-1.5 cursor-pointer ${
                onlyWithScore
                  ? 'bg-[#15803D] border-[#166534] text-white'
                  : 'bg-white border-[#86EFAC] text-[#15803D] hover:bg-[#DCFCE7]'
              }`}
            >
              <FileMusic className="w-3.5 h-3.5" />
              <span>
                Solo con Spartito
                {activeScoreMatchCount > 0 ? ` (${activeScoreMatchCount})` : ''}
              </span>
            </button>
          </div>

          {error && (
            <div className="text-[11px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FCA5A5] rounded-[2px] px-2.5 py-1 font-medium">
              {error}
            </div>
          )}
        </div>

        {/* Tabular Band-in-a-Box SongPicker List */}
        <div className="flex-1 overflow-y-auto bg-white">
          {sourceTab === 'realbook' ? (
            loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Caricamento catalogo open-source da GitHub...</span>
              </div>
            ) : filteredRealBook.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessun brano trovato per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                    <tr>
                      <th className="py-1.5 px-3 font-semibold">Titolo Brano</th>
                      <th className="py-1.5 px-3 font-semibold hidden sm:table-cell">Autore</th>
                      <th className="py-1.5 px-3 font-semibold">Stile / Metro</th>
                      <th className="py-1.5 px-3 font-semibold">Tono</th>
                      <th className="py-1.5 px-3 font-semibold">Spartito</th>
                      <th className="py-1.5 px-3 font-semibold hidden lg:table-cell">Prime Battute</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRealBook.slice(0, visibleLimit).map((song, idx) => {
                      const preview = (song.Sections[0]?.MainSegment?.Chords || '')
                        .split('|')
                        .slice(0, 4)
                        .join(' | ');
                      const matchedEwld = findMatchingOpenEwldEntry(
                        song.Title,
                        ewldTitleIndex
                      );

                      return (
                        <tr
                          key={`${song.Title}-${idx}`}
                          onClick={() => {
                            const converted = convertStandardToBackingPreset(song);
                            onSelectStandard(
                              converted.preset,
                              {
                                beatsPerBar: converted.beatsPerBar,
                                beatUnit: converted.beatUnit,
                              },
                              {
                                keepCurrentStyle,
                                matchedEwldEntry: matchedEwld,
                                openNotation: onlyWithScore && Boolean(matchedEwld),
                              }
                            );
                            onClose();
                          }}
                          className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                            idx % 2 === 0
                              ? 'bg-white hover:bg-[#DBEAFE]'
                              : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                          }`}
                        >
                          <td className="py-2 px-3 font-display font-bold text-[#0F172A]">
                            {song.Title}
                          </td>
                          <td className="py-2 px-3 text-slate-600 hidden sm:table-cell truncate max-w-[160px]">
                            {song.Composer || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                            {song.Rhythm || 'Swing'} ·{' '}
                            <span className="font-mono-tabular font-semibold">
                              {song.TimeSignature || '4/4'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono-tabular font-bold text-[#1D4ED8] whitespace-nowrap">
                            {song.Key || 'C'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {matchedEwld ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                                <FileMusic className="w-3.5 h-3.5 shrink-0" />
                                <span>Melodia XML</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono-tabular text-[11px] text-slate-500 hidden lg:table-cell truncate max-w-[200px]">
                            {preview}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {filteredRealBook.length > visibleLimit && (
                  <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + 80)}
                      className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      Mostra altri ({filteredRealBook.length - visibleLimit} brani rimanenti)
                    </button>
                  </div>
                )}
              </>
            )
          ) : loadingImaginary ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
              <span>Caricamento catalogo Imaginary Book (2.614 brani Impro-Visor)...</span>
            </div>
          ) : filteredImaginary.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nessun brano Imaginary Book trovato per &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <>
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                  <tr>
                    <th className="py-1.5 px-3 font-semibold">Titolo Brano (Imaginary Book)</th>
                    <th className="py-1.5 px-3 font-semibold">Spartito</th>
                    <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredImaginary.slice(0, visibleLimit).map((entry, idx) => {
                    const isBusy = loadingSongId === entry.id;
                    const matchedEwld = findMatchingOpenEwldEntry(
                      entry.title,
                      ewldTitleIndex
                    );
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => void handleSelectImaginaryEntry(entry)}
                        className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                          isBusy
                            ? 'bg-[#DBEAFE]'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-[#DBEAFE]'
                              : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                        }`}
                      >
                        <td className="py-2 px-3 font-display font-bold text-[#0F172A] flex items-center gap-1.5">
                          {isBusy && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                          )}
                          <span>{entry.title}</span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {matchedEwld ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                              <FileMusic className="w-3.5 h-3.5 shrink-0" />
                              <span>Melodia XML</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">Solo accordi</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#1D4ED8] whitespace-nowrap">
                          {isBusy ? 'Caricamento...' : 'Impro-Visor .ls'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredImaginary.length > visibleLimit && (
                <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + 80)}
                    className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                  >
                    Mostra altri ({filteredImaginary.length - visibleLimit} brani rimanenti)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Quiet Attribution Footer */}
        <div className="px-3.5 py-1.5 bg-[#DDE2E9] border-t border-[#B3BAC4] flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
          <span>
            Cataloghi accordi open-source: <strong className="text-[#181C22]">Open Real Book</strong> (1.382) ·{' '}
            <strong className="text-[#181C22]">Impro-Visor Imaginary Book</strong> (2.614)
          </span>
          <span>
            Per altri 1.800+ spartiti con melodia completa apri la libreria &ldquo;Spartiti&rdquo;
          </span>
        </div>
      </div>
    </div>
  );
};
