import { useQuery } from '@tanstack/react-query';
import { useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { useApi } from '@/api';
import { useOpenRole, useSession } from '@/providers';
import { useLaunchReady } from '@/providers/launch-ready';
import { useSystemPicker } from '@/services/photos';
import { useNativeWindows, useOverlayCovered } from '@/ui';

import { AiConsentSheet, type AiConsentAnswer } from './ai-consent-sheet';
import { ENTRY_STILL_MS, curtainLeft, entryStage, isEntryShown, mayEntryStand, passedEntries, type EntryEvent, type EntryStage } from './entry-logic';
import { AI_CONSENT_KEY, useSendAiAnswer } from './use-send-ai-answer';

/** Start of this run of the app. Not the time of day: that may be put right meanwhile, and the visual check holds it still. */
const STARTED_AT = performance.now();

/**
 * The question about the AI as a pupil comes in (owner 01.01.2027, docs/spec/101-sync-contract.md §7): the same window with the same two equal buttons, over
 * whatever page of his he has opened, and only an answer closes it. So the AI is on for everybody from the first day, and nobody has to find a switch.
 *
 * Mounted once, by the root layout: it belongs to no page. Who is asked is the server's word (`asksAtEntry`). Without a connection nobody knows it, and there
 * is no window. Nothing starts by itself after an answer here (96 R38): the pages are read again, the photos that lie in a homework wait for his press.
 */
export function AiConsentEntry() {
  const { status, user } = useSession();
  const role = useOpenRole();
  const signedOut = status === 'signedOut';
  // Closed after a failure, he is asked again when he comes in again.
  useEffect(() => {
    if (signedOut) passedEntries.clear();
  }, [signedOut]);
  if (role !== 'STUDENT' || !user) return null;
  // One per session: what was open, or passed, is nobody else's. The window goes with the session, and nothing is written.
  return <EntryQuestion key={user.id} userId={user.id} />;
}

function EntryQuestion({ userId }: { userId: string }) {
  const api = useApi();
  const query = useQuery({ queryKey: AI_CONSENT_KEY, queryFn: () => api.consent.getAiConsent() });
  const asks = query.data?.asksAtEntry ?? null;
  const [stage, setStage] = useState<EntryStage>(() => (passedEntries.has(userId) ? 'passed' : 'quiet'));
  const happened = (event: EntryEvent) => setStage((now) => entryStage(now, event));
  // While drawing, not in an effect: a window whose question was answered elsewhere is not drawn once more.
  const settled = entryStage(stage, { type: 'asks', asks });
  if (settled !== stage) setStage(settled);

  // Closed after a failure: kept beside this component, which an error of the root layout would mount anew. Somebody has answered: what is asked after that
  // is a new question.
  useEffect(() => {
    if (stage === 'passed') passedEntries.add(userId);
    else if (asks === false) passedEntries.delete(userId);
  }, [asks, stage, userId]);

  const free = useEntryFree();
  const waits = stage === 'waiting' && free;
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => setStage((now) => entryStage(now, { type: 'still' })), ENTRY_STILL_MS);
    return () => clearTimeout(timer);
  }, [waits]);

  const sendAnswer = useSendAiAnswer();
  const send = async (allow: boolean) => {
    happened({ type: 'pressed' });
    const refusal = await sendAnswer(allow);
    if (refusal !== null) happened({ type: 'refused' });
    return refusal;
  };
  const settle = (answer: AiConsentAnswer) => happened({ type: answer === 'dismissed' ? 'closed' : 'recorded' });

  return <AiConsentSheet atEntry visible={isEntryShown(stage)} send={send} onSettle={settle} />;
}

/** Nothing is in the way of a window that comes without a press, now. */
function useEntryFree(): boolean {
  const launched = useLaunched();
  const covered = useOverlayCovered();
  const segments = useSegments() as string[];
  const window = useNativeWindows();
  const picker = useSystemPicker();
  return mayEntryStand({ launched, covered, segments, otherWindow: window || picker });
}

/** The launch picture of this run has left. */
function useLaunched(): boolean {
  const ready = useLaunchReady();
  const reducedMotion = useReducedMotion();
  const [over, setOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), curtainLeft(performance.now() - STARTED_AT, reducedMotion));
    return () => clearTimeout(timer);
  }, [reducedMotion]);
  return ready && over;
}
