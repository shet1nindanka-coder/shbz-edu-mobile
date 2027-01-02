// The student's own answer about the AI (100 §5, 101 §7):
//   <AiConsentEntry />               once, in the root layout: he is asked as he comes in
//   const consent = useAiConsent(data?.aiMode)
//   consent.mode                     'on' · 'ask' · 'off' on this page now
//   await consent.ask()              the window; 'on' | 'off' | 'dismissed' once it has gone
//   {consent.sheet}                  beside <Screen>, or in the `overlay` of the window it lies over
// The staff's side of the consent is `src/screens/teacher/consents`.
export { AiConsentEntry } from './ai-consent-entry';
export { AiConsentSheet, type AiConsentAnswer, type AiConsentSheetProps } from './ai-consent-sheet';
export { useAiConsent, type AiConsent } from './use-ai-consent';
export { AI_CONSENT_KEY } from './use-send-ai-answer';
