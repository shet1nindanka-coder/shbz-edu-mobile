import { useCallback } from 'react';

import { useAppNavigation } from '@/navigation';

import { askCall } from './open-call';

/**
 * «Звонок родителям» of a student, wherever he is spoken of: his form in «Звонки», the call as it was left there (a reader — his
 * history). The address alone only shows his row (the link of a reminder).
 */
export function useOpenCall(): (studentId: string) => void {
  const navigation = useAppNavigation();
  return useCallback(
    (studentId: string) => {
      askCall({ kind: 'student', studentId });
      navigation.open({ screen: 'calls.list', studentId });
    },
    [navigation],
  );
}
