// The pure part of the photo retention (src/domain/photo-retention.ts), the site's cases (tests/homework-photo-retention.test.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import { isShorterPhotoRetention } from "@/domain/photo-retention";

test("срок хранения стал короче — нужен вопрос до сохранения", () => {
  assert.equal(isShorterPhotoRetention(365, 36), true);
  // Раньше фото не удалялись совсем: любой срок короче.
  assert.equal(isShorterPhotoRetention(0, 3650), true);
});

test("тот же срок, более долгий и «не удалять» вопроса не требуют", () => {
  assert.equal(isShorterPhotoRetention(365, 365), false);
  assert.equal(isShorterPhotoRetention(36, 365), false);
  assert.equal(isShorterPhotoRetention(365, 0), false);
  assert.equal(isShorterPhotoRetention(0, 0), false);
});
