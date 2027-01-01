import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { clearFileCache } from '@/services/files';
import { useIsOnline } from '@/services/network';
import { clearServerAnswers } from '@/services/query';
import { Dialog, useEventAnnouncement } from '@/ui';

export type ClearCache = {
  /** It has been done on this visit: the answer stands in the place of the row. */
  cleared: boolean;
  ask: () => void;
  /** The question; the page draws it beside its `Screen`, so that a window that got narrower does not close it. */
  dialog: ReactElement;
};

/**
 * «Освободить память» of the profile. It asks first, always: that only copies go was read after they had gone (Саша). What was not sent
 * is no copy and stays, and the question says so. Offline the copies are all the app can show, and the question says that. Asked with one connection, it is not
 * reworded by the other.
 */
export function useClearCache(): ClearCache {
  const { m } = useI18n();
  const t = m.shell.settings;
  const queryClient = useQueryClient();
  const announce = useEventAnnouncement();
  const online = useIsOnline();
  const isStudent = useCurrentUser().role === 'STUDENT';
  const [cleared, setCleared] = useState(false);
  const [question, setQuestion] = useState({ open: false, online: true });
  const close = () => setQuestion((current) => ({ ...current, open: false }));

  const clear = () => {
    close();
    clearServerAnswers(queryClient);
    try {
      clearFileCache();
    } catch {
      // Nothing cached yet.
    }
    setCleared(true);
    announce(t.cacheCleared);
  };

  return {
    cleared,
    ask: () => setQuestion({ open: true, online }),
    dialog: (
      <Dialog
        visible={question.open}
        title={question.online ? t.clearCacheTitle : t.clearCacheOfflineTitle}
        description={!question.online ? t.clearCacheOfflineBody : isStudent ? t.clearCacheBody : t.clearCacheStaffBody}
        confirmLabel={question.online ? t.clearCacheConfirm : t.clearCache}
        cancelLabel={m.common.actions.cancel}
        tone={question.online ? 'neutral' : undefined}
        onConfirm={clear}
        onCancel={close}
        testID="settings-clear-cache-confirm"
      />
    ),
  };
}
