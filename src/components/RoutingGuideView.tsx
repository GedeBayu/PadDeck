import React from 'react';
import { Cable, CheckCircle2, Headphones, Mic, Play, RefreshCw, AlertTriangle } from 'lucide-react';
import type { AudioDeviceOption, AudioRoutingSettings } from '../types/soundboard';

interface RoutingGuideViewProps {
  settings: AudioRoutingSettings;
  onUpdateSettings: (patch: Partial<AudioRoutingSettings>) => void;
  devices: AudioDeviceOption[];
  onRefreshDevices: () => void;
  onRequestDeviceLabels: () => Promise<void>;
  onTestTone: () => void;
  sinkIdSupported: boolean;
}

export const RoutingGuideView: React.FC<RoutingGuideViewProps> = ({
  settings,
  onUpdateSettings,
  devices,
  onRefreshDevices,
  onRequestDeviceLabels,
  onTestTone,
  sinkIdSupported,
}) => {
  const outputDevices = devices.filter((d) => d.kind === 'audiooutput');
  const inputDevices = devices.filter((d) => d.kind === 'audioinput');
  const vbCableOut = outputDevices.find((d) =>
    /cable input|vb-audio|voicemeeter/i.test(d.label)
  );
  const labelsMissing = devices.length > 0 && devices.every((d) => !d.label || /^(Speaker|Mikrofon)/.test(d.label));

  return (
    <div className="max-w-4xl mx-auto px-6 py-6 space-y-6">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-semibold text-slate-100">
          Routing Audio ke Discord &amp; Valorant
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
          Agar teman satu tim di Discord atau Valorant dapat mendengar suara dari soundboard ini,
          arahkan output PadDeck ke kabel audio virtual (seperti VB-Audio Virtual Cable), lalu pilih
          kabel tersebut sebagai mikrofon di Discord dan Valorant.
        </p>
      </div>

      {/* Live Browser Routing Status */}
      <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Status Perangkat Audio Browser
            </h3>
            <p className="text-xs text-slate-400">
              {sinkIdSupported
                ? 'Browser mendukung pemilihan perangkat output khusus (setSinkId).'
                : 'Browser ini tidak mendukung setSinkId. Gunakan Chrome atau Edge versi terbaru.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {labelsMissing && (
              <button
                type="button"
                onClick={onRequestDeviceLabels}
                className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Izinkan Nama Perangkat
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshDevices}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Deteksi Ulang</span>
            </button>
            <button
              type="button"
              onClick={onTestTone}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Uji Nada Routing</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Cable className="w-3.5 h-3.5 text-emerald-400" />
              <span>Output Virtual (Ke Discord &amp; Valorant)</span>
            </label>
            <select
              value={settings.virtualDeviceId}
              onChange={(e) => onUpdateSettings({ virtualDeviceId: e.target.value })}
              disabled={!sinkIdSupported}
              className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60 disabled:opacity-50"
            >
              <option value="default">Default Output (Speaker Utama)</option>
              {outputDevices
                .filter((d) => d.deviceId !== 'default')
                .map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label}
                  </option>
                ))}
            </select>
            {vbCableOut ? (
              <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Terdeteksi: {vbCableOut.label}</span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Belum mendeteksi CABLE Input. Pastikan VB-Cable terpasang.</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-slate-400" />
              <span>Monitor Lokal (Ke Headphone Anda)</span>
            </label>
            <select
              value={settings.monitorDeviceId}
              onChange={(e) => onUpdateSettings({ monitorDeviceId: e.target.value })}
              disabled={!sinkIdSupported || !settings.monitorEnabled}
              className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60 disabled:opacity-50"
            >
              <option value="default">Headphone / Speaker Default</option>
              {outputDevices
                .filter((d) => d.deviceId !== 'default')
                .map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label}
                  </option>
                ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Suara tetap terdengar di headset Anda, sedangkan suara mikrofon Anda tidak diumpankan ke monitor agar tidak menggema.
            </p>
          </div>
        </div>

        {/* Quick Mic Passthrough toggle */}
        <div className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-slate-400" />
              <span>Gabungkan Suara Mic Asli ke Virtual Cable</span>
            </span>
            <p className="text-[11px] text-slate-400">
              Aktifkan agar Anda tetap bisa berbicara ke teman sambil memutar efek suara di satu channel mikrofon.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {settings.micPassthroughEnabled && (
              <select
                value={settings.micDeviceId}
                onChange={(e) => onUpdateSettings({ micDeviceId: e.target.value })}
                aria-label="Pilih mikrofon fisik"
                className="bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 max-w-[200px]"
              >
                <option value="default">Mikrofon Default</option>
                {inputDevices
                  .filter((d) => d.deviceId !== 'default')
                  .map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </option>
                  ))}
              </select>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ micPassthroughEnabled: !settings.micPassthroughEnabled })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.micPassthroughEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.1]'
              }`}
            >
              {settings.micPassthroughEnabled ? 'Mic Digabung: Aktif' : 'Aktifkan Gabung Mic'}
            </button>
          </div>
        </div>
      </section>

      {/* 3-Step Configuration Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-4 space-y-2">
          <div className="text-xs font-mono text-emerald-400">01. Kabel Virtual</div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Pasang VB-Audio Virtual Cable
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Unduh VB-CABLE (gratis di vb-audio.com), ekstrak, lalu jalankan{' '}
            <code className="text-slate-200">VBCABLE_Setup_x64.exe</code> sebagai Administrator dan restart PC bila perlu.
          </p>
        </section>

        <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-4 space-y-2">
          <div className="text-xs font-mono text-emerald-400">02. Pengaturan Discord</div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Agar Musik &amp; Efek Tidak Hilang
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Di <strong className="text-slate-200">User Settings → Voice &amp; Video</strong>, pilih{' '}
            <code className="text-slate-200">CABLE Output</code>. Set{' '}
            <strong className="text-slate-200">Noise Suppression → None</strong> (matikan Krisp agar instrumen musik tidak terhapus),{' '}
            <strong className="text-slate-200">Echo Cancellation → Off</strong>,{' '}
            <strong className="text-slate-200">Auto Gain Control → Off</strong>, dan turunkan manual{' '}
            <strong className="text-slate-200">Input Sensitivity</strong> ke sekitar <code className="text-slate-200">-60 dB</code>.
          </p>
        </section>

        <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-4 space-y-2">
          <div className="text-xs font-mono text-emerald-400">03. Pengaturan Valorant</div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Voice Chat Input Device
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Buka <strong className="text-slate-200">Settings → Audio → Voice Chat</strong>, lalu set{' '}
            <strong className="text-slate-200">Input Device</strong> ke{' '}
            <code className="text-slate-200">CABLE Output (VB-Audio Virtual Cable)</code>. Atur Push-to-Talk Party/Team sesuai tombol Anda.
          </p>
        </section>
      </div>

      {/* Zero-Delay Microphone Fix */}
      <section className="rounded-xl bg-[#13161D] border border-emerald-500/25 p-5 space-y-2.5">
        <h3 className="font-display text-sm font-semibold text-slate-100">
          Tips Agar Suara Mic Asli Anda 0ms (Tanpa Delay di Discord)
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Melewatkan suara mikrofon melalui browser tetap memiliki buffer audio browser (~15–40ms).
          Agar suara bicara Anda masuk ke Discord dengan <strong className="text-slate-200">0ms delay</strong>:
        </p>
        <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside">
          <li>
            Matikan toggle <strong className="text-slate-100">Gabung Mic Asli</strong> di PadDeck (biarkan PadDeck hanya memutar soundboard ke <code className="text-slate-200">CABLE Input</code>).
          </li>
          <li>
            Tekan <code className="text-slate-200">Win + R</code>, ketik <code className="text-slate-200">mmsys.cpl</code>, lalu tekan Enter.
          </li>
          <li>
            Buka tab <strong className="text-slate-100">Recording</strong> → klik kanan mikrofon headset Anda → <strong className="text-slate-100">Properties</strong> → tab <strong className="text-slate-100">Listen</strong>.
          </li>
          <li>
            Centang <strong className="text-slate-100">Listen to this device</strong> dan pilih <code className="text-slate-200">CABLE Input (VB-Audio Virtual Cable)</code> pada dropdown, lalu klik OK.
          </li>
        </ol>
      </section>
    </div>
  );
};
