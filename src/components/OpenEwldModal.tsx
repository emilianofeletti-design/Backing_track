import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileMusic, Loader2, Search, Sparkles, X } from 'lucide-react';
import {
  BUILTIN_DEMO_SCORES,
  OpenEwldCatalogEntry,
  ParsedMusicXmlScore,
  fetchOpenEwldScore,
  getParsedDemoScore,
  loadOpenEwldCatalog,
} from '../audio/musicXmlLoader';

interface OpenEwldModalProps {
  open: boolean;
  onClose: () => void;
  onSelectScore: (
    score: ParsedMusicXmlScore,
    options: { applyChordsToBacking: boolean }
  ) => void;
}

type CatalogFilter = 'all' | 'featured' | 'offline';

export const OpenEwldModal: React.FC<OpenEwldModalProps> = ({
  open,
  onClose,
  onSelectScore,
}) => {
  const [entries, setEntries] = useState<OpenEwldCatalogEntry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [loadingEntryId, setLoadingEntryId] = useState<string | null>(null);
  const [fromFallback, setFromFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [applyChordsToBacking, setApplyChordsToBacking] = useState(true);

  useEffect(() => {
    if (!open || entries.length > 0) return;
    let cancelled = false;
    setLoadingCatalog(true);
    setError(null);
    loadOpenEwldCatalog()
      .then((res) => {
        if (!cancelled) {
          setEntries(res.entries);
          setFromFallback(res.fromFallback);
          setLoadingCatalog(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Errore nel caricamento catalogo OpenEWLD.'
          );
          setLoadingCatalog(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, entries.length]);

  useEffect(() => {
    setVisibleLimit(60);
  }, [query, filter]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredEntries = useMemo(() => {
    if (filter === 'offline') return [];
    const q = query.trim().toLowerCase();
    const list = entries.filter((item) => {
      if (filter === 'featured' && item.featuredRank === undefined) return false;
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
  }, [entries, query, filter]);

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

  const displayed = filteredEntries.slice(0, visibleLimit);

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
        err instanceof Error
          ? err.message
          : `Impossibile scaricare "${entry.title}".`
      );
    } finally {
      setLoadingEntryId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Spartiti Open-Source OpenEWLD"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[86vh] bg-[#E8ECF1] border border-[#6C7482] rounded-sm shadow-2xl flex flex-col overflow-hidden text-[#181C22]">
        {/* Classic Band-in-a-Box Royal Blue Title Bar */}
        <div className="px-3.5 py-2 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <FileMusic className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <h2 className="font-display text-sm font-bold tracking-wide truncate">
              Spartiti Melodia + Accordi — OpenEWLD (
              {entries.length > 0 ? `${entries.length} Pubblico Dominio` : 'GitHub'})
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

        {/* Search & Filter Toolbar */}
        <div className="p-3 border-b border-[#B3BAC4] bg-[#EFF2F6] flex flex-col gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca spartito o compositore (es. Sweet Georgia Brown, Fats Waller, Gershwin, Honeysuckle Rose)..."
              className="w-full min-h-[36px] pl-9 pr-3 rounded-sm bg-white border border-[#94A3B8] focus:border-[#2563EB] text-xs sm:text-sm text-[#181C22] placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: `Tutti (${entries.length || '…'})` },
                  { id: 'featured', label: 'Jazz Classici Consigliati' },
                  { id: 'offline', label: `Demo Offline (${BUILTIN_DEMO_SCORES.length})` },
                ] as Array<{ id: CatalogFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[30px] px-2.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#2563EB] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#B3BAC4] text-[#334155] hover:bg-[#DBEAFE]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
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

          {fromFallback && (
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
          {filter === 'offline' ? (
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
          ) : loadingCatalog ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-600 text-xs font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
              <span>Caricamento catalogo open-source OpenEWLD da GitHub...</span>
            </div>
          ) : displayed.length === 0 ? (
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
                  {displayed.map((entry, idx) => {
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
                          {isBusy ? 'Download...' : 'MusicXML .mxl'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredEntries.length > visibleLimit && (
                <div className="p-3 bg-[#EFF2F6] border-t border-[#CBD5E1]">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + 80)}
                    className="min-h-[34px] w-full rounded-sm border border-[#9DA5B2] bg-white hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                  >
                    Mostra altri ({filteredEntries.length - visibleLimit} spartiti rimanenti)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Quiet Attribution Footer */}
        <div className="px-3.5 py-1.5 bg-[#DDE2E9] border-t border-[#B3BAC4] flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
          <span>
            Archivio open-source <strong className="text-[#181C22]">OpenEWLD</strong> (Pubblico Dominio · Melodia + Accordi MusicXML)
          </span>
          <span>
            Puoi anche importare qualsiasi tuo file .xml / .musicxml / .mxl dal pannello Spartito
          </span>
        </div>
      </div>
    </div>
  );
};
