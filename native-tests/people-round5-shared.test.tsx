// Shared pieces made after the fifth walk of the test people: a shot that was not sent stays on the phone, a mark that was not saved is
// named, «Отметка снята» is said when it is so, a begun form is there again, the strip about the missing connection moves nothing.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ReactElement, ReactNode } from 'react';
import { Text as NativeText } from 'react-native';

import type { PhotoUpload } from '@/api/types';

import { byTestId, hasTestId, pressTestId, visibleText, visit } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle } from './support/launch';
import { flattenStyle, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const INSETS = { top: 59, right: 0, bottom: 34, left: 0 };
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const network = () => require('@/services/network') as typeof import('@/services/network');
const providers = () => require('@/providers') as typeof import('@/providers');

function harness() {
  jest.useFakeTimers();
  const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
  const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
  const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: INSETS };
  const wrap = (child: ReactNode): ReactElement => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          {child}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  const pass = (ms: number) => rntl.act(async () => jest.advanceTimersByTime(ms));
  return { rntl, wrap, pass };
}

/** What the phone says aloud: iOS by one call, Android by another. */
function announcements() {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
  const spies = [
    jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined),
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
  ];
  return { spoken: () => spies.flatMap((spy) => spy.mock.calls.map((call) => plain(String(call[0])))), restore: () => spies.forEach((spy) => spy.mockRestore()) };
}

async function setOffline(app: AppHandle, offline: boolean): Promise<void> {
  await app.rntl.act(async () => network().setSimulatedOffline(offline));
  await app.settle();
}

describe('a shot that was not sent stays on the phone', () => {
  const HOMEWORK = 'hw_ilya_multi';
  const shot: PhotoUpload = { uri: 'file:///cache/notebook.jpg', name: 'notebook.jpg', mimeType: 'image/jpeg', size: 300_000 };
  const uploadsOf = (app: AppHandle) => jest.spyOn(app.runtime.api.studentWork, 'uploadHomeworkPhotos');
  const send = async (app: AppHandle) => {
    let left = -1;
    await app.rntl.act(async () => {
      const sent = providers()
        .unsentPhotos.send(HOMEWORK)
        .then((answer) => (left = answer.left));
      await app.advance(6_000);
      await sent;
    });
    await app.settle();
    return left;
  };

  it('nothing goes when the connection is back; the press sends it, and the page of the homework has it', async () => {
    const app = await visit({ as: 'ilya@example.com', url: `/student/homeworks/${HOMEWORK}` });
    await setOffline(app, true);
    const uploads = uploadsOf(app);
    await app.rntl.act(async () => {
      providers().unsentPhotos.add({ kind: 'homework', id: HOMEWORK }, [shot]);
    });
    for (let i = 0; i < 3; i += 1) await app.advance(2_000);
    await app.settle();
    // His press on «Готово» was the first try.
    expect(uploads).toHaveBeenCalledTimes(1);
    await setOffline(app, false);
    await app.advance(60_000);
    expect(uploads).toHaveBeenCalledTimes(1);
    expect(await send(app)).toBe(0);
    expect(uploads).toHaveBeenCalledTimes(2);
    const kept = app.queryClient.getQueryData<{ assignment: { photos: { originalName: string }[] } }>(['studentWork', 'getHomework', HOMEWORK]);
    expect(kept?.assignment.photos.map((photo) => photo.originalName)).toContain('notebook.jpg');
  });

  it('the question before a sign-out counts it, in the words of a photo', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/settings' });
    await app.rntl.act(async () => {
      providers().unsentPhotos.add({ kind: 'lesson', id: 'item', lessonId: 'les' }, [shot, shot]);
    });
    await pressTestId(app, 'settings-logout');
    const question = plain(textOf(byTestId(app, 'settings-logout-confirm')!));
    expect(question).toContain('Выйти без отправки фото?');
    expect(question).toContain('2 фото решений ещё не отправлены');
  });
});

describe('«Отметка снята» is said when it is so', () => {
  const lineOf = (view: { queryByTestId(id: string): unknown }) => {
    const line = view.queryByTestId('cleared') as HostNode | null;
    return line ? textOf(line) : null;
  };

  function mount() {
    const { rntl, wrap, pass } = harness();
    const { ClearedMark, useClearedMark } = require('@/components/cleared-mark') as typeof import('@/components/cleared-mark');
    // Of the module registry the components of this test live in.
    const { useState } = require('react') as typeof import('react');
    let answer: (saved: boolean) => void = () => undefined;
    function Number() {
      const [value, setValue] = useState<'RED' | null>('RED');
      const [pending, setPending] = useState(false);
      const { mark, restore } = useClearedMark<'RED'>('n1', value, (next) => {
        const before = value;
        setValue(next);
        setPending(true);
        answer = (saved) => {
          if (!saved) setValue(before);
          setPending(false);
        };
      });
      return (
        <>
          <NativeText testID="press" onPress={() => mark(value === 'RED' ? null : 'RED')} />
          <NativeText testID="value">{value ?? 'none'}</NativeText>
          <ClearedMark onRestore={restore} pending={pending} testID="cleared" />
        </>
      );
    }
    return { rntl, pass, element: wrap(<Number />), settle: (saved: boolean) => rntl.act(async () => answer(saved)) };
  }

  it('while the write is on its way it is «Снимаем…»; the way back stands eight seconds from the answer on', async () => {
    const { rntl, pass, element, settle } = mount();
    const spy = announcements();
    const view = await rntl.render(element);
    await rntl.fireEvent.press(view.getByTestId('press'));
    expect(lineOf(view)).toBe('Снимаем…');
    await pass(20_000);
    expect([lineOf(view), spy.spoken()]).toEqual(['Снимаем…', []]);
    await settle(true);
    expect(lineOf(view)).toBe('Отметка снятаВернуть');
    expect(spy.spoken()).toEqual(['Отметка снята. Вернуть']);
    await pass(7_900);
    expect(lineOf(view)).toBe('Отметка снятаВернуть');
    // In the pocket the time stands still, and begins anew on return.
    await rntl.act(async () => setAppState('background'));
    await pass(600_000);
    await rntl.act(async () => setAppState('active'));
    await pass(7_900);
    expect(lineOf(view)).toBe('Отметка снятаВернуть');
    await pass(200);
    expect(lineOf(view)).toBeNull();
    spy.restore();
    await view.unmount();
  });

  it('a refused write was never «снята»; the way back puts the mark on again', async () => {
    const { rntl, element, settle } = mount();
    const spy = announcements();
    const view = await rntl.render(element);
    await rntl.fireEvent.press(view.getByTestId('press'));
    await settle(false);
    expect([lineOf(view), view.getByTestId('value').props.children, spy.spoken()]).toEqual([null, 'RED', []]);
    await rntl.fireEvent.press(view.getByTestId('press'));
    await settle(true);
    await rntl.fireEvent.press(view.getByTestId('cleared-undo'));
    expect([lineOf(view), view.getByTestId('value').props.children]).toEqual([null, 'RED']);
    spy.restore();
    await view.unmount();
  });
});

describe('cards over the page', () => {
  afterEach(() => (require('@/services/lost-marks') as typeof import('@/services/lost-marks')).clearLostMarks());

  it('marks that were not saved are named until they are saved or the card is closed', async () => {
    const { rntl, wrap, pass } = harness();
    const { LostMarksToast } = require('@/components/lost-marks') as typeof import('@/components/lost-marks');
    const { dropLostMark, keepLostMark } = require('@/services/lost-marks') as typeof import('@/services/lost-marks');
    const spy = announcements();
    const retry = jest.fn();
    const card = (pending = false) => wrap(<LostMarksToast scope="lesson:les" onRetry={retry} pending={pending} testID="lost" />);
    const view = await rntl.render(card());
    expect(view.queryByTestId('lost')).toBeNull();
    const who = { id: 'p', name: 'Полина Орлова' };
    await rntl.act(async () => {
      keepLostMark('lesson:les', { key: 'a', number: '010206', who, value: 'SOLVED', at: 1 });
      keepLostMark('lesson:les', { key: 'b', number: '521', who: { id: 'z', name: 'Захар Лебедев' }, value: null, at: 2 });
    });
    const text = () => plain(textOf(view.getByTestId('lost') as unknown as HostNode));
    // The second one was to be taken off: it stands, and is not «не сохранилась».
    expect(text()).toBe('Не сохранилось: Полина — 010206.\nНе снято: Захар — 521Повторить');
    // It says it once on either phone, and does not leave by itself.
    expect(spy.spoken()).toEqual(['Не сохранилось: Полина — 010206.\nНе снято: Захар — 521. Повторить']);
    await pass(60_000);
    await rntl.fireEvent.press(view.getByTestId('lost-undo'));
    expect((retry.mock.calls[0]?.[0] as { key: string }[]).map(({ key }) => key)).toEqual(['a', 'b']);
    await view.rerender(card(true));
    expect((view.getByTestId('lost-undo').props.accessibilityState as { disabled?: boolean }).disabled).toBe(true);
    await rntl.act(async () => dropLostMark('lesson:les', 'a'));
    expect(text()).toContain('Захар — 521');
    await rntl.fireEvent.press(view.getByTestId('lost-close'));
    expect(view.queryByTestId('lost')).toBeNull();
    spy.restore();
    await view.unmount();
  });

  it('a handout that did not open says what was not done, and leaves after eight seconds', async () => {
    const { rntl, wrap, pass } = harness();
    const { HandoutToast } = require('@/components/lessons') as typeof import('@/components/lessons');
    const open = jest.fn();
    const dismiss = jest.fn();
    const request = { lessonId: 'les' } as Parameters<ReturnType<typeof import('@/components/lessons')['useHandout']>['open']>[0];
    const handout = (over: object = {}) =>
      ({ open, dismiss, wait: { seconds: 0, waiting: false, note: () => undefined }, failure: { n: 1, text: 'Не удалось подготовить PDF. Попробуйте ещё раз.', canRetry: true, canOpenPrintVersion: false, request, ...over } }) as unknown as ReturnType<
        typeof import('@/components/lessons')['useHandout']
      >;
    const view = await rntl.render(wrap(<HandoutToast handout={handout()} testID="pdf" />));
    expect(plain(textOf(view.getByTestId('pdf') as unknown as HostNode))).toBe('Не удалось подготовить PDF. Попробуйте ещё раз.Повторить');
    await rntl.fireEvent.press(view.getByTestId('pdf-undo'));
    expect(open).toHaveBeenLastCalledWith(request);
    await view.rerender(wrap(<HandoutToast handout={handout({ n: 2, canRetry: false, canOpenPrintVersion: true })} testID="pdf" />));
    await rntl.fireEvent.press(view.getByTestId('pdf-undo'));
    expect(open).toHaveBeenLastCalledWith({ ...request, format: 'html' });
    expect(dismiss).not.toHaveBeenCalled();
    await pass(8_100);
    expect(dismiss).toHaveBeenCalledTimes(1);
    await view.unmount();
  });
});

describe('the handout of a lesson without internet', () => {
  it('says that the PDF was not made and lets try again; nothing of it claims there is no connection when it is back', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/lessons/les_live' });
    await setOffline(app, true);
    await pressTestId(app, 'lesson-board-menu');
    await pressTestId(app, 'lesson-board-actions-handout');
    await app.settle();
    const card = () => plain(textOf(byTestId(app, 'lesson-handout-error')!));
    expect(card()).toBe('Не удалось подготовить PDF. Попробуйте ещё раз.Повторить');
    await setOffline(app, false);
    expect(visibleText(app)).not.toMatch(/нет (связи|интернета|подключения)/i);
    await pressTestId(app, 'lesson-handout-error-undo');
    expect(app.path()).toContain('file-viewer');
  });
});

describe('a begun form', () => {
  it('is there again on the next visit of the page; sent, it is empty', async () => {
    const { rntl, wrap } = harness();
    const { QueryClient, QueryClientProvider } = require('@tanstack/react-query') as typeof import('@tanstack/react-query');
    const { useKeptForm } = require('@/services/kept-forms') as typeof import('@/services/kept-forms');
    type Form = { note: string; numbers: string[] };
    const EMPTY: Form = { note: '', numbers: [] };
    const isForm = (value: unknown): value is Form => typeof (value as Form | null)?.note === 'string';
    function Page() {
      const form = useKeptForm<Form>({ member: 'teacherStudents', name: 'issue', id: 'polina' }, { empty: EMPTY, isForm, isEmpty: (value) => value.note === '' && value.numbers.length === 0 });
      return (
        <>
          <NativeText testID="form">{`${form.value.note}|${form.value.numbers.join(',')}|${form.kept}`}</NativeText>
          <NativeText
            testID="type"
            onPress={() => {
              form.change({ note: 'к среде' });
              form.change((current) => ({ ...current, numbers: [...current.numbers, '211'] }));
            }}
          />
          <NativeText testID="clear" onPress={() => form.change(EMPTY)} />
          <NativeText testID="sent" onPress={form.forget} />
        </>
      );
    }
    const client = new QueryClient();
    const page = () => wrap(<QueryClientProvider client={client}>{<Page />}</QueryClientProvider>);
    const said = (view: { getByTestId(id: string): { props: Record<string, unknown> } }) => view.getByTestId('form').props.children;
    const first = await rntl.render(page());
    expect(said(first)).toBe('||false');
    await rntl.fireEvent.press(first.getByTestId('type'));
    expect(said(first)).toBe('к среде|211|true');
    await first.unmount();
    // A read of the server that hits the whole member asks for nothing of it.
    await client.invalidateQueries({ queryKey: ['teacherStudents'] });
    const second = await rntl.render(page());
    expect(said(second)).toBe('к среде|211|true');
    await rntl.fireEvent.press(second.getByTestId('sent'));
    expect(said(second)).toBe('||false');
    await rntl.fireEvent.press(second.getByTestId('type'));
    await rntl.fireEvent.press(second.getByTestId('clear'));
    expect(said(second)).toBe('||false');
    await second.unmount();
    client.clear();
  });
});

describe('no internet', () => {
  it('the strip lies over the app: no inset changes, it names the moment, and the page under it stays', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks' });
    const header = () => flattenStyle(byTestId(app, 'student-homeworks-screen')!.props.style);
    const before = [app.screen.toJSON() === null, JSON.stringify(header())];
    const spy = announcements();
    await setOffline(app, true);
    const strip = byTestId(app, 'offline-banner')!;
    const words = textOf(strip);
    expect(words).toMatch(/^Нет интернета с \d\d:\d\d$/);
    expect(strip.props.accessibilityLabel).toBe(words);
    // The name of the state, once; the time in it is no news.
    expect(spy.spoken().filter((text) => text.startsWith('Нет интернета'))).toEqual(['Нет интернета']);
    expect([app.screen.toJSON() === null, JSON.stringify(header())]).toEqual(before);
    await app.advance(45 * 60_000);
    expect(textOf(byTestId(app, 'offline-banner')!)).toBe(words);
    await setOffline(app, false);
    expect(hasTestId(app, 'offline-banner')).toBe(false);
    spy.restore();
  });

  it('a page that has nothing to show says so, in grey, and opens by itself', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/students' });
    await setOffline(app, true);
    await app.open('/teacher/students/usr_polina');
    for (let i = 0; i < 4; i += 1) await app.advance(1_000);
    await app.settle();
    expect(visibleText(app)).toContain('Откроется само, когда связь вернётся');
    expect(visibleText(app)).not.toContain('временно недоступен');
    await setOffline(app, false);
    for (let i = 0; i < 4; i += 1) await app.advance(1_000);
    await app.settle();
    expect(visibleText(app)).not.toContain('Откроется само');
    expect(visibleText(app)).toContain('Полина');
  });
});

describe('what a student reads of a broken formula, and under a photo', () => {
  it('the mistake is in the problem, not his; the staff keeps its words', async () => {
    const { MathContent } = require('@/components/math') as typeof import('@/components/math');
    const { rntl, wrap } = harness();
    const view = await rntl.render(wrap(<MathContent value={'Решите: $\\frac{1}{x$'} testID="m" />));
    expect(textOf(view.getByTestId('m-broken') as unknown as HostNode)).toBe('Формула записана с ошибкой');
    await view.unmount();
    const app = await visit({ as: 'ilya@example.com', url: '/student/numbers/220' });
    expect(visibleText(app)).toContain('Ошибка в условии, не у тебя. Спроси учителя');
    expect(visibleText(app)).not.toContain('Формула записана с ошибкой');
  });

  it('one line under the picture, gone while it is zoomed, heard with the name of the window', async () => {
    const { rntl, wrap } = harness();
    const { FileViewer } = require('@/components/files') as typeof import('@/components/files');
    const { FileServiceProvider } = require('@/services/files') as typeof import('@/services/files');
    const service = { source: () => ({ uri: 'file:///a.jpg' }), describe: async () => null } as unknown as Parameters<typeof FileServiceProvider>[0]['service'];
    const files = [{ id: 'f1', originalName: 'a.jpg', mimeType: 'image/jpeg' }];
    const { GestureHandlerRootView } = require('react-native-gesture-handler') as typeof import('react-native-gesture-handler');
    const viewer = (note?: string) =>
      wrap(
        <GestureHandlerRootView>
          <FileServiceProvider service={service}>
            <FileViewer files={files} title="Фото" note={note} onClose={() => undefined} testID="viewer" />
          </FileServiceProvider>
        </GestureHandlerRootView>,
      );
    const view = await rntl.render(viewer('Фото уже у учителя: убрать нельзя'));
    expect(textOf(view.getByTestId('viewer-note') as unknown as HostNode)).toBe('Фото уже у учителя: убрать нельзя');
    expect(view.getByTestId('viewer').props.accessibilityLabel).toMatch(/Фото уже у учителя: убрать нельзя$/);
    await view.rerender(viewer());
    expect(view.queryByTestId('viewer-note')).toBeNull();
    await view.unmount();
  });
});
