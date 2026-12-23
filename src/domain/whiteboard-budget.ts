// Ported 1:1 from the site (lib/whiteboard-budget.ts) — only the imports differ. Re-port instead of hand-editing.
/* eslint-disable @typescript-eslint/array-type -- the site writes `Array<…>`; the body stays verbatim to re-port */
import {
  canEditWhiteboardItem,
  parseItemData,
  WHITEBOARD_LEADER_IMAGE_RESERVE,
  WHITEBOARD_LEADER_RESERVE,
  WHITEBOARD_MAX_IMAGES,
  WHITEBOARD_MAX_IMAGES_PER_STUDENT,
  WHITEBOARD_MAX_ITEMS,
  WHITEBOARD_MAX_ITEMS_PER_STUDENT,
  type StrokeData,
  type TextData,
  type WhiteboardItemData,
  type WhiteboardItemKindName,
  type WhiteboardOp,
  type WhiteboardRole,
  type WhiteboardState
} from "./whiteboard";

/*
 * Объём доски и план записи пачки правок — чистые правила (тесты — tests/whiteboard-budget.test.ts).
 *
 * Счёта элементов мало: в одной линии до 3000 точек, и 3000 таких линий — сотни мегабайт, которые каждый вход
 * на доску и сборка PDF читали бы целиком. Поэтому у доски есть бюджет веса: точка линии — 1, знак карточки — 1.
 *
 * Откуда числа. Перо даёт до 240 точек в секунду, на листе оно при письме примерно 40 % времени. Кто пишет
 * половину занятия в 90 минут, набирает не больше 5400 × 0,5 × 0,4 × 240 ≈ 260 тысяч точек, обычно — 60–130
 * тысяч (палец и мышь дают вдвое-вчетверо меньше точек). Ученику — 600 тысяч, доске — 1,6 миллиона: это в среднем
 * 200 точек на каждый из 8000 возможных элементов при обычных 40–100.
 */
export const WHITEBOARD_MAX_WEIGHT = 1_600_000;
export const WHITEBOARD_LEADER_WEIGHT_RESERVE = 400_000;
export const WHITEBOARD_MAX_WEIGHT_PER_STUDENT = 600_000;

/** Фото из браузера — JPEG до 1600 px, обычно 200–500 КБ; потолок — с запасом на самые подробные. */
export const WHITEBOARD_MAX_IMAGE_BYTES_TOTAL = 48 * 1024 * 1024;
export const WHITEBOARD_LEADER_IMAGE_BYTES_RESERVE = 16 * 1024 * 1024;
export const WHITEBOARD_MAX_IMAGE_BYTES_PER_STUDENT = 16 * 1024 * 1024;

/** Карточек условий и знаков в них: формулы каждой карточки PDF и снимок доски набирают на сервере. */
export const WHITEBOARD_MAX_CARDS = 300;
export const WHITEBOARD_MAX_CARD_CHARS = 200_000;

/** Сколько лежит на доске — вместе со стёртым: его ещё можно вернуть «Отменой». */
export type WhiteboardUsage = {
  items: number;
  weight: number;
  images: number;
  imageBytes: number;
  cards: number;
  cardChars: number;
};

export const EMPTY_WHITEBOARD_USAGE: WhiteboardUsage = { items: 0, weight: 0, images: 0, imageBytes: 0, cards: 0, cardChars: 0 };

const BOARD_LIMITS: WhiteboardUsage = {
  items: WHITEBOARD_MAX_ITEMS,
  weight: WHITEBOARD_MAX_WEIGHT,
  images: WHITEBOARD_MAX_IMAGES,
  imageBytes: WHITEBOARD_MAX_IMAGE_BYTES_TOTAL,
  cards: WHITEBOARD_MAX_CARDS,
  cardChars: WHITEBOARD_MAX_CARD_CHARS
};
/** До этого запаса ученики не дописывают: ведущему всегда есть место. */
const LEADER_RESERVE: WhiteboardUsage = {
  ...EMPTY_WHITEBOARD_USAGE,
  items: WHITEBOARD_LEADER_RESERVE,
  weight: WHITEBOARD_LEADER_WEIGHT_RESERVE,
  images: WHITEBOARD_LEADER_IMAGE_RESERVE,
  imageBytes: WHITEBOARD_LEADER_IMAGE_BYTES_RESERVE
};
const STUDENT_LIMITS: WhiteboardUsage = {
  ...BOARD_LIMITS,
  items: WHITEBOARD_MAX_ITEMS_PER_STUDENT,
  weight: WHITEBOARD_MAX_WEIGHT_PER_STUDENT,
  images: WHITEBOARD_MAX_IMAGES_PER_STUDENT,
  imageBytes: WHITEBOARD_MAX_IMAGE_BYTES_PER_STUDENT
};

/** Прибавилось ли хоть что-то: перенос и стирание бюджет не тратят и проходят даже на переполненной доске. */
export function growsWhiteboard(added: WhiteboardUsage) {
  return Object.values(added).some((value) => value > 0);
}

/** Помещается ли прибавка. Доска, которая уже больше бюджета, открывается и правится, но не растёт. */
export function fitsWhiteboardBudget(role: WhiteboardRole, total: WhiteboardUsage, own: WhiteboardUsage, added: WhiteboardUsage) {
  return (Object.keys(added) as Array<keyof WhiteboardUsage>).every((key) => {
    if (added[key] <= 0) {
      return true;
    }

    const boardLimit = role === "leader" ? BOARD_LIMITS[key] : BOARD_LIMITS[key] - LEADER_RESERVE[key];

    return total[key] + added[key] <= boardLimit && (role === "leader" || own[key] + added[key] <= STUDENT_LIMITS[key]);
  });
}

/** Вес элемента: точки линии или знаки карточки; у картинки свой счёт — в байтах. */
export function whiteboardItemWeight(kind: WhiteboardItemKindName, data: WhiteboardItemData): number {
  if (kind === "STROKE") {
    return Math.ceil((data as StrokeData).points.length / 2);
  }

  return kind === "TEXT" ? (data as TextData).text.length : 0;
}

/* ───────────── план записи ───────────── */

/** Элемент из базы, на который ссылается пачка (без данных: они тяжёлые и для прав не нужны). */
export type WhiteboardRow = {
  id: string;
  lessonId: string;
  page: number;
  kind: WhiteboardItemKindName;
  authorId: string | null;
  weight: number;
  deleted: boolean;
  createdAt: Date;
};

export type WhiteboardPlannedCreate = {
  id: string;
  page: number;
  kind: "STROKE" | "TEXT";
  data: WhiteboardItemData;
  weight: number;
  deleted: boolean;
};

export type WhiteboardPlan = {
  creates: WhiteboardPlannedCreate[];
  updates: Array<{ row: WhiteboardRow; data: WhiteboardItemData; weight: number }>;
  removed: WhiteboardRow[];
  restored: WhiteboardRow[];
  /** Что в итоге пропало с доски (в том числе созданное и стёртое этой же пачкой). */
  removedIds: string[];
  added: WhiteboardUsage;
  state: WhiteboardState;
  stateChanged: boolean;
  skipped: number;
  /** id уже занят чужим элементом: автор пересоздаст свой с новым id. */
  taken: string[];
};

/** Все id пачки — их строки читаются из базы одним запросом. */
export function whiteboardOpIds(ops: readonly WhiteboardOp[]): string[] {
  const ids = new Set<string>();

  for (const op of ops) {
    if (op.type === "create") {
      op.items.forEach((item) => ids.add(item.id));
    } else if (op.type === "update") {
      ids.add(op.id);
    } else if (op.type !== "state") {
      op.ids.forEach((id) => ids.add(id));
    }
  }

  return [...ids];
}

/**
 * Проигрывает пачку по порядку в памяти и отдаёт только итог: сколько бы раз пачка ни правила один элемент, в базу
 * уйдёт одна запись. Чего нельзя трогать этому человеку или чего нет — пропускается и считается в skipped.
 */
export function planWhiteboardOps(input: {
  ops: readonly WhiteboardOp[];
  rows: readonly WhiteboardRow[];
  lessonId: string;
  role: WhiteboardRole;
  userId: string;
  state: WhiteboardState;
  maxPages: number;
}): WhiteboardPlan {
  type Entry = { row: WhiteboardRow | null; create: WhiteboardPlannedCreate | null; deleted: boolean; data: WhiteboardItemData | null; weight: number };

  const { ops, lessonId, role, userId } = input;
  let state = input.state;
  let stateChanged = false;
  let skipped = 0;
  const taken = new Set<string>();
  const removedIds = new Set<string>();
  const entries = new Map<string, Entry>();
  const foreign = new Set<string>();

  for (const row of input.rows) {
    // Чужая доска: элемента для этой пачки нет, но id занят.
    if (row.lessonId !== lessonId) {
      foreign.add(row.id);
      continue;
    }

    entries.set(row.id, { row, create: null, deleted: row.deleted, data: null, weight: row.weight });
  }

  const editable = (id: string, deleted: boolean) => {
    const entry = entries.get(id);

    return entry && entry.deleted === deleted && canEditWhiteboardItem(role, userId, { authorId: entry.row ? entry.row.authorId : userId }, state)
      ? entry
      : null;
  };

  for (const op of ops) {
    switch (op.type) {
      case "create": {
        for (const item of op.items) {
          const existing = entries.get(item.id);

          // Повтор запроса после обрыва связи: элемент уже записан — не ошибка, просто пропускаем.
          if (existing || foreign.has(item.id) || item.page >= state.pageCount) {
            skipped += 1;

            if (foreign.has(item.id) || (existing?.row && existing.row.authorId !== userId)) {
              taken.add(item.id);
            }
            continue;
          }

          const weight = whiteboardItemWeight(item.kind, item.data);
          entries.set(item.id, { row: null, create: { ...item, weight, deleted: false }, deleted: false, data: null, weight });
        }
        break;
      }
      case "update": {
        const entry = editable(op.id, false);
        const kind = entry?.row?.kind ?? entry?.create?.kind;
        const data = entry && kind ? parseItemData(kind, op.data) : null;

        if (!entry || !kind || !data) {
          skipped += 1;
          break;
        }

        entry.data = data;
        entry.weight = whiteboardItemWeight(kind, data);
        break;
      }
      case "remove":
      case "restore": {
        const removing = op.type === "remove";

        for (const id of op.ids) {
          const entry = editable(id, !removing);

          if (!entry) {
            skipped += 1;
            continue;
          }

          entry.deleted = removing;

          if (removing) {
            removedIds.add(id);
          } else {
            removedIds.delete(id);
          }
        }
        break;
      }
      case "state": {
        // Страницы только добавляются: удалённая страница унесла бы чужие записи.
        const pageCount = Math.min(Math.max(state.pageCount, input.maxPages), Math.max(state.pageCount, op.pageCount ?? state.pageCount));

        state = {
          pageCount,
          studentsLocked: op.studentsLocked ?? state.studentsLocked,
          teacherPage: Math.min(op.teacherPage ?? state.teacherPage, pageCount - 1)
        };
        stateChanged = true;
        break;
      }
    }
  }

  const plan: WhiteboardPlan = {
    creates: [],
    updates: [],
    removed: [],
    restored: [],
    removedIds: [...removedIds],
    added: { ...EMPTY_WHITEBOARD_USAGE },
    state,
    stateChanged,
    skipped,
    taken: [...taken]
  };

  for (const entry of entries.values()) {
    const kind = entry.row?.kind ?? entry.create!.kind;
    const grown = entry.weight - (entry.row?.weight ?? 0);

    plan.added.weight += grown;

    if (kind === "TEXT") {
      plan.added.cardChars += grown;
    }

    if (entry.create) {
      plan.creates.push({ ...entry.create, data: entry.data ?? entry.create.data, weight: entry.weight, deleted: entry.deleted });
      plan.added.items += 1;
      plan.added.cards += kind === "TEXT" ? 1 : 0;
      continue;
    }

    const row = entry.row!;

    if (entry.data) {
      plan.updates.push({ row, data: entry.data, weight: entry.weight });
    }

    if (entry.deleted !== row.deleted) {
      (entry.deleted ? plan.removed : plan.restored).push(row);
    }
  }

  return plan;
}
