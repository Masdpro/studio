'use client';

import { useEffect, useRef } from 'react';

/**
 * One box per digit (a PIN or an emailed code): typing moves on, backspace moves back, pasting fills them
 * all, and `onDone` fires once every box has a digit. `secret` shows dots instead of digits (for a PIN).
 */
export function CodeBoxes({ length, value, onChange, onDone, secret, autoFocus = true, disabled, invalid }: {
  length: number;
  value: string;
  onChange: (v: string) => void;
  onDone?: (v: string) => void;
  secret?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    if (autoFocus) refs.current[Math.min(value.length, length - 1)]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);
  const set = (v: string) => {
    const clean = v.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    refs.current[Math.min(clean.length, length - 1)]?.focus();
    if (clean.length === length) onDone?.(clean);
  };
  return (
    <div className="flex justify-center gap-3" onPaste={(e) => { e.preventDefault(); set(e.clipboardData.getData('text')); }}>
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          inputMode="numeric"
          autoComplete={i === 0 && !secret ? 'one-time-code' : 'off'}
          aria-label={`${secret ? 'PIN' : 'Code'} digit ${i + 1}`}
          disabled={disabled}
          type={secret ? 'password' : 'text'}
          maxLength={1}
          value={value[i] ?? ''}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '').slice(-1);
            if (!d) return;
            set((value.slice(0, i) + d).slice(0, length));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              const next = value.slice(0, Math.max(0, value.length - 1));
              onChange(next);
              refs.current[Math.max(0, next.length)]?.focus();
            }
          }}
          onFocus={(e) => e.target.select()}
          className={`${length > 4 ? 'h-14 w-11 sm:w-12' : 'h-[70px] w-[62px]'} rounded-2xl border-[1.5px] bg-white text-center ${secret ? 'text-4xl' : 'text-2xl'} font-bold text-[#16120f] outline-none transition focus:border-2 focus:border-[#ff8f66] focus:ring-4 focus:ring-[#ff8f66]/15 ${invalid ? 'border-[#d93c3c]' : 'border-[#e6e2dc]'}`}
        />
      ))}
    </div>
  );
}
