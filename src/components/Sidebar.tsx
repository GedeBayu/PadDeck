import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  Cable,
  Headphones,
  Keyboard,
  Mic,
  MicOff,
  RefreshCw,
  Scissors,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '../services/audioEngine';
import type { AppView, AudioDeviceOption, AudioRoutingSettings } from '../types/soundboard';

interface SidebarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  settings: AudioRoutingSettings;
  onUpdateSettings: (patch: Partial<AudioRoutingSettings>) => void;
  devices: AudioDeviceOption[];
  onRefreshDevices: () => void;
  sinkIdSupported: boolean;
  routingWarning: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onChangeView,
  settings,
  onUpdateSettings,
  devices,
  onRefreshDevices,
  sinkIdSupported,
  routingWarning,
  mobileOpen,
  onCloseMobile,
}) => {
  const [vuLevel, setVuLevel] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      setVuLevel(audioEngine.getOutputLevel());
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const outputDevices = devices.filter((d) => d.kind === 'audiooutput');
  const inputDevices = devices.filter((d) => d.kind === 'audioinput');

  const navItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'board', label: 'Soundboard', icon: <AudioLines className="w-4 h-4 shrink-0" /> },
    { id: 'routing', label: 'Discord & Valorant', icon: <Cable className="w-4 h-4 shrink-0" /> },
    { id: 'hotkeys', label: 'Hotkey Global', icon: <Keyboard className="w-4 h-4 shrink-0" /> },
  ];

  const content = (
    <div className="flex flex-col h-full bg-[#13161D] border-r border-white/[0.08] w-[280px] shrink-0">
      {/* Brand Zone */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          PadDeck
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Tabs */}
      <nav className="px-3 py-3 border-b border-white/[0.08] space-y-1 shrink-0">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-300 hover:bg-white/[0.05] hover:text-slate-100'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mixer & Routing Controls */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Master Output & Live VU */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-slate-400" />
              Master Volume
            </span>
            <span className="font-mono text-xs text-slate-200 tabular-nums">
              {Math.round(settings.masterVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={150}
            step={1}
            value={Math.round(settings.masterVolume * 100)}
            onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) / 100 })}
            aria-label="Master Volume"
            className="mixer-slider w-full"
          />
          {/* Real Output Level Bar */}
          <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-[width] duration-75"
              style={{ width: `${Math.round(vuLevel * 100)}%` }}
            />
          </div>
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Virtual Output Routing (for Discord & Valorant) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Cable className="w-3.5 h-3.5 text-slate-400" />
              Output ke Discord / Game
            </span>
            <button
              type="button"
              onClick={onRefreshDevices}
              className="text-slate-400 hover:text-slate-200 p-1 rounded hover:bg-white/[0.06] transition-colors"
              title="Muat ulang daftar perangkat audio"
              aria-label="Muat ulang perangkat audio"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <select
            value={settings.virtualDeviceId}
            onChange={(e) => onUpdateSettings({ virtualDeviceId: e.target.value })}
            disabled={!sinkIdSupported}
            aria-label="Pilih perangkat Virtual Audio Cable"
            className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60 disabled:opacity-50"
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

          {!sinkIdSupported && (
            <p className="text-[11px] leading-relaxed text-amber-300/90">
              Browser ini belum mendukung pemilihan perangkat output. Gunakan Chrome atau Edge untuk routing ke VB-Cable.
            </p>
          )}

          {routingWarning && (
            <p className="text-[11px] leading-relaxed text-amber-300">{routingWarning}</p>
          )}
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Local Headphone Monitor */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="monitor-toggle"
              className="text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 text-slate-400" />
              Monitor Headphone
            </label>
            <button
              id="monitor-toggle"
              type="button"
              role="switch"
              aria-checked={settings.monitorEnabled}
              onClick={() => onUpdateSettings({ monitorEnabled: !settings.monitorEnabled })}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.monitorEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/[0.06] text-slate-400 hover:text-slate-200'
              }`}
            >
              {settings.monitorEnabled ? 'Aktif' : 'Mati'}
            </button>
          </div>

          {settings.monitorEnabled && (
            <div className="space-y-2">
              <select
                value={settings.monitorDeviceId}
                onChange={(e) => onUpdateSettings({ monitorDeviceId: e.target.value })}
                disabled={!sinkIdSupported}
                aria-label="Pilih perangkat Headphone Monitor"
                className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60 disabled:opacity-50"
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

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Volume Monitor</span>
                <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                  {Math.round(settings.monitorVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                step={1}
                value={Math.round(settings.monitorVolume * 100)}
                onChange={(e) => onUpdateSettings({ monitorVolume: Number(e.target.value) / 100 })}
                aria-label="Volume Monitor Headphone"
                className="mixer-slider w-full"
              />
            </div>
          )}
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Live Microphone Passthrough */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="mic-toggle"
              className="text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              {settings.micPassthroughEnabled ? (
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              Gabung Mic Asli
            </label>
            <button
              id="mic-toggle"
              type="button"
              role="switch"
              aria-checked={settings.micPassthroughEnabled}
              onClick={() =>
                onUpdateSettings({ micPassthroughEnabled: !settings.micPassthroughEnabled })
              }
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.micPassthroughEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/[0.06] text-slate-400 hover:text-slate-200'
              }`}
            >
              {settings.micPassthroughEnabled ? 'Aktif' : 'Mati'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Mode browser cepat (Direct Sink). Untuk 0ms tanpa delay sama sekali, matikan opsi ini lalu gunakan fitur <strong className="text-slate-300">Listen to this device</strong> di Windows menuju <code className="text-slate-300">CABLE Input</code>.
          </p>

          {settings.micPassthroughEnabled && (
            <div className="space-y-2">
              <select
                value={settings.micDeviceId}
                onChange={(e) => onUpdateSettings({ micDeviceId: e.target.value })}
                aria-label="Pilih mikrofon fisik"
                className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60"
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

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Gain Mic</span>
                <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                  {Math.round(settings.micVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                step={1}
                value={Math.round(settings.micVolume * 100)}
                onChange={(e) => onUpdateSettings({ micVolume: Number(e.target.value) / 100 })}
                aria-label="Gain Mikrofon"
                className="mixer-slider w-full"
              />
            </div>
          )}
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Low Latency Auto-Trim Silence */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="autotrim-toggle"
              className="text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-slate-400" />
              Pangkas Hening Awal
            </label>
            <button
              id="autotrim-toggle"
              type="button"
              role="switch"
              aria-checked={settings.autoTrimSilence}
              onClick={() => onUpdateSettings({ autoTrimSilence: !settings.autoTrimSilence })}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.autoTrimSilence
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/[0.06] text-slate-400 hover:text-slate-200'
              }`}
            >
              {settings.autoTrimSilence ? 'Aktif' : 'Mati'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed flex items-start gap-1">
            <Sliders className="w-3 h-3 shrink-0 mt-0.5 text-slate-500" />
            <span>Lewati jeda sunyi di awal MP3 agar suara langsung bunyi seketika.</span>
          </p>
        </section>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-full shrink-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
