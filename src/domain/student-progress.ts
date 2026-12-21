// Ported 1:1 from the site (lib/student-progress.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. Area-only file of the student (94 R27): the mock member
// `studentStudy.getProgressTopics` and the home screen's «Мой прогресс» read it.
/*
 * Блок «Мой прогресс» на главной ученика: темы банка со светофором по номерам. Чистая свёртка —
 * каркас банка (темы и номера без условий, getBankSkeleton) плюс отметки ученика
 * (StudentTopicNumberStatus с цветом). Показываются только темы, где у ученика есть хоть одна
 * отметка: иначе ученик листал бы весь банк. Порядок тем и номеров — как в банке.
 */

export type ProgressMarkStatus = "GREEN" | "YELLOW" | "RED";

export type ProgressSkeletonTopic = {
  id: string;
  title: string;
  homeworkNumbers: readonly { id: string; number: string }[];
};

export type ProgressMark = {
  homeworkNumberId: string;
  status: ProgressMarkStatus | null;
};

export type StudentProgressCounts = {
  green: number;
  yellow: number;
  red: number;
  /** Номера темы без отметки ученика. */
  none: number;
  total: number;
};

export type StudentProgressNumber = {
  id: string;
  number: string;
  status: ProgressMarkStatus | null;
};

export type StudentProgressTopic = {
  id: string;
  title: string;
  counts: StudentProgressCounts;
  numbers: StudentProgressNumber[];
};

function emptyCounts(): StudentProgressCounts {
  return { green: 0, yellow: 0, red: 0, none: 0, total: 0 };
}

function addStatus(counts: StudentProgressCounts, status: ProgressMarkStatus | null) {
  counts.total += 1;

  if (status === "GREEN") {
    counts.green += 1;
  } else if (status === "YELLOW") {
    counts.yellow += 1;
  } else if (status === "RED") {
    counts.red += 1;
  } else {
    counts.none += 1;
  }
}

export function buildStudentProgressTopics(
  topics: readonly ProgressSkeletonTopic[],
  marks: readonly ProgressMark[]
): StudentProgressTopic[] {
  const statusByNumber = new Map<string, ProgressMarkStatus>();

  for (const mark of marks) {
    // Пустой цвет — ручная очистка: такой номер «не отмечен», а не отметка.
    if (mark.status) {
      statusByNumber.set(mark.homeworkNumberId, mark.status);
    }
  }

  if (statusByNumber.size === 0) {
    return [];
  }

  return topics.flatMap((topic) => {
    const counts = emptyCounts();
    const numbers = topic.homeworkNumbers.map((homeworkNumber) => {
      const status = statusByNumber.get(homeworkNumber.id) ?? null;
      addStatus(counts, status);

      return { id: homeworkNumber.id, number: homeworkNumber.number, status };
    });

    return counts.none === counts.total ? [] : [{ id: topic.id, title: topic.title, counts, numbers }];
  });
}

/**
 * Доли полосы светофора в процентах (зелёный, жёлтый, красный; остаток — «не начато»).
 * Ненулевая доля не меньше 2 %, чтобы один красный номер из сотни был виден на полосе.
 */
export function progressBarShares(counts: StudentProgressCounts): { green: number; yellow: number; red: number } {
  if (counts.total <= 0) {
    return { green: 0, yellow: 0, red: 0 };
  }

  const share = (value: number) => (value > 0 ? Math.max(2, (value / counts.total) * 100) : 0);
  const raw = { green: share(counts.green), yellow: share(counts.yellow), red: share(counts.red) };
  const sum = raw.green + raw.yellow + raw.red;

  // Минимальные доли могли вывести сумму за 100 % — сжимаем пропорционально.
  if (sum > 100) {
    const scale = 100 / sum;

    return { green: raw.green * scale, yellow: raw.yellow * scale, red: raw.red * scale };
  }

  return raw;
}
