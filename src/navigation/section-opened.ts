/**
 * «This section was opened by its name»: a press in the dock, a link, «На главную» — as opposed to «Назад», which only uncovers the page
 * that lies there. A page cannot tell the two apart by its focus, and what it had put aside for the way back (the sheet a number was
 * opened from) came up for a person who had asked for the page itself. `navigateTo` says it before it goes; the page hears it with
 * `useSectionOpened`, though something still lies over it.
 *
 * The other half of `announceTabAgain` (`@/ui`): that one speaks when the section is in front already.
 *
 * Pure — unit-tested in tests/nav-section-opened.test.ts.
 */
import type { AppHref } from "./routes";
import type { TopScreen } from "./same-screen";

type Listener = () => void;

/** By the pattern of the page's route: «/student». */
const listeners = new Map<string, Set<Listener>>();

/** The first page of a section is about to come in front. `front` — the page that is there now: asked for itself, it has not been opened. */
export function announceSectionOpened(root: AppHref, front: TopScreen | null): void {
  if (front?.pattern === root.pathname) return;
  for (const listener of [...(listeners.get(root.pathname) ?? [])]) listener();
}

/** Returns the way to stop listening. */
export function onSectionOpened(pathname: string, listener: Listener): () => void {
  const known = listeners.get(pathname) ?? new Set<Listener>();
  listeners.set(pathname, known);
  known.add(listener);
  return () => {
    known.delete(listener);
    if (known.size === 0 && listeners.get(pathname) === known) listeners.delete(pathname);
  };
}
