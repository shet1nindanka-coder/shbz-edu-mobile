/**
 * Who has said what about the AI (docs/spec/100-sync-contract.md §9): every row of the table of §4.1 but 11 and 12, one pupil each, and who of
 * the staff has accepted the rules of the platform. Every row carries the version of today, whatever its day: the demo has only one text.
 *
 * `"all"` is the dataset of the tests of everything that is older than the consents: a parent has allowed the AI for everybody (100 R34).
 */
import type { ConsentAnswer, ConsentGivenBy, IsoDateTime, SchoolOffReason } from "@/api/types";
import { CONSENT_TOKEN_ALPHABET, CONSENT_TOKEN_LENGTH } from "@/domain/consent";
import { DAY_MS, HOUR_MS } from "@/domain/moscow-time";
import { CONSENT_VERSION } from "@/lib/legal/documents/consent";
import { TERMS_VERSION } from "@/lib/legal/documents/terms";

import type { FixtureBuilder } from "./builder";
import { USER, userKey } from "./ids";
import { parentNameFor } from "./parent-names";

export type ConsentFixtures = "fixtures" | "all";

type AnswerSpec = {
  studentId: string;
  by: ConsentGivenBy;
  ai: boolean;
  at: IsoDateTime;
  withdrawal?: boolean;
  studentDevice?: boolean;
  /** Of the school: who, and why. */
  school?: { name: string; reason: SchoolOffReason };
  ended?: { at: IsoDateTime; reason: NonNullable<ConsentAnswer["endedReason"]>; byName: string };
};

/** The minute of `les_live_igor` at which Софья's parent switched the AI off; it began 40 minutes before the seed (lessons.ts). */
const SOFIA_OFF_AT = -28 * 60_000;

/** The same token at every seed: letters of a small generator over the id, nothing to guess a real one by. */
function fixtureToken(studentId: string): string {
  let state = 7;
  for (const char of studentId) state = (state * 31 + char.charCodeAt(0)) % 2_147_483_647;
  return Array.from({ length: CONSENT_TOKEN_LENGTH }, () => {
    state = (state * 48_271) % 2_147_483_647;
    return CONSENT_TOKEN_ALPHABET[state % CONSENT_TOKEN_ALPHABET.length];
  }).join("");
}

export function addConsents(b: FixtureBuilder, consents: ConsentFixtures = "fixtures"): void {
  const nameOf = (userId: string) => b.tables.users.find((row) => row.id === userId)!.name;

  // The staff accepted the rules on the day they were created; Светлана is new and has not (`auth.terms`).
  for (const user of b.tables.users.filter((row) => row.role !== "STUDENT" && row.id !== USER.svetlana)) {
    b.add("legalAcceptances", {
      id: `lac_${userKey(user.id)}`,
      userId: user.id,
      userName: user.name,
      userLogin: user.email,
      document: "terms",
      version: TERMS_VERSION,
      acceptedAt: user.createdAt,
      userGoneAt: null,
    });
  }

  const students = b.tables.users.filter((row) => row.role === "STUDENT");
  const sent = new Map<string, { at: IsoDateTime; byName: string; remindedAt?: IsoDateTime }>();
  const answers: AnswerSpec[] = [];
  const parent = (studentId: string, day: number, ai: boolean, rest: Partial<AnswerSpec> = {}) => {
    const at = b.at(day, 20, 10);
    answers.push({ studentId, by: "parent", ai, at, ...rest });
    // His link was sent the day before; a newer mark below replaces this one.
    sent.set(studentId, { at: b.at(day - 1, 17), byName: "Анна Петрова" });
  };
  const own = (studentId: string, day: number, ai: boolean, rest: Partial<AnswerSpec> = {}) =>
    answers.push({ studentId, by: "student", ai, at: b.at(day, 16, 30), ...rest });

  if (consents === "all") {
    for (const { id } of students) parent(id, -70, true);
  } else {
    // 4 — on by the parent; a «no» stands before it: cancelling the «yes» would bring it back, and erase.
    parent(USER.ilya, -70, false, { ended: { at: b.at(-60, 20, 10), reason: "replaced", byName: parentNameFor({ id: USER.ilya, name: "" }) } });
    parent(USER.ilya, -60, true);
    // 2 — on by himself, the parent keeps silent for five days: «Напомнить».
    own(USER.maria, -40, true);
    sent.set(USER.maria, { at: b.at(-5, 17), byName: "Анна Петрова" });
    // 5 — both allowed; the parent on the pupil's own phone.
    own(USER.artem, -34, true);
    parent(USER.artem, -6, true, { studentDevice: true });
    parent(USER.polina, -50, true);
    // 1 — nobody has said anything: he alone is asked as he comes in (101 R20).
    sent.set(USER.kirill, { at: b.at(-1, 17), byName: "Игорь Соколов" });
    own(USER.dasha, -4, true);
    sent.set(USER.dasha, { at: b.at(-1, 18), byName: "Анна Петрова" });
    // 7 — off by the parent in the middle of the running lesson: what Софья hands in after that waits for Игорь.
    parent(USER.sofia, -39, true, { ended: { at: b.rel(SOFIA_OFF_AT), reason: "replaced", byName: parentNameFor({ id: USER.sofia, name: "" }) } });
    answers.push({ studentId: USER.sofia, by: "parent", ai: false, at: b.rel(SOFIA_OFF_AT) });
    // 6 — off by himself an hour ago against a parent who allows it: what the AI wrote is still there.
    own(USER.sasha, -50, true, { ended: { at: b.rel(-HOUR_MS), reason: "replaced", byName: nameOf(USER.sasha) } });
    answers.push({ studentId: USER.sasha, by: "student", ai: false, at: b.rel(-HOUR_MS) });
    parent(USER.sasha, -18, true);
    // 10 and 9 — off by the school: he is not 14 yet; a parent has asked.
    answers.push({ studentId: USER.orphan, by: "school", ai: false, at: b.at(-3, 14), school: { name: "Игорь Соколов", reason: "under-age" } });
    own(USER.zakhar, -60, true);
    answers.push({ studentId: USER.zakhar, by: "school", ai: false, at: b.at(-25, 14), school: { name: "Анна Петрова", reason: "parent-asked" } });
    // 8 — the parent has withdrawn the whole consent.
    parent(USER.egor, -35, true, { ended: { at: b.at(-10, 20, 10), reason: "withdrawn", byName: parentNameFor({ id: USER.egor, name: "" }) } });
    parent(USER.egor, -10, false, { withdrawal: true });
    sent.set(USER.egor, { at: b.at(-36, 17), byName: "Анна Петрова" });
    // 3 — off by himself; his homework is not begun yet.
    own(USER.nikita, -8, false);
    sent.set(USER.nikita, { at: b.at(-4, 17), byName: "Анна Петрова", remindedAt: b.at(-1, 17) });
    // A teacher who has left sent it: the name says nothing about «отправил» / «отправила».
    sent.set(USER.vera, { at: b.at(-2, 17), byName: "Саша Ли" });
    // The newcomers have been in once, and who has been in has answered: both allowed it, Вера the day after she was created, Тимур today.
    own(USER.vera, -2, true);
    const timurSince = b.tables.users.find((row) => row.id === USER.timur)!.createdAt;
    answers.push({ studentId: USER.timur, by: "student", ai: true, at: [b.rel(-HOUR_MS), timurSince].sort().at(-1)! });
    // The parent's answer was cancelled: his link is a new one, nobody has sent it yet.
    own(USER.egor2, -9, true);
    parent(USER.egor2, -5, true, { ended: { at: b.at(-4, 12), reason: "cancelled", byName: "Анна Петрова" } });
  }

  const counts = new Map<string, number>();
  for (const answer of answers) {
    const student = students.find((row) => row.id === answer.studentId)!;
    const key = userKey(student.id);
    const index = (counts.get(key) ?? 0) + 1;
    counts.set(key, index);
    b.add("consentAnswers", {
      id: `cns_${key}_${index}`,
      studentId: student.id,
      studentName: student.name,
      studentLogin: student.email,
      givenBy: answer.by,
      signerName: answer.by === "parent" ? parentNameFor(student) : answer.by === "school" ? answer.school!.name : student.name,
      aiAllowed: answer.ai,
      withdrawal: answer.withdrawal ?? false,
      reason: answer.school?.reason ?? null,
      version: CONSENT_VERSION,
      studentDevice: answer.studentDevice ?? false,
      createdAt: answer.at,
      linkSentAt: answer.by === "parent" ? new Date(Date.parse(answer.at) - DAY_MS).toISOString() : null,
      linkSentByName: answer.by === "parent" ? "Анна Петрова" : null,
      endedAt: answer.ended?.at ?? null,
      endedReason: answer.ended?.reason ?? null,
      endedByName: answer.ended?.byName ?? null,
    });
  }

  if (consents === "fixtures") sent.delete(USER.egor2);
  for (const student of students) {
    const mark = sent.get(student.id);
    b.add("consentLinks", {
      id: student.id,
      studentId: student.id,
      parentToken: fixtureToken(student.id),
      sentAt: mark?.at ?? null,
      sentByName: mark?.byName ?? null,
      remindedAt: mark?.remindedAt ?? null,
      createdAt: student.createdAt,
    });
  }
}
