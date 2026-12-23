import assert from "node:assert/strict";
import { test } from "node:test";

import { keepDashes, keepNames, keepTimes, keepTogether } from "@/domain/keep-together";

test("keepTogether: a short fact goes to the next line as one", () => {
  assert.equal(keepTogether("занятий: 12"), "занятий:\u00a012");
  assert.equal(keepTogether("Занято 4 из 10"), "Занято\u00a04\u00a0из\u00a010");
});

test("keepTimes: a clock time and a dot are never alone on a line", () => {
  assert.equal(keepTimes("Математика, суббота 16:00"), "Математика, суббота\u00a016:00");
  assert.equal(keepTimes("Следующее занятие — сб, 21 ноября, 11:00"), "Следующее занятие — сб, 21 ноября,\u00a011:00");
  assert.equal(keepTimes("Открытое занятие · Производная"), "Открытое занятие\u00a0· Производная");
  assert.equal(keepTimes("Глава 12 и 100:200"), "Глава 12 и 100:200");
});

test("keepDashes: a dash stays with the word before it", () => {
  assert.equal(keepDashes("реши номер на занятии — огонёк загорится"), "реши номер на занятии\u00a0— огонёк загорится");
});

test("keepNames: the line breaks between the people; a long name breaks like any text", () => {
  assert.equal(keepNames("Ведут: Анна Петрова, Игорь Соколов", ["Анна Петрова", "Игорь Соколов", ""]), "Ведут: Анна\u00a0Петрова, Игорь\u00a0Соколов");
  assert.equal(keepNames("Ведёт Константин Константинопольский", ["Константин Константинопольский"]), "Ведёт Константин Константинопольский");
});
