// What has come while the bell was closed (docs/spec/101-sync-contract.md §10.3, §9): a row is lit for a second and a half, and lit behind a closed bell it
// was calm again before anybody saw it. It waits here until the bell opens, once. Memory only: the next run of the app, and the next session, begins with the
// rows it finds, and a first load is no news. Pure; `useBell` and the sheet are the only ones who use it.
import type { NotificationItem } from '@/api/types';

import { newsKey } from './notification-row';

type Row = Pick<NotificationItem, 'id' | 'createdAt' | 'readAt'>;

export type BellNews = {
  /** The rows as the server has them now. `session` — whose they are: those of another sign-in are a first load again. */
  read(session: string, rows: readonly Row[]): void;
  /** The bell is open: what comes now is lit by the sheet itself. */
  setOpen(open: boolean): void;
  /** What has come since the bell was last open and has not been read elsewhere meanwhile, by `newsKey`; it is given once. */
  take(rows: readonly Row[]): ReadonlySet<string>;
};

export function createBellNews(): BellNews {
  let owner: string | null = null;
  let known = new Set<string>();
  let waiting = new Set<string>();
  let open = false;
  return {
    read(session, rows) {
      const keys = rows.map(newsKey);
      if (owner !== session) {
        owner = session;
        known = new Set(keys);
        waiting = new Set();
        return;
      }
      for (const key of keys) {
        if (known.has(key)) continue;
        known.add(key);
        if (!open) waiting.add(key);
      }
    },
    setOpen(next) {
      open = next;
    },
    take(rows) {
      const news = new Set(rows.filter((row) => row.readAt === null && waiting.has(newsKey(row))).map(newsKey));
      waiting = new Set();
      return news;
    },
  };
}

export const bellNews = createBellNews();
