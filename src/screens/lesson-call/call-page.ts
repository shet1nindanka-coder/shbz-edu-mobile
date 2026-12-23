/**
 * How the picture of a call, drawn above the navigator by `CallHost`, asks the page under it to go: the route knows the way
 * back (docs/spec/95-sync-lesson-call.md §3.8.4), the host does not.
 */
export type CallPage = {
  /** The call goes on in its window. */
  minimize: () => void;
  /** The call is over for the viewer. */
  leave: () => void;
};

let page: CallPage | null = null;

/** Called by the page while it is in front. Returns the unregister function. */
export function registerCallPage(next: CallPage): () => void {
  page = next;
  return () => {
    if (page === next) page = null;
  };
}

export const callPage = (): CallPage | null => page;
