"use client";

import { useState } from "react";
import {
  isSessionIncomplete,
  type TrainingSession,
} from "../../domain/entities/TrainingSession";
import { SessionComparisonView } from "./SessionComparisonView";
import { SessionDetailView } from "./SessionDetailView";

export interface SessionHistoryPanelProps {
  readonly sessions: readonly TrainingSession[];
  readonly crashDraft: TrainingSession | null;
  readonly ftpWatts: number;
  readonly supportedFormats: readonly { readonly formatId: string; readonly label: string }[];
  readonly onExport: (session: TrainingSession, formatId: string) => void;
  readonly onDelete: (sessionId: string) => void;
  readonly onSaveDraft: () => void;
  readonly onDiscardDraft: () => void;
  readonly onResumeSession: (session: TrainingSession, source: "draft" | "history") => void;
}

type HistoryViewState =
  | { readonly mode: "list" }
  | { readonly mode: "detail"; readonly sessionId: string }
  | { readonly mode: "compare"; readonly idA: string; readonly idB: string };

export function SessionHistoryPanel(props: SessionHistoryPanelProps) {
  const {
    sessions,
    crashDraft,
    ftpWatts,
    supportedFormats,
    onExport,
    onDelete,
    onSaveDraft,
    onDiscardDraft,
    onResumeSession,
  } = props;

  const [viewState, setViewState] = useState<HistoryViewState>({ mode: "list" });
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  if (viewState.mode === "detail") {
    const targetSession = sessions.find((s) => s.id === viewState.sessionId);
    if (targetSession) {
      return (
        <SessionDetailView
          session={targetSession}
          ftpWatts={ftpWatts}
          supportedFormats={supportedFormats}
          onBack={() => setViewState({ mode: "list" })}
          onExport={onExport}
        />
      );
    }
  }

  if (viewState.mode === "compare") {
    const sessionA = sessions.find((s) => s.id === viewState.idA);
    const sessionB = sessions.find((s) => s.id === viewState.idB);
    if (sessionA && sessionB) {
      return (
        <SessionComparisonView
          sessionA={sessionA}
          sessionB={sessionB}
          onBack={() => setViewState({ mode: "list" })}
        />
      );
    }
  }

  const toggleCompareSelection = (sessionId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(sessionId)) {
        return prev.filter((id) => id !== sessionId);
      }
      if (prev.length >= 2) {
        return [prev[1]!, sessionId];
      }
      return [...prev, sessionId];
    });
  };

  const handleCompareClick = () => {
    if (selectedCompareIds.length === 2) {
      setViewState({
        mode: "compare",
        idA: selectedCompareIds[0]!,
        idB: selectedCompareIds[1]!,
      });
    }
  };

  return (
    <section className="space-y-4 rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
            Lokale Trainingshistorie (IndexedDB)
          </h2>
          <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
            Statistiken ansehen oder zwei Trainings zum direkten Vergleich markieren.
          </p>
        </div>

        {sessions.length >= 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1 font-mono text-xs text-[#5f6368] dark:border-[#3c4043] dark:bg-[#121316] dark:text-[#9aa0a6]">
              {selectedCompareIds.length}/2 ausgewählt
            </span>
            {selectedCompareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCompareIds([])}
                className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] px-3.5 py-1.5 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:text-[#9aa0a6]"
              >
                Auswahl aufheben
              </button>
            )}
            <button
              type="button"
              disabled={selectedCompareIds.length !== 2}
              onClick={handleCompareClick}
              className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-[#f26419] disabled:cursor-not-allowed disabled:bg-[#f2f2f3] disabled:text-[#a1a1aa] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c] dark:disabled:bg-[#262933] dark:disabled:text-[#52525b]"
            >
              2 Trainings vergleichen
            </button>
          </div>
        )}
      </div>

      {crashDraft && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#fed7aa] bg-[#fff4ed] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#7c2d12] dark:bg-[#431407]/40">
          <div>
            <p className="text-sm font-medium text-[#c2410c] dark:text-[#fdba74]">
              Unterbrochene Einheit gefunden ({crashDraft.samples.length} Messpunkte ·{" "}
              {Math.floor(crashDraft.elapsedSeconds / 60)}:
              {String(crashDraft.elapsedSeconds % 60).padStart(2, "0")} min)
            </p>
            <p className="text-xs text-[#c2410c]/80 dark:text-[#fdba74]/80">
              Gestartet am {new Date(crashDraft.startedAtIso).toLocaleString("de-DE")}
              {crashDraft.workoutName ? ` · Workout: ${crashDraft.workoutName}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onResumeSession(crashDraft, "draft")}
              className="min-h-10 touch-manipulation rounded-full bg-[#f26419] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#d9530f] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
            >
              Training fortsetzen
            </button>
            <button
              type="button"
              onClick={onSaveDraft}
              className="min-h-10 touch-manipulation rounded-full border border-[#fed7aa] bg-white px-4 py-2 text-xs font-medium text-[#c2410c] hover:bg-[#fff4ed] dark:border-[#7c2d12] dark:bg-[#17181d] dark:text-[#fdba74]"
            >
              In Historie parken
            </button>
            <button
              type="button"
              onClick={onDiscardDraft}
              className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-white px-4 py-2 text-xs font-medium text-[#737373] hover:bg-[#f2f2f3] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#9ca3af]"
            >
              Verwerfen
            </button>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#dadce0] p-6 text-center text-sm text-[#5f6368] dark:border-[#3c4043] dark:text-[#9aa0a6]">
          Noch keine abgeschlossenen Fahrten gespeichert. Verbinde deinen Trainer oder starte den
          Simulator und beginne eine Aufzeichnung.
        </p>
      ) : (
        <ul className="-mx-3.5 divide-y divide-[#e8eaed] overflow-hidden border-y border-[#dadce0] sm:mx-0 sm:rounded-xl sm:border dark:divide-[#3c4043] dark:border-[#3c4043]">
          {sessions.map((session) => {
            const compareIdx = selectedCompareIds.indexOf(session.id);
            const isChecked = compareIdx !== -1;
            const incomplete = isSessionIncomplete(session);

            return (
              <li
                key={session.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                  isChecked
                    ? "bg-[#fff4ed]/80 dark:bg-[#431407]/30"
                    : "bg-[#f7f7f8]/70 dark:bg-[#1f2128]/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  {sessions.length >= 2 && (
                    <label className="mt-0.5 flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleCompareSelection(session.id)}
                        aria-label={`Training vom ${new Date(session.startedAtIso).toLocaleString("de-DE")} zum Vergleich markieren`}
                        className="h-5 w-5 accent-[#f26419] dark:accent-[#fb923c]"
                      />
                      {isChecked && (
                        <span className="rounded-full bg-[#f26419] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#fb923c] dark:text-[#141414]">
                          {compareIdx === 0 ? "A" : "B"}
                        </span>
                      )}
                    </label>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-[#141414] dark:text-[#f4f4f5]">
                        {new Date(session.startedAtIso).toLocaleString("de-DE")} ·{" "}
                        <span className="text-[#f26419] dark:text-[#fb923c]">
                          {session.trainerName}
                        </span>
                      </p>
                      {incomplete && (
                        <span className="rounded-full border border-[#fed7aa] bg-[#fff4ed] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/60 dark:text-[#fdba74]">
                          Nicht abgeschlossen
                        </span>
                      )}
                      {session.workoutName && (
                        <span className="rounded-full border border-[#e5e5e7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525b] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#d4d4d8]">
                          {session.workoutName}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      {session.elapsedSeconds}s · {(session.totalDistanceMeters / 1000).toFixed(2)}{" "}
                      km · Ø {session.averagePowerWatts} W (Max {session.maxPowerWatts} W) · Ø{" "}
                      {session.averageCadenceRpm} RPM
                      {session.averageHeartRateBpm !== undefined &&
                        ` · ♥ Ø ${session.averageHeartRateBpm} bpm (Max ${session.maxHeartRateBpm ?? session.averageHeartRateBpm})`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {incomplete && (
                    <button
                      type="button"
                      onClick={() => onResumeSession(session, "history")}
                      className="min-h-10 touch-manipulation rounded-full bg-[#f26419] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#d9530f] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
                    >
                      Fortsetzen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewState({ mode: "detail", sessionId: session.id })}
                    className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#f26419] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
                  >
                    Statistik
                  </button>
                  {supportedFormats.map((fmt) => (
                    <button
                      key={fmt.formatId}
                      type="button"
                      onClick={() => onExport(session, fmt.formatId)}
                      className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-white px-3.5 py-1.5 text-xs font-medium uppercase text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5] dark:hover:border-[#fb923c] dark:hover:text-[#fb923c]"
                    >
                      .{fmt.formatId}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCompareIds((prev) => prev.filter((id) => id !== session.id));
                      onDelete(session.id);
                    }}
                    className="min-h-10 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-1.5 text-xs font-medium text-[#c5221f] transition hover:bg-[#f9dedc] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82] dark:hover:bg-[#4e1a17]"
                  >
                    Löschen
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
