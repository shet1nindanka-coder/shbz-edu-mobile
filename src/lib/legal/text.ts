import { DEFAULT_LOCALE, intlLocaleOf, type Locale } from "@/lib/i18n/locale";

/* Мелкие помощники для текстов документов: числа с русским словом в нужной форме и дата редакции. */

type Forms = [one: string, few: string, many: string];

function pluralRu(n: number, forms: Forms) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;

  if (abs > 10 && abs < 20) {
    return forms[2];
  }

  if (last === 1) {
    return forms[0];
  }

  return last >= 2 && last <= 4 ? forms[1] : forms[2];
}

/** «1 день», «3 дня», «365 дней»; genitive — после «до»: «до 1 дня», «до 3 дней», «до 90 дней». */
export function daysRu(n: number, form: "nominative" | "genitive" = "nominative") {
  return `${n} ${pluralRu(n, form === "genitive" ? ["дня", "дней", "дней"] : ["день", "дня", "дней"])}`;
}

/** «1 час», «2 часа» — и после «через»: «через 1 час». */
export function hoursRu(n: number) {
  return `${n} ${pluralRu(n, ["час", "часа", "часов"])}`;
}

/** «1 год», «3 года», «5 лет». */
export function yearsRu(n: number) {
  return `${n} ${pluralRu(n, ["год", "года", "лет"])}`;
}

/** Дата редакции словами: «28 декабря 2026 г.», в английском интерфейсе — «28 December 2026». */
export function versionDate(version: string, locale: Locale = DEFAULT_LOCALE) {
  return new Intl.DateTimeFormat(intlLocaleOf(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${version}T00:00:00Z`));
}
