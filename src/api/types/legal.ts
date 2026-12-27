/**
 * Legal documents and the acceptance of the platform's rules (100-sync-contract.md §7.3, §8).
 *
 * The documents are data; their types, their words and the operator are the site's, copied verbatim into `src/lib/legal` by
 * `scripts/sync-site-i18n.mjs`. `getLegalDocuments` sends them as they are today: the policy depends on the settings of the panel, and an
 * old app must not show an old one. The full text of the consent inside the pupil's window is the bundle's (100 R8).
 */
import type { Operator } from "@/lib/legal/operator";
import type { LegalDocument } from "@/lib/legal/types";

import type { IsoDateTime } from "./primitives";

export type { Operator } from "@/lib/legal/operator";
export type { LegalBlock, LegalCard, LegalDocument, LegalDocumentSlug, LegalSection } from "@/lib/legal/types";

/**
 * A teacher and a developer accept the rules once; until then every method but the open ones answers `403 legalRequired`, and the app shows
 * `auth.terms` instead of the role's tree. A STUDENT accepts nothing: `{ gate: "ok", termsAcceptedAt: null }`.
 */
export type LegalStatus = { gate: "ok" | "accept"; termsAcceptedAt: IsoDateTime | null };

/** `GET /legal`, no session. In the order of the list: privacy, consent, terms, recommendations. */
export type LegalDocumentsResponse = { documents: LegalDocument[]; operator: Operator };
