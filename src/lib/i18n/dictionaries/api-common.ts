// Общие JSON-ошибки API-роутов: одинаковые тексты из разных роутов живут
// здесь, чтобы не множить копии. Специфичные ошибки — в api-student /
// api-content / api-planner. Английская версия типизирована русской.
export const apiCommonRu = {
  sessionExpired: "Сессия истекла. Войдите заново.",
  unauthorized: "Нет доступа.",
  developerRightsRequired: "Нужны права разработчика.",
  invalidData: "Некорректные данные.",
  rateLimited: "Слишком много запросов. Подождите немного и попробуйте снова.",
  serviceUnavailable: "Сервис временно недоступен. Попробуйте снова позже.",
  reportsBusy: "Сервер занят формированием отчётов. Попробуйте через минуту.",
  // {what} — что именно не создано: «Таблица ДЗ», «Колонка deadlineAt».
  migrationMissing: "{what} ещё не создана в PostgreSQL. Сначала примените миграцию.",
  studentNotFound: "Ученик не найден.",
  topicNotFound: "Тема не найдена.",
  numberNotFound: "Номер не найден.",
  homeworkNotFound: "ДЗ не найдено.",
  lessonNotFound: "Занятие не найдено.",
  draftNotFound: "Черновик не найден.",
  studentOrNumberNotFound: "Ученик или номер задания не найден.",
  // Неизвестный адрес под /api/* (app/api/[...path]/route.ts).
  apiNotFound: "Такого адреса API нет.",
  // Доска занятия (app/api/lesson-boards/**).
  whiteboard: {
    notOpenYet: "Доска откроется за 30 минут до начала занятия.",
    closed: "Доска закрыта: она хранится час после занятия.",
    unscheduled: "У занятия нет времени — доска появится, когда его назначат.",
    locked: "Ведущий выключил рисование для учеников.",
    forbidden: "Это может только ведущий занятия.",
    tooMany: "На доске слишком много всего. Очистите страницу или удалите лишние картинки.",
    badImage: "Нужна картинка PNG или JPEG до 4 МБ.",
    badPage: "Такой страницы на доске нет."
  }
};

export const apiCommonEn: typeof apiCommonRu = {
  sessionExpired: "Your session has expired. Please sign in again.",
  unauthorized: "Access denied.",
  developerRightsRequired: "Developer rights are required.",
  invalidData: "Invalid data.",
  rateLimited: "Too many requests. Wait a moment and try again.",
  serviceUnavailable: "The service is temporarily unavailable. Try again later.",
  reportsBusy: "The server is busy generating reports. Try again in a minute.",
  migrationMissing: "{what} hasn't been created in PostgreSQL yet. Apply the migration first.",
  studentNotFound: "Student not found.",
  topicNotFound: "Topic not found.",
  numberNotFound: "Problem not found.",
  homeworkNotFound: "Homework not found.",
  lessonNotFound: "Lesson not found.",
  draftNotFound: "Draft not found.",
  studentOrNumberNotFound: "Student or problem not found.",
  apiNotFound: "No such API endpoint.",
  whiteboard: {
    notOpenYet: "The whiteboard opens 30 minutes before the lesson starts.",
    closed: "The whiteboard is closed: it is kept for an hour after the lesson.",
    unscheduled: "The lesson has no time yet — the whiteboard appears once it is scheduled.",
    locked: "The teacher has turned off drawing for students.",
    forbidden: "Only the lesson's teacher can do this.",
    tooMany: "There is too much on the whiteboard. Clear the page or delete some images.",
    badImage: "A PNG or JPEG image up to 4 MB is required.",
    badPage: "There is no such page on the whiteboard."
  }
};
