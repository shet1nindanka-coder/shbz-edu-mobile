import { useState } from 'react';

/**
 * The last value that was there: a sheet that opens on a picked row keeps drawing that row while it slides away, instead
 * of collapsing to an empty body the moment the choice is dropped.
 */
export function useHeld<T>(value: T | null): T | null {
  const [held, setHeld] = useState<T | null>(value);
  if (value !== null && value !== held) setHeld(value);
  return value ?? held;
}
