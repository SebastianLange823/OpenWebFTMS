import type {
  BackgroundKeepaliveCallbacks,
  BackgroundKeepaliveMetadata,
  BackgroundKeepalivePort,
} from "../../application/ports/BackgroundKeepalivePort";
import { createSilentWavBytes } from "./silentWavGenerator";

const ACTIVE_TRAINING_WEB_LOCK = "webftms-active-training";

/**
 * Prevents mobile browsers (Android Chrome, iOS Safari/WKWebView) from suspending or
 * terminating the PWA during an active workout by combining:
 * 1) A non-muted looping silent PCM WAV <audio> stream (background media foreground promotion)
 * 2) MediaSession metadata & play/pause lock-screen controls
 * 3) An exclusive Web Lock (`navigator.locks`) to discourage tab discarding
 */
export class BrowserBackgroundKeepaliveAdapter implements BackgroundKeepalivePort {
  private audioEl: HTMLAudioElement | null = null;
  private audioObjectUrl: string | null = null;
  private releaseWebLock: (() => void) | null = null;
  private wantActive = false;
  private isPaused = false;
  private lockGeneration = 0;
  private currentMetadata: BackgroundKeepaliveMetadata = {
    title: "OpenWebFTMS · Training aktiv",
    artist: "OpenWebFTMS",
  };
  private callbacks: BackgroundKeepaliveCallbacks = {};

  constructor() {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  isSupported(): boolean {
    return (
      typeof window !== "undefined" &&
      (typeof Audio !== "undefined" || this.hasWebLocks())
    );
  }

  async start(
    metadata: BackgroundKeepaliveMetadata,
    callbacks: BackgroundKeepaliveCallbacks = {},
  ): Promise<boolean> {
    this.wantActive = true;
    this.isPaused = false;
    this.currentMetadata = metadata;
    this.callbacks = callbacks;

    this.acquireWebLock();
    this.syncMediaSession("playing");
    const audioStarted = await this.playSilentAudio();
    return this.wantActive && (audioStarted || this.hasWebLocks());
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!this.wantActive) {
      return;
    }

    if (paused) {
      this.audioEl?.pause();
      this.syncMediaSession("paused");
    } else {
      this.syncMediaSession("playing");
      void this.playSilentAudio();
    }
  }

  updateMetadata(metadata: BackgroundKeepaliveMetadata): void {
    this.currentMetadata = metadata;
    if (this.wantActive) {
      this.syncMediaSession(this.isPaused ? "paused" : "playing");
    }
  }

  async stop(): Promise<void> {
    this.wantActive = false;
    this.isPaused = false;
    this.lockGeneration += 1;

    this.releaseWebLockIfHeld();

    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // Ignore media reset failures
      }
    }

    this.clearMediaSession();
  }

  dispose(): void {
    void this.stop();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (this.audioObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(this.audioObjectUrl);
    }
    this.audioObjectUrl = null;
    this.audioEl = null;
  }

  private hasWebLocks(): boolean {
    return (
      typeof navigator !== "undefined" &&
      "locks" in navigator &&
      typeof navigator.locks?.request === "function"
    );
  }

  private acquireWebLock(): void {
    if (!this.hasWebLocks() || this.releaseWebLock !== null) {
      return;
    }

    const generation = ++this.lockGeneration;
    try {
      void navigator.locks
        .request(ACTIVE_TRAINING_WEB_LOCK, () => {
          return new Promise<void>((resolve) => {
            if (!this.wantActive || this.lockGeneration !== generation) {
              resolve();
              return;
            }
            this.releaseWebLock = resolve;
          });
        })
        .catch(() => undefined);
    } catch {
      // Ignore Web Locks errors on restricted contexts
    }
  }

  private releaseWebLockIfHeld(): void {
    if (this.releaseWebLock) {
      this.releaseWebLock();
      this.releaseWebLock = null;
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (this.audioEl) {
      return this.audioEl;
    }
    if (
      typeof window === "undefined" ||
      typeof Audio === "undefined" ||
      typeof Blob === "undefined" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return null;
    }

    try {
      const wavBytes = createSilentWavBytes(1, 8000);
      const copy = new Uint8Array(wavBytes.byteLength);
      copy.set(wavBytes);
      const blob = new Blob([copy.buffer], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0.01;
      audio.setAttribute("playsinline", "true");

      this.audioObjectUrl = url;
      this.audioEl = audio;
      return audio;
    } catch {
      return null;
    }
  }

  private async playSilentAudio(): Promise<boolean> {
    const audio = this.ensureAudioElement();
    if (!audio) {
      return false;
    }
    try {
      await audio.play();
      return true;
    } catch {
      return false;
    }
  }

  private syncMediaSession(playbackState: "playing" | "paused"): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }

    const session = navigator.mediaSession;
    try {
      if (typeof MediaMetadata !== "undefined") {
        session.metadata = new MediaMetadata({
          title:
            playbackState === "paused"
              ? `${this.currentMetadata.title} (Pausiert)`
              : this.currentMetadata.title,
          artist: this.currentMetadata.artist ?? "OpenWebFTMS",
          album: "OpenWebFTMS Smart Trainer",
        });
      }
      session.playbackState = playbackState;
      session.setActionHandler("play", () => {
        this.callbacks.onResumeRequested?.();
      });
      session.setActionHandler("pause", () => {
        this.callbacks.onPauseRequested?.();
      });
    } catch {
      // Ignore partial MediaSession implementations
    }
  }

  private clearMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }

    const session = navigator.mediaSession;
    try {
      session.playbackState = "none";
      session.setActionHandler("play", null);
      session.setActionHandler("pause", null);
      session.metadata = null;
    } catch {
      // Ignore cleanup errors
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (
      this.wantActive &&
      !this.isPaused &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
    ) {
      this.acquireWebLock();
      this.syncMediaSession("playing");
      if (this.audioEl?.paused) {
        void this.playSilentAudio();
      }
    }
  };
}
