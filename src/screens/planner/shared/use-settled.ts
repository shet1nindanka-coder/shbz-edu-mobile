import { useEffect, useState } from 'react';

/** So long the choice in a list has to stand before the panel beside it asks the server for the content. */
const SETTLES_MS = 250;

/** The chosen row, once the choice has settled: a teacher who goes down a list reads one lesson and not six. Null — still going. */
export function useSettled(id: string): string | null {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(id), SETTLES_MS);
    return () => clearTimeout(timer);
  }, [id]);
  return settled === id ? id : null;
}
