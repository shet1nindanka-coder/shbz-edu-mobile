import { StatusBar } from 'expo-status-bar';
import { useState, useSyncExternalStore } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { rejoinShownOf, subscribeRejoinShown } from '@/components/lesson-call-button';
import { useAppNavigation } from '@/navigation';
import { useLessonCall } from '@/providers';
import { ThemeProvider, useTheme } from '@/theme';
import { useWindowContentTop } from '@/ui';

import { CallSurface } from './call-surface';
import { ResumeChip } from './resume-chip';
import { useCallSurroundings } from './use-call-area';
import { boardGap, freeArea } from './window-logic';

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
  // The strip «нет сети» stands above this layer and makes it lower than the window.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const underStrip = useWindowContentTop() > 0;
  const field = measured ?? { width: window.width, height: window.height };
  if (!call && !resumable) return null;

  const full = call !== null && stageLessonId === call.lessonId;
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
          {/* The strip is light and lies under the clock itself. */}
          {full && !underStrip ? <StatusBar style="light" /> : null}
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
  const { dock, keyboardTop, onBoard } = useCallSurroundings();
  // The button of this very lesson says the same words on the screen under it.
  const onLesson = useSyncExternalStore(subscribeRejoinShown, rejoinShownOf, rejoinShownOf) === lessonId;
  if (!resumable || onLesson) return null;
  const area = freeArea({ screen: field, insets, dock, keyboardTop });
  return (
    <ResumeChip
      bottom={onBoard ? insets.bottom + boardGap(field.width) : field.height - area.bottom}
      right={insets.right + theme.space.gutter}
      onResume={() => {
        open(resumable, { joinNow: true });
        navigation.open({ screen: 'lessonCall.main', lessonId });
      }}
      onDismiss={forget}
    />
  );
}
