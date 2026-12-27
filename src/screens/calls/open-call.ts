// «Звонок родителям» of a student's card and the row of the overview lead to «Звонки», whose page stays mounted behind the dock with the
// student who was picked there last: the overview said «Звонки родителям · Софья, Мария», and the form of Артём, called an hour ago,
// was open (Анна). What the page is to show is laid down here right before it is opened, as the topic of «Выдать» is
// (`teacher/card/assign-topic`). Memory only; no React.

export type AskedCall =
  /** His form — for a reader, his history — is opened, not only his row shown. */
  | { kind: 'student'; studentId: string }
  /** Whoever is due stands first: the list from its top, and the panel beside it on that row. */
  | { kind: 'urgent' };

let asked: AskedCall | null = null;

export function askCall(call: AskedCall): void {
  asked = call;
}

/** Only looked at: the page may not have the student yet. */
export function peekAskedCall(): AskedCall | null {
  return asked;
}

/** Done with, or given up. */
export function dropAskedCall(): void {
  asked = null;
}
