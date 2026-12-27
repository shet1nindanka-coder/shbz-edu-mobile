/**
 * The button «Видеозвонок» of a lesson, as a table (docs/spec/95-sync-lesson-call.md §3.10.1; the site's
 * `LessonCallButton`) and as a line of text that must fit into what «Доска» leaves of the row.
 *
 * Pure: `tests/lesson-call-button.test.ts`.
 */
import type { IsoDateTime, LessonCallPage, LessonCallPhase, LessonCallView } from "@/api/types";
import type { CallEnd } from "@/services/call/types";

export type CallWindow = Pick<LessonCallView, "phase" | "opensAt" | "closesAt">;

/** The phase of a view that was read some time ago: its window goes on by the clock. */
export function callPhaseAt(view: CallWindow, now: number): LessonCallPhase {
  if (view.phase === "unscheduled" || view.phase === "closed" || !view.opensAt || !view.closesAt) return view.phase;
  if (now >= Date.parse(view.closesAt)) return "closed";
  return now < Date.parse(view.opensAt) ? "upcoming" : "open";
}

/** What the button takes from `lessonCalls.getCall`: `names` — who is inside, the leaders first; `leaders` — how many of them. */
export type CallGlance = CallWindow & { enabled: boolean; blocked: boolean; names: string[]; leaders: number };

export const callGlance = ({ phase, opensAt, closesAt, enabled, blocked, people }: LessonCallPage): CallGlance => ({
  phase,
  opensAt,
  closesAt,
  enabled,
  blocked,
  names: [...people].sort((a, b) => Number(b.role === "leader") - Number(a.role === "leader")).map((person) => person.name),
  leaders: people.filter((person) => person.role === "leader").length,
});

export type LessonCallButtonState =
  | { kind: "none" }
  /** The call goes on here: the press opens its page. */
  | { kind: "live" }
  /** Opens later today; not a button yet. */
  | { kind: "soon"; opensAt: IsoDateTime }
  /**
   * `rejoin`: there is a call to come back to, and the press joins it at once. `blocked`: the page says why. `names`:
   * who is inside, the leaders first, null until it has been read; `waited` — one of them is a leader, and the viewer a student.
   */
  | { kind: "open"; rejoin: boolean; blocked: boolean; names: string[] | null; waited: boolean };

export function lessonCallButtonState(input: {
  /** From the lesson's DTO; null — calls are not enabled for the lesson. */
  call: (CallWindow & Pick<LessonCallView, "role">) | null;
  /** The last answer of `getCall`; undefined — not read yet. */
  page: CallGlance | undefined;
  now: number;
  /** The call of this lesson on this device. */
  here: { live: boolean; ended: CallEnd | null } | null;
  /** The app was closed in this call. */
  resumable: boolean;
  /** «Завершён» and «удалён» hold until the server has said what is now: the leader may have let the student back. */
  rechecked: boolean;
  isToday(moment: IsoDateTime): boolean;
}): LessonCallButtonState {
  const { call, page, now, here, rechecked } = input;
  if (!call) return { kind: "none" };
  if (here?.live) return { kind: "live" };
  if (here?.ended === "finished" && !rechecked) return { kind: "none" };

  let phase = callPhaseAt(call, now);
  // The call's own answer is asked for more often than the lesson: a call the teacher has just closed is closed.
  if (page && phase === "open") phase = page.enabled ? callPhaseAt(page, now) : "closed";
  switch (phase) {
    case "upcoming":
      // Another day: a dead button would only take the room («Видеозвонок» and no word when).
      return call.opensAt && input.isToday(call.opensAt) ? { kind: "soon", opensAt: call.opensAt } : { kind: "none" };
    case "open":
      return {
        kind: "open",
        rejoin: input.resumable || here?.ended === "lost",
        blocked: (page?.blocked ?? false) || (here?.ended === "removed" && !rechecked),
        names: page?.names ?? null,
        waited: call.role === "student" && (page?.leaders ?? 0) > 0,
      };
    default:
      return { kind: "none" };
  }
}

/**
 * How the call ended here says nothing of what is open now: the press starts anew with the check instead of showing the card
 * of the end. «Перенесён», «пропала связь» and «удалён» have a way in, or the reason why there is none, on that card.
 */
export const startsAnew = (ended: CallEnd | null): boolean => ended === "finished" || ended === "denied" || ended === "left";

/** The label may give up this much of its size; below it is easier to read a cut word than a small one. */
export const MIN_LABEL_SCALE = 0.85;
/** Advances of the app's bold font, em, rounded up: «Видеозвонок с 17:25» is 10 em wide and is taken for 10.4. */
const LETTER_EM = 0.6;
const GAP_EM = 0.28;

const labelWidth = (label: string, fontSize: number) =>
  Math.ceil([...label].reduce((width, letter) => width + (letter === " " || letter === "\u00a0" || letter === ":" ? GAP_EM : LETTER_EM), 0) * fontSize);

/** The people inside, in the button: their icon, the gap after it and the figure, as the seats of the schedule have them. */
export const callCounterWidth = (people: number, icon: number, gap: number, fontSize: number): number => icon + gap + Math.ceil(String(Math.max(1, people)).length * LETTER_EM * fontSize);

/**
 * «Видеозвонок · Анна»: one person inside is called by the first name instead of «1», which was read as a missed call. A student sees that
 * the teacher is there whoever else is, «Видеозвонок · Анна +1»: with «2» beside grey people he waited outside for the one who was waiting
 * for him (Кирилл, Софья, round 8). Only where it all fits as it is; null — the figure.
 */
export function callButtonGuest(input: { names: readonly string[] | null; waited: boolean; width: number; label: string; fontSize: number; chrome: number; iconWidth: number }): string | null {
  const { names, waited } = input;
  const [name] = names && (waited || names.length === 1) ? (names[0]?.trim().split(/\s+/) ?? []) : [];
  if (!names || !name) return null;
  const guest = names.length > 1 ? `${name}\u00a0+${names.length - 1}` : name;
  const { icon, labelScale } = callButtonFit({ ...input, label: `${input.label} · ${guest}` });
  return icon && labelScale === 1 ? guest : null;
}

/**
 * How wide the button of a student is on a tablet from the start: with the teacher and one more inside, «Видеозвонок · Анна +1». At its own
 * width it grew as they came, the name of the lesson beside it took a second line, and the numbers went down under the finger (Полина,
 * round 8). `leader` — who leads the lesson.
 */
export function callButtonRoom(input: { label: string; leader: string; fontSize: number; chrome: number; iconWidth: number }): number {
  const [name = ''] = input.leader.trim().split(/\s+/);
  return input.chrome + input.iconWidth + labelWidth(`${input.label} · ${name}\u00a0+1`, input.fontSize);
}

/**
 * What fits into the button: first the icon goes, then the letters shrink (95 §3.10.1). `chrome` — everything of the
 * button that is neither the icon nor the label: paddings, border, the counter with its gap.
 */
export function callButtonFit(input: { width: number; label: string; fontSize: number; chrome: number; iconWidth: number }): { icon: boolean; labelScale: number } {
  const label = labelWidth(input.label, input.fontSize);
  const room = input.width - input.chrome;
  if (label + input.iconWidth <= room) return { icon: true, labelScale: 1 };
  return { icon: false, labelScale: Math.max(MIN_LABEL_SCALE, Math.min(1, room / label)) };
}
