export interface WakeLockPort {
  isSupported(): boolean;
  acquire(): Promise<boolean>;
  release(): Promise<void>;
}
