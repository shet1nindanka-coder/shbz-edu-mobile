// Ported 1:1 from the site (lib/homework-plan-list.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { foldedListRules } from "./folded-list";

/** Список черновиков ДЗ: ещё не выданные — порциями (?drafts=60), выданные спрятаны под кнопкой (?issued=30). */
export const homeworkPlanList = foldedListRules("drafts", "issued");
