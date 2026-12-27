// Display titles of screens for app bars: the section name with a capital letter (`m.shell.tabs`), since
// `dict.nav.*` is lower-case by design. A screen that is not a section falls back to its section.
import type { ScreenId } from "@/api/types";
import type { MobileDictionary } from "@/i18n/mobile";

type TabTitles = MobileDictionary["shell"]["tabs"];

const TITLE_KEY: Record<ScreenId, keyof TabTitles> = {
  "auth.launch": "overview",
  "auth.login": "overview",
  "auth.terms": "settings",
  "legal.index": "settings",
  "legal.document": "settings",
  "shell.notifications": "settings",
  "shell.settings": "settings",
  "shell.numberSearch": "settings",
  "shared.fileViewer": "settings",
  // The board, its PDF and the call belong to a lesson: «Занятие» until the screen shows its own header.
  "board.main": "lesson",
  "board.pdf": "lesson",
  "lessonCall.main": "lesson",
  "student.home": "overview",
  "student.lesson": "lesson",
  "student.homeworks": "homeworks",
  "student.homework": "homeworks",
  "student.deadlines": "deadlines",
  "student.theory": "theory",
  "student.info": "info",
  "student.number": "theory",
  "teacher.home": "overview",
  "teacher.students": "students",
  "teacher.consents": "students",
  "teacher.student.about": "students",
  "teacher.student.review": "students",
  "teacher.student.assign": "students",
  "teacher.student.lessons": "students",
  "content.topics": "topics",
  "content.topic": "topics",
  "content.topicEdit": "topics",
  "content.number": "topics",
  "planner.lessons": "lessons",
  "planner.drafts": "drafts",
  "planner.schedule": "schedule",
  "planner.lessonNew": "lessons",
  "planner.lessonBoard": "lessons",
  "planner.draftNew": "lessons",
  "planner.draftBoard": "lessons",
  "calls.list": "calls",
  "developer.accounts": "accounts",
  "stats.main": "statistics",
  "stats.students": "statistics",
  "developer.panel": "panel",
  "developer.journal": "journal",
};

/** Capitalised section title of a screen, e.g. "Занятия" for every planner screen. */
export function screenTitle(screen: ScreenId, titles: TabTitles): string {
  return titles[TITLE_KEY[screen]];
}
