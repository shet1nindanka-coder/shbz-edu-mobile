/**
 * Demo personas — which login shows which state (docs/spec/09-data-i18n-math.md §2.5, 90-addendum-6 §9.3).
 * Listed on the "Demo data" screen of mock builds; a tap fills the login form. The notes are
 * developer-facing (that screen is not part of the product), hence plain English and not in a dictionary.
 */
import type { UserRole } from "@/api/types";

import { PINNED_LOGIN } from "../controls";
import { DEMO_PASSWORDS } from "./ids";

export type DemoPersona = {
  login: string;
  password: string;
  /** null for the pseudo-login that has no account behind it. */
  role: UserRole | null;
  /** Display name of the account ("" for the pseudo-login). */
  name: string;
  /** What signing in with this login demonstrates. */
  note: string;
};

const { developer, teacher, student } = DEMO_PASSWORDS;

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  { login: "ilya@example.com", password: student, role: "STUDENT", name: "Илья Смирнов", note: "The \"everything\" student: 10 homeworks in every attention rank and check state (one with two topics, numbers whose condition is only in the tasks PDF), yellow marks this week, streak 5 (best 9), notes, 15 notifications (one about a cancelled homework), an individual lesson and an open lesson tomorrow, the open lesson co-led by Анна and Игорь, an auto-titled lesson in 5 days, open lessons to sign up for." },
  { login: "polina@example.com", password: student, role: "STUDENT", name: "Полина Морозова", note: "A live lesson in progress with items in every state (the board is open); a homework with the photo batch limit reached; let into an open lesson." },
  { login: "artem@example.com", password: student, role: "STUDENT", name: "Артём Кузнецов", note: "Live lesson with the extra part unlocked and his own stroke on the board; a homework whose AI check is running right now." },
  { login: "kirill@example.com", password: student, role: "STUDENT", name: "Кирилл Зайцев", note: "Has not opened the live lesson; weak profile, two overdue homeworks (the developer's risk list, starred by the developer), streak 0." },
  { login: "maria@example.com", password: student, role: "STUDENT", name: "Мария Волкова", note: "Every homework completed (one photo batch sent after its deadline), streak broken; asked to join the running open lesson, declined from another; 23 notifications (the cap of 20)." },
  { login: "dasha@example.com", password: student, role: "STUDENT", name: "Даша Белова", note: "A lesson that starts 10 minutes after the seed (watch the entry open and the lesson begin), an auto-titled informatics lesson, one homework, a stale AI plan." },
  { login: "timur@example.com", password: student, role: "STUDENT", name: "Тимур Новиков", note: "Brand-new account: every student empty state." },
  { login: "teacher@example.com", password: teacher, role: "TEACHER", name: "Анна Петрова", note: "7 favourite students (every student is visible), open lessons (one co-led with Игорь), a live lesson with join requests and a board, lessons held today, 9 homework drafts, parent calls in every state." },
  { login: "teacher2@example.com", password: teacher, role: "TEACHER", name: "Игорь Соколов", note: "Second teacher: 3 favourites, co-leads Анна's lessons, an open lesson that is full, a lesson of his own with Вера in 3 days; the realtime stream is always refused — the app must work without it." },
  { login: "teacher3@example.com", password: teacher, role: "TEACHER", name: "Ольга Новикова", note: "No favourites and no lessons: lists open on «Все ученики»; the idle teacher of the statistics." },
  { login: "dev@example.com", password: developer, role: "DEVELOPER", name: "Разработчик ШБЗ", note: "Topics, accounts (2 starred students), read-only calls, lessons and schedule of everyone, dev panel with the server monitor, statistics (held lessons, risk list, AI) and a journal row in every section, parent-call reminders and service alerts." },
  { login: "egor@example.com", password: student, role: "STUDENT", name: "Егор Лебедев", note: "The password-change limiter is pinned: every valid attempt answers 429. Inactive for 18 days (risk list)." },
  { login: "sasha@example.com", password: student, role: "STUDENT", name: "Саша Ким", note: "The nearest homework fully solved and a later open one, 3 red numbers from today's co-led lesson (risk «notSolved»), only past lessons, parent calls by two teachers, a name with no guessable gender." },
  { login: "nikita@example.com", password: student, role: "STUDENT", name: "Никита Орехов", note: "One homework not started, no marks and no lessons: «Об ученике» waits; never started (risk list); starred by the developer." },
  { login: "zakhar@example.com", password: student, role: "STUDENT", name: "Захар Миронов", note: "Last active 75 days ago: «gone» in the statistics (counted, not listed)." },
  { login: "vera.g@example.com", password: student, role: "STUDENT", name: "Вера Гришина", note: "Three days old, no activity, a first lesson with Игорь in 3 days: a newcomer of the statistics, never reached by a parent call." },
  { login: PINNED_LOGIN, password: student, role: null, name: "", note: "No account: sign-in with this login is always rate-limited (\"try again in 7 minutes\")." },
];
