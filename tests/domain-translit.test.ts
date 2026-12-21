// Ported from the site (tests/translit.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { cyrillicToLatin, latinToCyrillicVariants } from "@/domain/translit";

const reads = (latin: string, cyrillic: string) =>
  assert.ok(
    latinToCyrillicVariants(latin).includes(cyrillic),
    `${latin} → ${cyrillic}: ${latinToCyrillicVariants(latin).join(", ")}`
  );

test("latinToCyrillicVariants: фамилии и имена латиницей", () => {
  reads("smirnov", "смирнов");
  reads("ivanova", "иванова");
  reads("shevchuk", "шевчук");
  reads("khokhlov", "хохлов");
  reads("tsoy", "цой");
  reads("zhenya", "женя");
  reads("nikita", "никита");
  reads("maxim", "максим");
  reads("alexey", "алексей");
  reads("sergey", "сергей");
  reads("schukin", "щукин");
});

test("latinToCyrillicVariants: спорные буквы дают оба прочтения", () => {
  reads("dmitriy", "дмитрий");
  reads("dmitry", "дмитрий");
  reads("ryzhov", "рыжов");
  reads("elena", "елена");
  reads("eduard", "эдуард");
  reads("ilya", "илья");
  reads("olya", "оля");
  reads("maria", "мария");
  reads("yulia", "юлия");
  // ё в базе хранится как е.
  reads("artyom", "артем");
  assert.ok(latinToCyrillicVariants("dmitriy").length <= 8);
});

test("latinToCyrillicVariants: не слово — без вариантов", () => {
  assert.deepEqual(latinToCyrillicVariants("petrov.ivan"), []);
  assert.deepEqual(latinToCyrillicVariants("student1"), []);
  assert.deepEqual(latinToCyrillicVariants("a"), []);
  assert.deepEqual(latinToCyrillicVariants("Смирнов"), []);
});

test("cyrillicToLatin: как в логинах", () => {
  assert.equal(cyrillicToLatin("Петров"), "petrov");
  assert.equal(cyrillicToLatin("щукин"), "shchukin");
  assert.equal(cyrillicToLatin("smirnov"), null);
  assert.equal(cyrillicToLatin("я"), null);
});
