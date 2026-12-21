// The crop queue and the frame's hit test (93-sync-student §3.8 S8; site components/photo-crop-dialog.tsx
// `usePhotoCropQueue`, `handleStyle`).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CROP_HIT, cropHandleAt, nextCropStep, planCropJob, settleCropStep } from "../src/components/photo-crop/queue";

const photo = (name: string) => ({ name, mimeType: "image/jpeg" });
const pdf = (name: string) => ({ name, mimeType: "application/pdf" });

describe("planCropJob", () => {
  it("returns null when nothing gets the window", () => {
    assert.equal(planCropJob([pdf("a.pdf")], 3), null);
    assert.equal(planCropJob([photo("a.jpg")], 0), null);
    assert.equal(planCropJob([], 3), null);
  });

  it("marks photos within the room only", () => {
    const job = planCropJob([photo("a.jpg"), pdf("b.pdf"), photo("c.jpg"), photo("d.jpg")], 3);
    assert.ok(job);
    assert.deepEqual(
      job.entries.map((entry) => entry.crop),
      [true, false, true, false],
    );
  });
});

describe("crop queue", () => {
  it("shows the croppable photos one by one and keeps the original order", () => {
    const files = [photo("a.jpg"), pdf("b.pdf"), photo("c.jpg"), photo("d.jpg")];
    const job = planCropJob(files, 3);
    assert.ok(job);

    const first = nextCropStep(job);
    assert.deepEqual(first && { name: first.file.name, position: first.position, total: first.total, key: first.key }, {
      name: "a.jpg",
      position: 1,
      total: 2,
      key: 0,
    });
    const cropped = photo("a-cropped.jpg");
    settleCropStep(job, cropped);

    // The PDF passes as it is, then the next photo is shown.
    const second = nextCropStep(job);
    assert.deepEqual(second && { name: second.file.name, position: second.position, total: second.total, key: second.key }, {
      name: "c.jpg",
      position: 2,
      total: 2,
      key: 2,
    });
    // ✕: this photo is not added.
    settleCropStep(job, null);

    // The photo beyond the room passes uncropped; the job is over.
    assert.equal(nextCropStep(job), null);
    assert.deepEqual(
      job.results.map((file) => file.name),
      ["a-cropped.jpg", "b.pdf", "d.jpg"],
    );
  });

  it("a single photo is «Фото 1 из 1» (the window shows the plain title then)", () => {
    const job = planCropJob([photo("a.jpg")], 1);
    assert.ok(job);
    const step = nextCropStep(job);
    assert.equal(step?.total, 1);
    settleCropStep(job, step?.file ?? null);
    assert.equal(nextCropStep(job), null);
    assert.deepEqual(
      job.results.map((file) => file.name),
      ["a.jpg"],
    );
  });
});

describe("cropHandleAt", () => {
  const frame = { x: 100, y: 100, width: 200, height: 160 };
  const half = CROP_HIT / 2;

  it("takes a corner within half of the hit zone of a vertex", () => {
    assert.equal(cropHandleAt({ x: 100, y: 100 }, frame), "nw");
    assert.equal(cropHandleAt({ x: 100 - half, y: 100 - half }, frame), "nw");
    assert.equal(cropHandleAt({ x: 300 + 10, y: 100 - 10 }, frame), "ne");
    assert.equal(cropHandleAt({ x: 300, y: 260 }, frame), "se");
    assert.equal(cropHandleAt({ x: 95, y: 255 }, frame), "sw");
  });

  it("takes an edge along the side between the corners", () => {
    assert.equal(cropHandleAt({ x: 200, y: 100 - 15 }, frame), "n");
    assert.equal(cropHandleAt({ x: 200, y: 260 + 15 }, frame), "s");
    assert.equal(cropHandleAt({ x: 100 + 15, y: 180 }, frame), "w");
    assert.equal(cropHandleAt({ x: 300 - 15, y: 180 }, frame), "e");
  });

  it("moves the frame from its inside and ignores a touch outside", () => {
    assert.equal(cropHandleAt({ x: 200, y: 180 }, frame), "move");
    assert.equal(cropHandleAt({ x: 40, y: 180 }, frame), null);
    assert.equal(cropHandleAt({ x: 200, y: 300 }, frame), null);
  });

  it("on a small frame the nearest corner wins", () => {
    const small = { x: 0, y: 0, width: 48, height: 48 };
    assert.equal(cropHandleAt({ x: 40, y: 44 }, small), "se");
    assert.equal(cropHandleAt({ x: 8, y: 4 }, small), "nw");
    assert.equal(cropHandleAt({ x: 30, y: 10 }, small), "ne");
  });
});
