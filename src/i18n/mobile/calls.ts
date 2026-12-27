// Mobile-only strings of the parent-calls area. Site texts stay in `dict.planner.calls`.
// Call comments are personal data: never put them into a notification, a log line or a share sheet.
const ru = {
  // A row of the list is one pressable element: `…Aria` is the start of its spoken name — what a press opens.
  row: {
    recordAria: "Записать звонок: {name}",
    historyAria: "История ({n}) — звонки родителям: {name}",
    historyEmptyAria: "Звонков ещё не было: {name}",
    // The chip of a row in one word; the site's «Пора позвонить» / «Просрочено» stay in the spoken name.
    due: "пора",
    overdue: "просрочено",
    // The parents were never reached, and nobody has tried since. Whom — it is the only place of the page that says it: a new teacher took
    // «Звонки» for calls to the students.
    never: "родителям не звонили",
    // An unanswered try after the last talk: «не дозвонились сегодня», «не дозвонились 10 дней назад».
    noAnswer: "не дозвонились {ago}",
    // Something is typed about a call to these parents, or it was sent without an answer: the journal does not have it.
    unsaved: "звонок не записан"
  },
  // The button of the list: «★ Избранные» is the name of the shorter list next door («Ученики»), here the students of the week's
  // lessons are in it too. The sheet has the whole phrase.
  scopeShort: "★ и занятия",
  list: {
    // Under the list, a hint: when «пора» and «просрочено» come.
    rule: "Звоним раз в {due} дней, новому ученику — в первый месяц; через {overdue} дней — «просрочено»"
  },
  // The name over a call, and «Сводка» in its sheet, spoken.
  openSummaryOf: "Открыть сводку: {name}",
  form: {
    // The privacy promise next to the lock of the comment field (the site's label is just «Комментарий»). The
    // journal is shared by every teacher (and read by the developer); students and parents never see it.
    staffOnly: "только для учителей",
    attemptHint: "Неудачная попытка не сбрасывает напоминание.",
    // Without an answer. The site's line sends the teacher to look at the connection, and stays after it is back.
    notSaved: "Звонок не сохранён. Попробуйте ещё раз."
  },
  log: {
    // Spoken when the record form closes on the saved call (the row changes where it stands; no banner).
    saved: "Звонок записан"
  },
  history: {
    // Spoken name of «Показать ещё»: what it loads and the position in the log.
    shownOf: "Показано {shown} из {total}",
    showEarlier: "Показать более ранние",
    loadFailed: "Не удалось загрузить более ранние звонки. Попробуйте ещё раз.",
    // The mark of an unanswered call; a call that reached the parents needs no word.
    noAnswer: "не дозвонились"
  },
  empty: {
    // Spoken name of the button under the empty state: it opens the section the site's sentence links to.
    openSection: "Открыть раздел «{section}»"
  }
};

const en: typeof ru = {
  row: {
    recordAria: "Log a call: {name}",
    historyAria: "History ({n}) — parent calls: {name}",
    historyEmptyAria: "No calls yet: {name}",
    due: "call",
    overdue: "overdue",
    never: "parents never called",
    noAnswer: "no answer {ago}",
    unsaved: "call not logged"
  },
  scopeShort: "★ + lessons",
  list: {
    rule: "A call every {due} days, a new student within the first month; after {overdue} days it is overdue"
  },
  openSummaryOf: "Open the summary: {name}",
  form: {
    staffOnly: "teachers only",
    attemptHint: "A failed attempt does not reset the reminder.",
    notSaved: "The call was not saved. Please try again."
  },
  log: {
    saved: "Call logged"
  },
  history: {
    shownOf: "Showing {shown} of {total}",
    showEarlier: "Show earlier calls",
    loadFailed: "Could not load earlier calls. Try again.",
    noAnswer: "no answer"
  },
  empty: {
    openSection: "Open the “{section}” section"
  }
};

export const calls = { ru, en };
