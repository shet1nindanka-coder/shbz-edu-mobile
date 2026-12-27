#!/usr/bin/env node
// Re-copies the web site's dictionaries and i18n helpers VERBATIM into `src/lib/i18n/`, and its legal documents
// (texts as data) into `src/lib/legal/` (100 §7.5: the words of the consent window and `CONSENT_VERSION`, which is sent
// with the pupil's answer, must never part).
//
//   node scripts/sync-site-i18n.mjs <path-to-site-repo>            copy
//   node scripts/sync-site-i18n.mjs <path-to-site-repo> --check    exit 1 if the copy is stale (writes nothing)
//
// The copied files keep the site's relative layout, so the `@/lib/...` imports inside them resolve
// through the app alias `@/*` → `src/*` without a single edit. They are never hand-edited (and are excluded
// from lint): mobile-only strings live in `src/i18n/mobile/<area>.ts`.
//
// The site repository is only read. Site modules that need Next.js (`server.ts`) or that the app
// re-implements (`get-dictionary.ts` → `src/i18n/get-dictionary.ts`) are deliberately not copied. Of `lib/legal`
// only the texts are: the rules of a consent are hand ports (`src/domain/consent*.ts`, `legal-acceptance.ts`), and
// `facts.ts` — it reads server constants — is a hand port at the SAME path, `src/lib/legal/facts.ts`.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * What is copied. `folders` — every `.ts` of that folder; `files` — modules by name (pure: no Next.js, no Node APIs);
 * `excluded` — never copied: Next-specific or replaced by an app module; `own` — hand ports of the app that live in
 * the same folder: imported by the copies, never overwritten and never removed.
 */
const TREES = [
  {
    dir: "lib/i18n",
    folders: ["dictionaries"],
    files: ["dictionary.ts", "format.ts", "locale.ts", "index.ts"],
    excluded: ["server.ts", "get-dictionary.ts"],
    own: []
  },
  {
    dir: "lib/legal",
    folders: ["documents"],
    files: ["index.ts", "operator.ts", "text.ts", "types.ts"],
    excluded: [],
    own: ["facts.ts"]
  }
];

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`sync-site-i18n: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const siteArg = args.find((arg) => !arg.startsWith("--"));

if (!siteArg) {
  fail("usage: node scripts/sync-site-i18n.mjs <path-to-site-repo> [--check]");
}

const siteRoot = resolve(siteArg);

for (const { dir, folders } of TREES) {
  for (const folder of folders) {
    if (!existsSync(join(siteRoot, dir, folder))) {
      fail(`"${join(siteRoot, dir)}" has no ${folder}/ folder — is "${siteRoot}" the site repository?`);
    }
  }
}

if (resolve(siteRoot) === resolve(appRoot)) {
  fail("the site repository path points at this repository");
}

/** Paths (posix, from the root of the site) of every file to copy. */
function listSourceFiles() {
  return TREES.flatMap(({ dir, folders, files }) => {
    const inFolders = folders.flatMap((folder) => {
      const names = readdirSync(join(siteRoot, dir, folder))
        .filter((name) => name.endsWith(".ts"))
        .sort();

      if (names.length === 0) {
        fail(`nothing to copy in "${join(siteRoot, dir, folder)}"`);
      }

      return names.map((name) => `${dir}/${folder}/${name}`);
    });

    for (const name of files) {
      if (!existsSync(join(siteRoot, dir, name))) {
        fail(`expected module "${dir}/${name}" is missing in the site repository`);
      }
    }

    return [...inFolders, ...files.map((name) => `${dir}/${name}`)];
  });
}

/**
 * The copy must stay self-contained and platform-neutral: every import has to point at a file that is copied too, or
 * at a hand port of the app that stands at the same path. Anything else — `next/*`, `react`, another `lib/` module —
 * means the site changed shape and a human has to decide how to port it; the script stops instead of copying a
 * broken tree.
 */
function assertSelfContained(files, contents) {
  const known = new Set(
    [...files, ...TREES.flatMap(({ dir, own }) => own.map((name) => `${dir}/${name}`))].map((file) => file.replace(/\.ts$/, ""))
  );
  const excluded = new Set(TREES.flatMap(({ dir, excluded: names }) => names.map((name) => `${dir}/${name.replace(/\.ts$/, "")}`)));
  const roots = new Set(TREES.map(({ dir }) => dir));
  const problems = [];

  for (const file of files) {
    const source = contents.get(file);
    const specifiers = [
      ...source.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']/gms),
      ...source.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
      ...source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
      ...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)
    ].map((match) => match[1]);

    for (const specifier of specifiers) {
      const path = specifier.startsWith("@/") ? specifier.slice(2) : null;
      const target = path !== null && roots.has(path) ? `${path}/index` : path;

      if (target === null) {
        problems.push(`${file}: imports "${specifier}" (a package)`);
      } else if (excluded.has(target)) {
        problems.push(`${file}: imports "${specifier}", which is not copied (Next-specific / re-implemented)`);
      } else if (!known.has(target)) {
        problems.push(`${file}: imports "${specifier}", which is not in the copy list`);
      }
    }
  }

  if (problems.length > 0) {
    fail(
      `the site's modules are no longer self-contained:\n  ${problems.join("\n  ")}\n` +
        "Copy the pure dependency under src/lib/ (same relative path) or write a shim, then extend this script."
    );
  }
}

/** Every file that lies in the copied trees of the app now, without the app's own ports. */
function listTargetFiles() {
  const walk = (dir) => {
    const full = join(targetRoot, dir);

    return existsSync(full)
      ? readdirSync(full, { withFileTypes: true }).flatMap((entry) =>
          entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]
        )
      : [];
  };

  return TREES.flatMap(({ dir, own }) => walk(dir).filter((file) => !own.includes(file.slice(dir.length + 1))));
}

const targetRoot = join(appRoot, "src");
const files = listSourceFiles();
const contents = new Map(files.map((file) => [file, readFileSync(join(siteRoot, file), "utf8")]));

assertSelfContained(files, contents);

const stale = listTargetFiles().filter((file) => !contents.has(file));
const changed = files.filter((file) => {
  const target = join(targetRoot, file);

  return !existsSync(target) || readFileSync(target, "utf8") !== contents.get(file);
});
const trees = TREES.map(({ dir }) => `src/${dir}`).join(" and ");

if (checkOnly) {
  if (changed.length === 0 && stale.length === 0) {
    console.log(`sync-site-i18n: ${trees} are up to date (${files.length} files).`);
    process.exit(0);
  }

  for (const file of changed) console.error(`  differs: src/${file}`);
  for (const file of stale) console.error(`  not on the site any more: src/${file}`);
  fail(`${trees} are out of date — run: node scripts/sync-site-i18n.mjs ${siteArg}`);
}

for (const file of stale) {
  rmSync(join(targetRoot, file));
}

for (const file of files) {
  const target = join(targetRoot, file);

  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents.get(file));
}

const digest = createHash("sha256");

for (const file of files) {
  digest.update(file).update("\0").update(contents.get(file)).update("\0");
}

console.log(
  `sync-site-i18n: copied ${files.length} files into ${trees} ` +
    `(${changed.length} changed, ${stale.length} removed), sha256 ${digest.digest("hex").slice(0, 12)}.`
);
