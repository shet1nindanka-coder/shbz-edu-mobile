// Mobile-only strings of the teacher area (overview, students, homework review, assigning, reports).
// Site texts stay in `dict.students.*` and `dict.teacherHome`. Most of what is here is spoken, not shown:
// the screens follow the text diet (docs/design/glass-over-paper.md §1a) and keep the words they cut in
// accessibility labels.
const ru = {
  // Overview (`teacher.home`): the nearest lesson, who needs attention, everybody's progress.
  home: {
    // The student's word for the same page: «Открыть доску» led to a page that has another «Доска» on it.
    openBoard: "Перейти к занятию",
    openBoardOf: "Перейти к занятию: {title}, {when}",
    // The running lesson: until when it goes («Идёт» alone says neither how much is left nor that it is the right one).
    liveUntil: "Идёт до {time}",
    // The second lesson that is on, in the column of the times: «Идёт» stands right above.
    until: "до {time}",
    // «17:40–18:25» of «Дальше сегодня», spoken.
    spanSpoken: "{start}, до {end}",
    // In place of «Дальше: …» and «Дальше сегодня» when one of them begins before the lesson of the card: an open one nobody has signed up for.
    alsoToday: "Ещё сегодня: {who} · {when}",
    alsoTodayTitle: "Ещё сегодня",
    // The button in the title of «Требует внимания», the word of the chips it leaves. Spoken it says how much there is.
    reviewOnly: "На проверку",
    reviewOnlySpoken: "На проверку. Только те, кто ждёт: {students}, {numbers}",
    // «Звонки родителям» of two kinds: who of the names is overdue (the chip counts them) and whom it is time to call.
    callsOverdue: "просрочено:\u00a0{names}",
    callsDue: "пора:\u00a0{names}",
    // A row of «Ученики» (the site's «{n} за 7 дней · {last}» — thirteen of what?): green and yellow together, «решено» is green alone.
    pulseMeta: "засчитано {n} за 7 дней · {last}",
    // Nobody is there yet; the site's four lines about how somebody gets there are spoken.
    pulseEmpty: "Здесь будут ваши ученики"
  },
  // Students list (`teacher.students`): wording the site does not have, and touch wording for its "click" hints.
  students: {
    // «Открыть» of the tablet summary: its accessible name says whose card.
    openCardOf: "Открыть карточку: {name}",
    copyHint: "Нажмите, чтобы скопировать",
    empty: "Учеников пока нет",
    // Beside the list, of a student whose homework is all done: the site's sentence is said to the student.
    allDone: "Все ДЗ выполнены",
    // A star taken off on «Избранные»: the row is a thumb's width from it, and it went without a word.
    unstarred: "Убрали из избранных: {name}",
    // The same place when the star was not saved.
    notStarred: "Не добавили в избранные: {name}",
    notUnstarred: "Не убрали из избранных: {name}",
    // Short banners above the list / on the card: the site's two-sentence notices are cut. By name: of two added in a row the second
    // read as the first.
    created: "Ученик добавлен: {name}",
    // Without an answer; the site's line sends a teacher to look at PostgreSQL.
    notCreated: "Не удалось добавить ученика. Попробуйте ещё раз.",
    // After «Готово» of the new password: whose it was.
    passwordChanged: "Пароль обновлён: {name}",
    // The heading of the sheet where it is changed, and of the card with the result.
    newPasswordOf: "Новый пароль: {name}",
    // The same card of a new account, a student's or a teacher's.
    accountOf: "Аккаунт создан: {name}",
    // The first line of what is copied and shared: the three bare lines did not tell a mother what they are from.
    messageHead: "ШБЗ Школа, приложение и сайт. Вход: {name}",
    // The caption of a row, {lesson} — «занятие завтра в 16:00»: it is with another teacher, and one read it as his own.
    notYours: "{lesson}, не у вас",
    // The star of the list in the «⋯» of the card, and the banner that answers.
    addStar: "В избранные",
    removeStar: "Убрать из избранных",
    starred: "В избранных: {name}",
    // The one line of the credentials sheet: after «Готово» the password cannot be shown again.
    passwordOnce: "Пароль виден только сейчас",
    // The first button of the window of a new student, where a second message stands under it.
    copyAccess: "Скопировать вход",
    // The last row of the card's «⋯», the developer's alone (the site has no such menu row any more).
    deleteStudent: "Удалить ученика"
  },
  // The consent to the AI, the teacher's side (`teacher.consents`, the line on «Сводка»). The words of the state, of the dialogs and of
  // the message to the parent are `dict.consent.teacher`: legal texts, never repeated here.
  consents: {
    // `409 consentChanged`. The site's `changedMeanwhile` ends in «обновите страницу»: the app has read it again already.
    changed: "Ответ уже изменился.",
    // The buttons of the three questions: «Выключить нейросеть» stands right above in the title, and half of a phone dialog cuts it.
    confirm: { off: "Выключить", forbid: "Запретить", on: "Включить", cancel: "Отменить ответ" },
    // Under his name on every tab of the card while nobody lets the AI look at his work: who and when is on «Сводка».
    head: "без нейросети · проверяете вы",
    // The row of the «⋯» and its question while his own «no» is in force: it is off already, and what is done is that he cannot turn it on.
    forbid: "Запретить нейросеть",
    // Over the two reasons of that question, and when the button is pressed without one.
    why: "Почему?",
    pickReason: "Выберите причину",
    // The state in a row of «Согласия родителей» and in its window. `{date}`, `{sent}` — «16 дек.», «сегодня».
    // At a row whose parent has been silent for three days: it is time to remind him. Not the word of «Звонки»: in English that is “call”.
    due: "пора",
    notWritten: "Родителю ещё не писали",
    sentByYou: "Сообщение родителю подготовили вы {date}, ответа нет",
    reminded: "Сообщение родителю {sent}, напоминание {date}, ответа нет",
    allowedAlone: { male: "Разрешил сам.", female: "Разрешила сама." },
    undecided: { male: "Про нейросеть ещё не решил.", female: "Про нейросеть ещё не решила." },
    // In place of his own name in the site's sentence about the school's «no»; the same places for {when} and {why}.
    offByYou: "Нейросеть выключили вы, {when} {why}",
    // After the school's «no»: turned on again, it works at once.
    parentAllowed: "Родитель нейросеть разрешил.",
    // The fold over the message to a parent who has answered.
    sendAgain: "Отправить ссылку ещё раз",
    // The filter of the page.
    filter: { legend: "Нейросеть", any: "Любая", off: "Без нейросети" }
  },
  report: {
    // The PDF is generated for seconds; the site shows nothing meanwhile (the browser downloads it).
    preparing: "Готовим отчёт…",
    // Title of the file viewer and of a row of the card's "⋯" menu. The site's period buttons read «Отчёт:
    // 7 дней» · «30 дней» · «Учебный год» (one row, the word «Отчёт» once); a viewer title and a menu row
    // stand alone, so every period names the report.
    title7d: "Отчёт: 7 дней",
    title30d: "Отчёт: 30 дней",
    titleYear: "Отчёт: учебный год",
    // A report finished after the teacher left the card: it is not opened over the screen they went to,
    // it waits on the card until they open it (the same as the group screen's reports).
    ready: "Отчёт готов: {title}",
    // Spoken name of the notice's «Открыть».
    open: "Открыть отчёт"
  },
  review: {
    // What stands beside the figures of a homework when nothing waits for the teacher: numbers nobody has marked although there
    // are photos to mark them by, else when the last photos came, or that there are none.
    unmarkedForms: ["без отметки · {n} номер", "без отметки · {n} номера", "без отметки · {n} номеров"],
    // The chip of what waits for the teacher's mark, here and on the overview: the site's words («Needs review» in English was read
    // as «not good enough»).
    toReviewForms: ["на проверку · {n} номер", "на проверку · {n} номера", "на проверку · {n} номеров"],
    // Attached photos, by whose turn it is (the site's «Ждут проверки» is for all three): the AI reads them — nothing is asked of the
    // teacher —, or nobody does; then how old they are. The same over the photos, with the time.
    aiChecking: "ИИ проверяет",
    aiCheckingSent: "ИИ проверяет · отправлены {date}",
    aiNotChecked: "ИИ не проверил · фото {when}",
    noPhotos: "фото нет",
    // Photos that came after the deadline: all of them, or the last ones.
    sentLate: "сдано после срока",
    sentLateLast: "досдано после срока",
    // … or before it: beside «просрочено» of a homework whose marks are all made.
    sentInTime: "сдано в срок",
    // … and before all of that: marks of this homework that did not get through.
    notSavedCount: "не сохранилось: {n}",
    // The same beside a number, over its buttons.
    markNotSaved: "отметка не сохранилась",
    markNotRemoved: "отметка не снята",
    photosAt: "фото {when}",
    // The site's sentence about the student who «has not attached anything to this homework yet».
    noPhotosYet: "Фото решений пока нет",
    // … whose photos a check has read: the school keeps them for a term.
    photosRemoved: "Фото удалены по сроку хранения",
    // The fold over the photos of the whole homework at a number that is not handed in yet: the AI may have missed it.
    allPhotos: "Все фото ДЗ",
    // Over the numbers of a homework nothing has been sent for: a mark belongs to the number, not to the homework.
    oldMarks: "Отметки — с прошлых работ по этим номерам",
    // The captions of the photo batches: who has checked them, and that a part of the numbers is still without a mark.
    checkedByAi: "Проверил ИИ · отправлены {date}",
    // … and the mark of some number there is the teacher's by now: he has decided on one the AI was not sure of, or changed one.
    checkedAndCorrected: "Проверили ИИ и учитель · отправлены {date}",
    // The fold over the attached photos of earlier days, under those of the last one.
    sentEarlier: "Сдано раньше ({n})",
    markedOf: "отмечено {done} из {total}",
    // A number the finished check has not seen: under the number, and in the row of that check.
    notOnPhoto: "на фото не нашли",
    notOnPhotoOf: "На фото не нашли: {numbers}",
    // The same number while there is time to send it: he has sent one page of three, and nothing is wrong.
    notSentYet: "ещё не сдано",
    // «История проверок»: a row is the time of the hand-in; in an opened run, when the answer of the AI came long after.
    checkedAt: "проверено в {time}",
    checkedOn: "проверено {when}",
    // The AI could not judge a number: the site's «ИИ: на проверке» read as if it were still at it, one letter from «на проверку».
    aiUnsure: "ИИ не уверен",
    aiUnsureYours: "ИИ не уверен, решать вам",
    // … that had a mark already: «ИИ не уверен · было «не решено»».
    doubtWas: "{verdict} · было «{status}»",
    // The student's note under a number is a question to the teacher (the student's field says so); the site's word for it is
    // «Заметка», the same as of the teacher's own.
    question: "Вопрос ученика",
    questionTo: "Вопрос к № {n}",
    questionsTo: "Вопросы: № {numbers}",
    questionsMore: "{numbers} и ещё {n}",
    questionLine: "Вопрос: {text}",
    // After «Выполненные ДЗ (3)»: one of the folded homework has a question nobody has read.
    questionInside: "· вопрос",
    // … or photos of today lie in one.
    photosInside: "· фото сегодня",
    questionAndPhotosInside: "· вопрос, фото сегодня",
    // Titles of the PDF viewer: «ДЗ 2 · Тема · Задания» (the menu's own «Задания (PDF)» would say PDF twice).
    tasks: "Задания",
    answers: "Ответы",
    // The first row of «ДЗ» while solutions of a lesson wait, with their number on the right: it opens that lesson.
    lessonWaitsOne: "Номер с занятия ждёт отметки",
    lessonWaits: "Номера с занятия ждут отметки",
    // A status group has no visible caption on a phone; this is its accessible name.
    statusAria: "Статус номера {n}",
    noAnswer: "Ответ для этого номера не добавлен.",
    // The caption of a homework draft over «Выдать» and «ДЗ»: the site's «Черновик, ученик его не видит» stood three times in a
    // column. It is spoken, and it stands on the draft's own page.
    draft: "Черновик",
    // Accessible names of the per-number buttons: in a list of numbers each one names its number.
    openNumberOf: "Решение и ответ № {n}",
    historyOf: "История статуса № {n}",
    // The «⋯» of the card on «ДЗ»: under the disabled «Скрыть диагностику на время занятия».
    noDiagnostics: "Служебной диагностики нет"
  },
  // «Отменить ДЗ»: the question names the homework; the button that leaves it is the site's «Не отменять».
  cancelHomework: {
    title: "Отменить «{title}»?",
    gone: "ДЗ исчезнет у ученика вместе со сроком.",
    kept: "Отметки номеров останутся. Вернуть ДЗ нельзя.",
    // «ДЗ N» is counted when it is shown: the later homeworks of the topic move up by one.
    renumberOne: "ДЗ\u00a0{from} станет ДЗ\u00a0{to}.",
    renumberMany: "ДЗ\u00a0{from} этой темы станут ДЗ\u00a0{to}.",
    // The first one of a topic has no number (102 · 1.10): «ДЗ 2» alone follows, or «ДЗ 2–6» do.
    renumberFirst: "ДЗ\u00a02 этой темы станет первым, без номера.",
    renumberFromFirst: "ДЗ\u00a0{from} этой темы станут на номер меньше, ДЗ\u00a02\u00a0— без номера.",
    // Spoken: the homework goes from the page together with the question.
    done: "ДЗ отменено"
  },
  // «Изменить с ИИ» of an issued homework. The wish is about numbers: the deadline is not the AI's.
  aiEdit: {
    label: "Какие номера убрать или добавить",
    // What a press on a number of the homework writes into the wish; the words are read back when it is pressed again.
    remove: "убери {numbers}",
    // Spoken on a tile: pressed, it is in the wish; dimmed, the student has worked on it and it stays.
    tileRemove: "№ {n}: убрать",
    tileLocked: "№ {n}: ученик уже решал",
    done: "ИИ изменил ДЗ",
    addedCount: "добавлено {n}",
    removedCount: "убрано {n}",
    refused: "По просьбе «{instruction}» ничего не изменилось",
    // Any other refusal. It may be read half an hour later: what was asked for?
    notDone: "Просьба «{instruction}» не\u00a0выполнена",
    // The student had handed the homework in, and a check of it was running: still, and when it has ended.
    whileChecking: "ДЗ сейчас проверяется. Повторите, когда придёт результат.",
    whileCheckingOver: "В это время ученик сдал ДЗ. Просьбу можно\u00a0повторить.",
    reasons: {
      counted: "№ {n} уже засчитан ученику",
      locked: "№ {n} ученик уже решал — он остаётся",
      present: "№ {n} уже в этом ДЗ",
      absent: "В ДЗ нет № {n}",
      absentHint: "В ДЗ нет № {n}, есть № {found}",
      unknown: "Номера {n} нет в темах",
      // Every number is to go: a homework is not left without numbers.
      all: "Все номера убрать нельзя. ДЗ можно отменить целиком",
      deadline: "Срок ИИ не меняет",
      numbers: "Напишите номера: что убрать, что добавить"
    },
    // The site's texts of these refusals end in «соберите набор вручную»: an issued homework has no such place.
    errors: {
      unavailable: "ИИ сейчас недоступен.",
      noCandidates: "Свободных номеров не осталось: всё уже решено или выдано.",
      homeworkNoCandidates: "В этой теме свободных номеров не осталось: всё уже решено или выдано.",
      emptyPlan: "ИИ не ответил. Попробуйте ещё раз.",
      failed: "ИИ не ответил. Попробуйте ещё раз.",
      budgetExhausted: "На сегодня лимит ИИ исчерпан. Попробуйте завтра.",
      setFull: "В ДЗ уже максимум номеров. Попросите сначала убрать лишние."
    }
  },
  // Student card (`teacher.student.*`): chrome the site does not have.
  card: {
    // The tab with the student's homework, by what it holds: «Проверка · 9» read as nine to check, and the tab said that there
    // is nothing to check. Spoken it is still «Проверка ДЗ».
    homeworkTab: "ДЗ",
    homeworkTabCount: "ДЗ · {n}",
    // Spoken of «Выдать · 2»: numbers are chosen there and not issued.
    assignTabBegun: "{label}, выбрано: {n}",
    // Under the bar of a topic: the words of the bar's colours, then how many numbers there are.
    countsOf: "{counts} · из {total}",
    expand: "Развернуть: {title}",
    collapse: "Свернуть: {title}",
    // «Открыть» repeats on every lesson card: its accessible name says which lesson.
    openLessonOf: "Открыть занятие: {title}, {meta}",
    // «Сводка». The site calls the topics «Что решает сейчас», also one of a month ago.
    topicsTitle: "Последние темы",
    // How a lesson ended, here and on «Занятия»: who led it, and — when the results do not say it — whether the student was there.
    withOther: "с другим учителем",
    notMarked: "посещаемость не отмечена",
    skippedHe: "не успел {n}",
    skippedShe: "не успела {n}",
    presentNothing: "{attendance}, без номеров",
    // «Засчитано» is green and yellow together, «решено» is green alone: in the whole app.
    countedOf: "засчитано {n} из {total}",
    counted: "Засчитано",
    countedValue: "за 4 недели — {n}",
    countedWeeks: "Засчитано по неделям: {weeks}",
    countedHint: "Засчитано — решено и с ошибками вместе",
    lessonAverageForms: ["в среднем {n} номер, засчитано {solved}", "в среднем {n} номера, засчитано {solved}", "в среднем {n} номеров, засчитано {solved}"],
    topicLevel: "{topic} — уровень {level} из {max}",
    homeworkCounts: { inWork: "в работе {n}", overdue: "просрочено {n}" },
    sentLateCount: "после срока сдано: {n}",
    // In place of the site's «Ошибок в ДЗ за 30 дней нет»: whether there was anything to find them in.
    errorsNothingSent: "За 30 дней ни одного ДЗ не сдано",
    // … and nothing had to be: no deadline of his has passed.
    errorsNotDue: "ДЗ ещё в работе",
    errorsNoneFound: "Автопроверка ошибок не нашла",
    // … there are, by the marks, and the check has said nothing of their kind.
    errorsUnnamed: "Автопроверка не назвала, какие",
    // … nor could it have: what he has sent was checked by the teacher alone.
    errorsUnchecked: "Автопроверки не было",
    errorsByTopic: "По темам: {topics}",
    unsolvedNumbers: "№\u00a0{numbers}",
    // The last talk with the parents, without its comment.
    parentCall: "Звонок родителям",
    // Under that label; the list of «Звонки», which has no such word over it, says «родителям не звонили».
    neverCalled: "не звонили",
    callTried: "не дозвонились {date}",
    // Beside «Обновлено …» of the AI's summary.
    portraitStale: "есть новые отметки",
    // In place of the site's «{n} из последних 30» for one who is here for less: {total} — the days since he came, with today.
    activeDaysSince: "дней с активностью: {n} из {total}",
    // Of the same student, in place of the site's «ДЗ за 2 месяца», «Посещаемость за 2 месяца», «Ошибки в ДЗ за 30 дней»: he came this week.
    newLabels: { homework: "ДЗ", attendance: "Посещаемость", errors: "Ошибки в ДЗ" },
    // A student nobody has worked with yet.
    since: "В школе с {date}",
    notStarted: { male: "ещё не занимался", female: "ещё не занималась", unknown: "отметок пока нет" },
    // … or not for two months: «25 марта», «5 дней назад».
    lastTime: "последний раз — {when}",
    // Under the field of the note, after who reads it.
    noteNoNames: "Пишите без имён.",
    firstLesson: "Первое занятие",
    nextLesson: "Ближайшее занятие",
    oneMoreLesson: "Ещё занятие",
    oneMoreHomework: "Ещё ДЗ",
    openLesson: "Открыть занятие: {when}"
  },
  assign: {
    titleSheet: "Название ДЗ",
    // The pencil button is lit once a title is typed: its accessible name carries the title.
    titleSheetOf: "Название ДЗ: {title}",
    noNumbers: "Нет номеров",
    // The button at the bottom when not one number of the topic can be given: it opens the topics.
    otherTopic: "Выбрать другую тему",
    // The answer to «Выдать», over the emptied form: how much and until when — the teacher checks that he issued the right thing.
    issuedForms: ["ДЗ выдано: {n} номер, до {when}", "ДЗ выдано: {n} номера, до {when}", "ДЗ выдано: {n} номеров, до {when}"],
    // … and what it was called, when he has given it a title.
    issuedNamedForms: ["ДЗ «{title}» выдано: {n} номер, до {when}", "ДЗ «{title}» выдано: {n} номера, до {when}", "ДЗ «{title}» выдано: {n} номеров, до {when}"],
    // The field of the title in the bar of a tablet.
    titleField: "Название",
    // The link over the numbers of a phone that opens the sheet: a bare pencil beside the deadline was read as «edit the deadline».
    titleLink: "Название ДЗ",
    // In the empty field of that sheet: the homework gets a title by itself.
    titleOptional: "Можно не писать",
    drafts: "Черновики ДЗ ({n})",
    // A topic of the sheet, after its name or after «· выбрано 1».
    unsolved: "{label} · не решено\u00a0{n}",
    // A topic of «Не решено» on «Сводка», spoken: pressed, it opens «Выдать» on it.
    fromUnsolved: "{topic}, не решено {n}. Выдать ДЗ"
  },
  // Texts the MOCK writes in place of the model (the AI summary of «Об ученике», the result of an AI edit).
  // The gendered sentences follow `guessNameGender` like the site's prompt (`studentGender`): `unknown` is
  // built without a grammatical gender.
  portraitScript: {
    topics: "{name} сейчас решает темы: {topics}.",
    topicsNone: {
      male: "{name} пока решил немного номеров.",
      female: "{name} пока решила немного номеров.",
      unknown: "Решённых номеров пока немного."
    },
    // Nothing of the last two weeks: «сейчас» of a topic of a month ago was untrue.
    topicsLast: "{name}: последняя тема — {topic}.",
    mistakes: "Чаще всего {kinds}.",
    // A kind that was met once is no habit.
    mistakesOnce: "В ДЗ были ошибки: {kinds}.",
    // Of homework alone: on a lesson she had handed in three (Софья).
    nothingSent: "За месяц ни одного ДЗ не сдано.",
    noMistakes: "Повторяющихся ошибок в ДЗ за месяц нет.",
    // The same two and the days, of one who is at the school for less than a month.
    nothingSentYet: "Ни одного ДЗ пока не сдано.",
    noMistakesYet: "Повторяющихся ошибок в ДЗ пока нет.",
    // In the words of the fact under it: «дней с занятиями» was read as lessons, and the first one was tomorrow (Анна).
    since: "В школе с {date}, дней с активностью: {n}.",
    activeDays: {
      male: "Занимался в {n} из последних 30 дней.",
      female: "Занималась в {n} из последних 30 дней.",
      unknown: "Дней с занятиями за последние 30: {n}."
    },
    overdueForms: ["Просрочено ДЗ: {n}.", "Просрочено ДЗ: {n}.", "Просрочено ДЗ: {n}."]
  },
  aiEditScript: {
    removedOne: "Убран № {numbers}",
    removedMany: "Убраны № {numbers}",
    addedOne: "добавлен № {numbers}",
    addedMany: "добавлены № {numbers}"
  },
  lessons: {
    bankLoading: "Загружаем номера…",
    bankFailed: "Не удалось загрузить номера. Попробуйте ещё раз.",
    // The button beside «Открыть» (the site's `students.detail.tabAssign`): the English “Assign homework” left “Op…” of that one.
    giveHomework: "Выдать ДЗ",
    // Under the lessons ahead when the nearest one of the student is not among them (`otherTeacherLessonAt`): «Сегодня, 17:40 — …»
    otherTeacher: "{when} — занятие с другим учителем",
    // Over that line in an empty segment: the second sentence of the site's text, «Занятия с другими учителями здесь не показаны»,
    // would deny it.
    noneYet: "Ваших занятий с учеником пока нет",
    // … when «Сводка» knows of no lesson with anybody.
    neverHad: "Занятий ещё не было",
    // Under the open past lessons, when «Сводка» knows of one that is not among them.
    othersPast: "Занятия с другими учителями здесь не показаны",
    // The icon button of the printed sheet, spoken: the words of the lesson's «⋯».
    pdfOf: "Задания (PDF): {title}"
  }
};

const en: typeof ru = {
  home: {
    openBoard: "Go to the lesson",
    openBoardOf: "Go to the lesson: {title}, {when}",
    liveUntil: "In progress until {time}",
    until: "until {time}",
    spanSpoken: "{start}, until {end}",
    alsoToday: "Also today: {who} · {when}",
    alsoTodayTitle: "Also today",
    reviewOnly: "To review",
    reviewOnlySpoken: "To review. Only those who wait: {students}, {numbers}",
    callsOverdue: "overdue:\u00a0{names}",
    callsDue: "due:\u00a0{names}",
    pulseMeta: "{n} counted in 7 days · {last}",
    pulseEmpty: "Your students will be here"
  },
  students: {
    openCardOf: "Open the card: {name}",
    copyHint: "Tap to copy",
    empty: "No students yet",
    allDone: "All homework is done",
    unstarred: "Removed from favourites: {name}",
    notStarred: "Not added to favourites: {name}",
    notUnstarred: "Not removed from favourites: {name}",
    created: "Student added: {name}",
    notCreated: "Could not add the student. Please try again.",
    passwordChanged: "Password updated: {name}",
    newPasswordOf: "New password: {name}",
    accountOf: "Account created: {name}",
    messageHead: "SHBZ School, app and website. Sign-in: {name}",
    notYours: "{lesson}, not yours",
    addStar: "Add to favourites",
    removeStar: "Remove from favourites",
    starred: "In favourites: {name}",
    passwordOnce: "The password is shown only now",
    copyAccess: "Copy sign-in",
    deleteStudent: "Delete student"
  },
  consents: {
    changed: "The answer has already changed.",
    confirm: { off: "Turn off", forbid: "Forbid", on: "Turn on", cancel: "Cancel answer" },
    head: "no AI · you check",
    forbid: "Forbid AI",
    why: "Why?",
    pickReason: "Choose a reason",
    due: "due",
    notWritten: "The parent has not been written to yet",
    sentByYou: "You prepared the message to the parent on {date}, no answer",
    reminded: "Message to the parent {sent}, reminder {date}, no answer",
    allowedAlone: { male: "Allowed by the student.", female: "Allowed by the student." },
    undecided: { male: "Has not decided about AI yet.", female: "Has not decided about AI yet." },
    offByYou: "You turned AI off, {when} {why}",
    parentAllowed: "The parent has allowed AI.",
    sendAgain: "Send the link again",
    filter: { legend: "AI", any: "Any", off: "Without AI" }
  },
  report: {
    preparing: "Preparing the report…",
    title7d: "Report: 7 days",
    title30d: "Report: 30 days",
    titleYear: "Report: school year",
    ready: "The report is ready: {title}",
    open: "Open the report"
  },
  review: {
    unmarkedForms: ["Unmarked · {n} problem", "Unmarked · {n} problems"],
    toReviewForms: ["To review · {n} problem", "To review · {n} problems"],
    aiChecking: "AI is checking",
    aiCheckingSent: "AI is checking · sent {date}",
    aiNotChecked: "Not checked by AI · photos {when}",
    noPhotos: "no photos",
    sentLate: "handed in late",
    sentLateLast: "finished late",
    sentInTime: "handed in on time",
    notSavedCount: "not saved: {n}",
    markNotSaved: "mark not saved",
    markNotRemoved: "mark not removed",
    photosAt: "photos {when}",
    noPhotosYet: "No solution photos yet",
    photosRemoved: "Photos removed when their storage term ended",
    allPhotos: "All photos of the homework",
    oldMarks: "The marks come from earlier work on these problems",
    checkedByAi: "Checked by the AI · sent {date}",
    checkedAndCorrected: "Checked by the AI and the teacher · sent {date}",
    sentEarlier: "Handed in earlier ({n})",
    markedOf: "{done} of {total} marked",
    notOnPhoto: "not found in the photos",
    notOnPhotoOf: "Not found in the photos: {numbers}",
    notSentYet: "not handed in yet",
    checkedAt: "checked at {time}",
    checkedOn: "checked {when}",
    aiUnsure: "AI is not sure",
    aiUnsureYours: "AI is not sure: your call",
    doubtWas: "{verdict} · was “{status}”",
    question: "The student's question",
    questionTo: "Question about No. {n}",
    questionsTo: "Questions: No. {numbers}",
    questionsMore: "{numbers} and {n} more",
    questionLine: "Question: {text}",
    questionInside: "· question",
    photosInside: "· photos today",
    questionAndPhotosInside: "· question, photos today",
    tasks: "Problems",
    answers: "Answers",
    lessonWaitsOne: "A problem from a lesson needs a mark",
    lessonWaits: "Problems from a lesson need marks",
    statusAria: "Status of problem {n}",
    noAnswer: "No answer has been added for this problem.",
    draft: "Draft",
    openNumberOf: "Solution and answer of problem {n}",
    historyOf: "Status history of problem {n}",
    noDiagnostics: "No staff diagnostics here"
  },
  cancelHomework: {
    title: "Cancel “{title}”?",
    gone: "The homework and its deadline will disappear for the student.",
    kept: "Problem marks stay. This cannot be undone.",
    renumberOne: "HW\u00a0{from} becomes HW\u00a0{to}.",
    renumberMany: "HW\u00a0{from} of this topic become HW\u00a0{to}.",
    renumberFirst: "Homework\u00a02 of this topic becomes the first one, without a number.",
    renumberFromFirst: "Homework\u00a0{from} of this topic move down by one; Homework\u00a02 loses its number.",
    done: "Homework cancelled"
  },
  aiEdit: {
    label: "Which problems to remove or add",
    remove: "remove {numbers}",
    tileRemove: "No. {n}: remove",
    tileLocked: "No. {n}: the student has worked on it",
    done: "The AI changed the homework",
    addedCount: "{n} added",
    removedCount: "{n} removed",
    refused: "Nothing changed for “{instruction}”",
    notDone: "The request “{instruction}” was not carried\u00a0out",
    whileChecking: "The homework is being checked. Repeat when the result comes.",
    whileCheckingOver: "The student handed in the homework at that moment. You can ask\u00a0again.",
    reasons: {
      counted: "No. {n} is already counted for the student",
      locked: "The student has worked on No. {n}, so it stays",
      present: "No. {n} is already in this homework",
      absent: "No. {n} is not in the homework",
      absentHint: "No. {n} is not in the homework, No. {found} is",
      unknown: "There is no problem {n} in the topics",
      all: "You cannot remove every problem. You can cancel the homework itself",
      deadline: "The AI does not change the deadline",
      numbers: "Name the problems: what to remove, what to add"
    },
    errors: {
      unavailable: "The AI is not available now.",
      noCandidates: "No free problems left: everything is solved or set already.",
      homeworkNoCandidates: "No free problems left in this topic: everything is solved or set already.",
      emptyPlan: "The AI did not answer. Please try again.",
      failed: "The AI did not answer. Please try again.",
      budgetExhausted: "The AI limit is used up for today. Try tomorrow.",
      setFull: "The homework already has the most problems it can hold. Ask to remove some first."
    }
  },
  card: {
    homeworkTab: "Homework",
    homeworkTabCount: "Homework · {n}",
    assignTabBegun: "{label}, selected: {n}",
    countsOf: "{counts} · of {total}",
    expand: "Expand: {title}",
    collapse: "Collapse: {title}",
    openLessonOf: "Open lesson: {title}, {meta}",
    topicsTitle: "Latest topics",
    withOther: "with another teacher",
    notMarked: "attendance not marked",
    skippedHe: "not reached {n}",
    skippedShe: "not reached {n}",
    presentNothing: "{attendance}, no problems given",
    countedOf: "{n} of {total} counted",
    counted: "Counted",
    countedValue: "in 4 weeks — {n}",
    countedWeeks: "Counted by week: {weeks}",
    countedHint: "Counted: solved and with mistakes together",
    lessonAverageForms: ["{n} problem on average, {solved} counted", "{n} problems on average, {solved} counted"],
    topicLevel: "{topic} — level {level} of {max}",
    homeworkCounts: { inWork: "in progress {n}", overdue: "overdue {n}" },
    sentLateCount: "handed in late: {n}",
    errorsNothingSent: "No homework handed in for 30 days",
    errorsNotDue: "The homework is still in progress",
    errorsNoneFound: "The AI check found no mistakes",
    errorsUnnamed: "The AI check did not say which ones",
    errorsUnchecked: "There was no AI check",
    errorsByTopic: "By topic: {topics}",
    unsolvedNumbers: "No.\u00a0{numbers}",
    parentCall: "Parent call",
    neverCalled: "never called",
    callTried: "no answer on {date}",
    portraitStale: "there are new marks",
    activeDaysSince: "worked on {n} of {total} days",
    newLabels: { homework: "Homework", attendance: "Attendance", errors: "Homework mistakes" },
    since: "At the school since {date}",
    notStarted: { male: "no work yet", female: "no work yet", unknown: "no work yet" },
    lastTime: "last time — {when}",
    noteNoNames: "Leave names out.",
    firstLesson: "First lesson",
    nextLesson: "Next lesson",
    oneMoreLesson: "One more lesson",
    oneMoreHomework: "More homework",
    openLesson: "Open the lesson: {when}"
  },
  assign: {
    titleSheet: "Homework title",
    titleSheetOf: "Homework title: {title}",
    noNumbers: "No problems",
    otherTopic: "Choose another topic",
    issuedForms: ["Homework assigned: {n} problem, due {when}", "Homework assigned: {n} problems, due {when}"],
    issuedNamedForms: ["“{title}” assigned: {n} problem, due {when}", "“{title}” assigned: {n} problems, due {when}"],
    titleField: "Title",
    titleLink: "Title",
    titleOptional: "Optional",
    drafts: "Homework drafts ({n})",
    unsolved: "{label} · {n}\u00a0not\u00a0solved",
    fromUnsolved: "{topic}, {n} not solved. Assign homework"
  },
  portraitScript: {
    topics: "{name} is working on: {topics}.",
    topicsNone: {
      male: "{name} has solved only a few problems so far.",
      female: "{name} has solved only a few problems so far.",
      unknown: "Only a few problems solved so far."
    },
    topicsLast: "{name}: the last topic was {topic}.",
    mistakes: "Most often {kinds}.",
    mistakesOnce: "Homework mistakes: {kinds}.",
    nothingSent: "No homework handed in this month.",
    noMistakes: "No recurring homework mistakes this month.",
    nothingSentYet: "No homework handed in yet.",
    noMistakesYet: "No repeated homework mistakes so far.",
    since: "At the school since {date}, days with work: {n}.",
    activeDays: {
      male: "Practised on {n} of the last 30 days.",
      female: "Practised on {n} of the last 30 days.",
      unknown: "Days with practice in the last 30: {n}."
    },
    overdueForms: ["Overdue homework: {n}.", "Overdue homework: {n}."]
  },
  aiEditScript: {
    removedOne: "Removed No. {numbers}",
    removedMany: "Removed No. {numbers}",
    addedOne: "added No. {numbers}",
    addedMany: "added No. {numbers}"
  },
  lessons: {
    bankLoading: "Loading problems…",
    bankFailed: "Could not load the problems. Please try again.",
    giveHomework: "Homework",
    otherTeacher: "{when}, with another teacher",
    noneYet: "You have no lessons with this student yet",
    neverHad: "No lessons yet",
    othersPast: "Lessons with other teachers are not shown here",
    pdfOf: "Problems (PDF): {title}"
  }
};

export const teacher = { ru, en };
