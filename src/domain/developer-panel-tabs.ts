// Ported 1:1 from the site (lib/developer-panel-tabs.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Вкладки панели разработчика — общий список для клиентского таббара самой
 * панели и серверного таббара её страниц-вкладок. Журнал и статистика живут на
 * своих URL (/teacher/panel/journal, /teacher/panel/statistics): у журнала
 * фильтры и пагинация в адресе, у статистики — режим и выбранный ученик, а её
 * тяжёлые запросы не должны выполняться при открытии самой панели. Визуально обе
 * остаются вкладками той же панели.
 */

import type { Dictionary } from "@/lib/i18n";

export type DeveloperPanelTab = "status" | "actions" | "broadcast" | "settings";

export const DEVELOPER_PANEL_TAB_KEYS: DeveloperPanelTab[] = ["status", "actions", "broadcast", "settings"];

/** Вкладки с подписями на языке интерфейса (`labels` — dict.planner.devPanel.tabs). */
export function developerPanelTabs(
  labels: Dictionary["planner"]["devPanel"]["tabs"]
): { key: DeveloperPanelTab; label: string }[] {
  return DEVELOPER_PANEL_TAB_KEYS.map((key) => ({ key, label: labels[key] }));
}

export function parseDeveloperPanelTab(raw: string | undefined): DeveloperPanelTab {
  return DEVELOPER_PANEL_TAB_KEYS.some((key) => key === raw) ? (raw as DeveloperPanelTab) : "status";
}

/** Вкладки панели, у которых своя страница. Порядок — порядок в таббаре после обычных вкладок. */
export type DeveloperPanelPage = "journal" | "statistics";

export const DEVELOPER_PANEL_PAGES: { key: DeveloperPanelPage; href: string }[] = [
  { key: "journal", href: "/developer/panel/journal" },
  { key: "statistics", href: "/developer/panel/statistics" },
];

/** Страницы-вкладки с подписями (`labels` — dict.planner.devPanel.pages). */
export function developerPanelPages(
  labels: Dictionary["planner"]["devPanel"]["pages"]
): { key: DeveloperPanelPage; href: string; label: string }[] {
  return DEVELOPER_PANEL_PAGES.map((page) => ({ ...page, label: labels[page.key] }));
}
