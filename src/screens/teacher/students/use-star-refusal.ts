import { useState } from 'react';

import { failedActionText } from '@/api';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useForegroundTimeout } from '@/services/clock';

import { useOnLeave } from './use-on-leave';
import { UNSTARRED_TOAST_MS } from './use-unstarred';

/** A press on a star: whose, and which way. */
export type StarPress = { id: string; name: string; favorite: boolean };
/** A star that was not saved, and what is said about it. */
export type StarRefusal = StarPress & { text: string };

export type StarRefusals = {
  refusal: StarRefusal | null;
  note: (star: StarPress, error: unknown) => void;
  clear: () => void;
};

/**
 * The answer to a star that could not be put or taken off: a floating card at the bottom, under the thumb, with «Повторить»
 * (`UndoToast`), «Не добавили в избранные: Кирилл Зайцев» — by name, as «Убрали из избранных: …». A banner over the list moved every row and threw the page to its top, and it had no end: the teacher met «Нет связи»
 * minutes later. It stands for eight seconds of the app being in front, and goes when the page is left.
 */
export function useStarRefusal(): StarRefusals {
  const { m } = useI18n();
  const t = m.teacher.students;
  const focused = useScreenFocused();
  const [refusal, setRefusal] = useState<StarRefusal | null>(null);
  const clear = () => setRefusal(null);
  useForegroundTimeout(refusal !== null && focused, UNSTARRED_TOAST_MS, clear);
  useOnLeave(clear);
  return {
    refusal,
    note: (star, error) => setRefusal({ ...star, text: failedActionText(error, format(star.favorite ? t.notStarred : t.notUnstarred, { name: star.name })) }),
    clear,
  };
}
