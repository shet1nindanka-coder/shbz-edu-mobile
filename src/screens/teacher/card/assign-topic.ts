// «Не решено» of «Сводка» leads to «Выдать» on that very topic. The two are pages of their own (a tab is a route), so the topic is laid
// down here right before the page is opened, as the beginning of «Новое ДЗ» is (`handDraftSeed`). Memory only; no React.

let handed: { studentId: string; topicId: string } | null = null;

export function handAssignTopic(studentId: string, topicId: string): void {
  handed = { studentId, topicId };
}

/** What «Выдать» of this student opens on; only looked at: a render may be thrown away before it comes to the screen. */
export function peekAssignTopic(studentId: string): string | null {
  return handed?.studentId === studentId ? handed.topicId : null;
}

/** Takes it, once — when the page is on the screen: the next time it opens on its own topic. */
export function takeAssignTopic(studentId: string): string | null {
  const topicId = peekAssignTopic(studentId);
  handed = null;
  return topicId;
}
