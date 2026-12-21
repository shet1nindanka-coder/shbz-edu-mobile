// The `?topic=` link of «Теория» (93-sync-student §3.8, the site's `#topic-{id}` anchor): when it is
// followed, forgotten and dropped. Pure, so the rules are unit-tested (tests/student-theory-link.test.ts).

export type TheoryLinkState = {
  /** The topic of the link followed last (its row is measured to scroll it into view); null = none. */
  followedId: string | null;
  /** The row that has the soft fill for a moment; null once the fill is gone. */
  litId: string | null;
};

export type TheoryLinkInput = {
  /** The route's `?topic=`. */
  topicId: string | undefined;
  /** The tab is the screen in front. */
  focused: boolean;
  /** The library has the topic (a topic without a theory file is not in it: nothing to show). */
  known: (topicId: string) => boolean;
};

export type TheoryLinkStep = { kind: 'forget' } | { kind: 'follow'; topicId: string } | null;

/**
 * What the screen does with its link on this render:
 * - `forget` — the followed link is over (its fill is gone) and its param is gone (dropped, or the dock
 *   opened the tab) or the tab was left. A tab keeps its params, so a second link to the same topic arrives
 *   as the same prop: only a forgotten link can be followed again.
 * - `follow` — a link not followed yet, while the tab is in front, once the library knows the topic.
 */
export function theoryLinkStep(state: TheoryLinkState, input: TheoryLinkInput): TheoryLinkStep {
  const { followedId, litId } = state;
  const { topicId, focused } = input;
  if (followedId !== null && litId === null && (!topicId || !focused)) return { kind: 'forget' };
  if (focused && topicId && topicId !== followedId && input.known(topicId)) return { kind: 'follow', topicId };
  return null;
}

/**
 * The followed link's param is dropped from the address once its fill is gone, while the tab is in front
 * (a replace from the background would switch tabs): coming back from the file viewer then does not follow
 * it again, and the next link to the same topic is a change of the param.
 */
export function shouldDropTheoryLink(state: TheoryLinkState, input: Pick<TheoryLinkInput, 'topicId' | 'focused'>): boolean {
  return input.focused && state.litId === null && input.topicId !== undefined && input.topicId === state.followedId;
}
