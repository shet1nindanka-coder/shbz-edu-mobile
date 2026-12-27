/**
 * The rules of the platform a teacher and a developer accept once, and the legal documents as the server shows them (100 §8, the site's
 * `lib/legal/acceptance-data.ts` and `facts-data.ts`). Pure rule: `@/domain/legal-acceptance`. A pupil accepts nothing.
 *
 * `auth.require…` asks `legalStatusOf` before anything else; the open methods pass `{ legal: false }`.
 */
import type { LegalDocumentsResponse, LegalStatus, SiteSettings } from "@/api/types";
import { TERMS_REQUIRED_SINCE, consentProofCutoff, legalGate } from "@/domain/legal-acceptance";
import { SESSION_TTL_DAYS } from "@/domain/session-lifetime";
import { legalDocuments } from "@/lib/legal";
import { TERMS_VERSION } from "@/lib/legal/documents/terms";
import { DEFAULT_LEGAL_FACTS, isNamedVendorModel } from "@/lib/legal/facts";
import { OPERATOR } from "@/lib/legal/operator";

import type { MockUser } from "../store/schema";
import type { MockStore } from "../store/store";
import type { MockCore } from "./core";

/** May he in, and when he accepted the rules (`LoginResponse.legal`, `MeResponse.legal`). */
export function legalStatusOf(store: MockStore, user: Pick<MockUser, "id" | "role">): LegalStatus {
  if (user.role === "STUDENT") return { gate: "ok", termsAcceptedAt: null };
  const rows = store.legalAcceptances.by("userId", user.id);
  const accepted = rows
    .filter((row) => row.document === "terms" && row.version >= TERMS_REQUIRED_SINCE)
    .sort((left, right) => right.acceptedAt.localeCompare(left.acceptedAt))[0];
  return { gate: legalGate(user.role, rows).status, termsAcceptedAt: accepted?.acceptedAt ?? null };
}

/** Every AI model of the settings is of the vendor the policy and the consent name (`reportAiVendorMismatch`, 100 R25). */
export function aiVendorMatches(settings: Pick<SiteSettings, "aiModel" | "aiCheckModel" | "aiShortlistModel">): boolean {
  return [settings.aiModel, settings.aiCheckModel, settings.aiShortlistModel].every(isNamedVendorModel);
}

export interface MockLegal {
  status(user: Pick<MockUser, "id" | "role">): LegalStatus;
  /** Writes down that he has accepted the rules as they are now; a repeat writes nothing. */
  accept(user: MockUser): LegalStatus;
  /** The four documents by the settings of now, and the operator. */
  documents(): LegalDocumentsResponse;
  /** Demo data: «Forget the rules this teacher has accepted». */
  forget(userId: string): void;
  /** The nightly sweep: a record whose account is gone is kept three years more. */
  sweep(now: number): void;
}

export function createLegal(core: MockCore): MockLegal {
  const { store } = core;

  return {
    status: (user) => legalStatusOf(store, user),
    accept(user) {
      const repeated = store.legalAcceptances.by("userId", user.id).some((row) => row.document === "terms" && row.version === TERMS_VERSION);
      if (!repeated && user.role !== "STUDENT") {
        store.legalAcceptances.insert({
          id: store.nextId("lac"),
          userId: user.id,
          userName: user.name,
          userLogin: user.email,
          document: "terms",
          version: TERMS_VERSION,
          acceptedAt: core.nowIso(),
          userGoneAt: null,
        });
      }
      return legalStatusOf(store, user);
    },
    documents() {
      const { photoRetentionDays, completedChecksKept } = store.settings;
      const facts = { ...DEFAULT_LEGAL_FACTS, photoRetentionDays, completedChecksKept, sessionDays: SESSION_TTL_DAYS, aiVendorMatches: aiVendorMatches(store.settings) };
      return { documents: legalDocuments(facts), operator: OPERATOR };
    },
    forget(userId) {
      store.legalAcceptances.deleteWhere((row) => row.userId === userId);
    },
    sweep(now) {
      const cutoff = consentProofCutoff(new Date(now)).toISOString();
      const goneAt = new Date(now).toISOString();
      for (const row of store.legalAcceptances.filter((entry) => entry.userId === null && entry.userGoneAt === null)) {
        store.legalAcceptances.update(row.id, { userGoneAt: goneAt });
      }
      store.legalAcceptances.deleteWhere((row) => row.userGoneAt !== null && row.userGoneAt <= cutoff);
    },
  };
}
