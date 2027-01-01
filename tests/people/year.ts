/**
 * «A school after a year of work» for the test people (tests/people/README.md, «Школа через год»):
 *
 *   npx tsx tests/people/year.ts <out.json>
 *   node tests/people/phone.mjs start anna --from <out.json> --as teacher@example.com
 *
 * The demo is seeded at today's 16:30 Moscow time, as `phone.mjs` sets its clock; then the clock goes back a year and the year is LIVED through:
 * every lesson, homework, mark, call and note is an event of `agenda`, and nearly all of them go through the methods and the rules of the mock, at
 * the moment they happen. So the rows agree with one another the way the server's do — a status with its homework, a notice with what it is about.
 *
 * The demo's own rows are not touched, but for the day the accounts were created (nobody works a year in an account of five days). A pupil gets no
 * number, and no homework in a topic, that the demo gives him: «ДЗ 2 · Производная» stays the second, and a pinned colour stays what it was.
 *
 * Size. The browser keeps 5 242 880 characters for one address, and the cache of the answers (up to 1.5 MB, written beside its old copy) takes what the
 * school leaves: after five cards of pupils the store is full. A table of up to 512 KB is then still saved, it is written over itself; a larger one is
 * written beside its old copy too (`src/domain/chunked-storage.ts`), does not fit, and a school saved by half is thrown away at the next start.
 * Hence `TABLE_ROOM` with some days of growth to spare, for every table: it is what keeps the pupils' homeworks short and the journal at a few weeks.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

import type { AttendanceStatus, HomeworkNumberStatus, LessonItemResult, SolutionVerdict, StudentTopicNumberStatus } from "@/api/types";
import { estimateModelCostRub } from "@/domain/ai-pricing";
import { utf8ByteLength } from "@/domain/chunked-storage";
import { lessonClosesAt } from "@/domain/lesson-status";
import { suggestStudentLogin } from "@/domain/login-suggest";
import { DAY_MS, HOUR_MS, MINUTE_MS, mskAddDays, mskMonday, mskParts, mskStartOfDay } from "@/domain/moscow-time";
import { splitPersonName } from "@/domain/person-name";
import { whiteboardPdfExpiresAt, whiteboardWindow } from "@/domain/whiteboard";
import { createManualClock } from "@/mock/clock";
import { DEFAULT_MOCK_LATENCY } from "@/mock/controls";
import { DEMO_PASSWORDS, PHOTO_ASSETS, TOPIC, USER } from "@/mock/fixtures";
import { AUDIT_RETENTION_DAYS } from "@/mock/members/developer";
import { HISTORY_SINCE_BEFORE_T0_MS } from "@/mock/members/teacher-students";
import { createMemoryStorage } from "@/mock/store/persistence";
import { MOCK_TABLE_NAMES, type MockSnapshot, type ScriptedResult } from "@/mock/store/schema";
import type { Table } from "@/mock/store/table";
import { createTestMock } from "@/mock/testing";

// The titles of lessons are stored in the zone of the person who creates them: this school is in Moscow, wherever the script runs.
if (process.env.TZ !== "Europe/Moscow") {
  const { status } = spawnSync(process.execPath, [...process.execArgv, ...process.argv.slice(1)], { stdio: "inherit", env: { ...process.env, TZ: "Europe/Moscow" } });
  process.exit(status ?? 1);
}

/** Characters of the whole file, keys included. */
const ROOM = 4_500_000;
/** Bytes of one table; the journal is written to with every press, so it leaves more. */
const TABLE_ROOM = 505 * 1024;
const JOURNAL_ROOM = 440 * 1024;
const JOURNAL_ROWS = 3000;

// ───────────────────────────── the clock ─────────────────────────────

/** Half past four in Moscow, the next one — the very formula of `phone.mjs`. */
const T0 = Date.now() + ((((13.5 * HOUR_MS - (Date.now() % DAY_MS)) % DAY_MS) + DAY_MS) % DAY_MS);
/** The last moment of the year: the running lesson of the demo is left alone. */
const LAST = T0 - 3 * MINUTE_MS;

let time = T0;
const clock = { ...createManualClock(T0), now: () => time };
const storage = createMemoryStorage();
const mock = createTestMock({ consents: "fixtures", storage, clock, saveDebounceMs: 2 ** 31 - 1, readUploadBytes: null });
const { api, ctx, store } = mock;

/** Moscow wall clock, `day` days from today. */
const at = (day: number, hour = 0, minute = 0) => mskAddDays(mskStartOfDay(T0), day).getTime() + hour * HOUR_MS + minute * MINUTE_MS;
const dayOf = (when: number) => Math.floor((when - at(0)) / DAY_MS);
const iso = (when: number) => new Date(when).toISOString();

/** The ids of the rows of the demo. */
const seeded = new Set<string>();

type Act = () => Promise<unknown> | unknown;
const agenda: { when: number; act: Act }[] = [];

/** Puts an event on the calendar; what would happen after today does not happen. */
function later(when: number, act: Act): void {
  if (when > LAST) return;
  let low = 0;
  let high = agenda.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (agenda[middle]!.when <= when) low = middle + 1;
    else high = middle;
  }
  agenda.splice(low, 0, { when, act });
}

/** The next calls are made by this person. */
function as(userId: string): typeof api {
  const token = `year-${userId}`;
  if (!store.sessions.has(token)) store.sessions.insert({ id: token, token, userId, createdAt: iso(time), expiresAt: iso(T0 + 100 * DAY_MS) });
  api.setSessionToken(token);
  return api;
}

// ───────────────────────────── chance ─────────────────────────────

/** Always the same year: mulberry32. */
let seed = 20_261_227;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}
const chance = (share: number) => random() < share;
const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const shuffled = <T>(list: readonly T[]): T[] =>
  list
    .map((value) => ({ value, order: random() }))
    .sort((left, right) => left.order - right.order)
    .map(({ value }) => value);

// ───────────────────────────── the bank ─────────────────────────────

/** The statements of the demo a topic borrows its own from; the word problems by their kind (content.ts builds them five by five). */
const words = (kind: number) => Array.from({ length: 8 }, (_, step) => String(501 + step * 5 + kind));
const SOURCES = {
  linear: ["112", "113", "118", "120", "121", "127", "130"],
  quadratic: ["204", "207", "211", "215", "218", "223", "226"],
  derivative: ["301", "302", "305", "308", "312"],
  systems: ["401", "402", "403", "404", "405", "226", "010214"],
  log: ["010203", "010204", "010205", "010206", "010207", "010208", "010209", "010210", "010211", "010212", "010213"],
  exp: ["021001", "021002", "021003", "022001", "022002", "022003", "023001", "023002"],
  way: words(0),
  percent: words(1),
  work: words(2),
  mixture: words(3),
  hall: words(4),
} as const;
type Source = keyof typeof SOURCES;

/** The seven topics of the demo with something in them grow: `first` is the number after the last one of the demo. */
const GROWN: { id: string; first: string[]; count: number; from: Source[] }[] = [
  { id: TOPIC.linear, first: ["131"], count: 36, from: ["linear"] },
  { id: TOPIC.quadratic, first: ["227"], count: 36, from: ["quadratic"] },
  { id: TOPIC.derivative, first: ["313"], count: 36, from: ["derivative"] },
  { id: TOPIC.log, first: ["010215"], count: 32, from: ["log"] },
  { id: TOPIC.systems, first: ["406"], count: 36, from: ["systems"] },
  { id: TOPIC.word, first: ["541"], count: 20, from: ["way", "percent", "work", "mixture", "hall"] },
  { id: TOPIC.exp, first: ["021004", "022004", "023003"], count: 34, from: ["exp"] },
];

const NEW_TOPICS: { title: string; description: string; count: number; from: Source[] }[] = [
  { title: "Уравнения с дробями", description: "Общий знаменатель, перенос слагаемых, проверка.", count: 44, from: ["linear"] },
  { title: "Повторение: линейные уравнения и текстовые задачи за седьмой класс", description: "Всё, что нужно помнить к сентябрю.", count: 46, from: ["linear", "hall", "way"] },
  { title: "Разложение на множители", description: "", count: 40, from: ["quadratic", "linear"] },
  { title: "Квадратные уравнения", description: "Дискриминант, теорема Виета, неполные уравнения.", count: 104, from: ["quadratic"] },
  { title: "Нелинейные системы", description: "Окружность и прямая, парабола и прямая, симметричные системы.", count: 48, from: ["systems"] },
  { title: "Проценты", description: "Скидки, вклады и последовательные изменения цены.", count: 40, from: ["percent"] },
  { title: "Смеси и сплавы", description: "", count: 40, from: ["mixture"] },
  { title: "Задачи на движение", description: "Навстречу, вдогонку, по реке и по кругу.", count: 44, from: ["way"] },
  { title: "Совместная работа", description: "Производительность и доля заказа за час.", count: 40, from: ["work"] },
  { title: "Практические задачи", description: "Билеты, места, ряды и остатки: к первой части ОГЭ.", count: 48, from: ["hall", "percent"] },
  { title: "График параболы", description: "Читаем график и строим его сами.", count: 50, from: ["quadratic"] },
  { title: "Логарифмы: свойства", description: "", count: 42, from: ["log"] },
  { title: "Логарифмические и показательные уравнения, сводящиеся к квадратным, с отбором корней по области определения", description: "Замена переменной, посторонние корни, область определения.", count: 62, from: ["log", "exp"] },
  { title: "Экстремумы функции", description: "Исследование функции по шагам.", count: 40, from: ["derivative"] },
  { title: "Итоговое повторение перед ЕГЭ", description: "Обо всём понемногу, от простого к сложному.", count: 80, from: ["exp", "log", "derivative", "way", "percent", "systems"] },
];

/** topicId → the numbers of the year in it, in order. The numbers of the demo are in no pupil's year. */
const bank = new Map<string, string[]>();

function fillBank(): void {
  const taken = new Set(store.numbers.all().map((row) => row.number));
  const statements = (from: readonly Source[]) => {
    const rows = from.flatMap((source) => SOURCES[source].map((label) => store.numbers.find((row) => row.number === label)!));
    let queue: typeof rows = [];
    // One after another in a new order each time: neighbours never read the same.
    return () => {
      if (queue.length === 0) queue = shuffled(rows);
      return queue.pop()!;
    };
  };
  const addNumbers = (topicId: string, labels: string[], from: readonly Source[]) => {
    const next = statements(from);
    let order = store.numbers.by("topicId", topicId).length;
    const ids: string[] = [];
    for (const number of labels) {
      if (taken.has(number)) throw new Error(`Number ${number} is there already.`);
      taken.add(number);
      const { conditionLatex, answerLatex } = next();
      // Some statements stand only in the file of the topic.
      const bare = chance(0.1);
      const row = store.numbers.insert({
        id: store.nextId("num"),
        topicId,
        number,
        displayOrder: order,
        conditionLatex: bare ? null : conditionLatex,
        answerLatex,
        answerFileId: null,
        estimatedMinutes: null,
        usableInDiagnostic: false,
      });
      order += 1;
      ids.push(row.id);
    }
    bank.set(topicId, ids);
  };
  /** `count` labels from `first` on; with three starts — the three levels, fewer of the third. */
  const labelsFrom = (first: readonly string[], count: number) => {
    const shares = first.length === 1 ? [1] : [0.4, 0.4, 0.2];
    return first.flatMap((start, level) => {
      const size = level === first.length - 1 ? count - shares.slice(0, level).reduce((sum, share) => sum + Math.round(count * share), 0) : Math.round(count * shares[level]!);
      return Array.from({ length: size }, (_, index) => String(Number(start) + index).padStart(start.length, "0"));
    });
  };

  for (const topic of GROWN) addNumbers(topic.id, labelsFrom(topic.first, topic.count), topic.from);
  NEW_TOPICS.forEach((topic, index) => {
    const createdAt = iso(at(-372 + index, 11, 5 * index));
    const row = store.topics.insert({
      id: store.nextId("top"),
      title: topic.title,
      description: topic.description,
      displayOrder: store.topics.size + 1,
      subject: "MATH",
      grade: null,
      theoryFileId: null,
      homeworkFileId: null,
      answersFileId: null,
      createdAt,
      updatedAt: createdAt,
    });
    // The code of a number is topic · level · its place: «031007».
    const code = String(index + 3).padStart(2, "0");
    addNumbers(row.id, labelsFrom([`${code}1001`, `${code}2001`, `${code}3001`], topic.count), topic.from);
  });
}

// ───────────────────────────── people ─────────────────────────────

type Pupil = {
  /** "" until the account is created. */
  id: string;
  name: string;
  teacher: string;
  /** The first day with us and the last day he does anything. */
  from: number;
  to: number;
  /** Homeworks and past lessons, the demo's own among them; how many homeworks are open and overdue today beside the demo's. */
  homeworks: number;
  lessons: number;
  open: number;
  overdue: number;
  /** The homework of 40 numbers: long ago, in his hands now, or solved a number a day. */
  big: "done" | "open" | "daily" | null;
  /** How often he is right at once, and how often he does not come. */
  right: number;
  missing: number;
  /** Topics of his homeworks in the demo. */
  banned: Set<string>;
  /** His way through the bank. */
  topics: string[];
  used: Set<string>;
  /** Numbers a lesson has left unsolved: the next homework begins with them. */
  gaps: string[];
  busy: Busy;
};
type Busy = [from: number, until: number][];

const pupil = (name: string, teacher: string, facts: Partial<Pupil> & Pick<Pupil, "from" | "homeworks" | "lessons">): Pupil => ({
  id: "", name, teacher, to: -1, open: 0, overdue: 0, big: null, right: 0.75, missing: 0.08, banned: new Set(), topics: [], used: new Set(), gaps: [], busy: [], ...facts,
});

/** The ten pupils of the two classes with a year behind them; Тимур and Вера stay the newcomers they are. */
const CLASS: Pupil[] = [
  pupil("Илья Смирнов", USER.anna, { id: USER.ilya, from: -402, homeworks: 42, lessons: 58, overdue: 1, big: "done", right: 0.78 }),
  pupil("Полина Морозова", USER.anna, { id: USER.polina, from: -395, homeworks: 42, lessons: 60, open: 3, overdue: 1, big: "daily", right: 0.93, missing: 0.02 }),
  pupil("Артём Кузнецов", USER.anna, { id: USER.artem, from: -388, homeworks: 40, lessons: 55, open: 2, overdue: 1, big: "open", right: 0.85 }),
  pupil("Кирилл Зайцев", USER.anna, { id: USER.kirill, from: -381, to: -10, homeworks: 36, lessons: 53, open: 3, overdue: 2, big: "done", right: 0.45, missing: 0.24 }),
  pupil("Даша Белова", USER.anna, { id: USER.dasha, from: -374, homeworks: 38, lessons: 51, open: 3, overdue: 1, big: "done", right: 0.72, missing: 0.04 }),
  pupil("Софья Орлова", USER.igor, { id: USER.sofia, from: -399, homeworks: 40, lessons: 56, open: 3, overdue: 1, big: "open", right: 0.8 }),
  pupil("Саша Ким", USER.igor, { id: USER.sasha, from: -391, homeworks: 41, lessons: 53, open: 3, overdue: 2, big: "open", right: 0.75 }),
  pupil("Мария Волкова", USER.igor, { id: USER.maria, from: -384, homeworks: 46, lessons: 55, open: 3, overdue: 1, big: "done", right: 0.94, missing: 0.02 }),
  pupil("Лев Без-Учителя", USER.igor, { id: USER.orphan, from: -377, homeworks: 37, lessons: 51, open: 1, overdue: 1, big: "done", right: 0.7, missing: 0.05 }),
  pupil("Егор Лебедев", USER.igor, { id: USER.egor, from: -370, to: -19, homeworks: 35, lessons: 50, open: 3, overdue: 3, big: "done", right: 0.62, missing: 0.14 }),
];

/** Names of every length; two share theirs, and so do the two Егор Лебедев of the demo. */
const STARRED: Pupil[] = [
  pupil("Ян Ли", USER.anna, { from: -350, homeworks: 5, lessons: 15 }),
  pupil("Александра Крестовоздвиженская-Оболенская", USER.anna, { from: -338, homeworks: 5, lessons: 14, open: 1, right: 0.9 }),
  pupil("Анастасия Кузнецова", USER.anna, { from: -320, homeworks: 5, lessons: 13, overdue: 1 }),
  pupil("Михаил Дегтярёв", USER.anna, { from: -300, homeworks: 4, lessons: 12, open: 1, right: 0.6, missing: 0.2 }),
  pupil("Варвара Соловьёва", USER.anna, { from: -262, homeworks: 4, lessons: 13, open: 1 }),
  pupil("Константин Рождественский", USER.anna, { from: -210, homeworks: 4, lessons: 11, overdue: 2, right: 0.5 }),
  pupil("Ева Юн", USER.anna, { from: -118, homeworks: 4, lessons: 9, open: 1, right: 0.88 }),
  pupil("Рамиль Хабибуллин", USER.igor, { from: -330, homeworks: 4, lessons: 14, open: 1 }),
  pupil("Елизавета Тихомирова", USER.igor, { from: -275, homeworks: 5, lessons: 13, right: 0.86 }),
  pupil("Арсений Черных", USER.igor, { from: -140, homeworks: 4, lessons: 10, overdue: 1, right: 0.55 }),
];

/** The rest of the school: nobody's star. Some come now and then, some have stopped long ago. */
const OTHERS: Pupil[] = [
  pupil("Анастасия Кузнецова", USER.igor, { from: -290, homeworks: 1, lessons: 6 }),
  pupil("Дмитрий Попов", USER.anna, { from: -345, to: -96, homeworks: 0, lessons: 7 }),
  pupil("Мирон Щербаков", USER.igor, { from: -312, to: -61, homeworks: 1, lessons: 6 }),
  pupil("Алина Шевченко", USER.anna, { from: -298, homeworks: 1, lessons: 7 }),
  pupil("Тимофей Афанасьев", USER.igor, { from: -280, to: -40, homeworks: 1, lessons: 6, overdue: 1 }),
  pupil("Кира Цой", USER.anna, { from: -266, homeworks: 0, lessons: 6 }),
  pupil("Владислав Рожков", USER.igor, { from: -251, to: -130, homeworks: 0, lessons: 4 }),
  pupil("Маргарита Вознесенская", USER.anna, { from: -240, homeworks: 1, lessons: 7, open: 1 }),
  pupil("Степан Юдин", USER.igor, { from: -228, homeworks: 0, lessons: 5 }),
  pupil("Ульяна Громова", USER.anna, { from: -205, to: -22, homeworks: 1, lessons: 5 }),
  pupil("Фёдор Лаптев", USER.igor, { from: -190, homeworks: 1, lessons: 5, open: 1 }),
  pupil("Ярослава Белозёрова", USER.anna, { from: -172, homeworks: 1, lessons: 6 }),
  pupil("Никита Ермолаев", USER.igor, { from: -160, homeworks: 0, lessons: 5 }),
  pupil("Виктория Самойлова", USER.anna, { from: -133, homeworks: 1, lessons: 6 }),
  pupil("Даниил Остроумов", USER.igor, { from: -112, homeworks: 1, lessons: 5, overdue: 1 }),
  pupil("Эмилия Гарифуллина", USER.anna, { from: -104, homeworks: 0, lessons: 5 }),
  pupil("Роман Кац", USER.igor, { from: -88, homeworks: 0, lessons: 4 }),
  pupil("Злата Преображенская", USER.anna, { from: -74, homeworks: 1, lessons: 4, open: 1 }),
  pupil("Савелий Костромин", USER.igor, { from: -52, homeworks: 0, lessons: 3 }),
  pupil("Василиса Мельникова", USER.anna, { from: -33, homeworks: 0, lessons: 3 }),
];

const EVERYBODY = [...CLASS, ...STARRED, ...OTHERS];
const PEOPLE_CREATED: [string, number][] = [[USER.dev, -720], [USER.anna, -700], [USER.igor, -560]];
const NOTES_ABOUT = [
  "Быстро устаёт от длинных выкладок, лучше чередовать с короткими задачами.",
  "Готовится к олимпиаде, даём по одной сложной задаче в конце.",
  "Любит, когда сначала показывают рисунок.",
  "Просит не торопить. Проверяет каждый шаг.",
];

/** Accounts older than their first lesson, the new pupils, the stars, and who has allowed the AI. */
function invitePeople(): void {
  for (const [id, day] of [...PEOPLE_CREATED, ...CLASS.map((one): [string, number] => [one.id, one.from])]) {
    store.users.update(id, { createdAt: iso(at(day, 10, 30)), updatedAt: iso(at(day, 10, 30)) });
  }
  for (const one of [...STARRED, ...OTHERS]) {
    const starred = STARRED.includes(one);
    later(at(one.from, between(10, 18), between(0, 59)), async () => {
      const { first, last } = splitPersonName(one.name);
      const { student } = await as(one.teacher).teacherStudents.createStudent({
        name: one.name,
        login: suggestStudentLogin(first, last ?? ""),
        password: "tetrad-v-kletku-7",
        loginAuto: true,
      });
      one.id = student.id;
      // The password `phone.mjs` signs every pupil in with; the form of the teacher refuses it as too easy.
      store.users.update(one.id, { password: DEMO_PASSWORDS.student });
      time += MINUTE_MS;
      if (starred) await as(one.teacher).teacherStudents.setStudentAiProfile(one.id, { speed: between(3, 9), aiNote: chance(0.6) ? pick(NOTES_ABOUT) : "" });
      else await as(one.teacher).teacherStudents.setStudentFavorite(one.id, false);
    });
    // The parents: most have answered, some keep silent, for a few the link has not been sent at all.
    const day = Math.max(one.from + 1, between(-68, -6));
    if (one.to < day || chance(0.12)) continue;
    const answer = chance(0.7) ? "withAi" : chance(0.35) ? "withoutAi" : null;
    later(at(day, 17, between(0, 59)), () => {
      ctx.consent.markSent(one.id, "link", store.users.get(one.teacher)!.name);
      // The parent of the demo answers by a timer; these answer when they get to it.
      ctx.jobs.cancel(one.id, "parentAnswer");
    });
    if (answer) later(at(day + between(0, 2), 20, between(0, 59)), () => ctx.consent.answerAsParent(one.id, answer));
  }
  for (const [day, studentId] of [[-300, USER.maria], [-280, USER.orphan], [-250, USER.sasha]] as const) {
    later(at(day, 18, 12), () => as(USER.igor).teacherStudents.setStudentFavorite(studentId, true));
  }

  // «May the AI» is asked by the answers of now: those of the demo come back on their own days, and end as they are.
  const answers = store.consentAnswers.all();
  store.consentAnswers.deleteWhere(() => true);
  for (const { endedAt, endedReason, endedByName, ...answer } of answers) {
    later(Date.parse(answer.createdAt), () => store.consentAnswers.insert({ ...answer, endedAt: null, endedReason: null, endedByName: null }));
    if (endedAt) later(Date.parse(endedAt) - 1, () => store.consentAnswers.update(answer.id, { endedAt, endedReason, endedByName }));
  }
}

/** Where he is in the bank, and what is his by the demo already. */
function chooseTopics(): void {
  const order = store.topics.all().filter((topic) => bank.has(topic.id)).map((topic) => topic.id);
  for (const one of EVERYBODY) {
    for (const homework of one.id ? store.homeworks.by("studentId", one.id) : []) {
      one.banned.add(homework.topicId);
      for (const link of store.homeworkNumbers.by("assignmentId", homework.id)) one.banned.add(store.numbers.get(link.homeworkNumberId)!.topicId);
    }
    // The two topics with a name of several lines are for the lists: a name stands three times in a row of the bell, so few pupils meet one.
    const long = shuffled(order.filter((id) => store.topics.get(id)!.title.length > 60)).slice(chance(0.4) ? 1 : 0);
    const open = order.filter((id) => !one.banned.has(id) && !long.includes(id));
    const first = between(0, open.length - 1);
    one.topics = [...open.slice(first), ...open.slice(0, first)].slice(0, 16);
  }
}

/** `count` new numbers for these pupils, from the topic they are at on that day. */
function takeNumbers(pupils: readonly Pupil[], when: number, count: number): string[] {
  const [one] = pupils as [Pupil];
  const done = (dayOf(when) - one.from) / Math.max(1, -one.from);
  const start = Math.max(0, Math.min(one.topics.length - 1, Math.floor(done * one.topics.length)));
  for (let step = 0; step < one.topics.length; step += 1) {
    const topicId = one.topics[(start + step) % one.topics.length]!;
    if (pupils.some((other) => other.banned.has(topicId))) continue;
    const free = bank.get(topicId)!.filter((id) => pupils.every((other) => !other.used.has(id)));
    if (free.length < count) continue;
    const from = between(0, Math.min(4, free.length - count));
    const ids = free.slice(from, from + count);
    for (const other of pupils) for (const id of ids) other.used.add(id);
    return ids;
  }
  throw new Error(`${one.name}: no ${count} new numbers left.`);
}

const statusOf = (one: Pupil, numberId: string): HomeworkNumberStatus | null => ctx.q.status(one.id, numberId)?.status ?? null;
const isSolved = (status: HomeworkNumberStatus | null) => status === "GREEN" || status === "YELLOW";

/** What the lessons have left, at most `count`. */
function takeGaps(one: Pupil, count: number): string[] {
  one.gaps = one.gaps.filter((id) => !isSolved(statusOf(one, id)));
  return one.gaps.splice(0, count);
}

// ───────────────────────────── solutions ─────────────────────────────

let photos = 0;
function photo() {
  const asset = PHOTO_ASSETS[photos % PHOTO_ASSETS.length]!;
  photos += 1;
  return { uri: "", name: `IMG_${3000 + photos}.${asset.mimeType === "image/png" ? "png" : "jpg"}`, mimeType: asset.mimeType, size: asset.size };
}
/** A picked photo lives on the phone that took it; these are shown by the pictures of the app. */
function showSample(fileId: string): void {
  const index = Number(/\d+/.exec(store.files.get(fileId)!.originalName)![0]) - 3001;
  store.files.update(fileId, { sample: PHOTO_ASSETS[index % PHOTO_ASSETS.length]!.sample, localUri: null });
}

const COMMENTS = {
  CORRECT: ["Верно.", "Верно, решение полное.", "Ответ верный."],
  INCORRECT: ["Знаковая ошибка — проверь раскрытие скобок.", "Ответ не совпадает с эталоном — пересчитай.", "Потерян один корень.", "Проверь область определения."],
  UNCERTAIN: ["Не удалось прочитать последнюю строку."],
} as const;

function scripted(numberId: string, verdict: SolutionVerdict): ScriptedResult {
  return {
    number: store.numbers.get(numberId)!.number,
    verdict,
    confidence: verdict === "CORRECT" ? 0.93 : verdict === "INCORRECT" ? 0.88 : 0.41,
    recognizedAnswer: verdict === "UNCERTAIN" ? null : verdict === "CORRECT" ? "совпадает с эталоном" : `x = ${between(-9, 12)}`,
    comment: pick(COMMENTS[verdict]),
    errorKind: verdict === "CORRECT" ? null : verdict === "UNCERTAIN" ? "UNREADABLE" : pick(["SIGN", "ARITHMETIC", "LOST_ROOT", "DOMAIN"] as const),
    errorNote: verdict === "INCORRECT" ? "На втором шаге потерян знак." : null,
    copySuspected: false,
    injectionSuspected: false,
  };
}

/** The answer of the AI is known before it is asked; eight seconds later it is there. */
function finishCheck(id: string, results: ScriptedResult[]): void {
  store.rowScripts.insert({ id, startOn: "firstRead", outcome: { kind: "results", results } });
  time += ctx.timings.checkFinishMs;
  ctx.jobs.runDue();
}

// ───────────────────────────── homework ─────────────────────────────

type Homework = {
  pupil: Pupil;
  /** When it is given and until when. */
  when: number;
  due: number;
  size: number;
  end: "done" | "late" | "overdue" | "open" | "big";
  title: string | null;
};

const HOMEWORK_TITLES = [
  "Закрепление занятия", "Повторение перед контрольной", "Подготовка к проверочной", "Разбор ошибок", "На выходные", "Задачи посложнее",
  "Домашняя работа по итогам двух занятий: то, что не успели, и три новых номера", "Тренировка на скорость", "Пробник, первая часть", "Добор по теме",
];

/** Before that they brought their notebooks: no photo of a homework is older, and the AI has checked nothing. */
const PHOTOS_SINCE = T0 - 26 * DAY_MS;

const evening = (day: number, from = 16, until = 21) => at(day, between(from, until), between(0, 59));
const unsolved = (homework: Homework, id: string) => store.homeworkNumbers.by("assignmentId", id).map((link) => link.homeworkNumberId).filter((number) => !isSolved(statusOf(homework.pupil, number)));

/** The teacher marks the numbers by hand; with a photo before him or with a notebook. */
async function markNumbers(homework: Homework, id: string, numberIds: readonly string[], again: boolean): Promise<void> {
  const one = homework.pupil;
  const seen = ctx.q.homeworkPhotos(id).at(-1)?.createdAt;
  for (const numberId of numberIds) {
    if (isSolved(statusOf(one, numberId))) continue;
    const status = again ? (chance(0.3) ? "GREEN" : "YELLOW") : chance(one.right) ? "GREEN" : chance(0.6) ? "YELLOW" : "RED";
    await as(one.teacher).teacherStudents.setNumberStatus(one.id, numberId, status, { assignmentId: id, photosSeenAt: seen ?? null });
    time += between(8, 40) * 1000;
  }
}

/** One evening over a homework: the pupil sends what he has solved, the AI or the teacher looks at it, what is wrong comes back. */
async function workAt(homework: Homework, id: string, { only, again = false, stop = false }: { only?: number; again?: boolean; stop?: boolean } = {}): Promise<void> {
  const one = homework.pupil;
  const numbers = unsolved(homework, id).slice(0, only);
  if (numbers.length === 0 || dayOf(time) > one.to) return;
  const next = (hours: number, rest: { again: boolean }) => {
    if (!stop) later(time + hours * HOUR_MS, () => workAt(homework, id, rest));
  };

  if (time < PHOTOS_SINCE) {
    await markNumbers(homework, id, numbers, again);
    if (unsolved(homework, id).length > 0) next(between(30, 90), { again: true });
    return;
  }

  const withAi = ctx.ai.hasConsent(one.id);
  const count = numbers.length > 4 ? 3 : numbers.length > 1 ? 2 : 1;
  const sent = await as(one.id).studentWork.uploadHomeworkPhotos(id, Array.from({ length: count }, photo));
  for (const { fileId } of sent.photos) showSample(fileId);
  time += 40_000;
  if (!withAi) {
    later(time + between(4, 26) * HOUR_MS, async () => {
      await markNumbers(homework, id, numbers, again);
      if (unsolved(homework, id).length > 0) next(between(18, 40), { again: true });
    });
    return;
  }

  const { check } = await as(one.id).studentWork.startHomeworkCheck(id);
  finishCheck(check.id, numbers.map((numberId) => scripted(numberId, again || chance(one.right) ? "CORRECT" : chance(0.3) ? "UNCERTAIN" : "INCORRECT")));
  const referred = store.homeworkCheckResults.by("checkId", check.id).filter((result) => result.verdict === "UNCERTAIN").map((result) => result.homeworkNumberId);
  if (referred.length > 0 && !stop) later(time + between(6, 24) * HOUR_MS, () => markNumbers(homework, id, referred, true));
  if (referred.length < unsolved(homework, id).length) next(between(5, 28), { again: true });
}

/** What becomes of a homework once it is given. */
function live(homework: Homework, id: string): void {
  const { pupil: one, when, due, end } = homework;
  const lastDay = dayOf(due);
  if (end === "big") {
    if (one.big === "daily") {
      // A number a day, every day for four weeks, sent to the AI or shown to the teacher: the long flame.
      for (let day = -27; day <= -1; day += 1) {
        later(evening(day, 18, 20), () => (day % 2 === 0 ? workAt(homework, id, { only: 1, again: true, stop: true }) : markNumbers(homework, id, unsolved(homework, id).slice(0, 1), true)));
      }
    } else if (one.big === "open") {
      for (const day of [-6, -3]) later(evening(day), () => workAt(homework, id, { only: between(4, 7), stop: true }));
    } else {
      for (let part = 1; part <= 5; part += 1) later(when + part * 7 * DAY_MS, () => workAt(homework, id, { only: 8, stop: true }));
      later(when + 40 * DAY_MS, () => markNumbers(homework, id, unsolved(homework, id), true));
    }
    return;
  }
  if (end === "open" || end === "overdue") {
    // Untouched, or begun and left: something always stays unsolved.
    const begun = chance(end === "open" ? 0.5 : 0.7) ? between(1, Math.max(1, homework.size - 1)) : 0;
    if (begun > 0 && homework.size > 1) later(Math.min(evening(dayOf(when) + 1), due - HOUR_MS), () => workAt(homework, id, { only: begun, stop: true }));
    return;
  }
  const first = end === "late" ? evening(lastDay + between(1, 2)) : Math.min(evening(lastDay - between(0, 1)), due - between(20, 200) * MINUTE_MS);
  later(Math.max(first, when + 3 * HOUR_MS), () => workAt(homework, id));
  // Whatever is left of an old homework the teacher has closed at the next lesson.
  later(due + 7 * DAY_MS, () => markNumbers(homework, id, unsolved(homework, id), true));
}

async function giveHomework(homework: Homework): Promise<void> {
  const one = homework.pupil;
  const gaps = homework.end === "big" ? [] : takeGaps(one, Math.min(2, homework.size - 1));
  const rest = homework.size - gaps.length;
  // Forty numbers come from two topics.
  const fresh = rest > 24 ? [...takeNumbers([one], homework.when, 24), ...takeNumbers([one], homework.when + 25 * DAY_MS, rest - 24)] : takeNumbers([one], homework.when, rest);
  const { assignmentId } = await as(one.teacher).teacherStudents.issueHomework({
    studentId: one.id,
    homeworkNumberIds: [...gaps, ...fresh],
    topicId: store.numbers.get(fresh[0]!)!.topicId,
    deadlineAt: iso(homework.due),
    title: homework.title ?? "",
  });
  live(homework, assignmentId);
}

const dueAt = (day: number) => at(day, pick([19, 20, 20, 21, 23]), pick([0, 0, 30, 59]));

function planHomework(): void {
  const old: Homework[] = [];
  for (const one of EVERYBODY) {
    const last = Math.min(-16, one.to - 12);
    const demo = one.id ? store.homeworks.by("studentId", one.id).length : 0;
    const usual = one.homeworks - demo - one.open - one.overdue - (one.big ? 1 : 0) + (one.big === "open" || one.big === "daily" ? 1 : 0);
    const days = schoolDays(one.from + 4, last);
    for (let index = 0; index < usual; index += 1) {
      const day = days[Math.min(days.length - 1, Math.floor(((index + random() * 0.7) / usual) * days.length))]!;
      const late = chance(one.right > 0.9 ? 0.04 : 0.2);
      old.push({ pupil: one, when: evening(day, 12, 20), due: dueAt(day + between(3, 7)), size: pick([1, 2, 2, 2, 3, 4]), end: late ? "late" : "done", title: chance(0.3) ? pick(HOMEWORK_TITLES) : null });
    }
    // Who holds the forty numbers now has one open homework less beside them.
    const open = one.open - (one.big === "open" || one.big === "daily" ? 1 : 0);
    const now = (end: "open" | "overdue", given: number, due: number): Homework => ({ pupil: one, when: evening(given, 12, 19), due: dueAt(due), size: between(2, 5), end, title: chance(0.3) ? pick(HOMEWORK_TITLES) : null });
    const homeworks = [
      ...Array.from({ length: open }, (_, index) => now("open", -between(1, 4), 2 + index * 3 + between(0, 2))),
      ...Array.from({ length: one.overdue }, (_, index) => now("overdue", -between(11, 14), -(2 + index * 2 + between(0, 1)))),
    ];
    if (one.big) {
      const given = one.big === "done" ? between(-196, -178) : one.big === "daily" ? -28 : -8;
      homeworks.push({ pupil: one, when: evening(given, 12, 19), due: dueAt(one.big === "done" ? given + 45 : 13), size: 40, end: "big", title: "Большое повторение: 40 номеров" });
    }
    for (const homework of homeworks) later(homework.when, () => giveHomework(homework));
  }

  const drafted = new Set(planDrafts(old));
  for (const homework of old) if (!drafted.has(homework)) later(homework.when, () => giveHomework(homework));
}

// ───────────────────────────── homework drafts ─────────────────────────────

const SUMMARIES = [
  "Идём от закреплённых номеров к новым: два повторения, затем задачи текущей темы.",
  "Разминка по прошлой теме, затем новые номера с нарастающей сложностью.",
  "Закрываем то, что не получилось в прошлый раз, и добавляем одну задачу посложнее.",
];
const WISHES = ["повторить прошлую тему", "побольше простых", "4 задачи, без дробей", "готовимся к проверочной в пятницу", ""];

/** 40 drafts that were given out — each takes the place of the homeworks of one to three pupils — and 8 that were not. */
function planDrafts(old: readonly Homework[]): Homework[] {
  const drafted: Homework[] = [];
  for (const [teacher, given, kept] of [[USER.anna, 25, 3], [USER.igor, 15, 5]] as const) {
    const own = shuffled(old.filter((homework) => homework.pupil.teacher === teacher && CLASS.includes(homework.pupil)));
    for (let index = 0; index < given; index += 1) {
      const first = own.find((homework) => !drafted.includes(homework))!;
      drafted.push(first);
      const members = [first];
      for (let more = index % 5 < 3 ? 0 : index % 5 - 2; more > 0; more -= 1) {
        const other = own.find((homework) => !drafted.includes(homework) && members.every((member) => member.pupil !== homework.pupil) && Math.abs(homework.when - first.when) < 12 * DAY_MS);
        if (!other) break;
        drafted.push(other);
        members.push(other);
      }
      for (const member of members) Object.assign(member, { when: first.when, due: first.due, size: first.size, title: first.title });
      later(first.when - between(5, 600) * MINUTE_MS, async () => {
        const planId = await makeDraft(teacher, members.map((member) => member.pupil), first, false);
        later(first.when, async () => {
          const { issued } = await as(teacher).planner.issueHomeworkPlan(planId);
          for (const { studentId, assignmentId } of issued) live(members.find((member) => member.pupil.id === studentId)!, assignmentId);
          if (issued.length !== members.length) throw new Error(`The draft of ${first.pupil.name} was not given to everybody.`);
        });
      });
    }
    const pupils = CLASS.filter((one) => one.teacher === teacher && one.to > -5);
    for (let index = 0; index < kept; index += 1) {
      const day = -between(0, 4);
      const draft = { when: day === 0 ? T0 - between(60, 300) * MINUTE_MS : evening(day, 12, 21), due: dueAt(between(2, 9)), size: between(3, 7), title: chance(0.5) ? pick(HOMEWORK_TITLES) : null };
      later(draft.when, () => makeDraft(teacher, shuffled(pupils).slice(0, 1 + (index % 3)), draft, index % 2 === 0));
    }
  }
  return drafted;
}

/** Picked by the AI — then with its words about the set — or by hand. */
async function makeDraft(teacher: string, pupils: Pupil[], draft: Pick<Homework, "when" | "due" | "size" | "title">, byAi: boolean): Promise<string> {
  const numbers = takeNumbers(pupils, draft.when, draft.size);
  const { planId } = await as(teacher).planner.createHomeworkPlan({
    studentIds: pupils.map((one) => one.id),
    deadlineAt: iso(draft.due),
    ...(draft.title ? { title: draft.title } : {}),
    ...(byAi ? { teacherNote: pick(WISHES) } : { numberIds: numbers }),
  });
  if (byAi) pickByAi(planId, numbers, 0);
  return planId;
}

/** The answer of the AI to a request for a set, eight seconds later. */
function pickByAi(lessonId: string, numbers: readonly string[], extra: number): void {
  for (const { id } of store.participants.by("lessonId", lessonId)) {
    store.planScripts.insert({ id, outcome: { kind: "items", mainNumberIds: numbers.slice(0, numbers.length - extra), extraNumberIds: numbers.slice(numbers.length - extra), summary: pick(SUMMARIES) } });
  }
  time += 8000;
  ctx.jobs.runDue();
}

// ───────────────────────────── lessons ─────────────────────────────

/** Lessons with Анна and with Игорь: past and ahead, the demo's own among them; hours a day in the four full weeks. */
const TIMETABLE = [
  { teacher: USER.anna, past: 260, ahead: 25, fullDay: 5 },
  { teacher: USER.igor, past: 180, ahead: 15, fullDay: 3 },
];
const LESSON_TITLES = ["Подготовка к контрольной", "Разбор домашней работы", "Индивидуальное · повторение", "Пробный экзамен, вторая часть", "Работа над ошибками", "Консультация перед проверочной: вопросы по всем темам четверти"];
const OPEN_TITLES = ["Открытое занятие · вопросы и ответы", "Решаем вместе", "Открытое занятие · Подготовка к ОГЭ", "Субботняя консультация"];

/** Of the past lessons, how many a pupil signs up for himself. */
const OPEN_SHARE = 0.8;

type LessonPlan = { teacher: string; start: number; minutes: number; pupils: Pupil[]; open: boolean };

/** Asked for a year of days again and again: a day is counted once. */
const opennessOf = new Map<number, number>();
function openness(day: number): number {
  if (!opennessOf.has(day)) opennessOf.set(day, countOpenness(day));
  return opennessOf.get(day)!;
}
/** How much of a usual day the school works: holidays are holidays, in summer few come. */
function countOpenness(day: number): number {
  const { month, day: date, weekday } = mskParts(at(day, 12));
  if (weekday === 6 || (month === 1 && date <= 10) || (month === 12 && date === 31)) return 0;
  if (month === 7 || (month === 8 && date < 25)) return 0.12;
  return (month === 5 && date <= 10 ? 0.4 : 1) * (weekday === 5 ? 0.6 : 1);
}
/** Days of work between the two, a day of summer now and then. */
function schoolDays(from: number, to: number): number[] {
  const days: number[] = [];
  let sum = 0;
  for (let day = from; day <= to; day += 1) {
    sum += openness(day);
    if (sum >= 1) {
      days.push(day);
      sum -= 1;
    }
  }
  return days.length > 0 ? days : [from];
}

const overlaps = (busy: Busy, from: number, until: number) => busy.some(([start, end]) => start < until && end > from);

function planLessons(): void {
  const demo = store.lessons.filter((lesson) => lesson.kind === "LESSON" && lesson.startsAt !== null);
  const span = (lesson: (typeof demo)[number]): Busy[number] => [Date.parse(lesson.startsAt!), Date.parse(lesson.startsAt!) + lesson.durationMinutes * MINUTE_MS];
  for (const one of CLASS) one.busy = demo.filter((lesson) => ctx.q.participantOf(lesson.id, one.id)).map(span);
  const monday = dayOf(mskMonday(T0).getTime());

  for (const { teacher, past, ahead, fullDay } of TIMETABLE) {
    const own = demo.filter((lesson) => ctx.q.isLessonLedBy(lesson, teacher));
    const busy = own.map(span);
    const onDay = (day: number) => busy.filter(([start]) => dayOf(start) === day).length;
    const starts: { start: number; minutes: number }[] = [];
    const add = (day: number, count: number) => {
      const saturday = mskParts(at(day, 12)).weekday === 5;
      for (const hour of shuffled(saturday ? [10, 11, 12, 13, 14, 15] : [14, 15, 16, 17, 18, 19, 20])) {
        if (count <= 0) return;
        const minutes = pick([45, 60, 60, 60]);
        const start = at(day, hour);
        if (overlaps(busy, start, start + minutes * MINUTE_MS)) continue;
        busy.push([start, start + minutes * MINUTE_MS]);
        starts.push({ start, minutes });
        count -= 1;
      }
    };

    let left = past - own.filter((lesson) => span(lesson)[1] < T0).length;
    for (let day = monday - 28; day < monday; day += 1) {
      if (mskParts(at(day, 12)).weekday < 5) add(day, fullDay - onDay(day));
    }
    const full = starts.length;
    left -= full;
    // The rest of the year, evenly over the days of work.
    const firstDay = -358;
    const total = Array.from({ length: monday - 28 - firstDay }, (_, index) => openness(firstDay + index)).reduce((sum, value) => sum + value, 0);
    let carry = 0;
    for (let day = firstDay; day < monday - 28; day += 1) {
      carry += (left * openness(day)) / total;
      const count = Math.max(0, Math.min(3, left - (starts.length - full), Math.floor(carry + random() * 0.6)));
      add(day, count);
      carry -= count;
    }
    const pastStarts = starts.length;
    for (let day = 1, need = ahead - own.filter((lesson) => span(lesson)[0] > T0).length; need > 0; day += 1) {
      if (openness(day) < 0.5) continue;
      const count = Math.min(need, 5 - onDay(day));
      add(day, count);
      need -= count;
    }

    // Who comes: the one furthest behind his share of the year.
    const pool = EVERYBODY.filter((one) => one.teacher === teacher);
    const need = new Map(pool.map((one) => [one, Math.max(0, one.lessons - (one.id ? demo.filter((lesson) => ctx.q.participantOf(lesson.id, one.id) && span(lesson)[1] < T0).length : 0))]));
    const given = new Map(pool.map((one) => [one, 0]));
    const slots = starts.map((slot, index) => ({ ...slot, past: index < pastStarts })).sort((one, other) => one.start - other.start);
    slots.forEach((slot, index) => {
      const day = dayOf(slot.start);
      const until = slot.start + slot.minutes * MINUTE_MS;
      const behind = (one: Pupil) => {
        const share = Math.min(1, schoolDays(one.from, Math.min(day, -1)).length / Math.max(1, schoolDays(one.from, Math.min(-1, Math.max(one.to, -9))).length));
        return (need.get(one)! * share - given.get(one)!) / Math.sqrt(need.get(one)! + 1) + random() * 0.4;
      };
      const free = pool
        .filter((one) => one.from + 6 < day && (one.to >= day || one.to > -30) && !overlaps(one.busy, slot.start, until))
        .map((one) => ({ one, value: behind(one) }))
        .sort((first, second) => second.value - first.value)
        .map(({ one }) => one);
      const missing = [...need].reduce((sum, [one, count]) => sum + count - given.get(one)!, 0);
      const perSlot = missing / Math.max(1, pastStarts - index);
      const open = slot.past ? chance(OPEN_SHARE) : index % 4 === 0;
      const size = !slot.past ? between(2, 5) : Math.max(1, Math.round((perSlot - 1 + OPEN_SHARE) / OPEN_SHARE + (random() - 0.5) * 2));
      // Who comes now and then comes to the open ones.
      const alone = free.filter((one) => CLASS.includes(one) || (STARRED.includes(one) && chance(0.35)));
      const pupils = open ? free.slice(0, size) : (alone.length > 0 ? alone : free).slice(0, 1);
      if (pupils.length === 0) return;
      for (const one of pupils) {
        one.busy.push([slot.start, until]);
        given.set(one, given.get(one)! + 1);
      }
      announceLesson({ teacher, start: slot.start, minutes: slot.minutes, pupils, open });
    });
  }
}

/** A set of a lesson: what the last one has left, what came out with mistakes at home, the rest new. */
function lessonNumbers(one: Pupil, when: number, count: number): string[] {
  if (count === 0) return [];
  const old = takeGaps(one, Math.min(2, count - 1));
  // Not of the last four weeks: solved once more, a number leaves the day it was solved on, and the flame of that day goes out.
  const before = iso(T0 - 28 * DAY_MS);
  const isOldMistake = (row: StudentTopicNumberStatus) => row.status === "YELLOW" && row.statusChangedAt !== null && row.statusChangedAt < before;
  const mistakes = store.statuses.by("studentId", one.id).filter((row) => isOldMistake(row) && one.used.has(row.homeworkNumberId) && !old.includes(row.homeworkNumberId));
  old.push(...shuffled(mistakes).slice(0, count - between(0, 1) - old.length).map((row) => row.homeworkNumberId));
  return old.length < count ? [...old, ...takeNumbers([one], when, count - old.length)] : old;
}

/** The days whose lessons have full sets. Before them a lesson is remembered with a number or two, or with none: the sets came with the boards. */
const FULL_SETS_SINCE = T0 - 42 * DAY_MS;
const setSize = (lesson: LessonPlan) => (lesson.start > FULL_SETS_SINCE ? between(3, 5) : pick([0, 0, 0, 1, 1, 1]));

function announceLesson(lesson: LessonPlan): void {
  const { teacher, start, minutes, pupils, open } = lesson;
  const when = Math.min(evening(dayOf(start) - between(2, 6), 19, 21), T0 - between(1, 50) * HOUR_MS);
  const startsAt = iso(start);
  if (!open) {
    later(when, async () => {
      const [one] = pupils as [Pupil];
      const size = setSize(lesson);
      const numbers = lessonNumbers(one, start, size);
      const moved = chance(0.12);
      const byAi = size > 0 && start > T0 - 55 * DAY_MS && ctx.ai.hasConsent(one.id) && chance(0.5);
      const { lessonId } = await as(teacher).planner.createLesson({
        studentIds: [one.id],
        startsAt: moved ? iso(start + pick([-1, 1, 24]) * HOUR_MS) : startsAt,
        durationMinutes: minutes,
        title: chance(0.25) ? pick(LESSON_TITLES) : "",
        skipPlan: !byAi,
        ...(byAi ? { teacherNote: pick(WISHES) } : { numberIds: numbers }),
        speeds: { [one.id]: ctx.q.profile(one.id)?.speed ?? null },
      });
      if (byAi) pickByAi(lessonId, numbers, numbers.length > 4 ? 1 : 0);
      if (moved) await as(teacher).planner.scheduleLesson(lessonId, startsAt);
      holdLesson(lesson, lessonId);
    });
    return;
  }
  later(when, async () => {
    const { lessonId } = await as(teacher).planner.createOpenLesson({ startsAt, durationMinutes: minutes, title: chance(0.4) ? pick(OPEN_TITLES) : "", capacity: pick([6, 8, 10, 12]) });
    const until = Math.min(start - 5 * HOUR_MS, LAST - HOUR_MS);
    for (const one of pupils) later(time + random() * Math.max(0, until - time), () => as(one.id).studentStudy.signUpForLesson(lessonId));
    // The leader composes the sets before the lesson; at the old ones there was nothing to compose.
    if (start > FULL_SETS_SINCE) {
      later(start - 4 * HOUR_MS, async () => {
        for (const participant of store.participants.by("lessonId", lessonId)) {
          const one = pupils.find((other) => other.id === participant.studentId)!;
          if (chance(0.4)) continue;
          await as(teacher).planner.saveLessonItems(lessonId, participant.id, lessonNumbers(one, start, between(2, 3)), []);
          time += 50_000;
        }
      });
    }
    holdLesson(lesson, lessonId);
  });
}

/** The lesson itself: who comes and when, what he solves, how it is closed. */
function holdLesson({ teacher, start, minutes, pupils }: LessonPlan, lessonId: string): void {
  const closesAt = lessonClosesAt(store.lessons.get(lessonId)!)!.getTime();
  const participantOf = (one: Pupil) => ctx.q.participantOf(lessonId, one.id)!;
  pupils.forEach((one, place) => {
    const away = dayOf(start) > one.to || chance(one.missing);
    const attendance: AttendanceStatus | null = away ? (chance(0.4) ? "EXCUSED" : null) : chance(0.07) ? "LATE" : "PRESENT";
    const mark = (minute: number, value: AttendanceStatus) => later(start + minute * MINUTE_MS, () => as(teacher).planner.setAttendance(lessonId, participantOf(one).id, value));
    if (attendance === "EXCUSED") mark(-90, "EXCUSED");
    if (away) return;
    const came = attendance === "LATE" ? between(11, 16) : between(0, 4);
    later(start + came * MINUTE_MS + place * 9000, () => ctx.lessons.markPresence(one.id, lessonId));
    if (attendance === "LATE") mark(came + 3, "LATE");
    later(start + (came + 1) * MINUTE_MS, () => {
      const items = ctx.q.items(participantOf(one).id).filter((item) => !item.isExtra);
      const step = (minutes - came - 6) / Math.max(1, items.length);
      items.forEach((item, index) => {
        // A number that has been solved at home is solved again: at worst with mistakes, or an old homework would open once more.
        const known = isSolved(statusOf(one, item.homeworkNumberId));
        const result: LessonItemResult | null = chance(one.right) ? "SOLVED" : known || chance(0.55) ? "PARTIAL" : chance(0.7) ? "NOT_SOLVED" : null;
        if (result) later(start + (came + 4 + index * step) * MINUTE_MS + place * 20_000, () => solveItem(teacher, one, lessonId, item.id, result));
      });
    });
  });

  later(closesAt + 4 * MINUTE_MS, () => {
    ctx.lessons.finalize(lessonId);
    for (const one of pupils) {
      for (const { homeworkNumberId } of ctx.q.items(participantOf(one).id)) if (!isSolved(statusOf(one, homeworkNumberId))) one.gaps.push(homeworkNumberId);
    }
    // Boards live a week as a PDF; the rest of the year has none.
    const lesson = store.lessons.get(lessonId)!;
    const board = whiteboardWindow(lesson)!.closesAt;
    if (board.getTime() < T0 - 6 * DAY_MS || chance(0.65)) return;
    later(board.getTime(), () => {
      const until = whiteboardPdfExpiresAt(board).toISOString();
      store.boardPdfs.insert({ id: lessonId, lessonId, pageCount: between(1, 4), createdAt: board.toISOString(), expiresAt: until });
      ctx.notify.whiteboardPdf(pupils.map((one) => one.id), lesson, until);
    });
  });
}

/** A number at the lesson: marked by the teacher — or, in the last weeks, photographed and handed in. */
async function solveItem(teacher: string, one: Pupil, lessonId: string, itemId: string, result: LessonItemResult): Promise<void> {
  const mark = () => as(teacher).planner.setItemResult(lessonId, store.lessonItems.get(itemId)!.participantId, itemId, result);
  if (time < T0 - 15 * DAY_MS || chance(0.5)) return void (await mark());
  const { homeworkNumberId } = store.lessonItems.get(itemId)!;
  for (const verdict of result === "SOLVED" ? (["CORRECT"] as const) : result === "PARTIAL" ? (["INCORRECT", "CORRECT"] as const) : (["INCORRECT"] as const)) {
    const { submission, checked } = ctx.submissions.acceptLessonItemSubmission({ user: store.users.get(one.id)!, lessonId, itemId, photos: [photo()], aiCheck: ctx.submissions.aiCheckOf(one.id) });
    for (const { fileId } of store.submissionPhotos.by("submissionId", submission.id)) showSample(fileId);
    if (!checked) return void later(time + between(2, 6) * MINUTE_MS, mark);
    finishCheck(submission.id, [scripted(homeworkNumberId, verdict)]);
    time += 90_000;
  }
}

// ───────────────────────────── calls, questions, bells, the journal ─────────────────────────────

/** Invented, about nobody: a comment is made of these until it is long enough. */
const CALL_WORDS = [
  "Всё по плану, вопросов нет.", "Мама довольна оценками.", "Просят присылать ДЗ до пятницы.", "Папа спрашивал про пробный экзамен.", "Договорились созвониться через месяц.",
  "Прошлись по темам месяца и по тому, что впереди.", "Просят больше задач на проценты, в школе по ним контрольная.", "По средам теперь секция, занятие лучше перенести на четверг.",
  "Дома занимается по полчаса через день, чаще пока не получается.", "Обсудили каникулы: две недели занятий не будет, потом продолжаем в том же ритме.",
  "Договорились, что перед контрольной будет ещё одно занятие, время выберут сами в расписании.", "Перезвонить после семи.", "Бабушка передала, что тетрадь нашлась.",
];

function comment(): string {
  const wanted = pick([20, 40, 60, 90, 140, 200, 280, 390]);
  let text = pick(CALL_WORDS);
  for (const sentence of shuffled(CALL_WORDS)) if (!text.includes(sentence) && text.length + sentence.length < wanted) text += ` ${sentence}`;
  return text;
}

function planCalls(): void {
  const newcomers: string[] = [USER.vera, USER.timur, USER.nikita, USER.egor2];
  const known = CLASS.map((one) => ({ one, from: one.from }));
  const zakhar = pupil("Захар Миронов", USER.igor, { id: USER.zakhar, from: -100, homeworks: 0, lessons: 0 });
  for (const { one, from } of [...known, { one: zakhar, from: -100 }, ...[...STARRED, ...OTHERS].map((other) => ({ one: other, from: other.from }))]) {
    if (newcomers.includes(one.id)) continue;
    const demo = one.id ? store.parentCalls.by("studentId", one.id) : [];
    // The last word of the demo stays the last: a call that is due today is due for the same reason.
    const last = demo.length > 0 ? Math.min(...demo.map((call) => dayOf(Date.parse(call.calledAt)))) - 7 : -pick([4, 9, 15, 22, 28, 33, 38, 49]);
    const count = Math.max(0, between(8, 12) - demo.length);
    const step = Math.max(2, Math.min(33, Math.floor((last - from - 1) / Math.max(1, count))));
    for (let index = 0; index < count; index += 1) {
      const day = last - index * step - (index > 0 ? between(0, Math.min(3, step - 1)) : 0);
      if (day <= from) break;
      const reached = index === 0 || chance(0.8);
      later(evening(day, 17, 19), () =>
        as(one.teacher).calls.recordParentCall({ studentId: one.id, outcome: reached ? "REACHED" : "NO_ANSWER", comment: reached && chance(0.85) ? comment() : "" }),
      );
    }
  }
}

const QUESTIONS = [
  "Не понимаю, откуда взялась двойка.", "Почему корень не подходит?", "Спросить про второй способ.", "Тут точно плюс?", "Можно решить через дискриминант?", "Забыл формулу, посмотреть теорию.",
  "Сошлось с ответом, но решение длиннее, чем на занятии. Так можно?", "Перерешать перед контрольной!", "Не успел, доделаю в субботу.", "Что делать, если знаменатель равен нулю? На занятии говорили, что такой корень надо выбросить, но я не уверен, что понял почему.",
];

const NEWS = ["Открыта запись", "Есть места в субботу", "Новое занятие", "Новая тема", "Расписание готово"];

function planDays(): void {
  // Questions and notes to the numbers he has met.
  for (const one of [...CLASS, ...STARRED]) {
    for (let index = CLASS.includes(one) ? between(8, 15) : between(0, 3); index > 0; index -= 1) {
      later(evening(between(one.from + 40, Math.max(one.from + 41, one.to))), () => {
        const rows = store.statuses.by("studentId", one.id).filter((row) => row.note === null && one.used.has(row.homeworkNumberId));
        if (rows.length > 0) return as(one.id).studentStudy.saveNumberNote(pick(rows).homeworkNumberId, pick(QUESTIONS));
      });
    }
  }

  // The bell is read every day or two; the rows of the demo keep their own dots.
  const readBell = (userId: string) => {
    for (const row of store.notifications.by("userId", userId)) if (row.readAt === null && !seeded.has(row.id)) store.notifications.update(row.id, { readAt: iso(time) });
  };
  for (const one of EVERYBODY) {
    for (let day = one.from + 1; day <= one.to; day += between(1, 4)) later(evening(day, 20, 21), () => readBell(one.id));
  }
  for (const id of [USER.anna, USER.igor]) for (let day = -360; day < 0; day += 1) later(evening(day, 21, 21), () => readBell(id));

  // Every few days the developer writes to those of the two classes whose bell is behind a hundred rows a year: his are the shortest rows there are.
  for (let day = -355; day < -3; day += 4) {
    if (openness(day) <= 0.3) continue;
    later(at(day, 13, 5), () => {
      const recipientIds = CLASS.map((one) => one.id).filter((id) => store.notifications.by("userId", id).length < (105 * (day + 359)) / 356);
      if (recipientIds.length > 0) return as(USER.dev).developer.broadcast({ title: pick(NEWS), body: "", toAll: false, recipientIds });
    });
  }

  // Who has signed in: the last three months, as long as the journal lives.
  for (let day = -AUDIT_RETENTION_DAYS + 1; day < 0; day += 1) {
    const ids = [USER.anna, ...(chance(0.7) ? [USER.igor] : []), ...(chance(0.3) ? [USER.dev] : [])];
    for (const id of ids) later(at(day, between(8, 13), between(0, 59)), () => ctx.audit.write({ category: "AUTH", action: "auth.login", actor: store.users.get(id)!, text: { key: "auth.login" } }));
    for (const one of shuffled(EVERYBODY).slice(0, between(1, 4))) {
      if (one.from < day && one.to >= day) later(evening(day, 15, 21), () => ctx.audit.write({ category: "AUTH", action: "auth.login", actor: store.users.get(one.id)!, text: { key: "auth.login" } }));
    }
  }
}

// ───────────────────────────── the end of the year ─────────────────────────────

const written = () => Array.from(storage.data).reduce((sum, [name, value]) => sum + name.length + value.length, 0);

/** The rows of the demo as they were seeded, but for the day an account was created: what the year has touched in passing — a reminder that went read — is put back. */
function restoreDemo(demo: MockSnapshot): void {
  for (const name of MOCK_TABLE_NAMES) {
    if (name === "users") continue;
    const table = store.table(name) as unknown as Table<{ id: string }>;
    for (const row of demo.tables[name]) if (JSON.stringify(table.get(row.id)) !== JSON.stringify(row)) table.upsert(row);
  }
}

async function closeYear(demo: MockSnapshot): Promise<void> {
  time = T0;
  // The people have gone home: no session of theirs, and no limit is used up.
  store.sessions.deleteWhere((row) => row.id.startsWith("year-"));
  store.limiterBuckets.deleteWhere(() => true);

  // The model of the mock calls itself «mock»; a real one has a name and a price.
  const model = store.settings.aiCheckModel;
  store.homeworkChecks.updateWhere((row) => row.modelUsed === "mock", { modelUsed: model });
  store.submissions.updateWhere((row) => row.modelUsed === "mock", { modelUsed: model });
  store.auditLogs.updateWhere((row) => row.model === "mock", () => {
    const inputTokens = between(2800, 7400);
    const outputTokens = between(240, 1100);
    return { model, inputTokens, outputTokens, costRub: estimateModelCostRub(model, inputTokens, outputTokens)?.toFixed(4) ?? null, durationMs: between(6000, 31_000) };
  });

  // The history of the marks begins eight weeks ago, the journal three months ago.
  const history = iso(T0 - HISTORY_SINCE_BEFORE_T0_MS);
  store.progressEvents.deleteWhere((row) => row.createdAt < history && !seeded.has(row.id));
  const since = iso(T0 - AUDIT_RETENTION_DAYS * DAY_MS);
  store.auditLogs.deleteWhere((row) => row.createdAt < since && !seeded.has(row.id));
  // What a «no» erases on the server is not here either.
  for (const student of ctx.q.allStudents()) ctx.consent.eraseIfDue(student.id, T0);

  // The requests a set was picked by were not kept at first: an old lesson has none, like `les_d1` of the demo.
  const kept = iso(FULL_SETS_SINCE);
  store.lessons.updateWhere((row) => !seeded.has(row.id) && row.startsAt !== null && row.startsAt < kept, { planParams: null });

  restoreDemo(demo);
  store.patchControls({ latency: { ...DEFAULT_MOCK_LATENCY } });
  // A school that has lived a year is not thrown away for being a day old.
  store.patchMeta({ autoReseed: false });
  await api.flush();

  // The marks of the numbers are most of the journal and the least of its use: the oldest of them go first.
  const isMark = (row: { action: string }) => Number(row.action === "progress.status");
  const own = store.auditLogs.filter((row) => !seeded.has(row.id)).sort((left, right) => isMark(right) - isMark(left) || left.createdAt.localeCompare(right.createdAt));
  const bytes = (rows: readonly unknown[]) => utf8ByteLength(JSON.stringify(rows));
  let journal = bytes(store.auditLogs.all());
  for (const row of own) {
    if (journal <= JOURNAL_ROOM && store.auditLogs.size <= JOURNAL_ROWS) break;
    journal -= bytes([row]);
    store.auditLogs.delete(row.id);
  }
  await api.flush();

  for (const name of MOCK_TABLE_NAMES) {
    const size = bytes(store.table(name).all());
    if (size > TABLE_ROOM) throw new Error(`${name}: ${Math.round(size / 1024)} KB, more than ${TABLE_ROOM / 1024}.`);
  }
  if (written() > ROOM) throw new Error(`${written()} characters, more than ${ROOM}.`);
}

function report(): void {
  const count = (list: readonly unknown[]) => String(list.length).padStart(4);
  for (const one of [...CLASS, ...STARRED]) {
    const homeworks = store.homeworks.by("studentId", one.id);
    const left = homeworks.filter((homework) => !ctx.q.isHomeworkCompleted(homework.id));
    const isAhead = (homework: (typeof homeworks)[number]) => homework.deadlineAt === null || Date.parse(homework.deadlineAt) >= T0;
    const lessons = ctx.q.lessonsOfStudent(one.id, "LESSON").filter((lesson) => ctx.q.lessonStatus(lesson) === "FINISHED");
    const bell = store.notifications.by("userId", one.id);
    console.log(
      `${one.name.padEnd(42)} ДЗ${count(homeworks)}, открыто${count(left.filter(isAhead))}, просрочено${count(left.filter((homework) => !isAhead(homework) && !ctx.q.isHandedIn(homework.id)))}, занятий${count(lessons)}, ` +
        `в колокольчике${count(bell)} (${bell.filter((row) => row.readAt === null).length} новых), звонков${count(store.parentCalls.by("studentId", one.id))}, вопросов${count(store.statuses.by("studentId", one.id).filter((row) => row.note !== null))}`,
    );
  }
  for (const { teacher } of TIMETABLE) {
    const lessons = ctx.q.lessonsOfTeacher(teacher, "LESSON").filter((lesson) => lesson.startsAt !== null);
    const past = lessons.filter((lesson) => Date.parse(lesson.startsAt!) + lesson.durationMinutes * MINUTE_MS < T0);
    const drafts = ctx.q.lessonsOfTeacher(teacher, "HOMEWORK");
    const issued = drafts.filter((draft) => ctx.q.participants(draft.id).every((participant) => participant.issuedAssignmentId !== null));
    console.log(`${store.users.get(teacher)!.name}: занятий прошло${count(past)}, впереди${count(lessons.filter((lesson) => Date.parse(lesson.startsAt!) > T0))}, черновиков выдано${count(issued)} из${count(drafts)}, избранных${count([...ctx.q.favoriteIds(teacher)])}`);
  }
  const sizes = new Map<string, number>();
  for (const [name, value] of storage.data) {
    const table = name.replace(/^.*:t:/, "").replace(/::.*$/, "");
    sizes.set(table, (sizes.get(table) ?? 0) + name.length + value.length);
  }
  console.log([...sizes].sort((left, right) => right[1] - left[1]).slice(0, 14).map(([name, size]) => `${name} ${Math.round(size / 1000)}k`).join(", "));
  console.log(`учеников ${store.users.by("role", "STUDENT").length}, тем ${store.topics.size}, номеров ${store.numbers.size}, записей журнала ${store.auditLogs.size}; всего ${written()} знаков`);
}

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("npx tsx tests/people/year.ts <out.json>");
  await api.ready();
  const demo = store.snapshot();
  for (const name of MOCK_TABLE_NAMES) for (const row of demo.tables[name]) seeded.add(row.id);

  fillBank();
  chooseTopics();
  invitePeople();
  planLessons();
  planHomework();
  planCalls();
  planDays();

  time = at(-410);
  for (let event = agenda.shift(); event; event = agenda.shift()) {
    // An evening of a slow teacher may run into the next event: the clock never goes back.
    time = Math.max(time, event.when);
    await event.act();
  }

  const failed = ctx.jobs.lastError();
  if (failed) throw failed.error;

  await closeYear(demo);
  report();
  writeFileSync(
    out,
    JSON.stringify({
      cookies: [],
      origins: [{ origin: "http://localhost:4900", localStorage: Array.from(storage.data, ([name, value]) => ({ name, value })) }],
      peopleNow: T0,
    }),
  );
}

void main();
