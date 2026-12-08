import type { CreatedCredentials } from './credentials-sheet';

/**
 * The one-time credentials of a student just created, until the teacher presses «Готово». They are shown
 * once and stored nowhere else, so they must outlive the students screen: «Звонки» is a segment of the same
 * section and replaces the list, and a reminder tap can take the teacher away before the password is copied.
 * Kept in memory only (never persisted) and only for the teacher who created the account.
 */
let held: { ownerId: string; credentials: CreatedCredentials } | null = null;

export function holdCredentials(ownerId: string, credentials: CreatedCredentials): void {
  held = { ownerId, credentials };
}

/** The credentials still waiting for «Готово» of this teacher, or null. */
export function heldCredentials(ownerId: string): CreatedCredentials | null {
  return held && held.ownerId === ownerId ? held.credentials : null;
}

export function releaseCredentials(): void {
  held = null;
}
