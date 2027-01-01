// Begun forms (round 5): src/services/kept-forms. They lie in the query cache, so what goes to the disk is what its policy lets there.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { QueryClient, dehydrate, hydrate } from "@tanstack/query-core";

import { keptForms, readKeptForm, writeKeptForm, type KeptFormAddress } from "@/services/kept-forms/kept-forms";
import { clearServerAnswers } from "@/services/query/clear-answers";
import { isPersistableQueryKey } from "@/services/query/persist-policy";

type Issue = { numbers: string[]; note: string };
const isIssue = (value: unknown): value is Issue => typeof value === "object" && value !== null && Array.isArray((value as Issue).numbers) && typeof (value as Issue).note === "string";
const ISSUE: KeptFormAddress = { member: "teacherStudents", name: "issue", id: "polina" };
const form: Issue = { numbers: ["n1", "n2"], note: "к среде" };

/** What the persister writes, and a new run of the app reads. */
const written = (client: QueryClient) => JSON.parse(JSON.stringify(dehydrate(client, { shouldDehydrateQuery: (query) => query.state.status === "success" && isPersistableQueryKey(query.queryKey) }))) as ReturnType<typeof dehydrate>;
const restarted = (client: QueryClient) => {
  const next = new QueryClient();
  hydrate(next, written(client));
  return next;
};

describe("kept forms", () => {
  it("a begun form is there after a restart, for its own student alone", () => {
    const client = new QueryClient();
    writeKeptForm(client, ISSUE, form);
    const next = restarted(client);
    assert.deepEqual(readKeptForm(next, ISSUE, isIssue), form);
    assert.equal(readKeptForm(next, { ...ISSUE, id: "ilya" }, isIssue), null);
    assert.deepEqual(keptForms(next, "teacherStudents", "issue").map(({ id, value }) => [id, value]), [["polina", form]]);
  });

  it("what an older build has written in another shape is not read", () => {
    const client = new QueryClient();
    writeKeptForm(client, ISSUE, { numbers: "n1" });
    assert.equal(readKeptForm(client, ISSUE, isIssue), null);
  });

  it("a change made before the disk is read wins over it; a form sent before that stays sent", () => {
    const client = new QueryClient();
    client.setQueryData(["teacherStudents", "keptForm.issue", "polina"], form, { updatedAt: 1_000 });
    client.setQueryData(["teacherStudents", "keptForm.issue", "ilya"], form, { updatedAt: 1_000 });
    const disk = written(client);
    const next = new QueryClient();
    writeKeptForm(next, ISSUE, { ...form, note: "к пятнице" });
    writeKeptForm(next, { ...ISSUE, id: "ilya" }, null);
    hydrate(next, disk);
    assert.equal(readKeptForm(next, ISSUE, isIssue)?.note, "к пятнице");
    assert.equal(readKeptForm(next, { ...ISSUE, id: "ilya" }, isIssue), null);
    assert.equal(keptForms(next, "teacherStudents", "issue").length, 1);
  });

  it("«Освободить память» leaves it, a sign-out takes it", () => {
    const client = new QueryClient();
    client.setQueryData(["teacherStudents", "getStudentOverview", "polina"], {});
    writeKeptForm(client, ISSUE, form);
    clearServerAnswers(client);
    assert.deepEqual([client.getQueryCache().getAll().length, readKeptForm(client, ISSUE, isIssue)], [1, form]);
    client.clear();
    assert.equal(readKeptForm(client, ISSUE, isIssue), null);
  });

  it("a form of the developer stays in memory: nothing of his goes to the disk", () => {
    const client = new QueryClient();
    writeKeptForm(client, { member: "developer", name: "broadcast" }, { text: "Завтра занятий нет" });
    assert.equal(written(client).queries.length, 0);
  });
});
