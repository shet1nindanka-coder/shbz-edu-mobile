import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { failedActionText, hasErrorCode, qk, useApi } from '@/api';
import type { TopicListItem } from '@/api/types';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, IconButton, Notice, Text, useEventAnnouncement } from '@/ui';

import { PlaceField } from './place-field';
import { LIST_TOP, applyOrder, atRest, followMoved, isSameOrder, moveInOrder, moveToPlace, reconcileOrder, shiftOf, type ListPlace } from './topic-order';

export type ReorderSheetProps = {
  visible: boolean;
  /** The list as the server has it. */
  topics: readonly TopicListItem[];
  onClose: () => void;
  onSaved: () => void;
};

/** So long after a move a press on another topic's arrow is the second half of a double one. */
const SAME_PRESS_MS = 400;
/**
 * The topic is let go: no press for so long — at an end of the list there is none to wait for —, and the list glides back to where it has no empty room.
 * He presses about once a second while he moves one.
 */
const LET_GO_MS = { atEnd: 700, between: 2500 } as const;
const GLIDE_MS = 450;
/** The press that took the focus from a place has been answered by then. */
const LEFT_MS = 200;

/**
 * Topic order (docs/spec/07-developer-content.md §1.1, §3.5, §7 Q9) — DEVELOPER only. The site's HTML5
 * drag & drop does not exist on touch, so the order is arranged with up / down buttons, or by typing the place, and saved once. Saving: the full id
 * list goes to `PUT /topics/order`, applied optimistically and rolled back to the server order on any failure.
 *
 * The moved topic keeps its place under the finger — the list is scrolled by what it has passed, and at its ends gets the room it lacks
 * (`followMoved`), until it is let go (`atRest`) — and the fill of a chosen row: the second press took the neighbour and undid the first
 * (разработчик, round 9). A place that is being typed counts at once: the number pad of an iPhone has no key to confirm it with, and «Сохранить»
 * stayed grey, or saved the order without it.
 */
export function ReorderSheet({ visible, topics, onClose, onSaved }: ReorderSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const serverOrder = topics.map((topic) => topic.id);
  const [draft, setDraft] = useState<readonly string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wait = useRetryWait();
  const theme = useTheme();
  const announce = useEventAnnouncement();
  // The topic that was moved last.
  const [movedId, setMovedId] = useState<string | null>(null);
  // … a moment ago.
  const justMoved = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  const scroller = useRef<ScrollViewInstance>(null);
  // Where the list stands, and its heights without the room at its ends.
  const place = useRef<ListPlace>(LIST_TOP);
  const size = useRef({ viewport: 0, content: 0 });
  const [room, setRoom] = useState({ before: 0, after: 0 });
  const heights = useRef(new Map<string, number>());
  // The list goes there once the topic stands at its new place: before that the browser takes the scroll back.
  const following = useRef(false);
  useLayoutEffect(() => {
    if (!following.current) return;
    following.current = false;
    scroller.current?.scrollTo({ y: place.current.offset, animated: false });
  });
  // The place that is being typed.
  const [typing, setTyping] = useState<{ id: string; digits: string } | null>(null);
  const reducedMotion = useReducedMotion();
  const resting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(resting.current ?? undefined), []);
  const letGo = () => {
    if (place.current.before === 0 && place.current.after === 0) return;
    scroller.current?.scrollTo({ y: atRest(place.current, size.current).glideTo, animated: !reducedMotion });
    resting.current = setTimeout(
      () => {
        place.current = atRest(place.current, size.current).place;
        following.current = true;
        setRoom({ before: 0, after: 0 });
      },
      reducedMotion ? 0 : GLIDE_MS,
    );
  };
  const startOver = () => {
    clearTimeout(resting.current ?? undefined);
    place.current = LIST_TOP;
    setRoom({ before: 0, after: 0 });
    setTyping(null);
    setDraft(null);
    setMovedId(null);
    setError(null);
  };
  // The user's arrangement follows the server list: deleted topics drop out, new ones are appended.
  const order = draft === null ? serverOrder : reconcileOrder(draft, serverOrder);
  const titles = new Map(topics.map((topic) => [topic.id, topic.title]));
  // With the place that is being typed: what «Сохранить» saves.
  const typedOrder = typing !== null && typing.digits !== '' ? moveToPlace(order, typing.id, Number(typing.digits)) : order;
  const changed = !isSameOrder(typedOrder, serverOrder);
  const listKey = qk('content', 'listTopics');

  const move = (id: string, next: readonly string[]) => {
    if (next === order) return;
    justMoved.current = true;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      justMoved.current = false;
    }, SAME_PRESS_MS);
    setMovedId(id);
    setDraft(next);
    place.current = followMoved(place.current, shiftOf(order, next, id, (other) => (heights.current.get(other) ?? theme.sizes.row) + theme.space.xs), size.current);
    following.current = true;
    setRoom({ before: place.current.before, after: place.current.after });
    clearTimeout(resting.current ?? undefined);
    const at = next.indexOf(id);
    resting.current = setTimeout(letGo, at === 0 || at === next.length - 1 ? LET_GO_MS.atEnd : LET_GO_MS.between);
    announce(format(m.content.reorder.placed, { title: titles.get(id) ?? '', place: next.indexOf(id) + 1, total: next.length }));
  };

  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(leaving.current ?? undefined), []);
  /** The typed place is taken: confirmed, or its field was left. */
  const takeTyped = (id: string) => {
    clearTimeout(leaving.current ?? undefined);
    if (typing?.id !== id) return;
    setTyping(null);
    move(id, typedOrder);
  };
  const takeTypedRef = useRef(takeTyped);
  useEffect(() => {
    takeTypedRef.current = takeTyped;
  });

  /** An arrow; a place that has been typed elsewhere meanwhile comes first. */
  const press = (id: string, way: 'up' | 'down') => {
    const next = moveInOrder(typedOrder, id, way);
    if (next === typedOrder) return;
    // The list may be a frame behind the finger.
    if (movedId !== id && justMoved.current) return;
    clearTimeout(leaving.current ?? undefined);
    setTyping(null);
    move(id, next);
  };

  const save = useMutation({
    mutationFn: (ids: string[]) => api.content.reorderTopics(ids),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const before = queryClient.getQueryData<TopicListItem[]>(listKey);
      if (before) queryClient.setQueryData<TopicListItem[]>(listKey, applyOrder(before, ids));
      return { before };
    },
    onSuccess: () => {
      startOver();
      void queryClient.invalidateQueries({ queryKey: qk('content') });
      onSaved();
    },
    onError: (failure, _ids, context) => {
      if (context?.before) queryClient.setQueryData(listKey, context.before);
      wait.note(failure);
      // The set of topics changed under the user: drop the arrangement and show the fresh list.
      if (hasErrorCode(failure, 'listChanged')) setDraft(null);
      void queryClient.invalidateQueries({ queryKey: listKey });
      setError(failedActionText(failure, dict.topics.reorder.saveFailed));
    },
  });

  const close = () => {
    if (save.isPending) return;
    startOver();
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      closeLabel={m.common.actions.close}
      title={m.content.reorder.title}
      dismissible={!save.isPending}
      scrollRef={scroller}
      onScrolled={(offset) => {
        place.current = { ...place.current, offset };
      }}
      onMeasured={({ viewport, content }) => {
        const { before, after } = place.current;
        size.current = { viewport, content: before === 0 && after === 0 ? content : size.current.content };
      }}
      // A short list would grow the sheet by that room, and carry its rows away from the finger.
      holdHeight={movedId !== null}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error" text={error} testID="reorder-error" /> : null}
          <RetryWaitLine seconds={wait.seconds} testID="reorder-wait" />
          <Button
            label={save.isPending ? m.common.states.saving : dict.common.save}
            loading={save.isPending}
            disabled={!changed || wait.waiting}
            onPress={() => {
              setError(null);
              setTyping(null);
              setDraft(typedOrder);
              save.mutate([...typedOrder]);
            }}
            testID="reorder-save"
          />
        </View>
      }
      testID="reorder-sheet"
    >
      <View style={[styles.root, { paddingTop: room.before, paddingBottom: room.after }]} testID="reorder-list">
        {order.map((id, index) => {
          const title = titles.get(id) ?? '';
          return (
            <View
              key={id}
              onLayout={(event) => heights.current.set(id, event.nativeEvent.layout.height)}
              style={[styles.row, index < order.length - 1 ? styles.divider : null, id === movedId ? styles.moved : null]}
              testID={`reorder-row-${id}`}
            >
              <PlaceField
                place={index + 1}
                typed={typing?.id === id ? typing.digits : null}
                onTyped={(digits) => setTyping({ id, digits })}
                onConfirm={() => takeTyped(id)}
                onLeave={() => {
                  // A moment later: left by a press on an arrow, the list would go from under that press.
                  clearTimeout(leaving.current ?? undefined);
                  leaving.current = setTimeout(() => takeTypedRef.current(id), LEFT_MS);
                }}
                accessibilityLabel={format(m.content.reorder.place, { title })}
                disabled={save.isPending}
                testID={`reorder-place-${id}`}
              />
              <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
                {title}
              </Text>
              <IconButton
                icon="arrowUp"
                accessibilityLabel={format(m.content.reorder.moveUp, { title })}
                disabled={index === 0 || save.isPending}
                onPress={() => press(id, 'up')}
                testID={`reorder-up-${id}`}
              />
              <IconButton
                icon="arrowDown"
                accessibilityLabel={format(m.content.reorder.moveDown, { title })}
                disabled={index === order.length - 1 || save.isPending}
                onPress={() => press(id, 'down')}
                testID={`reorder-down-${id}`}
              />
            </View>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: t.sizes.row,
    paddingVertical: t.space.xs,
  },
  // None under the last one: the footer's own line follows.
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  // Not `rowSelected`: on the surface of a sheet it cannot be seen.
  moved: { backgroundColor: t.colors.soft2, borderRadius: t.radii.md },
  title: { flex: 1, minWidth: 0 },
  footer: { gap: t.space.sm },
}));
