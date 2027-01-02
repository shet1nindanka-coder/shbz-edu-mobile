// Ported from the site (tests/auto-title.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  homeworkDraftAutoTitle,
  homeworkLabel,
  homeworkLabelTopics,
  homeworkLabelWithTopics,
  homeworkOrderByTopic,
  lessonAutoTitle,
  lessonDisplayTitle,
  lessonNameNearTime,
  lessonRowName
} from "@/domain/auto-title";
import { getDictionary } from "@/i18n/get-dictionary";
import { fixedOffsetZone } from "@/domain/time-zone";

const MSK = fixedOffsetZone(180);

const ru = getDictionary("ru");
const en = getDictionary("en");

// Суббота, 12 декабря 2026, 18:00 по Москве (15:00 UTC).
const saturdayEvening = new Date("2026-12-12T15:00:00.000Z");

test("урок: предмет, день недели и время в поясе пользователя", () => {
  assert.equal(
    lessonAutoTitle({ subject: "MATH", startsAt: saturdayEvening }, ru.lessonTitle, "ru", MSK),
    "Математика, суббота 18:00"
  );
  assert.equal(
    lessonAutoTitle({ subject: "INFORMATICS", startsAt: saturdayEvening }, en.lessonTitle, "en", fixedOffsetZone(0)),
    "Computer science, Saturday 15:00"
  );
  // В Новосибирске уже воскресенье, полночь.
  assert.equal(
    lessonAutoTitle({ subject: "MATH", startsAt: new Date("2026-12-12T17:00:00.000Z") }, ru.lessonTitle, "ru", fixedOffsetZone(420)),
    "Математика, воскресенье 00:00"
  );
});

test("урок без времени — только предмет", () => {
  assert.equal(lessonAutoTitle({ subject: "MATH", startsAt: null }, ru.lessonTitle, "ru", MSK), "Математика");
});

test("автоназвание занятия собирается на языке и в поясе зрителя, своё — как есть", () => {
  // Учитель с английским интерфейсом создал занятие: в базе снимок «Maths, Saturday 15:00».
  const auto = { title: "Maths, Saturday 15:00", autoTitle: true, subject: "MATH", startsAt: saturdayEvening.toISOString() };
  const novosibirsk = fixedOffsetZone(420);

  assert.equal(lessonDisplayTitle(auto, ru.lessonTitle, "ru", MSK), "Математика, суббота 18:00");
  assert.equal(lessonDisplayTitle(auto, en.lessonTitle, "en", novosibirsk), "Maths, Saturday 22:00");
  assert.equal(lessonDisplayTitle({ ...auto, startsAt: null }, ru.lessonTitle, "ru", MSK), "Математика");
  // Неизвестный предмет — математика, а не пустота.
  assert.equal(lessonDisplayTitle({ ...auto, subject: "PHYSICS" }, ru.lessonTitle, "ru", MSK), "Математика, суббота 18:00");

  // Своё название учителя и черновик ДЗ не пересобираются.
  assert.equal(lessonDisplayTitle({ ...auto, title: "Повторение", autoTitle: false }, ru.lessonTitle, "ru", MSK), "Повторение");
  assert.equal(
    lessonDisplayTitle({ ...auto, title: "ДЗ · Логарифмы", kind: "HOMEWORK" }, ru.lessonTitle, "ru", MSK),
    "ДЗ · Логарифмы"
  );
  // [MOBILE] an unparsable instant counts as no time.
  assert.equal(lessonDisplayTitle({ ...auto, startsAt: "garbage" }, ru.lessonTitle, "ru", MSK), "Математика");
});

test("ДЗ: своё название важнее, без него — «ДЗ N · Тема», у первого по теме — без номера (102 · 1.10)", () => {
  assert.equal(homeworkLabel({ title: "Повторение", orderInTopic: 3, mainTopicTitle: "Логарифмы" }, ru.common), "Повторение");
  assert.equal(homeworkLabel({ title: null, orderInTopic: 2, mainTopicTitle: "Логарифмы" }, ru.common), "ДЗ 2 · Логарифмы");
  assert.equal(homeworkLabel({ title: null, orderInTopic: 4 }, ru.common), "ДЗ 4");
  assert.equal(homeworkLabel({ title: null, orderInTopic: 2, mainTopicTitle: "Fractions" }, en.common), "Homework 2 · Fractions");

  // [MOBILE] The first one of a topic has no number, whatever is given after it; its own title stays.
  assert.equal(homeworkLabel({ title: "  ", orderInTopic: 1, mainTopicTitle: "Дроби" }, ru.common), "ДЗ · Дроби");
  assert.equal(homeworkLabel({ title: null, orderInTopic: 1, mainTopicTitle: "Fractions" }, en.common), "Homework · Fractions");
  assert.equal(homeworkLabel({ title: "Контрольная", orderInTopic: 1, mainTopicTitle: "Дроби" }, ru.common), "Контрольная");
  // … without a topic (removed, not known) the word alone, with nothing hanging after it.
  assert.equal(homeworkLabel({ title: null, orderInTopic: 1 }, ru.common), "ДЗ");
  assert.equal(homeworkLabel({ title: null, orderInTopic: 1, mainTopicTitle: " " }, en.common), "Homework");
  // A name of a topic is text of a person: nothing of it is taken for a template.
  assert.equal(homeworkLabel({ title: null, orderInTopic: 1, mainTopicTitle: "Ряд {n}" }, ru.common), "ДЗ · Ряд {n}");
});

test("ДЗ: тема рядом с подписью не повторяется", () => {
  const auto = { title: null, orderInTopic: 2, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы" };
  assert.equal(homeworkLabelTopics(auto), null);
  assert.equal(homeworkLabelWithTopics(auto, ru.common), "ДЗ 2 · Логарифмы");

  // Несколько тем: отдельная строка тем показывает все, а в одну строку — «ДЗ 2 · все темы».
  const many = { ...auto, topicTitle: "Логарифмы, Дроби" };
  assert.equal(homeworkLabelTopics(many), "Логарифмы, Дроби");
  assert.equal(homeworkLabelWithTopics(many, ru.common), "ДЗ 2 · Логарифмы, Дроби");

  // [MOBILE] The first one of its topic: every topic, and no number (102 · 1.10).
  assert.equal(homeworkLabelWithTopics({ ...auto, orderInTopic: 1 }, ru.common), "ДЗ · Логарифмы");
  assert.equal(homeworkLabelWithTopics({ ...many, orderInTopic: 1 }, ru.common), "ДЗ · Логарифмы, Дроби");
  assert.equal(homeworkLabelWithTopics({ ...auto, orderInTopic: 1, mainTopicTitle: "", topicTitle: "" }, ru.common), "ДЗ");
  // A given homework is then called as its draft was: one name from the draft to the pupil.
  assert.equal(homeworkLabelWithTopics({ ...auto, orderInTopic: 1 }, ru.common), homeworkDraftAutoTitle("Логарифмы", ru.apiPlanner.homeworkPlans));

  // Своё название тем не содержит — тема нужна.
  const own = { ...auto, title: "Повторение" };
  assert.equal(homeworkLabelTopics(own), "Логарифмы");
  assert.equal(homeworkLabelWithTopics(own, ru.common), "Повторение · Логарифмы");
});

test("номер ДЗ считается отдельно по каждой теме в порядке выдачи", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 11, day));
  const orders = homeworkOrderByTopic([
    { id: "c", topicId: "log", createdAt: at(5) },
    { id: "a", topicId: "log", createdAt: at(1) },
    { id: "b", topicId: "frac", createdAt: at(3) },
    { id: "d", topicId: "frac", createdAt: at(7) }
  ]);

  assert.deepEqual(Object.fromEntries(orders), { a: 1, b: 1, c: 2, d: 2 });
});

test("черновик ДЗ: тема, когда подбор её нашёл", () => {
  assert.equal(homeworkDraftAutoTitle("Логарифмы", ru.apiPlanner.homeworkPlans), "ДЗ · Логарифмы");
  assert.equal(homeworkDraftAutoTitle(null, ru.apiPlanner.homeworkPlans), "ДЗ");
  assert.equal(homeworkDraftAutoTitle("Fractions", en.apiPlanner.homeworkPlans), "Homework · Fractions");
});

test("рядом с датой автоназвание — только предмет, в списке учителя — имя ученика", () => {
  const auto = { title: "Математика, суббота 18:00", autoTitle: true, subject: "MATH", startsAt: saturdayEvening };
  const own = { ...auto, title: "Подготовка к контрольной", autoTitle: false };
  const args = [ru.lessonTitle, "ru", MSK] as const;

  // [MOBILE] The client form: the server has rendered both names (`LessonNaming`, 98 R13).
  const naming = (lesson: typeof auto) => ({ autoTitle: lesson.autoTitle, nameNearTime: lessonNameNearTime(lesson, ...args) });

  assert.equal(lessonNameNearTime(auto, ...args), "Математика");
  assert.equal(lessonNameNearTime(own, ...args), "Подготовка к контрольной");

  // Одному ученику — его имя вместо предмета; своё название учителя остаётся, а имя идёт под ним.
  assert.deepEqual(lessonRowName(naming(auto), "Илья Смирнов"), { name: "Илья Смирнов", student: null });
  assert.deepEqual(lessonRowName(naming(own), "Илья Смирнов"), { name: "Подготовка к контрольной", student: "Илья Смирнов" });
  // Занятие с записью: имени нет — предмет.
  assert.deepEqual(lessonRowName(naming(auto), null), { name: "Математика", student: null });
});
