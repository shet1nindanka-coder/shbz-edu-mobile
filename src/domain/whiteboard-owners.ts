// Ported 1:1 from the site (lib/whiteboard-owners.ts) — only the imports differ. Re-port instead of hand-editing
// (docs/spec/101-sync-contract.md §4).
/* eslint-disable @typescript-eslint/array-type -- the site writes `Array<…>`; the body stays verbatim to re-port */
import { shortPersonNames } from "./person-name";
import type { WhiteboardRole } from "./whiteboard";

/*
 * Именные листы (решение владельца 01.01.2027): на групповом занятии первый лист общий, дальше — по листу на ученика, с его
 * именем. Пишут на нём он и ведущие, остальные ученики смотрят; на общем — все. Лист, который добавил ученик, — тоже его.
 * На занятии один на один хозяев нет: все листы общие.
 */

export type SheetOwner = { id: string; name: string };

/** Хозяева листов по порядку; null — общий. Короче числа листов — у остальных хозяина нет. */
export type SheetOwners = ReadonlyArray<SheetOwner | null>;

type OwnedSheets = { owners: SheetOwners };

/** Колонка `LessonWhiteboard.sheetOwners`; испорченная запись — лист просто общий. */
export function parseSheetOwners(raw: unknown): SheetOwners {
  return Array.isArray(raw)
    ? raw.map((entry) => {
        const owner = entry as Partial<SheetOwner> | null;

        return owner && typeof owner.id === "string" && typeof owner.name === "string" ? { id: owner.id, name: owner.name } : null;
      })
    : [];
}

/** Листы новой доски: общий и по одному на ученика. Не группа — один общий. */
export function startingSheets(students: readonly SheetOwner[]): SheetOwners {
  return students.length > 0 ? [null, ...students] : [null];
}

/** Кому из учеников лист ещё не завели: записались или их пустили, когда доска уже открылась. */
export function studentsWithoutSheet(owners: SheetOwners, students: readonly SheetOwner[]): SheetOwner[] {
  const have = new Set(owners.flatMap((owner) => owner?.id ?? []));

  return students.filter((student) => !have.has(student.id));
}

export function countSheetOwners(owners: SheetOwners): number {
  return new Set(owners.flatMap((owner) => owner?.id ?? [])).size;
}

/** Хозяева после добавления листов: места до них, если хозяев там не было, остаются общими. */
export function withSheets(owners: SheetOwners, pageCount: number, added: ReadonlyArray<SheetOwner | null>): SheetOwners {
  return [...Array.from({ length: pageCount }, (_, page) => owners[page] ?? null), ...added];
}

/** Лист другого ученика: на нём ученик только смотрит. */
export function isForeignSheet(role: WhiteboardRole, userId: string, { owners }: OwnedSheets, page: number): boolean {
  const owner = owners[page] ?? null;

  return role === "student" && owner !== null && owner.id !== userId;
}

/** Свои листы ученика по порядку. */
export function ownSheets(owners: SheetOwners, userId: string): number[] {
  return owners.flatMap((owner, page) => (owner?.id === userId ? [page] : []));
}

/**
 * Хозяева с короткими именами, как на раздатке: «Полина З.». Только такими они уходят в браузер и в PDF — их получают все
 * участники, а полные имена остаются в базе: по ним различаются похожие. Имя — первое записанное: сменив его посреди
 * занятия, ученик не подпишет свои листы соседом.
 */
export function shortSheetOwners(owners: SheetOwners): SheetOwners {
  const people = new Map<string, string>();

  for (const owner of owners) {
    if (owner && !people.has(owner.id)) {
      people.set(owner.id, owner.name);
    }
  }

  const short = shortPersonNames([...people.values()]);
  const nameOf = new Map([...people.keys()].map((id, index) => [id, short[index]]));

  return owners.map((owner) => owner && { id: owner.id, name: nameOf.get(owner.id)! });
}

/** Имена листов: «Общий лист», «Полина З.», «Полина З. · 2». null — именных листов нет, хватает номера. */
export function sheetNames(owners: SheetOwners, pageCount: number, common: string): string[] | null {
  if (!owners.some(Boolean)) {
    return null;
  }

  const counts = new Map<string, number>();

  return Array.from({ length: pageCount }, (_, page) => {
    const key = owners[page]?.id ?? "";
    const number = (counts.get(key) ?? 0) + 1;
    const name = owners[page]?.name ?? common;
    counts.set(key, number);

    return number > 1 ? `${name} · ${number}` : name;
  });
}
