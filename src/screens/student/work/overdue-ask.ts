// «Просрочено: 3» of «Обзор» leads to the overdue rows of «дз», the first ones of the list (102 · 1.8): they are lit for a moment. The list is a tab of
// its own, so the wish is laid down here right before it is opened, as the topic of «Выдать» is (`handAssignTopic`). Memory only; no React.

let asked = false;

/** «дз» is about to be opened for its overdue homeworks: navigate to `student.homeworks` right after it. */
export function askForOverdue(): void {
  asked = true;
}

/** The list takes it, once — when it is in front with its data: the next time it opens as ever. */
export function takeOverdueAsk(): boolean {
  const was = asked;
  asked = false;
  return was;
}
