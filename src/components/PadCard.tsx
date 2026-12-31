import React, { useEffect, useState } from 'react';
import { Keyboard, Pencil, Play, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react';
import type { ActivePlayback, SoundPadMeta } from '../types/soundboard';
import { formatHotkey } from '../utils/hotkey';

interface PadCardProps {
  pad: SoundPadMeta;
  activePlayback: ActivePlayback | null;
  isListeningHotkey: boolean;
  onPlay: (pad: SoundPadMeta) => void;
  onStop: () => void;
  onChangeVolume: (id: string, volume: number) => void;
  onStartHotkeyCapture: (id: string) => void;
  onClearHotkey: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onDelete: (id: string) => void;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const PadCard: React.FC<PadCardProps> = ({
  pad,
  activePlayback,
  isListeningHotkey,
  onPlay,
  onStop,
  onChangeVolume,
  onStartHotkeyCapture,
  onClearHotkey,
  onRename,
  onDelete,
}) => {
  const isPlaying = activePlayback?.padId === pad.id;
  const [progress, setProgress] = useState(0);
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(pad.name);

  useEffect(() => {
    setDraftName(pad.name);
  }, [pad.name]);

  useEffect(() => {
    if (!isPlaying || !activePlayback) {
      setProgress(0);
      return;
    }

    let rafId = 0;
    const effectiveDur = Math.max(0.05, activePlayback.durationSec - activePlayback.offsetSec);

    const update = () => {
      const elapsedSec = (performance.now() - activePlayback.startedAtPerf) / 1000;
      const pct = Math.max(0, Math.min(1, elapsedSec / effectiveDur));
      setProgress(pct);
      if (pct < 1) {
        rafId = requestAnimationFrame(update);
      }
    };
    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activePlayback]);

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== pad.name) {
      onRename(pad.id, trimmed);
    } else {
      setDraftName(pad.name);
    }
    setIsEditingName(false);
  };

  const hotkeyLabel = formatHotkey(pad.hotkey);
  const peaks = pad.peaks.length > 0 ? pad.peaks : Array.from({ length: 36 }, () => 0.25);

  return (
    <article
      className={`group flex flex-col rounded-xl border transition-colors duration-150 ${
        isPlaying
          ? 'bg-[#171D26] border-emerald-500/60'
          : 'bg-[#13161D] border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      {/* Card Header: Title + Unboxed Metadata + Hotkey Trigger */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {isEditingName ? (
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftName(pad.name);
                  setIsEditingName(false);
                }
              }}
              autoFocus
              maxLength={40}
              className="w-full bg-[#0B0D11] border border-emerald-500/60 rounded px-2 py-0.5 text-sm font-semibold text-slate-100 focus:outline-none"
            />
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <h3
                className="font-display text-sm font-semibold text-slate-100 truncate cursor-pointer"
                onDoubleClick={() => setIsEditingName(true)}
                title={pad.name}
              >
                {pad.name}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditingName(true)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-slate-200 transition-opacity shrink-0"
                title="Ubah nama pad"
                aria-label={`Ubah nama ${pad.name}`}
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
            <span>{pad.format}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(pad.durationSec)}</span>
            {pad.trimStartSec > 0.005 && (
              <>
                <span aria-hidden="true">·</span>
                <span title="Jeda hening awal yang dipangkas otomatis">
                  -{Math.round(pad.trimStartSec * 1000)}ms
                </span>
              </>
            )}
          </div>
        </div>

        {/* Hotkey Capture Button */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onStartHotkeyCapture(pad.id)}
            title={
              isListeningHotkey
                ? 'Tekan tombol keyboard untuk mengikat hotkey (Esc untuk batal)'
                : 'Klik untuk mengatur hotkey'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              isListeningHotkey
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : pad.hotkey
                  ? 'bg-[#0B0D11] border-white/[0.12] text-slate-200 hover:border-white/[0.25]'
                  : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Keyboard className="w-3 h-3 shrink-0" />
            <span>{isListeningHotkey ? 'Tekan tombol...' : hotkeyLabel}</span>
          </button>

          {pad.hotkey && !isListeningHotkey && (
            <button
              type="button"
              onClick={() => onClearHotkey(pad.id)}
              className="px-1.5 py-1 rounded text-[11px] text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] transition-colors"
              title="Hapus hotkey"
              aria-label={`Hapus hotkey ${pad.name}`}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Zero-Latency Trigger Surface (onPointerDown triggers immediately on press) */}
      <div className="px-4 py-1.5">
        <button
          type="button"
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            onPlay(pad);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onPlay(pad);
            }
          }}
          aria-label={
            isPlaying ? `Ulangi ${pad.name} dari awal` : `Putar ${pad.name}`
          }
          className={`relative w-full h-20 rounded-lg overflow-hidden border text-left transition-transform duration-75 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            isPlaying
              ? 'bg-emerald-500/10 border-emerald-500/40'
              : 'bg-[#0B0D11] border-white/[0.07] hover:border-white/[0.16]'
          }`}
        >
          {/* Progress Sweep Backdrop */}
          {isPlaying && (
            <div
              className="absolute inset-y-0 left-0 bg-emerald-500/15 pointer-events-none"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          )}

          {/* Waveform Bars */}
          <div className="relative z-10 h-full px-3 flex items-center justify-between gap-[3px]">
            {peaks.map((peak, i) => {
              const barRatio = i / peaks.length;
              const passed = isPlaying && barRatio <= progress;
              return (
                <span
                  key={i}
                  className={`flex-1 rounded-full transition-colors duration-75 ${
                    passed
                      ? 'bg-emerald-400'
                      : isPlaying
                        ? 'bg-emerald-500/35'
                        : 'bg-slate-600/60 group-hover:bg-slate-500/75'
                  }`}
                  style={{ height: `${Math.max(12, Math.round(peak * 82))}%` }}
                />
              );
            })}
          </div>

          {/* Center / Corner Action Label */}
          <div className="absolute bottom-1.5 right-2.5 z-20 flex items-center gap-1 text-[11px] font-medium pointer-events-none">
            {isPlaying ? (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <RotateCcw className="w-3 h-3" />
                <span>Tekan untuk ulang</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-400 group-hover:text-slate-200">
                <Play className="w-3 h-3 fill-current" />
                <span>Putar</span>
              </span>
            )}
          </div>
        </button>
      </div>

      {/* Bottom Row: Dedicated Per-Pad Volume Control + Stop & Delete */}
      <div className="px-4 pt-2 pb-3.5 flex items-center gap-3">
        <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          type="range"
          min={0}
          max={150}
          step={1}
          value={Math.round(pad.volume * 100)}
          onChange={(e) => onChangeVolume(pad.id, Number(e.target.value) / 100)}
          aria-label={`Volume ${pad.name}`}
          className="mixer-slider flex-1 min-w-0"
        />
        <span className="font-mono text-xs text-slate-300 tabular-nums w-10 text-right shrink-0">
          {Math.round(pad.volume * 100)}%
        </span>

        {isPlaying && (
          <button
            type="button"
            onClick={onStop}
            className="p-1.5 rounded-md bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 transition-colors shrink-0"
            title="Hentikan suara"
            aria-label={`Hentikan ${pad.name}`}
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onDelete(pad.id)}
          className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
          title="Hapus pad audio"
          aria-label={`Hapus ${pad.name}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </article>
  );
};
