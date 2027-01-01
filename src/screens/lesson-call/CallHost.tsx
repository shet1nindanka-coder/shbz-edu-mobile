import { StatusBar } from 'expo-status-bar';
import { useState, useSyncExternalStore } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { rejoinShownOf, subscribeRejoinShown } from '@/components/lesson-call-button';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useLessonCall } from '@/providers';
import { useDarkOfflineStrip } from '@/services/network';
import { ThemeProvider, useTheme } from '@/theme';

import { CallSurface } from './call-surface';
import { ResumeChip } from './resume-chip';
import { useCallSurroundings } from './use-call-area';
import { freeArea, sideArea } from './window-logic';

/**
 * The one place the lesson call is drawn (docs/spec/95-sync-lesson-call.md §3.8.2): an overlay of the root layout
 * after the dock, so the lock cover lies above it and every screen, the whiteboard included, below it. Full window
 * while the call page is in front (`stageLessonId`), a floating window otherwise, nothing without a call — then only the
 * offer to come back: into a call the app was closed in, and for a few seconds into one he has just hung up. Dark in both themes: it is a
 * picture, not paper.
 *
 * On «Занятие» of this very lesson «Видеозвонок» stands in the header, right under the chip: there only the words are left of it, and the finger goes
 * through to the button (Софья, round 10).
 */
export function CallHost() {
  const { call, resumable, left, stageLessonId } = useLessonCall();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The layer itself is asked, not the window: on Android they may differ by the bars of the system.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const field = measured ?? { width: window.width, height: window.height };
  const full = call !== null && stageLessonId === call.lessonId;
  useDarkOfflineStrip(full);
  const offered = left ?? resumable;
  if (!call && !offered) return null;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={({ nativeEvent: { layout } }) => {
        // A window being put away may measure nothing: the picture keeps the size it had.
        if (layout.width <= 0 || layout.height <= 0) return;
        if (layout.width !== measured?.width || layout.height !== measured?.height) setMeasured({ width: layout.width, height: layout.height });
      }}
    >
      {call ? (
        <ThemeProvider mode="dark">
          {full ? <StatusBar style="light" /> : null}
          <CallSurface key={engineKey(call.engine)} call={call} full={full} field={field} insets={insets} />
        </ThemeProvider>
      ) : offered && stageLessonId !== offered.lessonId ? (
        <Resume key={left ? 'left' : 'resumable'} field={field} />
      ) : null}
    </View>
  );
}

/** Another call is another surface: nothing of the previous one — its zoom, its sheets — may stay. */
const engineKeys = new WeakMap<object, number>();
let lastKey = 0;
function engineKey(engine: object): number {
  const known = engineKeys.get(engine);
  if (known !== undefined) return known;
  lastKey += 1;
  engineKeys.set(engine, lastKey);
  return lastKey;
}

function Resume({ field }: { field: { width: number; height: number } }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useAppNavigation();
  const { m } = useI18n();
  const { resumable, left, open, forget } = useLessonCall();
  const offered = left ?? resumable;
  const { dock, footers, keyboardTop, onBoard } = useCallSurroundings();
  // The button of this very lesson stands on the screen under it, and after a restart it says the same words.
  const shownOnLesson = useSyncExternalStore(subscribeRejoinShown, rejoinShownOf, rejoinShownOf);
  if (!offered || (!left && shownOnLesson === offered.lessonId)) return null;
  const { lessonId, title, role } = offered;
  // It stands at the right.
  const free = freeArea({ screen: field, insets, dock, footers, keyboardTop, onBoard });
  const area = sideArea(free, 'right', field.width / 2);
  // What has just been said stands at the top of a phone, over the header: at the bottom of «Занятие» it lay on «Сдать фото» for its eight
  // seconds, and she had left the call to take that photo (Даша, round 8). The whiteboard keeps it between its islands, a tablet over the plan.
  const isOnTop = left !== null && !onBoard && !theme.tablet;
  return (
    <ResumeChip
      at={isOnTop ? { top: free.top } : { bottom: field.height - area.bottom }}
      right={insets.right + theme.space.gutter}
      room={area.right - area.left}
      said={left ? (role === 'student' ? m.lessonCall.leftStudent : m.lessonCall.left) : null}
      onlySaid={shownOnLesson === lessonId}
      onResume={() => {
        open({ lessonId, title, role }, { joinNow: true });
        // Back to where it was: over the whiteboard it was a window, and it is one again.
        if (!left?.inWindow) navigation.open({ screen: 'lessonCall.main', lessonId });
      }}
      onDismiss={forget}
    />
  );
}
