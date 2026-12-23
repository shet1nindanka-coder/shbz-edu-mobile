// Ported from the site (tests/topic-conditions.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { topicConditionsFrom } from "@/domain/topic-conditions";

test("условия темы: у номера без условия — null, но сам номер в ответе есть", () => {
  const conditions = { a: "$x^2$", b: null };

  assert.deepEqual(topicConditionsFrom({ conditions }, 2), conditions);
  assert.deepEqual(topicConditionsFrom({ conditions: {} }, 0), {});
});

test("пустой набор у темы с номерами и непонятный ответ — сбой, а не «условий нет»", () => {
  assert.equal(topicConditionsFrom({ conditions: {} }, 5), null);
  assert.equal(topicConditionsFrom(null, 5), null);
  assert.equal(topicConditionsFrom({ error: "Нет доступа." }, 5), null);
});
