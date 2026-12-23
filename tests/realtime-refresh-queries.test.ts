// Server-driven refreshes (realtime events, signature polls) never cancel a read in flight and are followed
// by exactly one more read: a burst of events during slow reads always ends showing the last change, with a
// bounded number of reads (#416).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { afterEach, describe, it, type TestContext } from "node:test";

import { QueryClient, QueryObserver } from "@tanstack/react-query";

import { ApiError } from "@/api/errors";
import { refreshFailureOf } from "@/components/load-failure/load-state";
import { backgroundRetryDelay } from "@/services/query/background-retry";
import { cancelBackgroundRetries, cancelPendingRefreshes, refreshQueries, retryBackgroundFailures } from "@/services/query/refresh-queries";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Harness = {
  queryClient: QueryClient;
  /** The server's current version; a read answers with the version it saw when it reached the server. */
  server: { version: number };
  reads: { started: number; completed: number };
  /** Values the screen showed, in order. */
  shown: number[];
  unsubscribe: () => void;
};

const clients: QueryClient[] = [];
afterEach(() => {
  for (const client of clients.splice(0)) {
    cancelPendingRefreshes(client);
    client.clear();
  }
});

async function setup(readMs: number, observe = true): Promise<Harness> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(queryClient);
  const server = { version: 0 };
  const reads = { started: 0, completed: 0 };
  const shown: number[] = [];
  const observer = new QueryObserver<number>(queryClient, {
    queryKey: ["planner", "getLessonBoard", "les_live"],
    queryFn: async () => {
      reads.started += 1;
      const seen = server.version;
      await sleep(readMs);
      reads.completed += 1;
      return seen;
    },
  });
  const unsubscribe = observe
    ? observer.subscribe((result) => {
        if (result.data !== undefined && shown.at(-1) !== result.data) shown.push(result.data);
      })
    : () => undefined;
  if (observe) {
    while (shown.length === 0) await sleep(5);
  } else {
    await queryClient.prefetchQuery({ queryKey: ["planner", "getLessonBoard", "les_live"], queryFn: () => 0 });
  }
  return { queryClient, server, reads, shown, unsubscribe };
}

async function settle(harness: Harness): Promise<void> {
  while (harness.queryClient.isFetching() > 0) await sleep(5);
  await sleep(20);
}

describe("refreshQueries (realtime refreshes)", () => {
  it("lets reads land while events arrive faster than a read answers, and ends on the last change", async () => {
    const harness = await setup(60);
    const readsBefore = harness.reads.started;
    for (let event = 1; event <= 12; event += 1) {
      harness.server.version = event;
      void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
      await sleep(25);
    }
    // Reads landed during the burst (with cancelling refetches nothing would be shown before it ends).
    assert.ok(harness.shown.length >= 3, `values shown during the burst: ${JSON.stringify(harness.shown)}`);
    await settle(harness);
    assert.equal(harness.shown.at(-1), 12, `the last change is shown: ${JSON.stringify(harness.shown)}`);
    // Never more than one read in flight and every started read completes: no cancelled work.
    assert.equal(harness.reads.started, harness.reads.completed);
    // 12 events over ~300 ms with 60 ms reads: one read per read-time window plus one follow-up.
    assert.ok(harness.reads.started - readsBefore <= 8, `reads: ${harness.reads.started - readsBefore}`);
  });

  it("an event that joins a running read is followed by exactly one more read", async () => {
    const harness = await setup(80);
    harness.server.version = 1;
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    await sleep(10);
    // Three more changes while that read is still running: they coalesce into one follow-up.
    for (let event = 2; event <= 4; event += 1) {
      harness.server.version = event;
      void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
      await sleep(10);
    }
    await settle(harness);
    assert.deepEqual(harness.shown, [0, 1, 4]);
    // The initial read, the read of event 1 and one follow-up.
    assert.equal(harness.reads.started, 3);
  });

  it("an idle query is read once, without a follow-up", async () => {
    const harness = await setup(30);
    harness.server.version = 1;
    void refreshQueries(harness.queryClient, { queryKey: ["planner", "getLessonBoard", "les_live"], exact: true });
    await settle(harness);
    assert.deepEqual(harness.shown, [0, 1]);
    assert.equal(harness.reads.started, 2);
  });

  it("stops after cancelPendingRefreshes (sign-out)", async () => {
    const harness = await setup(60);
    harness.server.version = 1;
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    await sleep(10);
    harness.server.version = 2;
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    cancelPendingRefreshes(harness.queryClient);
    await settle(harness);
    assert.equal(harness.reads.started, 2);
  });

  it("a query left without observers is only marked stale by the follow-up", async () => {
    const harness = await setup(60);
    harness.server.version = 1;
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    await sleep(10);
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    // The screen closes while the read runs.
    harness.unsubscribe();
    await settle(harness);
    assert.equal(harness.reads.started, 2);
    const query = harness.queryClient.getQueryCache().find({ queryKey: ["planner", "getLessonBoard", "les_live"] });
    assert.equal(query?.state.isInvalidated, true);
  });

  it("a read cancelled by a user's write is not followed up (the write re-reads itself)", async () => {
    const harness = await setup(60);
    harness.server.version = 1;
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    await sleep(10);
    void refreshQueries(harness.queryClient, { queryKey: ["planner"] });
    await harness.queryClient.cancelQueries({ queryKey: ["planner"] });
    await settle(harness);
    assert.equal(harness.reads.started, 2);
  });
});

describe("a refresh that finds no server is tried again silently (95-sync-shell §2.6)", () => {
  const noServer = () => new ApiError({ code: "network", status: 0, message: "Нет связи" });
  const KEY = ["planner", "getLessonBoard", "les_live"];
  /** The timers are the test's; the answers settle in microtasks. */
  const settle = async () => {
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  };

  async function setup(t: TestContext) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    clients.push(queryClient);
    const server: { failure: Error | null } = { failure: null };
    let reads = 0;
    const observer = new QueryObserver<number>(queryClient, {
      queryKey: KEY,
      queryFn: async () => {
        reads += 1;
        if (server.failure) throw server.failure;
        return reads;
      },
    });
    const leave = observer.subscribe(() => undefined);
    t.mock.timers.tick(0);
    await settle();
    let counted = 0;
    /** Lets `ms` pass and returns how many reads there were since the last call. */
    const pass = async (ms: number) => {
      t.mock.timers.tick(ms);
      await settle();
      t.mock.timers.tick(0);
      await settle();
      const since = reads - counted;
      counted = reads;
      return since;
    };
    assert.equal(await pass(0), 1);
    return { queryClient, server, pass, leave };
  }

  it("after 3, 6, 12 and then every 30 s, until the server answers", async (t) => {
    const { queryClient, server, pass } = await setup(t);
    server.failure = noServer();
    void refreshQueries(queryClient, { queryKey: KEY });
    assert.equal(await pass(0), 1);
    for (const pause of [3_000, 6_000, 12_000, 30_000, 30_000]) {
      assert.equal(await pass(pause - 1), 0, `before ${pause}`);
      assert.equal(await pass(1), 1, `at ${pause}`);
    }
    server.failure = null;
    assert.equal(await pass(30_000), 1);
    assert.equal(queryClient.getQueryState(KEY)?.status, "success");
    assert.equal(await pass(120_000), 0);
  });

  it("a refusal of another kind is not repeated: it is shown", async (t) => {
    const { queryClient, server, pass } = await setup(t);
    server.failure = new ApiError({ code: "internalError", status: 500, message: "Сервер ответил ошибкой" });
    void refreshQueries(queryClient, { queryKey: KEY });
    assert.equal(await pass(0), 1);
    assert.equal(await pass(120_000), 0);
  });

  it("stops when the screen goes away, the app goes to the background or the user signs out", async (t) => {
    const { queryClient, server, pass, leave } = await setup(t);
    server.failure = noServer();
    void refreshQueries(queryClient, { queryKey: KEY });
    assert.equal(await pass(0), 1);
    cancelBackgroundRetries(queryClient);
    assert.equal(await pass(120_000), 0);

    void refreshQueries(queryClient, { queryKey: KEY });
    assert.equal(await pass(0), 1);
    cancelPendingRefreshes(queryClient);
    assert.equal(await pass(120_000), 0);

    void refreshQueries(queryClient, { queryKey: KEY });
    assert.equal(await pass(0), 1);
    leave();
    assert.equal(await pass(120_000), 0);
  });
});

describe("a read a screen started itself (the return to it, a pull)", () => {
  it("is tried again on the app's client, a poll is not: it repeats by itself", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    clients.push(queryClient);
    retryBackgroundFailures(queryClient);
    const settle = async () => {
      for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    };
    const reads = { page: 0, poll: 0 };
    let offline = false;
    const read = (name: keyof typeof reads) => async () => {
      reads[name] += 1;
      if (offline) throw new ApiError({ code: "serviceUnavailable", status: 503, message: "Сервер занят" });
      return reads[name];
    };
    const page = new QueryObserver<number>(queryClient, { queryKey: ["planner", "listLessons"], queryFn: read("page") });
    const poll = new QueryObserver<number>(queryClient, { queryKey: ["developer", "getServerMonitor"], queryFn: read("poll"), refetchInterval: 60_000 });
    const leave = [page.subscribe(() => undefined), poll.subscribe(() => undefined)];
    await settle();
    t.mock.timers.tick(0);
    await settle();
    offline = true;
    void page.refetch();
    void poll.refetch();
    await settle();
    assert.deepEqual(reads, { page: 2, poll: 2 });
    t.mock.timers.tick(3_000);
    await settle();
    assert.deepEqual(reads, { page: 3, poll: 2 });
    offline = false;
    t.mock.timers.tick(6_000);
    await settle();
    assert.deepEqual(reads, { page: 4, poll: 2 });
    assert.equal(queryClient.getQueryState(["planner", "listLessons"])?.status, "success");
    leave.forEach((stop) => stop());
  });
});

describe("what a background failure says", () => {
  const error = (code: "network" | "serviceUnavailable" | "internalError") => new ApiError({ code, status: code === "network" ? 0 : 503, message: code });

  it("the pauses", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 40].map(backgroundRetryDelay), [3_000, 6_000, 12_000, 30_000, 30_000, 30_000]);
  });

  it("no connection and a 503 over shown data are silent, everything else is not", () => {
    const shown = { isError: true, data: { rows: [] } };
    assert.equal(refreshFailureOf({ ...shown, error: error("network") }), null);
    assert.equal(refreshFailureOf({ ...shown, error: error("serviceUnavailable") }), null);
    const broken = error("internalError");
    assert.deepEqual(refreshFailureOf({ ...shown, error: broken }), { error: broken });
    // Nothing on the screen yet: the first load says why.
    const offline = error("network");
    assert.deepEqual(refreshFailureOf({ isError: true, data: undefined, error: offline }), { error: offline });
    assert.equal(refreshFailureOf({ isError: false, data: undefined, error: null }), null);
  });
});
