/**
 * Users (20), student profiles, favorites and portraits — docs/spec/09-data-i18n-math.md §2.3, 90-addendum-6 §6.6,
 * 91-sync-teacher-students §3.4, 93-sync-teacher-students §3.5, 93-sync-developer §3.4 and 96 WP-5. Students are shared:
 * there is no owner teacher and there are no groups; a staff member's starting list is his favorites (the
 * students he created or starred — the developer has them too since 93).
 */
import type { UserRole } from "@/api/types";
import { HOUR_MS } from "@/domain/moscow-time";

import type { FixtureBuilder } from "./builder";
import { PORTRAIT_RULES_SINCE } from "@/domain/student-portrait";

import { DEMO_PASSWORDS, USER, WEAK_DEMO_PASSWORD, userKey } from "./ids";

type UserSpec = {
  id: string;
  name: string;
  login: string;
  password: string;
  role: UserRole;
  /** Days before T0 the account was created; "today" = a few hours before the seed. */
  createdDaysAgo: number | "today";
  /** `undefined` = no `StudentProfile` row at all. */
  profile?: { speed: number | null; aiNote: string | null; portrait?: PortraitSpec };
};

/** `aiPortrait` / `portraitUpdatedAt` of the profile: written `msBeforeT0` before the seed, or at an absolute instant. */
type PortraitSpec = { text: string; msBeforeT0: number } | { text: string; at: Date };

const { developer, teacher, student } = DEMO_PASSWORDS;

const PORTRAITS = {
  ilya: [
    "Илья уверенно решает линейные и квадратные уравнения и быстро берётся за новые темы.",
    "Чаще всего ошибается в знаках, когда раскрывает скобки, и иногда не проверяет ответ подстановкой.",
    "Домашние задания сдаёт вовремя, на занятия приходит без опозданий.",
  ].join("\n\n"),
  maria: [
    "Мария решает задачи по квадратным уравнениям на среднем уровне.",
    "Ошибается в знаках и иногда в счёте, когда торопится.",
    "Домашние задания сдаёт, но не всегда до срока.",
  ].join("\n\n"),
  artem: "Старое резюме, написанное по прежним правилам.",
} as const;

const USERS: UserSpec[] = [
  { id: USER.dev, name: "Разработчик ШБЗ", login: "dev@example.com", password: developer, role: "DEVELOPER", createdDaysAgo: 200 },
  { id: USER.anna, name: "Анна Петрова", login: "teacher@example.com", password: teacher, role: "TEACHER", createdDaysAgo: 180 },
  { id: USER.igor, name: "Игорь Соколов", login: "teacher2@example.com", password: teacher, role: "TEACHER", createdDaysAgo: 90 },
  // No favorites and no lessons → the list opens on «Все ученики», favorites empty state.
  { id: USER.olga, name: "Ольга Новикова", login: "teacher3@example.com", password: teacher, role: "TEACHER", createdDaysAgo: 2 },
  {
    id: USER.ilya, name: "Илья Смирнов", login: "ilya@example.com", password: student, role: "STUDENT", createdDaysAgo: 120,
    // Written 2 days before T0 (after the current rules) with newer progress since → refreshed on open.
    profile: { speed: 6, aiNote: "Сильный, но торопится: ошибки в знаках.", portrait: { text: PORTRAITS.ilya, msBeforeT0: 2 * 24 * HOUR_MS } },
  },
  {
    id: USER.maria, name: "Мария Волкова", login: "maria@example.com", password: student, role: "STUDENT", createdDaysAgo: 120,
    // Fresh portrait (2 h old) → shown as is.
    profile: { speed: 5, aiNote: null, portrait: { text: PORTRAITS.maria, msBeforeT0: 2 * HOUR_MS } },
  },
  {
    id: USER.artem, name: "Артём Кузнецов", login: "artem@example.com", password: student, role: "STUDENT", createdDaysAgo: 35,
    // Written before `PORTRAIT_RULES_SINCE` → outdated: hidden and rewritten.
    profile: { speed: 8, aiNote: "Быстро считает, но пропускает проверку ОДЗ.", portrait: { text: PORTRAITS.artem, at: new Date(PORTRAIT_RULES_SINCE.getTime() - 24 * HOUR_MS) } },
  },
  {
    id: USER.polina, name: "Полина Морозова", login: "polina@example.com", password: student, role: "STUDENT", createdDaysAgo: 60,
    profile: { speed: 5, aiNote: "Аккуратная, теряется в длинных выкладках." },
  },
  {
    id: USER.kirill, name: "Кирилл Зайцев", login: "kirill@example.com", password: student, role: "STUDENT", createdDaysAgo: 95,
    profile: { speed: 3, aiNote: "Нужны короткие шаги и повтор формул." },
  },
  {
    // Speed not set → `dict.planner.lessonCreateForm.speedNotSet`.
    id: USER.dasha, name: "Даша Белова", login: "dasha@example.com", password: student, role: "STUDENT", createdDaysAgo: 5,
    profile: { speed: null, aiNote: "Индивидуальные занятия, готовится к контрольной." },
  },
  // Brand-new account without a profile row and with nothing assigned → every student empty state.
  { id: USER.timur, name: "Тимур Новиков", login: "timur@example.com", password: student, role: "STUDENT", createdDaysAgo: "today" },
  {
    id: USER.sofia, name: "Софья Орлова", login: "sofia@example.com", password: student, role: "STUDENT", createdDaysAgo: 40,
    profile: { speed: 7, aiNote: null },
  },
  {
    id: USER.egor, name: "Егор Лебедев", login: "egor@example.com", password: student, role: "STUDENT", createdDaysAgo: 40,
    profile: { speed: 4, aiNote: null },
  },
  // An ordinary student nobody has starred (found only through «Все ученики» or the search). His password is made from
  // the login → `passwordWeak` at sign-in (95-sync-shell §2.3).
  { id: USER.orphan, name: "Лев Без-Учителя", login: "lev@example.com", password: WEAK_DEMO_PASSWORD, role: "STUDENT", createdDaysAgo: 15 },
  // ── 93 sync. A name the gender guesser cannot classify («активность: …»); ≥ 3 RED in two weeks (risk «не решено»),
  // a solved homework before an open one, only past lessons, calls by two teachers. 55 days old: the first marks of
  // «Показательные уравнения» are 50 days old (progress.ts).
  {
    id: USER.sasha, name: "Саша Ким", login: "sasha@example.com", password: student, role: "STUDENT", createdDaysAgo: 55,
    profile: { speed: 5, aiNote: null },
  },
  // Created and starred by the developer a month ago; one homework, never started (risk «не начинал», no work facts).
  { id: USER.nikita, name: "Никита Орехов", login: "nikita@example.com", password: student, role: "STUDENT", createdDaysAgo: 30 },
  // Last activity 75 days ago: counted as «пропал», not listed in the risk list.
  {
    id: USER.zakhar, name: "Захар Миронов", login: "zakhar@example.com", password: student, role: "STUDENT", createdDaysAgo: 100,
    profile: { speed: 4, aiNote: null },
  },
  // Created by Игорь three days ago, nothing done yet (statistics «новички»); his lesson in three days.
  {
    id: USER.vera, name: "Вера Гришина", login: "vera.g@example.com", password: student, role: "STUDENT", createdDaysAgo: 3,
    profile: { speed: null, aiNote: null },
  },
  // ── 100 sync. A teacher created this morning who has not accepted the rules yet: signing in leads to `auth.terms`.
  { id: USER.svetlana, name: "Светлана Громова", login: "teacher4@example.com", password: teacher, role: "TEACHER", createdDaysAgo: "today" },
  // ── 95 sync. The full namesake of Егор: wherever a student is chosen by name, both rows show the login. Created by
  // Анна, starred by nobody on purpose (the favorites counts do not move); no profile, homework, lessons or calls.
  { id: USER.egor2, name: "Егор Лебедев", login: "lebedev.egor2@example.com", password: student, role: "STUDENT", createdDaysAgo: 12 },
];

export function addPeople(b: FixtureBuilder): void {
  for (const spec of USERS) {
    const createdAt = spec.createdDaysAgo === "today" ? b.earlierToday(3 * HOUR_MS) : b.at(-spec.createdDaysAgo, 10, 30);
    b.add("users", {
      id: spec.id,
      name: spec.name,
      email: spec.login,
      role: spec.role,
      createdAt,
      updatedAt: createdAt,
      password: spec.password,
    });
    if (spec.profile) {
      const portrait = spec.profile.portrait;
      b.add("profiles", {
        id: `prof_${userKey(spec.id)}`,
        userId: spec.id,
        subject: "MATH",
        grade: null,
        levelScore: null,
        placedAt: null,
        speed: spec.profile.speed,
        aiNote: spec.profile.aiNote,
        aiPortrait: portrait?.text ?? null,
        portraitUpdatedAt: portrait ? ("at" in portrait ? portrait.at.toISOString() : b.rel(-portrait.msBeforeT0)) : null,
        createdAt,
        updatedAt: createdAt,
      });
    }
  }

  // Favorites (`TeacherFavoriteStudent`): a teacher's own students are starred when he creates them.
  for (const studentId of [USER.ilya, USER.maria, USER.artem, USER.polina, USER.kirill, USER.dasha, USER.timur]) {
    b.favorite(USER.anna, studentId, b.at(-100, 11));
  }
  for (const studentId of [USER.sofia, USER.egor]) b.favorite(USER.igor, studentId, b.at(-40, 11));
  b.favorite(USER.igor, USER.vera, b.at(-3, 10, 31));
  // The developer's own stars (93-sync-teacher-students §2.2): his accounts and calls open on «★ Избранные».
  // Added after the teachers' stars, so a homework's default issuer stays the teacher.
  b.favorite(USER.dev, USER.nikita, b.at(-30, 10, 31));
  b.favorite(USER.dev, USER.kirill, b.at(-6, 11));
}
