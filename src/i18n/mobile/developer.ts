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
    files: "Файлы",
    // The site's «Занятий идёт» is not how many go by the timetable (the statistics count those): it is how many are open for work.
    lessonsOpen: "Занятий открыто",
    lessonsOpenHint: "вход с 5 мин до начала и 20 мин после конца",
    // The fold of a phone over the tiles with their charts.
    metrics: "Процессор, память, диск"
  },
  // The row «ИИ» of the states, and what a failed call of it means (`aiFailureText`).
  ai: {
    title: "ИИ",
    failures: "Сбоев: {n}",
    quiet: "Без сбоев за сутки",
    off: "Выключен",
    unknown: "нет данных",
    quota: "Кончилась квота у поставщика ИИ: пополните счёт",
    rateLimit: "Поставщик ИИ ограничил частоту запросов: пройдёт само",
    timeout: "ИИ не ответил вовремя",
    down: "У поставщика ИИ сбой"
  },
  // The «Сервер» block of the status tab: what the site shows on hover is a sheet on a phone (93-sync-developer §3.5.2).
  server: {
    min: "Минимум",
    max: "Максимум",
    last: "Последнее",
    // The time of the chart's last point next to the name; the value stands alone on the right.
    lastAt: "Последнее · {time}",
    stripSheetTitle: "Внешние проверки",
    // An incident as a sentence: «3 из 35 узлов» did not say whether three worked or three failed.
    worst: "В худший момент сайт открывался из {ok} мест проверки из\u00a0{total}: Россия {ruOk} из\u00a0{ruTotal}, за границей {abroadOk} из\u00a0{abroadTotal}",
    over: "Прошло само, длилось {duration}",
    // One that is not over, «началось сегодня, 03:10»: «с {from}» of the site takes a date alone.
    since: "началось {from}",
    ongoing: "Продолжается"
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
    // The main button while there is no title: it puts the cursor there.
    writeTitle: "Написать заголовок",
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
    stepped: "{label}: {value}",
    // In the question before a shorter term of the photos.
    retentionPolicy: "Срок изменится и в Политике, которую читают родители."
  },
  journal: {
    resetFilters: "Сбросить фильтры",
    // A hand-made period of a link («За 14 дней» has no label on the site).
    periodForms: ["За {n} день", "За {n} дня", "За {n} дней"],
    refreshFailed: "Не удалось обновить журнал. Показаны прежние записи.",
    // The title of the «Выгрузить» menu carries the site's limit; its long hint does not fit a menu.
    exportLimit: "до {max} записей",
    exportFailed: "Не удалось выгрузить журнал. Попробуйте ещё раз.",
    // A row about a mark: whose, of which number, and what has become of it.
    markSame: "{target} · отметка не изменилась",
    markChanged: "{target} · {from} → {to}"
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
    files: "Files",
    lessonsOpen: "Lessons open",
    lessonsOpenHint: "open to join from 5 min before the start to 20 min after the end",
    metrics: "CPU, memory, disk"
  },
  ai: {
    title: "AI",
    failures: "Failures: {n}",
    quiet: "No failures in 24 h",
    off: "Switched off",
    unknown: "no data",
    quota: "The AI provider's quota has run out: top up the account",
    rateLimit: "The AI provider limits the request rate: it will pass by itself",
    timeout: "The AI did not answer in time",
    down: "The AI provider has an outage"
  },
  server: {
    min: "Minimum",
    max: "Maximum",
    last: "Latest",
    lastAt: "Latest · {time}",
    stripSheetTitle: "External checks",
    worst: "At worst the site opened from {ok} of {total} test points: Russia {ruOk} of {ruTotal}, abroad {abroadOk} of {abroadTotal}",
    over: "Over by itself, lasted {duration}",
    since: "since {from}",
    ongoing: "Still going on"
  },
  actions: {
    run: "Run",
    resetBudgetTitle: "Reset the AI run counters?",
    resetBudgetBody: "All four of today's counters are reset: homework checks, lesson submissions, selection and summaries.",
    unfreezeTitle: "Unfreeze the stuck checks?",
    unfreezeBody:
      "Homework checks and lesson submissions that have waited for more than 15 minutes will be marked as failed — students start them again."
  },
  broadcast: {
    pickStudents: "Choose students",
    writeTitle: "Write a title",
    sendCount: "Send · {n}",
    notSent: "Not sent",
    noAnswer: "No answer. Check the log before sending again",
    openJournal: "Log"
  },
  settings: {
    rangeError: "Enter a number from {min} to {max}",
    range: "from {min} to {max}",
    fixErrors: "Correct the marked fields",
    resetA11y: "Reset changes",
    decrease: "Decrease: {label}",
    increase: "Increase: {label}",
    stepped: "{label}: {value}",
    retentionPolicy: "The term in the policy parents read changes too."
  },
  journal: {
    resetFilters: "Reset filters",
    periodForms: ["Last {n} day", "Last {n} days"],
    refreshFailed: "Could not refresh the log. Showing the previous entries.",
    exportLimit: "up to {max} entries",
    exportFailed: "Could not export the log. Please try again.",
    markSame: "{target} · mark unchanged",
    markChanged: "{target} · {from} → {to}"
  }
};

export const developer = { ru, en };
