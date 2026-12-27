import { format } from "@/lib/i18n";

/*
 * Оператор персональных данных — юридическое лицо, от имени которого работает платформа.
 * Реквизиты стоят во всех документах (lib/legal/documents), поэтому собраны в одном месте.
 *
 * Название, почта и телефон взяты с сайта школы (шбз.рф, «Контакты», 24.12.2026).
 * null — владелец ещё не сообщил: на сайте такого реквизита просто нет, пометок вместо него не ставим. Владелец выпустил
 * документы, не дожидаясь реквизитов (27.12.2026); о недостающих разработчику напоминает сигнал при запуске сайта
 * (reportLegalReadiness). Вписали — новая дата редакции у всех четырёх документов.
 */

export type Operator = {
  /** Полное наименование по ЕГРЮЛ. */
  fullName: string;
  /** Краткое наименование. */
  shortName: string;
  inn: string | null;
  ogrn: string | null;
  /** Адрес в пределах места нахождения по ЕГРЮЛ — на него идут письменные обращения. */
  legalAddress: string | null;
  /**
   * Почта для обращений: персональные данные, отзыв согласия, жалобы, заявления правообладателей. Документы
   * обещают на неё сроки (24 часа, 7 и 10 рабочих дней), поэтому ящик должен кто-то читать каждый день.
   * null — обращения идут на общую почту школы.
   */
  privacyEmail: string | null;
  /** Общая почта и телефон школы. */
  email: string;
  phone: string;
  /** Адрес платформы и сайта школы. */
  platformUrl: string;
  schoolSiteUrl: string;
  /**
   * Лицензия на образовательную деятельность одной строкой: номер, дата, кто выдал. null — строки на странице
   * документов нет. Есть ли лицензия, говорит владелец; в недостающие реквизиты поле не входит.
   */
  educationLicense: string | null;
};

export const OPERATOR: Operator = {
  fullName: "Общество с ограниченной ответственностью «Инновации в образовании»",
  shortName: "ООО «Инновации в образовании»",
  inn: null,
  ogrn: null,
  legalAddress: null,
  privacyEmail: null,
  email: "admin@shbz.ru",
  phone: "+7 905 252-47-60",
  platformUrl: "https://shbz-edu.ru",
  schoolSiteUrl: "https://шбз.рф",
  educationLicense: null
};

/** Чего в реквизитах не хватает — имена полей. */
export function missingOperatorFields(operator: Operator = OPERATOR): Array<keyof Operator> {
  return (["inn", "ogrn", "legalAddress", "privacyEmail"] as const).filter((field) => !operator[field]);
}

export function isOperatorComplete(operator: Operator = OPERATOR) {
  return missingOperatorFields(operator).length === 0;
}

/** Наименование с реквизитами — одной и той же строкой во всех документах. */
export function operatorLine({ fullName, inn, ogrn, legalAddress }: Operator) {
  return [fullName, inn && `ИНН ${inn}`, ogrn && `ОГРН ${ogrn}`, legalAddress && `адрес: ${legalAddress}`].filter(Boolean).join(", ");
}

/** Почта для обращений — тоже одинаковая везде. */
export function requestsEmail(operator: Operator) {
  return operator.privacyEmail ?? operator.email;
}

/**
 * Школа в самой фразе согласия: «ООО «…», ИНН 123,» — или одно название, пока ИНН не вписан.
 * withInn — слова словаря (consent.form.operatorWithInn).
 */
export function operatorInPledge(withInn: string, { shortName, inn }: Pick<Operator, "shortName" | "inn"> = OPERATOR) {
  return inn ? format(withInn, { operator: shortName, inn }) : shortName;
}
