import React from 'react';
import { Copy, Download, Keyboard, Check } from 'lucide-react';
import type { AudioRoutingSettings, SoundPadMeta } from '../types/soundboard';
import { formatHotkey } from '../utils/hotkey';
import {
  buildCompanionConfigJson,
  buildPythonGlobalHotkeyScript,
  downloadTextFile,
} from '../utils/companionExport';

interface HotkeyGuideViewProps {
  pads: SoundPadMeta[];
  settings: AudioRoutingSettings;
  isListeningStopKey: boolean;
  onStartStopKeyCapture: () => void;
  listeningPadId: string | null;
  onStartPadKeyCapture: (id: string) => void;
  onClearPadKey: (id: string) => void;
}

export const HotkeyGuideView: React.FC<HotkeyGuideViewProps> = ({
  pads,
  settings,
  isListeningStopKey,
  onStartStopKeyCapture,
  listeningPadId,
  onStartPadKeyCapture,
  onClearPadKey,
}) => {
  const [copiedScript, setCopiedScript] = React.useState(false);

  const handleDownloadConfig = () => {
    const json = buildCompanionConfigJson(pads, settings);
    downloadTextFile('paddeck_config.json', json, 'application/json');
  };

  const handleDownloadPython = () => {
    const py = buildPythonGlobalHotkeyScript();
    downloadTextFile('paddeck_hotkey.py', py, 'text/x-python');
  };

  const handleCopyPython = async () => {
    const py = buildPythonGlobalHotkeyScript();
    try {
      await navigator.clipboard.writeText(py);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Fallback download if clipboard blocked
      handleDownloadPython();
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-6 space-y-6">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-semibold text-slate-100">
          Manajemen Hotkey &amp; Mode In-Game Valorant
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
          Atur tombol cepat untuk memicu setiap suara tanpa menggulir layar. Gunakan tombol{' '}
          <strong className="text-slate-200">Numpad (1–9)</strong> atau{' '}
          <strong className="text-slate-200">F1–F12</strong> agar tidak bentrok dengan tombol kontrol
          Valorant (WASD, Q, E, C, X).
        </p>
      </div>

      {/* Stop Hotkey Configurator */}
      <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Hotkey Hentikan Suara (Stop Button)
          </h3>
          <p className="text-xs text-slate-400">
            Menghentikan suara yang sedang berjalan kapan saja dalam sekejap.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartStopKeyCapture}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg font-mono text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            isListeningStopKey
              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
              : 'bg-[#0B0D11] border-white/[0.14] text-slate-100 hover:border-white/[0.3]'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span>
            {isListeningStopKey ? 'Tekan tombol baru...' : formatHotkey(settings.stopHotkey)}
          </span>
        </button>
      </section>

      {/* Bound Hotkeys Table */}
      <section className="rounded-xl bg-[#13161D] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Daftar Pemetaan Hotkey ({pads.length} pad)
          </h3>
          <span className="text-xs text-slate-400">Klik kolom hotkey untuk mengubah</span>
        </div>

        {pads.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-400">
            Belum ada file audio yang ditambahkan ke soundboard.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {pads.map((pad) => {
              const listening = listeningPadId === pad.id;
              return (
                <div
                  key={pad.id}
                  className="px-5 py-2.5 flex items-center justify-between gap-4 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-100 truncate">{pad.name}</div>
                    <div className="text-xs text-slate-400 font-mono truncate">
                      {pad.fileName} · Volume {Math.round(pad.volume * 100)}%
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartPadKeyCapture(pad.id)}
                      className={`px-3 py-1.5 rounded-md font-mono text-xs border transition-colors whitespace-nowrap shrink-0 ${
                        listening
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : pad.hotkey
                            ? 'bg-[#0B0D11] border-white/[0.12] text-slate-200 hover:border-white/[0.25]'
                            : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {listening ? 'Tekan tombol...' : formatHotkey(pad.hotkey)}
                    </button>
                    {pad.hotkey && (
                      <button
                        type="button"
                        onClick={() => onClearPadKey(pad.id)}
                        className="px-2 py-1 text-xs text-slate-400 hover:text-rose-300"
                        title="Hapus hotkey"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Windows Global Hook Companion for Fullscreen Valorant */}
      <section className="rounded-xl bg-[#13161D] border border-white/[0.08] p-5 space-y-3.5">
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Catatan Hotkey saat Bermain Valorant Fullscreen (Windows Companion)
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Demi keamanan sistem operasi, browser web hanya menangkap penekanan keyboard ketika jendela
            browser sedang aktif (atau dibuka di monitor kedua dengan mode Windowed Borderless).
            Jika Anda bermain Valorant <strong className="text-slate-200">Fullscreen di 1 monitor</strong>{' '}
            dan ingin hotkey tetap aktif di belakang layar, unduh script pendamping ringan Python berikut:
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPython}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh paddeck_hotkey.py</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadConfig}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.12] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh paddeck_config.json</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPython}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/[0.1] hover:border-white/[0.2] text-slate-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {copiedScript ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedScript ? 'Tersalin' : 'Salin Script'}</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-400 font-mono bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3.5 py-2.5">
          pip install pygame pynput &amp;&amp; python paddeck_hotkey.py
        </div>
      </section>
    </div>
  );
};
