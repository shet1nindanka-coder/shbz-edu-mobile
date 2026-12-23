// Ported 1:1 from the site (lib/exam-kind.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/** Экзамены на странице «Общая инфа» ученика; открытый — в адресе (?exam=oge), по умолчанию ЕГЭ. */
export type ExamKind = "ege" | "oge";

export function parseExamKind(raw: string | string[] | undefined): ExamKind {
  return raw === "oge" ? "oge" : "ege";
}
