import { useSyncExternalStore, type ReactNode } from 'react';

/** The pieces of one homework (`HomeworkDetail`), placed by a page (`HomeworkPage`) or by the right panel of a tablet (`HomeworkPanel`). */
export type HomeworkDetailParts = {
  assignmentId: string;
  /** The homework's own name, or «ДЗ 2 · Логарифмы, Дроби» — the words of its row in the list. */
  title: string;
  /** Its topics under an own name (98 §3.7); nothing under a title that names them. */
  subtitle?: string;
  /** The title is long or names several topics: it takes a step smaller and as many lines as it needs. */
  longTitle: boolean;
  /**
   * The header's round buttons: «Скачать задания» (tasks only) and «Теория по теме» when a topic has a theory
   * file (93-sync-student §2.5 item 3); null until the homework is loaded.
   */
  action: ReactNode;
  /** The blocks of the homework: the numbers overview, the selected number and the photos. */
  body: ReactNode;
  /** The one button of the homework, pinned under them; null — nothing calls to be handed in. */
  footer: ReactNode;
  refreshing: boolean;
  refresh: () => void;
};

/**
 * The way of the pieces from the homework to the frame that shows them. `HomeworkDetail` holds everything that has been begun in the
 * homework — the number he looks at, the crop of a photo, the check that runs — and stands beside the frame, not inside it: a tablet
 * split in two swaps the frame (panels, a page), and what stood in the old one was mounted anew and lost (round 6, seven people).
 */
export type HomeworkPartsStore = {
  get: () => HomeworkDetailParts | null;
  /** Told by `HomeworkDetail` before the screen is painted, so no frame is ever seen without them. */
  set: (parts: HomeworkDetailParts | null) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createHomeworkParts(): HomeworkPartsStore {
  let current: HomeworkDetailParts | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (parts) => {
      if (parts === current) return;
      current = parts;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The pieces of this homework; null — it has not told them yet, or they are of the one that was here before it. */
export function useHomeworkParts(store: HomeworkPartsStore, assignmentId: string): HomeworkDetailParts | null {
  const parts = useSyncExternalStore(store.subscribe, store.get, store.get);
  return parts?.assignmentId === assignmentId ? parts : null;
}
