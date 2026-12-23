// Typed but not saved statements and answers of the numbers of a topic (98 R31; the site keeps them in the memory of the
// tab, `lib/topic-number-drafts.ts`). A text the developer has typed is never saved by itself — the students would see an
// unfinished statement and the AI checks against the answer — and never lost in silence: it waits here through «‹ Назад»,
// the save of the topic and a look at another number, and the row of its number says «Условие не сохранено».
//
// Memory only: nothing goes to the disk or to the server, and it is empty after a sign-out and a reset of the demo data.
// Pure module (no React): the hook lives in `use-number-drafts.ts`. Every change makes a new map, so a snapshot handed to
// a component is never changed under it (the React Compiler rule of CLAUDE.md).
import { collectNumberDrafts, type NumberDrafts, type NumberTexts } from '@/domain/topic-number-drafts';

export type NumberDraft = { condition: string | null; answer: string | null };

const NONE: NumberDrafts = new Map();
const drafts = new Map<string, NumberDrafts>();
const listeners = new Set<() => void>();

function put(topicId: string, next: NumberDrafts): void {
  if (next.size > 0) drafts.set(topicId, next);
  else drafts.delete(topicId);
  // A copy: a listener may unsubscribe while it is being called.
  for (const listener of [...listeners]) listener();
}

/** The drafts of a topic: an immutable snapshot, the same object until something changes. */
export function numberDraftsOf(topicId: string): NumberDrafts {
  return drafts.get(topicId) ?? NONE;
}

/** What waits for one number — the first value of its editor; null — nothing. A part that is saved is null inside. */
export function readNumberDraft(topicId: string, numberId: string): NumberDraft | null {
  return numberDraftsOf(topicId).get(numberId) ?? null;
}

/**
 * Remembers what stands in the fields of a number now. Texts equal to the saved ones leave nothing to remember, so a save,
 * a deletion and «↺» are the same call.
 */
export function writeNumberDraft(topicId: string, item: NumberTexts): void {
  const current = numberDraftsOf(topicId);
  const draft = collectNumberDrafts([item])?.get(item.id) ?? null;
  const known = current.get(item.id) ?? null;
  if (draft?.condition === known?.condition && draft?.answer === known?.answer) return;
  const next = new Map(current);
  if (draft) next.set(item.id, draft);
  else next.delete(item.id);
  put(topicId, next);
}

/** Drops the numbers that are no longer in the topic; `[]` — the topic is gone. */
export function keepNumberDrafts(topicId: string, numberIds: readonly string[]): void {
  const current = numberDraftsOf(topicId);
  const kept = new Set(numberIds);
  if (![...current.keys()].some((id) => !kept.has(id))) return;
  put(topicId, new Map([...current].filter(([id]) => kept.has(id))));
}

/** Forgets everything: the next account must not see what the previous one was typing. */
export function clearNumberDrafts(): void {
  if (drafts.size === 0) return;
  drafts.clear();
  for (const listener of [...listeners]) listener();
}

export function subscribeNumberDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
