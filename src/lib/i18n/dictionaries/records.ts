// Тексты записей, которые хранятся в БД: summary журнала действий (AuditLog)
// и уведомления (Notification). В базу пишется русский текст + ключ и параметры
// (AuditLog.meta.i18n / Notification.params), а на экране текст собирается
// заново на языке интерфейса — см. lib/audit-text.ts и lib/notification-text.ts.
// Английская версия типизирована русской.
export const auditRu = {
  templates: {
    "auth.login": "Вход в систему",
    "auth.login.failed": "Неудачный вход: {login}",
    "auth.logout": "Выход из системы",
    "student.created": "Создан ученик {name}",
    "student.deleted": "Удалён ученик {name} со всеми работами",
    // {count} — предстоящие индивидуальные занятия, удалённые вместе с учеником.
    "student.deleted_with_lessons": "Удалён ученик {name} со всеми работами; предстоящих занятий удалено: {count}",
    "student.password_reset": "Сброшен пароль ученика",
    "teacher.password_reset": "Сброшен пароль учителя",
    "account.created": "Создан аккаунт {name} ({role})",
    "account.owner_changed": "Смена владельца у учеников: {count}",
    "teacher.deleted": "Удалён учитель {name}; учеников переведено: {count}",
    // С 27.11.2026: занятия учителя не удаляются и не передаются, {count} — сколько осталось без ведущего.
    "teacher.deleted_lessons_kept": "Удалён учитель {name}; занятий осталось без ведущего: {count}",
    "topic.created": "Создана тема «{title}», номеров: {count}",
    "topic.deleted": "Удалена тема, файлов вычищено: {count}",
    // {startsAt} — ISO-дата, форматируется по языку.
    "lesson.scheduled": "Время занятия: {startsAt}",
    "lesson.finished_early": "Занятие завершено досрочно",
    "lesson.deleted": "Занятие удалено вместе с наборами и итогами; участников: {count}",
    // Видеозвонок занятия. {browser} — браузер и система.
    "lesson.call_failed.camera_denied": "Видеозвонок: нет разрешения на камеру ({browser})",
    "lesson.call_failed.mic_denied": "Видеозвонок: нет разрешения на микрофон ({browser})",
    "lesson.call_failed.device_busy": "Видеозвонок: камера или микрофон заняты ({browser})",
    "lesson.call_failed.device_missing": "Видеозвонок: камера или микрофон не найдены ({browser})",
    "lesson.call_failed.unsupported": "Видеозвонок: браузер не умеет звонки ({browser})",
    "lesson.call_failed.network": "Видеозвонок: сеть не пускает ({browser})",
    "lesson.call_failed.server": "Видеозвонок: видеосервер не ответил ({browser})",
    "lesson.call_failed.lost": "Видеозвонок: связь пропала и не вернулась ({browser})",
    "lesson.call_failed.other": "Видеозвонок: неизвестная ошибка ({browser})",
    "lesson.call_removed": "Ученик удалён из видеозвонка: {name}",
    "lesson.call_allowed": "Ученика снова пустили в видеозвонок: {name}",
    // Открытые занятия. {startsAt} — ISO-дата, форматируется по языку.
    "lesson.open_created": "Создано открытое занятие: {startsAt}, мест: {capacity}",
    "lesson.lead_taken": "Учитель взял открытое занятие",
    "lesson.lead_released": "Учитель отказался от открытого занятия",
    "lesson.lead_assigned": "Разработчик назначил ведущих: {name}",
    "lesson.lead_cleared": "Разработчик снял всех ведущих с занятия",
    "lesson.auto_results":
      "Итоги закрыты автоматически: не решил — {notSolved}, не успел — {skipped}, отметок посещаемости — {attendance}",
    "solution.check": "Автопроверка: верно {correct}, с ошибкой {incorrect}, не распознано {uncertain}",
    "solution.check.failed": "Автопроверка не удалась",
    // {verdict} — код correct/incorrect/uncertain, подпись из verdicts.
    "lesson_item.check": "Классная работа: № {number} — {verdict}",
    "lesson_item.check.failed": "Проверка классной работы не удалась",
    "lesson_plan.shortlist": "Отбор кандидатов на занятие для ученика {name}",
    "lesson_plan.generate": "Подбор набора на занятие для ученика {name}",
    "homework_plan.shortlist": "Отбор кандидатов в ДЗ для ученика {name}",
    "homework_plan.generate": "Подбор домашнего задания для ученика {name}",
    "homework_plan.edit": "Правка ДЗ по просьбе учителя для ученика {name}",
    "student_portrait.generate": "Резюме об ученике {name} для вкладки «Об ученике»",
    // Действия дев-панели: тот же текст показывается разработчику как результат.
    "developer.settings_saved": "Настройки сохранены и применены — подействуют в течение 15 секунд.",
    "developer.settings_failed": "Не удалось сохранить настройки. Применена ли миграция SiteSetting?",
    "developer.ai_disabled": "ИИ выключен или не настроен ключ/модель.",
    "developer.ai_ping": "Модель отвечает: {model} · {elapsedMs} мс.",
    "developer.ai_ping_failed": "Модель недоступна: {reason}.",
    "developer.ai_ping_timeout": "Модель недоступна: таймаут 20 секунд.",
    "developer.ai_ping_both": "Обе модели отвечают: {model} · {elapsedMs} мс, отсев {shortlistModel} · {shortlistMs} мс.",
    "developer.ai_ping_all": "Модели отвечают, мс: {models}.",
    "developer.ai_ping_check_failed":
      "Основная модель отвечает ({model} · {elapsedMs} мс), модель проверок {checkModel} недоступна: {reason}. Проверки решений не работают.",
    "developer.ai_ping_shortlist_failed":
      "Основная модель отвечает ({model} · {elapsedMs} мс), модель отсева {shortlistModel} недоступна: {reason}. Отсев пойдёт на основной модели.",
    "developer.retention_run": "Автоудаление выполнено: снято ссылок на фото — {photos}, удалено файлов — {files}.",
    "developer.retention_failed": "Автоудаление не выполнено — подробности в логах сервера.",
    // Старые записи журнала: тогда сбрасывался только бюджет проверок ДЗ.
    "developer.ai_budget_reset": "Дневной бюджет автопроверки сброшен.",
    "developer.ai_budgets_reset": "Дневные бюджеты ИИ сброшены: проверки ДЗ, сдачи на занятии, подбор и резюме.",
    "developer.ai_budget_reset_failed": "Не удалось сбросить бюджет — подробности в логах сервера.",
    "developer.checks_unfrozen": "Зависших проверок снято: {count}.",
    "developer.checks_unfrozen_failed": "Не удалось снять зависшие проверки — подробности в логах сервера.",
    "developer.caches_flushed": "Кэши платформы сброшены.",
    "developer.telegram_not_configured": "Telegram не настроен: нет TELEGRAM_ALERT_BOT_TOKEN или TELEGRAM_ALERT_CHAT_ID.",
    "developer.telegram_test_direct": "Тестовое сообщение ушло в Telegram напрямую.",
    "developer.telegram_test_relay": "Тестовое сообщение ушло в Telegram через ретранслятор (напрямую не вышло).",
    "developer.telegram_test_failed": "Тестовое сообщение не дошло: {reason}",
    "developer.availability_disabled": "Монитор выключен: на сервере не задан AVAILABILITY_CHECK_URL.",
    "developer.availability_busy": "Проверка уже идёт — результат появится через полминуты.",
    "developer.availability_check":
      "Сайт открылся с {ok} из {total} узлов: Россия {ruOk}/{ruTotal}, за границей {abroadOk}/{abroadTotal}.",
    "developer.availability_check_failed": "Проверка не удалась: {reason}",
    "developer.broadcast_invalid": "Заполните заголовок и выберите получателей.",
    "developer.broadcast_sent": "Уведомление отправлено ученикам: {count}.",
    // С 10.12.2026 — с заголовком (старые записи журнала остаются на шаблоне выше).
    "developer.broadcast_sent_titled": "Уведомление «{title}» отправлено ученикам: {count}.",
    // Коды source/previousStatus/status/decision — подписи из dict.progress.
    "progress.status": "{source}: {previousStatus} → {status}. {decision}",
    // ДЗ. {deadlineAt} — ISO-дата, форматируется по языку и поясу читателя.
    "homework.assigned": "Выдано ДЗ ученику {name}: номеров {count}, срок {deadlineAt}",
    "homework.assigned_from_plan": "Выдано ДЗ из черновика ИИ ученику {name}: номеров {count}, срок {deadlineAt}",
    "homework.cancelled": "Отменено ДЗ ученика {name}: стёрто фото {photos}, проверок {checks}",
    "homework.ai_edit_requested": "Учитель попросил ИИ изменить ДЗ ученика {name}",
    "homework.ai_edit_applied": "ИИ изменил ДЗ ученика {name}: добавлено {added}, убрано {removed}",
    // {reason} — код planErrors, подпись из dict.planner.planErrors.
    "homework.ai_edit_failed": "ИИ-правка ДЗ ученика {name} не применена: {reason}",
    // Занятия и запись. {names} — ученики через запятую.
    "lesson.created": "Назначено занятие «{title}» на {startsAt}: {names}",
    // {status} — код AttendanceStatus, подпись из dict.planner.attendance.
    "lesson.attendance": "Посещаемость ученика {name}: {status}",
    "open_lesson.signed_up": "Запись на занятие «{title}», {startsAt}",
    "open_lesson.signup_cancelled": "Отмена записи на занятие «{title}», {startsAt}",
    "open_lesson.join_requested": "Просьба пустить на идущее занятие «{title}»",
    "open_lesson.join_withdrawn": "Просьба пустить на занятие «{title}» отозвана",
    // Без рода: «Ученика Мария Волкова пустили» звучало о девочке в мужском роде (QA 10.12.2026).
    "open_lesson.join_approved": "Пустили на занятие «{title}»: {name}",
    "open_lesson.join_declined": "Отказали в занятии «{title}»: {name}",
    // Входы и пароли.
    "auth.login.blocked": "Вход заблокирован: слишком много попыток для {login}, ещё {minutes} мин",
    "profile.password_changed": "Пароль изменён в профиле",
    "profile.name_changed": "Имя изменено в профиле: «{from}» → «{to}»",
    "profile.password_change_rejected": "Смена пароля отклонена: неверный текущий пароль",
    // Ученики и звонки. {changes} собирается из speedFrom/speedTo/noteChanged (profileChanges ниже).
    "student_profile.updated": "Подсказки ИИ об ученике {name}: {changes}",
    // Комментарий звонка в журнал не пишется — это персональные данные.
    "parent_call.reached": "Звонок родителям ученика {name}: дозвонились",
    "parent_call.no_answer": "Звонок родителям ученика {name}: не ответили",
    // Банк задач. {kind} — theory/homework/answers, подпись из fileKinds.
    "topic.updated": "Тема «{title}» изменена: номеров добавлено {added}, убрано {removed}",
    "topic.imported": "Импорт в тему «{title}»: добавлено {created}, заполнено {filled}, перезаписано {overwritten}",
    "topic.file_deleted": "Из темы «{title}» удалён файл: {kind}",
    // ИИ не запустился или ничего не дал. {kind}/{reason} — коды aiKinds/aiRefusals и planErrors.
    "ai.refused": "ИИ не запущен ({kind}): {reason}",
    "ai.plan_failed": "Подбор для ученика {name} без результата: {reason}",
    // {changes} — «ключ: было → стало; …», ключи настроек как в коде (lib/site-settings.ts).
    "developer.settings_changed": "Изменены настройки: {changes}",
    "developer.settings_unchanged": "Настройки сохранены без изменений",
    // Автоматика и сбои сервера.
    "system.retention": "Автоочистка: снято фото {photos}, удалено файлов {files}, записей журнала {audit}",
    "system.digest_failed": "Вечерняя сводка в Telegram не отправлена",
    // {title} — человеческое имя события: eventTitles ниже, у незнакомого — его код.
    "server.error": "Сбой: {title}"
  },
  // Названия известных сбоев: журнал и алерты в Telegram (lib/telegram-alert-enrich.ts).
  eventTitles: {
    "lesson_plan.generate.failed": "ИИ-подбор занятия упал",
    "lesson_plan.queue_failed": "Очередь ИИ-подбора упала",
    "lesson_plan.resume.failed": "Не удалось возобновить ИИ-подбор после рестарта",
    "homework_plan.generate.failed": "ИИ-подбор ДЗ упал",
    "solution.check.failed": "Автопроверка ДЗ упала",
    "solution.check.queue_failed": "Очередь автопроверки упала",
    "solution.check.resume_failed": "Прерванные перезапуском проверки не вернулись в очередь",
    "storage.read.failed": "Хранилище файлов не отдаёт файл",
    "storage.delete.failed": "Файл не удалился из хранилища",
    "lesson_check.failed": "Проверка на занятии упала",
    "lesson.finish.failed": "Не удалось завершить занятие",
    "lesson_plan.result_update_failed": "Не сохранился итог занятия",
    "retention.sweep_failed": "Чистка старых фото упала",
    "rate_limit.persistent_consume.failed": "Сломался счётчик лимитов в базе",
    "auth.current_user.resolve_failed": "Не удалось определить пользователя по сессии",
    "auth.login.failed": "Вход сломался",
    "auth.login.rate_limited": "Подбор пароля: сработал лимит на входе",
    "pdf.render.failed": "Печатная раздатка не собралась",
    "topic.delete.failed": "Не удалось удалить тему",
    "student.delete.failed": "Не удалось удалить ученика"
  },
  verdicts: {
    correct: "верно",
    incorrect: "с ошибкой",
    uncertain: "не распознано"
  },
  // Имена системных акторов — снимок в AuditLog.actorName.
  actors: {
    autoCheck: "Автопроверка",
    lessonAutoFinish: "Автозавершение занятия"
  },
  // Части записей журнала: подписи кодов из params.
  profileChanges: {
    speed: "скорость {from} → {to}",
    note: "заметка изменена",
    none: "без изменений",
    empty: "—"
  },
  fileKinds: {
    theory: "теория",
    homework: "домашнее задание",
    answers: "ответы"
  },
  aiKinds: {
    homeworkChecks: "проверка ДЗ",
    lessonChecks: "проверка на занятии",
    plans: "подбор занятия или ДЗ",
    portraits: "резюме об ученике"
  },
  aiRefusals: {
    budgetExhausted: "дневной бюджет исчерпан",
    queueFull: "очередь переполнена"
  }
};

export const auditEn: typeof auditRu = {
  templates: {
    "auth.login": "Signed in",
    "auth.login.failed": "Failed sign-in: {login}",
    "auth.logout": "Signed out",
    "student.created": "Student {name} created",
    "student.deleted": "Student {name} deleted with all their work",
    "student.deleted_with_lessons": "Student {name} deleted with all their work; upcoming lessons deleted: {count}",
    "student.password_reset": "Student's password reset",
    "teacher.password_reset": "Teacher's password reset",
    "account.created": "Account {name} created ({role})",
    "account.owner_changed": "Students reassigned to another teacher: {count}",
    "teacher.deleted": "Teacher {name} deleted; students reassigned: {count}",
    "teacher.deleted_lessons_kept": "Teacher {name} deleted; lessons left without a teacher: {count}",
    "topic.created": "Topic “{title}” created, problems: {count}",
    "topic.deleted": "Topic deleted, files cleaned up: {count}",
    "lesson.scheduled": "Lesson time: {startsAt}",
    "lesson.finished_early": "Lesson finished early",
    "lesson.deleted": "Lesson deleted together with its sets and results; participants: {count}",
    "lesson.call_failed.camera_denied": "Video call: no permission for the camera ({browser})",
    "lesson.call_failed.mic_denied": "Video call: no permission for the microphone ({browser})",
    "lesson.call_failed.device_busy": "Video call: the camera or microphone is in use ({browser})",
    "lesson.call_failed.device_missing": "Video call: no camera or microphone found ({browser})",
    "lesson.call_failed.unsupported": "Video call: the browser doesn't support calls ({browser})",
    "lesson.call_failed.network": "Video call: the network blocks it ({browser})",
    "lesson.call_failed.server": "Video call: the video server didn't respond ({browser})",
    "lesson.call_failed.lost": "Video call: the connection was lost ({browser})",
    "lesson.call_failed.other": "Video call: unknown error ({browser})",
    "lesson.call_removed": "Student removed from the video call: {name}",
    "lesson.call_allowed": "Student let back into the video call: {name}",
    "lesson.open_created": "Open lesson created: {startsAt}, places: {capacity}",
    "lesson.lead_taken": "A teacher took an open lesson",
    "lesson.lead_released": "A teacher stepped down from an open lesson",
    "lesson.lead_assigned": "A developer assigned the teachers: {name}",
    "lesson.lead_cleared": "A developer removed all teachers from the lesson",
    "lesson.auto_results":
      "Results closed automatically: not solved — {notSolved}, not reached — {skipped}, attendance marks — {attendance}",
    "solution.check": "AI check: correct {correct}, incorrect {incorrect}, unrecognised {uncertain}",
    "solution.check.failed": "AI check failed",
    "lesson_item.check": "Classwork: problem {number} — {verdict}",
    "lesson_item.check.failed": "Classwork check failed",
    "lesson_plan.shortlist": "Shortlisting lesson candidates for {name}",
    "lesson_plan.generate": "Selecting a lesson set for {name}",
    "homework_plan.shortlist": "Shortlisting homework candidates for {name}",
    "homework_plan.generate": "Selecting homework for {name}",
    "homework_plan.edit": "Editing homework on the teacher's request for {name}",
    "student_portrait.generate": "Summary of {name} for the “About the student” tab",
    "developer.settings_saved": "Settings saved and applied — they take effect within 15 seconds.",
    "developer.settings_failed": "Could not save the settings. Has the SiteSetting migration been applied?",
    "developer.ai_disabled": "AI is turned off or the key/model is not configured.",
    "developer.ai_ping": "The model responds: {model} · {elapsedMs} ms.",
    "developer.ai_ping_failed": "The model is unavailable: {reason}.",
    "developer.ai_ping_timeout": "The model is unavailable: 20-second timeout.",
    "developer.ai_ping_both": "Both models respond: {model} · {elapsedMs} ms, shortlist {shortlistModel} · {shortlistMs} ms.",
    "developer.ai_ping_all": "Models respond, ms: {models}.",
    "developer.ai_ping_check_failed":
      "The main model responds ({model} · {elapsedMs} ms), the check model {checkModel} is unavailable: {reason}. Solution checks don't work.",
    "developer.ai_ping_shortlist_failed":
      "The main model responds ({model} · {elapsedMs} ms), the shortlist model {shortlistModel} is unavailable: {reason}. Shortlisting will use the main model.",
    "developer.retention_run": "Auto-deletion done: photo links removed — {photos}, files deleted — {files}.",
    "developer.retention_failed": "Auto-deletion failed — see the server logs for details.",
    "developer.ai_budget_reset": "The daily AI check budget has been reset.",
    "developer.ai_budgets_reset": "Daily AI budgets reset: homework checks, lesson submissions, planning and summaries.",
    "developer.ai_budget_reset_failed": "Could not reset the budget — see the server logs for details.",
    "developer.checks_unfrozen": "Stuck checks cleared: {count}.",
    "developer.checks_unfrozen_failed": "Could not clear stuck checks — see the server logs for details.",
    "developer.caches_flushed": "Platform caches flushed.",
    "developer.telegram_not_configured": "Telegram is not configured: TELEGRAM_ALERT_BOT_TOKEN or TELEGRAM_ALERT_CHAT_ID is missing.",
    "developer.telegram_test_direct": "The test message reached Telegram directly.",
    "developer.telegram_test_relay": "The test message reached Telegram via the relay (the direct route failed).",
    "developer.telegram_test_failed": "The test message did not get through: {reason}",
    "developer.availability_disabled": "The monitor is off: AVAILABILITY_CHECK_URL is not set on the server.",
    "developer.availability_busy": "A check is already running — the result will appear in half a minute.",
    "developer.availability_check":
      "The site opened from {ok} of {total} nodes: Russia {ruOk}/{ruTotal}, abroad {abroadOk}/{abroadTotal}.",
    "developer.availability_check_failed": "The check failed: {reason}",
    "developer.broadcast_invalid": "Fill in the title and choose recipients.",
    "developer.broadcast_sent": "Notification sent to students: {count}.",
    "developer.broadcast_sent_titled": "Notification “{title}” sent to students: {count}.",
    "progress.status": "{source}: {previousStatus} → {status}. {decision}",
    "homework.assigned": "Homework assigned to {name}: problems {count}, due {deadlineAt}",
    "homework.assigned_from_plan": "Homework from an AI draft assigned to {name}: problems {count}, due {deadlineAt}",
    "homework.cancelled": "Homework of {name} cancelled: photos erased {photos}, checks {checks}",
    "homework.ai_edit_requested": "A teacher asked AI to change the homework of {name}",
    "homework.ai_edit_applied": "AI changed the homework of {name}: added {added}, removed {removed}",
    "homework.ai_edit_failed": "AI edit of the homework of {name} not applied: {reason}",
    "lesson.created": "Lesson “{title}” scheduled for {startsAt}: {names}",
    "lesson.attendance": "Attendance of {name}: {status}",
    "open_lesson.signed_up": "Signed up for “{title}”, {startsAt}",
    "open_lesson.signup_cancelled": "Cancelled the sign-up for “{title}”, {startsAt}",
    "open_lesson.join_requested": "Asked to join the lesson in progress “{title}”",
    "open_lesson.join_withdrawn": "Withdrew the request to join “{title}”",
    "open_lesson.join_approved": "{name} was let into “{title}”",
    "open_lesson.join_declined": "{name} was not let into “{title}”",
    "auth.login.blocked": "Sign-in blocked: too many attempts for {login}, {minutes} more min",
    "profile.password_changed": "Password changed in the profile",
    "profile.name_changed": "Name changed in the profile: “{from}” → “{to}”",
    "profile.password_change_rejected": "Password change rejected: wrong current password",
    "student_profile.updated": "AI hints about {name}: {changes}",
    "parent_call.reached": "Call to the parents of {name}: reached",
    "parent_call.no_answer": "Call to the parents of {name}: no answer",
    "topic.updated": "Topic “{title}” changed: problems added {added}, removed {removed}",
    "topic.imported": "Import into “{title}”: added {created}, filled {filled}, overwritten {overwritten}",
    "topic.file_deleted": "File removed from “{title}”: {kind}",
    "ai.refused": "AI not started ({kind}): {reason}",
    "ai.plan_failed": "Selection for {name} gave no result: {reason}",
    "developer.settings_changed": "Settings changed: {changes}",
    "developer.settings_unchanged": "Settings saved without changes",
    "system.retention": "Auto-cleanup: photos unlinked {photos}, files deleted {files}, log entries {audit}",
    "system.digest_failed": "The evening Telegram digest was not sent",
    "server.error": "Failure: {title}"
  },
  eventTitles: {
    "lesson_plan.generate.failed": "AI selection for a lesson failed",
    "lesson_plan.queue_failed": "The AI selection queue failed",
    "lesson_plan.resume.failed": "AI selection could not be resumed after a restart",
    "homework_plan.generate.failed": "AI selection for homework failed",
    "solution.check.failed": "The AI homework check failed",
    "solution.check.queue_failed": "The AI check queue failed",
    "solution.check.resume_failed": "Checks interrupted by a restart did not return to the queue",
    "storage.read.failed": "The file storage does not return a file",
    "storage.delete.failed": "A file was not deleted from the storage",
    "lesson_check.failed": "The AI check in a lesson failed",
    "lesson.finish.failed": "The lesson could not be finished",
    "lesson_plan.result_update_failed": "The lesson result was not saved",
    "retention.sweep_failed": "The clean-up of old photos failed",
    "rate_limit.persistent_consume.failed": "The limit counter in the database broke",
    "auth.current_user.resolve_failed": "The user could not be identified by session",
    "auth.login.failed": "Sign-in broke",
    "auth.login.rate_limited": "Password guessing: the sign-in limit was hit",
    "pdf.render.failed": "The printable handout was not built",
    "topic.delete.failed": "The topic could not be deleted",
    "student.delete.failed": "The student could not be deleted"
  },
  verdicts: {
    correct: "correct",
    incorrect: "incorrect",
    uncertain: "unrecognised"
  },
  actors: {
    autoCheck: "AI check",
    lessonAutoFinish: "Lesson auto-finish"
  },
  profileChanges: {
    speed: "speed {from} → {to}",
    note: "note changed",
    none: "no changes",
    empty: "—"
  },
  fileKinds: {
    theory: "theory",
    homework: "homework",
    answers: "answers"
  },
  aiKinds: {
    homeworkChecks: "homework check",
    lessonChecks: "lesson check",
    plans: "lesson or homework selection",
    portraits: "student summary"
  },
  aiRefusals: {
    budgetExhausted: "daily budget exhausted",
    queueFull: "queue is full"
  }
};

export const notificationsRu = {
  homeworkAssigned: {
    titleAssigned: "Учитель выдал ДЗ по теме «{topic}»",
    titleAssignedMany: "Учитель выдал ДЗ по темам: {topic}",
    titleEdited: "Учитель изменил ДЗ по теме «{topic}»",
    titleEditedMany: "Учитель изменил ДЗ по темам: {topic}",
    // Текст правки называет номера («Добавлен № 204 · убран № 112 · срок …»), нулевые части не
    // пишутся (решение владельца 09.12.2026). Части собираются через « · », первая — с заглавной.
    editedAddedOne: "добавлен № {numbers}",
    editedAddedMany: "добавлены № {numbers}",
    editedRemovedOne: "убран № {numbers}",
    editedRemovedMany: "убраны № {numbers}",
    // Старые уведомления без кодов номеров — только числа.
    editedAddedCount: "добавлено номеров: {n}",
    editedRemovedCount: "убрано номеров: {n}",
    editedDeadline: "срок {deadline}",
    titleDeadline: "Назначен срок по теме «{topic}»",
    // «срок», как в уведомлении о правке ДЗ, а не «дедлайн» (решение владельца 09.12.2026).
    bodyOne: "Номер {numbers} · срок {deadline}",
    bodyMany: "Номера {numbers} · срок {deadline}",
    fallbackTopic: "Тема"
  },
  homeworkChecked: {
    title: "Результат автопроверки готов",
    body: "Автопроверка: верно — {correct}, перерешать — {incorrect}{uncertain}. {statuses}",
    uncertainSuffix: ", нужна ручная проверка — {uncertain}",
    statusesUpdated: "Обновлено статусов: {count}.",
    statusesUnchanged: "Статусы не изменены."
  },
  // Ученику: учитель сам отметил номера присланного ДЗ. {homework} — «ДЗ 2 · Логарифмы»; нули не пишутся.
  homeworkReviewed: {
    title: "Учитель проверил ДЗ",
    body: "{homework}: {result}",
    solved: "решено — {n}",
    mistakes: "с ошибками — {n}",
    unsolved: "не решено — {n}"
  },
  // Учителю: ученик прикрепил фото к ДЗ; после автопроверки в той же строке — её итог.
  homeworkSubmitted: {
    titleMale: "{name} прислал решение",
    titleFemale: "{name} прислала решение",
    titleUnknown: "Новое решение: {name}",
    waitingForms: ["{n} фото ждёт проверки", "{n} фото ждут проверки", "{n} фото ждут проверки"],
    checked: "автопроверка: {summary}",
    correct: "верно — {n}",
    incorrect: "неверно — {n}",
    uncertain: "вам на проверку — {n}",
    nothingFound: "автопроверка не нашла на фото номеров из этого ДЗ",
    // Номера отметил учитель, без автопроверки.
    reviewed: "проверено учителем"
  },
  // Занятие удалено до начала: открытое, на которое ученик был записан, или назначенное ему учителем.
  lessonCancelled: {
    title: "Занятие «{title}» отменено",
    body: "Оно было назначено на {date}. Запись снята — выбери другое занятие в расписании.",
    bodyAssigned: "Оно было назначено на {date}."
  },
  // Доска занятия закрылась: её PDF можно скачать ещё 7 дней.
  whiteboardPdf: {
    title: "Доска занятия «{title}» сохранена",
    body: "PDF доски можно скачать до {date}: нажми на уведомление или открой занятие в расписании."
  },
  // Ученик попросился на идущее открытое занятие, ведущий решил: пустил или отказал.
  lessonJoinDecided: {
    titleApproved: "Тебя пустили на занятие «{title}»",
    bodyApproved: "Задания — на вкладке «Занятие».",
    titleDeclined: "На занятие «{title}» пустить не получилось",
    bodyDeclined: "Выбери другое занятие в расписании."
  },
  // Учитель назначил ученику урок (или перенёс его время).
  lessonScheduled: {
    title: "Назначено занятие: {title}",
    body: "Когда: {date}. Подробности — в расписании.",
    titleMoved: "Занятие «{title}» перенесено",
    bodyMoved: "Новое время: {date}."
  },
  parentCall: {
    // Сводка разработчику: одна на всех учеников.
    summaryTitleForms: ["Пора позвонить: {n} ученик", "Пора позвонить: {n} ученика", "Пора позвонить: {n} учеников"],
    summaryDue: "С их родителями не говорили 30 дней и дольше.",
    summaryOverdue: "Просрочено, 45 дней и дольше без разговора: {n}. Они первые в списке.",
    titleDue: "Пора позвонить родителям",
    titleOverdue: "Звонок родителям просрочен",
    // {ago} — «31 день назад»: с формой по числу, а не «дн.» (QA 09.12.2026).
    bodyReached: "{name}: последний звонок был {ago}.",
    daysAgoForms: ["{n} день назад", "{n} дня назад", "{n} дней назад"],
    bodyNoCalls: "{name}: успешных звонков ещё не было."
  },
  devErrors: {
    title: "Ошибки на платформе: {count} за сутки",
    body: "Загляните в журнал действий — там видно, какие вызовы упали и почему."
  },
  devBudgetOut: {
    title: "Дневной бюджет ИИ исчерпан",
    body: "Проверки и подбор остановлены до сброса окна: {used} из {limit} за 24 часа."
  },
  devBudgetWarn: {
    title: "Бюджет ИИ на исходе",
    body: "Использовано {used} из {limit} запусков за 24 часа — осталось меньше 20%."
  },
  devStaleChecks: {
    title: "Зависшие проверки: {count}",
    body: "Проверки в очереди дольше 30 минут — ученики ждут. Кнопка «Разморозить» — в действиях панели."
  },
  devStorage: {
    title: "Хранилище файлов разрослось: {gb} ГБ",
    body: "Проверьте срок хранения фото решений и запустите очистку в действиях панели."
  }
};

export const notificationsEn: typeof notificationsRu = {
  homeworkAssigned: {
    titleAssigned: "Your teacher assigned homework on “{topic}”",
    titleAssignedMany: "Your teacher assigned homework on several topics: {topic}",
    titleEdited: "Your teacher changed the homework on “{topic}”",
    titleEditedMany: "Your teacher changed the homework on several topics: {topic}",
    editedAddedOne: "added No. {numbers}",
    editedAddedMany: "added Nos. {numbers}",
    editedRemovedOne: "removed No. {numbers}",
    editedRemovedMany: "removed Nos. {numbers}",
    editedAddedCount: "problems added: {n}",
    editedRemovedCount: "problems removed: {n}",
    editedDeadline: "due {deadline}",
    titleDeadline: "A due date was set for “{topic}”",
    bodyOne: "Problem {numbers} · due {deadline}",
    bodyMany: "Problems {numbers} · due {deadline}",
    fallbackTopic: "Topic"
  },
  homeworkChecked: {
    title: "Your AI check result is ready",
    body: "AI check: correct — {correct}, to redo — {incorrect}{uncertain}. {statuses}",
    uncertainSuffix: ", needs manual review — {uncertain}",
    statusesUpdated: "Statuses updated: {count}.",
    statusesUnchanged: "Statuses unchanged."
  },
  homeworkReviewed: {
    title: "Your teacher checked your homework",
    body: "{homework}: {result}",
    solved: "solved — {n}",
    mistakes: "with mistakes — {n}",
    unsolved: "not solved — {n}"
  },
  homeworkSubmitted: {
    titleMale: "{name} sent a solution",
    titleFemale: "{name} sent a solution",
    titleUnknown: "{name} sent a solution",
    waitingForms: ["{n} photo waiting for review", "{n} photos waiting for review"],
    checked: "AI check: {summary}",
    correct: "correct — {n}",
    incorrect: "incorrect — {n}",
    uncertain: "for you to review — {n}",
    nothingFound: "the AI check did not find this homework's problems in the photos",
    reviewed: "reviewed by the teacher"
  },
  lessonCancelled: {
    title: "The lesson “{title}” was cancelled",
    body: "It was scheduled for {date}. Your place was removed — pick another lesson in the schedule.",
    bodyAssigned: "It was scheduled for {date}."
  },
  whiteboardPdf: {
    title: "The whiteboard of “{title}” has been saved",
    body: "You can download the whiteboard PDF until {date}: tap this notification or open the lesson in the schedule."
  },
  lessonJoinDecided: {
    titleApproved: "You were let into the lesson “{title}”",
    bodyApproved: "Your problems are on the Lesson tab.",
    titleDeclined: "You couldn't be let into the lesson “{title}”",
    bodyDeclined: "Pick another lesson in the schedule."
  },
  lessonScheduled: {
    title: "Lesson scheduled: {title}",
    body: "When: {date}. See the schedule for details.",
    titleMoved: "The lesson “{title}” was rescheduled",
    bodyMoved: "New time: {date}."
  },
  parentCall: {
    summaryTitleForms: ["Time to call the parents: {n} student", "Time to call the parents: {n} students"],
    summaryDue: "No one has spoken to their parents for 30 days or more.",
    summaryOverdue: "Overdue, 45 days or more without a talk: {n}. They are first in the list.",
    titleDue: "Time to call the parents",
    titleOverdue: "Parent call is overdue",
    bodyReached: "{name}: the last call was {ago}.",
    daysAgoForms: ["{n} day ago", "{n} days ago"],
    bodyNoCalls: "{name}: no successful calls yet."
  },
  devErrors: {
    title: "Platform errors: {count} in the last day",
    body: "Check the activity log — it shows which calls failed and why."
  },
  devBudgetOut: {
    title: "Daily AI budget exhausted",
    body: "Checks and selection are paused until the window resets: {used} of {limit} in 24 hours."
  },
  devBudgetWarn: {
    title: "AI budget running low",
    body: "{used} of {limit} runs used in 24 hours — less than 20% left."
  },
  devStaleChecks: {
    title: "Stuck checks: {count}",
    body: "Checks have been queued for over 30 minutes — students are waiting. Use “Unfreeze” in the panel actions."
  },
  devStorage: {
    title: "File storage has grown: {gb} GB",
    body: "Review the solution photo retention period and run the cleanup in the panel actions."
  }
};
