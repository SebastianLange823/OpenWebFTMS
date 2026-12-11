export interface BackgroundKeepaliveMetadata {
  readonly title: string;
  readonly artist?: string | undefined;
}

export interface BackgroundKeepaliveCallbacks {
  readonly onPauseRequested?: (() => void) | undefined;
  readonly onResumeRequested?: (() => void) | undefined;
}

export interface BackgroundKeepalivePort {
  isSupported(): boolean;
  start(
    metadata: BackgroundKeepaliveMetadata,
    callbacks?: BackgroundKeepaliveCallbacks,
  ): Promise<boolean>;
  setPaused(paused: boolean): void;
  updateMetadata(metadata: BackgroundKeepaliveMetadata): void;
  stop(): Promise<void>;
  dispose(): void;
}
