// The shots a student has taken and the server has not got yet (round 5): src/services/unsent-photos — the store with its copy on the
// disk, and the sender, against the real mock server.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { QueryClient } from "@tanstack/query-core";

import { ApiError } from "@/api/errors";
import type { GetHomeworkResponse, GetHomeworksResponse, PhotoUpload } from "@/api/types";
import { createTestMock, type TestMock } from "@/mock/testing";
import { createUnsentPhotoSender, isFileRefusal, isOpenInSchedule } from "@/services/unsent-photos/sender";
import { UNSENT_PHOTOS_STORAGE_KEY, createUnsentPhotosStore, parseUnsentIndex, type UnsentPhotosStore } from "@/services/unsent-photos/store";
import type { UnsentPhotoFiles, UnsentPlace } from "@/services/unsent-photos/types";

const MIB = 1024 * 1024;
const shot = (name: string, size = MIB): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size });
const homework = (id: string): UnsentPlace => ({ kind: "homework", id });

/** The disk of the phone: it outlives the app. */
function disk() {
  const index = new Map<string, string>();
  const copies = new Map<string, string>();
  const files: UnsentPhotoFiles = {
    keep: async (key, uri) => void copies.set(key, uri),
    open: async (key) => (copies.has(key) ? `file:///kept/${key}.jpg` : null),
    drop: async (keys) => keys.forEach((key) => copies.delete(key)),
    sweep: async (keys) => [...copies.keys()].filter((key) => !keys.includes(key)).forEach((key) => copies.delete(key)),
  };
  const storage = {
    getItem: async (key: string) => index.get(key) ?? null,
    setItem: async (key: string, value: string) => void index.set(key, value),
    removeItem: async (key: string) => void index.delete(key),
  };
  return { files, storage, index, copies };
}

async function run(phone: ReturnType<typeof disk>, userId: string): Promise<UnsentPhotosStore> {
  const store = createUnsentPhotosStore({ storage: phone.storage, files: phone.files, now: () => 1_000 });
  await store.open(userId);
  return store;
}
const seen = (store: UnsentPhotosStore, place: UnsentPlace) => store.snapshot(place).photos.map((photo) => `${photo.file.name}:${photo.status}`);

describe("unsent photos: what is kept", () => {
  it("a shot is written down before the crop; after a restart it waits with the whole photo", async () => {
    const phone = disk();
    const store = await run(phone, "ilya");
    const [whole, done] = store.add(homework("hw"), [shot("a.jpg"), shot("b.jpg")], "cropping");
    store.settle(done!, { ...shot("b.jpg", 300), uri: "file:///cache/cropped.jpg" });
    assert.deepEqual(seen(store, homework("hw")), ["a.jpg:cropping", "b.jpg:waiting"]);
    await store.saved();
    assert.deepEqual([phone.copies.get(whole!), phone.copies.get(done!)], ["file:///cache/a.jpg", "file:///cache/cropped.jpg"]);

    const again = await run(phone, "ilya");
    assert.deepEqual(seen(again, homework("hw")), ["a.jpg:waiting", "b.jpg:waiting"]);
    assert.equal(again.snapshot(homework("hw")).photos[0]?.file.uri, `file:///kept/${whole}.jpg`);
    assert.deepEqual([...again.homeworks()], ["hw"]);
    assert.equal(again.count(), 2);
  });

  it("a photo left out in the crop window, or taken off, leaves the disk as well", async () => {
    const phone = disk();
    const store = await run(phone, "ilya");
    const [a, b] = store.add(homework("hw"), [shot("a.jpg"), shot("b.jpg")], "cropping");
    assert.equal(store.settle(a!, null), null);
    store.remove([b!]);
    await store.saved();
    assert.deepEqual([phone.copies.size, phone.index.size, store.count()], [0, 0, 0]);
  });

  it("another user sees nothing, and what was there is gone; the same one after an expired session finds it", async () => {
    const phone = disk();
    const store = await run(phone, "ilya");
    store.add(homework("hw"), [shot("a.jpg")], "waiting");
    // The session expires in the same second: the shot is on the disk all the same.
    store.release();
    assert.equal(store.count(), 0);
    assert.deepEqual(store.add(homework("hw"), [shot("late.jpg")], "waiting"), []);
    await store.open("ilya");
    assert.deepEqual(seen(store, homework("hw")), ["a.jpg:waiting"]);
    store.release();
    await store.open("maria");
    await store.saved();
    assert.deepEqual([store.count(), phone.copies.size, phone.index.size], [0, 0, 0]);
  });

  it("a sign-out that has asked empties it; what is taken after a reset of the demo data is kept again", async () => {
    const phone = disk();
    const store = await run(phone, "ilya");
    store.add(homework("hw"), [shot("a.jpg")], "waiting");
    await store.clear();
    assert.deepEqual([store.count(), phone.copies.size, phone.index.size], [0, 0, 0]);
    store.add(homework("hw"), [shot("b.jpg")], "waiting");
    await store.saved();
    assert.equal(parseUnsentIndex(phone.index.get(UNSENT_PHOTOS_STORAGE_KEY) ?? null)?.photos.length, 1);
  });

  it("a snapshot stays as it was, and is the same one until something changes", async () => {
    const store = await run(disk(), "ilya");
    const empty = store.snapshot(homework("hw"));
    assert.equal(store.snapshot(homework("other")), empty);
    const [key] = store.add(homework("hw"), [shot("a.jpg")], "waiting");
    const before = store.snapshot(homework("hw"));
    const homeworks = store.homeworks();
    assert.equal(store.snapshot(homework("hw")), before);
    store.mark([key!], { status: "sending" });
    assert.deepEqual([before.photos[0]?.status, store.snapshot(homework("hw")).photos[0]?.status], ["waiting", "sending"]);
    // On its way it is not handed in either: the row says so until the check has begun (Илья, the check of round 5).
    assert.deepEqual([homeworks.has("hw"), store.homeworks().has("hw")], [true, true]);
    store.remove([key!]);
    assert.equal(store.homeworks().has("hw"), false);
  });

  it("a torn index, or lines of another shape, give what can be read", () => {
    assert.equal(parseUnsentIndex("{"), null);
    assert.equal(parseUnsentIndex(null), null);
    const good = { key: "k", place: homework("hw"), name: "a.jpg", mimeType: "image/jpeg", size: 1, tried: false, before: null };
    assert.deepEqual(parseUnsentIndex(JSON.stringify({ userId: "u", photos: [good, { ...good, place: { kind: "lesson", id: "i" } }, 7] }))?.photos, [good]);
  });
});

/** Илья with his first homework that is still to be done, and the sender in front of the real mock. */
async function pupil() {
  const mock = createTestMock();
  const user = await mock.signIn("ilya@example.com");
  const list = await mock.api.studentWork.listHomeworks();
  const id = list.assignments.find((row) => row.photosCount === 0 && row.latestCheckStatus === null && row.solvedCount < row.totalNumbers)!.id;
  const client = new QueryClient();
  client.setQueryData(["studentWork", "listHomeworks"], list);
  const read = async () => {
    const detail = await mock.api.studentWork.getHomework(id);
    client.setQueryData(["studentWork", "getHomework", id], detail);
    return detail;
  };
  await read();
  const phone = disk();
  const store = await run(phone, user.id);
  const uploads: string[][] = [];
  let fail: ((when: "before" | "after") => void) | null = null;
  const api = {
    ...mock.api,
    studentWork: {
      ...mock.api.studentWork,
      uploadHomeworkPhotos: async (...args: Parameters<TestMock["api"]["studentWork"]["uploadHomeworkPhotos"]>) => {
        uploads.push(args[1].map((file) => file.name));
        fail?.("before");
        const answer = await mock.api.studentWork.uploadHomeworkPhotos(...args);
        fail?.("after");
        return answer;
      },
    },
  };
  const texts = () => ({ uploadFailed: "Не удалось загрузить фото.", tooLarge: (size: number, max: number) => `${size} > ${max}`, alreadyThere: (n: number) => `уже есть: ${n}` });
  let now = 0;
  const sender = createUnsentPhotoSender({ store, api: () => api, queryClient: () => client, texts, now: () => now });
  return { mock, id, place: homework(id), client, read, phone, user, store, sender, uploads, failWith: (next: typeof fail) => (fail = next), later: (ms: number) => (now += ms) };
}
const offline = () => {
  throw ApiError.network("Нет связи с сервером.");
};

describe("unsent photos: what is sent, and when", () => {
  it("a shot goes up by itself once, right after it is taken; the pages know it at once", async () => {
    const { store, sender, place, id, client, uploads } = await pupil();
    const [a, b] = sender.add(place, [shot("a.jpg"), shot("b.jpg")], { cropping: true });
    assert.deepEqual(seen(store, place), ["a.jpg:cropping", "b.jpg:cropping"]);
    assert.equal(uploads.length, 0);
    sender.settle(a!, shot("a.jpg"));
    sender.settle(b!, null);
    assert.deepEqual(seen(store, place), ["a.jpg:sending"]);
    assert.deepEqual(await sender.send(id), { left: 0, rejected: 0 });
    assert.deepEqual(uploads, [["a.jpg"]]);
    assert.equal(client.getQueryData<GetHomeworkResponse>(["studentWork", "getHomework", id])?.assignment.photos.length, 1);
    assert.equal(client.getQueryData<GetHomeworksResponse>(["studentWork", "listHomeworks"])?.assignments.find((row) => row.id === id)?.photosCount, 1);
    const { shots, outcome, progress } = store.snapshot(place);
    assert.deepEqual([Object.values(shots).map((local) => local.key), outcome?.sent, outcome?.left, progress], [[a], 1, 0, null]);
  });

  it("without a connection it waits, over a restart too; nothing goes by itself, the next press sends it", async () => {
    const { store, sender, place, id, uploads, failWith, phone, user } = await pupil();
    failWith(offline);
    sender.add(place, [shot("a.jpg")]);
    assert.deepEqual(await sender.send(id), { left: 1, rejected: 0 });
    assert.deepEqual(seen(store, place), ["a.jpg:waiting"]);
    // The strip on top says that there is no internet: no words of a refusal.
    assert.equal(store.snapshot(place).failure, null);
    assert.equal(store.snapshot(place).photos[0]?.tried, true);
    await store.saved();
    assert.deepEqual(seen(await run(phone, user.id), place), ["a.jpg:waiting"]);

    const before = uploads.length;
    failWith(null);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(uploads.length, before);
    // A new shot is a press for itself alone.
    sender.add(place, [shot("b.jpg")]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual([uploads.at(-1), seen(store, place)], [["b.jpg"], ["a.jpg:waiting"]]);
    assert.deepEqual(await sender.send(id), { left: 0, rejected: 0 });
    assert.equal(uploads.at(-1)?.[0], "a.jpg");
  });

  it("only the answer was lost: the homework is read again, and the shot that has arrived leaves — not one of the same name", async () => {
    const { store, sender, place, id, failWith, read } = await pupil();
    failWith((when) => (when === "after" ? offline() : undefined));
    sender.add(place, [shot("photo.jpg", MIB)]);
    assert.deepEqual(await sender.send(id), { left: 1, rejected: 0 });
    failWith(null);
    sender.homeworkRead(id, (await read()).assignment.photos);
    assert.deepEqual([store.count(), Object.keys(store.snapshot(place).shots).length], [0, 1]);

    // The next one never reached the server; the photo of the same name that is there is the old one.
    failWith(offline);
    sender.add(place, [shot("photo.jpg", 2 * MIB)]);
    await sender.send(id);
    failWith(null);
    sender.homeworkRead(id, (await read()).assignment.photos);
    assert.equal(store.count(), 1);
    // … nor is the third, which went up meanwhile.
    sender.add(place, [shot("photo.jpg", 3 * MIB)]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    sender.homeworkRead(id, (await read()).assignment.photos);
    assert.deepEqual(seen(store, place), ["photo.jpg:waiting"]);
  });

  it("a refusal says why; a wait the server has named is waited out", async () => {
    const { store, sender, place, id, uploads, failWith, later } = await pupil();
    const refusal = new ApiError({ code: "rateLimited", status: 429, message: "Слишком часто.", retryAfterSeconds: 30 });
    failWith(() => {
      throw refusal;
    });
    sender.add(place, [shot("a.jpg")]);
    assert.deepEqual(await sender.send(id), { left: 1, rejected: 0 });
    const { failure, refusal: kept } = store.snapshot(place);
    assert.deepEqual([failure, kept === refusal, seen(store, place)], ["Слишком часто.", true, ["a.jpg:failed"]]);
    failWith(null);
    const asked = uploads.length;
    assert.deepEqual(await sender.send(id), { left: 1, rejected: 0 });
    assert.equal(uploads.length, asked);
    later(30_000);
    assert.deepEqual(await sender.send(id), { left: 0, rejected: 0 });
    assert.equal(store.snapshot(place).failure, null);
  });

  // The check of round 5: the refusal stays with its photos, and its full minute began anew at every visit of the page; in another homework
  // the press did nothing and nobody said why.
  it("what is left of a wait is asked for, and it is of every homework", async () => {
    const { store, sender, place, id, uploads, failWith, later } = await pupil();
    assert.equal(sender.waitSeconds(), 0);
    failWith(() => {
      throw new ApiError({ code: "rateLimited", status: 429, message: "Слишком часто.", retryAfterSeconds: 60 });
    });
    sender.add(place, [shot("a.jpg")]);
    await sender.send(id);
    failWith(null);
    assert.equal(sender.waitSeconds(), 60);
    later(45_500);
    assert.equal(sender.waitSeconds(), 15);
    const other = homework("hw_other");
    sender.add(other, [shot("b.jpg")]);
    assert.deepEqual([uploads.length, seen(store, other)], [1, ["b.jpg:waiting"]]);
    later(600_000);
    assert.equal(sender.waitSeconds(), 0);
    // The words of the refusal are still true of the photo that was refused.
    assert.equal(store.snapshot(place).failure, "Слишком часто.");
  });

  // The check of round 5: the homework was handed in without a photo the server had rejected in that same press.
  it("a file the server will not take is counted: a hand-in must not go on without it", async () => {
    const { store, sender, place, id, failWith } = await pupil();
    failWith(offline);
    sender.add(place, [shot("a.jpg"), { ...shot("b.txt"), mimeType: "text/plain" as never }]);
    await sender.send(id);
    assert.equal(store.count(), 2);
    failWith(null);
    assert.deepEqual(await sender.send(id), { left: 0, rejected: 1 });
    assert.deepEqual([store.count(), store.snapshot(place).rejected.length], [0, 1]);
  });

  it("requests of up to 15 MB, one at a time; a photo that is heavier by itself is named and does not hold the others", async () => {
    const { store, sender, place, id, uploads } = await pupil();
    sender.add(place, [shot("a.jpg", 8 * MIB), shot("b.jpg", 8 * MIB), shot("huge.jpg", 16 * MIB)]);
    await sender.send(id);
    assert.deepEqual(uploads.slice(0, 2), [["a.jpg"], ["b.jpg"]]);
    assert.deepEqual([seen(store, place), store.snapshot(place).failure], [["huge.jpg:failed"], "16 > 15"]);
  });

  it("only a refusal of the files themselves lets the next request go", () => {
    const refusal = (status: number, code: "uploadRejected" | "uploadUnsupportedType" | "rateLimited" | "serverBusy" | "photoLimit") => new ApiError({ status, code, message: "" });
    assert.equal(isFileRefusal(refusal(400, "uploadRejected")), true);
    assert.equal(isFileRefusal(refusal(400, "uploadUnsupportedType")), true);
    for (const failure of [refusal(429, "rateLimited"), refusal(503, "serverBusy"), refusal(400, "photoLimit"), ApiError.network("нет связи")]) {
      assert.equal(isFileRefusal(failure), false, failure.code);
    }
  });

  it("the homework is gone: its shots go with it", async () => {
    const { store, sender, place, id, failWith } = await pupil();
    failWith(() => {
      throw new ApiError({ code: "homeworkNotFound", status: 404, message: "ДЗ не найдено." });
    });
    sender.add(place, [shot("a.jpg")]);
    assert.deepEqual(await sender.send(id), { left: 0, rejected: 0 });
    assert.equal(store.count(), 0);
  });

  it("a photo on its way cannot be taken back", async () => {
    const { store, sender, place, id } = await pupil();
    const [key] = sender.add(place, [shot("a.jpg")]);
    sender.remove([key!]);
    assert.equal(store.count(), 1);
    await sender.send(id);
    assert.equal(store.count(), 0);
  });
});

// Round 9: without the AI a photo was handed in the moment it had been taken — a wrong page went to the teacher, and nobody had pressed «Сдать».
describe("unsent photos that are held for the press", () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

  it("nothing leaves when they are taken or cropped; the press sends them as any that waits", async () => {
    const { store, sender, place, id, client, uploads } = await pupil();
    sender.add(place, [shot("a.jpg")], { hold: true });
    const [b, c] = sender.add(place, [shot("b.jpg"), shot("c.jpg")], { cropping: true, hold: true });
    sender.settle(b!, shot("b.jpg", 300), { hold: true });
    sender.settle(c!, null, { hold: true });
    await settled();
    assert.equal(uploads.length, 0);
    assert.deepEqual(
      store.snapshot(place).photos.map(({ file, status, tried }) => [file.name, status, tried]),
      [
        ["a.jpg", "waiting", false],
        ["b.jpg", "waiting", false],
      ],
    );
    // The list of the homeworks says so: «фото не сдано».
    assert.equal(store.homeworks().has(id), true);

    assert.deepEqual(await sender.send(id), { left: 0, rejected: 0 });
    assert.deepEqual(uploads, [["a.jpg", "b.jpg"]]);
    assert.equal(client.getQueryData<GetHomeworkResponse>(["studentWork", "getHomework", id])?.assignment.photos.length, 2);
  });

  it("one whose upload has broken off is told from one that was never sent", async () => {
    const { store, sender, place, id, failWith } = await pupil();
    sender.add(place, [shot("a.jpg")], { hold: true });
    assert.equal(store.snapshot(place).photos[0]?.tried, false);
    failWith(offline);
    assert.deepEqual(await sender.send(id), { left: 1, rejected: 0 });
    assert.deepEqual([store.snapshot(place).photos[0]?.status, store.snapshot(place).photos[0]?.tried], ["waiting", true]);
  });

  // The review of round 9: the second request never left, and «2 фото не загружено» was said of three.
  it("a lost connection stops the requests after it: every photo he has pressed for counts as not uploaded", async () => {
    const { store, sender, place, id, failWith } = await pupil();
    sender.add(place, [shot("a.jpg", 8 * MIB), shot("b.jpg", 8 * MIB)], { hold: true });
    failWith(offline);
    assert.deepEqual(await sender.send(id), { left: 2, rejected: 0 });
    assert.deepEqual(store.snapshot(place).photos.map(({ status, tried }) => [status, tried]), [["waiting", true], ["waiting", true]]);
  });

  it("it is there after a restart, still untried, and can be taken off; a sign-out drops it", async () => {
    const { store, sender, place, phone, user, uploads } = await pupil();
    sender.add(place, [shot("a.jpg"), shot("b.jpg")], { hold: true });
    await store.saved();
    const again = await run(phone, user.id);
    assert.deepEqual(
      again.snapshot(place).photos.map(({ file, status, tried }) => [file.name, status, tried]),
      [
        ["a.jpg", "waiting", false],
        ["b.jpg", "waiting", false],
      ],
    );
    sender.remove([store.snapshot(place).photos[1]!.key]);
    assert.deepEqual(seen(store, place), ["a.jpg:waiting"]);
    await store.clear();
    assert.deepEqual([store.count(), phone.copies.size, phone.index.size, uploads.length], [0, 0, 0, 0]);
  });

  it("a read of the homework, and the next shot that is not held, leave it where it is", async () => {
    const { store, sender, place, id, uploads, read } = await pupil();
    sender.add(place, [shot("a.jpg")], { hold: true });
    sender.homeworkRead(id, (await read()).assignment.photos);
    sender.add(place, [shot("b.jpg")]);
    await settled();
    assert.deepEqual([uploads, seen(store, place)], [[["b.jpg"]], ["a.jpg:waiting"]]);
  });
});

describe("unsent photos of a lesson", () => {
  const place: UnsentPlace = { kind: "lesson", id: "item", lessonId: "les" };
  const lesson = (over: { lessonId?: string; closed?: boolean; submission?: { id: string } | null } = {}) =>
    ({ active: { lessonId: over.lessonId ?? "les", items: [{ id: "item", closed: over.closed ?? false, submission: over.submission ?? null }] } }) as unknown as Parameters<
      ReturnType<typeof createUnsentPhotoSender>["lessonRead"]
    >[0];

  it("they are not sent by the app; they go when the lesson or the number is closed, or the hand-in has arrived", async () => {
    const { store, sender, uploads } = await pupil();
    const take = () => sender.add(place, [shot("a.jpg")])[0]!;
    take();
    assert.deepEqual([uploads.length, seen(store, place), store.homeworks().size], [0, ["a.jpg:waiting"], 0]);
    // The lesson goes on.
    sender.lessonRead(lesson(), true);
    assert.equal(store.count(), 1);
    sender.lessonRead(lesson({ closed: true }), false);
    assert.equal(store.count(), 0);

    take();
    // An answer of the last run may be older than the shot; the server's own is not.
    sender.lessonRead({ active: null }, false);
    assert.equal(store.count(), 1);
    sender.lessonRead({ active: null }, true);
    assert.equal(store.count(), 0);

    const key = take();
    sender.lessonRead(lesson({ submission: { id: "old" } }), true);
    assert.equal(store.count(), 1);
    sender.markTried([key], "old");
    sender.lessonRead(lesson({ submission: { id: "old" } }), true);
    assert.equal(store.count(), 1);
    sender.lessonRead(lesson({ submission: { id: "new" } }), true);
    assert.equal(store.count(), 0);
  });

  it("another lesson on the page closes nothing of the one that is still on (102 · 4.14)", async () => {
    const { store, sender } = await pupil();
    sender.add(place, [shot("a.jpg")]);
    const other = lesson({ lessonId: "other" });
    sender.lessonRead(other, true, (id) => id === "les");
    assert.deepEqual(seen(store, place), ["a.jpg:waiting"]);
    // Over by the schedule too.
    sender.lessonRead(other, true, () => false);
    assert.equal(store.count(), 0);

    sender.add(place, [shot("b.jpg")]);
    // None is open at all: whatever a schedule of ten minutes ago says.
    sender.lessonRead({ active: null }, true, () => true);
    assert.equal(store.count(), 0);
  });

  it("whether the other lesson is open is read from the schedule: his own, until twenty minutes after its end", () => {
    const at = (time: string) => Date.parse(`2026-11-16T${time}:00.000Z`);
    const planned = (over: object = {}) =>
      ({ lessons: [{ id: "les", startsAt: "2026-11-16T14:00:00.000Z", durationMinutes: 60, status: "ACTIVE", openForWork: true, enrolled: true, ...over }] }) as unknown as Parameters<typeof isOpenInSchedule>[0];
    assert.deepEqual(
      ["13:50", "13:56", "14:30", "15:19", "15:20"].map((time) => isOpenInSchedule(planned(), "les", at(time))),
      [false, true, true, true, false],
    );
    // Finished early, taken out of it, deleted.
    assert.equal(isOpenInSchedule(planned({ status: "FINISHED", openForWork: false }), "les", at("14:30")), false);
    assert.equal(isOpenInSchedule(planned({ enrolled: false }), "les", at("14:30")), false);
    assert.equal(isOpenInSchedule(planned(), "gone", at("14:30")), false);
    // Not read: nothing is thrown away for what the app does not know.
    assert.equal(isOpenInSchedule(undefined, "les", at("14:30")), true);
  });
});
