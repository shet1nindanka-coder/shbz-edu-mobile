// Ported from the site (tests/homework-topics.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  assignmentTopics,
  assignmentTopicsTitle,
  groupNumbersByTopic,
  pickMainTopicId,
  topicsNamedInInstruction
} from "@/domain/homework-topics";

const logs = { id: "logs", title: "Логарифмы" };
const percent = { id: "percent", title: "Проценты" };
const trig = { id: "trig", title: "Тригонометрия" };

test("pickMainTopicId: тема большинства номеров, при равенстве — встретившаяся первой", () => {
  assert.equal(pickMainTopicId(["logs", "percent", "percent"]), "percent");
  assert.equal(pickMainTopicId(["logs", "percent"]), "logs");
  assert.equal(pickMainTopicId(["trig"]), "trig");
  assert.equal(pickMainTopicId([]), null);
});

test("pickMainTopicId: прежняя основная тема остаётся, пока в наборе есть её номера", () => {
  assert.equal(pickMainTopicId(["logs", "percent", "percent"], "logs"), "logs");
  // Номеров прежней темы не осталось — основная меняется на тему большинства.
  assert.equal(pickMainTopicId(["percent", "trig", "trig"], "logs"), "trig");
  assert.equal(pickMainTopicId(["percent"], null), "percent");
});

test("assignmentTopics: основная тема первой, остальные по порядку номеров и без повторов", () => {
  assert.deepEqual(assignmentTopics(logs, [percent, logs, trig, percent]), [logs, percent, trig]);
  assert.deepEqual(assignmentTopics(null, [percent, trig]), [percent, trig]);
  assert.equal(assignmentTopicsTitle(logs, [logs, logs]), "Логарифмы");
  assert.equal(assignmentTopicsTitle(logs, [percent, logs]), "Логарифмы, Проценты");
});

test("topicsNamedInInstruction: темы, названные в просьбе учителя, без учёта регистра и «ё»", () => {
  const topics = [logs, percent, trig, { id: "oge", title: "ОГЭ" }, { id: "eq", title: "Уравнения с модулем" }];

  assert.deepEqual(topicsNamedInInstruction("убери два номера и добавь три из темы «проценты»", topics), [percent]);
  assert.deepEqual(
    topicsNamedInInstruction("Добавь ЛОГАРИФМЫ и уравнения  с модулем", topics).map((topic) => topic.id),
    ["logs", "eq"]
  );
  // Короткое название совпало бы с куском слова («догэтого») — такие темы не угадываются.
  assert.deepEqual(topicsNamedInInstruction("добавь что-нибудь из огэ", topics), []);
  assert.deepEqual(topicsNamedInInstruction("убери 283005", topics), []);
});

test("groupNumbersByTopic: основная тема первой, номера внутри темы в прежнем порядке", () => {
  const numbers = [
    { number: "120", topicId: "logs", topicTitle: "Логарифмы" },
    { number: "301", topicId: "percent", topicTitle: "Проценты" },
    { number: "121", topicId: "logs", topicTitle: "Логарифмы" },
    { number: "302", topicId: "percent", topicTitle: "Проценты" }
  ];
  const groups = groupNumbersByTopic("percent", numbers);

  assert.deepEqual(
    groups.map((group) => [group.topicTitle, group.numbers.map((entry) => entry.number)]),
    [
      ["Проценты", ["301", "302"]],
      ["Логарифмы", ["120", "121"]]
    ]
  );
  // Основной темы среди номеров нет — порядок появления.
  assert.deepEqual(
    groupNumbersByTopic("trig", numbers).map((group) => group.topicId),
    ["logs", "percent"]
  );
});
