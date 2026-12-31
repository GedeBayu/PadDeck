import type { HotkeyBinding } from '../types/soundboard';

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
]);

export function isModifierOnlyCode(code: string): boolean {
  return MODIFIER_CODES.has(code);
}

export function eventToHotkey(e: KeyboardEvent): HotkeyBinding | null {
  if (isModifierOnlyCode(e.code)) {
    return null;
  }
  return {
    code: e.code,
    ctrl: e.ctrlKey || undefined,
    alt: e.altKey || undefined,
    shift: e.shiftKey || undefined,
  };
}

export function hotkeyMatchesEvent(binding: HotkeyBinding | null, e: KeyboardEvent): boolean {
  if (!binding) return false;
  return (
    binding.code === e.code &&
    Boolean(binding.ctrl) === e.ctrlKey &&
    Boolean(binding.alt) === e.altKey &&
    Boolean(binding.shift) === e.shiftKey
  );
}

export function hotkeysEqual(a: HotkeyBinding | null, b: HotkeyBinding | null): boolean {
  if (!a || !b) return false;
  return (
    a.code === b.code &&
    Boolean(a.ctrl) === Boolean(b.ctrl) &&
    Boolean(a.alt) === Boolean(b.alt) &&
    Boolean(a.shift) === Boolean(b.shift)
  );
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Numpad')) {
    const suffix = code.slice(6);
    const map: Record<string, string> = {
      Add: 'Num +',
      Subtract: 'Num -',
      Multiply: 'Num *',
      Divide: 'Num /',
      Decimal: 'Num .',
      Enter: 'Num Enter',
    };
    return map[suffix] ?? `Num ${suffix}`;
  }
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Key')) return code.slice(3);
  if (code === 'Space') return 'Spasi';
  if (code === 'Escape') return 'Esc';
  if (code === 'Backquote') return '`';
  if (code === 'BracketLeft') return '[';
  if (code === 'BracketRight') return ']';
  if (code === 'Minus') return '-';
  if (code === 'Equal') return '=';
  return code;
}

export function formatHotkey(binding: HotkeyBinding | null): string {
  if (!binding) return 'Belum diatur';
  const parts: string[] = [];
  if (binding.ctrl) parts.push('Ctrl');
  if (binding.alt) parts.push('Alt');
  if (binding.shift) parts.push('Shift');
  parts.push(formatKeyCode(binding.code));
  return parts.join('+');
}

export function hotkeyToPynputString(binding: HotkeyBinding): string {
  const mods: string[] = [];
  if (binding.ctrl) mods.push('<ctrl>');
  if (binding.alt) mods.push('<alt>');
  if (binding.shift) mods.push('<shift>');

  let keyPart = binding.code.toLowerCase();
  if (binding.code.startsWith('Digit')) {
    keyPart = binding.code.slice(5);
  } else if (binding.code.startsWith('Key')) {
    keyPart = binding.code.slice(3).toLowerCase();
  } else if (/^F\d{1,2}$/.test(binding.code)) {
    keyPart = `<${binding.code.toLowerCase()}>`;
  } else if (binding.code === 'Space') {
    keyPart = '<space>';
  } else if (binding.code === 'Escape') {
    keyPart = '<esc>';
  } else if (binding.code.startsWith('Numpad')) {
    // pynput maps numpad digits by virtual key or character on Windows
    keyPart = binding.code.slice(6).toLowerCase();
  }

  return [...mods, keyPart].join('+');
}

export const QUICK_SUGGESTED_HOTKEYS: HotkeyBinding[] = [
  { code: 'Numpad1' },
  { code: 'Numpad2' },
  { code: 'Numpad3' },
  { code: 'Numpad4' },
  { code: 'Numpad5' },
  { code: 'Numpad6' },
  { code: 'Numpad7' },
  { code: 'Numpad8' },
  { code: 'Numpad9' },
  { code: 'F1' },
  { code: 'F2' },
  { code: 'F3' },
  { code: 'F4' },
];
