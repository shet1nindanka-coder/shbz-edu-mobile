/**
 * Demo personas — which login shows which state (docs/spec/09-data-i18n-math.md §2.5, 90-addendum-6 §9.3).
 * Listed on the "Demo data" screen of mock builds; a tap fills the login form. The notes are
 * developer-facing (that screen is not part of the product), hence plain English and not in a dictionary.
 */
import type { UserRole } from "@/api/types";

import { PINNED_LOGIN } from "../controls";
import { DEMO_PASSWORDS, WEAK_DEMO_PASSWORD } from "./ids";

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
  { login: "ilya@example.com", password: student, role: "STUDENT", name: "Илья Смирнов", note: "The \"everything\" student: 10 homeworks in every attention rank and check state (one with two topics, numbers whose condition is only in the tasks PDF), yellow marks this week, streak 5 (best 9), notes, 17 notifications (one about a cancelled homework, one about a cancelled lesson that was assigned to him, one about the PDF of a board), an individual lesson and an open lesson tomorrow, the open lesson co-led by Анна and Игорь, an auto-titled lesson in 5 days, open lessons to sign up for. A formula in the answer and the comment of a check (overdue homework, № 118)." },
  { login: "polina@example.com", password: student, role: "STUDENT", name: "Полина Морозова", note: "A live lesson in progress with items in every state, one solution accepted without the AI check (it waits for the teacher); its board is open with a sheet of her own — a condition card and her lines under it — and a second one she has added, and so is its video call; two board PDFs of past lessons; a homework with the photo batch limit reached; let into an open lesson." },
  { login: "artem@example.com", password: student, role: "STUDENT", name: "Артём Кузнецов", note: "Live lesson with the extra part unlocked, a sheet of his own on its board with a condition card and his stroke, the video call of the running lesson is open; a homework whose AI check is running right now; up a level in «Показательные уравнения» this month." },
  { login: "kirill@example.com", password: student, role: "STUDENT", name: "Кирилл Зайцев", note: "Nobody has said anything about the AI yet, his parent has had the link since yesterday: he is asked about it as he comes in, over whatever page he opens. Has not opened that lesson, whose video call is open; weak profile, the developer's risk list, starred by the developer, streak 0." },
  { login: "maria@example.com", password: student, role: "STUDENT", name: "Мария Волкова", note: "Every homework completed (one photo batch sent after its deadline), streak broken; asked to join the running open lesson, declined from another; 23 notifications (the cap of 20)." },
  { login: "dasha@example.com", password: student, role: "STUDENT", name: "Даша Белова", note: "A lesson that starts 10 minutes after the seed (watch the entry open and the lesson begin), an auto-titled informatics lesson, a stale AI plan; one homework, checked: the comment of № 113 names the answer, so she reads the general words instead." },
  { login: "timur@example.com", password: student, role: "STUDENT", name: "Тимур Новиков", note: "Brand-new account: every student empty state. Has allowed the AI himself." },
  { login: "teacher@example.com", password: teacher, role: "TEACHER", name: "Анна Петрова", note: "7 favourite students (every student is visible), open lessons (one co-led with Игорь), a live lesson with join requests and a board, the open video call of the running lesson, board PDFs of two past lessons, lessons held today, 9 homework drafts, parent calls in every state." },
  { login: "teacher2@example.com", password: teacher, role: "TEACHER", name: "Игорь Соколов", note: "Second teacher: 3 favourites, co-leads Анна's lessons, a running lesson of his own where Софья has waited for his marks and Лев has no numbers yet, five more lessons later today (the overview's «Дальше сегодня»), an open lesson that is full, a lesson with Вера in 3 days; the realtime stream is always refused — the app must work without it." },
  { login: "teacher3@example.com", password: teacher, role: "TEACHER", name: "Ольга Новикова", note: "No favourites and no lessons: lists open on «Все ученики»; the idle teacher of the statistics." },
  { login: "teacher4@example.com", password: teacher, role: "TEACHER", name: "Светлана Громова", note: "Created today and has not accepted the rules of the platform: signing in opens them instead of the overview, every other method answers 403 until then." },
  { login: "sofia@example.com", password: student, role: "STUDENT", name: "Софья Орлова", note: "Her parent switched the AI off at minute 12 of Игорь's running lesson: what she has handed in since waits for the teacher, the mark before it is the AI's." },
  { login: "dev@example.com", password: developer, role: "DEVELOPER", name: "Разработчик ШБЗ", note: "Topics, accounts (2 starred students), read-only calls, lessons and schedule of everyone, lessons he leads himself (one held, an open one in 2 days), dev panel with the server monitor, statistics (hours of the leaders, topics and levels, who needs attention, AI) and a journal row in every section, one parent-call summary («4 students, 1 overdue» after the first look into the bell) and service alerts." },
  { login: "egor@example.com", password: student, role: "STUDENT", name: "Егор Лебедев", note: "The password-change limiter is pinned: every valid attempt answers 429. Inactive for 18 days (risk list). Has a full namesake (lebedev.egor2@example.com): both rows show the login." },
  { login: "sasha@example.com", password: student, role: "STUDENT", name: "Саша Ким", note: "The nearest homework fully solved and a later open one, 3 red numbers from today's co-led lesson (risk «notSolved») and a fourth accepted there without the AI check, only past lessons, parent calls by two teachers, a name with no guessable gender. Switched the AI off himself an hour ago although his parent allows it: he may turn it on again, and what it wrote is still there." },
  { login: "nikita@example.com", password: student, role: "STUDENT", name: "Никита Орехов", note: "One homework not started, no marks and no lessons: «Об ученике» waits; never started (risk list); starred by the developer." },
  { login: "zakhar@example.com", password: student, role: "STUDENT", name: "Захар Миронов", note: "Last active 75 days ago: «gone» in the statistics (counted, not listed); excused from Игорь's running lesson." },
  { login: "vera.g@example.com", password: student, role: "STUDENT", name: "Вера Гришина", note: "Three days old, no activity, a first lesson with Игорь in 3 days: a newcomer of the statistics, never reached by a parent call." },
  { login: "lev@example.com", password: WEAK_DEMO_PASSWORD, role: "STUDENT", name: "Лев Без-Учителя", note: "The student without the AI (the school switched it off: he is not 14 yet): his homeworks in every state — sent with 25 photos before the deadline, sent after it, checked by the teacher with a red number and an unread notice, not begun. Old password made from the login: sign-in opens the settings with the request to change it. In Игорь's running lesson without a single number yet." },
  { login: PINNED_LOGIN, password: student, role: null, name: "", note: "No account: sign-in with this login is always rate-limited (\"try again in 7 minutes\")." },
];
