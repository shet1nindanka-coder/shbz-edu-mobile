// The one read of the live lesson and the lesson the student has chosen himself (102 R19, 4.14): src/services/live-lesson.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";

import { QueryObserver, dehydrate, hydrate, onlineManager, type QueryClient } from "@tanstack/react-query";

import type { ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { GetLessonResponse } from "@/api/types";
import {
  LESSON_SWITCH_KEY,
  LIVE_LESSON_KEY,
  chooseLesson,
  closeFailedSwitch,
  liveLessonQuery,
  readChosenLesson,
  type LessonSwitch,
} from "@/services/live-lesson/live-lesson";
import { clearServerAnswers } from "@/services/query/clear-answers";
import { createAppQueryClient } from "@/services/query/query-client";
import { isPersistableQueryKey } from "@/services/query/persist-policy";
import { refreshQueries } from "@/services/query/refresh-queries";

const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A server with lessons that are on, the first of them being its own pick; every read is written down, and may be held or refused. */
function server(open: string[]) {
  const asked: (string | undefined)[] = [];
  let gate: Promise<void> | null = null;
  let failure: ApiError | null = null;
  const api = {
    studentWork: {
      getLiveLesson: async (opts?: { signal?: AbortSignal; lessonId?: string }) => {
        asked.push(opts?.lessonId);
        const now = gate;
        if (now) {
          await now;
          if (opts?.signal?.aborted) throw new Error("aborted");
        }
        if (failure) throw failure;
        const id = opts?.lessonId !== undefined && open.includes(opts.lessonId) ? opts.lessonId : open[0];
        return { active: id === undefined ? null : { lessonId: id, items: [] }, upcoming: null } as unknown as GetLessonResponse;
      },
    },
  } as unknown as ApiClient;
  return {
    api,
    asked,
    open,
    /** Answers wait until the returned function is called. */
    hold: () => {
      let release = () => undefined as void;
      gate = new Promise((resolve) => (release = resolve));
      return () => {
        gate = null;
        release();
      };
    },
    refuse: (error: ApiError | null) => {
      failure = error;
    },
  };
}

const clients: QueryClient[] = [];
/** The app's client without its garbage timers: a day long, they would keep the run of the tests alive. */
function appClient(): QueryClient {
  const client = createAppQueryClient({ retryDelayMs: 1 });
  const { queries } = client.getDefaultOptions();
  client.setDefaultOptions({ queries: { ...queries, gcTime: Infinity } });
  client.mount();
  clients.push(client);
  return client;
}

/** A student who stands on the tab «Занятие». */
async function tab(open: string[]) {
  const remote = server(open);
  const client = appClient();
  const observer = new QueryObserver(client, liveLessonQuery(remote.api));
  const seen: (string | null)[] = [];
  observer.subscribe(({ data }) => {
    const id = data?.active?.lessonId ?? null;
    if (data && seen.at(-1) !== id) seen.push(id);
  });
  await settled();
  const shown = () => client.getQueryData<GetLessonResponse>(LIVE_LESSON_KEY)?.active?.lessonId ?? null;
  const switching = () => client.getQueryData<LessonSwitch | null>(LESSON_SWITCH_KEY) ?? null;
  const refresh = async () => {
    void refreshQueries(client, { queryKey: LIVE_LESSON_KEY, exact: true });
    await settled();
  };
  return { ...remote, client, seen, shown, switching, refresh, choose: (id: string) => chooseLesson(remote.api, client, id) };
}

afterEach(() => {
  onlineManager.setOnline(true);
  for (const client of clients.splice(0)) {
    client.clear();
    client.unmount();
  }
});

describe("nothing is chosen", () => {
  it("the read asks as it always did, and remembers nothing", async () => {
    const { asked, client, shown, refresh } = await tab(["a", "b"]);
    await refresh();
    assert.deepEqual([asked, shown(), readChosenLesson(client)], [[undefined, undefined], "a", null]);
    // Not even an empty field goes to the server.
    const opts: unknown[] = [];
    const api = { studentWork: { getLiveLesson: async (given: unknown) => (opts.push(given), { active: null }) } } as unknown as ApiClient;
    await client.fetchQuery({ ...liveLessonQuery(api), staleTime: 0 });
    assert.deepEqual(Object.keys(opts[0] as object), ["signal"]);
  });
});

describe("he has chosen", () => {
  it("the other lesson comes under the same key, and every read after that asks for it", async () => {
    const { asked, choose, client, seen, shown, switching, refresh } = await tab(["a", "b"]);
    assert.equal(await choose("b"), "opened");
    assert.deepEqual([shown(), readChosenLesson(client), switching()], ["b", "b", null]);
    await refresh();
    // A page with a reader of its own, outside React as well.
    await client.fetchQuery({ ...liveLessonQuery({ studentWork: { getLiveLesson: async (given: { lessonId?: string }) => (asked.push(given.lessonId), { active: { lessonId: given.lessonId } }) } } as unknown as ApiClient), staleTime: 0 });
    assert.deepEqual([asked, seen], [[undefined, "b", "b", "b"], ["a", "b"]]);
  });

  it("the one on the page is his from now on, and nothing is asked", async () => {
    const { asked, choose, client } = await tab(["a", "b"]);
    assert.equal(await choose("a"), "opened");
    assert.deepEqual([asked.length, readChosenLesson(client)], [1, "a"]);
  });

  it("while the answer is on its way the former lesson lies there and the switch says so; the choice comes with the answer", async () => {
    const { choose, client, hold, shown, switching } = await tab(["a", "b"]);
    const release = hold();
    const outcome = choose("b");
    await settled();
    assert.deepEqual([shown(), switching()?.lessonId, switching()?.failed, readChosenLesson(client)], ["a", "b", false, null]);
    release();
    assert.equal(await outcome, "opened");
    assert.deepEqual([shown(), switching(), readChosenLesson(client)], ["b", null, "b"]);
  });

  it("a read of the former lesson that was on its way does not come after the answer", async () => {
    const { asked, choose, client, hold, seen, shown } = await tab(["a", "b"]);
    const release = hold();
    void refreshQueries(client, { queryKey: LIVE_LESSON_KEY, exact: true });
    const outcome = choose("b");
    await settled();
    release();
    await outcome;
    await settled();
    assert.deepEqual([asked, shown(), seen], [[undefined, undefined, "b"], "b", ["a", "b"]]);
  });

  it("a refresh in the middle of a switch asks for the new lesson", async () => {
    const { asked, choose, client, hold, shown } = await tab(["a", "b"]);
    const release = hold();
    const outcome = choose("b");
    await settled();
    void client.invalidateQueries({ queryKey: LIVE_LESSON_KEY, exact: true });
    await settled();
    release();
    assert.equal(await outcome, "opened");
    assert.deepEqual([asked, shown()], [[undefined, "b", "b"], "b"]);
  });

  it("the later press wins, and the earlier one is told that nobody waits for it", async () => {
    const { choose, client, hold, seen, shown, switching } = await tab(["a", "b", "c"]);
    const release = hold();
    const first = choose("b");
    await settled();
    const second = choose("c");
    await settled();
    release();
    assert.deepEqual([await first, await second], ["superseded", "opened"]);
    assert.deepEqual([shown(), readChosenLesson(client), switching(), seen], ["c", "c", null, ["a", "c"]]);
  });

  it("he presses the lesson that stands there while another one is on its way: he stays", async () => {
    const { choose, client, hold, shown, switching } = await tab(["a", "b"]);
    const release = hold();
    const first = choose("b");
    await settled();
    assert.equal(await choose("a"), "opened");
    release();
    assert.equal(await first, "superseded");
    await settled();
    assert.deepEqual([shown(), readChosenLesson(client), switching()], ["a", "a", null]);
  });
});

describe("no answer", () => {
  it("the former lesson and the former choice stand, and the next read asks for it", async () => {
    const { asked, choose, client, refresh, refuse, shown, switching } = await tab(["a", "b", "c"]);
    await choose("b");
    refuse(ApiError.network("Нет связи с сервером."));
    assert.equal(await choose("c"), "failed");
    assert.deepEqual([shown(), readChosenLesson(client), switching()?.failed], ["b", "b", true]);
    refuse(null);
    await refresh();
    assert.deepEqual([asked.at(-1), shown()], ["b", "b"]);
    // The words about it have been read.
    closeFailedSwitch(client);
    assert.equal(switching(), null);
  });

  it("without a connection it fails at once: no retry is parked until there is one", async () => {
    const { asked, choose, client, refuse } = await tab(["a", "b"]);
    onlineManager.setOnline(false);
    refuse(ApiError.network("Нет связи с сервером."));
    assert.equal(await choose("b"), "failed");
    assert.deepEqual([asked, readChosenLesson(client), client.getQueryState(LIVE_LESSON_KEY)?.fetchStatus], [[undefined, "b"], null, "idle"]);
  });

  it("a press after a failure tries again", async () => {
    const { choose, client, refuse, switching } = await tab(["a", "b"]);
    refuse(ApiError.network("Нет связи с сервером."));
    await choose("b");
    refuse(null);
    assert.equal(await choose("b"), "opened");
    assert.deepEqual([readChosenLesson(client), switching()], ["b", null]);
  });
});

describe("the choice lives for its lesson", () => {
  it("when the server answers with its own pick, the chosen lesson is over and the choice goes with it", async () => {
    const { asked, choose, client, open, refresh, shown } = await tab(["a", "b"]);
    await choose("b");
    open.splice(0, 2, "a");
    await refresh();
    assert.deepEqual([shown(), readChosenLesson(client)], ["a", null]);
    await refresh();
    assert.equal(asked.at(-1), undefined);
  });

  it("the lesson he presses is not open any more: no choice of it, the one he had chosen is asked for again, and he is told", async () => {
    const { choose, client, shown, switching } = await tab(["a", "b"]);
    assert.equal(await choose("gone"), "closed");
    assert.deepEqual([shown(), readChosenLesson(client), switching()?.failed], ["a", null, true]);
    await choose("b");
    assert.equal(switching(), null);
    assert.equal(await choose("gone"), "closed");
    assert.deepEqual([shown(), readChosenLesson(client), switching()?.failed], ["b", "b", true]);
  });

  it("he only goes where the server leads by itself: nothing is chosen, and what he had chosen before is let go", async () => {
    const { api, asked, choose, client, open, refresh, shown, switching } = await tab(["a", "b"]);
    const go = (id: string) => chooseLesson(api, client, id, { keep: false });
    assert.equal(await go("a"), "opened");
    assert.deepEqual([asked.length, readChosenLesson(client)], [1, null]);
    await choose("b");
    assert.equal(await go("a"), "opened");
    assert.deepEqual([shown(), readChosenLesson(client), switching()], ["a", null, null]);
    // The next one takes the tab at its start, as for everybody.
    open.splice(0, 2, "b", "a");
    await refresh();
    assert.deepEqual([asked.at(-1), shown()], [undefined, "b"]);
  });

  it("it is there after a restart and after «Освободить память»; a switch without an answer is not, and a sign-out takes all", async () => {
    const { api, choose, client, hold } = await tab(["a", "b", "c"]);
    await choose("b");
    const release = hold();
    const open = choose("c");
    await settled();
    const disk = JSON.parse(JSON.stringify(dehydrate(client, { shouldDehydrateQuery: ({ queryKey, state }) => state.data !== undefined && isPersistableQueryKey(queryKey) }))) as ReturnType<typeof dehydrate>;
    const next = appClient();
    hydrate(next, disk);
    assert.deepEqual([readChosenLesson(next), next.getQueryData(LESSON_SWITCH_KEY)], ["b", undefined]);
    clearServerAnswers(next);
    assert.equal(readChosenLesson(next), "b");

    client.clear();
    release();
    // An answer of the former student writes nothing under the next one.
    assert.equal(await open, "superseded");
    await settled();
    assert.deepEqual([readChosenLesson(client), client.getQueryData(LESSON_SWITCH_KEY)], [null, undefined]);
    await client.fetchQuery({ ...liveLessonQuery(api), staleTime: 0 });
    assert.equal(client.getQueryData<GetLessonResponse>(LIVE_LESSON_KEY)?.active?.lessonId, "a");
  });
});

describe("one read for the whole app (102 R19)", () => {
  const SRC = join(process.cwd(), "src");
  const files = (readdirSync(SRC, { recursive: true }) as string[]).map((name) => name.replaceAll("\\", "/")).filter((name) => /\.tsx?$/.test(name) && !name.startsWith("lib/"));
  const withText = (pattern: RegExp) => files.filter((name) => pattern.test(readFileSync(join(SRC, name), "utf8"))).sort();

  it("nobody else calls getLiveLesson: a read that forgets the choice turns the page under his hands", () => {
    // The contract, the server, and the one query.
    assert.deepEqual(withText(/\bgetLiveLesson\s*\(/), ["api/client.ts", "mock/members/student-homework-lesson.ts", "services/live-lesson/live-lesson.ts"]);
    // … nor hands the method over by reference.
    assert.deepEqual(withText(/\bstudentWork\.getLiveLesson\b(?!\s*\(|["'])/), []);
  });

  it("the key names no lesson: a refresh, a hand-in and a check find the one entry", () => {
    assert.deepEqual(LIVE_LESSON_KEY, ["studentWork", "getLiveLesson"]);
    assert.deepEqual(withText(/\bqk\(\s*["']studentWork["'],\s*["']getLiveLesson["'],\s*[^\s)]/), []);
  });
});
