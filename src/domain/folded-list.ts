// Ported 1:1 from the site (lib/folded-list.ts). Re-port instead of hand-editing; anything the app changes on purpose
// is marked [MOBILE]: the query is built by hand, as everywhere in the domain (the URLSearchParams of React Native is
// not a full one), and `nextFoldedShow` is the same rule for a screen that keeps the portions in its state.

// Список из двух частей: основная видна сразу, вторая спрятана под кнопкой («Прошедшие занятия (N)», «Выданные
// (N)»), пока её параметра нет в адресе. Обе показывают по FOLDED_LIST_STEP строк, остальное — «Показать ещё».
// Чистые правила; тесты — tests/lesson-list.test.ts и tests/homework-plan-list.test.ts.

type RawParams = Record<string, string | string[] | undefined>;

export const FOLDED_LIST_STEP = 30;
export const FOLDED_LIST_MAX = 300;

function parseShow(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);

  return Number.isFinite(parsed) ? Math.min(FOLDED_LIST_MAX, Math.max(FOLDED_LIST_STEP, Math.floor(parsed))) : FOLDED_LIST_STEP;
}

export function foldedListRules<Main extends string, Folded extends string>(mainKey: Main, foldedKey: Folded) {
  type Section = Main | Folded;
  /** Сколько строк показать; 0 у второй части — свёрнута. */
  type Show = Record<Section, number>;

  const makeShow = (main: number, folded: number) => ({ [mainKey]: main, [foldedKey]: folded }) as Show;

  function href(basePath: string, show: Show) {
    // [MOBILE] built by hand; both values are plain numbers.
    const search: string[] = [];

    if (show[mainKey] > FOLDED_LIST_STEP) {
      search.push(`${mainKey}=${show[mainKey]}`);
    }

    if (show[foldedKey] > 0) {
      search.push(`${foldedKey}=${show[foldedKey]}`);
    }

    return search.length > 0 ? `${basePath}?${search.join("&")}` : basePath;
  }

  return {
    parse: (params: RawParams): Show =>
      makeShow(parseShow(params[mainKey]), params[foldedKey] === undefined ? 0 : parseShow(params[foldedKey])),

    /** Адрес кнопки: раскрывает первую порцию спрятанной части или сворачивает её. */
    toggleHref: (basePath: string, show: Show): string =>
      href(basePath, makeShow(show[mainKey], show[foldedKey] > 0 ? 0 : FOLDED_LIST_STEP)),

    /** Адрес следующей порции; null — показывать больше нечего. */
    nextHref: (basePath: string, show: Show, section: Section, total: number): string | null => {
      const next = nextFoldedShow(show[section], total); // [MOBILE] the condition itself is `nextFoldedShow`

      return next === null ? null : href(basePath, { ...show, [section]: next });
    }
  };
}

/**
 * [MOBILE] How many rows the next press of «Показать ещё» shows in a section that shows `show` of `total`; null — nothing
 * more to show. The rule of `nextHref` for screens that keep the portions in their state instead of the address.
 */
export function nextFoldedShow(show: number, total: number): number | null {
  return show >= total || show >= FOLDED_LIST_MAX ? null : Math.min(FOLDED_LIST_MAX, show + FOLDED_LIST_STEP);
}
