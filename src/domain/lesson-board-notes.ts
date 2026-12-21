// Ported 1:1 from the site (lib/lesson-board-notes.ts) — only the imports differ.
/*
 * Пометки доски занятия (решение владельца 09.12.2026, QA цикл 3):
 * - «уже в ДЗ до …» у номера, который сейчас в активном ДЗ ученика. Без запрета: учитель может
 *   нарочно разобрать на занятии номер из ДЗ, но видеть это должен сразу;
 * - «Набор изменён вручную» после резюме ИИ, если набор правили руками после подбора: текст ИИ
 *   («есть только один номер») иначе спорил с набором.
 * Когда набор правили руками, хранится в Lesson.planParams.manualEdits (id участника → ISO): без
 * миграции, а личные параметры участника (LessonParticipant.planParams) не трогаем — там они
 * перекрывали бы параметры подбора урока.
 */

type ManualEdits = Record<string, string>;

function manualEditsOf(planParams: unknown): ManualEdits {
  if (!planParams || typeof planParams !== "object" || Array.isArray(planParams)) {
    return {};
  }

  const raw = (planParams as { manualEdits?: unknown }).manualEdits;

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string")
  );
}

/** Lesson.planParams с отметкой «набор участника правили руками в at». Остальные ключи — как были. */
export function withManualEdit(planParams: unknown, participantId: string, at: Date): Record<string, unknown> {
  const base =
    planParams && typeof planParams === "object" && !Array.isArray(planParams)
      ? (planParams as Record<string, unknown>)
      : {};

  return { ...base, manualEdits: { ...manualEditsOf(planParams), [participantId]: at.toISOString() } };
}

/**
 * Правили ли набор руками после того, как ИИ его собрал (и написал резюме). Без резюме приписка
 * не нужна; правка до подбора (или подбор после правки) резюме не портит.
 */
export function editedAfterPlan(
  planParams: unknown,
  participant: { id: string; planSummary: string | null; planGeneratedAt: Date | string | null }
): boolean {
  if (!participant.planSummary?.trim() || !participant.planGeneratedAt) {
    return false;
  }

  const editedAt = manualEditsOf(planParams)[participant.id];

  if (!editedAt) {
    return false;
  }

  const edited = new Date(editedAt).getTime();
  const generated = new Date(participant.planGeneratedAt).getTime();

  return Number.isFinite(edited) && Number.isFinite(generated) && edited > generated;
}

/**
 * Номера в активных ДЗ ученика: id номера → срок ДЗ (ISO). Активное ДЗ — срок ещё не прошёл
 * (как в досье подбора); ДЗ без срока пометку не даёт. Номер в нескольких активных ДЗ — ближайший срок.
 */
export function activeHomeworkUntil(
  assignments: readonly { deadlineAt: Date | null; numberIds: readonly string[] }[],
  now: Date
): Record<string, string> {
  const until = new Map<string, number>();

  for (const assignment of assignments) {
    if (!assignment.deadlineAt) {
      continue;
    }

    const deadline = assignment.deadlineAt.getTime();

    if (!Number.isFinite(deadline) || deadline < now.getTime()) {
      continue;
    }

    for (const numberId of assignment.numberIds) {
      const current = until.get(numberId);

      if (current === undefined || deadline < current) {
        until.set(numberId, deadline);
      }
    }
  }

  return Object.fromEntries(Array.from(until, ([numberId, deadline]) => [numberId, new Date(deadline).toISOString()]));
}

/** Пометка номера в форме нового занятия: уже разбирали на занятии или он стоит в будущем занятии. */
export type LessonNumberMark = "past" | "planned";

/**
 * Номера занятий ученика (только занятия, не черновики ДЗ): id номера → «был» (занятие уже
 * началось) или «запланирован» (впереди или без времени). Раньше «Уже был на занятии» стояло у
 * номеров черновиков ДЗ и будущих занятий — и у ученика, у которого занятий ещё не было
 * (QA 10.12.2026). Прошедшее занятие важнее запланированного.
 */
export function lessonNumberMarks(
  items: readonly { homeworkNumberId: string; startsAt: Date | null }[],
  now: Date
): Record<string, LessonNumberMark> {
  const marks: Record<string, LessonNumberMark> = {};

  for (const item of items) {
    const past = item.startsAt !== null && item.startsAt.getTime() <= now.getTime();

    if (past) {
      marks[item.homeworkNumberId] = "past";
    } else if (!marks[item.homeworkNumberId]) {
      marks[item.homeworkNumberId] = "planned";
    }
  }

  return marks;
}
