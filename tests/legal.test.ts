// Ported from the site (tests/legal.test.ts): the rule of the gate. What the site holds by reading its routes — a teacher who has not
// accepted the rules works by no request — is held by behaviour in tests/mock-legal-gate.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { TERMS_REQUIRED_SINCE, legalGate } from "@/domain/legal-acceptance";
import { TERMS_VERSION } from "@/lib/legal/documents/terms";

const terms = (version: string) => [{ document: "terms", version }];

test("учитель и разработчик принимают правила один раз: правка слов повторно не спрашивает", () => {
  for (const role of ["TEACHER", "DEVELOPER"] as const) {
    assert.deepEqual(legalGate(role, []), { status: "accept" });
    assert.deepEqual(legalGate(role, terms(TERMS_VERSION)), { status: "ok" });
    // Новая редакция с тем же обязательством: принявший прежнюю работает дальше.
    assert.deepEqual(legalGate(role, terms(TERMS_REQUIRED_SINCE)), { status: "ok" });
    assert.deepEqual(legalGate(role, terms("2099-01-01")), { status: "ok" });
    // Принятое до даты, с которой правила действуют для всех, не считается; другой документ правил не заменяет.
    assert.deepEqual(legalGate(role, terms("2020-01-01")), { status: "accept" });
    assert.deepEqual(legalGate(role, [{ document: "consent", version: TERMS_VERSION }]), { status: "accept" });
  }

  // Иначе нынешнюю редакцию нельзя было бы принять: экран правил возвращал бы на себя.
  assert.ok(TERMS_REQUIRED_SINCE <= TERMS_VERSION);
});

test("ученик ничего не принимает и входит всегда", () => {
  assert.deepEqual(legalGate("STUDENT", []), { status: "ok" });
});
