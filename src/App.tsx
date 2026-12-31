import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Menu,
  Plus,
  Search,
  Square,
  Upload,
  Sparkles,
} from 'lucide-react';
import { HotkeyGuideView } from './components/HotkeyGuideView';
import { PadCard } from './components/PadCard';
import { RoutingGuideView } from './components/RoutingGuideView';
import { Sidebar } from './components/Sidebar';
import { audioEngine } from './services/audioEngine';
import {
  deleteSoundRecord,
  loadAllStoredSounds,
  loadRoutingSettings,
  saveRoutingSettings,
  saveSoundRecord,
  updateSoundMeta,
} from './services/storage';
import type {
  ActivePlayback,
  AppView,
  AudioDeviceOption,
  AudioFormat,
  AudioRoutingSettings,
  HotkeyBinding,
  SoundPadMeta,
} from './types/soundboard';
import {
  createStarterWavSamples,
  detectLeadingSilenceSeconds,
  extractWaveformPeaks,
} from './utils/audioSamples';
import {
  eventToHotkey,
  formatHotkey,
  hotkeyMatchesEvent,
  hotkeysEqual,
  QUICK_SUGGESTED_HOTKEYS,
} from './utils/hotkey';

type FormatFilter = 'ALL' | AudioFormat;

function inferAudioFormat(fileName: string, mimeType: string): AudioFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mp3') || mimeType === 'audio/mpeg' || mimeType === 'audio/mp3') {
    return 'MP3';
  }
  if (
    lower.endsWith('.wav') ||
    mimeType === 'audio/wav' ||
    mimeType === 'audio/x-wav' ||
    mimeType === 'audio/wave'
  ) {
    return 'WAV';
  }
  return null;
}

function cleanDisplayName(fileName: string): string {
  return fileName.replace(/\.(mp3|wav)$/i, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('board');
  const [pads, setPads] = useState<SoundPadMeta[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [activePlayback, setActivePlayback] = useState<ActivePlayback | null>(null);
  const [settings, setSettings] = useState<AudioRoutingSettings>(() => loadRoutingSettings());
  const [devices, setDevices] = useState<AudioDeviceOption[]>([]);
  const [routingWarning, setRoutingWarning] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; message: string } | null>(null);

  const [listeningPadId, setListeningPadId] = useState<string | null>(null);
  const [isListeningStopKey, setIsListeningStopKey] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const padsRef = useRef<SoundPadMeta[]>(pads);
  padsRef.current = pads;
  const settingsRef = useRef<AudioRoutingSettings>(settings);
  settingsRef.current = settings;

  const sinkIdSupported = useMemo(() => audioEngine.isSinkIdSupported(), []);

  const showNotice = useCallback((type: 'error' | 'info', message: string) => {
    setNotice({ type, message });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  const refreshDevices = useCallback(async () => {
    const list = await audioEngine.listAudioDevices();
    setDevices(list);
  }, []);

  const handleRequestDeviceLabels = useCallback(async () => {
    const granted = await audioEngine.requestMicrophonePermissionForLabels();
    if (!granted) {
      showNotice('error', 'Izin perangkat audio ditolak oleh browser.');
    }
    await refreshDevices();
  }, [refreshDevices, showNotice]);

  // Subscribe to monophonic engine state updates
  useEffect(() => {
    const unsub = audioEngine.subscribe((playback) => {
      setActivePlayback(playback);
    });
    return unsub;
  }, []);

  // Load persisted local sounds from IndexedDB & decode into RAM
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const records = await loadAllStoredSounds();
        const loadedMetas: SoundPadMeta[] = [];

        for (const rec of records) {
          try {
            const buffer = await audioEngine.decodeAudio(rec.audioData);
            audioEngine.cacheBuffer(rec.meta.id, buffer);
            loadedMetas.push(rec.meta);
          } catch {
            // Skip corrupted entry cleanly
          }
        }

        if (!cancelled) {
          setPads(loadedMetas);
        }
      } catch {
        if (!cancelled) {
          showNotice('error', 'Gagal memuat koleksi audio lokal dari penyimpanan browser.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingInitial(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showNotice]);

  // Enumerate devices & apply routing preferences
  useEffect(() => {
    void refreshDevices();
    const handleDeviceChange = () => {
      void refreshDevices();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [refreshDevices]);

  useEffect(() => {
    saveRoutingSettings(settings);
    void audioEngine.applyRoutingSettings(settings).then((warn) => {
      setRoutingWarning(warn);
    });
  }, [settings]);

  const handleUpdateSettings = useCallback((patch: Partial<AudioRoutingSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const findNextAvailableHotkey = useCallback((currentPads: SoundPadMeta[]): HotkeyBinding | null => {
    for (const candidate of QUICK_SUGGESTED_HOTKEYS) {
      const used = currentPads.some((p) => hotkeysEqual(p.hotkey, candidate));
      if (!used && !hotkeysEqual(settingsRef.current.stopHotkey, candidate)) {
        return candidate;
      }
    }
    return null;
  }, []);

  const ingestAudioBufferRecord = useCallback(
    async (
      name: string,
      fileName: string,
      format: AudioFormat,
      arrayBuffer: ArrayBuffer,
      existingPads: SoundPadMeta[]
    ): Promise<SoundPadMeta> => {
      const decoded = await audioEngine.decodeAudio(arrayBuffer);
      const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const peaks = extractWaveformPeaks(decoded, 44);
      const trimStartSec = detectLeadingSilenceSeconds(decoded);
      const autoHotkey = findNextAvailableHotkey(existingPads);

      const meta: SoundPadMeta = {
        id,
        name,
        fileName,
        format,
        sizeBytes: arrayBuffer.byteLength,
        durationSec: decoded.duration,
        trimStartSec,
        volume: 1.0,
        hotkey: autoHotkey,
        peaks,
        createdAt: Date.now() + existingPads.length,
      };

      audioEngine.cacheBuffer(id, decoded);
      await saveSoundRecord({ meta, audioData: arrayBuffer });
      return meta;
    },
    [findNextAvailableHotkey]
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const added: SoundPadMeta[] = [];
      const rejected: string[] = [];
      let workingPads = [...padsRef.current];

      for (const file of files) {
        const format = inferAudioFormat(file.name, file.type);
        if (!format) {
          rejected.push(file.name);
          continue;
        }

        try {
          const arrayBuffer = await file.arrayBuffer();
          const meta = await ingestAudioBufferRecord(
            cleanDisplayName(file.name),
            file.name,
            format,
            arrayBuffer,
            workingPads
          );
          added.push(meta);
          workingPads = [...workingPads, meta];
        } catch {
          rejected.push(file.name);
        }
      }

      if (added.length > 0) {
        setPads((prev) => [...prev, ...added]);
        showNotice('info', `${added.length} file audio siap diputar.`);
      }

      if (rejected.length > 0) {
        showNotice(
          'error',
          `Format tidak didukung atau gagal dibaca (${rejected.join(', ')}). Gunakan file MP3 atau WAV.`
        );
      }
    },
    [ingestAudioBufferRecord, showNotice]
  );

  const handleLoadStarterSamples = useCallback(async () => {
    const samples = createStarterWavSamples();
    const added: SoundPadMeta[] = [];
    let workingPads = [...padsRef.current];

    for (const sample of samples) {
      try {
        const meta = await ingestAudioBufferRecord(
          sample.name,
          sample.fileName,
          'WAV',
          sample.data,
          workingPads
        );
        added.push(meta);
        workingPads = [...workingPads, meta];
      } catch {
        // Ignore single failure
      }
    }

    if (added.length > 0) {
      setPads((prev) => [...prev, ...added]);
      showNotice('info', `${added.length} contoh WAV berhasil dimuat.`);
    }
  }, [ingestAudioBufferRecord, showNotice]);

  const handlePlayPad = useCallback((pad: SoundPadMeta) => {
    audioEngine.playPad(pad);
  }, []);

  const handleStop = useCallback(() => {
    audioEngine.stop();
  }, []);

  const handleChangePadVolume = useCallback((id: string, volume: number) => {
    audioEngine.updateActivePadVolume(id, volume);
    setPads((prev) => prev.map((p) => (p.id === id ? { ...p, volume } : p)));
    void updateSoundMeta(id, { volume });
  }, []);

  const handleRenamePad = useCallback((id: string, name: string) => {
    setPads((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
    void updateSoundMeta(id, { name });
  }, []);

  const handleDeletePad = useCallback((id: string) => {
    audioEngine.removeBuffer(id);
    setPads((prev) => prev.filter((p) => p.id !== id));
    void deleteSoundRecord(id);
  }, []);

  const handleBindPadHotkey = useCallback((padId: string, binding: HotkeyBinding | null) => {
    setPads((prev) =>
      prev.map((p) => {
        if (p.id === padId) {
          void updateSoundMeta(p.id, { hotkey: binding });
          return { ...p, hotkey: binding };
        }
        // Prevent duplicate hotkey on another pad
        if (binding && hotkeysEqual(p.hotkey, binding)) {
          void updateSoundMeta(p.id, { hotkey: null });
          return { ...p, hotkey: null };
        }
        return p;
      })
    );
  }, []);

  // Global Keyboard Listener for Pad Triggers, Stop Key, & Hotkey Recording
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Allow range sliders to still pass non-arrow keys if not typing text,
      // but block hotkeys while typing in text search or rename inputs
      const isTextInput =
        isFormInput &&
        !(target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'range');

      if (listeningPadId) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setListeningPadId(null);
          return;
        }
        if (e.code === 'Backspace' || e.code === 'Delete') {
          handleBindPadHotkey(listeningPadId, null);
          setListeningPadId(null);
          return;
        }
        const parsed = eventToHotkey(e);
        if (parsed) {
          handleBindPadHotkey(listeningPadId, parsed);
          setListeningPadId(null);
        }
        return;
      }

      if (isListeningStopKey) {
        e.preventDefault();
        e.stopPropagation();
        const parsed = eventToHotkey(e);
        if (parsed) {
          handleUpdateSettings({ stopHotkey: parsed });
          setIsListeningStopKey(false);
        }
        return;
      }

      if (isTextInput) return;

      // Ignore held-down auto-repeat so sound does not stutter-restart continuously
      if (e.repeat) return;

      if (hotkeyMatchesEvent(settingsRef.current.stopHotkey, e)) {
        e.preventDefault();
        audioEngine.stop();
        return;
      }

      const matchedPad = padsRef.current.find((p) => hotkeyMatchesEvent(p.hotkey, e));
      if (matchedPad) {
        e.preventDefault();
        audioEngine.playPad(matchedPad);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listeningPadId, isListeningStopKey, handleBindPadHotkey, handleUpdateSettings]);

  const filteredPads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pads.filter((p) => {
      if (formatFilter !== 'ALL' && p.format !== formatFilter) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.fileName.toLowerCase().includes(q) ||
          formatHotkey(p.hotkey).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pads, searchQuery, formatFilter]);

  const activePad = useMemo(
    () => (activePlayback ? pads.find((p) => p.id === activePlayback.padId) ?? null : null),
    [activePlayback, pads]
  );

  const viewTitle =
    activeView === 'board'
      ? 'Soundboard Utama'
      : activeView === 'routing'
        ? 'Routing Discord & Valorant'
        : 'Manajemen Hotkey';

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0B0D11] text-slate-100">
      <Sidebar
        activeView={activeView}
        onChangeView={setActiveView}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        devices={devices}
        onRefreshDevices={refreshDevices}
        sinkIdSupported={sinkIdSupported}
        routingWarning={routingWarning}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Bar: Clean 3-Zone Contract */}
        <header className="h-14 px-4 sm:px-6 border-b border-white/[0.08] bg-[#0B0D11] flex items-center justify-between gap-4 shrink-0">
          {/* Zone 1: Mobile menu + Context Title + Unboxed Count */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-300 hover:bg-white/[0.06]"
              aria-label="Buka panel mixer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <h1 className="font-display text-base font-semibold text-slate-100 truncate">
              {viewTitle}
            </h1>
            <span className="hidden sm:inline text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {pads.length} audio · 1 suara aktif
            </span>
          </div>

          {/* Zone 2: Search & Format Filter (only on board view) */}
          {activeView === 'board' ? (
            <div className="hidden md:flex items-center gap-2.5 max-w-md flex-1 justify-center">
              <div className="relative flex-1 max-w-[240px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari audio atau hotkey..."
                  aria-label="Cari audio atau hotkey"
                  className="w-full bg-[#13161D] border border-white/[0.09] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
                />
              </div>

              <div className="flex items-center gap-0.5 p-0.5 bg-[#13161D] border border-white/[0.08] rounded-lg shrink-0">
                {(['ALL', 'MP3', 'WAV'] as FormatFilter[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormatFilter(fmt)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      formatFilter === fmt
                        ? 'bg-white/[0.1] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {fmt === 'ALL' ? 'Semua' : fmt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* Zone 3: Stop Button + Add Local File */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleStop}
              title={`Hentikan suara kapan saja (${formatHotkey(settings.stopHotkey)})`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activePad
                  ? 'bg-rose-500 hover:bg-rose-400 text-white'
                  : 'bg-[#13161D] border border-white/[0.1] text-slate-300 hover:text-white hover:border-rose-500/50'
              }`}
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
              <span className="hidden sm:inline font-mono text-[10px] opacity-80">
                ({formatHotkey(settings.stopHotkey)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Tambah Audio</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>
        </header>

        {/* Active Notice Banner (Errors / Import Confirmations) */}
        {notice && (
          <div
            role="status"
            className={`px-6 py-2 text-xs font-medium border-b flex items-center justify-between ${
              notice.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            }`}
          >
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-current opacity-70 hover:opacity-100 ml-4"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Viewport Body */}
        <main
          className="flex-1 overflow-y-auto relative"
          onDragOver={(e) => {
            if (activeView !== 'board') return;
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) {
              setIsDraggingOver(false);
            }
          }}
          onDrop={(e) => {
            if (activeView !== 'board') return;
            e.preventDefault();
            setIsDraggingOver(false);
            if (e.dataTransfer.files?.length) {
              void handleFilesSelected(e.dataTransfer.files);
            }
          }}
        >
          {/* Drag & Drop File Overlay */}
          {isDraggingOver && activeView === 'board' && (
            <div className="fixed inset-0 lg:left-[280px] z-40 bg-[#0B0D11]/90 border-2 border-dashed border-emerald-400 m-4 rounded-xl flex flex-col items-center justify-center gap-2 pointer-events-none">
              <Upload className="w-8 h-8 text-emerald-400" />
              <p className="font-display text-base font-semibold text-slate-100">
                Lepaskan file MP3 atau WAV di sini
              </p>
              <p className="text-xs text-slate-400">
                Audio akan langsung didekode ke RAM untuk pemutaran tanpa jeda
              </p>
            </div>
          )}

          {activeView === 'board' && (
            <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
              {/* Mobile Search Row */}
              <div className="md:hidden mb-4 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari audio..."
                    className="w-full bg-[#13161D] border border-white/[0.09] rounded-lg pl-8 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
                  />
                </div>
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value as FormatFilter)}
                  aria-label="Filter format audio"
                  className="bg-[#13161D] border border-white/[0.09] rounded-lg px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="ALL">Semua</option>
                  <option value="MP3">MP3</option>
                  <option value="WAV">WAV</option>
                </select>
              </div>

              {/* Active Playback Summary Strip (only shown when playing or listening hotkey) */}
              {(activePad || listeningPadId) && (
                <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#13161D] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
                  {listeningPadId ? (
                    <span className="text-amber-200 font-medium">
                      Mode rekam hotkey aktif — tekan tombol keyboard yang diinginkan (Esc untuk batal, Backspace untuk hapus).
                    </span>
                  ) : activePad ? (
                    <>
                      <div className="flex items-center gap-2 text-slate-200">
                        <AudioLines className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          Sedang memutar: <strong className="text-white">{activePad.name}</strong>
                        </span>
                      </div>
                      <span className="text-slate-400">
                        Tekan pad yang sama untuk mengulang dari awal, atau pad lain untuk langsung berganti.
                      </span>
                    </>
                  ) : null}
                </div>
              )}

              {isLoadingInitial ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-44 rounded-xl bg-[#13161D] border border-white/[0.06] animate-pulse"
                    />
                  ))}
                </div>
              ) : pads.length === 0 ? (
                <div className="mt-8 rounded-2xl bg-[#13161D] border border-white/[0.08] p-8 sm:p-12 text-center max-w-xl mx-auto space-y-5">
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-display text-lg font-semibold text-slate-100">
                      Tambahkan File Audio MP3 atau WAV Lokal
                    </h2>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Seret file suara ke halaman ini atau pilih dari komputer Anda. Semua suara
                      disimpan lokal di browser untuk pemutaran instan tanpa jeda.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Pilih File MP3 / WAV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleLoadStarterSamples()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Muat 4 Contoh Cue WAV</span>
                    </button>
                  </div>
                </div>
              ) : filteredPads.length === 0 ? (
                <div className="mt-10 text-center space-y-2">
                  <p className="text-sm text-slate-300">
                    Tidak ada pad yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFormatFilter('ALL');
                    }}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    Tampilkan semua audio
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                  {filteredPads.map((pad) => (
                    <PadCard
                      key={pad.id}
                      pad={pad}
                      activePlayback={activePlayback}
                      isListeningHotkey={listeningPadId === pad.id}
                      onPlay={handlePlayPad}
                      onStop={handleStop}
                      onChangeVolume={handleChangePadVolume}
                      onStartHotkeyCapture={(id) => {
                        setIsListeningStopKey(false);
                        setListeningPadId((curr) => (curr === id ? null : id));
                      }}
                      onClearHotkey={(id) => handleBindPadHotkey(id, null)}
                      onRename={handleRenamePad}
                      onDelete={handleDeletePad}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeView === 'routing' && (
            <RoutingGuideView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              devices={devices}
              onRefreshDevices={refreshDevices}
              onRequestDeviceLabels={handleRequestDeviceLabels}
              onTestTone={() => audioEngine.playRoutingTestTone()}
              sinkIdSupported={sinkIdSupported}
            />
          )}

          {activeView === 'hotkeys' && (
            <HotkeyGuideView
              pads={pads}
              settings={settings}
              isListeningStopKey={isListeningStopKey}
              onStartStopKeyCapture={() => {
                setListeningPadId(null);
                setIsListeningStopKey((curr) => !curr);
              }}
              listeningPadId={listeningPadId}
              onStartPadKeyCapture={(id) => {
                setIsListeningStopKey(false);
                setListeningPadId((curr) => (curr === id ? null : id));
              }}
              onClearPadKey={(id) => handleBindPadHotkey(id, null)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
