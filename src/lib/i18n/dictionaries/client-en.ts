import type { ClientDictionary } from "@/lib/i18n/dictionary";
import { plannerEn } from "@/lib/i18n/dictionaries/planner";
import { scheduleEn } from "@/lib/i18n/dictionaries/schedule";
import { studentEn } from "@/lib/i18n/dictionaries/student";
import { studentsEn } from "@/lib/i18n/dictionaries/students";
import { topicsEn } from "@/lib/i18n/dictionaries/topics";
import { callEn } from "@/lib/i18n/dictionaries/call";
import { consentEn } from "@/lib/i18n/dictionaries/consent";
import { whiteboardEn } from "@/lib/i18n/dictionaries/whiteboard";

export const clientEn: ClientDictionary = {
  student: studentEn,
  topics: topicsEn,
  students: studentsEn,
  planner: plannerEn,
  schedule: scheduleEn,
  whiteboard: whiteboardEn,
  call: callEn,
  consent: consentEn,
  brand: {
    name: "ShBZ School",
    short: "ShBZ",
    sub: "School"
  },
  meta: {
    description: "ShBZ School platform: shared topics and materials, individual progress and homework for students.",
    ogLocale: "en_GB"
  },
  common: {
    save: "Save",
    retry: "Try again",
    home: "Home",
    moreActionsFor: "More actions: {name}",
    homeworkN: "Homework {n}",
    homeworkNTopic: "Homework {n} · {topic}",
    numberSign: "No. {n}",
    skipToContent: "Skip to content"
  },
  connection: {
    offline: "No connection to the server. Check your internet and try again.",
    offlineStudent: "No connection to the server. Check your internet and try again.",
    offlineAny: "No connection to the server. Check your internet and try again.",
    serverFailed: "The server returned an error — try again in a minute.",
    updatedTitle: "The site has been updated",
    updatedText:
      "A new version of the site is out, and this page still runs the old one — it needs a reload. Copy any unsaved text first.",
    reload: "Reload the page"
  },
  lessonTitle: {
    autoTitle: "{subject}, {weekday} {time}",
    subjects: { MATH: "Maths", INFORMATICS: "Computer science" }
  },
  roles: {
    STUDENT: "Student",
    TEACHER: "Teacher",
    DEVELOPER: "Developer"
  },
  status: {
    GREEN: { label: "solved", shortLabel: "Solved" },
    YELLOW: { label: "with mistakes", shortLabel: "With mistakes" },
    RED: { label: "not solved", shortLabel: "Not solved" }
  },
  passwordPolicy: {
    tooShort: "The password must be at least 8 characters long.",
    tooLong: "The password must be at most {max} characters long.",
    noLetter: "The password must contain at least one letter.",
    noDigit: "The password must contain at least one digit.",
    common: "This password is too common — choose another one."
  },
  progress: {
    statuses: { GREEN: "Solved", YELLOW: "With mistakes", RED: "Not solved", none: "Not marked" },
    sources: {
      teacher: "Teacher's mark",
      homework_check: "Homework check",
      lesson_teacher: "Lesson result by the teacher",
      lesson_check: "In-lesson check",
      lesson_end: "Lesson ended"
    },
    decisions: {
      changed: "Status changed",
      reaffirmed: "Mark confirmed again",
      unchanged: "Status already matches",
      uncertain: "The check was inconclusive",
      downgrade_blocked: "A homework check doesn't lower an achieved status",
      newer_status: "Kept the mark made after the check started",
      no_status: "This result doesn't change overall progress",
      lesson_result_preserved: "Kept the lesson result set earlier"
    }
  },
  nav: {
    sections: "Sections",
    menu: "Menu",
    settings: "Settings",
    logout: "Sign out",
    student: {
      overview: "overview",
      lesson: "lesson",
      homeworks: "homework",
      deadlines: "schedule",
      theory: "theory",
      info: "info"
    },
    teacher: {
      overview: "overview",
      topics: "topics",
      students: "students",
      lessons: "lessons",
      schedule: "schedule"
    },
    developer: {
      topics: "topics",
      accounts: "accounts",
      lessons: "lessons",
      schedule: "schedule",
      panel: "dev panel"
    }
  },
  login: {
    title: "Sign in",
    subtitle: "Sign in to your personal account",
    loginLabel: "Login",
    loginPlaceholder: "Login or email",
    passwordLabel: "Password",
    showPassword: "Show",
    hidePassword: "Hide",
    showPasswordAria: "Show password",
    hidePasswordAria: "Hide password",
    submit: "Sign in",
    submitting: "Signing in…",
    help: "Can't sign in? Contact your teacher:",
    rateLimitedFor: "Too many sign-in attempts. Try again in {minutes}.",
    minuteForms: ["{n} minute", "{n} minutes"],
    errors: {
      empty: "Enter your login and password.",
      invalid: "Wrong login or password.",
      database:
        "Could not sign you in — something broke on our side. Try again in a minute, and if it still fails, contact your teacher.",
      rateLimited: "Too many sign-in attempts. Wait a few minutes and try again."
    }
  },
  numberSearch: {
    placeholder: "Find a problem",
    studentFormat: "A problem number from your homework — digits only, e.g. 283005.",
    noResults: "No problem numbers start with {query}.",
    noResultsNear: "No problem numbers start with {query}. Similar ones:",
    digitsOnly: "Digits only: a problem number has no letters.",
    more: "There are more — the next digit narrows the list.",
    nearAria: "Similar problem numbers",
    level: "level {n}",
    aria: "Find a problem number and open its page",
    resultsAria: "Matching problem numbers",
    open: "Find a problem",
    openTitle: "Find a problem (“/”)",
    close: "Close search",
    keySelect: "select",
    keyOpen: "open",
    keyAnywhere: "search from any page"
  },
  shells: {
    pageErrorTitle: "Could not open the page",
    pageErrorDescription: "Something broke on our side. It usually passes within a minute — then the page can be reloaded.",
    reload: "Reload",
    errorTitle: "This section is temporarily unavailable",
    errorDescription:
      "Something went wrong while loading your account. Try again or go back to the home page.",
    loginErrorTitle: "Could not open the sign-in page",
    loginErrorDescription: "The sign-in page is temporarily unavailable. Try reloading or go back to the home page.",
    notFoundTitle: "Page not found",
    notFoundDescription: "This page may have been removed, or the link you followed is wrong."
  },
  legal: {
    title: "Documents",
    languageNote: "The documents are published in Russian.",
    version: "Version of {date}",
    allDocuments: "All documents",
    signIn: "Sign in",
    toCabinet: "To the dashboard",
    operator: {
      title: "Who runs the platform",
      inn: "INN (tax number)",
      ogrn: "OGRN (registration number)",
      address: "Address",
      privacyEmail: "Requests: personal data, complaints about content, rightsholder notices",
      contacts: "General enquiries"
    },
    footer: {
      documents: "Documents",
      privacy: "Personal data policy",
      terms: "Terms of use",
      navLabel: "Legal information"
    },
    documents: {
      privacy: "Personal data policy",
      terms: "Platform terms of use",
      consent: "Consent to personal data processing",
      recommendations: "Rules on recommendation technologies"
    },
    settings: {
      title: "Documents",
      termsAcceptedAt: "Terms accepted on {date}.",
      requests: "To find out what data is stored or ask for it to be deleted: {email}."
    },
    gate: {
      title: "Before you start",
      lead: "A short note on the rules for handling student data.",
      points: [
        "On the platform you see students' personal data: names, work, marks, notes and the log of calls to parents.",
        "This information must not be disclosed or used outside your work at the school.",
        "Notes about a student and the call log must not contain information about health or family circumstances.",
        "Do not write names in notes about a student or requests for problem selection: these texts are sent to the AI model, and the platform cannot cut out short forms such as “Vanya” or “Masha”."
      ],
      acceptTerms: "I accept the",
      termsLink: "Platform terms of use",
      pledge: "and undertake not to disclose student data",
      missing: "Tick the box to continue.",
      policyNote: "Details are in the",
      submit: "Continue",
      submitting: "Saving…",
      failed: "Could not save. Please try again.",
      logout: "Sign out"
    }
  },
  settings: {
    title: "Settings",
    notices: {
      infoUpdated: "Your personal information has been updated.",
      infoInvalid: "Enter a name for your profile.",
      infoSave: "Could not save your personal information. Please try again.",
      infoNameTaken: "That is the name of a teacher at the school. Please enter your own name.",
      infoRateLimited: "The name has been changed too often. Try again in 10 minutes.",
      passwordUpdated: "Your password has been updated.",
      passwordInvalid:
        "New password: at least 8 characters, must include letters and digits, and must not be too simple.",
      passwordMismatch: "The new password and its confirmation don't match.",
      passwordCurrent: "The current password is incorrect.",
      passwordRateLimited: "Too many password change attempts. Wait 15 minutes and try again.",
      passwordSave: "Could not update the password. Please try again.",
      passwordWeak: "Your current password is easy to guess: it is just a name and a few digits. Please change it now using the form below."
    },
    personalInfo: "Personal information",
    name: "Name",
    loginLabel: "Login",
    loginCopyLabel: "Login",
    nameHint: "This name is shown in lessons, homework and reports.",
    changePassword: "Change password",
    currentPassword: "Current password",
    newPassword: "New password",
    newPasswordPlaceholder: "8+ characters, letters and digits",
    repeatPassword: "Repeat the new password",
    updatePassword: "Update password",
    passwordHint: "You will need to sign in again on other devices."
  },
  interface: {
    title: "Interface",
    theme: {
      label: "Theme",
      hint: "System follows your device.",
      system: "System",
      systemShort: "System",
      light: "Light",
      dark: "Dark"
    },
    hints: {
      label: "Hints",
      hint: "Short explanations of forms and sections on every page.",
      on: "Shown",
      off: "Hidden"
    },
    timeZone: "Time zone: {zone} — from your device clock",
    language: {
      label: "Language",
      hint: "Interface language. Applies immediately on every page.",
      ru: "Русский",
      en: "English"
    }
  },
  studentHome: {
    title: "Your account",
    starter: {
      title: "Where to start",
      homework: "Your teacher will assign homework — it will appear here and in “My homework”.",
      openLessonsForms: [
        "Meanwhile you can sign up for an open lesson: there is {n} in the schedule.",
        "Meanwhile you can sign up for an open lesson: there are {n} in the schedule."
      ],
      noOpenLessons: "Open lessons appear in the schedule — you can sign up for them yourself.",
      schedule: "Open the schedule",
      theory: "Theory for each topic is in the “Theory” section."
    },
    progress: {
      title: "My progress",
      hint: "Topics where some of your problems are marked. Tap a topic to see its problems.",
      empty: "No marked problems yet. Once you solve problems in homework or in lessons, your topics will appear here, colour-coded.",
      statuses: { GREEN: "solved", YELLOW: "with mistakes", RED: "not solved", none: "not marked" },
      numberAria: "Problem {number}: {status}",
      barAria: "Solved {green}, with mistakes {yellow}, not solved {red}, not marked {none}"
    }
  },
  teacherHome: {
    title: "Teacher's account",
    next: {
      label: "Next lesson",
      labelLive: "In progress",
      today: "today",
      tomorrow: "tomorrow",
      inMinutes: "in {m} min",
      inHours: "in {h} h",
      inHoursMinutes: "in {h} h {m} min",
      live: "minute {elapsed} of {total}",
      atTime: "{day} at {time}",
      then: "Up next: {who} · {when}",
      laterToday: "Later today",
      moreToday: "More today: {n}",
      solo: "one-to-one",
      group: "group",
      minutes: "{n} min",
      studentForms: ["{n} student", "{n} students"],
      itemsForms: ["{n} problem in the plan", "{n} problems in the plan"],
      itemsEachForms: ["{n} problem each", "{n} problems each"],
      selecting: "selection: {ready} of {total} ready",
      selectingSolo: "AI is picking problems",
      selectionFailed: "selection failed\u00a0— add problems by hand",
      overdueChip: "Homework overdue",
      overdueSolo: "“{topic}”: {count} solved, was due {date}.",
      overdueCount: "{solved} of {total}",
      overdueHint: "You could start the lesson by going over it.",
      overdueGroupForms: ["for {n} student: {names}", "for {n} students: {names}"],
      andMore: "{names} and {n} more",
      openBoard: "Open board",
      backToLesson: "Back to the lesson",
      handout: "Handout PDF",
      emptyTitle: "No upcoming lessons",
      compose: "Compose a lesson"
    },
    attention: {
      title: "Needs attention",
      filterAria: "Queue filter",
      filterAll: "All",
      filterUrgent: "Urgent",
      shownForms: ["Showing {n} row", "Showing {n} rows"],
      shownPartForms: ["Showing {n} row of {total}", "Showing {n} rows of {total}"],
      showMore: "Show {n} more",
      overdueChip: "Homework overdue",
      overdueChipDays: "Homework overdue · {days}",
      dayForms: ["{n} day", "{n} days"],
      reviewChipForms: ["Needs review · {n} problem", "Needs review · {n} problems"],
      redChipForms: ["{n} not solved", "{n} not solved"],
      callsDueChip: "Time to call · {n}",
      callsOverdueChip: "Overdue · {n}",
      callsDueFact: "time to call: {n}",
      overdueOne: "“{topic}”: {count}",
      overdueCount: "{solved} of {total} solved",
      overdueManyForms: ["{n} overdue assignment", "{n} overdue assignments"],
      reviewForms: ["{n} problem to\u00a0review", "{n} problems to\u00a0review"],
      reviewLessonForms: ["{n} lesson problem to\u00a0review", "{n} lesson problems to\u00a0review"],
      redForms: ["{n} problem marked not solved", "{n} problems marked not solved"],
      inProgressForms: ["{n} assignment in progress", "{n} assignments in progress"],
      andMore: "{names} and {n} more",
      waiting: "The rest can wait: {names}.",
      waitingCalls: "parent calls",
      emptyTitle: "All caught up",
      emptyText: "No overdue homework, nothing to review, no unsolved problems; parent calls are on schedule.",
      callsTitle: "Parent calls"
    },
    pulse: {
      title: "Students",
      lessonToday: "lesson today at {time}",
      meta: "{n} done in 7 days · {last}",
      metaIdle: "active {last}",
      metaSr: "{n} solved in the last 7 days, last active {last}",
      today: "today",
      yesterday: "yesterday",
      daysAgoForms: ["{n} day ago", "{n} days ago"],
      longAgo: "over a month ago",
      noActivity: "no marks yet",
      redForms: ["{n} problem marked not solved", "{n} problems marked not solved"],
      streakForms: ["Streak: {n} day", "Streak: {n} days"],
      all: "Student list",
      showMore: "Show {n} more",
      shownPart: "Showing {shown} of {total}. Find the rest in the student list by name.",
      empty: "Your favourite students and students from your lessons in the coming week will appear here. Students you create are added to favourites automatically; star anyone else",
      addStudent: "Find or add a student"
    }
  }
};
