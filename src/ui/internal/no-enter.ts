/**
 * Components that never take part in the page entrance of `Screen` (docs/spec/93-sync-shell.md §2.15, the
 * site's `.ui-no-enter`): loading skeletons and failures (the entrance plays when the content arrives, not
 * twice), overlays that live in their own window (sheets, dialogs — wrapping them would add an empty block
 * to the page's gap) and blocks that animate themselves (`Enter`).
 */
const NO_ENTER = Symbol.for('shbz.ui.noEnter');

type Marked = { [NO_ENTER]?: true };

/** Marks a component type as rendered by `Screen` as it is, outside the entrance cascade. */
export function markNoEnter<T extends object>(component: T): T {
  (component as T & Marked)[NO_ENTER] = true;
  return component;
}

/** True for an element type marked with `markNoEnter`. */
export function isNoEnter(type: unknown): boolean {
  return (typeof type === 'function' || (typeof type === 'object' && type !== null)) && (type as Marked)[NO_ENTER] === true;
}
