"use client";

export interface BrowserCompatibilityBannerProps {
  readonly webBluetoothSupported: boolean;
  readonly headline: string;
  readonly guidance: string;
}

export function BrowserSupportBanner(props: BrowserCompatibilityBannerProps) {
  if (props.webBluetoothSupported) {
    return null;
  }

  return (
    <div
      role="alert"
      className="rounded-none border-x-0 border-y border-[#f9ab00]/40 bg-[#fef7e0] p-3.5 text-[#b06000] sm:rounded-2xl sm:border sm:p-4 dark:border-[#fdd663]/30 dark:bg-[#2d2410] dark:text-[#fdd663]"
    >
      <p className="text-sm font-semibold tracking-wide">{props.headline}</p>
      <p className="mt-1 text-sm opacity-90">{props.guidance}</p>
    </div>
  );
}
