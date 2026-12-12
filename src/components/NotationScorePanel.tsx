import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay, TransposeCalculator } from 'opensheetmusicdisplay';
import {
  AlertCircle,
  BookOpen,
  Check,
  FileMusic,
  GraduationCap,
  Loader2,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BUILTIN_DEMO_SCORES,
  ParsedMusicXmlScore,
  extractMusicXmlFromFile,
  getParsedDemoScore,
  parseMusicXmlScore,
} from '../audio/musicXmlLoader';
import { SchedulerLiveState } from '../hooks/useKronoScheduler';
import { MelodyInstrumentId, MelodyPlaybackConfig } from '../types/audio';

export type ReadingInstrumentOffset = 0 | 2 | 9;

interface NotationScorePanelProps {
  songTitle: string;
  score: ParsedMusicXmlScore | null;
  loadingExternalScore?: boolean;
  onLoadScore: (score: ParsedMusicXmlScore, applyChordsToBacking: boolean) => void;
  onSyncScoreChords: (score: ParsedMusicXmlScore) => void;
  onOpenEwldBrowser: () => void;
  onOpenShareModal: () => void;
  readingOffset: ReadingInstrumentOffset;
  onChangeReadingOffset: (offset: ReadingInstrumentOffset) => void;
  assignmentNote?: string | null;
  onDismissAssignmentNote?: () => void;
  accompanimentEnabled: boolean;
  onToggleAccompaniment: () => void;
  melodyConfig: MelodyPlaybackConfig;
  onChangeMelodyConfig: React.Dispatch<React.SetStateAction<MelodyPlaybackConfig>>;
  midiDirectMode?: boolean;
  onToggleMidiDirectMode?: () => void;
  backingTransposeSemitones: number;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  stepsPerBeat: number;
  bpm: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  live: SchedulerLiveState;
  compactHeight?: boolean;
}

const MELODY_INSTRUMENTS: Array<{ id: MelodyInstrumentId; label: string }> = [
  { id: 'grand_piano', label: 'Grand Piano' },
  { id: 'sax_tenor', label: 'Sax Tenore' },
  { id: 'trumpet_muted', label: 'Tromba Sordina' },
  { id: 'flute', label: 'Flauto' },
  { id: 'vibraphone', label: 'Vibrafono' },
  { id: 'jazz_guitar', label: 'Chitarra Jazz' },
  { id: 'rhodes_73', label: 'Rhodes 73' },
];

const READING_INSTRUMENTS: Array<{
  offset: ReadingInstrumentOffset;
  short: string;
  label: string;
  hint: string;
}> = [
  { offset: 0, short: 'C', label: 'Concert (C)', hint: 'Piano, Chitarra, Violino, Flauto, Voce' },
  { offset: 2, short: 'Bb', label: 'Bb (+2)', hint: 'Tromba, Sax Tenore, Sax Soprano, Clarinetto' },
  { offset: 9, short: 'Eb', label: 'Eb (+9)', hint: 'Sax Contralto, Sax Baritono' },
];

/**
 * Binary search returning the greatest index whose timestamp <= target + epsilon.
 */
function findCursorIndexForTimestamp(timestamps: number[], target: number): number {
  const len = timestamps.length;
  if (len === 0) return 0;
  const eps = 0.0025;
  if (target + eps < timestamps[0]) return 0;

  let lo = 0;
  let hi = len - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (timestamps[mid] <= target + eps) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

export const NotationScorePanel: React.FC<NotationScorePanelProps> = React.memo(
  ({
    songTitle,
    score,
    loadingExternalScore = false,
    onLoadScore,
    onSyncScoreChords,
    onOpenEwldBrowser,
    onOpenShareModal,
    readingOffset,
    onChangeReadingOffset,
    assignmentNote = null,
    onDismissAssignmentNote,
    accompanimentEnabled,
    onToggleAccompaniment,
    melodyConfig,
    onChangeMelodyConfig,
    midiDirectMode = false,
    onToggleMidiDirectMode,
    backingTransposeSemitones,
    beatsPerBar,
    beatUnit,
    stepsPerBeat,
    bpm,
    isPlaying,
    onTogglePlay,
    live,
    compactHeight = false,
  }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const scrollBoxRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
    const cursorTimestampsRef = useRef<number[]>([]);
    const totalScoreWholeNotesRef = useRef<number>(4);
    const currentCursorIdxRef = useRef<number>(0);
    const lastScrollLineYRef = useRef<number>(-1);
    const lastScrollTimeRef = useRef<number>(0);
    const scrollRafRef = useRef<number>(0);
    const renderGenerationRef = useRef<number>(0);

    const [measuresPerLine, setMeasuresPerLine] = useState<4 | 0>(4);
    const [zoom, setZoom] = useState<number>(0.92);
    const [autoScroll, setAutoScroll] = useState<boolean>(true);
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
    const [rendering, setRendering] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [isDragOver, setIsDragOver] = useState<boolean>(false);
    const [syncedFlash, setSyncedFlash] = useState<boolean>(false);
    const [scoreReady, setScoreReady] = useState<boolean>(false);
    const lastLayoutWidthRef = useRef<number>(0);

    const totalTransposeSemitones = backingTransposeSemitones + readingOffset;

    const enterFullscreen = useCallback(() => {
      setIsFullscreen(true);
      try {
        const rootEl = document.documentElement;
        if (!document.fullscreenElement && rootEl.requestFullscreen) {
          rootEl.requestFullscreen().catch(() => {
            // Gracefully stay in viewport fullscreen overlay if OS Fullscreen is restricted (e.g. iframe / iOS)
          });
        }
      } catch {
        // Ignore if Fullscreen API is unavailable
      }
    }, []);

    const exitFullscreen = useCallback(() => {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {
            // Ignore
          });
        }
      } catch {
        // Ignore
      }
    }, []);

    const toggleFullscreen = useCallback(() => {
      if (isFullscreen) {
        exitFullscreen();
      } else {
        enterFullscreen();
      }
    }, [isFullscreen, enterFullscreen, exitFullscreen]);

    // Lock body scroll & listen for Escape / native fullscreen exit while fullscreen sheet mode is active
    useEffect(() => {
      if (!isFullscreen) return;

      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          exitFullscreen();
        }
      };

      const onFsChange = () => {
        if (!document.fullscreenElement) {
          setIsFullscreen(false);
        }
      };

      window.addEventListener('keydown', onKeyDown);
      document.addEventListener('fullscreenchange', onFsChange);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('fullscreenchange', onFsChange);
      };
    }, [isFullscreen, exitFullscreen]);

    const applySystemLayoutRules = useCallback(
      (
        osmd: OpenSheetMusicDisplay,
        targetMeasuresPerLine: 4 | 0,
        currentZoom: number
      ) => {
        const rules = osmd.EngravingRules;
        rules.NewSystemAtXMLNewSystemAttribute = false;
        rules.NewSystemAtXMLNewPageAttribute = false;
        rules.NewPageAtXMLNewPageAttribute = false;
        rules.RenderXMeasuresPerLineAkaSystem = targetMeasuresPerLine;
        rules.StretchLastSystemLine = false;

        if (targetMeasuresPerLine > 0) {
          const containerPx = containerRef.current?.clientWidth || 1000;
          lastLayoutWidthRef.current = containerPx;
          const pageWidthUnits = Math.max(44, containerPx / currentZoom / 10);
          rules.PageLeftMargin = 2.0;
          rules.PageRightMargin = 2.0;
          rules.FixedMeasureWidth = true;
          rules.FixedMeasureWidthUseForPickupMeasures = false;
          // Reserve ~11.5 OSMD units for clef + key + time signature + barline padding so all 4 bars always stay on 1 system
          const availableForEntries = Math.max(
            24,
            pageWidthUnits - rules.PageLeftMargin - rules.PageRightMargin - 11.5
          );
          rules.FixedMeasureWidthFixedValue = Math.max(
            6,
            Math.floor((availableForEntries / targetMeasuresPerLine) * 10) / 10
          );
        } else {
          rules.FixedMeasureWidth = false;
        }
      },
      []
    );

    // Clear rendered score cleanly whenever score becomes null (never auto-force a demo!)
    useEffect(() => {
      if (score) return;
      renderGenerationRef.current += 1;
      cursorTimestampsRef.current = [];
      currentCursorIdxRef.current = 0;
      lastScrollLineYRef.current = -1;
      setScoreReady(false);
      setRendering(false);
      setError(null);
      try {
        osmdRef.current?.clear();
      } catch {
        // Ignore clear errors
      }
    }, [score]);

    // Initialize OSMD once and clean up ResizeObserver cleanly on unmount
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const osmd = new OpenSheetMusicDisplay(container, {
        autoResize: true,
        backend: 'svg',
        drawTitle: true,
        drawSubtitle: false,
        drawComposer: true,
        drawCredits: false,
        drawPartNames: false,
        drawMeasureNumbers: true,
        drawMeasureNumbersOnlyAtSystemStart: false,
        drawingParameters: 'compacttight',
        newSystemFromXML: false,
        newSystemFromNewPageInXML: false,
        newPageFromXML: false,
        followCursor: false, // Handled smoothly inside our local scroll viewport
        cursorsOptions: [
          {
            type: 0,
            color: '#2563EB',
            alpha: 0.34,
            follow: false,
          },
        ],
      });
      osmd.TransposeCalculator = new TransposeCalculator();
      applySystemLayoutRules(osmd, 4, 0.92);
      osmdRef.current = osmd;

      return () => {
        renderGenerationRef.current += 1;
        try {
          osmd.setOptions({ autoResize: false });
          osmd.clear();
        } catch {
          // Ignore teardown errors
        }
        osmdRef.current = null;
      };
    }, []);

    // Helper: precompute sorted enrolled timestamps from OSMD cursor iterator for O(log N) live sync
    const rebuildCursorIndexMap = useCallback((osmd: OpenSheetMusicDisplay) => {
      const timestamps: number[] = [];
      let maxEndWholeNotes = 0;

      try {
        osmd.cursor.reset();
        const baseIter = osmd.cursor.Iterator;
        if (baseIter) {
          const probe = baseIter.clone();
          let guard = 0;
          while (!probe.EndReached && guard < 8000) {
            const ts = probe.CurrentEnrolledTimestamp?.RealValue ?? probe.currentTimeStamp?.RealValue ?? 0;
            timestamps.push(ts);
            if (ts > maxEndWholeNotes) {
              maxEndWholeNotes = ts;
            }
            probe.moveToNext();
            guard += 1;
          }
        }
      } catch {
        // Fallback if iterator is unavailable
      }

      // Add duration of final measure so chorus loop wraps cleanly on bar 1
      const wholeNotesPerBar = beatsPerBar / beatUnit;
      const estimatedTotal =
        timestamps.length > 0
          ? Math.ceil((maxEndWholeNotes + 0.001) / wholeNotesPerBar) * wholeNotesPerBar
          : wholeNotesPerBar * 4;

      cursorTimestampsRef.current = timestamps;
      totalScoreWholeNotesRef.current = Math.max(wholeNotesPerBar, estimatedTotal);
      currentCursorIdxRef.current = 0;
      lastScrollLineYRef.current = -1;
    }, [beatsPerBar, beatUnit]);

    // Load & render whenever the XML score changes
    useEffect(() => {
      const osmd = osmdRef.current;
      if (!osmd || !score) return;

      const gen = ++renderGenerationRef.current;
      setRendering(true);
      setError(null);
      setScoreReady(false);

      osmd
        .load(score.xml)
        .then(() => {
          if (gen !== renderGenerationRef.current) return;
          osmd.zoom = zoom;
          applySystemLayoutRules(osmd, measuresPerLine, zoom);
          if (osmd.Sheet) {
            osmd.Sheet.Transpose = totalTransposeSemitones;
          }
          osmd.updateGraphic();
          osmd.render();
          osmd.cursor.show();
          osmd.cursor.reset();
          rebuildCursorIndexMap(osmd);
          setScoreReady(true);
          setRendering(false);
        })
        .catch((err) => {
          if (gen !== renderGenerationRef.current) return;
          setError(
            err instanceof Error
              ? err.message
              : 'Errore nel rendering dello spartito MusicXML.'
          );
          setRendering(false);
        });
      // Intentionally only re-load XML on score.id / score.xml change; zoom, layout & transpose have dedicated fast paths below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [score?.id, score?.xml]);

    const ensureCursorVisible = useCallback(
      (force = false) => {
        const scrollBox = scrollBoxRef.current;
        const osmd = osmdRef.current;
        const cursorEl = osmd?.cursor?.cursorElement;
        if (!scrollBox || !cursorEl) return;

        const boxRect = scrollBox.getBoundingClientRect();
        const cursorRect = cursorEl.getBoundingClientRect();
        if (
          boxRect.width < 20 ||
          boxRect.height < 20 ||
          (cursorRect.width === 0 && cursorRect.height === 0)
        ) {
          return;
        }

        const cursorTopInScroll = cursorRect.top - boxRect.top + scrollBox.scrollTop;
        const cursorLeftInScroll = cursorRect.left - boxRect.left + scrollBox.scrollLeft;
        const quantizedLineY = Math.round(cursorTopInScroll / 28);

        // Intersect scrollBox bounds with the actual visible browser viewport
        const effTop = Math.max(boxRect.top, 8);
        const effBottom = Math.min(boxRect.bottom, window.innerHeight - 12);
        const effLeft = Math.max(boxRect.left, 4);
        const effRight = Math.min(boxRect.right, window.innerWidth - 4);

        const safeTop = effTop + 14;
        const safeBottom = Math.max(safeTop + 36, effBottom - 26);
        const safeLeft = effLeft + 16;
        const safeRight = Math.max(safeLeft + 36, effRight - 56);

        const needScrollY =
          cursorRect.top < safeTop || cursorRect.bottom > safeBottom;
        const needScrollX =
          cursorRect.left < safeLeft || cursorRect.right > safeRight;

        if (!needScrollY && !needScrollX) {
          lastScrollLineYRef.current = quantizedLineY;
          return;
        }

        const now = performance.now();
        if (
          !force &&
          !needScrollX &&
          quantizedLineY === lastScrollLineYRef.current &&
          now - lastScrollTimeRef.current < 360
        ) {
          return;
        }
        lastScrollLineYRef.current = quantizedLineY;
        lastScrollTimeRef.current = now;

        const maxScrollTop = Math.max(
          0,
          scrollBox.scrollHeight - scrollBox.clientHeight
        );
        const maxScrollLeft = Math.max(
          0,
          scrollBox.scrollWidth - scrollBox.clientWidth
        );

        let nextScrollTop = scrollBox.scrollTop;
        if (needScrollY) {
          // Aim to place the active system comfortably near the top of the visible slice
          const visibleOffsetFromBoxTop = Math.max(0, effTop - boxRect.top);
          nextScrollTop = Math.min(
            maxScrollTop,
            Math.max(0, cursorTopInScroll - visibleOffsetFromBoxTop - 36)
          );
        }

        let nextScrollLeft = scrollBox.scrollLeft;
        if (needScrollX) {
          nextScrollLeft =
            cursorLeftInScroll < 96
              ? 0
              : Math.min(maxScrollLeft, Math.max(0, cursorLeftInScroll - 64));
        }

        const deltaBoxY = nextScrollTop - scrollBox.scrollTop;
        const deltaBoxX = nextScrollLeft - scrollBox.scrollLeft;
        if (Math.abs(deltaBoxY) > 4 || Math.abs(deltaBoxX) > 4) {
          scrollBox.scrollTo({
            top: nextScrollTop,
            left: nextScrollLeft,
            behavior: force ? 'auto' : 'smooth',
          });
        }

        // If the outer page has scrolled so scrollBox itself extends outside the viewport, nudge window gently
        if (!isFullscreen) {
          const projectedTop = cursorRect.top - deltaBoxY;
          const projectedBottom = cursorRect.bottom - deltaBoxY;
          if (projectedBottom > window.innerHeight - 16) {
            window.scrollBy({
              top: projectedBottom - (window.innerHeight - 72),
              behavior: force ? 'auto' : 'smooth',
            });
          } else if (projectedTop < 16) {
            window.scrollBy({
              top: projectedTop - 64,
              behavior: force ? 'auto' : 'smooth',
            });
          }
        }
      },
      [isFullscreen]
    );

    // Fast re-render when transposition, zoom, or 4-bars-per-line mode changes on an already-loaded score
    useEffect(() => {
      const osmd = osmdRef.current;
      if (!osmd || !scoreReady || !osmd.Sheet) return;

      let cancelled = false;
      const rafId = requestAnimationFrame(() => {
        if (cancelled || !osmdRef.current || !osmdRef.current.Sheet) return;
        try {
          osmdRef.current.zoom = zoom;
          applySystemLayoutRules(osmdRef.current, measuresPerLine, zoom);
          osmdRef.current.Sheet.Transpose = totalTransposeSemitones;
          osmdRef.current.updateGraphic();
          osmdRef.current.render();
          osmdRef.current.cursor.show();
          // Restore cursor position after re-render
          const targetIdx = currentCursorIdxRef.current;
          osmdRef.current.cursor.reset();
          for (let i = 0; i < targetIdx; i++) {
            if (osmdRef.current.cursor.Iterator?.EndReached) break;
            osmdRef.current.cursor.next();
          }
          lastScrollLineYRef.current = -1;
          if (autoScroll) {
            ensureCursorVisible(true);
          }
        } catch {
          // Ignore transient resize/render errors
        }
      });

      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
      };
    }, [totalTransposeSemitones, zoom, measuresPerLine, isFullscreen, scoreReady, applySystemLayoutRules, autoScroll, ensureCursorVisible]);

    // Keep 4-measure fixed grid proportional when container width changes
    useEffect(() => {
      const el = containerRef.current;
      if (!el || !scoreReady || measuresPerLine === 0 || typeof ResizeObserver === 'undefined') {
        return;
      }

      let timer: number | undefined;
      const observer = new ResizeObserver((entries) => {
        const nextWidth = entries[0]?.contentRect.width ?? 0;
        if (nextWidth < 120 || Math.abs(nextWidth - lastLayoutWidthRef.current) < 28) {
          return;
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          const osmd = osmdRef.current;
          if (!osmd || !osmd.Sheet) return;
          try {
            applySystemLayoutRules(osmd, measuresPerLine, zoom);
            osmd.updateGraphic();
            osmd.render();
            osmd.cursor.show();
            const targetIdx = currentCursorIdxRef.current;
            osmd.cursor.reset();
            for (let i = 0; i < targetIdx; i++) {
              if (osmd.cursor.Iterator?.EndReached) break;
              osmd.cursor.next();
            }
            if (autoScroll) {
              ensureCursorVisible(true);
            }
          } catch {
            // Ignore resize re-render error
          }
        }, 140);
      });

      observer.observe(el);
      return () => {
        window.clearTimeout(timer);
        observer.disconnect();
      };
    }, [measuresPerLine, zoom, scoreReady, applySystemLayoutRules, autoScroll, ensureCursorVisible]);

    // Re-center onto the cursor right away when the user enables Auto-Scroll ("Segui")
    useEffect(() => {
      if (autoScroll && scoreReady) {
        ensureCursorVisible(false);
      }
    }, [autoScroll, scoreReady, ensureCursorVisible]);

    // Synchronized scrolling cursor locked to KRONO's master Web Audio scheduler!
    useEffect(() => {
      const osmd = osmdRef.current;
      if (!osmd || !scoreReady || !score) return;

      const timestamps = cursorTimestampsRef.current;
      if (timestamps.length === 0) return;

      // When stopped or counting in, park cursor cleanly at the first beat
      if (!live.isPlaying || live.isCountingIn) {
        if (currentCursorIdxRef.current !== 0) {
          try {
            osmd.cursor.reset();
            osmd.cursor.show();
          } catch {
            // Ignore
          }
          currentCursorIdxRef.current = 0;
          lastScrollLineYRef.current = -1;
          if (autoScroll && live.isCountingIn) {
            ensureCursorVisible(false);
          }
        } else if (autoScroll && live.isCountingIn) {
          ensureCursorVisible(false);
        }
        return;
      }

      const wholeNotesPerBeat = 1 / beatUnit;
      const wholeNotesPerBar = beatsPerBar * wholeNotesPerBeat;
      const pickupWholeNotes = Math.max(0, score.pickupBeats) * wholeNotesPerBeat;
      const totalWholeNotes = Math.max(
        wholeNotesPerBar,
        totalScoreWholeNotesRef.current
      );
      const mainSpanWholeNotes = Math.max(
        wholeNotesPerBar,
        totalWholeNotes - pickupWholeNotes
      );

      const safeBar0 = Math.max(0, live.currentBar - 1);
      const safeBeat0 = Math.max(0, live.currentBeat);
      const subFrac =
        stepsPerBeat > 1 ? Math.max(0, live.currentSub) / stepsPerBeat : 0;

      const elapsedWholeNotes =
        safeBar0 * wholeNotesPerBar + (safeBeat0 + subFrac) * wholeNotesPerBeat;
      const wrappedWholeNotes =
        pickupWholeNotes + (elapsedWholeNotes % mainSpanWholeNotes);

      const targetIdx = findCursorIndexForTimestamp(timestamps, wrappedWholeNotes);
      const currentIdx = currentCursorIdxRef.current;

      if (targetIdx === currentIdx) {
        return;
      }

      try {
        if (osmd.cursor.Hidden) {
          osmd.cursor.show();
        }
        if (targetIdx < currentIdx) {
          osmd.cursor.reset();
          for (let i = 0; i < targetIdx; i++) {
            if (osmd.cursor.Iterator?.EndReached) break;
            osmd.cursor.next();
          }
        } else {
          const steps = targetIdx - currentIdx;
          for (let i = 0; i < steps; i++) {
            if (osmd.cursor.Iterator?.EndReached) break;
            osmd.cursor.next();
          }
        }
        currentCursorIdxRef.current = targetIdx;

        if (autoScroll) {
          if (scrollRafRef.current) {
            cancelAnimationFrame(scrollRafRef.current);
          }
          scrollRafRef.current = requestAnimationFrame(() => {
            scrollRafRef.current = 0;
            ensureCursorVisible(false);
          });
        }
      } catch {
        // Ignore transient cursor step errors
      }
      return () => {
        if (scrollRafRef.current) {
          cancelAnimationFrame(scrollRafRef.current);
          scrollRafRef.current = 0;
        }
      };
    }, [
      live.isPlaying,
      live.isCountingIn,
      live.currentBar,
      live.currentBeat,
      live.currentSub,
      beatsPerBar,
      beatUnit,
      stepsPerBeat,
      score,
      scoreReady,
      autoScroll,
      ensureCursorVisible,
    ]);

    const handleImportLocalFile = useCallback(
      async (file: File) => {
        setError(null);
        setRendering(true);
        try {
          const lowerName = file.name.toLowerCase();
          const looksLikeMidi =
            lowerName.endsWith('.mid') ||
            lowerName.endsWith('.midi') ||
            lowerName.endsWith('.kar') ||
            lowerName.endsWith('.rmi') ||
            file.type === 'audio/midi' ||
            file.type === 'audio/x-midi';

          if (looksLikeMidi) {
            const { parseMidiFileToScore } = await import('../audio/midiScoreLoader');
            const parsed = await parseMidiFileToScore(file);
            if (parsed.midiMeta?.suggestedInstrument) {
              const suggested = parsed.midiMeta.suggestedInstrument;
              onChangeMelodyConfig((prev) => ({
                ...prev,
                enabled: true,
                instrument: suggested,
              }));
            } else {
              onChangeMelodyConfig((prev) => ({ ...prev, enabled: true }));
            }
            onLoadScore(parsed, parsed.hasChords);
            return;
          }

          const xml = await extractMusicXmlFromFile(file);
          const fallbackTitle = file.name.replace(/\.(mxl|musicxml|xml)$/i, '');
          const parsed = parseMusicXmlScore(xml, {
            id: `local-${Date.now()}`,
            fallbackTitle,
            fallbackComposer: 'File Locale',
            sourceLabel: 'File MusicXML Locale',
          });
          onLoadScore(parsed, parsed.hasChords);
        } catch (err) {
          setRendering(false);
          setError(
            err instanceof Error
              ? err.message
              : 'Impossibile leggere il file MusicXML / MIDI selezionato.'
          );
        }
      },
      [onLoadScore, onChangeMelodyConfig]
    );

    const handleSelectMidiTrack = useCallback(
      async (trackId: string) => {
        const sessionId = score?.midiMeta?.sessionId;
        if (!sessionId) return;
        setError(null);
        setRendering(true);
        try {
          const { selectMidiTrackFromSession } = await import('../audio/midiScoreLoader');
          const nextScore = selectMidiTrackFromSession(sessionId, trackId);
          if (!nextScore) {
            setRendering(false);
            return;
          }
          if (nextScore.midiMeta?.suggestedInstrument) {
            const suggested = nextScore.midiMeta.suggestedInstrument;
            onChangeMelodyConfig((prev) => ({
              ...prev,
              enabled: true,
              instrument: suggested,
            }));
          }
          onLoadScore(nextScore, false);
        } catch (err) {
          setRendering(false);
          setError(
            err instanceof Error
              ? err.message
              : 'Impossibile cambiare la traccia MIDI.'
          );
        }
      },
      [score?.midiMeta?.sessionId, onLoadScore, onChangeMelodyConfig]
    );

    const handleDrop = useCallback(
      (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
          void handleImportLocalFile(file);
        }
      },
      [handleImportLocalFile]
    );

    return (
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-40 h-[100dvh] w-screen flex flex-col bg-white'
            : 'flex flex-col border-b border-[#8E96A3] bg-white'
        }
      >
        {/* Hidden Local MusicXML / .mxl / MIDI (.mid) File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xml,.musicxml,.mxl,.mid,.midi,.kar,.rmi,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,text/xml,audio/midi,audio/x-midi"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportLocalFile(file);
            e.target.value = '';
          }}
        />

        {/* Classic Band-in-a-Box Blue Notation Header Bar */}
        <div className="px-3 py-1.5 bg-gradient-to-b from-[#3B6DB3] to-[#26508E] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileMusic className="w-4 h-4 text-[#BAE6FD] shrink-0" />
            <span className="font-display text-xs sm:text-sm font-bold tracking-wide truncate">
              {score
                ? `Spartito Melodia · ${score.title}`
                : loadingExternalScore
                  ? `Download spartito · ${songTitle}...`
                  : `Spartito Melodia · ${songTitle} (nessuno spartito)`}
            </span>
            {score && !isFullscreen && (
              <span className="hidden md:inline text-[11px] text-blue-100 truncate">
                {score.composer} · {score.measureCount} battute · {score.sourceLabel}
              </span>
            )}
            {isFullscreen && (
              <span className="hidden sm:inline font-mono-tabular text-xs text-[#BAE6FD] whitespace-nowrap">
                {live.isCountingIn
                  ? `COUNT-IN ${live.countInBeat}/${live.countInTotalBeats || beatsPerBar}`
                  : `Bar ${live.isPlaying ? live.currentBar : 1} · Beat ${
                      live.isPlaying ? Math.max(1, live.currentBeat + 1) : 1
                    }/${beatsPerBar}${
                      live.activeChordSymbol ? ` · ${live.activeChordSymbol}` : ''
                    }`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isFullscreen && (
              <button
                type="button"
                onClick={onTogglePlay}
                title="Avvia / Ferma riproduzione (Barra spaziatrice)"
                className={`h-7 px-3 rounded-[2px] border text-white text-[11px] font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isPlaying
                    ? 'bg-[#DC2626] border-[#FCA5A5] hover:bg-[#B91C1C]'
                    : 'bg-[#16A34A] border-[#86EFAC] hover:bg-[#15803D]'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop · {bpm} BPM</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play · {bpm} BPM</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenEwldBrowser}
              className="h-7 px-2.5 rounded-[2px] bg-[#16A34A] hover:bg-[#15803D] border border-[#86EFAC]/60 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Libreria Spartiti (4.690+)</span>
              <span className="sm:hidden">Spartiti</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Carica un file MusicXML (.xml, .musicxml, .mxl) o MIDI (.mid, .midi) dal computer"
              className="h-7 px-2.5 rounded-[2px] bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Apri .xml/.mid</span>
              <span className="md:hidden">.xml/.mid</span>
            </button>

            {score && (
              <button
                type="button"
                onClick={onOpenShareModal}
                title="Genera un link diretto a questo spartito da inviare agli allievi"
                className="h-7 px-2.5 rounded-[2px] bg-[#2563EB] hover:bg-[#1D4ED8] border border-[#93C5FD]/60 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Condividi</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title={
                isFullscreen
                  ? 'Esci da schermo intero (ESC)'
                  : 'Espandi spartito a schermo intero'
              }
              className={`h-7 px-2.5 rounded-[2px] border text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                isFullscreen
                  ? 'bg-[#1E293B] hover:bg-[#0F172A] border-white/40'
                  : 'bg-white/15 hover:bg-white/25 border-white/25'
              }`}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Esci</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Schermo intero</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Brushed Silver Band-in-a-Box Notation Controls Strip */}
        <div className="px-3 py-1.5 bg-[#EFF2F6] border-b border-[#CBD2DC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#1E293B] shrink-0">
          {/* Left: Demo selector + Sync Chords button */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600 whitespace-nowrap">
                Demo:
              </span>
              <select
                aria-label="Seleziona spartito demo offline"
                value={
                  score && BUILTIN_DEMO_SCORES.some((d) => d.id === score.id)
                    ? score.id
                    : ''
                }
                onChange={(e) => {
                  const demo = getParsedDemoScore(e.target.value);
                  onLoadScore(demo, true);
                }}
                className="h-7 px-2 rounded-[2px] bg-white border border-[#9DA5B2] text-xs font-semibold text-[#181C22] focus:border-[#2563EB] focus:outline-none cursor-pointer"
              >
                <option value="" disabled>
                  {score ? 'Spartito esterno caricato' : 'Scegli demo offline...'}
                </option>
                {BUILTIN_DEMO_SCORES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.keyLabel})
                  </option>
                ))}
              </select>
            </label>

            {score?.midiMeta && score.midiMeta.tracks.length > 1 && (
              <label className="flex items-center gap-1.5 pl-1 border-l border-[#CBD2DC]">
                <span className="font-semibold text-[#1E3A8A] whitespace-nowrap">
                  Traccia MIDI:
                </span>
                <select
                  aria-label="Seleziona la traccia melodica del file MIDI"
                  value={score.midiMeta.activeTrackId}
                  onChange={(e) => void handleSelectMidiTrack(e.target.value)}
                  className="h-7 max-w-[210px] px-2 rounded-[2px] bg-white border border-[#2563EB] text-xs font-semibold text-[#181C22] focus:border-[#1D4ED8] focus:outline-none cursor-pointer"
                >
                  {score.midiMeta.tracks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.isRecommendedMelody ? '★ ' : ''}
                      {tr.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {score && score.hasChords && (
              <button
                type="button"
                onClick={() => {
                  onSyncScoreChords(score);
                  setSyncedFlash(true);
                  window.setTimeout(() => setSyncedFlash(false), 1800);
                }}
                title="Copia gli accordi e il metro di questo spartito nella base Band-in-a-Box"
                className={`h-7 px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  syncedFlash
                    ? 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D]'
                    : 'bg-white border-[#9DA5B2] text-[#1E3A8A] hover:bg-[#DBEAFE]'
                }`}
              >
                {syncedFlash ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Accordi sincronizzati</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3 h-3" />
                    <span>Applica accordi alla base</span>
                  </>
                )}
              </button>
            )}
            {/* Lead Melody & Direct MIDI SoundFont Audio Playback Controls */}
            <div className="flex flex-wrap items-center gap-1.5 pl-1 border-l border-[#CBD2DC]">
              {score?.midiMeta?.directTimeline &&
                score.midiMeta.directTimeline.tracks.length > 0 &&
                onToggleMidiDirectMode && (
                  <button
                    type="button"
                    onClick={onToggleMidiDirectMode}
                    title={
                      midiDirectMode
                        ? 'Player MIDI SoundFont attivo: esegue tutte le tracce originali del file MIDI bypassando la base Band-in-a-Box. Clicca per tornare alla base Band-in-a-Box.'
                        : 'Clicca per bypassare la base Band-in-a-Box ed eseguire tutte le tracce del file MIDI originale con strumenti SoundFont.'
                    }
                    className={`h-7 px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                      midiDirectMode
                        ? 'bg-[#D97706] border-[#B45309] text-white hover:bg-[#B45309]'
                        : 'bg-white border-[#9DA5B2] text-slate-700 hover:bg-[#FEF3C7]'
                    }`}
                  >
                    <Music2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {midiDirectMode
                        ? `MIDI SoundFont (${score.midiMeta.directTimeline.tracks.length} tr.)`
                        : 'Player MIDI OFF'}
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={onToggleAccompaniment}
                title={
                  midiDirectMode
                    ? 'Disattivato temporaneamente finché MIDI SoundFont è attivo (bypassa la base Band-in-a-Box)'
                    : accompanimentEnabled
                      ? 'Disattiva con un clic tutto l’accompagnamento (Basso, Piano, Batteria, Chitarra) mantenendo attiva solo la melodia dello spartito'
                      : 'Riattiva l’accompagnamento completo (Basso, Piano, Batteria, Chitarra)'
                }
                className={`h-7 px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  midiDirectMode ? 'opacity-50 ' : ''
                }${
                  accompanimentEnabled && !midiDirectMode
                    ? 'bg-[#2563EB] border-[#1D4ED8] text-white hover:bg-[#1D4ED8]'
                    : 'bg-white border-[#9DA5B2] text-slate-500 hover:bg-[#E2E8F0]'
                }`}
              >
                {accompanimentEnabled && !midiDirectMode ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{accompanimentEnabled ? 'Accomp. ON' : 'Accomp. OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeMelodyConfig((prev) => ({
                    ...prev,
                    enabled: !prev.enabled,
                  }))
                }
                title={
                  midiDirectMode
                    ? 'In modalità MIDI SoundFont la melodia suona già insieme alle altre tracce originali'
                    : "Attiva o silenzia l'esecuzione audio della melodia dello spartito"
                }
                className={`h-7 px-2.5 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  midiDirectMode ? 'opacity-50 ' : ''
                }${
                  melodyConfig.enabled
                    ? 'bg-[#15803D] border-[#166534] text-white hover:bg-[#166534]'
                    : 'bg-white border-[#9DA5B2] text-slate-600 hover:bg-[#E2E8F0]'
                }`}
              >
                {melodyConfig.enabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{melodyConfig.enabled ? 'Melodia ON' : 'Melodia OFF'}</span>
              </button>

              <select
                aria-label="Strumento solista per la melodia"
                value={melodyConfig.instrument}
                onChange={(e) =>
                  onChangeMelodyConfig((prev) => ({
                    ...prev,
                    instrument: e.target.value as MelodyInstrumentId,
                    enabled: true,
                  }))
                }
                className="h-7 px-2 rounded-[2px] bg-white border border-[#9DA5B2] text-[11px] font-semibold text-[#181C22] focus:border-[#2563EB] focus:outline-none cursor-pointer"
              >
                {MELODY_INSTRUMENTS.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.label}
                  </option>
                ))}
              </select>

              <label
                className="flex items-center gap-1 text-[10px] font-mono-tabular text-slate-600"
                title="Volume della melodia dello spartito"
              >
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(melodyConfig.volume * 100)}
                  onChange={(e) =>
                    onChangeMelodyConfig((prev) => ({
                      ...prev,
                      volume: Number(e.target.value) / 100,
                    }))
                  }
                  aria-label="Volume melodia"
                  className="w-16 accent-[#15803D] cursor-pointer"
                />
                <span className="w-7 text-right">
                  {Math.round(melodyConfig.volume * 100)}%
                </span>
              </label>
            </div>
          </div>

          {/* Right: Reading Instrument Transposition (C / Bb / Eb) + Zoom + Auto-Scroll */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Instrument Transposition Segmented Control */}
            <div className="flex items-center gap-1">
              <span className="font-semibold text-slate-600 hidden sm:inline whitespace-nowrap">
                Lettura:
              </span>
              <div
                role="group"
                aria-label="Trasposizione strumento di lettura"
                className="flex items-center rounded-[2px] border border-[#9DA5B2] bg-[#DCE1E9] p-0.5 gap-0.5"
              >
                {READING_INSTRUMENTS.map((inst) => {
                  const active = readingOffset === inst.offset;
                  return (
                    <button
                      key={inst.short}
                      type="button"
                      title={inst.hint}
                      onClick={() => onChangeReadingOffset(inst.offset)}
                      className={`h-6 px-2 rounded-[2px] text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#334155] hover:bg-white'
                      }`}
                    >
                      {inst.label}
                    </button>
                  );
                })}
              </div>
              {totalTransposeSemitones !== 0 && (
                <span className="font-mono-tabular text-[10px] font-bold text-[#1D4ED8] whitespace-nowrap">
                  ({totalTransposeSemitones > 0 ? `+${totalTransposeSemitones}` : totalTransposeSemitones} st)
                </span>
              )}
            </div>

            {/* Measures Per System Selector (4/rigo Real Book grid vs Auto) */}
            <div
              role="group"
              aria-label="Misure per rigo dello spartito"
              className="flex items-center rounded-[2px] border border-[#9DA5B2] bg-[#DCE1E9] p-0.5 gap-0.5"
            >
              <button
                type="button"
                onClick={() => setMeasuresPerLine(4)}
                title="Forza impaginazione Real Book a 4 battute fisse per rigo"
                className={`h-6 px-2 rounded-[2px] text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  measuresPerLine === 4
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                4 / rigo
              </button>
              <button
                type="button"
                onClick={() => setMeasuresPerLine(0)}
                title="Impaginazione automatica in base alla densità delle note"
                className={`h-6 px-2 rounded-[2px] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  measuresPerLine === 0
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                Auto
              </button>
            </div>

            {/* Zoom Stepper */}
            <div className="flex items-center border border-[#9DA5B2] rounded-[2px] bg-white">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
                aria-label="Riduci zoom spartito"
                className="w-6 h-7 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(0.92)}
                title="Ripristina zoom predefinito"
                className="px-1.5 h-7 font-mono-tabular text-[11px] font-semibold text-[#181C22] hover:bg-[#F1F5F9] cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                aria-label="Aumenta zoom spartito"
                className="w-6 h-7 flex items-center justify-center hover:bg-[#E2E8F0] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Auto-Scroll Toggle */}
            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              title="Scorri automaticamente lo spartito seguendo il cursore durante la riproduzione"
              className={`h-7 px-2 rounded-[2px] border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                autoScroll
                  ? 'bg-[#DBEAFE] border-[#2563EB] text-[#1D4ED8]'
                  : 'bg-white border-[#9DA5B2] text-slate-600 hover:bg-[#F8FAFC]'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>Segui</span>
            </button>
          </div>
        </div>

        {/* Dismissible Teacher Assignment Banner (shown when opened via shared homework link) */}
        {assignmentNote && (
          <div
            role="status"
            className="bg-[#FEF3C7] border-b border-[#F59E0B] px-3 py-2 flex items-start justify-between gap-3 text-[#78350F]"
          >
            <div className="flex items-start gap-2 min-w-0">
              <GraduationCap className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
              <div className="text-xs leading-snug min-w-0 break-words">
                <span className="font-bold uppercase tracking-wide text-[10px] text-[#92400E] mr-1.5">
                  Compito assegnato:
                </span>
                <span className="font-medium text-[#451A03]">{assignmentNote}</span>
              </div>
            </div>
            {onDismissAssignmentNote && (
              <button
                type="button"
                onClick={onDismissAssignmentNote}
                aria-label="Chiudi nota compito"
                title="Chiudi nota compito"
                className="w-5 h-5 rounded-[2px] flex items-center justify-center text-[#92400E] hover:bg-[#FDE68A] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* White Music Sheet Canvas (with Drag & Drop MusicXML support) */}
        <div
          ref={scrollBoxRef}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragOver) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`relative bg-white overflow-y-auto overflow-x-auto transition-colors ${
            isFullscreen
              ? 'flex-1 min-h-0'
              : compactHeight
                ? 'max-h-[min(380px,46dvh)] min-h-[220px]'
                : 'max-h-[min(560px,64dvh)] min-h-[280px]'
          } ${isDragOver ? 'ring-2 ring-inset ring-[#2563EB] bg-[#EFF6FF]' : ''}`}
        >
          {(rendering || loadingExternalScore) && (
            <div className="sticky top-0 left-0 right-0 z-10 bg-white/95 border-b border-[#E2E8F0] px-4 py-3 flex items-center justify-center gap-2 text-xs font-semibold text-[#1E3A8A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>
                {loadingExternalScore
                  ? `Download spartito MusicXML per «${songTitle}» da OpenEWLD...`
                  : 'Incisione pentagramma MusicXML...'}
              </span>
            </div>
          )}

          {error && (
            <div className="m-4 p-3 rounded-[2px] border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!score && !loadingExternalScore && !rendering && (
            <div className="px-6 py-10 flex flex-col items-center justify-center text-center gap-3">
              <FileMusic className="w-8 h-8 text-[#94A3B8]" />
              <div className="max-w-lg flex flex-col gap-1">
                <p className="font-display text-sm font-bold text-[#181C22]">
                  Nessuno spartito melodia disponibile per &ldquo;{songTitle}&rdquo;
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Per questo brano è attivo il foglio accordi. Puoi cercare tra oltre 1.820 spartiti open-source (OpenEWLD Jazz, Nottingham Folk &amp; Valzer, Assoli Impro-Visor, Classica), aprire un tuo file MusicXML (`.xml` / `.mxl`) o MIDI (`.mid` / `.midi`) oppure provare una demo offline dal menu sopra.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenEwldBrowser}
                  className="h-8 px-3.5 rounded-[2px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Libreria Spartiti Open-Source (1.820+)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3.5 rounded-[2px] bg-white hover:bg-[#EFF6FF] border border-[#9DA5B2] text-[#1E3A8A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Apri file .xml / .mxl / .mid</span>
                </button>
              </div>
            </div>
          )}

          {isDragOver && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#EFF6FF]/90">
              <div className="px-5 py-3 rounded-[2px] border border-[#2563EB] bg-white text-sm font-display font-bold text-[#1D4ED8] shadow-sm">
                Rilascia qui il file MusicXML (.xml / .mxl) o MIDI (.mid / .midi)
              </div>
            </div>
          )}

          <div className={score ? 'px-3 sm:px-5 py-3' : 'hidden'}>
            <div ref={containerRef} className="w-full min-h-[220px] [contain:layout_style]" />
          </div>
        </div>

        {/* Quiet 1-line Footer Hint */}
        <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 shrink-0">
          <span>
            Cursore azzurro sincronizzato in tempo reale con la base · Trascina qualsiasi file{' '}
            <strong className="font-mono-tabular text-slate-700">.xml / .mxl / .mid</strong>{' '}
            sul pentagramma
          </span>
          {score && score.pickupBeats > 0 && (
            <span className="font-mono-tabular text-[#1D4ED8]">
              Levare rilevato: {score.pickupBeats} beat
            </span>
          )}
        </div>
      </div>
    );
  }
);
