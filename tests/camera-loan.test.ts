// Who holds the camera (docs/spec/95-sync-lesson-call.md §3.4.5): a lesson call lends it to a solution photo. The photo
// picker itself runs on the native fakes in native-tests/camera.test.tsx.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { CAMERA_RETURN_DELAY_MS, borrowCamera, registerCameraHolder, withBorrowedCamera } from "../src/services/camera/camera-loan";

/** A call with its camera on: counts the loans as the engine does. */
function fakeCall() {
  const log: string[] = [];
  let loans = 0;
  return {
    log,
    isOn: () => loans === 0,
    holder: {
      suspend: async () => {
        loans += 1;
        log.push("suspended");
        return () => {
          loans -= 1;
          log.push("returned");
        };
      },
    },
  };
}

let unregister: () => void = () => undefined;

beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => {
  mock.timers.reset();
  unregister();
  unregister = () => undefined;
});

describe("borrowCamera", () => {
  it("answers at once when nobody holds the camera", async () => {
    const release = await borrowCamera();
    assert.doesNotThrow(release);
  });

  it("waits for the holder to let go", async () => {
    let letGo: (giveBack: () => void) => void = () => undefined;
    unregister = registerCameraHolder({ suspend: () => new Promise((resolve) => (letGo = resolve)) });
    let borrowed = false;
    const loan = borrowCamera().then(() => (borrowed = true));
    await Promise.resolve();
    assert.equal(borrowed, false);
    letGo(() => undefined);
    await loan;
    assert.equal(borrowed, true);
  });

  it("gives the camera back once", async () => {
    const call = fakeCall();
    unregister = registerCameraHolder(call.holder);
    const release = await borrowCamera();
    assert.equal(call.isOn(), false);
    release();
    release();
    assert.deepEqual(call.log, ["suspended", "returned"]);
    assert.equal(call.isOn(), true);
  });

  it("two borrowers: the camera returns after the last one", async () => {
    const call = fakeCall();
    unregister = registerCameraHolder(call.holder);
    const [first, second] = [await borrowCamera(), await borrowCamera()];
    first();
    assert.equal(call.isOn(), false);
    second();
    assert.equal(call.isOn(), true);
  });

  it("a holder that cannot let go does not stop the borrower", async () => {
    unregister = registerCameraHolder({ suspend: () => Promise.reject(new Error("busy")) });
    const release = await borrowCamera();
    assert.doesNotThrow(release);
  });

  it("a call that was replaced does not take the new one away", async () => {
    const [old, current] = [fakeCall(), fakeCall()];
    const unregisterOld = registerCameraHolder(old.holder);
    unregister = registerCameraHolder(current.holder);
    unregisterOld();
    await borrowCamera();
    assert.deepEqual([old.log, current.log], [[], ["suspended"]]);
    unregister();
    await borrowCamera();
    assert.deepEqual(current.log, ["suspended"]);
  });
});

describe("withBorrowedCamera", () => {
  const outcomes: [string, () => Promise<string>][] = [
    ["a photo that was taken", async () => "picked"],
    ["a camera that was closed", async () => "cancelled"],
    ["an error", () => Promise.reject(new Error("no camera"))],
  ];
  for (const [name, work] of outcomes) {
    it(`returns the camera ${CAMERA_RETURN_DELAY_MS} ms after ${name}`, async () => {
      const call = fakeCall();
      unregister = registerCameraHolder(call.holder);
      await withBorrowedCamera(() => {
        assert.equal(call.isOn(), false, "the camera is free while it is used");
        return work();
      }).catch(() => undefined);
      mock.timers.tick(CAMERA_RETURN_DELAY_MS - 1);
      assert.equal(call.isOn(), false, "the system camera is still closing");
      mock.timers.tick(1);
      assert.equal(call.isOn(), true);
    });
  }

  it("passes the result and the error on", async () => {
    assert.equal(await withBorrowedCamera(async () => 7), 7);
    await assert.rejects(withBorrowedCamera(() => Promise.reject(new Error("no camera"))), /no camera/);
  });
});
