import { useState, type ReactNode } from 'react';

import { isCharCounterVisible } from '@/domain/char-counter';

import { CharCounter } from '../char-counter';

type CharCounterInput = {
  value: string | undefined;
  defaultValue: string | undefined;
  maxLength: number | undefined;
  /** The caller's own label-row node: when set it wins over the counter (94 R14). */
  labelAside: ReactNode;
  onChangeText: ((text: string) => void) | undefined;
};

/**
 * The automatic counter of `TextField` / `TextArea` (94 R14): with `maxLength` set, the label row's right
 * slot shows «287 / 300» once `isCharCounterVisible`. A controlled field counts its `value`; an uncontrolled
 * one counts what was typed, so its `onChangeText` is wrapped.
 */
export function useCharCounterAside({ value, defaultValue, maxLength, labelAside, onChangeText }: CharCounterInput): {
  labelAside: ReactNode;
  onChangeText: ((text: string) => void) | undefined;
} {
  const [typedLength, setTypedLength] = useState(() => defaultValue?.length ?? 0);
  const controlled = value !== undefined;
  const length = controlled ? value.length : typedLength;
  const counter =
    maxLength !== undefined && isCharCounterVisible(length, maxLength) ? <CharCounter length={length} max={maxLength} /> : null;
  const track = !controlled && maxLength !== undefined;
  return {
    labelAside: labelAside ?? counter,
    onChangeText: track
      ? (text: string) => {
          setTypedLength(text.length);
          onChangeText?.(text);
        }
      : onChangeText,
  };
}
