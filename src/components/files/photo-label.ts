import { format } from '@/lib/i18n/format';
import { accessibilityLabelOf } from '@/ui/a11y';

/**
 * The spoken name of a photo by its place in a set: `template` is one of `m.common.photos.photoOf`
 * («Фото {n} из {total}»), `openPhotoOf`, `removePhotoOf`; the file name follows when known —
 * «Удалить фото 2 из 3, IMG_2042.jpg». Use the same words in the confirmation of a removal, so the user
 * hears which photo the dialog is about.
 */
export function photoPlaceLabel(template: string, index: number, total: number, name?: string | null): string {
  return accessibilityLabelOf([format(template, { n: index + 1, total }), name]);
}

/**
 * The place of every tile of a grid in its set (`PhotoGrid`), the same as over the page (`FileViewer`: «2 из 5») and in the
 * question before a removal. A photo still uploading has none: it neither opens nor can be taken off for that moment. One that waits
 * on the phone, or was refused, is a photo like the others — counted apart, five tiles opened as «1 из 2» (people, round 5).
 */
export function photoGridPositions(items: readonly { uploading?: boolean }[]): ({ index: number; total: number } | undefined)[] {
  const counted = (item: { uploading?: boolean }) => !item.uploading;
  const total = items.filter(counted).length;
  let next = 0;
  return items.map((item) => (!counted(item) ? undefined : { index: next++, total }));
}
