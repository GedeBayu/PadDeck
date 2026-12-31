export type AudioFormat = 'MP3' | 'WAV';

export type AppView = 'board' | 'routing' | 'hotkeys';

export interface HotkeyBinding {
  /** KeyboardEvent.code (e.g., "Numpad1", "F1", "Digit1", "KeyQ") */
  code: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
}

export interface SoundPadMeta {
  id: string;
  name: string;
  fileName: string;
  format: AudioFormat;
  sizeBytes: number;
  durationSec: number;
  /** Offset in seconds where non-silent audio begins (for MP3 encoder gap trimming) */
  trimStartSec: number;
  /** Volume multiplier 0.0 to 1.5 (0% to 150%) */
  volume: number;
  hotkey: HotkeyBinding | null;
  /** Pre-computed normalized waveform amplitude peaks (0..1) */
  peaks: number[];
  createdAt: number;
}

export interface StoredSoundRecord {
  meta: SoundPadMeta;
  audioData: ArrayBuffer;
}

export interface AudioRoutingSettings {
  masterVolume: number; // 0 to 1.5
  monitorEnabled: boolean;
  monitorVolume: number; // 0 to 1.5
  virtualDeviceId: string; // 'default' or specific sinkId
  monitorDeviceId: string; // 'default' or specific sinkId
  micPassthroughEnabled: boolean;
  micDeviceId: string;
  micVolume: number; // 0 to 1.5
  autoTrimSilence: boolean;
  stopHotkey: HotkeyBinding;
}

export interface ActivePlayback {
  padId: string;
  startedAtPerf: number;
  offsetSec: number;
  durationSec: number;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
  kind: 'audiooutput' | 'audioinput';
}
