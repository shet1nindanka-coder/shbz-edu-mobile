import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Calls `onEnd` once `active` has stood for `ms` in front of the person: the time counts only while the app is in the foreground, and
 * after a return it starts anew. A line with a way back («Отметка снята · Вернуть») used to run out in the pocket of the teacher.
 */
export function useForegroundTimeout(active: boolean, ms: number, onEnd: () => void): void {
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => clearTimeout(timer);
    const start = () => {
      stop();
      timer = setTimeout(() => end.current(), ms);
    };
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') start();
    const subscription = AppState.addEventListener('change', (next) => (next === 'active' ? start() : stop()));
    return () => {
      stop();
      subscription.remove();
    };
  }, [active, ms]);
}
