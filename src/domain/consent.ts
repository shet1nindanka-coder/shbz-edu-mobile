// Ported 1:1 from the site (lib/legal/consent.ts). Re-port instead of hand-editing; anything the app changes on purpose is marked [MOBILE]:
// - not ported: what only the parent's web page needs — `parseSignerName`, `hideConsentToken` (a parent has no app, 100 §15);
// - added: `studentAiConsentOf` (what the pupil's settings show, as fields instead of a ready sentence), `lastRefusedAt`.
// The one home of `AiMode`, `ConsentGivenBy`, `SchoolOffReason`, `ParentState` in the app: `src/api/types` re-exports them.
// Who reads the rows: the mock's `ctx.ai` / `ctx.consent` (`src/mock/rules/consent.ts`), nobody else.
/*
 * Согласие на обработку данных ученика — чистые правила; база — lib/legal/consent-data.ts, тесты — tests/consent.test.ts.
 *
 * Учёба открыта всем всегда, нейросеть — с первого дня: ждать родителя нельзя, она главное на сайте (решение владельца
 * 27.12.2026). Без согласия её вызывать нельзя: решения уходят в США (ч. 3 ст. 6 и ст. 12 152-ФЗ), и ни «не хранят», ни «не
 * обучаются» его не заменяют. Поэтому разрешает сам ученик с 14 лет — одним нажатием, когда впервые отдаёт ей решение; так
 * может по разъяснениям Роскомнадзора (qa/legal/2026-12-26/zashchita-1.md, В3). Подбор заданий идёт и без согласия: сведений об
 * ученике в запросе тогда нет (lib/planner-student.ts).
 *
 * Сторон три: ученик, родитель по личной ссылке /s/[token] и школа. У каждой не больше одного открытого ответа. Нейросеть
 * работает, когда её разрешил ученик или родитель и никто не против. Отзыв — тоже открытый ответ «против» (withdrawal).
 */

/** Кто ответил: сам ученик, родитель или опекун, школа — учитель выключил нейросеть этому ученику. */
export type ConsentGivenBy = "student" | "parent" | "school";
export type ConsentEndReason = "replaced" | "withdrawn" | "cancelled" | "account-deleted";
/** Почему нейросеть выключила школа: родитель попросил учителя или ученику ещё нет 14. */
export type SchoolOffReason = "parent-asked" | "under-age";

/**
 * С какой редакции согласия разрешения действуют. Правка слов, реквизитов и порядка разделов эту дату не трогает: ответ
 * действует в границах, на которые согласились. Сдвигать её — только когда появились новая цель, новые данные, получатель,
 * страна или больший срок хранения: тогда всех надо спросить заново.
 */
export const CONSENT_VALID_SINCE = "2026-12-25";

export type ConsentAnswerRow = {
  id: string;
  givenBy: string;
  /** Родитель — как написал, ученик — имя из аккаунта, школа — имя учителя. */
  signerName: string;
  aiAllowed: boolean;
  /** Родитель отозвал согласие целиком, а не выбрал «без нейросети». */
  withdrawal: boolean;
  /** SchoolOffReason; у ученика и родителя пусто. */
  reason: string | null;
  version: string;
  /** По ссылке родителя отвечали в браузере, где входил ученик. */
  studentDevice: boolean;
  createdAt: Date;
  endedAt: Date | null;
  endedReason: string | null;
};

export type ConsentLinkRow = { sentAt: Date | null; sentByName: string | null; remindedAt: Date | null };

type AnswerKey = Pick<ConsentAnswerRow, "aiAllowed" | "createdAt" | "endedAt" | "givenBy" | "version">;

/** Ответ в силе: не закрыт, а разрешение — ещё и не старше редакции, с которой они действуют. Отказ не устаревает. */
export function isOpenAnswer(answer: Pick<AnswerKey, "aiAllowed" | "endedAt" | "version">, validSince = CONSENT_VALID_SINCE) {
  return answer.endedAt === null && (!answer.aiAllowed || answer.version >= validSince);
}

/** Ответ этой стороны, который сейчас в силе. */
export function openAnswer<T extends AnswerKey>(
  rows: readonly T[],
  givenBy: ConsentGivenBy,
  validSince = CONSENT_VALID_SINCE
): T | null {
  return rows.find((row) => row.givenBy === givenBy && isOpenAnswer(row, validSince)) ?? null;
}

/**
 * Чей отказ действует: школы, родителя, самого ученика — в этом порядке, потому что против слова школы и родителя ученик
 * нейросеть не включит, а свой отказ меняет сам. null — никто не против.
 */
export function aiRefusal<T extends AnswerKey>(rows: readonly T[], validSince = CONSENT_VALID_SINCE): T | null {
  const refused = (["school", "parent", "student"] as const).map((side) => openAnswer(rows, side, validSince));

  return refused.find((answer) => answer !== null && !answer.aiAllowed) ?? null;
}

/** on — нейросеть можно; ask — ещё никто не отвечал, ученик разрешит её при первой проверке; off — кто-то против. */
export type AiMode = "on" | "ask" | "off";

export function aiMode(rows: readonly AnswerKey[], validSince = CONSENT_VALID_SINCE): AiMode {
  if (aiRefusal(rows, validSince)) {
    return "off";
  }

  return rows.some((row) => isOpenAnswer(row, validSince)) ? "on" : "ask";
}

/** Что можно на открытой странице ученика: ответ, данный на ней же, держится, пока сервер не пришлёт новое значение. */
export type PageAiMode = { server: AiMode; answered: AiMode | null };

/**
 * Сервер прислал новое значение — верим ему, а ответ со страницы забываем совсем: иначе он всплывал, когда прежнее значение
 * возвращалось, и кнопка в настройках застревала на «Выключить».
 */
export function syncPageAiMode(page: PageAiMode, server: AiMode): PageAiMode {
  return page.server === server ? page : { server, answered: null };
}

/** Может ли ученик включить нейросеть сам: против неё не высказались ни родитель, ни школа. */
export function canStudentAllowAi(rows: readonly AnswerKey[], validSince = CONSENT_VALID_SINCE) {
  const refusal = aiRefusal(rows, validSince);

  return refusal === null || refusal.givenBy === "student";
}

/**
 * Через сколько после отказа самого ученика стирается написанное нейросетью. Не сразу: иначе, выключив и включив её, он сам
 * убирал бы пометку «похоже на списанное». С ночной уборкой выходит не больше недели — срок из политики.
 */
export const OWN_REFUSAL_ERASE_AFTER_MS = 6 * 24 * 60 * 60_000;

type HistoryKey = AnswerKey & Pick<ConsentAnswerRow, "studentDevice">;

const SIDES: readonly ConsentGivenBy[] = ["school", "parent", "student"];

/** Что было можно в этот момент: у каждой стороны действовал последний из ответов, открытых тогда. */
function aiModeAt(rows: readonly HistoryKey[], at: number): AiMode {
  const answers = SIDES.map((side) =>
    newest(rows.filter((row) => row.givenBy === side && row.createdAt.getTime() <= at && (row.endedAt === null || row.endedAt.getTime() > at)))
  ).filter((answer) => answer !== null);

  if (answers.some((answer) => !answer.aiAllowed)) {
    return "off";
  }

  return answers.length > 0 ? "on" : "ask";
}

/** Последний момент до at, когда нейросеть была разрешена; null — такого не было. Меняется это только с ответами. */
function lastAllowedAt(rows: readonly HistoryKey[], at: number): number | null {
  const moments = [at, ...rows.flatMap((row) => [row.createdAt, row.endedAt ?? row.createdAt]).map((moment) => moment.getTime() - 1)];
  const allowed = moments.filter((moment) => moment <= at && aiModeAt(rows, moment) === "on");

  return allowed.length > 0 ? Math.max(...allowed) : null;
}

/**
 * Пора ли стереть то, что нейросеть написала об ученике: родитель или школа против — сразу, сам ученик — когда она выключена
 * неделю подряд. Так же ждёт отказ по ссылке родителя из браузера, где входил ученик: его мог нажать и он.
 */
export function isEraseDue(rows: readonly HistoryKey[], now: Date, validSince = CONSENT_VALID_SINCE) {
  const refusals = SIDES.map((side) => openAnswer(rows, side, validSince)).filter((answer) => answer !== null && !answer.aiAllowed);

  if (refusals.length === 0) {
    return false;
  }

  if (refusals.some((refusal) => refusal!.givenBy !== "student" && !refusal!.studentDevice)) {
    return true;
  }

  const offSince = lastAllowedAt(rows, now.getTime()) ?? Math.min(...rows.map((row) => row.createdAt.getTime()));

  return now.getTime() - offSince >= OWN_REFUSAL_ERASE_AFTER_MS;
}

/**
 * [MOBILE] The last moment up to `at` when somebody was against the AI; null — nobody ever was. What he had attached by then was handed in to the
 * teacher as it was, and it stays handed in when the AI is allowed later (`HomeworkSummaryDto.sentWithoutAi`).
 */
export function lastRefusedAt(rows: readonly HistoryKey[], at: Date): Date | null {
  const moments = [at.getTime(), ...rows.flatMap((row) => (row.endedAt ? [row.endedAt.getTime() - 1] : []))];
  const refused = moments.filter((moment) => moment <= at.getTime() && aiModeAt(rows, moment) === "off");

  return refused.length > 0 ? new Date(Math.max(...refused)) : null;
}

/** Подбор и правка идут минутами: начатые до отказа дописывают пояснение уже после него. */
const WRITING_TAKES_MS = 10 * 60_000;

/**
 * Писала ли нейросеть это, зная об ученике: тогда или за несколько минут до того она была ему разрешена. Пояснения к наборам,
 * подобранным без согласия, об ученике ничего не говорят, и стирать их незачем.
 */
export function wasWrittenWithConsent(rows: readonly HistoryKey[], writtenAt: Date) {
  const last = lastAllowedAt(rows, writtenAt.getTime());

  return last !== null && writtenAt.getTime() - last <= WRITING_TAKES_MS;
}

/** Отменённых учителем ответов будто и не было. */
const notCancelled = <T extends Pick<ConsentAnswerRow, "endedReason">>(rows: readonly T[]) =>
  rows.filter((row) => row.endedReason !== "cancelled");

const newest = <T extends Pick<ConsentAnswerRow, "createdAt">>(rows: readonly T[]) =>
  rows.reduce<T | null>((latest, row) => (latest === null || row.createdAt > latest.createdAt ? row : latest), null);

/**
 * «Можно» по ссылке родителя из браузера, где входил ученик, не принимаем, если с другого устройства в последний раз ответили
 * «нельзя»: ссылка остаётся в истории общего компьютера. Родитель включит её там, где отвечал, или через учителя, а выключить
 * можно отовсюду.
 */
export function isParentYesBlocked(rows: readonly ConsentAnswerRow[]) {
  return newest(notCancelled(rows).filter((row) => row.givenBy === "parent" && !row.studentDevice))?.aiAllowed === false;
}

/** Прежний ответ родителя: он снова в силе, когда этот отменят. null — раньше он не отвечал. */
export function answerBefore<T extends ConsentAnswerRow>(rows: readonly T[], cancelled: T): T | null {
  return newest(notCancelled(rows).filter((row) => row.givenBy === cancelled.givenBy && row.id !== cancelled.id));
}

/** Какими станут ответы, когда учитель отменит этот: отменённого будто и не было. */
export function withoutAnswer(rows: readonly ConsentAnswerRow[], cancelled: ConsentAnswerRow, now: Date): ConsentAnswerRow[] {
  const before = cancelled.givenBy === "parent" ? answerBefore(rows, cancelled) : null;

  return rows.map((row) =>
    row.id === cancelled.id
      ? { ...row, endedAt: now, endedReason: "cancelled" }
      : row.id === before?.id
        ? { ...row, endedAt: null, endedReason: null }
        : row
  );
}

/** Ответ родителя: not-sent — ссылку ему не отправляли · waiting — ждём · remind — прошло три дня · answered — ответил. */
export type ParentState = "not-sent" | "waiting" | "remind" | "answered";

/** Через сколько молчания предлагаем напомнить. Напоминание одно: дальше спрашивают в обычном звонке родителям. */
export const CONSENT_REMIND_AFTER_MS = 3 * 24 * 60 * 60_000;

export function parentState(
  rows: readonly ConsentAnswerRow[],
  link: ConsentLinkRow | null,
  now: Date,
  validSince = CONSENT_VALID_SINCE
): ParentState {
  if (openAnswer(rows, "parent", validSince)) {
    return "answered";
  }

  // Отправка до прошлого ответа относилась к нему: он устарел или его отменили — ссылку отправляют снова.
  const last = newest(rows.filter((row) => row.givenBy === "parent"));
  const settledAt = last ? (last.endedAt ?? last.createdAt) : null;
  const sentAt = link?.sentAt && (!settledAt || link.sentAt > settledAt) ? link.sentAt : null;

  if (!sentAt) {
    return "not-sent";
  }

  const reminded = Boolean(link?.remindedAt && link.remindedAt >= sentAt);

  return !reminded && now.getTime() - sentAt.getTime() >= CONSENT_REMIND_AFTER_MS ? "remind" : "waiting";
}

const URGENCY: readonly ParentState[] = ["remind", "not-sent", "waiting", "answered"];

/** Порядок в «Согласиях родителей»: сначала те, по кому учителю есть что отправить, внутри — по имени. */
export function sortByParentState<T extends { name: string; parent: ParentState }>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (left, right) => URGENCY.indexOf(left.parent) - URGENCY.indexOf(right.parent) || left.name.localeCompare(right.name, "ru")
  );
}

/**
 * [MOBILE] What the order inside one state reads: when the parent was written to last — the day his row says — and when he answered.
 */
export type ConsentOrder = { name: string; parent: ParentState; writtenAt: Date | null; answeredAt: Date | null };

const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, "ru");
const timeOf = (date: Date | null, unknown: number) => date?.getTime() ?? unknown;

/**
 * [MOBILE] «Согласия родителей» of a school that is a year old (test people, round 9): the states go as in `sortByParentState`, and inside one of them
 * who was written to in October stands over who was written to yesterday; those nobody has written to go by name; of those who have answered the
 * newest answer is first, right under the ones who have not — what has changed since yesterday is not looked for among thirty.
 */
export function sortConsentRows<T extends ConsentOrder>(rows: readonly T[]): T[] {
  return [...rows].sort((left, right) => {
    const byState = URGENCY.indexOf(left.parent) - URGENCY.indexOf(right.parent);

    if (byState !== 0) {
      return byState;
    }

    if (left.parent === "answered") {
      return timeOf(right.answeredAt, 0) - timeOf(left.answeredAt, 0) || byName(left, right);
    }

    // The unknown day of a link somebody has sent long ago (`sentUnknown`) is the oldest there is.
    return left.parent === "not-sent" ? byName(left, right) : timeOf(left.writtenAt, 0) - timeOf(right.writtenAt, 0) || byName(left, right);
  });
}

/** Повтор того же нажатия — двойное касание или потерянный ответ сервера: вторая запись ничего не добавит. */
const SAME_PRESS_MS = 60_000;

type AnswerInput = Pick<
  ConsentAnswerRow,
  "givenBy" | "signerName" | "aiAllowed" | "withdrawal" | "reason" | "version" | "studentDevice"
>;

/** Тот же ответ второй раз: новая запись ничего не добавит. */
export function isSamePress(open: AnswerInput & { createdAt: Date }, next: AnswerInput, now: Date) {
  const sameChoice =
    open.givenBy === next.givenBy &&
    open.aiAllowed === next.aiAllowed &&
    open.withdrawal === next.withdrawal &&
    open.reason === next.reason;

  // Такое же «нельзя» из браузера ученика слабее того, что уже дано с другого устройства, и заменить его не может.
  if (sameChoice && !next.aiAllowed && next.studentDevice && !open.studentDevice) {
    return true;
  }

  // Отзыв и отказ ученика принимаем всегда, без предела частоты, поэтому повтор ничего не пишет, под каким бы именем он ни
  // пришёл: иначе ими набивали бы базу.
  if (sameChoice && (next.withdrawal || (next.givenBy === "student" && !next.aiAllowed)) && open.studentDevice === next.studentDevice) {
    return true;
  }

  return (
    sameChoice &&
    now.getTime() - open.createdAt.getTime() < SAME_PRESS_MS &&
    open.signerName === next.signerName &&
    open.version === next.version &&
    open.studentDevice === next.studentDevice
  );
}

/**
 * Прошлый ответ родителя, чьё имя поставить, если отвечает тот же человек: с такого же устройства. Второй раз имя не
 * спрашиваем: пустое поле при смене ответа читалось как «уже выключено» (тестировщики 26.12.2026). Форма возвращает id этого
 * ответа: пока страница была открыта, по той же ссылке мог ответить второй родитель, и запись ушла бы на его имя.
 */
export function knownSigner(rows: readonly ConsentAnswerRow[], studentDevice: boolean): ConsentAnswerRow | null {
  return newest(
    notCancelled(rows).filter((row) => row.givenBy === "parent" && !row.withdrawal && row.studentDevice === studentDevice)
  );
}

/** Без знаков, которые путают, перепечатывая ссылку с экрана: 0 и O, 1, l и I. */
export const CONSENT_TOKEN_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
export const CONSENT_TOKEN_LENGTH = 12;

const TOKEN = new RegExp(`^[${CONSENT_TOKEN_ALPHABET}]{${CONSENT_TOKEN_LENGTH}}$`);

export function isConsentToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

export function consentPath(token: string) {
  return `/s/${token}`;
}

/** [MOBILE] What the pupil's settings show: the state is the key of `dict.consent.settings`. Never a name of a parent or a teacher. */
export type StudentConsentState = "ask" | "ownYes" | "parentYes" | "ownNo" | "parentNo" | "underAge";

/** [MOBILE] `studentConsentText` of the site as fields: the text is written on the device, in its language and zone. */
export function studentAiConsentOf(rows: readonly (AnswerKey & Pick<ConsentAnswerRow, "reason">)[]): {
  mode: AiMode;
  canChange: boolean;
  state: StudentConsentState;
  decidedAt: Date | null;
} {
  const refusal = aiRefusal(rows);
  const answer = refusal ?? openAnswer(rows, "student") ?? openAnswer(rows, "parent");
  const state: StudentConsentState = !answer
    ? "ask"
    : !refusal
      ? answer.givenBy === "student" ? "ownYes" : "parentYes"
      : refusal.givenBy === "student" ? "ownNo" : refusal.reason === "under-age" ? "underAge" : "parentNo";

  return { mode: aiMode(rows), canChange: canStudentAllowAi(rows), state, decidedAt: answer?.createdAt ?? null };
}

