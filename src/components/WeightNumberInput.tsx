import { useEffect, useRef, useState } from 'react';

interface WeightNumberInputProps {
  value: number;
  onChange: (next: number) => void;
  className?: string;
  min?: number;
  max?: number;
  ariaLabel?: string;
}

/**
 * Uncontrolled-while-focused numeric input for weights:
 * allows freely clearing to empty or typing intermediate decimals like "0." or "12.",
 * live-commits valid positive numbers, and reverts gracefully on blur if left blank/invalid.
 */
export function WeightNumberInput({
  value,
  onChange,
  className = 'weight-num-input',
  min = 0.1,
  max = 9999,
  ariaLabel = '权重',
}: WeightNumberInputProps) {
  const [draft, setDraft] = useState<string>(() => String(value));
  const [focused, setFocused] = useState(false);
  const initialOnFocusRef = useRef<number>(value);
  const skipBlurCommitRef = useRef(false);

  // Sync external updates (slider drags, weight presets, restore default) when not actively typing
  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const commitOrRevert = (raw: string) => {
    const trimmed = raw.trim();
    const num = Number(trimmed);
    if (trimmed !== '' && Number.isFinite(num) && num >= min) {
      const clamped = Math.min(max, Math.round(num * 10) / 10);
      onChange(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => {
        initialOnFocusRef.current = value;
        skipBlurCommitRef.current = false;
        setFocused(true);
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Allow empty, digits, and at most one decimal point
        if (!/^\d*\.?\d*$/.test(next)) return;
        setDraft(next);
        if (next === '' || next === '.' || next.endsWith('.')) return;
        const num = Number(next);
        if (Number.isFinite(num) && num >= min && num <= max) {
          onChange(Math.round(num * 10) / 10);
        }
      }}
      onBlur={(e) => {
        setFocused(false);
        if (skipBlurCommitRef.current) {
          skipBlurCommitRef.current = false;
          return;
        }
        commitOrRevert(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          skipBlurCommitRef.current = true;
          const prev = initialOnFocusRef.current;
          onChange(prev);
          setDraft(String(prev));
          e.currentTarget.blur();
        }
      }}
    />
  );
}
