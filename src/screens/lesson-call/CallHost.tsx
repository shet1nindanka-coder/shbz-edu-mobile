import { StatusBar } from 'expo-status-bar';
import { useState, useSyncExternalStore } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { rejoinShownOf, subscribeRejoinShown } from '@/components/lesson-call-button';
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
 * offer to come back into a call the app was closed in. Dark in both themes: it is a picture, not paper.
 */
export function CallHost() {
  const { call, resumable, stageLessonId } = useLessonCall();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The layer itself is asked, not the window: on Android they may differ by the bars of the system.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const field = measured ?? { width: window.width, height: window.height };
  const full = call !== null && stageLessonId === call.lessonId;
  useDarkOfflineStrip(full);
  if (!call && !resumable) return null;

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
      ) : resumable && stageLessonId !== resumable.lessonId ? (
        <Resume lessonId={resumable.lessonId} field={field} />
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

function Resume({ lessonId, field }: { lessonId: string; field: { width: number; height: number } }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useAppNavigation();
  const { resumable, open, forget } = useLessonCall();
  const { dock, footers, keyboardTop, onBoard } = useCallSurroundings();
  // The button of this very lesson says the same words on the screen under it.
  const onLesson = useSyncExternalStore(subscribeRejoinShown, rejoinShownOf, rejoinShownOf) === lessonId;
  if (!resumable || onLesson) return null;
  // It stands at the right.
  const area = sideArea(freeArea({ screen: field, insets, dock, footers, keyboardTop, onBoard }), 'right', field.width / 2);
  return (
    <ResumeChip
      bottom={field.height - area.bottom}
      right={insets.right + theme.space.gutter}
      onResume={() => {
        open(resumable, { joinNow: true });
        navigation.open({ screen: 'lessonCall.main', lessonId });
      }}
      onDismiss={forget}
    />
  );
}
