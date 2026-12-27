// Ported 1:1 from the site (`MAX_HOMEWORK_PHOTOS`, `homeworkPhotoLimit` of lib/site-settings.ts).
/*
 * Сколько фото можно приложить к ДЗ. Пока решения проверяет нейросеть — сколько уходит в одну проверку (настройка дев-панели); без
 * неё проверки, которая разобрала бы прежние фото, нет, и предел один на всё ДЗ.
 */
export const MAX_HOMEWORK_PHOTOS = 30;

export function homeworkPhotoLimit(settings: { maxPhotosPerAssignment: number }, aiChecks: boolean): number {
  return aiChecks ? settings.maxPhotosPerAssignment : MAX_HOMEWORK_PHOTOS;
}
