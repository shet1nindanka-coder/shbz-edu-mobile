// Ported 1:1 from the site (tests/availability-errors.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { renderAuditText } from "@/domain/audit-text";
import { availabilityErrorText } from "@/domain/availability-errors";
import { getDictionary } from "@/i18n/get-dictionary";

const en = getDictionary("en").planner.devPanel.status.server.errors;
const ru = getDictionary("ru").planner.devPanel.status.server.errors;

test("причина монитора доступности: английская панель не показывает русский текст, русская — прежний", () => {
  const stored = [
    "нет соединения",
    "сертификат: CERT_HAS_EXPIRED",
    "check-host: ответило мало узлов: 3 из 20; Globalping: ответило мало российских узлов: 1 из 8",
    "check-host: нет ответа; Globalping: узлы не вернули результатов",
    "источники не ответили"
  ];

  assert.deepEqual(
    stored.map((raw) => availabilityErrorText(raw, en)),
    [
      "no connection",
      "certificate: CERT_HAS_EXPIRED",
      "check-host: too few nodes answered: 3 of 20; Globalping: too few nodes in Russia answered: 1 of 8",
      "check-host: no answer; Globalping: the nodes returned no results",
      "no answer"
    ]
  );
  assert.deepEqual(stored.slice(0, 4).map((raw) => availabilityErrorText(raw, ru)), stored.slice(0, 4));
  // Ошибка от самого узла — его словами.
  assert.equal(availabilityErrorText("Connection timed out", en), "Connection timed out");
});

test("сбой сервера в журнале: на английском — своё название, у незнакомого события — код", () => {
  const known = { key: "server.error", params: { title: "Автопроверка ДЗ упала", event: "solution.check.failed" } } as const;
  const unknown = { key: "server.error", params: { title: "Занятие: что-то", event: "lesson.something.failed" } } as const;

  assert.equal(renderAuditText(known, "ru"), "Сбой: Автопроверка ДЗ упала");
  assert.equal(renderAuditText(known, "en"), "Failure: The AI homework check failed");
  assert.equal(renderAuditText(unknown, "en"), "Failure: lesson.something.failed");
});
