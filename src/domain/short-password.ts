// [MOBILE] 102 · 8.1 (owner 02.01.2027): every password the app proposes is «beho6245» — two syllables and four digits, small letters, no dash and no
// name. One rule for a pupil and a teacher, for a new account and for «Сменить пароль». The generators of the port (`password-generate.ts`) put the
// surname in front: long to dictate, and the surname made it no stronger — the whole class knows it.
import { createPasswordSeed, type RandomIntSource } from "./password-generate";
import { isPasswordFromName } from "./password-policy";

/**
 * Two syllables of the alphabets that an eleven-year-old would not read out, and his teacher would not dictate. Behind the surname they were lost in
 * the tail; now they are the whole word.
 */
const RUDE_SYLLABLES: ReadonlySet<string> = new Set(["suka", "zopa", "popa", "kaka", "dura", "muda", "mudo", "pedo", "homo", "sosu", "tupa"]);

/** More than enough of a fair source; one of a test that always answers the same still ends. */
const MAX_DRAWS = 20;

/**
 * The randomness is that of the tail of the port: 56 × 56 × 8⁴ = 12 845 056 variants, 23.6 bits. Drawn again while it is rude, or while the policy would
 * refuse it: «vera6245» for Вера is one draw of 3136, and the form would answer «В пароле есть имя или логин» to the app's own word. Eight characters are
 * exactly the least the policy takes (`validatePasswordStrength`): should it ask for more one day, this is the place to change.
 *
 * `randomInt` has no default on purpose: a real password comes from `expo-crypto`, which this folder may not import.
 */
export function shortPassword(owner: { name: string; login: string }, randomInt: RandomIntSource): string {
  let password = "";

  for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
    const seed = createPasswordSeed(randomInt);
    password = `${seed.syllables}${seed.digits}`;

    if (!RUDE_SYLLABLES.has(seed.syllables) && !isPasswordFromName(password, owner)) {
      break;
    }
  }

  return password;
}
