// Two lessons of one pupil at the same hour (102 R19, 4.14): the one he has chosen stays on every page, whoever reads the live lesson. The rules —
// tests/live-lesson.test.ts; the question and the rows of the tab are tested with the tab.
import { describe, expect, it } from '@jest/globals';
import type { ReactNode } from 'react';

import type { GetLessonResponse } from '@/api/types';

import { byTestId, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const service = () => require('@/services/live-lesson') as typeof import('@/services/live-lesson');
const providers = () => require('@/providers') as typeof import('@/providers');
const network = () => require('@/services/network') as typeof import('@/services/network');

const LIVE = 'les_live';
const BESIDE = 'les_beside';
const TITLE = 'Информатика вечером';

/** Артём is at his lesson, and another one of his is on beside it, with a teacher and a name of its own. */
const artem = (url = '/student/lesson') =>
  visit({
    as: 'artem@example.com',
    url,
    arrange: ({ mock }) => {
      const { store } = mock.backend;
      const live = store.lessons.get(LIVE)!;
      const row = store.participants.by('lessonId', LIVE).find(({ studentId }) => studentId === 'usr_artem')!;
      store.lessons.insert({ ...live, id: BESIDE, title: TITLE, autoTitle: false, teacherId: 'usr_igor', startsAt: new Date(Date.parse(live.startsAt!) + 5 * 60_000).toISOString() });
      store.participants.insert({ ...row, id: 'lp_beside', lessonId: BESIDE, joinedAt: null });
    },
  });

/** Which lesson the page is of: the other one is a row under its header. */
const header = (app: AppHandle) => textOf(byTestId(app, 'shell-app-bar') as HostNode);
const shown = (app: AppHandle) => app.queryClient.getQueryData<GetLessonResponse>(['studentWork', 'getLiveLesson'])?.active?.lessonId;
const joined = (app: AppHandle) => app.mock.backend.store.participants.get('lp_beside')?.joinedAt ?? null;

async function choose(app: AppHandle, lessonId: string): Promise<string> {
  let outcome = '';
  await app.rntl.act(async () => {
    void service()
      .chooseLesson(app.runtime.api, app.queryClient, lessonId)
      .then((answer) => (outcome = answer));
  });
  await app.settle();
  return outcome;
}

describe('the lesson he has chosen', () => {
  it('opens in the tab and stays there through every read of the app; he is in class only where he has entered', async () => {
    const app = await artem();
    expect(shown(app)).toBe(LIVE);
    expect(header(app)).not.toContain(TITLE);
    expect(joined(app)).toBeNull();

    expect(await choose(app, BESIDE)).toBe('opened');
    expect(header(app)).toContain(TITLE);
    expect(joined(app)).not.toBeNull();

    // An event of the server, the overview, the page of a number of the other lesson — and back.
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork'] }));
    await app.settle();
    for (const url of ['/student', '/student/deadlines', '/student/homeworks', '/student/lesson']) await app.open(url);
    expect([shown(app), header(app).includes(TITLE)]).toEqual([BESIDE, true]);
  });

  it('a shot for the other lesson waits on: that lesson is not over', async () => {
    const app = await artem();
    const itemId = app.queryClient.getQueryData<GetLessonResponse>(['studentWork', 'getLiveLesson'])!.active!.items.find((item) => item.canSubmit)!.id;
    const place = { kind: 'lesson', id: itemId, lessonId: LIVE } as const;
    await app.rntl.act(async () => {
      providers().unsentPhotos.add(place, [{ uri: 'file:///cache/notebook.jpg', name: 'notebook.jpg', mimeType: 'image/jpeg', size: 300_000 }]);
    });
    await app.open('/student/deadlines');
    await choose(app, BESIDE);
    await app.open('/student/lesson');
    expect(await choose(app, LIVE)).toBe('opened');
    let count = -1;
    const Probe = (): ReactNode => {
      count = providers().useUnsentPhotos(place).photos.length;
      return null;
    };
    await app.rntl.render(<Probe />);
    expect(count).toBe(1);
  });

  it('without a connection the former lesson stands, and nothing is chosen', async () => {
    const app = await artem();
    await app.rntl.act(async () => network().setSimulatedOffline(true));
    expect(await choose(app, BESIDE)).toBe('failed');
    expect([shown(app), service().readChosenLesson(app.queryClient), joined(app)]).toEqual([LIVE, null, null]);
    expect(header(app)).not.toContain(TITLE);
  });
});
