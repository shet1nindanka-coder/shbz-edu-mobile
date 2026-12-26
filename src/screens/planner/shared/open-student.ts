// Whose numbers are open on the page of a lesson and of a homework draft. Pure — unit-tested in tests/planner-open-student.test.ts.

/**
 * ONE memory for the sheet of a narrow window and the panel of a wide one. They had a memory each: a tablet that was split in halves, or
 * turned, showed whoever was in the other one, with four live marks under his numbers, and a teacher marked the wrong student.
 */
export type OpenStudent = {
  /** Who was looked at last in this visit; null — nobody has been opened yet, and a tablet chooses by itself. */
  readonly id: string | null;
  /**
   * What a narrow window does about him. `open` — the teacher has opened him or worked in his card, and the sheet stands. `away` — a window
   * asked for from his numbers («Решение и ответ», «Добавить номер») stands in its place, and the sheet comes when that one has left.
   * `closed` — the ✕, or a tablet has opened him by itself: a narrow window shows the class. A tablet draws no sheet and keeps this word:
   * its next window may be a narrow one.
   */
  readonly sheet: 'open' | 'away' | 'closed';
};

export const NOBODY: OpenStudent = { id: null, sheet: 'closed' };

/** A press on his row, or work in his card where there is no sheet to open. */
export function openedByHand(id: string): OpenStudent {
  return { id, sheet: 'open' };
}

/** A tablet shows somebody before anybody was pressed. */
export function openedByItself(id: string): OpenStudent {
  return { id, sheet: 'closed' };
}

/** The ✕: for good, until he is pressed again. He stays the one looked at last. */
export function sheetClosed(open: OpenStudent): OpenStudent {
  return open.sheet === 'closed' ? open : { ...open, sheet: 'closed' };
}

/** Another window has been asked for from his numbers. */
export function leftForWindow(id: string): OpenStudent {
  return { id, sheet: 'away' };
}

/** That window has left. Who has gone to another page meanwhile is not followed there by a sheet. */
export function windowLeft(open: OpenStudent, inFront: boolean): OpenStudent {
  return open.sheet !== 'away' ? open : { ...open, sheet: inFront ? 'open' : 'closed' };
}

/** Whose sheet stands in a narrow window; null — the class alone. */
export function studentInSheet(open: OpenStudent, ids: readonly string[]): string | null {
  return open.sheet === 'open' && open.id !== null && ids.includes(open.id) ? open.id : null;
}

/** Who is in the panel of a tablet: the one looked at last, else — nobody was, or he has left the lesson — the board's own choice. */
export function studentInPanel(open: OpenStudent, ids: readonly string[], byItself: string | null): string | null {
  return open.id !== null && ids.includes(open.id) ? open.id : byItself;
}
