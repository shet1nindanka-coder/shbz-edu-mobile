import { useState } from 'react';

/**
 * Remembers the last non-null value. A sheet is told to close by setting its subject to `null`; its
 * content must stay as it was while the exit animation plays. A subject built anew on every render needs
 * `same`: without it each render would look like another subject.
 */
export function useLatched<T>(value: T | null, same: (left: T, right: T) => boolean = Object.is): T | null {
  const [latched, setLatched] = useState<T | null>(value);
  if (value !== null && (latched === null || !same(value, latched))) setLatched(value);
  return value ?? latched;
}
