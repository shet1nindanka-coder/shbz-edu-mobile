// JSON-ошибки API занятий и ДЗ учителя: уроки, участники, планы ДЗ,
// выдача ДЗ, статусы, звонки родителям.
// Общие тексты — в api-common.ts. Английская версия типизирована русской.
export const apiPlannerRu = {
  // POST /api/teacher/lessons
  lessons: {
    selectAtLeastOneStudent: "Выберите хотя бы одного ученика.",
    // {max} — предел участников одного урока.
    tooManyStudents: "Не больше {max} учеников на одном занятии.",
    invalidStartsAt: "Некорректные дата и время занятия.",
    // Занятие без времени не создаётся (решение владельца 09.12.2026).
    startsAtRequired: "Укажите дату и время занятия.",
    // Прошедшее время не принимают ни создание, ни перенос — как у открытого занятия (решение владельца 18.12.2026).
    startsAtInPast: "Это время уже прошло. Выберите дату и время в будущем.",
    // {max} — потолок номеров в наборе (MAX_PLAN_ITEMS); лишнее не отрезается молча.
    tooManyNumbers: "В наборе не больше {max} номеров. Уберите лишние.",
    createFailed: "Не удалось создать занятие. Попробуйте ещё раз.",
    // ИИ выключен или модель не настроена; урок/черновик уже создан.
    plannerUnavailable: "ИИ-подбор недоступен: модель не настроена. Занятие можно собрать вручную.",
    noHomeworkHandout: "У домашнего задания нет печатной раздатки — только лист ответов.",
    pdfRendererFallback: "PDF-рендерер недоступен на сервере. Нажмите Ctrl+P (⌘P) и выберите «Сохранить как PDF»."
  },
  // Открытые занятия: общий календарь, запись учеников, ведущий.
  openLessons: {
    startsAtRequired: "Укажите дату и время занятия.",
    startsAtInPast: "Это время уже прошло. Выберите дату и время в будущем.",
    teacherNotFound: "Выбранный учитель не найден. Обновите страницу.",
    createFailed: "Не удалось создать занятие. Попробуйте ещё раз.",
    leadersFull: "На этом занятии уже максимум ведущих.",
    tooManyLeaders: "Слишком много ведущих на одном занятии.",
    leadClosed: "Занятие уже прошло — взять его нельзя.",
    releaseClosed: "Занятие уже началось — отказаться от него нельзя.",
    leadFailed: "Не удалось изменить ведущего. Попробуйте ещё раз."
  },
  // POST /api/teacher/lessons/[lessonId]/join-requests/[requestId] — пустить опоздавшего или отказать.
  joinRequest: {
    notFound: "Просьба не найдена. Обновите страницу.",
    decided: "Эту просьбу уже рассмотрели.",
    finished: "Занятие уже закончилось — пустить ученика нельзя.",
    full: "Свободных мест не осталось.",
    failed: "Не удалось сохранить решение. Попробуйте ещё раз."
  },
  // PATCH/DELETE /api/teacher/lessons/[lessonId]
  lesson: {
    alreadyFinished: "Занятие уже завершено — время не переносится.",
    alreadyStarted: "Занятие уже началось — перенести его нельзя. Создайте новое занятие.",
    scheduleFailed: "Не удалось назначить время занятия.",
    deleteFailed: "Не удалось удалить занятие.",
    // Соведущий занятие не удаляет — только отказывается (решение владельца 09.12.2026).
    deleteOnlyPrimary: "Удалить занятие может только основной ведущий. Вы можете отказаться от занятия в расписании."
  },
  // POST /api/teacher/lessons/[lessonId]/finish
  lessonFinish: {
    notActive: "Занятие сейчас не идёт — завершать нечего.",
    finishFailed: "Не удалось завершить занятие."
  },
  // PATCH .../participants/[participantId]/items и POST .../regenerate
  lessonItems: {
    participantNotFound: "Участник занятия не найден.",
    homeworkAlreadyIssued: "ДЗ уже выдано. Сначала отмените его.",
    numbersRequired: "Передайте список номеров.",
    topicNotFound: "Одна из выбранных тем не найдена. Обновите страницу и выберите темы заново.",
    editInstructionRequired: "Напишите, что изменить в наборе.",
    editNeedsItems: "В наборе пока нет номеров — менять нечего. Подберите набор заново.",
    // {numbers} — номера через запятую.
    blockedNumbers: "Нельзя убрать номер, который ученик уже сдавал или по которому стоит итог: {numbers}.",
    // {max} — потолок каждой части набора (MAX_PLAN_ITEMS, решение владельца 18.12.2026).
    tooManyMain: "В наборе не больше {max} номеров в основной части. Уберите лишние.",
    tooManyExtra: "В наборе не больше {max} номеров в дополнительной части. Уберите лишние.",
    saveFailed: "Не удалось сохранить набор."
  },
  // PATCH .../items/[itemId]/result
  lessonResult: {
    invalidResult: "Некорректный итог.",
    itemNotFound: "Задача занятия не найдена.",
    saveFailed: "Не удалось сохранить итог.",
    // Итог меняет прогресс ученика — до начала занятия его не ставят (решение владельца 09.12.2026).
    notStarted: "Занятие ещё не началось — итог можно поставить с его начала."
  },
  // PATCH .../participants/[participantId]/attendance
  attendance: {
    invalidMark: "Некорректная отметка.",
    participantNotFound: "Участник занятия не найден.",
    saveFailed: "Не удалось сохранить отметку."
  },
  // POST /api/teacher/homework-plans и DELETE /api/teacher/homework-plans/[planId]
  homeworkPlans: {
    topicAndDeadlineRequired: "Укажите срок сдачи в будущем.",
    pickNumbers: "Выберите номера для ДЗ.",
    // {max} — предел участников одного черновика.
    tooManyStudents: "Не больше {max} учеников за раз.",
    // Автоназвание черновика ДЗ (lib/auto-title.ts): тему проставляет подбор. Выданное ДЗ из
    // такого черновика названия не получает — подпись «ДЗ N · Тема» собирается при показе.
    draftAutoTitle: "ДЗ · {topic}",
    draftAutoTitleNoTopic: "ДЗ",
    createFailed: "Не удалось создать черновик ДЗ. Применена ли миграция homework plans?",
    deleteFailed: "Не удалось удалить черновик."
  },
  // POST /api/teacher/homework-plans/[planId]/issue
  homeworkPlanIssue: {
    missingTopicOrDeadline: "У черновика нет срока.",
    deadlinePassed: "Срок уже прошёл — выберите новый и выдайте ДЗ ещё раз.",
    // message в списке failed — показывается учителю рядом с именем ученика.
    emptySet: "Набор пуст — добавьте номера.",
    planRunning: "ИИ ещё подбирает номера — выдайте, когда закончит.",
    internalError: "Внутренняя ошибка — подробности в логах сервера."
  },
  // POST/DELETE /api/teacher/homeworks
  homeworks: {
    invalidCancelData: "Некорректные данные для отмены ДЗ.",
    cancelNotIssuer: "Отменить ДЗ может только учитель, который его выдал, или разработчик.",
    editNotIssuer: "Изменить ДЗ может только учитель, который его выдал, или разработчик.",
    editWhileChecking: "Сейчас идёт автопроверка этого ДЗ. Дождитесь результата и повторите."
  },
  // lib/homework-issue.ts — message в результатах issueHomework, видны учителю в UI.
  homeworkIssue: {
    invalidData: "Некорректные данные для ДЗ.",
    // {max} — MAX_HOMEWORK_NUMBERS (lib/homework-issue.ts).
    tooManyNumbers: "В одном ДЗ не больше {max} номеров. Разделите набор на несколько ДЗ.",
    // {what} для apiCommon.migrationMissing.
    homeworkTable: "Таблица ДЗ",
    deadlineColumn: "Колонка deadlineAt",
    // {numbers} — один номер.
    solvedConflictOne:
      "Номер {numbers} уже засчитан ученику (решён или решён с ошибками) — повторно его не выдаём. Уберите его из набора или сбросьте статус на карточке ученика.",
    // {numbers} — несколько номеров через запятую.
    solvedConflictMany:
      "Номера {numbers} уже засчитаны ученику (решены или решены с ошибками) — повторно их не выдаём. Уберите их из набора или сбросьте статус на карточке ученика.",
    alreadyIssued: "Это ДЗ ученику уже выдано.",
    deadlinePassed: "Срок уже прошёл — выберите дату и время позже текущего момента."
  },
  // POST /api/teacher/number-status
  numberStatus: {
    invalidData: "Некорректные данные для статуса."
  },
  // POST /api/teacher/parent-calls
  parentCalls: {
    studentRequired: "Укажите ученика.",
    outcomeRequired: "Укажите исход звонка.",
    saveFailed: "Не удалось сохранить звонок.",
    dateInvalid: "Не удалось разобрать дату звонка.",
    dateFuture: "Дата звонка не может быть в будущем.",
    dateTooOld: "Звонок можно записать не раньше чем за 60 дней."
  }
};

export const apiPlannerEn: typeof apiPlannerRu = {
  lessons: {
    selectAtLeastOneStudent: "Select at least one student.",
    tooManyStudents: "No more than {max} students per lesson.",
    invalidStartsAt: "Invalid lesson date and time.",
    startsAtRequired: "Enter the lesson date and time.",
    startsAtInPast: "This time has already passed. Pick a date and time in the future.",
    tooManyNumbers: "A set can have no more than {max} problems. Remove the extra ones.",
    createFailed: "Could not create the lesson. Please try again.",
    plannerUnavailable: "AI selection is unavailable: the model isn't configured. You can build the lesson manually.",
    noHomeworkHandout: "Homework has no printable handout — only the answer sheet.",
    pdfRendererFallback: "The PDF renderer is unavailable on the server. Press Ctrl+P (⌘P) and choose “Save as PDF”."
  },
  openLessons: {
    startsAtRequired: "Enter the lesson date and time.",
    startsAtInPast: "This time has already passed. Pick a date and time in the future.",
    teacherNotFound: "The selected teacher was not found. Refresh the page.",
    createFailed: "Could not create the lesson. Please try again.",
    leadersFull: "This lesson already has the maximum number of teachers.",
    tooManyLeaders: "Too many teachers for one lesson.",
    leadClosed: "The lesson is already over — it can no longer be taken.",
    releaseClosed: "The lesson has already started — you can no longer step down.",
    leadFailed: "Could not change the teacher. Please try again."
  },
  joinRequest: {
    notFound: "Request not found. Refresh the page.",
    decided: "This request has already been answered.",
    finished: "The lesson is over — the student can no longer be let in.",
    full: "No places left.",
    failed: "Could not save the decision. Please try again."
  },
  lesson: {
    alreadyFinished: "The lesson has already finished — its time can't be rescheduled.",
    alreadyStarted: "The lesson has already started — it can't be rescheduled. Create a new lesson.",
    scheduleFailed: "Could not schedule the lesson.",
    deleteFailed: "Could not delete the lesson.",
    deleteOnlyPrimary: "Only the main teacher can delete the lesson. You can step down from it in the schedule."
  },
  lessonFinish: {
    notActive: "The lesson isn't in progress — there's nothing to finish.",
    finishFailed: "Could not finish the lesson."
  },
  lessonItems: {
    participantNotFound: "Lesson participant not found.",
    homeworkAlreadyIssued: "Homework has already been assigned. Cancel it first.",
    numbersRequired: "Provide a list of problems.",
    topicNotFound: "One of the selected topics was not found. Refresh the page and pick the topics again.",
    editInstructionRequired: "Write what to change in the set.",
    editNeedsItems: "The set has no problems yet, so there is nothing to change. Pick the set again.",
    blockedNumbers: "A problem the student has already submitted or that has a result can't be removed: {numbers}.",
    tooManyMain: "The main part of a set can have no more than {max} problems. Remove the extra ones.",
    tooManyExtra: "The extra part of a set can have no more than {max} problems. Remove the extra ones.",
    saveFailed: "Could not save the set."
  },
  lessonResult: {
    invalidResult: "Invalid result.",
    itemNotFound: "Lesson problem not found.",
    saveFailed: "Could not save the result.",
    notStarted: "The lesson hasn't started yet — you can set results once it begins."
  },
  attendance: {
    invalidMark: "Invalid attendance mark.",
    participantNotFound: "Lesson participant not found.",
    saveFailed: "Could not save the attendance mark."
  },
  homeworkPlans: {
    topicAndDeadlineRequired: "Set a deadline in the future.",
    pickNumbers: "Choose problems for the homework.",
    tooManyStudents: "No more than {max} students at a time.",
    draftAutoTitle: "Homework · {topic}",
    draftAutoTitleNoTopic: "Homework",
    createFailed: "Could not create the homework draft. Has the homework plans migration been applied?",
    deleteFailed: "Could not delete the draft."
  },
  homeworkPlanIssue: {
    missingTopicOrDeadline: "The draft has no deadline.",
    deadlinePassed: "The deadline has already passed — pick a new one and assign the homework again.",
    emptySet: "The set is empty — add problems.",
    planRunning: "AI is still selecting problems — assign once it finishes.",
    internalError: "Internal error — see the server logs for details."
  },
  homeworks: {
    invalidCancelData: "Invalid data for cancelling homework.",
    cancelNotIssuer: "Only the teacher who assigned this homework, or a developer, can cancel it.",
    editNotIssuer: "Only the teacher who assigned this homework, or a developer, can change it.",
    editWhileChecking: "An AI check of this homework is running. Wait for the result and try again."
  },
  homeworkIssue: {
    invalidData: "Invalid homework data.",
    tooManyNumbers: "One homework can hold at most {max} problems. Split the set into several assignments.",
    homeworkTable: "The homework table",
    deadlineColumn: "The deadlineAt column",
    solvedConflictOne:
      "Problem {numbers} already counts as done for the student (solved, or solved with mistakes) — it won't be assigned again. Remove it from the set or reset its status on the student's card.",
    solvedConflictMany:
      "Problems {numbers} already count as done for the student (solved, or solved with mistakes) — they won't be assigned again. Remove them from the set or reset their status on the student's card.",
    alreadyIssued: "This homework has already been assigned to the student.",
    deadlinePassed: "The deadline has already passed — pick a date and time later than now."
  },
  numberStatus: {
    invalidData: "Invalid status data."
  },
  parentCalls: {
    studentRequired: "Specify a student.",
    outcomeRequired: "Specify the call outcome.",
    saveFailed: "Could not save the call.",
    dateInvalid: "Could not read the call date.",
    dateFuture: "The call date cannot be in the future.",
    dateTooOld: "A call can be logged no more than 60 days back."
  }
};
