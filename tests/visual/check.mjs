// Visual check of the app: opens every screen of tests/visual/screens.mjs in the web export on a phone, a small
// phone and a tablet, looks for drifted layout by geometry (tests/visual/layout-probe.mjs) and compares where every
// text stands with the accepted layout (tests/visual/accepted/*.json). See tests/visual/README.md.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { probeLayout, scrollToEnd, underDock } from './layout-probe.mjs';
import { ACCOUNTS, DEVICES } from './screens.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at < 0 ? null : (args[at + 1] ?? '');
};
const update = args.includes('--update');
const only = option('--only');
const onlyDevice = option('--device');
const given = option('--dir');
// Several checks may run side by side (`--out` and VISUAL_PORT of their own).
const out = option('--out') ?? join(root, '.visual');
const accepted = join(here, 'accepted');
const acceptedFile = (device) => join(accepted, `${device}.json`);
/** Everything on the screens is counted from «now»: it stands still at the moment the site's own check uses. */
const NOW = new Date('2026-12-16T14:30:00.000Z');
/** A text that has moved by no more than this many px stands where it stood. */
const TOLERANCE = 1;
/** So many lines about one screen are enough to see what has happened to it. */
const LINES = 8;
const PORT = Number(process.env.VISUAL_PORT ?? 4177);
const WORKERS = Number(process.env.VISUAL_WORKERS ?? 7);

const build = given ?? join(out, 'web');
if (!given && !args.includes('--no-build')) {
  console.log('building the web export…');
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', build], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1', EXPO_OFFLINE: '1' } });
}
if (!existsSync(join(build, 'index.html'))) throw new Error(`no web export in ${build}`);
rmSync(join(out, 'shots'), { recursive: true, force: true });
mkdirSync(join(out, 'shots'), { recursive: true });
mkdirSync(accepted, { recursive: true });

const server = spawn('node', [join(root, 'scripts', 'serve-web.mjs'), build, String(PORT)], { stdio: 'ignore' });
const browser = await chromium.launch();
const started = Date.now();
const results = [];

/** He is in: the dock of a section — or the rules of the platform, which stand without one until they are accepted (100 §8.1). */
const SIGNED_IN = '[data-testid="dock"], [data-testid="terms-screen"]';

async function visit(account, device) {
  const screens = account.screens.filter(([name]) => !only || name.includes(only));
  if (screens.length === 0) return;
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    colorScheme: device.scheme,
    locale: device.locale === 'en' ? 'en-US' : 'ru-RU',
    timezoneId: 'Europe/Moscow',
    reducedMotion: 'reduce',
    hasTouch: true,
  });
  const page = await context.newPage();
  // `env(safe-area-inset-*)` of the page: the header stands under the island and the dock above the home indicator.
  if (device.insets) await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: device.insets });
  await page.clock.setFixedTime(NOW);
  let errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const base = `http://localhost:${PORT}`;
  const settled = async () => {
    // Something is on the page and it is not the launch picture.
    await page.waitForFunction(
      () => document.body.innerText.trim() !== '' && !document.querySelector('[data-testid="launch-curtain"], [data-testid="launch"]'),
      null,
      { timeout: 25000 },
    );
    // The data has come (no skeleton is left; a screen that keeps one is given eight seconds) and nothing has
    // changed for three looks in a row.
    await page.waitForFunction(
      () => {
        const memory = (window.__look ??= { from: performance.now(), last: '', same: 0 });
        const waiting = document.querySelector('[data-testid="skeleton"]:not([inert] *)') && performance.now() - memory.from < 8000;
        const now = `${document.body.innerText}|${document.querySelectorAll('*').length}`;
        memory.same = !waiting && now === memory.last ? memory.same + 1 : 0;
        memory.last = now;
        return memory.same >= 3;
      },
      null,
      { timeout: 20000, polling: 220 },
    );
  };
  const signIn = async () => {
    await page.goto(base);
    await settled();
    // The first try may have got in after its time was over.
    if ((await page.locator(SIGNED_IN).count()) > 0) return;
    if (device.locale === 'en') await page.getByText('EN', { exact: true }).first().click();
    await page.fill('[data-testid="login-input"]', account.login);
    await page.fill('[data-testid="password-input"]', account.password);
    await page.click('[data-testid="login-submit"]');
    await page.waitForSelector(SIGNED_IN, { timeout: 20000 });
  };
  try {
    // A busy machine is slow once: the second try gets in, and one account that does not never stops the others.
    await signIn().catch(signIn);
  } catch (error) {
    for (const [name, path] of screens) {
      const problems = [{ kind: 'not-opened', text: `sign-in as ${account.login}: ${String(error).split('\n')[0]}` }];
      results.push({ id: `${name}.${device.name}`, name, device: device.name, path, problems, cuts: [], texts: [], shots: [], compare: false });
    }
    await context.close();
    return;
  }

  for (const [name, path, { still = true } = {}] of screens) {
    const id = `${name}.${device.name}`;
    errors = [];
    const problems = [];
    let cuts = [];
    let texts = [];
    const shots = [];
    try {
      await page.goto(base + path);
      await settled();
      const layout = await page.evaluate(probeLayout);
      problems.push(...layout.problems);
      cuts = layout.cuts;
      texts = layout.texts;
      const shoot = async (suffix) => {
        const file = `${id}${suffix}.png`;
        await page.screenshot({ path: join(out, 'shots', file) });
        shots.push(file);
      };
      await shoot('');
      // A long list learns its height while it is scrolled: down again until the end stays the end.
      let scrolled = false;
      for (let height = 0, look = 0; look < 6; look++) {
        const end = await page.evaluate(scrollToEnd);
        if (end === 0 || end === height) break;
        scrolled = true;
        height = end;
        await page.waitForTimeout(250);
      }
      if (scrolled) {
        problems.push(...(await page.evaluate(underDock)));
        await shoot('.end');
      }
    } catch (error) {
      problems.push({ kind: 'not-opened', text: String(error).split('\n')[0] });
    }
    problems.push(...errors.map((text) => ({ kind: 'page-error', text: text.slice(0, 200) })));
    results.push({ id, name, device: device.name, path, problems, cuts, texts, shots, compare: still && device.snapshot !== false });
  }
  await context.close();
}

const queue = DEVICES.filter((device) => !onlyDevice || device.name === onlyDevice).flatMap((device) => ACCOUNTS.map((account) => [account, device]));
// The longest first: the workers finish together.
queue.sort(([a], [b]) => b.screens.length - a.screens.length);
try {
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await visit(...job);
    }),
  );
} finally {
  await browser.close();
  server.kill();
}

results.sort((a, b) => a.id.localeCompare(b.id));

/** What has happened to the texts of a screen since its layout was accepted. */
function changes(was, now) {
  const found = [];
  const places = new Map();
  for (const [text, ...box] of was) places.set(text, [...(places.get(text) ?? []), box]);
  for (const [text, ...box] of now) {
    const left = places.get(text);
    if (!left?.length) {
      found.push({ kind: 'new-text', text });
      continue;
    }
    // Of several equal texts (a column of «пора») the nearest one is the same.
    left.sort((a, b) => Math.hypot(a[0] - box[0], a[1] - box[1]) - Math.hypot(b[0] - box[0], b[1] - box[1]));
    const [x, y, width] = left.shift();
    const by = [box[0] - x, box[1] - y, box[2] - width];
    if (by.some((value) => Math.abs(value) > TOLERANCE)) found.push({ kind: 'moved', text, by: `x ${by[0]}, y ${by[1]}, width ${by[2]}` });
  }
  for (const [text, left] of places) for (let i = 0; i < left.length; i++) found.push({ kind: 'gone', text });
  return found;
}

for (const { name: device } of DEVICES) {
  const seen = results.filter((result) => result.device === device);
  if (seen.length === 0) continue;
  const file = acceptedFile(device);
  const known = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  if (update) {
    // A partial run renews only its own screens.
    const next = only ? { ...known } : {};
    for (const { name, cuts, texts, compare, problems } of seen) {
      // A screen that has not opened keeps what was accepted.
      if (problems.some(({ kind }) => kind === 'not-opened')) {
        if (known[name]) next[name] = known[name];
      } else next[name] = { cuts, ...(compare ? { texts } : {}) };
    }
    // One text per line: a change of the layout reads as a change of lines in git.
    const lines = Object.entries(next).sort(([a], [b]) => a.localeCompare(b)).map(
      ([name, { cuts, texts }]) => `  ${JSON.stringify(name)}: {\n    "cuts": ${JSON.stringify(cuts)}${texts ? `,\n    "texts": [\n${texts.map((entry) => `      ${JSON.stringify(entry)}`).join(',\n')}\n    ]` : ''}\n  }`,
    );
    writeFileSync(file, `{\n${lines.join(',\n')}\n}\n`);
    continue;
  }
  for (const result of seen) {
    const before = known[result.name];
    if (!before) {
      result.problems.push({ kind: 'not-accepted-yet', text: 'run with --update after looking at it' });
      continue;
    }
    for (const text of result.cuts) if (!before.cuts.includes(text)) result.problems.push({ kind: 'newly-cut', text });
    if (result.compare && before.texts) result.problems.push(...changes(before.texts, result.texts));
  }
}
writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
const cell = (file) =>
  `<figure><img loading="lazy" src="shots/${file}"><figcaption>${file}</figcaption></figure>`;
writeFileSync(
  join(out, 'report.html'),
  `<!doctype html><meta charset="utf-8"><title>Снимки экранов</title><style>body{font:14px system-ui;margin:24px;background:#eee}section{margin-bottom:32px}h2{font-size:16px}figure{display:inline-block;margin:0 12px 12px 0;vertical-align:top}img{max-height:560px;border-radius:12px;box-shadow:0 1px 6px #0003}figcaption{font-size:11px}li{color:#b00}</style>` +
    results.map((r) => `<section><h2>${r.id} <small>${r.path}</small></h2><ul>${r.problems.map((p) => `<li>${p.kind}: ${Object.entries(p).filter(([k]) => k !== 'kind').map(([, v]) => String(v).replaceAll('<', '&lt;')).join(' — ')}</li>`).join('')}</ul>${r.shots.map((file) => cell(file)).join('')}</section>`).join(''),
);

const bad = results.filter((result) => result.problems.length > 0);
for (const result of bad) {
  console.log(`\n${result.id}  ${result.path}`);
  for (const { kind, ...rest } of result.problems.slice(0, LINES)) console.log(`  ${kind}: ${Object.values(rest).join(' — ')}`);
  if (result.problems.length > LINES) console.log(`  … and ${result.problems.length - LINES} more (report.html)`);
}
console.log(`\n${results.length} screens in ${Math.round((Date.now() - started) / 1000)} s, ${bad.length} with problems. Report: ${relative(root, join(out, 'report.html'))}`);
process.exitCode = bad.length > 0 ? 1 : 0;
