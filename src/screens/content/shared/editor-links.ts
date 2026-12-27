// One-shot hand-overs between the topic editor and the single-number screen. The site passes them in the
// URL (`/edit?number=N#topic-answers`, docs/spec/07-developer-content.md §1.3, §1.4b); the route of
// `content.topicEdit` carries only the topic id, so they travel in memory, like `topics-flash`.
//
// Reads are split into "peek" (during render) and "clear" (in an effect): a render may run twice before
// the screen commits, and both runs must see the same answer.

type NumberRef = { topicId: string; number: string };

/** The page of the topic a number was opened from: its view (the tiles) or its editor (the statements-and-answers list). */
export type NumberOrigin = 'topic' | 'editor';

/** The number screen about to be pushed, and the page of its topic that pushes it. */
let opened: (NumberRef & { origin: NumberOrigin }) | null = null;
/** The number an editor about to be opened should show in its statements-and-answers list. */
let editorFocus: NumberRef | null = null;
/** The number the page of a topic about to be opened reads beside its tiles (a tablet), by its id. */
let topicNumber: { topicId: string; numberId: string } | null = null;

/** A page of the topic calls it right before pushing `content.number`. */
export function markNumberOpened(topicId: string, number: string, origin: NumberOrigin): void {
  opened = { topicId, number, origin };
}

/**
 * The page of the topic that lies right under this number screen — "back" leads there, so a second way to it would be the
 * same way twice; null — it was opened from the number search or by a link.
 */
export function peekNumberOrigin(topicId: string, number: string): NumberOrigin | null {
  return opened !== null && opened.topicId === topicId && opened.number === number ? opened.origin : null;
}

export function clearNumberOrigin(): void {
  opened = null;
}

/** The number screen calls it right before opening `content.topicEdit` («Редактирование темы» in its «⋯»). */
export function requestEditorFocus(topicId: string, number: string): void {
  editorFocus = { topicId, number };
}

/** The number the editor of `topicId` was asked to show, if any. */
export function peekEditorFocus(topicId: string): string | null {
  return editorFocus !== null && editorFocus.topicId === topicId ? editorFocus.number : null;
}

export function clearEditorFocus(): void {
  editorFocus = null;
}

/** «Открыть тему» of a number: the page read the first number of the topic instead, with the answer to another problem (Анна). */
export function requestTopicNumber(topicId: string, numberId: string): void {
  topicNumber = { topicId, numberId };
}

export function peekTopicNumber(topicId: string): string | null {
  return topicNumber?.topicId === topicId ? topicNumber.numberId : null;
}

export function clearTopicNumber(): void {
  topicNumber = null;
}
