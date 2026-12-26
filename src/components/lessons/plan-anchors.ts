// When the app last had a "Retry" accepted for a participant. The server never moves `createdAt` on a retry (05 §7 item 5), and what is
// on the screen may be older than the retry, so the `planRequestedAt` of the regenerate response is remembered here for as long as the app
// runs: it anchors the 15-minute "stale" timer and survives leaving and re-opening the board.
const requestedAt = new Map<string, string>();

export function notePlanRequested(participantId: string, planRequestedAt: string): void {
  requestedAt.set(participantId, planRequestedAt);
}

export function planRequestedAtOf(participantId: string): string | null {
  return requestedAt.get(participantId) ?? null;
}

/** When the running pick of a participant was asked for: by this app, or — the page of the lesson has it — from anywhere, whichever is later. */
export function lastPlanRequest(participant: { id: string; planRequestedAt: string }): string {
  const here = planRequestedAtOf(participant.id);
  return here !== null && Date.parse(here) > Date.parse(participant.planRequestedAt) ? here : participant.planRequestedAt;
}
