/**
 * The shots a student has taken and the server has not got yet, wired to the app (rules: `@/services/unsent-photos`).
 *
 * A page:
 *
 *   const { photos, progress, failure, rejected, shots } = useUnsentPhotos({ kind: 'homework', id: assignmentId });
 *   const keys = unsentPhotos.add(place, files, { cropping: true });   // the moment they are taken, BEFORE the crop window
 *   unsentPhotos.settle(keys[0], cropped);                             // … its answer; null — left out. A homework shot goes up now
 *   unsentPhotos.settle(keys[0], cropped, { hold: true });             // … or waits for the press: the AI is off, attached is handed in
 *   const { left, rejected } = await unsentPhotos.send(assignmentId);  // «Загрузить», «Сдать на проверку»: what waits goes up
 *
 * A shot that waits with `tried: false` is held: nothing has broken off, he has not pressed yet. One with `tried: true` was on its way.
 *
 * Shots of a number of a lesson: the page sends them itself (`submitLessonItem`), all of the number at once —
 * `unsentPhotos.markTried(keys, item.submission?.id ?? null)` before the request, `unsentPhotos.remove(keys)` when the lesson has
 * taken them. They go by themselves when the lesson or the number is closed, or when the hand-in is found to have arrived after all.
 */
import { useQueryClient, type QueryCacheNotifyEvent } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { qk, useApi } from '@/api';
import type { GetHomeworkResponse, GetLessonResponse, ScheduleResponse } from '@/api/types';
import { format, getDictionary, getMobileDictionary, plural } from '@/i18n';
import { LIVE_LESSON_KEY } from '@/services/live-lesson';
import { subscribeOnline } from '@/services/network';
import {
  createUnsentPhotoSender,
  createUnsentPhotosStore,
  isHomeworkGone,
  isOpenInSchedule,
  unsentPhotoFiles,
  type UnsentPhotoSender,
  type UnsentPhotoTexts,
  type UnsentPhotosStore,
  type UnsentPlace,
  type UnsentSnapshot,
} from '@/services/unsent-photos';

import { getQueryClient } from './query';
import { getAppRuntime, getRequestLocale } from './services';

function texts(): UnsentPhotoTexts {
  const locale = getRequestLocale();
  const { photos, lessonView } = getDictionary(locale).student;
  const own = getMobileDictionary(locale).studentWork.photos;
  return {
    uploadFailed: photos.uploadFailed,
    tooLarge: (size, max) => format(lessonView.photosTooLarge, { size, max }),
    alreadyThere: (n) => (n === 1 ? own.alreadyThere : plural(locale, n, own.alreadyThereForms)),
  };
}

let shared: { store: UnsentPhotosStore; sender: UnsentPhotoSender } | null = null;

function ours(): { store: UnsentPhotosStore; sender: UnsentPhotoSender } {
  if (shared) return shared;
  const store = createUnsentPhotosStore({ storage: getAppRuntime().storage, files: unsentPhotoFiles });
  shared = { store, sender: createUnsentPhotoSender({ store, api: () => getAppRuntime().api, queryClient: getQueryClient, texts }) };
  return shared;
}

/** What the pages of a student do with their shots; see the header of this file. */
export const unsentPhotos: Pick<UnsentPhotoSender, 'add' | 'settle' | 'remove' | 'markTried' | 'send' | 'waitSeconds' | 'dismissRejected'> = {
  add: (place, files, options) => ours().sender.add(place, files, options),
  settle: (key, file, options) => ours().sender.settle(key, file, options),
  remove: (keys) => ours().sender.remove(keys),
  markTried: (keys, handInId) => ours().sender.markTried(keys, handInId),
  send: (assignmentId) => ours().sender.send(assignmentId),
  waitSeconds: () => ours().sender.waitSeconds(),
  dismissRejected: (assignmentId) => ours().sender.dismissRejected(assignmentId),
};

/** The shots of one place: an immutable snapshot. */
export function useUnsentPhotos(place: UnsentPlace): UnsentSnapshot {
  const { store } = ours();
  const snapshot = () => store.snapshot(place);
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
}

function snapshotOfLesson(store: UnsentPhotosStore, lessonId: string): () => ReadonlyMap<string, UnsentSnapshot> {
  let last: ReadonlyMap<string, UnsentSnapshot> = new Map();
  return () => {
    const places = store.places().filter((place) => place.kind === 'lesson' && place.lessonId === lessonId);
    const same = places.length === last.size && places.every((place) => last.get(place.id) === store.snapshot(place));
    if (!same) last = new Map(places.map((place) => [place.id, store.snapshot(place)]));
    return last;
  };
}

/** The shots of every number of a lesson that has some, by item: an immutable map, the same one until something changes. */
export function useUnsentOfLesson(lessonId: string): ReadonlyMap<string, UnsentSnapshot> {
  const { store } = ours();
  const snapshot = useMemo(() => snapshotOfLesson(store, lessonId), [lessonId, store]);
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
}

/**
 * The homeworks with a photo that is on the phone alone: «фото не сдано» of a row. While it goes up, too: the row stood without a word
 * between «фото не сдано» and «Проверяется…», in the very seconds a slow line makes him look at it (Илья).
 */
export function useUnsentHomeworks(): ReadonlySet<string> {
  const { store } = ours();
  return useSyncExternalStore(store.subscribe, store.homeworks, store.homeworks);
}

/** How many shots there are: a sign-out deletes them, and its question says so. */
export function useUnsentPhotosCount(): number {
  const { store } = ours();
  return useSyncExternalStore(store.subscribe, store.count, store.count);
}

// ───────────────────────────── the session ─────────────────────────────

/** A user is signed in: his shots come back, those of anybody else go. */
export function openUnsentPhotos(userId: string): void {
  void ours().store.open(userId);
}

/** The session is over but the user may come back (it has expired): what he has taken stays for him. */
export function releaseUnsentPhotos(): void {
  ours().store.release();
}

/** Everything goes: the sign-out that has asked, new demo data. */
export function clearUnsentPhotos(): Promise<void> {
  return ours().store.clear();
}

// ───────────────────────────── what the reads of the app say of them ─────────────────────────────

const HOMEWORK_KEY = qk('studentWork', 'getHomework');

const isUnder = (queryKey: readonly unknown[], prefix: readonly unknown[]) => prefix.every((part, index) => queryKey[index] === part);

/**
 * Mounted once for a student (`ShellEffects`). It asks for nothing the pages do not ask for, but one thing: with the connection back, a
 * homework whose photos have had no answer is read again — read, nothing is sent —, so the list does not call «не загружено» what is.
 */
export function useKeepUnsentPhotos(): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const { store, sender } = ours();
  useEffect(() => {
    const read = (event: QueryCacheNotifyEvent) => {
      if (event.type !== 'updated') return;
      const { query, action } = event;
      if (action.type === 'error' && isUnder(query.queryKey, HOMEWORK_KEY) && isHomeworkGone(action.error)) return sender.homeworkGone(String(query.queryKey[2]));
      if (action.type !== 'success') return;
      if (isUnder(query.queryKey, HOMEWORK_KEY)) sender.homeworkRead(String(query.queryKey[2]), (query.state.data as GetHomeworkResponse).assignment.photos);
      else if (isUnder(query.queryKey, LIVE_LESSON_KEY)) {
        const lesson = query.state.data as GetLessonResponse;
        const schedule = queryClient.getQueryData<ScheduleResponse>(qk('studentStudy', 'getSchedule'));
        sender.lessonRead(lesson, action.manual !== true, (lessonId) => isOpenInSchedule(schedule, lessonId, Date.parse(lesson.serverNow)));
      }
    };
    const askAgain = () => {
      for (const place of store.places()) {
        if (place.kind !== 'homework' || !store.entries(place).some(({ tried, status }) => tried && status !== 'sending')) continue;
        void queryClient.prefetchQuery({ queryKey: qk('studentWork', 'getHomework', place.id), queryFn: ({ signal }) => api.studentWork.getHomework(place.id, { signal }), staleTime: 0 });
      }
    };
    const stops = [queryClient.getQueryCache().subscribe(read), subscribeOnline((online) => (online ? askAgain() : undefined))];
    return () => stops.forEach((stop) => stop());
  }, [api, queryClient, sender, store]);
}
