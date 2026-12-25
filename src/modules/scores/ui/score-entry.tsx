"use client";

import { confirmDialog } from "@/components/ui/dialog";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, CloudOff, Crosshair, Delete, Grid3x3, Loader2, Lock, Trash2, Trophy, Unlock } from "lucide-react";
import { deleteMatchAction, saveStageResultAction, setMatchStatusAction } from "@/modules/scores/actions";
import { firedShots, MAX_STAGE_PENALTIES, maxShotValue, penaltyValues, stageTotal, stageZones, zoneForValue } from "@/modules/scores/types";
import { appendShot, removeLastShot, replaceShotValue, supportsHits, type Hit, type Hits, type StageEntry } from "@/modules/scores/hits";
import { mergeLive, type LiveCells, type LiveMatchResponse } from "@/modules/scores/live-merge";
import { Alert, Button, Card, SectionTitle } from "@/components/ui";
import { Segmented } from "@/components/ui/controls";
import { Avatar } from "@/components/avatar";
import { cn, formatScore } from "@/lib/utils";
import { useSyncEvents, useSyncStatus } from "@/lib/offline/hooks";
import { flushOutbox, requestFlush } from "@/lib/offline/outbox";
import { ignoredConflict, nextPending, rebasePending, type SeriesPending } from "@/lib/offline/series-op";
import { sameShots, sameStage, type StoredStage } from "@/modules/scores/save-decision";
import { discardMatch, getMatchEntry, hitsFromView, listCellOps, recordShots, recordStatus, resolveConflict, shotsFromView, upsertServerView } from "@/lib/offline/store";
import { cellKey, type ScoreMatch, type SyncEvent } from "@/lib/offline/types";
import { StageTimer } from "./stage-timer";
import { formatZonePoints } from "./zone-legend";
import { HitPatternCard } from "./hit-pattern";
import { StageConflictCard } from "./stage-conflict";
import { TargetEntry } from "./target-entry";
import { setEntryMode, useEntryMode } from "./entry-mode";
import { getT, type Locale } from "@/lib/i18n/core";
import { positionText, scoreErrorText, tCount } from "./labels";

type CellState = Record<string, number>;
/** opKey null = Direkt-Speicherung ohne IndexedDB */
type CellConflict = { opKey: string | null; stored: StoredStage; mine: StoredStage };
type DirectItem = SeriesPending & { participantId: string; stageIndex: number; hits: Hits | null; ts: number };

function omit<T extends Record<string, unknown>>(obj: T, key: string): T {
  if (!(key in obj)) return obj;
  const next = { ...obj };
  delete next[key];
  return next;
}

/** Gerätezeit für last-write-wins (nur in Event-Handlern aufrufen). */
function clientNow() {
  return Date.now();
}

function tap() {
  try {
    navigator.vibrate?.(10);
  } catch {
    // nicht unterstützt
  }
}

/** Abstand der Abfragen bei offenen Durchgängen mit mehreren Teilnehmern; nach Netzfehlern länger. */
const LIVE_INTERVAL_MS = 5_000;
const LIVE_RETRY_MS = 20_000;
const NO_HITS: Hits = [];

/** Gespeichertes Total einer Serie, die ohne Einzelschüsse importiert wurde (sonst null). */
function importedTotal(results: Array<{ stageIndex: number; shots: number[]; total: number }>, stageIndex: number): number | null {
  const r = results.find((x) => x.stageIndex === stageIndex);
  return r && r.total > 0 && r.shots.length === 0 ? r.total : null;
}

/**
 * Resultat-Eingabe, offline-fähig: Jeder Schuss wird sofort in IndexedDB gespeichert und
 * über die Outbox an den Server übertragen (sofort, wenn online; sonst bei Wiederverbindung).
 *
 * `storageKey`: "s:<matchId>" für Server-Durchgänge, "c:<clientId>" für offline erstellte.
 */
export function ScoreEntry({ match, storageKey, tenantId, userId, persistView = true, onStatusChange, lockedParticipantIds, refreshOnSave = false, livePageKey = null, locale = "de" }: { match: ScoreMatch; storageKey: string; tenantId: string; userId: string; /** Serveransicht in IndexedDB ablegen (false, wenn die Ansicht selbst aus IndexedDB stammt) */ persistView?: boolean; /** Meldet Statuswechsel (z.B. für die Kopfzeile der Offline-Ansicht) */ onStatusChange?: (status: string) => void; /** Amtlich bestätigte Teilnehmer, deren Schüsse hier nicht geändert werden dürfen */ lockedParticipantIds?: string[]; /** Seite nach gespeicherten Serien neu laden (z.B. Panel «Amtliches Resultat» mit Serverwerten) */ refreshOnSave?: boolean; /** Laufende Aktualisierung durch andere einschalten: Kennung der Seite beim Laden (siehe live-merge.ts) */ livePageKey?: string | null; /** Sprache der Oberfläche (Standard: Deutsch) */ locale?: Locale }) {
  const router = useRouter();
  const t = useMemo(() => getT(locale), [locale]);
  const { online } = useSyncStatus();
  const decimal = match.program.scoringMode === "RINGS_DECIMAL";
  const hits = match.program.scoringMode === "HITS";
  const mode = match.program.scoringMode;
  const zonesMode = mode === "ZONES";
  const stages = match.program.stages;
  const isServerMatch = storageKey.startsWith("s:") && !!match.id;

  // Lokaler Zustand: shots[participantId][stageIndex] und die Trefferlagen dazu (gleich aufgebaut)
  const [cells, setCells] = useState<LiveCells>(() => ({ shots: shotsFromView(match), hits: hitsFromView(match) }));
  const shots = cells.shots;
  const [status, setStatus] = useState(match.status);
  const finished = status === "FINISHED";
  const [activeP, setActiveP] = useState(match.participants.find((p) => p.isMe)?.id ?? match.participants[0]!.id);
  const [activeS, setActiveS] = useState(() => {
    const p = match.participants.find((x) => x.isMe) ?? match.participants[0]!;
    const idx = stages.findIndex((st, i) => firedShots(st, p.results.find((r) => r.stageIndex === i)?.shots ?? [], mode) < st.shots);
    return idx === -1 ? 0 : idx;
  });
  const [dirty, setDirty] = useState<CellState>({});
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [decimalBuffer, setDecimalBuffer] = useState("");
  /** Schuss, dessen Wert gerade korrigiert wird (nur Ringwertung) */
  const [edit, setEdit] = useState<{ cell: string; index: number; /** Serie beim Öffnen: ändert sie sich, gilt die Auswahl nicht mehr */ shots: number[] } | null>(null);
  /** Serien, die auf einem anderen Gerät geändert wurden: gespeicherter Stand und eigene Eingabe */
  const [conflicts, setConflicts] = useState<Record<string, CellConflict>>({});
  const entryMode = useEntryMode();
  const entryArea = useRef<HTMLDivElement>(null);
  /** Lokaler Stand ist geladen: erst danach fremde Änderungen übernehmen */
  const [ready, setReady] = useState(false);
  const [pending, start] = useTransition();
  const touched = useRef(new Set<string>());
  // Für die laufende Aktualisierung sofort lesbar (nicht erst nach dem nächsten Zeichnen)
  const dirtyRef = useRef<CellState>({});
  const lastChange = useRef<Record<string, number>>({});
  const statusPending = useRef(false);
  const liveVersion = useRef<string | null>(null);
  const cellsRef = useRef(cells);
  useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);
  const updateDirty = useCallback((next: CellState) => {
    dirtyRef.current = next;
    setDirty(next);
  }, []);
  /** Serie bis zu diesem Zeitpunkt vom Server bestätigt */
  const confirmCell = useCallback(
    (ck: string, ts: number) => {
      lastChange.current[ck] = Date.now();
      const d = dirtyRef.current;
      if (d[ck] !== undefined && d[ck]! <= ts) updateDirty(omit(d, ck));
    },
    [updateDirty],
  );
  const directTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  /** Fallback ohne IndexedDB: noch nicht bestätigte Direkt-Speicherungen pro Zelle */
  const directPending = useRef<Record<string, DirectItem>>({});
  const directConflicts = useRef<Record<string, DirectItem>>({});
  const statusListener = useRef(onStatusChange);
  useEffect(() => {
    statusListener.current = onStatusChange;
  }, [onStatusChange]);

  // Nach gespeicherten Serien die Serveransicht nachladen (gebündelt, damit nicht jeder Schuss neu lädt)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (!refreshOnSave || !isServerMatch) return;
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      router.refresh();
    }, 1500);
  }, [refreshOnSave, isServerMatch, router]);
  useEffect(() => () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
  }, []);

  const stage = stages[activeS]!;
  const current = shots[activeP]?.[activeS] ?? [];
  // Strafen ohne Schuss (z.B. Verfahrensfehler) zählen zusätzlich und belegen keinen Schussplatz
  const stagePenalties = penaltyValues(stage, mode);
  const currentFired = current.filter((v) => !stagePenalties.has(v));
  const currentPenalties = current.filter((v) => stagePenalties.has(v));
  const ringMode = supportsHits(mode);
  const entry: StageEntry = { shots: current, hits: (cells.hits[activeP]?.[activeS] ?? null) as StageEntry["hits"] };
  const editHere = edit?.cell === cellKey(activeP, activeS) ? edit : null;
  /** Serie wurde während der Korrektur von aussen geändert: die Nummer könnte jetzt ein anderer Schuss sein */
  const editChanged = !!editHere && !sameShots(editHere.shots, current);
  const editIndex = editHere && !editChanged ? editHere.index : null;
  const conflict = conflicts[cellKey(activeP, activeS)];
  /** Abgegebene Schüsse (ohne Strafen) einer Serie eines Teilnehmers */
  const firedIn = (pid: string, i: number) => firedShots(stages[i]!, shots[pid]?.[i] ?? [], mode);
  const participant = match.participants.find((p) => p.id === activeP)!;
  /** Aktiver Teilnehmer ist amtlich bestätigt: Eingabe gesperrt */
  const locked = !!lockedParticipantIds?.includes(activeP);
  const ctx = useMemo(() => ({ storageKey, view: match, tenantId, userId }), [storageKey, match, tenantId, userId]);

  /** Eine Serie auf einen Stand setzen, der nicht aus dieser Eingabe kommt */
  const putCell = useCallback(
    (pid: string, sIdx: number, stage: StoredStage) =>
      setCells((c) => {
        if (!c.shots[pid] || sameStage({ shots: c.shots[pid]![sIdx] ?? [], hits: c.hits[pid]?.[sIdx] ?? null }, stage)) return c;
        return {
          shots: { ...c.shots, [pid]: stages.map((_, i) => (i === sIdx ? stage.shots : (c.shots[pid]?.[i] ?? []))) },
          hits: { ...c.hits, [pid]: stages.map((_, i) => (i === sIdx ? stage.hits : (c.hits[pid]?.[i] ?? null))) },
        };
      }),
    [stages],
  );
  /** Serverstand übernehmen: alle Spuren der eigenen Eingabe entfernen, damit sie nie mehr mitgeschickt wird */
  const takeServer = useCallback(
    (pid: string, sIdx: number, stage: StoredStage) => {
      const ck = cellKey(pid, sIdx);
      touched.current.delete(ck);
      lastChange.current[ck] = Date.now();
      liveVersion.current = null;
      updateDirty(omit(dirtyRef.current, ck));
      setFailed((f) => omit(f, ck));
      setConflicts((c) => omit(c, ck));
      putCell(pid, sIdx, stage);
      if (isServerMatch && navigator.onLine) router.refresh();
    },
    [isServerMatch, putCell, router, updateDirty],
  );

  // Lokalen Stand laden (z.B. Seite aus dem Offline-Cache oder ungesicherte Eingaben nach Neuladen)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const entry = isServerMatch && persistView ? await upsertServerView(match, tenantId, userId) : await getMatchEntry(storageKey);
        const cellOps = await listCellOps(storageKey);
        if (cancelled || !entry || entry.serverId) return;
        setCells((prev) => {
          const next: LiveCells = { shots: {}, hits: {} };
          for (const p of match.participants) {
            const local = entry.shots[p.id];
            const own = stages.map((_, i) => touched.current.has(cellKey(p.id, i)) || !local?.[i]);
            next.shots[p.id] = stages.map((_, i) => (own[i] ? (prev.shots[p.id]?.[i] ?? []) : local![i]!));
            next.hits[p.id] = stages.map((_, i) => (own[i] ? (prev.hits[p.id]?.[i] ?? null) : (entry.hits?.[p.id]?.[i] ?? null)));
          }
          return next;
        });
        updateDirty({ ...entry.dirty, ...dirtyRef.current });
        // Abgelehnte und wartende Eingaben aus der Outbox wieder zeigen (sonst scheinbar endloses Speichern)
        for (const op of cellOps) {
          const ck = cellKey(op.participantKey, op.stageIndex);
          if ((dirtyRef.current[ck] ?? 0) > op.ts) continue;
          const mine: StoredStage = { shots: op.shots, hits: op.hits };
          updateDirty({ ...dirtyRef.current, [ck]: op.ts });
          putCell(op.participantKey, op.stageIndex, mine);
          if (op.conflict) {
            const stored = op.conflict;
            setConflicts((c) => ({ ...c, [ck]: { opKey: op.opKey, stored, mine } }));
          } else if (op.error !== null) {
            const error = op.error || t("shooting.common.error");
            setFailed((f) => ({ ...f, [ck]: error }));
          }
        }
        // Neue Ansicht: beim nächsten Abruf wieder den vollen Stand vergleichen
        liveVersion.current = null;
        statusPending.current = !!entry.statusDirty;
        // Lokaler Stand ist massgebend (ungesicherter Statuswechsel oder neuere Ansicht als die Seite)
        setStatus(entry.status);
        statusListener.current?.(entry.status);
      } catch {
        // IndexedDB nicht verfügbar: Serverstand bleibt
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isServerMatch, persistView, match, stages, storageKey, tenantId, userId, updateDirty, putCell, t]);

  /** Direkt-Speicherung einer Zelle senden (ohne Verzögerung). */
  const sendDirect = useCallback(
    async (ck: string) => {
      const item = directPending.current[ck];
      if (!item || !match.id) return;
      clearTimeout(directTimers.current[ck]);
      delete directTimers.current[ck];
      item.sentOnce = true;
      const mine: StoredStage = { shots: item.shots, hits: item.hits };
      /** Inzwischen durch eine neuere Eingabe ersetzt */
      const newer = () => (directPending.current[ck] !== item ? directPending.current[ck] : undefined);
      const refuse = (stored: StoredStage) => {
        if (newer() || (dirtyRef.current[ck] ?? 0) > item.ts) return;
        delete directPending.current[ck];
        directConflicts.current[ck] = item;
        setConflicts((c) => ({ ...c, [ck]: { opKey: null, stored, mine } }));
      };
      try {
        const res = await saveStageResultAction({ matchId: match.id, participantId: item.participantId, stageIndex: item.stageIndex, shots: item.shots, hits: item.hits ?? undefined, base: item.origin?.shots, sent: item.sent, clientUpdatedAt: item.ts });
        if (res.ok) {
          const conflict = ignoredConflict(res.data, mine);
          if (conflict) return refuse(conflict);
          const next = newer();
          if (next) directPending.current[ck] = Object.assign(next, rebasePending(next, res.data.current));
          else delete directPending.current[ck];
          confirmCell(ck, item.ts);
          if (dirtyRef.current[ck] === undefined) putCell(item.participantId, item.stageIndex, res.data.current);
          setFailed((f) => omit(f, ck));
          setSaved((s) => ({ ...s, [item.participantId]: true }));
          scheduleRefresh();
        } else if (res.code === "conflict" && res.current) {
          refuse(res.current);
        } else if (!newer()) {
          // Dauerhafter Fehler (z.B. abgeschlossen, keine Berechtigung): nicht automatisch wiederholen
          delete directPending.current[ck];
          setFailed((f) => ({ ...f, [ck]: res.error }));
        }
      } catch {
        setFailed((f) => ({ ...f, [ck]: t("shooting.common.noConnection") }));
      }
    },
    [match.id, confirmCell, putCell, scheduleRefresh, t],
  );

  // Fallback ohne IndexedDB: beim Verlassen sofort senden, bei Wiederverbindung erneut versuchen,
  // und vor dem Schliessen warnen, solange etwas nicht gespeichert ist.
  useEffect(() => {
    const timers = directTimers.current;
    const pendingCells = directPending.current;
    const flushAll = () => Object.keys(pendingCells).forEach((ck) => void sendDirect(ck));
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (Object.keys(pendingCells).length === 0) return;
      flushAll();
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("online", flushAll);
    window.addEventListener("pagehide", flushAll);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("online", flushAll);
      window.removeEventListener("pagehide", flushAll);
      window.removeEventListener("beforeunload", onBeforeUnload);
      Object.values(timers).forEach(clearTimeout);
      flushAll();
    };
  }, [sendDirect]);

  // Bestätigungen und Fehler der Synchronisierung
  const onSyncEvent = useCallback(
    (ev: SyncEvent) => {
      if (ev.type === "cell") {
        // Anderer Tab, «Verwerfen» oder Entscheid im Sync-Panel
        if (ev.key !== storageKey) return;
        const stage: StoredStage = { shots: ev.shots, hits: ev.hits };
        if (ev.dirtyAt === null) return takeServer(ev.participantKey, ev.stageIndex, stage);
        const ck = cellKey(ev.participantKey, ev.stageIndex);
        if ((dirtyRef.current[ck] ?? 0) > ev.dirtyAt) return;
        lastChange.current[ck] = Date.now();
        updateDirty({ ...dirtyRef.current, [ck]: ev.dirtyAt });
        setFailed((f) => omit(f, ck));
        setConflicts((c) => omit(c, ck));
        return putCell(ev.participantKey, ev.stageIndex, stage);
      }
      if (ev.type !== "acked" && ev.type !== "failed") return;
      const op = ev.op;
      if (op.originKey !== storageKey) return;
      if (op.type === "saveStageResult") {
        const pk = op.uiParticipantKey ?? op.payload.participantKey;
        const ck = cellKey(pk, op.payload.stageIndex);
        if (ev.type === "acked") {
          confirmCell(ck, op.payload.clientUpdatedAt);
          // Der Server kann Werte begrenzt oder Lagen ergänzt haben: ab hier gilt dessen Stand
          if (ev.result.current && dirtyRef.current[ck] === undefined) putCell(pk, op.payload.stageIndex, ev.result.current);
          setFailed((f) => omit(f, ck));
          setSaved((s) => (s[pk] ? s : { ...s, [pk]: true }));
          scheduleRefresh();
        } else if ((dirtyRef.current[ck] ?? 0) <= op.payload.clientUpdatedAt) {
          // (sonst wartet schon eine neuere Eingabe, deren Antwort zählt)
          const stored = ev.result.code === "conflict" ? ev.result.current : undefined;
          if (stored) setConflicts((c) => ({ ...c, [ck]: { opKey: op.key, stored, mine: { shots: op.payload.shots, hits: op.payload.hits ?? null } } }));
          else setFailed((f) => ({ ...f, [ck]: ev.result.error ?? t("shooting.common.error") }));
        }
      } else if (op.type === "setMatchStatus") {
        statusPending.current = false;
        if (ev.type === "failed") setNotice(ev.result.error ? scoreErrorText(t, ev.result.error) : t("shooting.entry.statusNotSaved"));
        else if (isServerMatch) router.refresh();
      }
    },
    [storageKey, isServerMatch, router, confirmCell, putCell, scheduleRefresh, takeServer, t, updateDirty],
  );
  useSyncEvents(onSyncEvent);

  // Laufende Aktualisierung: Resultate der anderen übernehmen, solange der Durchgang offen und die Seite sichtbar ist
  const liveOn = livePageKey !== null && isServerMatch && ready && online && !finished && match.participants.length > 1;
  const refreshedFor = useRef<string | null>(null);
  const applyLive = useCallback(
    (res: Extract<LiveMatchResponse, { changed: true }>, startedAt: number) => {
      // Eigene Eingaben, die beim Start der Abfrage noch nicht bestätigt waren, fehlen in der Antwort womöglich
      const localCells = new Set([...Object.keys(dirtyRef.current), ...Object.entries(lastChange.current).filter(([, at]) => at >= startedAt).map(([ck]) => ck)]);
      const isLocal = (ck: string) => localCells.has(ck);
      const probe = mergeLive(cellsRef.current, res.participants, stages.length, isLocal);
      if (probe.changed) setCells((prev) => mergeLive(prev, res.participants, stages.length, isLocal));
      // Ausgelassene Serien beim nächsten Mal nochmals vergleichen
      liveVersion.current = probe.skipped ? null : res.version;
      if (persistView) {
        const view: ScoreMatch = { ...match, generatedAt: res.generatedAt, status: res.status, participants: match.participants.map((p) => ({ ...p, results: res.participants.find((x) => x.id === p.id)?.results ?? p.results })) };
        void upsertServerView(view, tenantId, userId).catch(() => undefined);
      }
      if (res.pageKey !== livePageKey && res.pageKey !== refreshedFor.current && !statusPending.current) {
        // Status, Bestätigung oder Zuordnung geändert: Seite nachladen (einmal pro Änderung)
        refreshedFor.current = res.pageKey;
        router.refresh();
      } else if (probe.changed) scheduleRefresh();
    },
    [livePageKey, match, persistView, router, scheduleRefresh, stages.length, tenantId, userId],
  );
  useEffect(() => {
    if (!liveOn || !match.id) return;
    const url = `/api/sync/match/${encodeURIComponent(match.id)}`;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    let stopped = false;
    const plan = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = stopped || document.hidden ? null : setTimeout(() => void poll(), ms);
    };
    const poll = async () => {
      if (running || stopped || document.hidden) return;
      running = true;
      let wait = LIVE_INTERVAL_MS;
      const startedAt = Date.now();
      try {
        const res = await fetch(liveVersion.current ? `${url}?v=${liveVersion.current}` : url, { credentials: "same-origin", cache: "no-store", signal: ctrl.signal });
        // Abgemeldet, Verein gewechselt oder Durchgang gelöscht: nicht weiter fragen
        if (res.status === 401 || res.status === 404) stopped = true;
        else if (!res.ok) wait = LIVE_RETRY_MS;
        else {
          const data = (await res.json()) as LiveMatchResponse;
          if (data.changed && !stopped) applyLive(data, startedAt);
        }
      } catch {
        wait = LIVE_RETRY_MS;
      } finally {
        running = false;
        plan(wait);
      }
    };
    const onVisible = () => {
      if (document.hidden) {
        if (timer) clearTimeout(timer);
        timer = null;
      } else void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    plan(LIVE_INTERVAL_MS);
    return () => {
      stopped = true;
      ctrl.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [liveOn, match.id, applyLive]);

  /** Fallback ohne IndexedDB (z.B. gesperrter Speicher): direkt per Server Action speichern. */
  const persistDirect = (participantId: string, stageIndex: number, list: number[], hits: Hits | null, ts: number, seen: StoredStage) => {
    if (!isServerMatch || !match.id) {
      setNotice(t("shooting.entry.localUnavailable"));
      return;
    }
    const ck = cellKey(participantId, stageIndex);
    directPending.current[ck] = { participantId, stageIndex, shots: list, hits, ts, ...nextPending(directPending.current[ck], seen) };
    clearTimeout(directTimers.current[ck]);
    directTimers.current[ck] = setTimeout(() => void sendDirect(ck), 500);
  };

  const setCurrent = ({ shots: list, hits }: StageEntry) => {
    const pId = activeP;
    const sIdx = activeS;
    const ck = cellKey(pId, sIdx);
    // Immer neuer als die letzte eigene Eingabe, auch bei verstellter Uhr oder zwei Tipps in derselben Millisekunde
    const ts = Math.max(clientNow(), (dirtyRef.current[ck] ?? 0) + 1);
    /** Was vor dieser Eingabe zu sehen war: Ausgangsstand für den Vergleich auf dem Server */
    const seen: StoredStage = { shots: entry.shots, hits: entry.hits };
    touched.current.add(ck);
    lastChange.current[ck] = ts;
    setCells((c) => ({
      shots: { ...c.shots, [pId]: stages.map((_, i) => (i === sIdx ? list : (c.shots[pId]?.[i] ?? []))) },
      hits: { ...c.hits, [pId]: stages.map((_, i) => (i === sIdx ? hits : (c.hits[pId]?.[i] ?? null))) },
    }));
    updateDirty({ ...dirtyRef.current, [ck]: ts });
    setFailed((f) => omit(f, ck));
    // Write-through: sofort dauerhaft lokal speichern und Übertragung einreihen
    recordShots(ctx, pId, sIdx, list, ts, hits, seen)
      .then(() => requestFlush())
      .catch(() => persistDirect(pId, sIdx, list, hits, ts, seen));
  };

  /** Konflikt entscheiden; «mine» sendet nochmals, mit dem eben gezeigten Stand als Ausgangsstand */
  const decide = async (ck: string, choice: "server" | "mine") => {
    const c = conflicts[ck];
    if (!c) return;
    if (c.opKey) {
      try {
        // Schon anderswo entschieden (z.B. im anderen Tab): Serverstand zeigen
        if (!(await resolveConflict(c.opKey, choice))) takeServer(ck.slice(0, ck.lastIndexOf("|")), Number(ck.slice(ck.lastIndexOf("|") + 1)), c.stored);
      } catch {
        return setNotice(t("shooting.entry.localUnavailable"));
      }
      // Ein wartender Abschluss des Durchgangs geht jetzt mit
      await flushOutbox({ force: true });
      return;
    }
    const item = directConflicts.current[ck];
    delete directConflicts.current[ck];
    if (!item) return;
    if (choice === "server") return takeServer(item.participantId, item.stageIndex, c.stored);
    setConflicts((all) => omit(all, ck));
    directPending.current[ck] = { ...item, origin: c.stored, sent: undefined, sentOnce: false };
    await sendDirect(ck);
  };

  const addShot = (v: number, hit: Hit | null = null) => {
    if (finished || locked || conflict || editChanged) return;
    if (editIndex !== null) {
      // Wert korrigieren: die Lage auf der Scheibe bleibt
      setEdit(null);
      if (current[editIndex] !== v) setCurrent(replaceShotValue(entry, editIndex, v));
      return;
    }
    if (stagePenalties.has(v)) {
      if (currentPenalties.length >= MAX_STAGE_PENALTIES) return;
      setCurrent(appendShot(entry, v, null));
      return;
    }
    if (currentFired.length >= stage.shots) return;
    setCurrent(appendShot(entry, v, hit));
    // Serie voll: automatisch zur nächsten unvollständigen Serie springen
    if (currentFired.length + 1 >= stage.shots) {
      const nextIdx = stages.findIndex((st, i) => i > activeS && firedIn(activeP, i) < st.shots);
      if (nextIdx !== -1) setTimeout(() => setActiveS(nextIdx), 350);
    }
  };
  const undo = () => {
    if (finished || locked || conflict || editChanged) return;
    if (decimal && decimalBuffer) return setDecimalBuffer("");
    if (editIndex !== null) return setEdit(null);
    if (current.length === 0) return;
    setCurrent(removeLastShot(entry));
  };
  const pushDecimal = (ch: string) => {
    if (ch === ".") {
      if (decimalBuffer.includes(".") || decimalBuffer === "") return;
      return setDecimalBuffer(decimalBuffer + ".");
    }
    const next = decimalBuffer + ch;
    // Vollständig, sobald eine Nachkommastelle da ist oder zwei Stellen vor dem Punkt (10)
    if (next.includes(".")) {
      if (next.split(".")[1]!.length >= 1) {
        const n = Number(next);
        setDecimalBuffer("");
        if (n <= stage.maxPerShot + 0.9) addShot(n);
      } else setDecimalBuffer(next);
    } else if (Number(next) > stage.maxPerShot || next.length >= 2) {
      // "10" → 10.0 direkt übernehmen, wenn kein Punkt kommt
      if (Number(next) <= stage.maxPerShot) setDecimalBuffer(next);
      else setDecimalBuffer("");
    } else setDecimalBuffer(next);
  };
  const commitDecimalBuffer = () => {
    if (!decimalBuffer) return;
    const n = Number(decimalBuffer);
    setDecimalBuffer("");
    if (Number.isFinite(n) && n <= stage.maxPerShot + 0.9) addShot(n);
  };

  const toggleStatus = () => {
    const next = finished ? "OPEN" : "FINISHED";
    const ts = clientNow();
    setNotice(null);
    statusPending.current = true;
    setStatus(next);
    onStatusChange?.(next);
    // Über die Outbox, damit der Status erst nach allen ausstehenden Schüssen gesetzt wird
    recordStatus(ctx, next, ts)
      .then(() => requestFlush(0))
      .catch(() => {
        if (!isServerMatch || !match.id) return setNotice(t("shooting.entry.statusLocalFailed"));
        start(async () => {
          try {
            const res = await setMatchStatusAction(match.id!, next);
            if (!res.ok) setNotice(scoreErrorText(t, res.error));
            router.refresh();
          } catch {
            setStatus(finished ? "FINISHED" : "OPEN");
            onStatusChange?.(finished ? "FINISHED" : "OPEN");
            setNotice(t("shooting.common.noConnectionRetryLater"));
          }
        });
      });
  };

  const remove = async () => {
    if (!(await confirmDialog({ title: t("shooting.entry.deleteConfirm"), message: isServerMatch ? t("club.trash.hint") : undefined, tone: "danger", confirmLabel: t("shooting.common.delete") }))) return;
    setNotice(null);
    let serverId = isServerMatch ? match.id : null;
    if (!isServerMatch) {
      const entry = await getMatchEntry(storageKey).catch(() => undefined);
      serverId = entry?.serverId ?? null;
      if (!serverId) {
        // Noch nicht übertragen: nur lokal verwerfen
        await discardMatch(storageKey).catch(() => undefined);
        window.location.assign(navigator.onLine ? "/scores" : "/offline");
        return;
      }
    }
    if (!navigator.onLine) {
      setNotice(t("shooting.entry.deleteOnlineOnly"));
      return;
    }
    start(async () => {
      // Lokale Kopie samt ausstehender Eingaben erst verwerfen, wenn der Server gelöscht hat:
      // schlägt das Löschen fehl, bleiben die noch nicht übertragenen Eingaben erhalten.
      const discardLocal = () => discardMatch(storageKey).catch(() => undefined);
      try {
        // Bei Erfolg leitet die Server Action auf /scores um; zurück kommt nur ein Fehler
        const res = await deleteMatchAction(serverId!);
        if (res && !res.ok) {
          setNotice(scoreErrorText(t, res.error));
          router.refresh();
        } else await discardLocal();
      } catch (e) {
        try {
          unstable_rethrow(e);
        } catch (redirect) {
          // Weiterleitung nach erfolgreichem Löschen
          await discardLocal();
          throw redirect;
        }
        setNotice(t("shooting.common.noConnectionRetryLater"));
        router.refresh();
      }
    });
  };

  const totals = useMemo(
    () =>
      Object.fromEntries(
        match.participants.map((p) => {
          // Nur mit Total importierte Serien (keine Einzelschüsse): gespeichertes Total anzeigen.
          const list = (shots[p.id] ?? []).map((arr, i) => (arr.length ? stageTotal(arr) : (importedTotal(p.results, i) ?? stageTotal(arr))));
          return [p.id, { total: Math.round(list.reduce((a, v) => a + v, 0) * 10) / 10, stages: list }];
        }),
      ),
    [shots, match.participants],
  );
  /** Serien nur mit Total (Import ohne Einzelschüsse) dürfen nicht wieder geöffnet werden: die nächste Eingabe würde das Total überschreiben. */
  const hasTotalsOnly = useMemo(() => match.participants.some((p) => p.results.some((r) => r.total > 0 && r.shots.length === 0)), [match.participants]);
  const leader = match.participants.reduce<{ id: string; total: number } | null>((best, p) => {
    const t = totals[p.id]!.total;
    return !best || t > best.total ? { id: p.id, total: t } : best;
  }, null);

  /** Zonen der aktiven Serie (nur Zonenwertung) und höchster Schusswert */
  const zones = useMemo(() => (zonesMode ? stageZones(stage) : []), [zonesMode, stage]);
  const topValue = maxShotValue(stage, match.program.scoringMode);

  const keypadValues = useMemo(() => {
    const max = Math.min(stage.maxPerShot, 12);
    return Array.from({ length: max + 1 }, (_, i) => max - i);
  }, [stage.maxPerShot]);

  /** Speicherstand pro Teilnehmer */
  const participantState = (pid: string): "failed" | "pending" | "saved" | null => {
    const prefix = `${pid}|`;
    if ([...Object.keys(failed), ...Object.keys(conflicts)].some((k) => k.startsWith(prefix))) return "failed";
    if (Object.keys(dirty).some((k) => k.startsWith(prefix))) return "pending";
    return saved[pid] ? "saved" : null;
  };
  const activeCell = cellKey(activeP, activeS);
  /** Schuss antippen, um den Wert zu korrigieren */
  const canEditShots = ringMode && !finished && !locked && !conflict;
  /** Eingabe auf der Scheibe; beim Korrigieren immer das Tastenfeld */
  const showTarget = ringMode && entryMode === "target" && editIndex === null;
  /** Trefferbilder des gewählten Teilnehmers, je Serie mit mindestens einer Lage */
  const patterns = stages.flatMap((st, i) => {
    const list = cells.hits[activeP]?.[i];
    return list?.some((h) => h !== null) ? [{ key: `${activeP}-${i}`, title: st.name, hits: list, maxPerShot: st.maxPerShot, shotCount: shots[activeP]?.[i]?.length ?? 0 }] : [];
  });

  return (
    <div className="space-y-5">
      {/* Stand */}
      <Card className="animate-rise overflow-hidden">
        <div className="divide-y divide-line">
          {match.participants.map((p) => {
            const tot = totals[p.id]!;
            const isLeader = finished && leader?.id === p.id && match.participants.length > 1;
            const st = participantState(p.id);
            return (
              <button key={p.id} type="button" onClick={() => setActiveP(p.id)}
                className={cn("flex w-full items-center gap-3 px-4 py-3 text-left transition-colors", activeP === p.id ? "bg-surface-2" : "hover:bg-surface-2/60")}>
                <Avatar name={p.name} src={p.avatarUrl} size={40} tone={p.isGuest ? "guest" : "ink"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium truncate">{p.name}{isLeader ? <Trophy className="h-4 w-4 text-accent" /> : null}{p.isMe ? <span className="text-xs text-ink-3">{t("shooting.common.me")}</span> : null}</span>
                  <span className="flex gap-1 mt-1 flex-wrap">
                    {tot.stages.map((sv, i) => (
                      <span key={i} className={cn("rounded-md px-1.5 py-0.5 text-[11px] tabular-nums", firedIn(p.id, i) >= stages[i]!.shots ? "bg-ink/10 text-ink" : "bg-surface-2 text-ink-3")}>{formatScore(sv, decimal)}</span>
                    ))}
                  </span>
                  {st ? (
                    <span className={cn("mt-1 flex items-center gap-1 text-[11px]", st === "failed" ? "text-accent" : st === "pending" ? (online ? "text-ink-3" : "text-warn") : "text-ok")}>
                      {st === "failed" ? <><AlertTriangle className="h-3 w-3" /> {t("shooting.entry.state.failed")}</>
                        : st === "pending" ? (online ? <><Loader2 className="h-3 w-3 animate-spin" /> {t("shooting.entry.state.saving")}</> : <><CloudOff className="h-3 w-3" /> {t("shooting.entry.state.waiting")}</>)
                        : <><Check className="h-3 w-3" /> {t("shooting.entry.state.saved")}</>}
                    </span>
                  ) : null}
                </span>
                <span className="text-right">
                  <span className="block text-2xl font-semibold tabular-nums leading-none">{formatScore(tot.total, decimal)}</span>
                  <span className="block text-[11px] text-ink-3 mt-1">{t("shooting.common.ofMax", { max: match.program.totals.max })}</span>
                </span>
              </button>
            );
          })}
        </div>
        {liveOn ? <p className="border-t border-line px-4 py-2 text-xs text-ink-3">{t("shooting.hits.live")}</p> : null}
      </Card>

      {/* Konflikte in anderen Serien */}
      {Object.keys(conflicts).filter((ck) => ck !== activeCell).map((ck) => {
        const pid = ck.slice(0, ck.lastIndexOf("|"));
        const sIdx = Number(ck.slice(ck.lastIndexOf("|") + 1));
        return (
          <Button key={ck} type="button" variant="secondary" className="h-auto min-h-11 w-full justify-start whitespace-normal py-2 text-left" onClick={() => { setActiveP(pid); setActiveS(sIdx); }}>
            <AlertTriangle className="h-4 w-4 shrink-0 text-warn" aria-hidden /> {t("shooting.conflict.jump", { name: match.participants.find((p) => p.id === pid)?.name ?? "", stage: stages[sIdx]?.name ?? "" })}
          </Button>
        );
      })}

      {/* Serien-Navigation */}
      <div className="animate-rise [animation-delay:60ms]">
        <div className="flex items-center justify-between mb-2">
          <button type="button" onClick={() => setActiveS((s) => Math.max(0, s - 1))} disabled={activeS === 0} aria-label={t("shooting.entry.prevStage")} className="press h-11 w-11 rounded-full hover:bg-surface-2 disabled:opacity-30 flex items-center justify-center"><ChevronLeft className="h-5 w-5" /></button>
          <div className="text-center">
            <div className="font-semibold">{stage.name}</div>
            <div className="text-xs text-ink-3">{stage.distanceM} m · {tCount(t, "shooting.common.shots", stage.shots)}{stage.position ? ` · ${positionText(t, stage.position)}` : ""}{stage.timeLimitSec ? ` · ${stage.timeLimitSec} s` : ""}</div>
            {stage.note ? <div className="text-xs text-ink-3 mt-0.5">{stage.note}</div> : null}
          </div>
          <button type="button" onClick={() => setActiveS((s) => Math.min(stages.length - 1, s + 1))} disabled={activeS === stages.length - 1} aria-label={t("shooting.entry.nextStage")} className="press h-11 w-11 rounded-full hover:bg-surface-2 disabled:opacity-30 flex items-center justify-center"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="flex gap-1 justify-center">
          {stages.map((st, i) => {
            const done = firedIn(activeP, i) >= st.shots;
            return <button key={i} type="button" onClick={() => setActiveS(i)} aria-label={st.name} className={cn("h-1.5 rounded-full transition-all", i === activeS ? "w-6 bg-ink" : done ? "w-3 bg-ink/40" : "w-3 bg-line")} />;
          })}
        </div>
      </div>

      {/* Zeitnehmung */}
      {!finished && !locked ? <StageTimer key={`${activeS}-${stage.timeLimitSec ?? 0}`} timeLimitSec={stage.timeLimitSec} locale={locale} /> : null}

      {/* Schüsse */}
      <Card className="animate-rise [animation-delay:120ms] p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-ink-3">{t("shooting.entry.shotOf", { name: participant.name, n: Math.min(currentFired.length + 1, stage.shots), total: stage.shots })}</span>
          <span className="text-sm font-semibold tabular-nums">{formatScore(current.length ? stageTotal(current) : (importedTotal(participant.results, activeS) ?? stageTotal(current)), decimal)}{hits ? ` / ${stage.shots}` : ` / ${stage.shots * (zonesMode ? topValue : stage.maxPerShot)}`}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 min-h-10">
          {Array.from({ length: stage.shots }, (_, i) => {
            const v = currentFired[i];
            const isNext = i === currentFired.length;
            if (zonesMode && v !== undefined) {
              const z = zoneForValue(stage, v);
              return (
                <span key={i} title={z ? `${z.label} (${formatZonePoints(v)})` : formatZonePoints(v)}
                  className={cn("animate-pop flex h-10 min-w-10 px-2 items-center justify-center rounded-xl text-sm font-semibold border border-transparent",
                    v < 0 ? "bg-danger/15 text-danger" : v >= topValue ? "bg-ink text-bg" : v === 0 ? "bg-surface-2 text-ink-3" : "bg-ink/10")}>
                  {z?.key ?? formatZonePoints(v)}
                </span>
              );
            }
            const editing = i === editIndex;
            const chip = cn("flex px-2 items-center justify-center rounded-xl text-sm font-semibold tabular-nums border", canEditShots ? "h-11 min-w-11" : "h-10 min-w-10",
                v !== undefined ? (hits ? (v ? "animate-pop bg-ok/15 text-ok border-transparent" : "animate-pop bg-accent-soft text-accent border-transparent") : v >= stage.maxPerShot ? "animate-pop bg-ink text-bg border-ink" : v >= stage.maxPerShot - 1 ? "animate-pop bg-ink/10 border-transparent" : "animate-pop bg-surface-2 border-transparent")
                  : isNext && !finished ? "border-dashed border-ink/40 text-ink-3" : "border-dashed border-line text-transparent",
                editing && "outline-2 outline-offset-2 outline-accent");
            if (canEditShots && v !== undefined) {
              return (
                <button key={i} type="button" className={cn("press", chip)} aria-pressed={editing} aria-label={t("shooting.hits.editAria", { n: i + 1, value: formatScore(v, decimal) })}
                  onClick={() => { setDecimalBuffer(""); setEdit(editing ? null : { cell: activeCell, index: i, shots: current }); }}>
                  {editing && decimalBuffer ? decimalBuffer : formatScore(v, decimal)}
                </button>
              );
            }
            return (
              <span key={i} className={chip}>
                {v !== undefined ? (hits ? (v ? "✓" : "✗") : formatScore(v, decimal)) : isNext && editIndex === null && decimal && decimalBuffer ? decimalBuffer : "·"}
              </span>
            );
          })}
        </div>
        {currentPenalties.length ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={t("shooting.entry.penaltiesAria")}>
            <span className="text-xs text-ink-3">{t("shooting.entry.penalties")}</span>
            {currentPenalties.map((v, i) => {
              const z = zoneForValue(stage, v);
              return (
                <span key={i} title={z ? `${z.label} (${formatZonePoints(v)})` : formatZonePoints(v)} className="animate-pop flex h-8 min-w-8 items-center justify-center gap-1 rounded-xl border border-dashed border-danger/40 bg-danger/10 px-2 text-xs font-semibold text-danger">
                  {z?.key ?? ""} <span className="tabular-nums">{formatZonePoints(v)}</span>
                </span>
              );
            })}
          </div>
        ) : null}
        {canEditShots && current.length > 0 && editIndex === null ? <p className="mt-2 text-xs text-ink-3">{t("shooting.hits.editHint")}</p> : null}
        <div className="mt-2 min-h-4 text-[11px] text-ink-3 text-right" aria-live="polite">
          {conflict ? (
            <span className="inline-flex items-center gap-1 text-accent"><AlertTriangle className="h-3 w-3" /> {t("shooting.entry.state.failed")}</span>
          ) : failed[activeCell] ? (
            <span className="inline-flex items-center gap-1 text-accent"><AlertTriangle className="h-3 w-3" /> {t("shooting.entry.notSavedWith", { error: scoreErrorText(t, failed[activeCell]) })}</span>
          ) : dirty[activeCell] !== undefined ? (
            online ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> {t("shooting.entry.saving")}</span>
              : <span className="inline-flex items-center gap-1 text-warn"><CloudOff className="h-3 w-3" /> {t("shooting.entry.savedOnDevice")}</span>
          ) : saved[activeP] ? (
            <span className="inline-flex items-center gap-1 text-ok"><Check className="h-3 w-3" /> {t("shooting.entry.saved")}</span>
          ) : null}
        </div>
      </Card>

      {conflict ? <StageConflictCard key={JSON.stringify(conflict.stored)} title={`${participant.name} · ${stage.name}`} stage={stage} mode={mode} stored={conflict.stored} mine={conflict.mine} onDecide={(choice) => decide(activeCell, choice)} locale={locale} /> : null}
      {!conflict && !finished && !locked && editChanged ? (
        <Alert tone="warn">
          <span className="flex items-center justify-between gap-3">
            {t("shooting.hits.editChanged")}
            <Button type="button" variant="secondary" size="sm" className="h-11 shrink-0" onClick={() => { setDecimalBuffer(""); setEdit(null); }}>{t("shooting.hits.ok")}</Button>
          </span>
        </Alert>
      ) : null}

      {/* Eingabe */}
      {!finished && locked ? (
        <Alert tone="info" title={t("shooting.entry.lockedTitle")}>{t("shooting.entry.lockedText", { name: participant.name })}</Alert>
      ) : null}
      {!finished && !locked && !conflict && !editChanged ? (
        <div className="animate-rise [animation-delay:180ms]">
          {editIndex !== null ? (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-control bg-accent-soft px-3.5 py-1 text-sm">
              <span role="status">{t(entry.hits?.[editIndex] ? "shooting.hits.editingWithPosition" : "shooting.hits.editing", { n: editIndex + 1, value: formatScore(current[editIndex]!, decimal) })}</span>
              <Button type="button" variant="ghost" size="sm" className="h-11 shrink-0" onClick={() => { setDecimalBuffer(""); setEdit(null); }}>{t("shooting.hits.cancel")}</Button>
            </div>
          ) : ringMode ? (
            <Segmented label={t("shooting.hits.modeLabel")} className="mb-3 [&_button]:h-11" value={entryMode} onChange={(m) => {
              setDecimalBuffer("");
              setEntryMode(m);
              // Auf dem Handy läge die Scheibe sonst unter der Navigation.
              if (m === "target") requestAnimationFrame(() => entryArea.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
            }}
              options={[
                { value: "keypad", label: t("shooting.hits.modeKeypad"), icon: <Grid3x3 className="h-4 w-4" aria-hidden /> },
                { value: "target", label: t("shooting.hits.modeTarget"), icon: <Crosshair className="h-4 w-4" aria-hidden /> },
              ]} />
          ) : null}
          {showTarget ? (
            <div ref={entryArea} className="space-y-3">
              <TargetEntry key={activeCell} maxPerShot={stage.maxPerShot} decimal={decimal} hits={entry.hits ?? NO_HITS} full={currentFired.length >= stage.shots} locale={locale}
                onPlace={(value, hit) => { tap(); addShot(value, hit); }} />
              <Key onClick={undo} disabled={current.length === 0} variant="secondary" className="w-full"><Delete className="h-5 w-5" /> {t("shooting.entry.undo")}</Key>
            </div>
          ) : zonesMode ? (
            <div className="grid grid-cols-2 gap-2">
              {zones.map((z) => (
                <Key key={z.key} onClick={() => addShot(z.points)} label={t(z.penalty ? "shooting.entry.zoneAriaPenalty" : "shooting.entry.zoneAria", { label: z.label, points: formatZonePoints(z.points) })}
                  className={cn("h-20 flex-col gap-0.5 px-2",
                    z.points < 0 ? cn("bg-danger/15 text-danger border-danger/30", z.penalty && "border-dashed") : z.points === topValue ? "bg-ink text-bg" : z.points === 0 ? "bg-surface-2 text-ink-3" : "bg-surface border-line hover:bg-surface-2")}>
                  <span className="flex items-baseline gap-2 leading-none"><span>{z.key}</span><span className="text-lg tabular-nums">{formatZonePoints(z.points)}</span></span>
                  <span className="max-w-full truncate text-xs font-medium leading-tight opacity-90">{z.penalty ? t("shooting.entry.zoneNoShot", { label: z.label }) : z.label}</span>
                </Key>
              ))}
              <Key onClick={undo} className={cn("bg-surface", zones.length % 2 === 0 && "col-span-2")} variant="secondary"><Delete className="h-5 w-5" /> {t("shooting.entry.undo")}</Key>
            </div>
          ) : hits ? (
            <div className="grid grid-cols-2 gap-2">
              <Key onClick={() => addShot(1)} className="h-20 bg-ok/15 text-ok text-xl">{t("shooting.entry.hit")}</Key>
              <Key onClick={() => addShot(0)} className="h-20 bg-accent-soft text-accent text-xl">{t("shooting.entry.miss")}</Key>
              <Key onClick={undo} className="col-span-2 bg-surface" variant="secondary"><Delete className="h-5 w-5" /> {t("shooting.entry.undo")}</Key>
            </div>
          ) : decimal ? (
            <div className="grid grid-cols-3 gap-2">
              {["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0"].map((k) => (
                <Key key={k} onClick={() => pushDecimal(k)}>{k}</Key>
              ))}
              <Key onClick={undo} variant="secondary" label={t("shooting.entry.undo")}><Delete className="h-5 w-5" /></Key>
              <Key onClick={() => { setDecimalBuffer(""); addShot(stage.maxPerShot + 0.9); }} className="col-span-2 bg-ink text-bg">{t("shooting.entry.mouche", { value: `${stage.maxPerShot}.9` })}</Key>
              <Key onClick={commitDecimalBuffer} variant="secondary" disabled={!decimalBuffer}>{t("shooting.common.ok")}</Key>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {keypadValues.map((v) => (
                <Key key={v} onClick={() => addShot(v)} className={cn(v === stage.maxPerShot && "bg-ink text-bg col-span-2", v === 0 && "text-ink-3")}>{v}</Key>
              ))}
              {stage.maxPerShot > 12 ? <ManualInput max={stage.maxPerShot} onAdd={addShot} label={t("shooting.entry.enterValue")} okLabel={t("shooting.common.ok")} /> : null}
              <Key onClick={undo} variant="secondary" label={t("shooting.entry.undo")} className={cn(keypadValues.length % 4 === 1 ? "col-span-2" : "")}><Delete className="h-5 w-5" /></Key>
            </div>
          )}
        </div>
      ) : null}

      {notice ? <Alert tone="info">{notice}</Alert> : null}

      {/* Aktionen */}
      <div className="animate-rise [animation-delay:240ms] flex flex-col gap-2 pt-2">
        {match.canEdit && finished && hasTotalsOnly ? (
          <p className="text-center text-xs text-ink-3">{t("shooting.entry.totalsOnly")}</p>
        ) : match.canEdit ? (
          <Button type="button" variant={finished ? "secondary" : "primary"} size="lg" disabled={pending} onClick={toggleStatus}>
            {finished ? <><Unlock className="h-4 w-4" /> {t("shooting.entry.reopen")}</> : <><Lock className="h-4 w-4" /> {t("shooting.entry.finish")}</>}
          </Button>
        ) : null}
        {match.canDelete ? (
          <Button type="button" variant="ghost" size="sm" disabled={pending} className="text-ink-3" onClick={() => void remove()}>
            <Trash2 className="h-4 w-4" /> {t("shooting.common.delete")}
          </Button>
        ) : null}
      </div>

      {/* Trefferbild je Serie */}
      {patterns.length ? (
        <section>
          <SectionTitle>{match.participants.length > 1 ? t("shooting.hits.titleOf", { name: participant.name }) : t("shooting.hits.title")}</SectionTitle>
          <div className="space-y-3">
            {patterns.map((p) => <HitPatternCard key={p.key} pattern={p} locale={locale} />)}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Key({ children, onClick, className, variant = "primary", disabled, label }: { children: React.ReactNode; onClick: () => void; className?: string; variant?: "primary" | "secondary"; disabled?: boolean; label?: string }) {
  const customBg = /\bbg-/.test(className ?? "");
  return (
    <button type="button" aria-label={label} onClick={() => { tap(); onClick(); }} disabled={disabled}
      className={cn("press h-14 rounded-2xl text-2xl font-semibold tabular-nums flex items-center justify-center gap-2 select-none touch-manipulation disabled:opacity-40 border border-transparent",
        variant === "primary" ? (customBg ? "" : "bg-surface border-line hover:bg-surface-2") : "bg-surface-2 text-ink-2 text-base", className)}>
      {children}
    </button>
  );
}

function ManualInput({ max, onAdd, label, okLabel }: { max: number; onAdd: (v: number) => void; label: string; okLabel: string }) {
  const [v, setV] = useState("");
  return (
    <form className="col-span-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= max) { tap(); onAdd(n); setV(""); } }}>
      <input value={v} onChange={(e) => setV(e.target.value)} type="number" inputMode="numeric" min={0} max={max} placeholder={`0–${max}`} aria-label={label} className="flex-1 h-14 rounded-2xl border border-line bg-surface px-4 text-2xl tabular-nums focus:outline-none focus:border-ink" />
      <button type="submit" className="press h-14 px-5 rounded-2xl bg-ink text-bg font-semibold">{okLabel}</button>
    </form>
  );
}
