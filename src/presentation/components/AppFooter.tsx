"use client";

import Link from "next/link";

export interface AppFooterProps {
  readonly isGuideActive?: boolean | undefined;
  readonly isImpressumActive?: boolean | undefined;
  readonly onOpenGuide?: (() => void) | undefined;
  readonly onOpenImpressum?: (() => void) | undefined;
}

const BUTTON_BASE =
  "min-h-10 touch-manipulation rounded-full border px-4 py-1.5 text-xs font-medium transition";
const BUTTON_ACTIVE =
  "border-[#141414] bg-[#141414] text-white dark:border-[#f4f4f5] dark:bg-[#f4f4f5] dark:text-[#141414]";
const BUTTON_IDLE =
  "border-[#e5e5e7] bg-[#f7f7f8] text-[#141414] hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c] dark:hover:text-[#fb923c]";

export function AppFooter(props: AppFooterProps) {
  const {
    isGuideActive = false,
    isImpressumActive = false,
    onOpenGuide,
    onOpenImpressum,
  } = props;

  return (
    <footer className="mt-4 border-t border-[#e5e5e7] bg-white px-3 py-3.5 text-xs text-[#737373] sm:mt-8 sm:px-6 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#9ca3af]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#141414] dark:text-[#f4f4f5]">OpenWebFTMS</span>
          <span aria-hidden="true">·</span>
          <span className="rounded-full border border-[#fed7aa] bg-[#fff4ed] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]">
            AGPLv3 + CLA
          </span>
          <span aria-hidden="true">·</span>
          <span>Local-First PWA · Keine Server-Speicherung</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenGuide ? (
            <button
              type="button"
              onClick={onOpenGuide}
              aria-current={isGuideActive ? "page" : undefined}
              className={`${BUTTON_BASE} ${isGuideActive ? BUTTON_ACTIVE : BUTTON_IDLE}`}
            >
              Anleitung
            </button>
          ) : (
            <Link
              href="/anleitung"
              aria-current={isGuideActive ? "page" : undefined}
              className={`inline-flex items-center ${BUTTON_BASE} ${isGuideActive ? BUTTON_ACTIVE : BUTTON_IDLE}`}
            >
              Anleitung
            </Link>
          )}

          {onOpenImpressum ? (
            <button
              type="button"
              onClick={onOpenImpressum}
              aria-current={isImpressumActive ? "page" : undefined}
              className={`${BUTTON_BASE} ${isImpressumActive ? BUTTON_ACTIVE : BUTTON_IDLE}`}
            >
              Impressum &amp; Lizenz
            </button>
          ) : (
            <Link
              href="/impressum"
              aria-current={isImpressumActive ? "page" : undefined}
              className={`inline-flex items-center ${BUTTON_BASE} ${isImpressumActive ? BUTTON_ACTIVE : BUTTON_IDLE}`}
            >
              Impressum &amp; Lizenz
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
