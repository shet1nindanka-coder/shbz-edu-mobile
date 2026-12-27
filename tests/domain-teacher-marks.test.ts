// Ported 1:1 from the site (tests/teacher-marks.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { arePhotosReviewed, awaitsTeacherCheck, marksOnSentWork, teacherReviewOf, type TeacherMark } from "@/domain/teacher-marks";

const at = (hour: number) => new Date(Date.UTC(2026, 11, 24, hour));
/** Отметка на карточке ДЗ «a»: в котором часу, на каком номере и до какого фото учитель видел решение. */
const mark = (hour: number, homeworkNumberId: string, overrides: Partial<TeacherMark> = {}): TeacherMark => ({
  homeworkNumberId,
  createdAt: at(hour),
  status: "GREEN",
  context: { assignmentId: "a", photosSeenAt: at(9).toISOString() },
  ...overrides
});
/** Свежие первыми, как их отдаёт база. */
const reviewOf = (...marks: TeacherMark[]) =>
  teacherReviewOf([...marks].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()), "a", ["112", "113"]);

test("просмотр ДЗ: последняя отметка и самое свежее фото, которое было перед учителем", () => {
  assert.equal(reviewOf(), null);
  assert.deepEqual(reviewOf(mark(10, "112")), { markedAt: at(10), seenUntil: at(9) });

  // Ученик дослал фото, страница обновилась — вторую отметку учитель ставил, уже видя его.
  const later = mark(12, "113", { context: { assignmentId: "a", photosSeenAt: at(11).toISOString() } });
  assert.deepEqual(reviewOf(mark(10, "112"), later), { markedAt: at(12), seenUntil: at(11) });
});

test("не в счёт: снятая отметка, чужой номер и отметка с карточки другого ДЗ", () => {
  assert.equal(reviewOf(mark(10, "112"), mark(11, "112", { status: null })), null);
  assert.equal(reviewOf(mark(10, "118")), null);
  assert.equal(reviewOf(mark(10, "112", { context: { assignmentId: "b", photosSeenAt: at(9).toISOString() } })), null);
  // Сняли одну из двух — вторая осталась.
  assert.deepEqual(reviewOf(mark(10, "113"), mark(11, "112", { status: null })), { markedAt: at(10), seenUntil: at(9) });
});

test("фото на карточке не было — ни одного учитель и не видел; у отметок до 24.12.2026 граница — их время", () => {
  const blind = reviewOf(mark(10, "112", { context: { assignmentId: "a" } }));
  const old = reviewOf(mark(10, "112", { context: {} }));

  assert.equal(arePhotosReviewed([at(9)], blind), false);
  assert.equal(arePhotosReviewed([at(9)], old), true);
  assert.equal(arePhotosReviewed([at(9), at(11)], old), false);
  assert.equal(arePhotosReviewed([], old), false);
  assert.equal(arePhotosReviewed([at(9)], null), false);
});

test("ответ учителя на присланное: отметки при фото и на номерах, которые нейросеть отдала ему; прежние — не в счёт", () => {
  const answerOf = (marks: TeacherMark[], photos: Date[], referred: [string, Date][] = []) =>
    marksOnSentWork([...marks].sort((left, right) => +right.createdAt - +left.createdAt), "a", ["112", "113"], photos, new Map(referred)).sort();
  const red = mark(10, "113", { status: "RED" });

  assert.deepEqual(answerOf([mark(10, "112"), red], [at(9)]), ["GREEN", "RED"]);
  // «Дай перерешать»: номер был «не решено» ещё до фото — о нём учитель пока ничего не сказал.
  const before = mark(8, "113", { status: "RED", context: { assignmentId: "a" } });
  assert.deepEqual(answerOf([mark(10, "112"), before], [at(9)]), ["GREEN"]);
  // Снятая отметка и отметка с карточки другого ДЗ — тоже не ответ.
  assert.deepEqual(answerOf([red, mark(11, "113", { status: null })], [at(9)]), []);
  assert.deepEqual(answerOf([mark(10, "112", { context: { assignmentId: "b", photosSeenAt: at(9).toISOString() } })], [at(9)]), []);

  // Фото ушли в историю проверки: в счёт только то, что нейросеть отдала учителю, и только после неё.
  assert.deepEqual(answerOf([mark(10, "112"), red], []), []);
  assert.deepEqual(answerOf([mark(10, "112"), red], [], [["113", at(9)]]), ["RED"]);
  assert.deepEqual(answerOf([red], [], [["113", at(11)]]), []);
});

test("«Сдано, ждёт проверки»: фото до срока, которое учитель ещё не отметил", () => {
  const due = at(12);
  // Отметка в 10:00, когда на карточке было фото от 9:00.
  const review = reviewOf(mark(10, "112"));

  assert.equal(awaitsTeacherCheck([], due, null), false);
  assert.equal(awaitsTeacherCheck([at(9)], due, null), true);
  assert.equal(awaitsTeacherCheck([at(12)], due, null), true, "ровно в срок — вовремя");
  assert.equal(awaitsTeacherCheck([at(13)], due, null), false, "прислано после срока");
  assert.equal(awaitsTeacherCheck([at(9)], due, review), false, "учитель отметил");
  assert.equal(awaitsTeacherCheck([at(9), at(11)], due, review), true, "дослано до срока, учитель ещё не видел");
  assert.equal(awaitsTeacherCheck([at(9), at(13)], due, review), false, "дослано после срока");
  assert.equal(awaitsTeacherCheck([at(9)], null, null), true, "ДЗ без срока");
});
