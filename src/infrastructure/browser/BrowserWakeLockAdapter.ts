import type { WakeLockPort } from "../../application/ports/WakeLockPort";

export class BrowserWakeLockAdapter implements WakeLockPort {
  private sentinel: WakeLockSentinel | null = null;
  private wantActive = false;

  constructor() {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  isSupported(): boolean {
    return typeof navigator !== "undefined" && "wakeLock" in navigator;
  }

  async acquire(): Promise<boolean> {
    this.wantActive = true;
    if (!this.isSupported()) {
      return false;
    }
    try {
      this.sentinel = await navigator.wakeLock.request("screen");
      this.sentinel.addEventListener("release", () => {
        this.sentinel = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    this.wantActive = false;
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // Ignore release errors
      }
      this.sentinel = null;
    }
  }

  dispose(): void {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (
      this.wantActive &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      this.sentinel === null
    ) {
      void this.acquire();
    }
  };
}
