// Ported from the site (tests/audit-target.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { auditNamesLabel, journalSubline } from "@/domain/audit-target";

test("auditNamesLabel: имена получателей, лишние — числом", () => {
  assert.equal(auditNamesLabel([]), null);
  assert.equal(auditNamesLabel(["  "]), null);
  assert.equal(auditNamesLabel(["Аня Ким"]), "Аня Ким");
  assert.equal(auditNamesLabel(["А", "Б", "В"], 2), "А, Б +1");
});

test("journalSubline: объект действия виден, если описание его не называет (QA 10.12.2026)", () => {
  // Удаление темы: описание без названия — название из объекта.
  assert.equal(
    journalSubline({ progressTarget: null, targetLabel: "QA ночь 2", summary: "Удалена тема, файлов вычищено: 0" }),
    "QA ночь 2 · Удалена тема, файлов вычищено: 0"
  );
  // Создание темы: название уже в описании — не повторяем.
  assert.equal(
    journalSubline({ progressTarget: null, targetLabel: "Логарифмы", summary: "Создана тема «Логарифмы», номеров: 3" }),
    "Создана тема «Логарифмы», номеров: 3"
  );
  // Отметка прогресса: ученик уже в строке номера.
  assert.equal(
    journalSubline({ progressTarget: "Илья Смирнов · № 215", targetLabel: "Илья Смирнов", summary: null }),
    "Илья Смирнов · № 215"
  );
  // Описания нет — только объект.
  assert.equal(journalSubline({ progressTarget: null, targetLabel: "Разбор производных", summary: null }), "Разбор производных");
  assert.equal(journalSubline({ progressTarget: null, targetLabel: null, summary: null }), "");
});
