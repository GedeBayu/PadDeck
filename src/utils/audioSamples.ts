/**
 * Audio analysis helpers (waveform peak extraction + leading silence detection)
 * and synthesized local WAV cues for optional instant testing.
 */

export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 44): number[] {
  const channelData = buffer.getChannelData(0);
  const totalSamples = channelData.length;
  if (totalSamples === 0) {
    return Array.from({ length: bucketCount }, () => 0.08);
  }

  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks: number[] = [];
  let maxOverall = 0;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += step) {
      const abs = Math.abs(channelData[j]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxOverall) maxOverall = peak;
  }

  const norm = maxOverall > 0.001 ? maxOverall : 1;
  return peaks.map((p) => Math.max(0.08, Math.min(1, p / norm)));
}

/**
 * Finds the exact start offset where audio crosses -50 dB (~0.0032 amplitude)
 * so MP3 encoder padding silence is skipped for zero-latency trigger response.
 */
export function detectLeadingSilenceSeconds(buffer: AudioBuffer, threshold = 0.0032): number {
  const sampleRate = buffer.sampleRate;
  const maxCheckSamples = Math.min(buffer.length, Math.floor(sampleRate * 0.5));
  let earliestSample = maxCheckSamples;

  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < maxCheckSamples; i++) {
      if (Math.abs(data[i]) >= threshold) {
        if (i < earliestSample) {
          earliestSample = i;
        }
        break;
      }
    }
  }

  if (earliestSample >= maxCheckSamples) {
    return 0;
  }

  // Keep 2ms pre-roll so initial transient is never clipped
  const safeSample = Math.max(0, earliestSample - Math.floor(sampleRate * 0.002));
  return safeSample / sampleRate;
}

function encodeWavPcm16(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

export interface GeneratedSampleSpec {
  name: string;
  fileName: string;
  data: ArrayBuffer;
}

export function createStarterWavSamples(): GeneratedSampleSpec[] {
  const sr = 44100;

  // 1. Tactical Ping (crisp dual-tone Valorant-style radar ping)
  const pingLen = Math.floor(sr * 0.45);
  const ping = new Float32Array(pingLen);
  for (let i = 0; i < pingLen; i++) {
    const t = i / sr;
    const env = Math.exp(-t * 11);
    ping[i] =
      (Math.sin(2 * Math.PI * 1046.5 * t) * 0.55 + Math.sin(2 * Math.PI * 1567.98 * t) * 0.35) *
      env;
  }

  // 2. Round Confirm Chime (ascending 2-note chime)
  const chimeLen = Math.floor(sr * 0.55);
  const chime = new Float32Array(chimeLen);
  for (let i = 0; i < chimeLen; i++) {
    const t = i / sr;
    const f = t < 0.12 ? 587.33 : 880;
    const localT = t < 0.12 ? t : t - 0.12;
    const env = Math.exp(-localT * 9);
    chime[i] = Math.sin(2 * Math.PI * f * t) * 0.6 * env;
  }

  // 3. Clutch Horn (punchy brass-like chord burst)
  const hornLen = Math.floor(sr * 0.85);
  const horn = new Float32Array(hornLen);
  for (let i = 0; i < hornLen; i++) {
    const t = i / sr;
    const attack = Math.min(1, t / 0.015);
    const release = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.2) : 1;
    const env = attack * release;
    const f1 = 233.08; // Bb3
    const f2 = 349.23; // F4
    const saw1 = 2 * ((t * f1) % 1) - 1;
    const saw2 = 2 * ((t * f2) % 1) - 1;
    horn[i] = (saw1 * 0.35 + saw2 * 0.3) * env;
  }

  // 4. Denied Buzzer (short low dual buzz)
  const buzzLen = Math.floor(sr * 0.38);
  const buzz = new Float32Array(buzzLen);
  for (let i = 0; i < buzzLen; i++) {
    const t = i / sr;
    const gate = t < 0.14 || (t > 0.19 && t < 0.36) ? 1 : 0;
    const s1 = Math.sin(2 * Math.PI * 145 * t);
    const s2 = Math.sin(2 * Math.PI * 153 * t);
    buzz[i] = Math.tanh((s1 + s2) * 1.4) * 0.45 * gate;
  }

  return [
    { name: 'Tactical Ping', fileName: 'tactical_ping.wav', data: encodeWavPcm16(ping, sr) },
    { name: 'Comms Confirm', fileName: 'comms_confirm.wav', data: encodeWavPcm16(chime, sr) },
    { name: 'Clutch Horn', fileName: 'clutch_horn.wav', data: encodeWavPcm16(horn, sr) },
    { name: 'Denied Buzz', fileName: 'denied_buzz.wav', data: encodeWavPcm16(buzz, sr) },
  ];
}
