// Ported 1:1 from the site (lib/developer-panel-tabs.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Вкладки и страницы панели разработчика. Вкладки (статус, действия, рассылка, настройки) —
 * сегмент внутри «Панели». Журнал и статистика — отдельные страницы на своих URL
 * (/teacher/panel/journal, /teacher/panel/statistics): у журнала фильтры и пагинация в адресе,
 * у статистики — режим и выбранный ученик, а её тяжёлые запросы не должны выполняться при
 * открытии самой панели. Между «Панелью», журналом и статистикой переключает заголовок.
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

/**
 * Страницы панели — заголовки-переключатели «Панель · Журнал · Статистика»
 * (components/developer-panel-header.tsx). Порядок — порядок заголовков.
 */
export type DeveloperPanelPage = "panel" | "journal" | "statistics";

export const DEVELOPER_PANEL_PAGES: { key: DeveloperPanelPage; href: string }[] = [
  { key: "panel", href: "/developer/panel" },
  { key: "journal", href: "/developer/panel/journal" },
  { key: "statistics", href: "/developer/panel/statistics" },
];

/** Страницы панели с подписями (`labels` — dict.planner.devPanel.pages). */
export function developerPanelPages(
  labels: Dictionary["planner"]["devPanel"]["pages"]
): { key: DeveloperPanelPage; href: string; label: string }[] {
  return DEVELOPER_PANEL_PAGES.map((page) => ({ ...page, label: labels[page.key] }));
}
