// `developer.journal` — thin route: reads the params and renders the screen (`?outcome ?days ?section ?actor`).
import { useLocalSearchParams } from 'expo-router';

import { journalActorParam, journalDaysParam, journalOutcomeParam, journalSectionParam } from '@/navigation/routes';
import { DeveloperJournalScreen } from '@/screens/developer/DeveloperJournalScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperJournalRoute() {
  const { outcome, days, section, actor } = useLocalSearchParams<{ outcome?: string; days?: string; section?: string; actor?: string }>();
  return (
    <DeveloperJournalScreen
      outcome={journalOutcomeParam(outcome)}
      days={journalDaysParam(days)}
      section={journalSectionParam(section)}
      actor={journalActorParam(actor)}
    />
  );
}
