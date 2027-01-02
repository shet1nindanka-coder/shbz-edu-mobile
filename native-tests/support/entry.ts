/**
 * Puts a pupil who has not answered about the AI past the question at the entry (docs/spec/101-sync-contract.md §7): as if he had closed its window after
 * his answer could not be recorded. So a test reaches the question at a hand-in and in his profile, which are for those. It marks the store of the entry;
 * nothing is sent.
 *
 *   visit({ as: 'kirill@example.com', consents: 'fixtures', arrange: () => passEntry('usr_kirill') })
 *
 * In `arrange`: every launch has modules of its own, and the store is one of them.
 */
export function passEntry(userId: string): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { passedEntries } = require('@/components/ai-consent/entry-logic') as typeof import('@/components/ai-consent/entry-logic');
  passedEntries.add(userId);
}
