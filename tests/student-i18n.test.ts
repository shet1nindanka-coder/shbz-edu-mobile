// The student's mobile-only strings (`m.student`, `m.studentWork`): every key is used by a student screen,
// no key repeats a text the site dictionary already has (those are read from `dict.*`), and one state has
// one wording across the two files.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { student } from "@/i18n/mobile/student";
import { studentWork } from "@/i18n/mobile/student-work";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

declare const __dirname: string;

const SCREENS = path.resolve(__dirname, "..", "src", "screens", "student");

type Leaf = { path: string; value: string };

/** String leaves; a plural-forms array is one leaf (its forms are used together). */
function collectLeaves(node: unknown, prefix: string): Leaf[] {
  if (typeof node === "string") return [{ path: prefix, value: node }];
  if (Array.isArray(node)) return [{ path: prefix, value: node.join(" | ") }];
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) => collectLeaves(value, `${prefix}.${key}`));
  }
  return [];
}

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listSources(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

// The uploads of a homework are told of by the provider that keeps them.
const sources: string[] = [...listSources(SCREENS), path.resolve(__dirname, "..", "src", "providers", "unsent-photos.tsx")].map((file) => readFileSync(file, "utf8"));

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A key is used when a screen file names it in full (`m.student.note.queued`), or takes its section into a
 * local (`const t = m.studentWork.lesson;`) and reads the key from that local (`t.closedOf`). A group inside a section may be
 * handed whole to a helper that picks one of its texts (`entryWhen(…, copy.entryWhen)`).
 */
function isUsed(leafPath: string): boolean {
  const group = leafPath.slice(0, leafPath.lastIndexOf("."));
  return isNamed(leafPath) || (group.split(".").length > 3 && isNamed(group));
}

function isNamed(leafPath: string): boolean {
  const full = new RegExp(`\\b${escapeRegExp(leafPath)}\\b`);
  const dot = leafPath.lastIndexOf(".");
  const section = leafPath.slice(0, dot);
  const key = leafPath.slice(dot + 1);
  const alias = new RegExp(`const (\\w+) = (?:m|getMobileDictionary\\(locale\\))${escapeRegExp(section.slice(1))};`);
  return sources.some((source) => {
    if (full.test(source)) return true;
    const local = alias.exec(source)?.[1];
    return local !== undefined && new RegExp(`\\b${local}\\.${key}\\b`).test(source);
  });
}

const areas = { "m.student": student, "m.studentWork": studentWork };

describe("student mobile strings", () => {
  it("has no key that no student screen reads", () => {
    const unused = Object.entries(areas)
      .flatMap(([prefix, pair]) => collectLeaves(pair.ru, prefix))
      .filter((leaf) => !isUsed(leaf.path))
      .map((leaf) => leaf.path);
    assert.deepEqual(unused, []);
  });

  // The same words for another thing: the site's «За 7 дней» is a period of the staff's report, the student's week says its
  // figures in a sentence. The name of the key is fixed by 98 R9. The site's «Removing…» is of a person in a call,
  // its «Вернуть» the «Redo» of the whiteboard.
  const OWN_WORDS = new Set([
    "m.student.note.undo",
    "m.student.home.weekTitle",
    "m.studentWork.photos.removing",
    // Its “Done” is a button: here the finished homeworks.
    "m.studentWork.list.done",
    // … and here the numbers a fraction counts, «засчитано».
    "m.student.home.progressColumn",
    // The site's “Homework deadlines” is «Дедлайны по ДЗ»: here the word is «срок» (102 · 4.11).
    "m.student.schedule.homeworkOnly",
  ]);

  // Written for their English: the site's words can be read two ways in an app (“Cancel my place” beside “Keep my place”), and a key has
  // both languages. The Russian ones are the site's own, letter for letter.
  const ENGLISH_OWN = new Set([
    "m.student.home.weekEmpty",
    "m.student.info.level",
    "m.student.schedule.card.teacher",
    "m.student.schedule.card.teachers",
    "m.student.schedule.card.assignedBadge",
    "m.student.schedule.card.signUp",
    "m.student.schedule.card.cancel",
    "m.student.schedule.card.cancelStarted",
    "m.student.schedule.card.cancelConfirmTitle",
    "m.student.schedule.card.cancelConfirmKeep",
    "m.student.schedule.cancelConfirm",
    "m.student.schedule.cancelPending",
    "m.studentWork.lesson.liveUntil",
  ]);

  it("does not repeat a text of the site dictionary", () => {
    for (const [locale, site] of [["ru", ru], ["en", en]] as const) {
      const siteTexts = new Set(collectLeaves(site, "dict").map((leaf) => leaf.value));
      const copies = Object.entries(areas)
        .flatMap(([prefix, pair]) => collectLeaves(pair[locale], prefix))
        .filter((leaf) => siteTexts.has(leaf.value) && !OWN_WORDS.has(leaf.path) && !ENGLISH_OWN.has(leaf.path))
        .map((leaf) => `${locale} ${leaf.path}: ${leaf.value}`);
      assert.deepEqual(copies, []);
    }
  });

  it("a string that is there for its English has the site's Russian words", () => {
    const siteTexts = new Set(collectLeaves(ru, "dict").map((leaf) => leaf.value));
    const leaves = new Map(Object.entries(areas).flatMap(([prefix, pair]) => collectLeaves(pair.ru, prefix)).map((leaf) => [leaf.path, leaf.value]));
    assert.deepEqual([...ENGLISH_OWN].filter((key) => !siteTexts.has(leaves.get(key) ?? "")), []);
    assert.deepEqual(Object.entries(student.ru.schedule.card).filter(([key, text]) => ru.schedule.card[key as keyof typeof ru.schedule.card] !== text), []);
  });

  it("keeps one copy of a string across the two files", () => {
    for (const locale of ["ru", "en"] as const) {
      const leaves = [...collectLeaves(student[locale], "m.student"), ...collectLeaves(studentWork[locale], "m.studentWork")]
        // «Отменить запись» of the button and of its question; in English two different words.
        .filter((leaf) => !(locale === "ru" && leaf.path === "m.student.schedule.cancelConfirm"))
        // «Ещё не сдан» of a number, «Ещё не сдано» of photos: one phrase in English.
        .filter((leaf) => !(locale === "en" && leaf.path === "m.studentWork.check.verdictLeft"));
      const seen = new Map<string, string>();
      const repeated: string[] = [];
      for (const leaf of leaves) {
        const first = seen.get(leaf.value);
        if (first) repeated.push(`${locale} ${first} = ${leaf.path}`);
        else seen.set(leaf.value, leaf.path);
      }
      assert.deepEqual(repeated, []);
    }
  });

  it("names the 'note waits for the connection' state once", () => {
    assert.equal("note" in studentWork.ru, false);
    assert.equal(typeof student.ru.note.queued, "string");
  });
});
