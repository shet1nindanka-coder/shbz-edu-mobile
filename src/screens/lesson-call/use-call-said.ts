import { useCallback, useEffect, useState } from 'react';

import type { CallSnapshot } from '@/services/call';

import { leaderScreens, saidOnJoin, sharedBehindPin, type CallSaid } from './logic';

const SAID_MS = 3_000;
/** A device that has not changed by then has failed: what it does later is no answer to that press. */
const ANSWER_MS = 5_000;

export type CallDevice = 'mic' | 'camera';

/**
 * The short answers of a call over its picture (`CallSaid`): what is on right after joining, what a press of the microphone and of the camera has
 * done — said once the device has really changed, not as it is pressed —, and that a turned or an enlarged picture is so on this screen alone.
 */
export function useCallSaid(snapshot: CallSnapshot): { said: CallSaid | null; say: (said: CallSaid) => void; onDevice: (device: CallDevice) => void } {
  const { status, micOn, cameraOn } = snapshot;
  const [line, setLine] = useState<{ said: CallSaid; n: number } | null>(null);
  const [before, setBefore] = useState({ status, micOn, cameraOn });
  // The devices whose button was pressed and which have not answered yet. A camera that comes back with the app, or that the teacher has
  // switched off, is no answer to a press.
  const [pressed, setPressed] = useState<readonly CallDevice[]>([]);
  const next = (said: CallSaid) => setLine((shown) => ({ said, n: (shown?.n ?? 0) + 1 }));

  if (before.status !== status || before.micOn !== micOn || before.cameraOn !== cameraOn) {
    setBefore({ status, micOn, cameraOn });
    if (status === 'connected' && before.status === 'connecting') {
      const said = saidOnJoin(snapshot);
      if (said) next(said);
    } else if (status === 'connected') {
      const mic = before.micOn !== micOn && pressed.includes('mic');
      const camera = before.cameraOn !== cameraOn && pressed.includes('camera');
      if (mic) next(micOn ? 'micOn' : 'micOff');
      if (camera) next(cameraOn ? 'cameraOn' : 'cameraOff');
      if (mic || camera) setPressed(pressed.filter((device) => !(device === 'mic' && mic) && !(device === 'camera' && camera)));
    }
  }

  useEffect(() => {
    if (!line) return;
    const timer = setTimeout(() => setLine(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [line]);

  useEffect(() => {
    if (pressed.length === 0) return;
    const timer = setTimeout(() => setPressed([]), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [pressed]);

  return {
    said: line?.said ?? null,
    say: useCallback((said: CallSaid) => setLine((shown) => ({ said, n: (shown?.n ?? 0) + 1 })), []),
    onDevice: useCallback((device: CallDevice) => setPressed((known) => (known.includes(device) ? known : [...known, device])), []),
  };
}

/** The leader's shared screen that has come behind a pinned picture; null — nothing to tell. */
export function useSharedBehindPin({ tiles, pinnedKey }: Pick<CallSnapshot, 'tiles' | 'pinnedKey'>): string | null {
  const shared = leaderScreens(tiles);
  const [known, setKnown] = useState<{ screens: readonly string[]; asked: string | null }>({ screens: shared, asked: null });
  const asked = sharedBehindPin({ tiles, pinnedKey, known: known.screens, asked: known.asked });
  if (asked !== known.asked || shared.join(' ') !== known.screens.join(' ')) setKnown({ screens: shared, asked });
  return asked;
}
