// Ported from the site (tests/homework-photos.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { buildHomeworkPhotoGallery, isSentLate, withoutPhotoHolders } from "@/domain/homework-photos";
import { selectCompletedCheckIdsToPrune } from "@/domain/solution-check-history";

const at = (day: number, hour = 10) => new Date(Date.UTC(2026, 10, day, hour));
const photo = (fileId: string) => ({ fileId, originalName: `${fileId}.jpg` });
const attached = (fileId: string, attachedAt = at(9)) => ({ ...photo(fileId), attachedAt });
const checked = (fileId: string, checkId: string, createdAt: Date, status = "DONE") => ({
  ...photo(fileId),
  checkId,
  checkCreatedAt: createdAt,
  checkStatus: status
});

test("проверенные фото остаются фото ДЗ: после проверки прикреплённых нет, а галерея не пуста", () => {
  // Так выглядит ДЗ после успешной проверки: партия отвязана от ДЗ и лежит только в проверке.
  const gallery = buildHomeworkPhotoGallery([], [checked("a", "c1", at(1)), checked("b", "c1", at(1))]);

  assert.equal(gallery.total, 2);
  assert.deepEqual(gallery.pending, []);
  assert.deepEqual(gallery.checked, [
    { checkId: "c1", sentAt: at(1).toISOString(), status: "DONE", photos: [photo("a"), photo("b")] }
  ]);
});

test("партии идут от свежей к старой, новая партия ждёт проверки отдельно", () => {
  const gallery = buildHomeworkPhotoGallery(
    [attached("new")],
    [checked("old1", "c1", at(1)), checked("mid1", "c2", at(5)), checked("old2", "c1", at(1)), checked("mid2", "c2", at(5))]
  );

  assert.deepEqual(gallery.pending, [photo("new")]);
  assert.deepEqual(
    gallery.checked.map((batch) => [batch.checkId, batch.photos.map((entry) => entry.fileId)]),
    [
      ["c2", ["mid1", "mid2"]],
      ["c1", ["old1", "old2"]]
    ]
  );
  assert.equal(gallery.total, 5);
});

test("одно фото показывается один раз: среди прикреплённых, иначе в самой свежей проверке", () => {
  // Проверка не удалась — фото остались при ДЗ, и ученик запустил проверку снова.
  const gallery = buildHomeworkPhotoGallery(
    [attached("kept")],
    [
      checked("kept", "failed", at(2), "FAILED"),
      checked("twice", "failed", at(2), "FAILED"),
      checked("twice", "retry", at(3)),
      checked("kept", "retry", at(3))
    ]
  );

  assert.deepEqual(gallery.pending, [photo("kept")]);
  assert.deepEqual(
    gallery.checked.map((batch) => [batch.checkId, batch.photos.map((entry) => entry.fileId)]),
    [["retry", ["twice"]]]
  );
  assert.equal(gallery.total, 2);
});

test("без фото галерея пуста", () => {
  assert.deepEqual(buildHomeworkPhotoGallery([], []), { pending: [], newestAt: null, reviewedAt: null, checked: [], total: 0 });
});

test("фото проверены учителем, только если все были перед ним, когда он ставил отметку", () => {
  const review = (seenUntil: Date) => ({ markedAt: at(4), seenUntil });
  const reviewedAt = (seen: ReturnType<typeof review> | null, ...photos: ReturnType<typeof attached>[]) =>
    buildHomeworkPhotoGallery(photos, [], seen).reviewedAt;
  const [first, second] = [attached("a", at(1)), attached("b", at(3))];

  assert.equal(buildHomeworkPhotoGallery([first, second], []).newestAt, at(3).toISOString());
  assert.equal(reviewedAt(review(at(3)), first, second), at(4).toISOString());
  // Второе ученик дослал, когда страница уже была открыта: отметка поставлена позже, но его на ней не было.
  assert.equal(reviewedAt(review(at(1)), first, second), null);
  assert.equal(reviewedAt(null, first), null);
  // Фото ушли в историю проверок — ждать нечему.
  assert.equal(reviewedAt(review(at(3))), null);
});

test("история проверок по счёту не удаляет проверки, у которых ещё есть фото", () => {
  // 6 завершённых проверок, свежие первыми; хранить 2 — под удаление по счёту идут четыре старые.
  const checks = ["c6", "c5", "c4", "c3", "c2", "c1"].map((id) => ({ id, status: "DONE" as const }));
  const byCount = selectCompletedCheckIdsToPrune(checks, 2);

  assert.deepEqual(byCount, ["c4", "c3", "c2", "c1"]);
  // У c3 и c1 фото ещё лежат — это единственная копия решений, такие проверки остаются.
  assert.deepEqual(
    withoutPhotoHolders(
      byCount,
      checks.map((check) => ({ id: check.id, photoCount: check.id === "c3" || check.id === "c1" ? 2 : 0 }))
    ),
    ["c4", "c2"]
  );
});

test("isSentLate: партия после срока ДЗ", () => {
  assert.equal(isSentLate("2026-12-13T10:00:00Z", "2026-12-12T20:59:00Z"), true);
  assert.equal(isSentLate("2026-12-12T10:00:00Z", "2026-12-12T20:59:00Z"), false);
  assert.equal(isSentLate("2026-12-13T10:00:00Z", null), false);
});
