import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Delete,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  X,
  Eraser,
} from 'lucide-react';

export type KeypadMode = 'numpad' | 'qwerty';

const KEYPAD_MODE_KEY = 'eva-keypad-mode-v1';

interface VirtualKeypadProps {
  open: boolean;
  onClose: () => void;
  initialMode?: KeypadMode;
}

const QWERTY_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '/'],
];

const SYMBOL_ROWS: string[][] = [
  ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
  ['-', '_', '=', '+', '[', ']', '{', '}', '|', '\\'],
  [';', ':', '\'', '"', ',', '.', '<', '>', '?'],
  ['~', '`', '/', ':', '@', '.', '-', '_'],
];

function isTextEditable(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const blocked = new Set([
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ]);
    return !blocked.has(el.type.toLowerCase()) && !el.readOnly && !el.disabled;
  }
  return false;
}

function getTargetLabel(el: HTMLInputElement | HTMLTextAreaElement | null): string {
  if (!el) return '';
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  if (el.placeholder) return el.placeholder.slice(0, 36);
  if (el.name) return el.name;
  return el.tagName === 'TEXTAREA' ? 'Text area' : 'Text field';
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function VirtualKeypad({ open, onClose, initialMode }: VirtualKeypadProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const lastTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [targetLabel, setTargetLabel] = useState<string>('');
  const [mode, setMode] = useState<KeypadMode>(() => {
    if (initialMode) return initialMode;
    try {
      const saved = localStorage.getItem(KEYPAD_MODE_KEY);
      if (saved === 'numpad' || saved === 'qwerty') return saved;
    } catch {
      // ignore storage errors
    }
    return 'numpad';
  });
  const [shift, setShift] = useState(false);
  const [caps, setCaps] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [scratchpad, setScratchpad] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  useEffect(() => {
    try {
      localStorage.setItem(KEYPAD_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, [mode]);

  useEffect(() => {
    const captureTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      if (panelRef.current?.contains(target)) return;
      if (isTextEditable(target)) {
        lastTargetRef.current = target;
        setTargetLabel(getTargetLabel(target));
      }
    };

    // Capture currently focused element on mount / open
    if (open && document.activeElement) {
      captureTarget(document.activeElement);
    }

    const onFocusIn = (e: FocusEvent) => captureTarget(e.target);
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [open]);

  const getActiveTarget = useCallback((): HTMLInputElement | HTMLTextAreaElement | null => {
    const active = document.activeElement;
    if (active instanceof Element && !panelRef.current?.contains(active) && isTextEditable(active)) {
      lastTargetRef.current = active;
      return active;
    }
    const last = lastTargetRef.current;
    if (last && document.contains(last) && isTextEditable(last)) {
      return last;
    }
    return null;
  }, []);

  const vibrate = () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(6);
      }
    } catch {
      // ignore unsupported vibrate
    }
  };

  const insertText = useCallback(
    (raw: string) => {
      vibrate();
      const ch = !symbols && (shift || caps) ? raw.toUpperCase() : raw;
      const target = getActiveTarget();
      if (target) {
        target.focus();
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        const next = target.value.slice(0, start) + ch + target.value.slice(end);
        setNativeValue(target, next);
        try {
          const caret = start + ch.length;
          target.setSelectionRange(caret, caret);
        } catch {
          // number/email inputs may throw on setSelectionRange
        }
      } else {
        setScratchpad((prev) => prev + ch);
      }
      if (shift && !caps) setShift(false);
    },
    [caps, getActiveTarget, shift, symbols]
  );

  const handleBackspace = useCallback(() => {
    vibrate();
    const target = getActiveTarget();
    if (target) {
      target.focus();
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      if (start !== end) {
        setNativeValue(target, target.value.slice(0, start) + target.value.slice(end));
        try {
          target.setSelectionRange(start, start);
        } catch {
          // ignore
        }
      } else if (start > 0) {
        const next = target.value.slice(0, start - 1) + target.value.slice(end);
        setNativeValue(target, next);
        try {
          target.setSelectionRange(start - 1, start - 1);
        } catch {
          // ignore
        }
      }
    } else {
      setScratchpad((prev) => prev.slice(0, -1));
    }
  }, [getActiveTarget]);

  const handleClear = useCallback(() => {
    vibrate();
    const target = getActiveTarget();
    if (target) {
      target.focus();
      setNativeValue(target, '');
    } else {
      setScratchpad('');
    }
  }, [getActiveTarget]);

  const handleEnter = useCallback(() => {
    vibrate();
    const target = getActiveTarget();
    if (!target) {
      setScratchpad((prev) => `${prev}\n`);
      return;
    }
    target.focus();
    if (target instanceof HTMLTextAreaElement) {
      insertText('\n');
      return;
    }
    const downEvt = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    const notCancelled = target.dispatchEvent(downEvt);
    target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
    if (notCancelled && target.form) {
      if (typeof target.form.requestSubmit === 'function') {
        target.form.requestSubmit();
      } else {
        target.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
    }
  }, [getActiveTarget, insertText]);

  const handleArrow = useCallback(
    (dir: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown') => {
      vibrate();
      const target = getActiveTarget();
      if (!target) return;
      target.focus();
      if (dir === 'ArrowLeft' || dir === 'ArrowRight') {
        const delta = dir === 'ArrowLeft' ? -1 : 1;
        try {
          const pos = (target.selectionStart ?? target.value.length) + delta;
          const clamped = Math.max(0, Math.min(target.value.length, pos));
          target.setSelectionRange(clamped, clamped);
        } catch {
          // ignore
        }
      }
      target.dispatchEvent(new KeyboardEvent('keydown', { key: dir, code: dir, bubbles: true, cancelable: true }));
    },
    [getActiveTarget]
  );

  const handleCopyScratchpad = async () => {
    if (!scratchpad) return;
    try {
      await navigator.clipboard.writeText(scratchpad);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!open) return null;

  const activeRows = symbols ? SYMBOL_ROWS : QWERTY_ROWS;
  const preventFocusLoss = (e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault();
  };

  const keyClass =
    'eva-keypad-key h-10 rounded-lg border border-slate-300/80 dark:border-slate-700/90 bg-white/95 dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-[0.97] text-slate-900 dark:text-slate-100 text-sm font-medium transition-all flex items-center justify-center select-none touch-manipulation shadow-[0_1px_0_rgba(15,23,42,0.08)] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)]';
  const funcKeyClass =
    'eva-keypad-key h-10 rounded-lg border border-slate-300/80 dark:border-slate-700/90 bg-slate-200/85 dark:bg-slate-900/80 hover:bg-slate-300/80 dark:hover:bg-slate-800 active:scale-[0.97] text-slate-800 dark:text-slate-200 text-xs font-semibold transition-all flex items-center justify-center gap-1 select-none touch-manipulation';

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Eva Built-in Keypad"
      onMouseDown={preventFocusLoss}
      onPointerDown={preventFocusLoss}
      className={`mica-window fixed left-1/2 -translate-x-1/2 bottom-[58px] z-[925] rounded-[12px] border border-slate-300/85 dark:border-slate-700/85 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_72px_-12px_rgba(0,0,0,0.75)] overflow-hidden transition-[width] ${
        mode === 'numpad'
          ? 'w-[min(320px,calc(100vw-20px))]'
          : 'w-[min(680px,calc(100vw-20px))]'
      }`}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-100/75 dark:bg-[#0D131C]/75">
        <div className="flex items-center gap-2 min-w-0">
          <Keyboard className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Built-in Keypad
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {targetLabel ? `Target: ${targetLabel}` : 'Tap any input field, or use scratchpad'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 rounded-lg bg-slate-200/85 dark:bg-slate-800/90 border border-slate-300/60 dark:border-slate-700/70">
            <button
              type="button"
              onMouseDown={preventFocusLoss}
              onClick={() => setMode('numpad')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                mode === 'numpad'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              123 Pad
            </button>
            <button
              type="button"
              onMouseDown={preventFocusLoss}
              onClick={() => setMode('qwerty')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                mode === 'qwerty'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Keyboard
            </button>
          </div>
          <button
            type="button"
            onMouseDown={preventFocusLoss}
            onClick={onClose}
            aria-label="Close keypad"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scratchpad preview when no input field is focused */}
      {!targetLabel && (
        <div className="px-3 py-2 border-b border-slate-200/70 dark:border-slate-800/80 bg-white/60 dark:bg-[#101722]/70 flex items-center gap-2">
          <div className="flex-1 min-w-0 font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
            {scratchpad || <span className="text-slate-400">Scratchpad output appears here…</span>}
          </div>
          {scratchpad && (
            <>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={handleCopyScratchpad}
                className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => setScratchpad('')}
                aria-label="Clear scratchpad"
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Key Grid */}
      <div className="p-2.5 space-y-1.5">
        {mode === 'numpad' ? (
          <div className="grid grid-cols-4 gap-1.5">
            {['7', '8', '9'].map((k) => (
              <button key={k} type="button" onMouseDown={preventFocusLoss} onClick={() => insertText(k)} className={`${keyClass} font-mono tabular-nums text-base`}>
                {k}
              </button>
            ))}
            <button type="button" onMouseDown={preventFocusLoss} onClick={handleBackspace} aria-label="Backspace" className={funcKeyClass}>
              <Delete className="w-4 h-4" />
            </button>

            {['4', '5', '6'].map((k) => (
              <button key={k} type="button" onMouseDown={preventFocusLoss} onClick={() => insertText(k)} className={`${keyClass} font-mono tabular-nums text-base`}>
                {k}
              </button>
            ))}
            <button type="button" onMouseDown={preventFocusLoss} onClick={() => insertText(':')} className={`${funcKeyClass} font-mono text-sm`}>
              :
            </button>

            {['1', '2', '3'].map((k) => (
              <button key={k} type="button" onMouseDown={preventFocusLoss} onClick={() => insertText(k)} className={`${keyClass} font-mono tabular-nums text-base`}>
                {k}
              </button>
            ))}
            <button type="button" onMouseDown={preventFocusLoss} onClick={() => insertText('-')} className={`${funcKeyClass} font-mono text-sm`}>
              -
            </button>

            <button type="button" onMouseDown={preventFocusLoss} onClick={() => insertText('.')} className={`${keyClass} font-mono text-base`}>
              .
            </button>
            <button type="button" onMouseDown={preventFocusLoss} onClick={() => insertText('0')} className={`${keyClass} font-mono tabular-nums text-base`}>
              0
            </button>
            <button type="button" onMouseDown={preventFocusLoss} onClick={() => insertText('/')} className={`${keyClass} font-mono text-sm`}>
              /
            </button>
            <button type="button" onMouseDown={preventFocusLoss} onClick={handleClear} className={funcKeyClass}>
              CLR
            </button>

            <button type="button" onMouseDown={preventFocusLoss} onClick={() => handleArrow('ArrowLeft')} aria-label="Cursor left" className={funcKeyClass}>
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button type="button" onMouseDown={preventFocusLoss} onClick={() => handleArrow('ArrowRight')} aria-label="Cursor right" className={funcKeyClass}>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onMouseDown={preventFocusLoss}
              onClick={handleEnter}
              className="col-span-2 h-10 rounded-lg bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all select-none"
            >
              <CornerDownLeft className="w-4 h-4" />
              Enter
            </button>
          </div>
        ) : (
          <>
            {activeRows.map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-center gap-1">
                {rowIdx === 3 && (
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={() => {
                      vibrate();
                      if (symbols) {
                        setSymbols(false);
                      } else if (shift) {
                        setCaps((v) => !v);
                        setShift(false);
                      } else if (caps) {
                        setCaps(false);
                      } else {
                        setShift(true);
                      }
                    }}
                    className={`h-10 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold transition-all shrink-0 flex items-center justify-center gap-1 select-none ${
                      shift || caps
                        ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0] dark:border-[#2563EB]'
                        : 'border-slate-300/80 dark:border-slate-700/90 bg-slate-200/85 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 hover:bg-slate-300/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{caps ? 'CAPS' : 'Shift'}</span>
                  </button>
                )}

                {row.map((key) => {
                  const display = !symbols && (shift || caps) ? key.toUpperCase() : key;
                  return (
                    <button
                      key={`${rowIdx}-${key}`}
                      type="button"
                      onMouseDown={preventFocusLoss}
                      onClick={() => insertText(key)}
                      className={`${keyClass} flex-1 min-w-0`}
                    >
                      {display}
                    </button>
                  );
                })}

                {rowIdx === 3 && (
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={handleBackspace}
                    aria-label="Backspace"
                    className={`${funcKeyClass} px-2.5 sm:px-3 shrink-0`}
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            {/* Bottom control row */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => {
                  vibrate();
                  setSymbols((v) => !v);
                }}
                className={`${funcKeyClass} px-2.5 sm:px-3 shrink-0`}
              >
                {symbols ? 'ABC' : '#+='}
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => insertText('  ')}
                className={`${funcKeyClass} px-2 shrink-0 hidden sm:flex`}
              >
                Tab
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => insertText(' ')}
                className={`${keyClass} flex-1 text-xs text-slate-500 dark:text-slate-400`}
              >
                Space
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => handleArrow('ArrowLeft')}
                aria-label="Cursor left"
                className={`${funcKeyClass} w-8 sm:w-9 shrink-0`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => handleArrow('ArrowUp')}
                aria-label="Arrow up"
                className={`${funcKeyClass} w-8 sm:w-9 shrink-0 hidden sm:flex`}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => handleArrow('ArrowDown')}
                aria-label="Arrow down"
                className={`${funcKeyClass} w-8 sm:w-9 shrink-0 hidden sm:flex`}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={() => handleArrow('ArrowRight')}
                aria-label="Cursor right"
                className={`${funcKeyClass} w-8 sm:w-9 shrink-0`}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={handleClear}
                className={`${funcKeyClass} px-2 shrink-0`}
                title="Clear field"
              >
                CLR
              </button>
              <button
                type="button"
                onMouseDown={preventFocusLoss}
                onClick={handleEnter}
                className="h-10 px-3 sm:px-4 rounded-lg bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 select-none"
              >
                <CornerDownLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Enter</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
