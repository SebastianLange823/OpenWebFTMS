"use client";

export type AppSection = "training" | "workouts" | "history" | "profile" | "anleitung" | "impressum";

export interface AppNavigationProps {
  readonly activeSection: AppSection;
  readonly isRecording: boolean;
  readonly workoutCount: number;
  readonly historyCount: number;
  readonly hasCrashDraft: boolean;
  readonly onSelectSection: (section: AppSection) => void;
}

export function AppNavigation(props: AppNavigationProps) {
  const {
    activeSection,
    isRecording,
    workoutCount,
    historyCount,
    hasCrashDraft,
    onSelectSection,
  } = props;

  const items: readonly {
    readonly id: AppSection;
    readonly label: string;
  }[] = [
    { id: "training", label: "Training" },
    { id: "workouts", label: "Workouts" },
    { id: "history", label: "Historie" },
    { id: "profile", label: "Profil" },
  ];

  return (
    <nav
      aria-label="Hauptnavigation"
      className="inline-flex w-full overflow-x-auto rounded-none border-t border-[#e5e5e7] bg-[#f2f2f3] p-1 sm:w-auto sm:rounded-full sm:border dark:border-[#2a2c35] dark:bg-[#1f2128]"
    >
      {items.map((item) => {
        const isActive = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => onSelectSection(item.id)}
            className={`inline-flex min-h-10 flex-1 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition sm:flex-initial sm:px-4 sm:text-sm ${
              isActive
                ? "bg-[#141414] text-white shadow-xs dark:bg-[#f4f4f5] dark:text-[#141414]"
                : "text-[#52525b] hover:bg-white/70 hover:text-[#141414] dark:text-[#9ca3af] dark:hover:bg-[#2a2c35] dark:hover:text-[#f4f4f5]"
            }`}
          >
            {item.id === "training" && (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 17l5-8 4 5 4-6 3 9" />
              </svg>
            )}
            {item.id === "workouts" && (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 19h16" />
                <path d="M6 15V9" />
                <path d="M10 15V5" />
                <path d="M14 15v-4" />
                <path d="M18 15V7" />
              </svg>
            )}
            {item.id === "history" && (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
                <path d="M12 7v5l3 2" />
              </svg>
            )}
            {item.id === "profile" && (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" />
              </svg>
            )}

            <span>{item.label}</span>

            {item.id === "training" && isRecording && (
              <span
                title="Aufzeichnung läuft"
                className="h-2 w-2 rounded-full bg-[#f26419] dark:bg-[#fb923c]"
              />
            )}

            {item.id === "workouts" && workoutCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                  isActive
                    ? "bg-white/20 text-white dark:bg-[#141414]/15 dark:text-[#141414]"
                    : "bg-white text-[#737373] dark:bg-[#17181d] dark:text-[#9ca3af]"
                }`}
              >
                {workoutCount}
              </span>
            )}

            {item.id === "history" && (hasCrashDraft || historyCount > 0) && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                  hasCrashDraft
                    ? "bg-[#f26419] text-white"
                    : isActive
                      ? "bg-white/20 text-white dark:bg-[#141414]/15 dark:text-[#141414]"
                      : "bg-white text-[#737373] dark:bg-[#17181d] dark:text-[#9ca3af]"
                }`}
              >
                {hasCrashDraft ? "!" : historyCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
