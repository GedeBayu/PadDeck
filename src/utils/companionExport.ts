import type { AudioRoutingSettings, SoundPadMeta } from '../types/soundboard';
import { formatHotkey, hotkeyToPynputString } from './hotkey';

export function buildCompanionConfigJson(
  pads: SoundPadMeta[],
  settings: AudioRoutingSettings
): string {
  const payload = {
    app: 'PadDeck Companion',
    stopHotkey: hotkeyToPynputString(settings.stopHotkey),
    masterVolume: Number(settings.masterVolume.toFixed(2)),
    virtualOutputHint: 'CABLE Input (VB-Audio Virtual Cable)',
    pads: pads.map((pad) => ({
      name: pad.name,
      fileName: pad.fileName,
      volume: Number(pad.volume.toFixed(2)),
      hotkey: pad.hotkey ? hotkeyToPynputString(pad.hotkey) : null,
      hotkeyLabel: formatHotkey(pad.hotkey),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function buildPythonGlobalHotkeyScript(): string {
  return `"""
PadDeck Global Hotkey Companion (Windows)
Menjalankan hotkey global agar suara tetap bisa dipicu saat bermain Valorant fullscreen.
Aturan pemutaran identik:
- Menekan pad yang sama mengulang suara dari awal (tidak bertumpuk).
- Menekan pad lain otomatis menghentikan suara sebelumnya.
- Menekan tombol Stop menghentikan suara kapan saja.

Cara pakai:
1. pip install pygame pynput
2. Letakkan file paddeck_config.json dan seluruh file MP3/WAV di folder yang sama dengan script ini.
3. Jalankan: python paddeck_hotkey.py
"""

import json
import os
import threading
import pygame
from pynput import keyboard

CONFIG_FILE = "paddeck_config.json"

def main():
    if not os.path.exists(CONFIG_FILE):
        print(f"File {CONFIG_FILE} tidak ditemukan di folder ini.")
        return

    with open(CONFIG_FILE, "r", encoding="utf-8") as f:
        config = json.load(f)

    # Inisialisasi mixer dengan buffer kecil (512 samples) untuk latensi minimal
    pygame.mixer.pre_init(frequency=44100, size=-16, channels=2, buffer=512)
    # Opsional: isi devicename="CABLE Input (VB-Audio Virtual Cable)" untuk routing langsung
    pygame.mixer.init()

    sounds = {}
    master_vol = float(config.get("masterVolume", 1.0))
    lock = threading.Lock()

    def stop_all():
        with lock:
            pygame.mixer.stop()

    def trigger_pad(file_path, pad_volume, name):
        with lock:
            pygame.mixer.stop()  # Hentikan suara sebelumnya atau ulangi dari awal
            snd = sounds.get(file_path)
            if snd is not None:
                snd.set_volume(max(0.0, min(1.0, pad_volume * master_vol)))
                snd.play()
                print(f"[PLAY] {name}")

    hotkeys = {}
    stop_key = config.get("stopHotkey") or "<esc>"
    hotkeys[stop_key] = stop_all

    for pad in config.get("pads", []):
        fname = pad.get("fileName")
        hk = pad.get("hotkey")
        vol = float(pad.get("volume", 1.0))
        name = pad.get("name", fname)
        if fname and os.path.exists(fname):
            try:
                sounds[fname] = pygame.mixer.Sound(fname)
                if hk:
                    hotkeys[hk] = (lambda p=fname, v=vol, n=name: trigger_pad(p, v, n))
                    print(f"Siap: [{hk}] -> {name} ({fname})")
            except Exception as exc:
                print(f"Gagal memuat {fname}: {exc}")
        elif fname:
            print(f"File tidak ditemukan di folder: {fname}")

    print(f"\\nStop Global: [{stop_key}]")
    print("PadDeck Companion aktif. Tekan Ctrl+C di terminal untuk keluar.\\n")

    with keyboard.GlobalHotKeys(hotkeys) as listener:
        listener.join()

if __name__ == "__main__":
    main()
`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
