// Ported 1:1 from the site (lib/topic-progress.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Area-only file of the statistics (96 R41): imported by path.
import { riskUrgency, type RiskReason } from "./platform-statistics";
import { inRange, trendOf, type StatsRanges, type Trend } from "./stats-period";

/*
 * «Прогресс учеников» в статистике разработчика — путь каждого ученика по темам (решение
 * владельца 21.12.2026: «какие темы и как успели пройти, с какой начинали, на какой сейчас»).
 * Образцы: уровни навыков и «Skills leveled up» у Khan Academy (у нас — уровни 1–3 номеров темы),
 * «Trouble spots» у IXL (три промаха — уже место, где ученик застрял), путь курса у Duolingo.
 *
 * Тема в пути ученика — тема, где у него есть отметка или событие прогресса. Порядок — по первой
 * работе с темой: так видно, с какой начинал и куда пошёл. «Сейчас» — тема с самой свежей работой.
 * Как прошёл тему — фактами: высший уровень решённых номеров, сколько решено верно, с ошибками и
 * не решено из скольких номеров темы. «Трудно» — не решено не меньше трёх номеров и не меньше, чем
 * решено. Чтение — lib/topic-progress-data.ts, тесты — tests/domain-topic-progress.test.ts.
 */

const DAY_MS = 24 * 60 * 60_000;

/** «Трудно»: столько нерешённых номеров в теме — уже не случайность (три промаха IXL). */
export const TROUBLE_MIN_RED = 3;
/** «Сейчас занимаются» — по ученикам, работавшим с темой за последние N дней. */
export const CURRENT_TOPIC_DAYS = 30;
/** «Где чаще не получается» — по ученикам, которые занимались за последние N дней (ушедших не считаем). */
export const TROUBLE_ACTIVE_DAYS = 60;
/** Самый высокий уровень номеров банка (ТТУННН: У — 1 базовый, 2 средний, 3 сложный). */
export const MAX_NUMBER_LEVEL = 3;

export type ProgressTopic = { id: string; title: string; order: number; numberCount: number };

/** Факты ученика по теме: текущие отметки и время работы с темой. */
export type StudentTopicFacts = {
  studentId: string;
  topicId: string;
  green: number;
  yellow: number;
  red: number;
  /** Высший уровень номеров, решённых сейчас (верно или с ошибками); null — решённых нет. */
  level: number | null;
  firstAt: Date | null;
  lastAt: Date | null;
};

/** Уровень темы ученика на момент времени: ключ `${studentId}:${topicId}`, нет ключа — решённых не было. */
export type LevelSnapshot = ReadonlyMap<string, number>;

/** Уровни на границах отрезков: нет снимка — берутся текущие уровни (граница — «сейчас»). */
export type LevelSnapshots = {
  currentFrom: LevelSnapshot;
  currentTo: LevelSnapshot | null;
  previousFrom: LevelSnapshot;
  previousTo: LevelSnapshot | null;
};

export type ProgressStudentInput = {
  id: string;
  name: string;
  createdAt: Date;
  /** Последняя активность (сдачи, присутствие, отметки); null — не было за окно активности. */
  lastActiveAt: Date | null;
  /** Причины «требует внимания» (riskReasons из lib/platform-statistics.ts). */
  attention: readonly RiskReason[];
};

export type TopicStep = {
  topicId: string;
  title: string;
  order: number;
  numberCount: number;
  green: number;
  yellow: number;
  red: number;
  level: number | null;
  firstAt: Date | null;
  lastAt: Date | null;
  trouble: boolean;
  isCurrent: boolean;
  /** Начал тему в выбранном периоде. */
  startedInPeriod: boolean;
  /** Поднялся в теме на уровень выше за период (с уже решённого уровня на более высокий). */
  levelUp: { from: number; to: number } | null;
};

export type StudentJourney = {
  id: string;
  name: string;
  createdAt: Date;
  lastActiveAt: Date | null;
  steps: TopicStep[];
  start: TopicStep | null;
  current: TopicStep | null;
  attention: readonly RiskReason[];
  /** Есть повод вмешаться. «Ушёл» больше 60 дней назад без других причин — не повод (как раньше в «риске»). */
  needsAttention: boolean;
};

/** Строка таблицы «Темы»: сколько учеников работали с темой, сейчас на ней, дошли до 3 уровня, застряли. */
export type TopicOverviewRow = {
  topicId: string;
  title: string;
  order: number;
  worked: number;
  current: number;
  mastered: number;
  stuck: number;
};

export type ProgressSummary = {
  /** Начали хотя бы одну новую тему в периоде — учеников. */
  startedTopic: Trend;
  /** Поднялись на уровень выше хотя бы в одной теме — учеников. */
  leveledUp: Trend;
  /** Темы, где кто-то работал, в порядке банка — сводка на любое число учеников (образец — Khan Academy). */
  topics: TopicOverviewRow[];
  journeys: StudentJourney[];
};

export function snapshotKey(studentId: string, topicId: string) {
  return `${studentId}:${topicId}`;
}

export function isTroubleTopic(facts: Pick<StudentTopicFacts, "green" | "yellow" | "red">): boolean {
  return facts.red >= TROUBLE_MIN_RED && facts.red >= facts.green + facts.yellow;
}

function levelAt(snapshot: LevelSnapshot | null, current: number | null, key: string): number {
  return snapshot ? snapshot.get(key) ?? 0 : current ?? 0;
}

/** Подъём уровня в отрезке: был решённый уровень и стал выше. Первое решение в теме — не подъём, а начало. */
export function levelUpBetween(before: number, after: number): { from: number; to: number } | null {
  return before >= 1 && after > before ? { from: before, to: after } : null;
}

function isGoneOnly(reasons: readonly RiskReason[]) {
  return reasons.length === 1 && reasons[0].kind === "inactive" && reasons[0].since === null;
}

function latest(left: Date | null, right: Date | null) {
  if (!left) return right;
  if (!right) return left;

  return left.getTime() >= right.getTime() ? left : right;
}

function byTime(left: Date | null, right: Date | null) {
  return (left?.getTime() ?? Number.POSITIVE_INFINITY) - (right?.getTime() ?? Number.POSITIVE_INFINITY);
}

export function buildStudentJourney(input: {
  student: ProgressStudentInput;
  facts: readonly StudentTopicFacts[];
  topics: ReadonlyMap<string, ProgressTopic>;
  ranges: StatsRanges;
  snapshots: LevelSnapshots;
}): StudentJourney {
  const { student, topics, ranges, snapshots } = input;
  const steps: TopicStep[] = [];

  for (const facts of input.facts) {
    const topic = topics.get(facts.topicId);

    if (!topic) {
      continue;
    }

    const key = snapshotKey(student.id, topic.id);

    steps.push({
      topicId: topic.id,
      title: topic.title,
      order: topic.order,
      numberCount: topic.numberCount,
      green: facts.green,
      yellow: facts.yellow,
      red: facts.red,
      level: facts.level,
      firstAt: facts.firstAt,
      lastAt: facts.lastAt,
      trouble: isTroubleTopic(facts),
      isCurrent: false,
      startedInPeriod: inRange(facts.firstAt, ranges.current),
      levelUp: levelUpBetween(
        levelAt(snapshots.currentFrom, facts.level, key),
        levelAt(snapshots.currentTo, facts.level, key)
      )
    });
  }

  // С какой начинал — раньше всех; при одной дате — по порядку тем в банке.
  steps.sort((left, right) => byTime(left.firstAt, right.firstAt) || left.order - right.order);

  // «Сейчас» — самая свежая работа; при равенстве — тема, начатая позже.
  let current: TopicStep | null = null;

  for (const step of steps) {
    if (!current || (step.lastAt?.getTime() ?? Number.NEGATIVE_INFINITY) >= (current.lastAt?.getTime() ?? Number.NEGATIVE_INFINITY)) {
      current = step;
    }
  }

  if (current) {
    current.isCurrent = true;
  }

  const lastWork = steps.reduce<Date | null>((value, step) => latest(value, step.lastAt), null);

  return {
    id: student.id,
    name: student.name,
    createdAt: student.createdAt,
    lastActiveAt: latest(student.lastActiveAt, lastWork),
    steps,
    start: steps[0] ?? null,
    current,
    attention: student.attention,
    needsAttention: student.attention.length > 0 && !isGoneOnly(student.attention)
  };
}

function studentsWithLevelUp(
  facts: readonly StudentTopicFacts[],
  from: LevelSnapshot,
  to: LevelSnapshot | null
): Set<string> {
  const students = new Set<string>();

  for (const item of facts) {
    const key = snapshotKey(item.studentId, item.topicId);

    if (levelUpBetween(levelAt(from, item.level, key), levelAt(to, item.level, key))) {
      students.add(item.studentId);
    }
  }

  return students;
}

export function summarizeTopicProgress(input: {
  students: readonly ProgressStudentInput[];
  facts: readonly StudentTopicFacts[];
  topics: readonly ProgressTopic[];
  ranges: StatsRanges;
  snapshots: LevelSnapshots;
  now: Date;
}): ProgressSummary {
  const { ranges, snapshots, now } = input;
  const topics = new Map(input.topics.map((topic) => [topic.id, topic]));
  const studentIds = new Set(input.students.map((student) => student.id));
  const facts = input.facts.filter((item) => studentIds.has(item.studentId) && topics.has(item.topicId));
  const factsByStudent = new Map<string, StudentTopicFacts[]>();

  for (const item of facts) {
    const list = factsByStudent.get(item.studentId) ?? [];
    list.push(item);
    factsByStudent.set(item.studentId, list);
  }

  const journeys = input.students.map((student) =>
    buildStudentJourney({ student, facts: factsByStudent.get(student.id) ?? [], topics, ranges, snapshots })
  );

  const started = (range: StatsRanges["current"]) =>
    new Set(facts.filter((item) => inRange(item.firstAt, range)).map((item) => item.studentId)).size;

  return {
    startedTopic: trendOf(started(ranges.current), started(ranges.previous)),
    leveledUp: trendOf(
      studentsWithLevelUp(facts, snapshots.currentFrom, snapshots.currentTo).size,
      studentsWithLevelUp(facts, snapshots.previousFrom, snapshots.previousTo).size
    ),
    topics: topicOverview(journeys, now),
    journeys
  };
}

/**
 * Таблица «Темы»: по каждой теме — сколько учеников с ней работали, сколько сейчас на ней (работали
 * за CURRENT_TOPIC_DAYS), дошли до 3 уровня и застряли («трудно» у занимавшихся за TROUBLE_ACTIVE_DAYS).
 * Строк столько, сколько тем, а не учеников: так прогресс читается и при тысячах учеников.
 */
export function topicOverview(journeys: readonly StudentJourney[], now: Date): TopicOverviewRow[] {
  const rows = new Map<string, TopicOverviewRow>();
  const currentSince = now.getTime() - CURRENT_TOPIC_DAYS * DAY_MS;
  const troubleSince = now.getTime() - TROUBLE_ACTIVE_DAYS * DAY_MS;

  for (const journey of journeys) {
    const active = Boolean(journey.lastActiveAt && journey.lastActiveAt.getTime() >= troubleSince);

    for (const step of journey.steps) {
      const row = rows.get(step.topicId) ?? {
        topicId: step.topicId,
        title: step.title,
        order: step.order,
        worked: 0,
        current: 0,
        mastered: 0,
        stuck: 0
      };

      row.worked += 1;
      row.mastered += step.level !== null && step.level >= MAX_NUMBER_LEVEL ? 1 : 0;
      row.stuck += step.trouble && active ? 1 : 0;
      row.current += step.isCurrent && step.lastAt && step.lastAt.getTime() >= currentSince ? 1 : 0;
      rows.set(step.topicId, row);
    }
  }

  return [...rows.values()].sort((left, right) => left.order - right.order);
}

/* ── Списки учеников ─────────────────────────────────────────────────────── */

/**
 * Учеников бывают тысячи, поэтому целиком список не показывается никогда (просьба владельца
 * 21.12.2026): по умолчанию — короткая очередь «Требуют внимания», остальное — поиском по имени
 * или нажатием на тему. Порция — JOURNEY_PAGE строк, дальше «Показать ещё».
 */
export const ATTENTION_PREVIEW = 8;
export const JOURNEY_PAGE = 20;

export function parseJourneyShow(value: unknown, base = JOURNEY_PAGE): number {
  const parsed = Number(Array.isArray(value) ? value[0] : value);

  return Number.isFinite(parsed) && parsed > base ? Math.min(1000, Math.floor(parsed)) : base;
}

/** Поиск по имени без регистра и «ё»; пустой запрос — все. */
export function matchesStudentQuery(name: string, query: string): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  const needle = normalize(query);

  return needle === "" || normalize(name).includes(needle);
}

function byName(left: StudentJourney, right: StudentJourney) {
  return left.name.localeCompare(right.name, "ru");
}

function byRecent(left: StudentJourney, right: StudentJourney) {
  return (right.lastActiveAt?.getTime() ?? Number.NEGATIVE_INFINITY) - (left.lastActiveAt?.getTime() ?? Number.NEGATIVE_INFINITY);
}

/** «Требуют внимания»: самые срочные сверху (просрочка, серия «не решено», пропажа). */
export function attentionJourneys(journeys: readonly StudentJourney[], now: Date): StudentJourney[] {
  return journeys
    .filter((journey) => journey.needsAttention)
    .map((journey) => ({ journey, urgency: riskUrgency(journey.attention, now) }))
    .sort((left, right) => right.urgency - left.urgency || byName(left.journey, right.journey))
    .map((item) => item.journey);
}

/** Ученики темы: сначала те, кто на ней сейчас, потом застрявшие, потом по уровню в теме. */
export function topicJourneys(journeys: readonly StudentJourney[], topicId: string): StudentJourney[] {
  const stepOf = (journey: StudentJourney) => journey.steps.find((step) => step.topicId === topicId);

  return journeys
    .filter((journey) => stepOf(journey))
    .sort((left, right) => {
      const a = stepOf(left)!;
      const b = stepOf(right)!;

      return (
        Number(b.isCurrent) - Number(a.isCurrent) ||
        Number(b.trouble) - Number(a.trouble) ||
        (b.level ?? 0) - (a.level ?? 0) ||
        byRecent(left, right) ||
        byName(left, right)
      );
    });
}

/** Поиск по имени: свежие сверху. */
export function searchJourneys(journeys: readonly StudentJourney[], query: string): StudentJourney[] {
  return journeys.filter((journey) => matchesStudentQuery(journey.name, query)).sort((left, right) => byRecent(left, right) || byName(left, right));
}

/** Решено из темы (верно или с ошибками) — для полосы «сколько темы пройдено». */
export function solvedCount(step: Pick<TopicStep, "green" | "yellow">): number {
  return step.green + step.yellow;
}
