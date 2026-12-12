import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileMusic, Loader2, Search, Sparkles, X } from 'lucide-react';
import {
  BUILTIN_DEMO_SCORES,
  MidiRepoId,
  OpenEwldCatalogEntry,
  ParsedMusicXmlScore,
  fetchOpenEwldScore,
  getParsedDemoScore,
  loadOpenEwldCatalog,
} from '../audio/musicXmlLoader';
import {
  ImproVisorCatalogEntry,
  MuseTrainerCatalogEntry,
  NOTTINGHAM_CATEGORIES,
  NottinghamCatalogEntry,
  convertNottinghamAbcToScore,
  fetchImproVisorMelodyScore,
  fetchMuseTrainerScore,
  loadImproVisorCatalog,
  loadMuseTrainerCatalog,
  loadNottinghamCategory,
} from '../audio/openSourceCatalogs';
import {
  MIDI_COLLECTIONS,
  OpenSourceMidiEntry,
  fetchOpenSourceMidiScore,
  loadOpenSourceMidiCatalog,
} from '../audio/openSourceMidiCatalog';

interface OpenEwldModalProps {
  open: boolean;
  onClose: () => void;
  onSelectScore: (
    score: ParsedMusicXmlScore,
    options: { applyChordsToBacking: boolean }
  ) => void;
}

type LibraryTab =
  | 'openewld'
  | 'nottingham'
  | 'improvisor'
  | 'musetrainer'
  | 'midi'
  | 'offline';

type ImproVisorSubFilter = 'all' | 'melody' | 'transcription' | 'solo';
type MidiSubFilter = 'all' | MidiRepoId;

export const OpenEwldModal: React.FC<OpenEwldModalProps> = ({
  open,
  onClose,
  onSelectScore,
}) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>('openewld');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [applyChordsToBacking, setApplyChordsToBacking] = useState(true);
  const [loadingEntryId, setLoadingEntryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. OpenEWLD (~502 Jazz Public-Domain .mxl)
  const [ewldEntries, setEwldEntries] = useState<OpenEwldCatalogEntry[]>([]);
  const [ewldLoading, setEwldLoading] = useState(false);
  const [ewldFallback, setEwldFallback] = useState(false);
  const [ewldOnlyFeatured, setEwldOnlyFeatured] = useState(false);

  // 2. Nottingham Folk (~1,034 ABC Melodies + Chords)
  const [nottCategoryId, setNottCategoryId] = useState<string>(NOTTINGHAM_CATEGORIES[0].id);
  const [nottEntriesByCat, setNottEntriesByCat] = useState<Record<string, NottinghamCatalogEntry[]>>({});
  const [nottLoading, setNottLoading] = useState(false);

  // 3. Impro-Visor Jazz Melodies, Solos & Transcriptions (~218 .ls)
  const [ivMelodies, setIvMelodies] = useState<ImproVisorCatalogEntry[]>([]);
  const [ivLoading, setIvLoading] = useState(false);
  const [ivSubFilter, setIvSubFilter] = useState<ImproVisorSubFilter>('all');

  // 4. MuseTrainer Classical & Traditional (69 .mxl)
  const [mtEntries, setMtEntries] = useState<MuseTrainerCatalogEntry[]>([]);
  const [mtLoading, setMtLoading] = useState(false);

  // 5. Open-Source MIDI Collections (2,870+ .mid across 8 verified GitHub repos)
  const [midiEntries, setMidiEntries] = useState<OpenSourceMidiEntry[]>([]);
  const [midiLoading, setMidiLoading] = useState(false);
  const [midiSubFilter, setMidiSubFilter] = useState<MidiSubFilter>('all');
  const [guitarOnlyEasy, setGuitarOnlyEasy] = useState(false);

  // Load OpenEWLD when modal opens on default tab
  useEffect(() => {
    if (!open || activeTab !== 'openewld' || ewldEntries.length > 0) return;
    let cancelled = false;
    setEwldLoading(true);
    setError(null);
    loadOpenEwldCatalog()
      .then((res) => {
        if (!cancelled) {
          setEwldEntries(res.entries);
          setEwldFallback(res.fromFallback);
          setEwldLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore nel caricamento OpenEWLD.');
          setEwldLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, ewldEntries.length]);

  // Load active Nottingham category on demand
  useEffect(() => {
    if (!open || activeTab !== 'nottingham') return;
    if (nottEntriesByCat[nottCategoryId]) return;
    let cancelled = false;
    setNottLoading(true);
    setError(null);
    loadNottinghamCategory(nottCategoryId)
      .then((list) => {
        if (!cancelled) {
          setNottEntriesByCat((prev) => ({ ...prev, [nottCategoryId]: list }));
          setNottLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore nel caricamento Nottingham Folk.');
          setNottLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, nottCategoryId, nottEntriesByCat]);

  // Load Impro-Visor melodies/transcriptions/solos on demand
  useEffect(() => {
    if (!open || activeTab !== 'improvisor' || ivMelodies.length > 0) return;
    let cancelled = false;
    setIvLoading(true);
    setError(null);
    loadImproVisorCatalog()
      .then((res) => {
        if (!cancelled) {
          setIvMelodies(res.melodies);
          setIvLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore nel caricamento Impro-Visor.');
          setIvLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, ivMelodies.length]);

  // Load MuseTrainer classical/traditional .mxl on demand
  useEffect(() => {
    if (!open || activeTab !== 'musetrainer' || mtEntries.length > 0) return;
    let cancelled = false;
    setMtLoading(true);
    setError(null);
    loadMuseTrainerCatalog()
      .then((list) => {
        if (!cancelled) {
          setMtEntries(list);
          setMtLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore nel caricamento MuseTrainer.');
          setMtLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, mtEntries.length]);

  // Load Open-Source MIDI collections on demand
  useEffect(() => {
    if (!open || activeTab !== 'midi' || midiEntries.length > 0) return;
    let cancelled = false;
    setMidiLoading(true);
    setError(null);
    loadOpenSourceMidiCatalog()
      .then((list) => {
        if (!cancelled) {
          setMidiEntries(list);
          setMidiLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore nel caricamento raccolte MIDI.');
          setMidiLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, midiEntries.length]);

  useEffect(() => {
    setVisibleLimit(60);
    setError(null);
  }, [query, activeTab, nottCategoryId, ivSubFilter, midiSubFilter, guitarOnlyEasy, ewldOnlyFeatured]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredEwld = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = ewldEntries.filter((item) => {
      if (ewldOnlyFeatured && item.featuredRank === undefined) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.composer.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const ra = a.featuredRank;
      const rb = b.featuredRank;
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.title.localeCompare(b.title);
    });
  }, [ewldEntries, query, ewldOnlyFeatured]);

  const filteredNottingham = useMemo(() => {
    const list = nottEntriesByCat[nottCategoryId] ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.keyLabel.toLowerCase().includes(q) ||
        item.meter.includes(q)
    );
  }, [nottEntriesByCat, nottCategoryId, query]);

  const filteredImproVisor = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ivMelodies.filter((item) => {
      if (ivSubFilter !== 'all' && item.kind !== ivSubFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.artistOrFolder.toLowerCase().includes(q)
      );
    });
  }, [ivMelodies, ivSubFilter, query]);

  const filteredMuseTrainer = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mtEntries;
    return mtEntries.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.composer.toLowerCase().includes(q)
    );
  }, [mtEntries, query]);

  const filteredMidi = useMemo(() => {
    const q = query.trim().toLowerCase();
    return midiEntries.filter((item) => {
      if (midiSubFilter !== 'all' && item.repoId !== midiSubFilter) return false;
      if (midiSubFilter === 'classtab' && guitarOnlyEasy && !item.isEasy) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.composer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [midiEntries, midiSubFilter, guitarOnlyEasy, query]);

  const filteredDemos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BUILTIN_DEMO_SCORES;
    return BUILTIN_DEMO_SCORES.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.composer.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  const handlePickEwld = async (entry: OpenEwldCatalogEntry) => {
    if (loadingEntryId) return;
    setLoadingEntryId(entry.id);
    setError(null);
    try {
      const parsed = await fetchOpenEwldScore(entry);
      onSelectScore(parsed, { applyChordsToBacking });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Impossibile scaricare "${entry.title}".`
      );
    } finally {
      setLoadingEntryId(null);
    }
  };

  const handlePickNottingham = (entry: NottinghamCatalogEntry) => {
    if (loadingEntryId) return;
    setError(null);
    try {
      const parsed = convertNottinghamAbcToScore(entry);
      onSelectScore(parsed, { applyChordsToBacking });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Impossibile convertire "${entry.title}".`
      );
    }
  };

  const handlePickImproVisor = async (entry: ImproVisorCatalogEntry) => {
    if (loadingEntryId) return;
    setLoadingEntryId(entry.id);
    setError(null);
    try {
      const parsed = await fetchImproVisorMelodyScore(entry);
      onSelectScore(parsed, { applyChordsToBacking });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Impossibile aprire "${entry.title}".`
      );
    } finally {
      setLoadingEntryId(null);
    }
  };

  const handlePickMuseTrainer = async (entry: MuseTrainerCatalogEntry) => {
    if (loadingEntryId) return;
    setLoadingEntryId(entry.id);
    setError(null);
    try {
      const parsed = await fetchMuseTrainerScore(entry);
      onSelectScore(parsed, { applyChordsToBacking: applyChordsToBacking && parsed.hasChords });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Impossibile scaricare "${entry.title}".`
      );
    } finally {
      setLoadingEntryId(null);
    }
  };

  const handlePickMidi = async (entry: OpenSourceMidiEntry) => {
    if (loadingEntryId) return;
    setLoadingEntryId(entry.id);
    setError(null);
    try {
      const parsed = await fetchOpenSourceMidiScore(entry);
      onSelectScore(parsed, { applyChordsToBacking: applyChordsToBacking && parsed.hasChords });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Impossibile scaricare "${entry.title}".`
      );
    } finally {
      setLoadingEntryId(null);
    }
  };

  const searchPlaceholder =
    activeTab === 'openewld'
      ? 'Cerca standard OpenEWLD o compositore (es. Sweet Georgia Brown, Fats Waller, Gershwin)...'
      : activeTab === 'nottingham'
        ? 'Cerca brano Folk / Valzer / Jig / Reel o tonalità (es. Waltz, G, Dm)...'
        : activeTab === 'improvisor'
          ? 'Cerca trascrizione o assolo Jazz (es. Bill Evans, Art Farmer, Giant Steps, Agua de Beber)...'
          : activeTab === 'musetrainer'
            ? 'Cerca spartito classico o tradizionale (es. Bella Ciao, Bach, Chopin, Satie, Canon in D)...'
            : activeTab === 'midi'
              ? 'Cerca MIDI Chitarra, Pop, Rock o Classica (es. Tarrega, Asturias, Bohemian Rhapsody, Radiohead, Joplin, Bach)...'
              : 'Cerca demo offline...';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Spartiti Open-Source"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#E8ECF1] border border-[#6C7482] rounded-sm shadow-2xl flex flex-col overflow-hidden text-[#181C22]">
        {/* Classic Band-in-a-Box Royal Blue Title Bar */}
        <div className="px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <FileMusic className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <h2 className="font-display text-sm font-bold tracking-wide truncate">
              Libreria Spartiti Open-Source (4.690+ Melodie · Jazz, Chitarra, Pop/Rock, Folk &amp; Classica)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi catalogo spartiti"
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Tabs + Search Toolbar */}
        <div className="p-3 border-b border-[#B3BAC4] bg-[#EFF2F6] flex flex-col gap-2.5">
          {/* Primary Library Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                {
                  id: 'openewld',
                  label: `OpenEWLD Jazz (${ewldEntries.length || '502'})`,
                },
                {
                  id: 'nottingham',
                  label: 'Nottingham Folk (1.034)',
                },
                {
                  id: 'improvisor',
                  label: `Impro-Visor Assoli (${ivMelodies.length || '218'})`,
                },
                {
                  id: 'musetrainer',
                  label: `Classica & Trad. (${mtEntries.length || '69'})`,
                },
                {
                  id: 'midi',
                  label: `MIDI Open-Source (${midiEntries.length || '2.870+'})`,
                },
                {
                  id: 'offline',
                  label: `Demo (${BUILTIN_DEMO_SCORES.length})`,
                },
              ] as Array<{ id: LibraryTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[30px] px-2.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                    : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full min-h-[36px] pl-9 pr-3 rounded-sm bg-white border border-[#94A3B8] focus:border-[#2563EB] text-xs sm:text-sm text-[#181C22] placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {/* Contextual Sub-filters + Chord Sync Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 max-w-full">
              {activeTab === 'openewld' && (
                <>
                  <button
                    type="button"
                    onClick={() => setEwldOnlyFeatured(false)}
                    className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                      !ewldOnlyFeatured
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    Tutti gli standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setEwldOnlyFeatured(true)}
                    className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                      ewldOnlyFeatured
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    Classici Swing consigliati
                  </button>
                </>
              )}

              {activeTab === 'nottingham' &&
                NOTTINGHAM_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNottCategoryId(cat.id)}
                    className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      nottCategoryId === cat.id
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}

              {activeTab === 'improvisor' &&
                (
                  [
                    { id: 'all', label: 'Tutti (218)' },
                    { id: 'transcription', label: 'Trascrizioni Famose (77)' },
                    { id: 'solo', label: 'Assoli Jazz (131)' },
                    { id: 'melody', label: 'Temi / Melodie (10)' },
                  ] as Array<{ id: ImproVisorSubFilter; label: string }>
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setIvSubFilter(sub.id)}
                    className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      ivSubFilter === sub.id
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}

              {activeTab === 'musetrainer' && (
                <span className="text-[11px] text-slate-600 font-medium">
                  Spartiti pianistici &amp; melodici di Pubblico Dominio (MusicXML .mxl)
                </span>
              )}

              {activeTab === 'midi' && (
                <>
                  <button
                    type="button"
                    onClick={() => setMidiSubFilter('all')}
                    className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      midiSubFilter === 'all'
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    Tutte ({midiEntries.length || '2.870+'})
                  </button>
                  {MIDI_COLLECTIONS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setMidiSubFilter(col.id)}
                      title={col.description}
                      className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                        midiSubFilter === col.id
                          ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                          : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                      }`}
                    >
                      {col.label} ({midiEntries.filter((e) => e.repoId === col.id).length || col.approxCount})
                    </button>
                  ))}
                  {midiSubFilter === 'classtab' && (
                    <button
                      type="button"
                      onClick={() => setGuitarOnlyEasy((v) => !v)}
                      title="Mostra solo i brani di chitarra contrassegnati come facili su Classtab"
                      className={`min-h-[26px] px-2 rounded-sm text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                        guitarOnlyEasy
                          ? 'bg-[#15803D] border-[#166534] text-white'
                          : 'bg-white border-[#B3BAC4] text-[#15803D] hover:bg-[#DCFCE7]'
                      }`}
                    >
                      ★ Solo facili
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Chord Sync Toggle */}
            <div
              role="group"
              aria-label="Sincronizzazione accordi alla base"
              className="flex items-center gap-0.5 bg-[#DDE2E9] border border-[#9DA5B2] rounded-sm p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setApplyChordsToBacking(true)}
                className={`min-h-[26px] px-2.5 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  applyChordsToBacking
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                Sincronizza accordi base
              </button>
              <button
                type="button"
                onClick={() => setApplyChordsToBacking(false)}
                className={`min-h-[26px] px-2.5 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  !applyChordsToBacking
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                Solo spartito
              </button>
            </div>
          </div>

          {activeTab === 'openewld' && ewldFallback && (
            <div className="text-[11px] text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] rounded-[2px] px-2.5 py-1">
              Mostrata la selezione rapida Jazz di OpenEWLD (limite temporaneo GitHub API o rete offline). Tutti gli spartiti si scaricano comunque via CDN.
            </div>
          )}

          {error && (
            <div className="text-[11px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FCA5A5] rounded-[2px] px-2.5 py-1 font-medium">
              {error}
            </div>
          )}
        </div>

        {/* Tabular Score Catalog */}
        <div className="flex-1 overflow-y-auto bg-white">
          {/* TAB 1: OPENEWLD */}
          {activeTab === 'openewld' &&
            (ewldLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Caricamento catalogo open-source OpenEWLD da GitHub...</span>
              </div>
            ) : filteredEwld.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessuno spartito trovato per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                    <tr>
                      <th className="py-1.5 px-3 font-semibold">Titolo Spartito</th>
                      <th className="py-1.5 px-3 font-semibold">Compositore / Autori</th>
                      <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEwld.slice(0, visibleLimit).map((entry, idx) => {
                      const isBusy = loadingEntryId === entry.id;
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => void handlePickEwld(entry)}
                          className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                            isBusy
                              ? 'bg-[#DBEAFE]'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-[#DBEAFE]'
                                : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                          }`}
                        >
                          <td className="py-2 px-3 font-display font-bold text-[#0F172A] flex items-center gap-1.5">
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                            ) : entry.featuredRank !== undefined ? (
                              <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{entry.title}</span>
                          </td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[260px]">
                            {entry.composer}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#1D4ED8] whitespace-nowrap">
                            {isBusy ? 'Download...' : 'Melodia + Accordi (.mxl)'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredEwld.length > visibleLimit && (
                  <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + 80)}
                      className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      Mostra altri ({filteredEwld.length - visibleLimit} spartiti rimanenti)
                    </button>
                  </div>
                )}
              </>
            ))}

          {/* TAB 2: NOTTINGHAM FOLK (ABC -> MusicXML + Accordi) */}
          {activeTab === 'nottingham' &&
            (nottLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Download raccolta Nottingham Folk Music Database (Pubblico Dominio)...</span>
              </div>
            ) : filteredNottingham.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessun brano trovato in questa categoria per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                    <tr>
                      <th className="py-1.5 px-3 font-semibold">Titolo Brano Folk</th>
                      <th className="py-1.5 px-3 font-semibold">Metro</th>
                      <th className="py-1.5 px-3 font-semibold">Tonalità</th>
                      <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNottingham.slice(0, visibleLimit).map((entry, idx) => (
                      <tr
                        key={entry.id}
                        onClick={() => handlePickNottingham(entry)}
                        className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                          idx % 2 === 0
                            ? 'bg-white hover:bg-[#DBEAFE]'
                            : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                        }`}
                      >
                        <td className="py-2 px-3 font-display font-bold text-[#0F172A]">
                          {entry.title}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {entry.meter}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular font-bold text-[#1D4ED8] whitespace-nowrap">
                          {entry.keyLabel}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#15803D] whitespace-nowrap">
                          Melodia + Accordi (ABC)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredNottingham.length > visibleLimit && (
                  <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + 80)}
                      className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      Mostra altri ({filteredNottingham.length - visibleLimit} brani rimanenti)
                    </button>
                  </div>
                )}
              </>
            ))}

          {/* TAB 3: IMPRO-VISOR JAZZ MELODIES / TRANSCRIPTIONS / SOLOS */}
          {activeTab === 'improvisor' &&
            (ivLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Caricamento trascrizioni e assoli Jazz da Impro-Visor (GitHub)...</span>
              </div>
            ) : filteredImproVisor.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessuna trascrizione o assolo trovato per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                    <tr>
                      <th className="py-1.5 px-3 font-semibold">Titolo Brano / Assolo</th>
                      <th className="py-1.5 px-3 font-semibold">Categoria / Musicista</th>
                      <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredImproVisor.slice(0, visibleLimit).map((entry, idx) => {
                      const isBusy = loadingEntryId === entry.id;
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => void handlePickImproVisor(entry)}
                          className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                            isBusy
                              ? 'bg-[#DBEAFE]'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-[#DBEAFE]'
                                : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                          }`}
                        >
                          <td className="py-2 px-3 font-display font-bold text-[#0F172A] flex items-center gap-1.5">
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                            ) : entry.kind === 'transcription' ? (
                              <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                            ) : (
                              <FileMusic className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                            )}
                            <span>{entry.title}</span>
                          </td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[260px]">
                            {entry.artistOrFolder}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#15803D] whitespace-nowrap">
                            {isBusy ? 'Conversione...' : 'Melodia + Accordi (.ls)'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredImproVisor.length > visibleLimit && (
                  <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + 80)}
                      className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      Mostra altri ({filteredImproVisor.length - visibleLimit} spartiti rimanenti)
                    </button>
                  </div>
                )}
              </>
            ))}

          {/* TAB 4: MUSETRAINER CLASSICAL & TRADITIONAL (.mxl) */}
          {activeTab === 'musetrainer' &&
            (mtLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Caricamento libreria Pubblico Dominio MuseTrainer da GitHub...</span>
              </div>
            ) : filteredMuseTrainer.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessuno spartito trovato per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                  <tr>
                    <th className="py-1.5 px-3 font-semibold">Titolo Spartito</th>
                    <th className="py-1.5 px-3 font-semibold">Autore / Arrangiamento</th>
                    <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMuseTrainer.slice(0, visibleLimit).map((entry, idx) => {
                    const isBusy = loadingEntryId === entry.id;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => void handlePickMuseTrainer(entry)}
                        className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                          isBusy
                            ? 'bg-[#DBEAFE]'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-[#DBEAFE]'
                              : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                        }`}
                      >
                        <td className="py-2 px-3 font-display font-bold text-[#0F172A] flex items-center gap-1.5">
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                          ) : (
                            <FileMusic className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                          )}
                          <span>{entry.title}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-600 truncate max-w-[260px]">
                          {entry.composer}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#1D4ED8] whitespace-nowrap">
                          {isBusy ? 'Download...' : 'MusicXML .mxl'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}

          {/* TAB 5: OPEN-SOURCE MIDI COLLECTIONS */}
          {activeTab === 'midi' &&
            (midiLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                <span>Indicizzazione raccolte MIDI (Chitarra Classtab, Pop/Rock, Piano, Classica, Chopin, Bach, Joplin)...</span>
              </div>
            ) : filteredMidi.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Nessun file MIDI trovato per &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                    <tr>
                      <th className="py-1.5 px-3 font-semibold">Titolo Brano MIDI</th>
                      <th className="py-1.5 px-3 font-semibold">Autore / Artista</th>
                      <th className="py-1.5 px-3 font-semibold">Raccolta / Livello</th>
                      <th className="py-1.5 px-3 font-semibold text-right">Formato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMidi.slice(0, visibleLimit).map((entry, idx) => {
                      const isBusy = loadingEntryId === entry.id;
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => void handlePickMidi(entry)}
                          className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                            isBusy
                              ? 'bg-[#DBEAFE]'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-[#DBEAFE]'
                                : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                          }`}
                        >
                          <td className="py-2 px-3 font-display font-bold text-[#0F172A] flex items-center gap-1.5">
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                            ) : entry.isEasy ? (
                              <Sparkles className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                            ) : (
                              <FileMusic className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            )}
                            <span>{entry.title}</span>
                          </td>
                          <td className="py-2 px-3 text-slate-700 font-medium truncate max-w-[200px]">
                            {entry.composer}
                          </td>
                          <td className="py-2 px-3 text-slate-500 truncate max-w-[220px]">
                            {entry.category}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-[11px] text-[#15803D] whitespace-nowrap">
                            {isBusy ? 'Analisi MIDI...' : 'Standard MIDI (.mid)'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredMidi.length > visibleLimit && (
                  <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + 80)}
                      className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      Mostra altri ({filteredMidi.length - visibleLimit} file MIDI rimanenti)
                    </button>
                  </div>
                )}
              </>
            ))}

          {/* TAB 6: OFFLINE DEMOS */}
          {activeTab === 'offline' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#DDE2E9] border-b border-[#9CA3AF] text-[11px] text-[#334155]">
                <tr>
                  <th className="py-1.5 px-3 font-semibold">Titolo Demo Offline</th>
                  <th className="py-1.5 px-3 font-semibold">Descrizione</th>
                  <th className="py-1.5 px-3 font-semibold">Tono / BPM</th>
                </tr>
              </thead>
              <tbody>
                {filteredDemos.map((demo, idx) => (
                  <tr
                    key={demo.id}
                    onClick={() => {
                      const parsed = getParsedDemoScore(demo.id);
                      onSelectScore(parsed, { applyChordsToBacking });
                      onClose();
                    }}
                    className={`border-b border-[#E2E8F0] cursor-pointer transition-colors ${
                      idx % 2 === 0
                        ? 'bg-white hover:bg-[#DBEAFE]'
                        : 'bg-[#F8FAFC] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-display font-bold text-[#0F172A]">
                      {demo.title}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{demo.subtitle}</td>
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#1D4ED8] whitespace-nowrap">
                      {demo.keyLabel} · {demo.bpm} BPM
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Quiet Attribution Footer */}
        <div className="px-3.5 py-1.5 bg-[#DDE2E9] border-t border-[#B3BAC4] flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
          <span>
            Fonti open-source: <strong className="text-[#181C22]">OpenEWLD</strong> ·{' '}
            <strong className="text-[#181C22]">Nottingham</strong> ·{' '}
            <strong className="text-[#181C22]">Impro-Visor</strong> ·{' '}
            <strong className="text-[#181C22]">MuseTrainer</strong> ·{' '}
            <strong className="text-[#181C22]">Classtab Chitarra / Pop &amp; Rock / Pianooo / Classica MIDI</strong>
          </span>
          <span>
            Puoi anche importare file .xml, .musicxml, .mxl o .mid locali dal pannello Spartito
          </span>
        </div>
      </div>
    </div>
  );
};
