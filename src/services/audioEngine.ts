import type { ActivePlayback, AudioDeviceOption, AudioRoutingSettings, SoundPadMeta } from '../types/soundboard';

interface ActiveVoice {
  padId: string;
  source: AudioBufferSourceNode;
  padGain: GainNode;
  startedAtPerf: number;
  offsetSec: number;
  durationSec: number;
}

type PlaybackListener = (playback: ActivePlayback | null) => void;

type ContextWithSink = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

class MonophonicSoundboardEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private activeVoice: ActiveVoice | null = null;
  private listeners = new Set<PlaybackListener>();

  // Bus nodes
  private masterVirtualGain: GainNode | null = null;
  private masterMonitorGain: GainNode | null = null;
  private virtualLimiter: DynamicsCompressorNode | null = null;
  private monitorLimiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Fallback output element (when AudioContext.setSinkId is unavailable) + Monitor output element
  private virtualDest: MediaStreamAudioDestinationNode | null = null;
  private virtualAudioEl: HTMLAudioElement | null = null;
  private monitorDest: MediaStreamAudioDestinationNode | null = null;
  private monitorAudioEl: HTMLAudioElement | null = null;
  private usingDirectContextSink = false;

  // Optional live mic passthrough mixed ONLY into virtual output (bypassing compressor for minimal latency)
  private micStream: MediaStream | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micGainNode: GainNode | null = null;
  private activeMicDeviceId: string | null = null;

  private settings: AudioRoutingSettings | null = null;
  private vuData = new Uint8Array(64);

  public isDirectContextSinkSupported(): boolean {
    return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
  }

  public isSinkIdSupported(): boolean {
    return (
      this.isDirectContextSinkSupported() ||
      (typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype)
    );
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.masterVirtualGain = this.ctx.createGain();
      this.masterMonitorGain = this.ctx.createGain();

      // Gentle transparent limiter prevents clipping without pumping music
      this.virtualLimiter = this.ctx.createDynamicsCompressor();
      this.virtualLimiter.threshold.value = -1.5;
      this.virtualLimiter.knee.value = 6;
      this.virtualLimiter.ratio.value = 4;
      this.virtualLimiter.attack.value = 0.003;
      this.virtualLimiter.release.value = 0.1;

      this.monitorLimiter = this.ctx.createDynamicsCompressor();
      this.monitorLimiter.threshold.value = -1.5;
      this.monitorLimiter.knee.value = 6;
      this.monitorLimiter.ratio.value = 4;
      this.monitorLimiter.attack.value = 0.003;
      this.monitorLimiter.release.value = 0.1;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.65;
      this.vuData = new Uint8Array(this.analyser.frequencyBinCount);

      this.usingDirectContextSink = this.isDirectContextSinkSupported();

      this.masterVirtualGain.connect(this.virtualLimiter);
      this.virtualLimiter.connect(this.analyser);

      if (this.usingDirectContextSink) {
        // Direct hardware/virtual-cable output via AudioContext.setSinkId -> bypasses MediaStream & <audio> buffer!
        this.virtualLimiter.connect(this.ctx.destination);
      } else {
        this.virtualDest = this.ctx.createMediaStreamDestination();
        this.virtualLimiter.connect(this.virtualDest);
        this.virtualAudioEl = new Audio();
        this.virtualAudioEl.srcObject = this.virtualDest.stream;
        this.virtualAudioEl.autoplay = true;
      }

      this.monitorDest = this.ctx.createMediaStreamDestination();
      this.masterMonitorGain.connect(this.monitorLimiter);
      this.monitorLimiter.connect(this.monitorDest);

      this.monitorAudioEl = new Audio();
      this.monitorAudioEl.srcObject = this.monitorDest.stream;
      this.monitorAudioEl.autoplay = true;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.usingDirectContextSink) {
      void this.virtualAudioEl?.play().catch(() => {});
    }
    void this.monitorAudioEl?.play().catch(() => {});

    return this.ctx;
  }

  public async decodeAudio(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const copy = arrayBuffer.slice(0);
    return ctx.decodeAudioData(copy);
  }

  public cacheBuffer(padId: string, buffer: AudioBuffer): void {
    this.buffers.set(padId, buffer);
  }

  public removeBuffer(padId: string): void {
    if (this.activeVoice?.padId === padId) {
      this.stop();
    }
    this.buffers.delete(padId);
  }

  public hasBuffer(padId: string): boolean {
    return this.buffers.has(padId);
  }

  public subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitPlayback(): void {
    const snapshot: ActivePlayback | null = this.activeVoice
      ? {
          padId: this.activeVoice.padId,
          startedAtPerf: this.activeVoice.startedAtPerf,
          offsetSec: this.activeVoice.offsetSec,
          durationSec: this.activeVoice.durationSec,
        }
      : null;

    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  /**
   * Monophonic trigger:
   * - Pressing the same pad stops it and restarts from 0 (never stacks).
   * - Pressing a different pad stops the previous pad immediately and plays the new one.
   */
  public playPad(pad: SoundPadMeta): boolean {
    const buffer = this.buffers.get(pad.id);
    if (!buffer) return false;

    const ctx = this.ensureContext();
    if (this.settings) {
      this.applyGainSettings(this.settings);
    }

    this.stopInternal(false);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(Math.max(0, Math.min(1.5, pad.volume)), ctx.currentTime);

    source.connect(padGain);
    if (this.masterVirtualGain) {
      padGain.connect(this.masterVirtualGain);
    }
    if (this.masterMonitorGain) {
      padGain.connect(this.masterMonitorGain);
    }

    const trimOffset =
      this.settings?.autoTrimSilence && pad.trimStartSec < buffer.duration - 0.05
        ? pad.trimStartSec
        : 0;

    const voice: ActiveVoice = {
      padId: pad.id,
      source,
      padGain,
      startedAtPerf: performance.now(),
      offsetSec: trimOffset,
      durationSec: buffer.duration,
    };

    source.onended = () => {
      if (this.activeVoice === voice) {
        this.activeVoice = null;
        try {
          padGain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.emitPlayback();
      }
    };

    this.activeVoice = voice;
    source.start(0, trimOffset);
    this.emitPlayback();
    return true;
  }

  public stop(): void {
    this.stopInternal(true);
  }

  private stopInternal(emit: boolean): void {
    if (!this.activeVoice) {
      if (emit) this.emitPlayback();
      return;
    }

    const voice = this.activeVoice;
    this.activeVoice = null;
    voice.source.onended = null;
    try {
      voice.source.stop(0);
    } catch {
      // Already stopped
    }
    try {
      voice.source.disconnect();
      voice.padGain.disconnect();
    } catch {
      // Ignore
    }

    if (emit) {
      this.emitPlayback();
    }
  }

  public updateActivePadVolume(padId: string, volume: number): void {
    if (this.activeVoice && this.activeVoice.padId === padId && this.ctx) {
      const clamped = Math.max(0, Math.min(1.5, volume));
      this.activeVoice.padGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.01);
    }
  }

  private applyGainSettings(settings: AudioRoutingSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.masterVirtualGain) {
      this.masterVirtualGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1.5, settings.masterVolume)),
        now,
        0.01
      );
    }

    const vId = settings.virtualDeviceId || 'default';
    const mId = settings.monitorDeviceId || 'default';
    const sameDevice = vId === mId;

    if (this.masterMonitorGain) {
      const monVol =
        settings.monitorEnabled && !(this.usingDirectContextSink && sameDevice)
          ? Math.max(0, Math.min(1.5, settings.monitorVolume * settings.masterVolume))
          : 0;
      this.masterMonitorGain.gain.setTargetAtTime(monVol, now, 0.01);
    }

    if (this.micGainNode) {
      this.micGainNode.gain.setTargetAtTime(
        settings.micPassthroughEnabled ? Math.max(0, Math.min(1.5, settings.micVolume)) : 0,
        now,
        0.01
      );
    }

    if (this.virtualAudioEl && !this.usingDirectContextSink) {
      const sameDefault = settings.monitorEnabled && sameDevice && vId === 'default';
      this.virtualAudioEl.muted = sameDefault;
    }

    if (this.monitorAudioEl) {
      this.monitorAudioEl.muted =
        !settings.monitorEnabled || (this.usingDirectContextSink && sameDevice);
    }
  }

  public async applyRoutingSettings(settings: AudioRoutingSettings): Promise<string | null> {
    this.settings = settings;
    if (!this.ctx) {
      if (!settings.micPassthroughEnabled && settings.virtualDeviceId === 'default') {
        return null;
      }
      this.ensureContext();
    }

    this.applyGainSettings(settings);

    let warning: string | null = null;
    const targetVirtualSink = settings.virtualDeviceId === 'default' ? '' : settings.virtualDeviceId;

    if (this.usingDirectContextSink && this.ctx) {
      try {
        const sinkCtx = this.ctx as ContextWithSink;
        if (typeof sinkCtx.setSinkId === 'function') {
          await sinkCtx.setSinkId(targetVirtualSink);
        }
      } catch {
        warning = 'Output Virtual Cable tidak ditemukan. Dialihkan ke perangkat default.';
      }
    } else if (this.virtualAudioEl && typeof this.virtualAudioEl.setSinkId === 'function') {
      try {
        await this.virtualAudioEl.setSinkId(settings.virtualDeviceId || 'default');
      } catch {
        warning = 'Output Virtual Cable tidak ditemukan. Dialihkan ke perangkat default.';
      }
    }

    if (this.monitorAudioEl && typeof this.monitorAudioEl.setSinkId === 'function') {
      try {
        await this.monitorAudioEl.setSinkId(settings.monitorDeviceId || 'default');
      } catch {
        // Fallback silently to default monitor
      }
    }

    if (settings.micPassthroughEnabled) {
      const needsReopen = !this.micStream || this.activeMicDeviceId !== settings.micDeviceId;
      if (needsReopen) {
        const micErr = await this.enableMicPassthrough(settings.micDeviceId, settings.micVolume);
        if (micErr) warning = micErr;
      }
    } else {
      this.disableMicPassthrough();
    }

    return warning;
  }

  private async enableMicPassthrough(deviceId: string, volume: number): Promise<string | null> {
    try {
      const ctx = this.ensureContext();
      this.disableMicPassthrough();

      const lowLatencyConstraints: MediaTrackConstraints & { latency?: number } = {
        deviceId: deviceId && deviceId !== 'default' ? { exact: deviceId } : undefined,
        channelCount: 1,
        latency: 0,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: lowLatencyConstraints,
      });

      this.micStream = stream;
      this.activeMicDeviceId = deviceId;
      this.micSourceNode = ctx.createMediaStreamSource(stream);
      this.micGainNode = ctx.createGain();
      this.micGainNode.gain.setValueAtTime(Math.max(0, Math.min(1.5, volume)), ctx.currentTime);

      // Connect mic directly to output destination (and analyser) bypassing compressor lookahead delay
      this.micSourceNode.connect(this.micGainNode);
      if (this.analyser) {
        this.micGainNode.connect(this.analyser);
      }
      if (this.usingDirectContextSink) {
        this.micGainNode.connect(ctx.destination);
      } else if (this.virtualDest) {
        this.micGainNode.connect(this.virtualDest);
      }

      return null;
    } catch {
      return 'Izin mikrofon ditolak atau perangkat input tidak tersedia.';
    }
  }

  private disableMicPassthrough(): void {
    this.activeMicDeviceId = null;
    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.micSourceNode = null;
    }
    if (this.micGainNode) {
      try {
        this.micGainNode.disconnect();
      } catch {
        // Ignore
      }
      this.micGainNode = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
  }

  public async listAudioDevices(): Promise<AudioDeviceOption[]> {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audiooutput' || d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId || 'default',
        label:
          d.label ||
          (d.kind === 'audiooutput' ? `Speaker / Output ${idx + 1}` : `Mikrofon ${idx + 1}`),
        kind: d.kind as 'audiooutput' | 'audioinput',
      }));
  }

  public async requestMicrophonePermissionForLabels(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return true;
    } catch {
      return false;
    }
  }

  public playRoutingTestTone(): void {
    const ctx = this.ensureContext();
    if (this.settings) {
      this.applyGainSettings(this.settings);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(783.99, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    if (this.masterVirtualGain) gain.connect(this.masterVirtualGain);
    if (this.masterMonitorGain) gain.connect(this.masterMonitorGain);

    osc.start(now);
    osc.stop(now + 0.36);
  }

  public getOutputLevel(): number {
    if (!this.analyser || !this.activeVoice) {
      if (!this.settings?.micPassthroughEnabled || !this.analyser) {
        return 0;
      }
    }
    if (!this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.vuData);
    let maxDev = 0;
    for (let i = 0; i < this.vuData.length; i++) {
      const dev = Math.abs(this.vuData[i] - 128) / 128;
      if (dev > maxDev) maxDev = dev;
    }
    return Math.min(1, maxDev * 1.8);
  }
}

export const audioEngine = new MonophonicSoundboardEngine();
