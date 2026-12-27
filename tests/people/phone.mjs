// A phone for the test people (tests/people/README.md): the web export in a window with the size and the safe area of a
// real device, driven by short commands of a person — look, tap, type, scroll. The browser stays open between commands,
// so a walk through the app is one long visit, as with a phone in the hand.
//
//   node tests/people/phone.mjs serve <export> [port]          the app itself, one server for everybody (port 4900)
//   node tests/people/phone.mjs start <id> [--device iphone|small|ipad|ipad-wide] [--theme light|dark] [--lang ru|en]
//                                          [--as <login>] [--from <saved file>] [--url http://localhost:4900]
//                                          without --as the phone is new: it stands on the page of the sign-in
//   node tests/people/phone.mjs look <id>                      picture of the screen + what can be read and pressed
//   node tests/people/phone.mjs tap <id> "Выдать ДЗ" [n]       by its words (n — which of several), or by a place: tap <id> 195,702
//   node tests/people/phone.mjs type <id> "текст"              into the field that was tapped last; clear <id> empties it
//   node tests/people/phone.mjs key <id> Enter
//   node tests/people/phone.mjs scroll <id> down|up [screens]  under the middle of the screen; scroll <id> down 0.7 at 600,500
//   node tests/people/phone.mjs drag <id> 100,300 220,340 …    one finger, slowly, through the points
//   node tests/people/phone.mjs back <id>                      the way back of the phone
//   node tests/people/phone.mjs wait <id> 5                    seconds
//   node tests/people/phone.mjs quick <id> "Записаться" "Записаться"   several presses in a row, faster than the app answers
//   node tests/people/phone.mjs net <id> off|on|slow            no connection · it is back · every answer takes seconds
//   node tests/people/phone.mjs pocket <id> [minutes]           the app goes to the background (a call, a message) and comes back
//   node tests/people/phone.mjs restart <id>                    the app is thrown out of the memory and opened from its icon
//   node tests/people/phone.mjs turn <id>                       the tablet is turned: upright ↔ on its side (a phone stays upright)
//   node tests/people/phone.mjs split <id> half|third|full      another app stands beside it: half of the tablet, a narrow strip, the whole again
//   node tests/people/phone.mjs evening <id> [light]            the device itself goes over to the dark theme, as it does after sunset
//   node tests/people/phone.mjs save <id> <file>               the school as this phone knows it: another phone starts --from it
//   node tests/people/phone.mjs stop <id>
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createConnection, createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const home = process.env.PEOPLE_DIR ?? join(root, '.people');

const DEVICES = {
  iphone: { width: 402, height: 874, insets: { top: 62, bottom: 34 } },
  small: { width: 375, height: 667, insets: { top: 20, bottom: 0 } },
  ipad: { width: 820, height: 1180, insets: { top: 24, bottom: 20 } },
  'ipad-wide': { width: 1180, height: 820, insets: { top: 24, bottom: 20 } },
};
const PASSWORDS = { teacher: 'teacher123', dev: 'developer123', lev: 'lev-2026' };
const passwordOf = (login) => PASSWORDS[Object.keys(PASSWORDS).find((name) => login.startsWith(name)) ?? ''] ?? 'student123';

const [, , command, id, ...rest] = process.argv;
const flag = (name) => {
  const at = rest.indexOf(`--${name}`);
  return at < 0 ? undefined : rest[at + 1];
};
const place = (value) => /^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(value ?? '')?.slice(1).map(Number);

if (command === 'serve') {
  const port = rest[0] ?? '4900';
  const server = spawn('node', [join(root, 'scripts', 'serve-web.mjs'), id, port], { detached: true, stdio: 'ignore' });
  server.unref();
  console.log(`http://localhost:${port} (pid ${server.pid})`);
} else if (command === 'daemon') {
  await daemon();
} else {
  if (!command || !id) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((line) => line.startsWith('//')).map((line) => line.slice(3)).join('\n'));
    process.exit(1);
  }
  const dir = join(home, id);
  const socket = join(dir, 'socket');
  if (command === 'start') {
    if (existsSync(socket)) await ask(socket, { command: 'stop' }).catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    spawn('node', [fileURLToPath(import.meta.url), 'daemon', id, ...rest], { detached: true, stdio: 'ignore', env: process.env }).unref();
    for (let i = 0; i < 300 && !existsSync(join(dir, 'ready')); i++) await new Promise((done) => setTimeout(done, 200));
    const ready = existsSync(join(dir, 'ready')) ? readFileSync(join(dir, 'ready'), 'utf8') : 'the phone did not start';
    if (ready !== 'ok') {
      console.log(ready);
      process.exit(1);
    }
    console.log(await ask(socket, { command: 'look' }));
  } else {
    if (!existsSync(socket)) {
      console.log(`no phone «${id}»: start it first`);
      process.exit(1);
    }
    console.log(await ask(socket, { command, args: rest }));
  }
  process.exit(0);
}

function ask(path, message) {
  return new Promise((done, failed) => {
    const line = createConnection(path, () => line.end(JSON.stringify(message)));
    let answer = '';
    line.on('data', (part) => (answer += part));
    line.on('end', () => done(answer));
    line.on('error', failed);
  });
}

async function daemon() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const dir = join(home, id);
  const url = flag('url') ?? 'http://localhost:4900';
  const kind = flag('device') ?? 'iphone';
  // Turned and split while it is on: `scroll` and `turn` go by what the window is now.
  const device = { ...(DEVICES[kind] ?? DEVICES.iphone) };
  const whole = { width: device.width, height: device.height };
  const from = flag('from');
  const login = flag('as');
  const state = from ? JSON.parse(readFileSync(from, 'utf8')) : undefined;
  // The same school on another person's phone: his own sign-in, his own cache.
  // The school's day: whatever the hour outside, the phone starts at half past four in the afternoon, Moscow time;
  // a phone that starts from a saved school goes on from the moment it was saved at.
  const DAY = 24 * 60 * 60 * 1000;
  const shift = state?.peopleNow ? state.peopleNow - Date.now() : (((13.5 * 60 * 60 * 1000 - (Date.now() % DAY)) % DAY) + DAY) % DAY;
  // Only the tables of the school go over: the language, the hints, a begun form and the rest stay with their owner, so the phone of a
  // newcomer is really new.
  // The browser keeps it by address, and the app may be served on another port now: a school of 4900 on 5309 was silently an empty one.
  for (const origin of state?.origins ?? []) {
    origin.origin = new URL(url).origin;
    origin.localStorage = origin.localStorage.filter(({ name }) => name.startsWith('shbz-mock'));
  }

  try {
    const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    const context = await browser.newContext({
      viewport: { width: device.width, height: device.height },
      colorScheme: flag('theme') ?? 'light',
      locale: flag('lang') === 'en' ? 'en-US' : 'ru-RU',
      timezoneId: 'Europe/Moscow',
      hasTouch: true,
      permissions: ['camera', 'clipboard-read', 'clipboard-write'],
      storageState: state && { cookies: state.cookies, origins: state.origins },
    });
    await context.addInitScript((by) => {
      const Real = Date;
      Date = class extends Real {
        constructor(...given) {
          if (given.length === 0) super(Date.now());
          else super(...given);
        }
        static now() {
          return Real.now() + by + Number(sessionStorage.getItem('people-later') ?? 0);
        }
      };
      // `net`: the app asks the browser whether there is a connection; the page itself keeps its server.
      const line = () => sessionStorage.getItem('people-net') ?? 'on';
      Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => line() !== 'off' });
      // An answer of the demo server is a bare promise on a timer of 200–600 ms; no animation of the app waits like that.
      const later = window.setTimeout;
      window.setTimeout = (act, ms, ...given) =>
        later(act, line() === 'slow' && ms >= 200 && ms <= 600 && typeof act === 'function' && String(act).includes('[native code]') ? ms * 10 : ms, ...given);
      // `pocket`: the state React Native for web reads as «in the background».
      window.peoplePocket = (hidden) => {
        Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
        Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
      };
    }, shift);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: device.insets });
    const news = [];
    page.on('pageerror', (error) => news.push(`ОШИБКА ПРИЛОЖЕНИЯ: ${error.message.slice(0, 300)}`));
    page.on('download', (file) => news.push(`скачан файл «${file.suggestedFilename()}»`));
    context.on('page', (other) => news.push(`открылась другая страница: ${other.url()}`));
    let photo = 0;
    page.on('filechooser', async (chooser) => {
      photo = (photo % 8) + 1;
      await chooser.setFiles(join(root, 'assets', 'mock-files', `photo-${photo}.jpg`));
      news.push('выбрано фото тетради');
    });

    const settle = async (ms = 450) => {
      await page.waitForTimeout(ms);
      await page
        .waitForFunction(() => !document.querySelector('[data-testid="launch-curtain"], [data-testid="launch"], [data-testid="skeleton"]:not([inert] *)'), null, { timeout: 6000 })
        .catch(() => undefined);
      // A page opened for the first time loads its code from the server here, a phone has it inside: nobody should judge that emptiness.
      await page.waitForFunction(pageIsDrawn, null, { timeout: 4000 }).catch(() => undefined);
      await page.waitForTimeout(150);
    };
    await page.goto(url);
    await page.waitForFunction(() => document.body.innerText.trim() !== '', null, { timeout: 30000 });
    await settle(900);
    if (login) {
      if (flag('lang') === 'en') await page.getByText('EN', { exact: true }).first().click();
      await page.fill('[data-testid="login-input"]', login);
      await page.fill('[data-testid="password-input"]', passwordOf(login));
      await page.click('[data-testid="login-submit"]');
      await page.waitForSelector('[data-testid="dock"]', { timeout: 25000 });
      await settle(900);
    }

    let shots = 0;
    const look = async () => {
      const file = join(dir, `${String(++shots).padStart(3, '0')}.png`);
      await page.screenshot({ path: file });
      const seen = await page.evaluate(readScreen);
      const told = news.splice(0);
      return [`снимок: ${file}`, ...told.map((line) => `! ${line}`), ...seen].join('\n');
    };
    const tap = async (x, y) => {
      await page.touchscreen.tap(x, y);
      await settle();
    };
    const resize = async (width) => {
      Object.assign(device, { width, height: whole.height });
      await page.setViewportSize({ width, height: whole.height });
      await settle(700);
      return look();
    };
    const commands = {
      look: () => look(),
      tap: async ([what, which]) => {
        const point = place(what);
        if (point) {
          await tap(...point);
          return look();
        }
        const found = await page.evaluate(findByWords, what);
        if (found.length === 0) return `«${what}» на экране не видно. Посмотри (look) или пролистай (scroll).`;
        const chosen = which ? found[Number(which) - 1] : found[0];
        if (!chosen) return `таких всего ${found.length}`;
        const others = !which && found.length > 1 ? `таких на экране ${found.length}, нажато первое: ${found.map((one, index) => `${index + 1}) ${one.name} @ ${one.x},${one.y}`).join('; ')}\n` : '';
        await tap(chosen.x, chosen.y);
        return others + (await look());
      },
      type: async ([text]) => {
        await page.keyboard.type(text ?? '', { delay: 12 });
        await settle(500);
        return look();
      },
      clear: async () => {
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
        await settle(300);
        return look();
      },
      key: async ([name]) => {
        await page.keyboard.press(name ?? 'Enter');
        await settle();
        return look();
      },
      scroll: async ([way = 'down', amount, at, where]) => {
        const [x, y] = (at === 'at' ? place(where) : place(at)) ?? [device.width / 2, device.height / 2];
        const distance = device.height * Math.min(3, Number(amount) || 0.7) * (way === 'up' ? -1 : 1);
        await page.mouse.move(x, y);
        await page.mouse.wheel(0, distance);
        await settle(500);
        return look();
      },
      drag: async (points) => {
        const way = points.map(place).filter(Boolean);
        if (way.length < 2) return 'нужны хотя бы две точки: drag <id> 100,300 220,340';
        const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        await touch('touchStart', ...way[0]);
        await page.waitForTimeout(120);
        for (let i = 1; i < way.length; i++) {
          const [[x1, y1], [x2, y2]] = [way[i - 1], way[i]];
          const steps = Math.max(4, Math.round(Math.hypot(x2 - x1, y2 - y1) / 12));
          for (let step = 1; step <= steps; step++) {
            await touch('touchMove', x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps);
            await page.waitForTimeout(14);
          }
        }
        await page.waitForTimeout(80);
        await touch('touchEnd');
        await settle();
        return look();
      },
      back: async () => {
        await page.goBack({ timeout: 4000 }).catch(() => undefined);
        await settle();
        return look();
      },
      wait: async ([seconds]) => {
        await page.waitForTimeout(Math.min(60, Number(seconds) || 1) * 1000);
        return look();
      },
      quick: async (names) => {
        const missed = [];
        for (const what of names) {
          const point = place(what) ?? (await page.evaluate(findByWords, what)).slice(0, 1).map(({ x, y }) => [x, y])[0];
          if (point) await page.touchscreen.tap(...point);
          else missed.push(`«${what}» в этот миг на экране не было`);
        }
        await settle();
        return [...missed, await look()].join('\n');
      },
      net: async ([line]) => {
        if (!['on', 'off', 'slow'].includes(line)) return 'net <id> off|on|slow';
        await page.evaluate((next) => {
          sessionStorage.setItem('people-net', next);
          window.dispatchEvent(new Event(next === 'off' ? 'offline' : 'online'));
        }, line);
        await settle();
        return look();
      },
      pocket: async ([minutes]) => {
        await page.evaluate(() => window.peoplePocket(true));
        await page.waitForTimeout(1500);
        await page.evaluate((by) => {
          sessionStorage.setItem('people-later', String(Number(sessionStorage.getItem('people-later') ?? 0) + by));
          window.peoplePocket(false);
        }, Math.min(600, Number(minutes) || 0) * 60_000);
        await settle(900);
        return look();
      },
      turn: async () => {
        if (!kind.startsWith('ipad')) return 'телефон не поворачивается: приложение на нём всегда стоит прямо';
        if (device.width !== whole.width) return 'рядом открыта другая программа: сначала split <id> full';
        [whole.width, whole.height] = [whole.height, whole.width];
        return resize(whole.width);
      },
      split: async ([part = 'half']) => {
        if (!kind.startsWith('ipad')) return 'на телефоне две программы рядом не помещаются';
        // The widths of iPadOS: a strip is as wide as a phone, a half is the screen without the bar between the two.
        const widths = { third: 375, half: Math.round((whole.width - 10) / 2), full: whole.width };
        return widths[part] ? resize(widths[part]) : 'split <id> half|third|full';
      },
      evening: async ([theme = 'dark']) => {
        await page.emulateMedia({ colorScheme: theme === 'light' ? 'light' : 'dark' });
        await settle();
        return look();
      },
      restart: async () => {
        // The store writes itself down a moment after a change; the page the icon opens is the first one, not the last.
        await page.waitForTimeout(1200);
        await page.goto(url);
        await page.waitForFunction(() => document.body.innerText.trim() !== '', null, { timeout: 30000 });
        await settle(900);
        return look();
      },
      save: async ([file]) => {
        // The store writes itself down a moment after a change.
        await page.waitForTimeout(1200);
        writeFileSync(file, JSON.stringify({ ...(await context.storageState()), peopleNow: await page.evaluate(() => Date.now()) }));
        return `сохранено: ${file}`;
      },
      stop: async () => 'выключен',
    };

    let queue = Promise.resolve();
    let leaving = 0;
    const leave = async () => {
      await browser.close().catch(() => undefined);
      rmSync(join(dir, 'socket'), { force: true });
      process.exit(0);
    };
    // A phone nobody touches for half an hour goes off by itself.
    const rest = () => {
      clearTimeout(leaving);
      leaving = setTimeout(leave, 30 * 60 * 1000);
    };
    rest();
    createServer({ allowHalfOpen: true }, (line) => {
      let text = '';
      line.on('data', (part) => (text += part));
      line.on('error', () => undefined);
      line.on('end', () => {
        const { command: name, args = [] } = JSON.parse(text);
        rest();
        queue = queue.then(async () => {
          const act = commands[name];
          const answer = await (act ? act(args) : Promise.resolve(`нет команды «${name}»: ${Object.keys(commands).join(', ')}`)).catch((error) => `не получилось: ${String(error).split('\n')[0]}`);
          line.end(answer);
          if (name === 'stop') setTimeout(leave, 100);
        });
      });
    }).listen(join(dir, 'socket'), () => writeFileSync(join(dir, 'ready'), 'ok'));
  } catch (error) {
    writeFileSync(join(dir, 'ready'), `не получилось: ${String(error).split('\n').slice(0, 3).join(' ')}`);
    process.exit(1);
  }
}

// ── inside the page ──────────────────────────────────────────────────────────────────────────────────────────

/** There is something in front besides the dock. */
function pageIsDrawn() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (el && node.textContent.trim() && !el.closest('script, style, [inert], [data-testid="dock"]') && el.getClientRects().length > 0) return true;
  }
  return document.querySelector('[data-testid="skeleton"]:not([inert] *), video, canvas') !== null;
}

/** What a person sees now, from top to bottom: the texts, and what can be pressed with the place to press. */
function readScreen() {
  const clean = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  const press = '[role="button"], button, a, [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="link"], input, textarea';
  const seenAt = (el) => {
    if (el.closest('[inert], [aria-hidden="true"]')) return null;
    const r = el.getBoundingClientRect();
    const left = Math.max(0, r.left);
    const right = Math.min(innerWidth, r.right);
    const top = Math.max(0, r.top);
    const bottom = Math.min(innerHeight, r.bottom);
    if (right - left < 6 || bottom - top < 6) return null;
    const x = Math.round((left + right) / 2);
    const y = Math.round((top + bottom) / 2);
    const front = document.elementFromPoint(x, y);
    return front && (el.contains(front) || front.contains(el)) ? { x, y, top: r.top, left: r.left } : null;
  };
  const lines = [];
  const pressed = new Set();
  for (const el of document.querySelectorAll(press)) {
    if ([...pressed].some((other) => other.contains(el) && other !== el)) continue;
    const at = seenAt(el);
    if (!at) continue;
    const field = el.matches('input, textarea');
    const words = clean(el.innerText ?? '');
    const label = clean(el.getAttribute('aria-label') ?? '');
    const name = clean(field ? `${el.getAttribute('aria-label') ?? ''}${el.value ? ` = «${el.value}»` : el.placeholder ? ` (${el.placeholder})` : ''}` : words.length > 3 ? words : `${label}${words ? ` «${words}»` : ''}`);
    const spoken = !field && !words ? ' (значок)' : '';
    const off = el.getAttribute('aria-disabled') === 'true' || el.disabled ? ', не нажимается' : '';
    const on = el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true' ? ', выбрано' : '';
    pressed.add(el);
    lines.push({ ...at, text: `[${field ? 'поле' : 'нажать'}] ${name.slice(0, 160) || 'без подписи'}${spoken}${on}${off} @ ${at.x},${at.y}` });
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    const text = clean(node.textContent ?? '');
    if (!el || !text || el.closest('script, style, .katex-mathml') || [...pressed].some((other) => other.contains(el))) continue;
    const at = seenAt(el);
    if (at) lines.push({ ...at, text: text.slice(0, 200) });
  }
  lines.sort((a, b) => a.top - b.top || a.left - b.left);
  return lines.map((line) => line.text).slice(0, 140);
}

/** Everything on the screen with these words; exact names first, then the smallest. */
function findByWords(words) {
  const clean = (text) => (text ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim().toLowerCase();
  const wanted = clean(words);
  const press = '[role="button"], button, a, [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="link"], input, textarea';
  const found = [];
  for (const el of document.querySelectorAll(`${press}, [data-testid]`)) {
    if (el.closest('[inert], [aria-hidden="true"]')) continue;
    const names = [el.innerText, el.getAttribute('aria-label'), el.getAttribute('placeholder')].map(clean).filter(Boolean);
    const name = names.find((one) => one === wanted) ?? names.find((one) => one.includes(wanted));
    if (!name) continue;
    const r = el.getBoundingClientRect();
    const x = Math.round((Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2);
    const y = Math.round((Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2);
    if (r.width < 4 || r.height < 4 || x < 0 || y < 0 || x > innerWidth || y > innerHeight || r.bottom < 4 || r.top > innerHeight - 4) continue;
    const front = document.elementFromPoint(x, y);
    if (!front || !(el.contains(front) || front.contains(el))) continue;
    found.push({ name: name.slice(0, 80), x, y, exact: name === wanted, area: r.width * r.height, pressable: el.matches(press), el });
  }
  const own = found.filter((one) => one.pressable || !found.some((other) => other !== one && other.pressable));
  // A row and the button inside it have the same words: the inner one, unless the outer is the only thing to press.
  const kept = own.filter((one) => !own.some((other) => other !== one && one.el.contains(other.el) && other.name.includes(wanted) && other.pressable));
  kept.sort((a, b) => Number(b.exact) - Number(a.exact) || a.y - b.y || a.area - b.area);
  return kept.map(({ name, x, y }) => ({ name, x, y }));
}
