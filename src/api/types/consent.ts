/**
 * Consent to the AI: who may allow it for a pupil and what a teacher sees and does about it (100-sync-contract.md §4, §6, §7;
 * 100-sync-consent.md §0, §3.2). Member `consent` — memory only: names of parents, and the personal link, which is the right to answer for
 * a parent.
 *
 * Three sides answer — the pupil from 14 on, his parent by a personal link (a web page, never a screen of the app), the school —, each has at
 * most one open answer. The AI works when the pupil or the parent has allowed it and nobody is against. Rules: `@/domain/consent`.
 */
import type { AiMode, ConsentGivenBy, ParentState, SchoolOffReason, StudentConsentState } from "@/domain/consent";
import type { ConsentActions } from "@/domain/consent-text";

import type { IsoDateTime } from "./primitives";
import type { StudentListScope, StudentScopeCounts } from "./teacher-students";

/** Who has answered · why the school has switched the AI off · the parent's answer · what a teacher can do about it. */
export type { ConsentGivenBy, ParentState, SchoolOffReason } from "@/domain/consent";
export type { ConsentActions } from "@/domain/consent-text";

/** `GET /student/ai-consent`. Of the answers alone, without the switches of the panel. Never a name of a parent or of a teacher. */
export type StudentAiConsent = {
  mode: AiMode;
  /** Nobody but himself is against: he may turn it on and off. */
  canChange: boolean;
  /** Key of `dict.consent.settings`; `{date}` in it is `decidedAt`. */
  state: StudentConsentState;
  /** null with `ask`. */
  decidedAt: IsoDateTime | null;
  /**
   * He is to be asked as he comes in (101 R18): nobody has answered yet (`mode` is "ask") AND the AI checks homework in this school. The one field here that
   * knows the switches of the panel; the window at the entry reads it and nothing else. Not in `/me`.
   */
  asksAtEntry: boolean;
};

/** An answer that is open now. Staff only. */
export type ConsentAnswerView = {
  id: string;
  givenBy: ConsentGivenBy;
  /** The parent as he has written himself, the pupil's name of the account, the teacher's name. */
  signerName: string;
  aiAllowed: boolean;
  /** The parent has withdrawn the whole consent, not chosen «без нейросети». */
  withdrawal: boolean;
  /** Only of the school. */
  reason: SchoolOffReason | null;
  /** The version of the text he was shown (100 R7). */
  version: string;
  /** Answered by the parent's link in a browser the pupil has signed in in. */
  studentDevice: boolean;
  createdAt: IsoDateTime;
};

export type StudentConsentRow = {
  id: string;
  name: string;
  /** Only of a namesake. */
  login: string | null;
  ai: AiMode;
  parent: ParentState;
  /** The open ones, at most three. */
  answers: ConsentAnswerView[];
  /** Who sent the link and when; never the link itself. null — there is none yet. */
  link: { sentAt: IsoDateTime | null; sentByName: string | null; remindedAt: IsoDateTime | null } | null;
  /** [MOBILE] The parent has answered once, and that answer is over: «ему ещё не писали» would be untrue of a link that was made anew. */
  answeredBefore?: boolean;
};

/** `GET /teacher/students/{studentId}/consent`. */
export type StudentConsentView = StudentConsentRow & {
  /** Computed on the server: it needs the history. `schoolOff.id` / `parentAnswerId` go to `cancelConsentAnswer`. */
  actions: ConsentActions;
  /** The parent's personal link, for `parentMessage`. In memory only: never logged, never on the disk, never in a title. */
  parentLink: string;
};

/**
 * Query of `GET /teacher/consents`; as in «Звонки», without sorts. [MOBILE] `ai: "off"` — only the pupils who work without the AI, whoever is against:
 * the teacher checks their solutions himself, and there was no list of them (test people, round 9).
 */
export type ConsentListQuery = { scope?: StudentListScope; q?: string; show?: number; ai?: "off" };

/** Sorted by `sortConsentRows`: remind → not sent → waiting → answered; the longest wait first, the newest answer first, not sent by name. */
export type StudentConsentsPage = {
  /** The resolved scope. "favorites" = the viewer's favourites and the pupils of his lessons of the coming week. */
  scope: StudentListScope;
  /** [MOBILE] `aiOff` — the pupils of the scope who work without the AI; neither the search nor the filter changes it. */
  counts: StudentScopeCounts & { aiOff: number };
  /** The normalised query ("" = none). */
  query: string;
  /** Pupils of the selection, and those of them whose parent has answered — «Родители ответили: 5 из 9». */
  total: number;
  answered: number;
  /** ≤ show. */
  students: StudentConsentRow[];
  nextShow: number | null;
};
