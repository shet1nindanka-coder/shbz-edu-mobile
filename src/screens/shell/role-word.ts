import type { UserRole } from '@/api/types';
import { guessNameGender } from '@/domain/person-name';
import type { Dictionary } from '@/i18n';

/**
 * Who a person is, beside his name: «ученик», «учитель». A girl is «ученица» (Полина read «ученик» under her name); a name that does
 * not say it keeps the site's word, and so does English, which has one. `student` — `m.shell.settings.roleStudentFemale`.
 */
export function roleWord(person: { name: string; role: UserRole }, roles: Dictionary['roles'], studentFemale: string): string {
  if (person.role === 'STUDENT' && guessNameGender(person.name) === 'female') return studentFemale;
  return roles[person.role].toLocaleLowerCase();
}
