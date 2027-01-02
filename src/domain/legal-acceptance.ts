// Ported 1:1 from the site (lib/legal/acceptance.ts) — only this header differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE]. Reading and writing the rows: `ctx.legal` of the mock.
/*
 * Принятие правил платформы учителем и разработчиком. Чистые правила; запись и чтение базы —
 * lib/legal/acceptance-data.ts.
 *
 * Учитель и разработчик один раз принимают правила пользования: в них обязательство не разглашать данные учеников
 * (п. 6 ч. 1 ст. 18.1 152-ФЗ — ознакомление с правилами работы с данными). Без этого кабинет и запросы закрыты.
 * Ученик правил не принимает и входит всегда. При входе спрашиваем его только о нейросети, и обе кнопки пускают дальше
 * (lib/legal/consent.ts).
 */

/**
 * С какой редакции правил принятие засчитывается. Правка слов дату не трогает — повторно правила никто не принимает.
 * Сдвигать, только когда у учителя появилась новая обязанность, о которой он обязан узнать.
 */
export const TERMS_REQUIRED_SINCE = "2026-12-25";

export type AcceptanceRole = "STUDENT" | "TEACHER" | "DEVELOPER";

export type AcceptanceRow = { document: string; version: string };

export type LegalGate = { status: "ok" } | { status: "accept" };

export function legalGate(role: AcceptanceRole, rows: AcceptanceRow[]): LegalGate {
  const accepted =
    role === "STUDENT" || rows.some((row) => row.document === "terms" && row.version >= TERMS_REQUIRED_SINCE);

  return { status: accepted ? "ok" : "accept" };
}

/**
 * Сколько лет хранятся записи о согласиях и принятии правил: ответ о согласии — после его окончания, принятие
 * правил — после удаления аккаунта. Срок исковой давности.
 */
export const CONSENT_PROOF_YEARS = 3;

/** Записи, закончившиеся раньше этой даты, пора удалять. */
export function consentProofCutoff(now = new Date()) {
  const cutoff = new Date(now);

  cutoff.setFullYear(cutoff.getFullYear() - CONSENT_PROOF_YEARS);

  return cutoff;
}
