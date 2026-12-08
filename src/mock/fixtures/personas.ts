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
  { login: "ilya@example.com", password: student, role: "STUDENT", name: "Илья Смирнов", note: "The \"everything\" student: 10 homeworks in every attention rank and check state (one with two topics), streak 5 (best 9), notes, 11 notifications, an individual lesson and an open lesson tomorrow, open lessons to sign up for." },
  { login: "polina@example.com", password: student, role: "STUDENT", name: "Полина Морозова", note: "A live lesson in progress with items in every state; a homework with the photo batch limit reached." },
  { login: "artem@example.com", password: student, role: "STUDENT", name: "Артём Кузнецов", note: "Live lesson with the extra part unlocked; a homework whose AI check is running right now." },
  { login: "kirill@example.com", password: student, role: "STUDENT", name: "Кирилл Зайцев", note: "Has not opened the live lesson; weak profile, overdue homeworks, streak 0." },
  { login: "maria@example.com", password: student, role: "STUDENT", name: "Мария Волкова", note: "Every homework completed, streak broken; asked to join the running open lesson; 22 notifications (the cap of 20)." },
  { login: "dasha@example.com", password: student, role: "STUDENT", name: "Даша Белова", note: "A lesson that starts 10 minutes after the seed (watch the entry open and the lesson begin), one homework, a stale AI plan." },
  { login: "timur@example.com", password: student, role: "STUDENT", name: "Тимур Новиков", note: "Brand-new account: every student empty state." },
  { login: "teacher@example.com", password: teacher, role: "TEACHER", name: "Анна Петрова", note: "7 favourite students (every student is visible), open lessons (one co-led with Игорь), a live lesson with join requests, 9 homework drafts, parent calls in every state." },
  { login: "teacher2@example.com", password: teacher, role: "TEACHER", name: "Игорь Соколов", note: "Second teacher: 2 favourites, co-leads Анна's lessons, an open lesson that is full; the realtime stream is always refused — the app must work without it." },
  { login: "teacher3@example.com", password: teacher, role: "TEACHER", name: "Ольга Новикова", note: "No favourites and no lessons: lists open on «Все ученики»." },
  { login: "dev@example.com", password: developer, role: "DEVELOPER", name: "Разработчик ШБЗ", note: "Topics, accounts, read-only calls, lessons and schedule of everyone, dev panel with statistics and journal, parent-call reminders and service alerts." },
  { login: "egor@example.com", password: student, role: "STUDENT", name: "Егор Лебедев", note: "The password-change limiter is pinned: every valid attempt answers 429." },
  { login: PINNED_LOGIN, password: student, role: null, name: "", note: "No account: sign-in with this login is always rate-limited (\"try again in 7 minutes\")." },
];
