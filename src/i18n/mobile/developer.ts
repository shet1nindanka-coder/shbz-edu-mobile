// Mobile-only strings of the developer area (dev panel, server monitor, journal).
// Site texts stay in `dict.planner.devPanel`, `dict.planner.journal`, `dict.students.*`.
const ru = {
  panel: {
    refreshFailed: "Не удалось обновить данные панели. Показаны прежние значения."
  },
  // One short word for a quiet button; the full wording stays in its accessible name.
  short: {
    reset: "Сбросить"
  },
  status: {
    budgetA11y: "{name}: использовано {used} из {limit}",
    // The warning above the panel tabs: 80 % or more of today's AI runs of one kind. «Запуски», not «бюджет»: it is a number
    // of runs and was read as money (97-sync-developer §2.1).
    budgetSpent: "{name}: {percent} % запусков на сегодня",
    // The tile «Файлы в хранилище» in two columns of a phone; the site's full name is spoken.
    files: "Файлы"
  },
  // The «Сервер» block of the status tab: what the site shows on hover is a sheet on a phone (93-sync-developer §3.5.2).
  server: {
    min: "Минимум",
    max: "Максимум",
    last: "Последнее",
    // The time of the chart's last point next to the name; the value stands alone on the right.
    lastAt: "Последнее · {time}",
    stripSheetTitle: "Внешние проверки"
  },
  actions: {
    run: "Выполнить",
    resetBudgetTitle: "Сбросить счётчики запусков ИИ?",
    resetBudgetBody: "Обнулятся все четыре счётчика за сегодня: проверки ДЗ, сдачи на занятии, подбор и резюме.",
    unfreezeTitle: "Снять зависшие проверки?",
    unfreezeBody:
      "Проверки ДЗ и сдачи на занятии, которые ждут дольше 15 минут, станут неудавшимися — ученики запустят их заново."
  },
  broadcast: {
    pickStudents: "Выбрать учеников",
    // The send button carries the number of recipients instead of a sentence about them.
    sendCount: "Отправить · {n}",
    // The phone was offline at the press.
    notSent: "Рассылка не отправлена",
    // The connection went while it was being sent: it may have reached everybody. The line leads to the journal.
    noAnswer: "Ответа не было. Проверьте в журнале, ушла\u00a0ли\u00a0рассылка",
    openJournal: "Журнал"
  },
  settings: {
    rangeError: "Введите число от {min} до {max}",
    range: "от {min} до {max}",
    fixErrors: "Исправьте отмеченные поля",
    resetA11y: "Сбросить изменения",
    decrease: "Уменьшить: {label}",
    increase: "Увеличить: {label}",
    /** Spoken after a ± step: the focus stays on the button, so the new value is said. */
    stepped: "{label}: {value}"
  },
  journal: {
    resetFilters: "Сбросить фильтры",
    // A hand-made period of a link («За 14 дней» has no label on the site).
    periodForms: ["За {n} день", "За {n} дня", "За {n} дней"],
    refreshFailed: "Не удалось обновить журнал. Показаны прежние записи.",
    // The title of the «Выгрузить» menu carries the site's limit; its long hint does not fit a menu.
    exportLimit: "до {max} записей",
    exportFailed: "Не удалось выгрузить журнал. Попробуйте ещё раз."
  }
};

const en: typeof ru = {
  panel: {
    refreshFailed: "Could not refresh the panel data. Showing the previous values."
  },
  short: {
    reset: "Reset"
  },
  status: {
    budgetA11y: "{name}: {used} of {limit} used",
    budgetSpent: "{name}: {percent}% of today's runs",
    files: "Files"
  },
  server: {
    min: "Minimum",
    max: "Maximum",
    last: "Latest",
    lastAt: "Latest · {time}",
    stripSheetTitle: "External checks"
  },
  actions: {
    run: "Run",
    resetBudgetTitle: "Reset the AI run counters?",
    resetBudgetBody: "All four of today's counters are reset: homework checks, lesson submissions, selection and summaries.",
    unfreezeTitle: "Clear the stale checks?",
    unfreezeBody:
      "Homework checks and lesson submissions that have waited for more than 15 minutes will be marked as failed — students start them again."
  },
  broadcast: {
    pickStudents: "Choose students",
    sendCount: "Send · {n}",
    notSent: "Not sent",
    noAnswer: "No answer. Check the journal before sending again",
    openJournal: "Journal"
  },
  settings: {
    rangeError: "Enter a number from {min} to {max}",
    range: "from {min} to {max}",
    fixErrors: "Correct the marked fields",
    resetA11y: "Reset changes",
    decrease: "Decrease: {label}",
    increase: "Increase: {label}",
    stepped: "{label}: {value}"
  },
  journal: {
    resetFilters: "Reset filters",
    periodForms: ["For {n} day", "For {n} days"],
    refreshFailed: "Could not refresh the log. Showing the previous entries.",
    exportLimit: "up to {max} entries",
    exportFailed: "Could not export the log. Please try again."
  }
};

export const developer = { ru, en };
