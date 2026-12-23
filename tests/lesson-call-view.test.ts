// Ported from the site (tests/lesson-call-view.test.ts): the same cases against the ported module. Left out: `callPlatform`
// and `callLinkAction`, which serve browsers and links of a web page (95-sync-lesson-call §4).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  CAMERA_STEP_START,
  cameraScale,
  clampFloating,
  clampView,
  gridColumns,
  mediaErrorKind,
  nextCameraStep,
  nextSpeaker,
  pickMainTile,
  rejoinDelay,
  rotatedBox,
  tileKey,
  tileQuality,
  weakLink,
  zoomView,
  type TileInfo
} from "@/domain/lesson-call-view";

const tile = (userId: string, extra: Partial<{ self: boolean; screen: boolean; role: "leader" | "student" }> = {}) => ({
  key: tileKey(userId, extra.screen ?? false),
  userId,
  self: false,
  screen: false,
  role: "student" as "leader" | "student",
  ...extra
});
const none = { pinnedKey: null, speakerId: null, previousKey: null };

test("крупно: закреплённый → экран → говорящий → прежний → ведущий → собеседник → я", () => {
  const me = tile("me", { self: true });
  const teacher = tile("t", { role: "leader" });
  const tiles = [me, tile("a"), tile("b"), teacher];
  const key = (state: Partial<typeof none> | object, list: TileInfo[] = tiles) => pickMainTile(list, { ...none, ...state })?.key;

  assert.equal(key({ pinnedKey: "a:camera", speakerId: "b" }), "a:camera");
  assert.equal(key({ speakerId: "b" }, [...tiles, tile("a", { screen: true })]), "a:screen");
  assert.equal(key({ speakerId: "b", previousKey: "a:camera" }), "b:camera");
  assert.equal(key({ speakerId: "me", previousKey: "a:camera" }), "a:camera", "себя крупно не показываем");
  assert.equal(key({}), "t:camera");
  assert.equal(key({ pinnedKey: "ушёл:camera" }), "t:camera");
  assert.equal(key({}, [me, tile("a"), { ...tile("b"), track: {} }]), "b:camera", "без ведущего — тот, у кого включена камера");
  assert.equal(key({}, [me]), "me:camera");
  assert.equal(key({}, []), undefined);
});

test("говорящий не прыгает от короткой реплики и остаётся, когда все замолчали", () => {
  const current = { id: "a", since: 1_000 };
  assert.equal(nextSpeaker(current, "b", 1_500), current);
  assert.deepEqual(nextSpeaker(current, "b", 3_000), { id: "b", since: 3_000 });
  assert.equal(nextSpeaker(current, null, 9_000), current);
  assert.deepEqual(nextSpeaker({ id: null, since: 0 }, "b", 5), { id: "b", since: 5 });
});

test("качество: полное — крупному видео, маленьким плиткам — 360p, невидимым — ничего", () => {
  const base = { visible: true, main: true, pinned: false, screen: false, zoomed: false, remoteCount: 5, widthPx: 400 };
  assert.equal(tileQuality({ ...base, widthPx: 1200 }), "high");
  assert.equal(tileQuality(base), "low", "маленькое окно с говорящим");
  assert.equal(tileQuality({ ...base, pinned: true }), "high", "закреплённому — всегда");
  assert.equal(tileQuality({ ...base, screen: true }), "high");
  assert.equal(tileQuality({ ...base, zoomed: true }), "high");
  assert.equal(tileQuality({ ...base, remoteCount: 1 }), "high");
  assert.equal(tileQuality({ ...base, main: false, pinned: true, widthPx: 300 }), "low");
  assert.equal(tileQuality({ ...base, main: false, widthPx: 800 }), "low", "сетка на много человек");
  assert.equal(tileQuality({ ...base, main: false, widthPx: 800, remoteCount: 2 }), "high");
  assert.equal(tileQuality({ ...base, pinned: true, visible: false }), "off");
});

test("слабый интернет: крупное видео уменьшается, а не пропадает, и возвращается без скачков", () => {
  const run = (state: typeof CAMERA_STEP_START, times: number, check: Parameters<typeof nextCameraStep>[1]) =>
    Array.from({ length: times }).reduce<typeof CAMERA_STEP_START>((current) => nextCameraStep(current, check), state);
  const stuck = { wanted: true, fps: 0, availableKbps: 900 };
  const fine = { wanted: true, fps: 24, availableKbps: 3_000 };

  const full = run(CAMERA_STEP_START, 1, fine);
  assert.equal(CAMERA_STEP_START.step, 1, "начинаем с 720p");
  assert.equal(full.step, 0, "канал подтвердился — сразу 1080p");
  assert.equal(run(CAMERA_STEP_START, 50, { ...fine, availableKbps: 1_200 }).step, 1, "канала на 1080p нет");

  assert.equal(run(full, 1, stuck).step, 0, "одна плохая проверка — ещё не повод");
  assert.equal(run(full, 2, stuck).step, 2, "900 кбит/с — сразу на 540p, минуя 720p");
  assert.equal(run(full, 2, { ...stuck, availableKbps: 1_200 }).step, 1);
  assert.equal(run(full, 20, stuck).step, 2, "ниже 540p не опускаемся");
  assert.equal(run(full, 20, { ...stuck, wanted: false }).step, 0, "крупно не смотрят — слой выключен законно");

  const narrow = { ...stuck, availableKbps: 1_200 };
  const down = run(full, 2, narrow);
  assert.equal(run(down, 1, fine).step, 1);
  assert.equal(run(down, 2, fine).step, 0);
  const again = run(run(down, 2, fine), 2, narrow);
  assert.equal(run(again, 3, fine).step, 1, "каждый раз ждём вдвое дольше");
  assert.equal(run(again, 4, fine).step, 0);

  const blind = { wanted: true, fps: 24, availableKbps: null };
  assert.equal(run(CAMERA_STEP_START, 1, blind).step, 0, "Firefox не сообщает канал — пробуем");
  assert.equal(run(full, 2, { ...blind, fps: 0 }).step, 1);

  assert.equal(cameraScale(2, 1080), 2);
  assert.equal(cameraScale(0, 720), 1, "веб-камеру 720p не увеличиваем");
  assert.equal(cameraScale(1, 720), 1, "и не уменьшаем раньше времени");
});

test("сетка раскладывает плитки как можно крупнее", () => {
  assert.equal(gridColumns(1, 1000, 600), 1);
  assert.equal(gridColumns(4, 1200, 675), 2);
  assert.equal(gridColumns(12, 1200, 675), 4);
  assert.equal(gridColumns(3, 1050, 450), 3);
  assert.equal(gridColumns(3, 340, 480), 2, "телефон: вертикальные видео парами");
  assert.equal(gridColumns(2, 340, 480), 1);
});

test("приближение держит точку под пальцем и не уводит видео за край", () => {
  const box = { width: 400, height: 300 };
  const zoomed = zoomView({ scale: 1, x: 0, y: 0 }, 2, { x: 100, y: 0 }, box);
  assert.deepEqual(zoomed, { scale: 2, x: -100, y: 0 });
  assert.deepEqual(clampView({ scale: 2, x: 999, y: -999 }, box), { scale: 2, x: 200, y: -150 });
  assert.deepEqual(zoomView(zoomed, 0.1, { x: 0, y: 0 }, box), { scale: 1, x: 0, y: 0 });
  assert.equal(zoomView(zoomed, 100, { x: 0, y: 0 }, box).scale, 6);
  assert.deepEqual(rotatedBox(box, 90), { width: 300, height: 400 });
  assert.deepEqual(rotatedBox(box, 180), box);
});

test("слабая связь: своя, участника или никакая", () => {
  const good = { wanted: "high" as const, received: 1080, sent: 1080, own: "good" as const, remote: "good" as const };
  assert.equal(weakLink(good), null);
  assert.equal(weakLink({ ...good, received: 720 }), null);
  assert.equal(weakLink({ ...good, received: 360 }), "remote");
  assert.equal(weakLink({ ...good, received: 360, sent: 480 }), null, "камера сама снимает мелко");
  assert.equal(weakLink({ ...good, received: 0 }), null, "первый кадр ещё не пришёл");
  assert.equal(weakLink({ ...good, own: "poor", remote: "poor" }), "own");
  assert.equal(weakLink({ ...good, remote: "lost" }), "remote");
});

test("ошибки камеры — для нужной подсказки", () => {
  assert.equal(mediaErrorKind({ name: "NotAllowedError" }), "denied");
  assert.equal(mediaErrorKind({ name: "NotReadableError" }), "busy");
  assert.equal(mediaErrorKind({ name: "NotFoundError" }), "missing");
  assert.equal(mediaErrorKind(null), "other");
});

test("возврат после обрыва: паузы растут, попытки кончаются", () => {
  assert.equal(rejoinDelay(0), 500);
  assert.ok((rejoinDelay(5) ?? 0) > (rejoinDelay(1) ?? 0));
  assert.equal(rejoinDelay(99), null);
});

test("плавающее окно целиком на экране и не шире половины", () => {
  const screen = { width: 1200, height: 800 };
  assert.deepEqual(clampFloating({ x: 5000, y: -50, width: 320 }, 240, screen), { x: 872, y: 8, width: 320 });
  assert.equal(clampFloating({ x: 0, y: 0, width: 2000 }, 240, screen).width, 600);
  assert.equal(clampFloating({ x: 0, y: 0, width: 10 }, 240, screen).width, 200);
  assert.equal(clampFloating({ x: 0, y: 0, width: 900 }, 240, { width: 375, height: 700 }).width, 359);
});

test("[MOBILE] the four functions of the gestures are worklets: a re-port must not lose the directive", () => {
  for (const run of [clampView, zoomView, rotatedBox, clampFloating]) {
    assert.match(String(run), /^function \w+\([^)]*\)\s*\{\s*["']worklet["']/, run.name);
  }
});
