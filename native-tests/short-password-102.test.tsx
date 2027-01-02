// 102 · 8.1 (owner 02.01.2027): the password the app proposes is «beho6245» — everywhere, and while the name is typed it does not change under the eye of
// the teacher who is copying it out. What it may be: tests/domain-short-password.test.ts; when a form keeps it: tests/teacher-students.test.ts.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';
const SHORT = /^[a-z]{4}[2-9]{4}$/;

const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const isDisabled = (app: AppHandle, id: string): boolean => (byTestId(app, id)?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** The phone draws exactly these passwords, one after another (the order of `createPasswordSeed`: the syllables, the digits, a spare word). */
function draws(...passwords: string[]): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Crypto = require('expo-crypto') as typeof import('expo-crypto');
  const indices = passwords.flatMap((password) => [
    ...[...password.slice(0, 4)].map((letter, at) => (at % 2 === 0 ? 'bdfghkmnprstvz' : 'aeou').indexOf(letter)),
    ...[...password.slice(4)].map((digit) => '23456789'.indexOf(digit)),
    ...[0, 0, 0, 0, 0, 0],
  ]);
  let at = 0;
  jest.spyOn(Crypto, 'getRandomValues').mockImplementation((buffer) => {
    (buffer as Uint32Array)[0] = indices[at++] ?? 0;
    return buffer;
  });
}

afterEach(() => void jest.restoreAllMocks());

describe('a new pupil', () => {
  const password = (app: AppHandle) => valueOf(app, 'create-student-password');
  const open = async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#students-add');
    await slide(app);
    return app;
  };
  /** Letter by letter, as a person types. */
  const typed = async (app: AppHandle, field: string, word: string) => {
    const seen = new Set<string>();
    for (let length = 1; length <= word.length; length += 1) {
      await fill(app, field, word.slice(0, length));
      seen.add(password(app));
    }
    return [...seen];
  };

  it('gets a password with the first letter of the name, and it stays as it is to the last one', async () => {
    const app = await open();
    expect(password(app)).toBe('');
    draws('beho6245', 'muka7777');
    expect(await typed(app, '#create-student-first-name', 'Мария')).toEqual(['beho6245']);
    expect(await typed(app, '#create-student-last-name', 'Смирнова')).toEqual(['beho6245']);
    await fill(app, '#create-student-login', 'masha.smirnova');
    expect(password(app)).toBe('beho6245');
    expect(isDisabled(app, 'create-student-submit')).toBe(false);
    await tap(app, '#create-student-another-password');
    expect(password(app)).toBe('muka7777');
  });

  it('whose name or login becomes that very word gets another: the form would refuse its own', async () => {
    const app = await open();
    draws('vera6245', 'roma2345', 'beho6245');
    expect(await typed(app, '#create-student-first-name', 'Вера')).toEqual(['vera6245', 'roma2345']);
    await fill(app, '#create-student-last-name', 'Гришина');
    expect(password(app)).toBe('roma2345');
    await fill(app, '#create-student-login', 'roma');
    expect(password(app)).toBe('beho6245');
    expect(isDisabled(app, 'create-student-submit')).toBe(false);
  });

  it('keeps what the teacher has typed himself; an emptied field is filled anew', async () => {
    const app = await open();
    draws('beho6245', 'muka7777');
    await fill(app, '#create-student-first-name', 'Марк');
    await fill(app, '#create-student-password', 'kofe-utrom-9');
    await fill(app, '#create-student-last-name', 'Власов');
    expect(password(app)).toBe('kofe-utrom-9');
    await fill(app, '#create-student-password', '');
    await fill(app, '#create-student-last-name', 'Власова');
    expect(password(app)).toBe('muka7777');
  });
});

describe('the other places', () => {
  it('«Сменить пароль»: the same kind of password, another at every press', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_kirill' });
    draws('kaka2222', 'beho6245', 'muka7777');
    await tap(app, '#student-card-menu');
    await slide(app);
    await tap(app, '#student-menu-reset');
    await slide(app);
    expect(valueOf(app, 'reset-password-input')).toBe('beho6245');
    await tap(app, '#reset-password-another');
    expect(valueOf(app, 'reset-password-input')).toBe('muka7777');
    expect(isDisabled(app, 'reset-password-submit')).toBe(false);
  });

  it('the developer’s form offers it in the row under the empty field, for a pupil and for a teacher', async () => {
    for (const role of ['Ученик', 'Учитель']) {
      const app = await visit({ as: DEV, url: '/developer/accounts' });
      await tap(app, '#accounts-add');
      await slide(app);
      await tap(app, `radio:${role}`);
      await fill(app, '#create-account-name', 'Вера Гришина');
      await fill(app, '#create-account-login', 'muka');
      expect(hasTestId(app, 'password-suggestion')).toBe(false);
      draws('vera6245', 'beho6245', 'nora4444', 'dato5555');
      await app.rntl.fireEvent(byTestId(app, 'create-account-password') as never, 'focus');
      const offered = () => textOf(byTestId(app, 'password-suggestion-pick')!);
      expect(offered()).toContain('beho6245');
      await tap(app, '#password-suggestion-another');
      expect(offered()).toContain('nora4444');
      // The login is corrected while the row is open, and is that word now.
      await fill(app, '#create-account-login', 'nora');
      expect(offered()).toContain('dato5555');
      await tap(app, '#password-suggestion-pick');
      expect(valueOf(app, 'create-account-password')).toMatch(SHORT);
      expect(isDisabled(app, 'create-account-submit')).toBe(false);
      await app.unmount();
    }
  });
});
