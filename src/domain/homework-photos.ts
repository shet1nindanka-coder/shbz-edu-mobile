// Ported 1:1 from the site (lib/homework-photos.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Фото решений одного ДЗ — все, что ученик когда-либо прикладывал. Фото сдаются партиями: после
 * проверки партия отвязывается от ДЗ и живёт только в истории проверки (HomeworkCheckPhoto).
 * Поэтому «фото ДЗ» — это прикреплённые сейчас плюс фото всех проверок; показывать только
 * прикреплённые нельзя — учитель видел «ученик не прикрепил фото», хотя фото были проверены.
 * Чистая функция, тесты — tests/homework-photos.test.ts.
 */
import { arePhotosReviewed, type TeacherReview } from "./teacher-marks";

export type HomeworkPhotoRef = { fileId: string; originalName: string };

export type HomeworkCheckPhotoRow = HomeworkPhotoRef & {
  checkId: string;
  /** Когда партию отправили на проверку. */
  checkCreatedAt: Date | string;
  checkStatus: string;
};

export type HomeworkPhotoBatch = {
  checkId: string;
  /** ISO-время отправки на проверку. */
  sentAt: string;
  status: string;
  photos: HomeworkPhotoRef[];
};

export type HomeworkPhotoGallery = {
  /** Прикреплены к ДЗ сейчас: автопроверка их ещё не разобрала. */
  pending: HomeworkPhotoRef[];
  /** Когда прикрепили самое свежее из них (ISO): уходит с отметкой учителя — дальше этого фото он решения не видел. */
  newestAt: string | null;
  /** ISO-время последней отметки учителя, если все прикреплённые фото были перед ним: он проверил их сам. */
  reviewedAt: string | null;
  /** Уже отправленные на проверку партии, свежие первыми. */
  checked: HomeworkPhotoBatch[];
  total: number;
};

/**
 * Собирает фото ДЗ без повторов. Одно фото может числиться и прикреплённым, и в проверке (она
 * идёт или не удалась — фото остаются при ДЗ), и в нескольких проверках подряд: оно показывается
 * один раз — среди прикреплённых, а иначе в самой свежей своей проверке.
 *
 * review — что учитель уже посмотрел (lib/teacher-marks.ts). Без него фото «ждали проверки» и после его отметок, и
 * закончить проверку было нечем (тестировщики, 23.12.2026).
 */
export function buildHomeworkPhotoGallery(
  attached: readonly (HomeworkPhotoRef & { attachedAt: Date })[],
  checkPhotos: readonly HomeworkCheckPhotoRow[],
  review: TeacherReview | null = null
): HomeworkPhotoGallery {
  const seen = new Set<string>();
  const pending: HomeworkPhotoRef[] = [];

  for (const photo of attached) {
    if (!seen.has(photo.fileId)) {
      seen.add(photo.fileId);
      pending.push({ fileId: photo.fileId, originalName: photo.originalName });
    }
  }

  const batches = new Map<string, HomeworkPhotoBatch>();
  // Свежие проверки первыми; порядок фото внутри проверки сохраняется (сортировка устойчивая).
  const rows = [...checkPhotos].sort(
    (left, right) => new Date(right.checkCreatedAt).getTime() - new Date(left.checkCreatedAt).getTime()
  );

  for (const row of rows) {
    if (seen.has(row.fileId)) {
      continue;
    }

    seen.add(row.fileId);

    const batch = batches.get(row.checkId) ?? {
      checkId: row.checkId,
      sentAt: new Date(row.checkCreatedAt).toISOString(),
      status: row.checkStatus,
      photos: []
    };

    batch.photos.push({ fileId: row.fileId, originalName: row.originalName });
    batches.set(row.checkId, batch);
  }

  const checked = [...batches.values()];
  const attachedAt = attached.map((photo) => photo.attachedAt);

  return {
    pending,
    newestAt: attachedAt.length > 0 ? new Date(Math.max(...attachedAt.map((at) => at.getTime()))).toISOString() : null,
    reviewedAt: arePhotosReviewed(attachedAt, review) ? review.markedAt.toISOString() : null,
    checked,
    total: pending.length + checked.reduce((sum, batch) => sum + batch.photos.length, 0)
  };
}

/**
 * История проверок по счёту не трогает проверки, у которых ещё есть фото: это единственная копия
 * решений ученика. Фото живут свой срок (photoRetentionDays), и только после него проверка
 * становится обычной записью истории, которую можно удалить по счёту.
 */
export function withoutPhotoHolders<T extends { id: string }>(checkIdsToPrune: readonly string[], checks: readonly (T & { photoCount: number })[]) {
  const holders = new Set(checks.filter((check) => check.photoCount > 0).map((check) => check.id));

  return checkIdsToPrune.filter((id) => !holders.has(id));
}

/**
 * Партия отправлена после срока ДЗ — у учителя подпись «после срока» (QA 09.12.2026): сдачу после
 * срока принимаем, а ученику обещано, что учитель это увидит.
 */
export function isSentLate(sentAt: Date | string, deadlineAt: Date | string | null): boolean {
  if (!deadlineAt) {
    return false;
  }

  const sent = new Date(sentAt).getTime();
  const deadline = new Date(deadlineAt).getTime();

  return Number.isFinite(sent) && Number.isFinite(deadline) && sent > deadline;
}
