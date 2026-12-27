/** The parents of the demo pupils: who signs an answer by the parent's link (100 §4.4). */
import { guessNameGender, splitPersonName } from "@/domain/person-name";

import { USER } from "./ids";

const PARENT_NAMES: Partial<Record<string, string>> = {
  [USER.ilya]: "Ольга Смирнова",
  [USER.maria]: "Наталья Волкова",
  [USER.artem]: "Дмитрий Кузнецов",
  [USER.polina]: "Елена Морозова",
  [USER.kirill]: "Наталья Зайцева",
  [USER.dasha]: "Светлана Белова",
  [USER.timur]: "Гульнара Новикова",
  [USER.sofia]: "Анна Орлова",
  [USER.egor]: "Ирина Лебедева",
  [USER.orphan]: "Марина Без-Учителя",
  [USER.sasha]: "Марина Ким",
  [USER.nikita]: "Павел Орехов",
  [USER.zakhar]: "Олег Миронов",
  [USER.vera]: "Татьяна Гришина",
  [USER.egor2]: "Сергей Лебедев",
};

/** The parent of this pupil; of a pupil created in the demo — one with his surname, whose form fits it. */
export function parentNameFor(student: { id: string; name: string }): string {
  const known = PARENT_NAMES[student.id];
  if (known) return known;
  const { first, last } = splitPersonName(student.name);
  return `${guessNameGender(student.name) === "female" ? "Елена" : "Сергей"} ${last ?? first}`;
}
