// Ported 1:1 from the site (lib/number-level.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. The prompt notes are kept for the mock planner.
/*
 * Уровни номеров банка. Код номера на сайте — шесть цифр ТТУННН: ТТ — код темы,
 * У — уровень сложности внутри темы, ННН — порядковый номер внутри уровня
 * (283005 — тема 28, уровень 3, пятый номер). Учителя говорят «номера из 3 уровня»,
 * и подбор должен понимать это буквально: модель без этого знания видела просто
 * число и шла по номерам подряд с начала темы.
 */

/** Уровень номера — третья цифра шестизначного кода; null — номер другого формата. */
export function numberLevel(number: string): number | null {
  const code = number.trim();

  if (!/^\d{6}$/.test(code)) {
    return null;
  }

  const level = Number(code[2]);

  return level >= 1 ? level : null;
}

/** Код темы — первые две цифры шестизначного кода номера; null — номер другого формата. */
export function numberTopicCode(number: string | null | undefined): string | null {
  const code = (number ?? "").trim();

  return /^\d{6}$/.test(code) ? code.slice(0, 2) : null;
}

/**
 * Какие уровни учитель попросил в комментарии к подбору, а какие — исключил.
 * unclear — учитель говорит об уровне или сложности, но не простым «дай уровень N»:
 * «сложнее 2 уровня», «1 уровень уже прошёл», «в доп 3 уровень», «второй уровень», «посложнее».
 * Такую фразу код не толкует и кандидатов по ней не отсекает — её читает модель.
 */
export type LevelRequest = { include: number[]; exclude: number[]; unclear: boolean };

// Основа слова с беглой гласной: «уровень», но «уровня», «уровни», «уровню».
const LEVEL_STEM = "уров[её]?н";
// Одна цифра уровня: «10 номеров» и «12» уровнем не считаются.
const LEVEL_DIGIT = "(?<!\\d)[1-9](?!\\d)";
const LEVEL_LIST = `${LEVEL_DIGIT}(?:\\s*(?:,|и|или|-|–|—|\\/)\\s*${LEVEL_DIGIT})*`;
// «3 уровень», «2-3 уровня», «из 3-го уровня», «1 и 2 уровни».
const LEVELS_BEFORE = new RegExp(`(${LEVEL_LIST})\\s*-?\\s*(?:й|го|му|ом|ем|ый|ий|ой|я)?\\s*(${LEVEL_STEM}|level)`, "giu");
// «уровень 3», «уровни 2 и 3», «уровня: 3», «level 3».
const LEVELS_AFTER = new RegExp(`(?:${LEVEL_STEM}[а-яё]*|levels?)\\s*:?\\s*№?\\s*(${LEVEL_LIST})`, "giu");
const NEGATION_VERBS = "давай\\S*|давать|бери\\S*|брать|надо|нужно|нужен|нужна|нужны|включай\\S*|включать|трогай\\S*|трогать";
// Отрицание перед упоминанием уровня в той же части фразы: «без 3 уровня», «кроме уровня 3»,
// «не давать 3 уровень», «только не 3 уровень», «рано давать 3 уровень».
const NEGATION_BEFORE = new RegExp(
  `(?<![\\p{L}])(?:(?:без|кроме|исключая|исключи\\S*|убери\\S*|убрать|рано|не\\s+(?:${NEGATION_VERBS})|except|without|no)\\s+(?:\\S+\\s+){0,2}|не\\s+(?:из\\s+)?)$`,
  "iu"
);
// Отрицание после упоминания: «3 уровень не давай», «уровень 3 не нужен», «3 уровень пока рано».
const NEGATION_AFTER = new RegExp(
  `^[а-яё]*\\s*(?:\\S+\\s+){0,2}?(?:не\\s+(?:${NEGATION_VERBS})|исключи\\S*|убери\\S*|убрать|пропусти\\S*|рано)(?![\\p{L}])`,
  "iu"
);
// Цифра после слова «уровень» — не уровень, а количество: «из 2 уровня 3 номера», «на уровне 7 класса».
const COUNTED_NOUN_AFTER =
  /^\s*(?:номер|задач|задани|пример|упражнен|класс|урок|заняти|штук|шт(?![\p{L}])|минут|мин(?![\p{L}])|час|раз(?![\p{L}])|дн|недел)/iu;
/*
 * Слова, рядом с которыми цифра уровня — не просьба «дай этот уровень». Раньше любое
 * упоминание превращалось в фильтр «только этот уровень», и «1 уровень он уже прошёл, давай
 * посложнее» оставляло ученику один первый уровень (разбор 03.12.2026). Сравнения и границы
 * («сложнее 2», «не ниже 2», «до 2», «начиная со 2»), сделанное («прошёл», «закончили», «уже»),
 * части набора («в доп», «основная часть») и условия («если», «сначала… потом») код не толкует.
 */
const UNCLEAR_LEVEL_CONTEXT = new RegExp(
  `(?<![\\p{L}])(?:${[
    "(?:по)?сложнее",
    "(?:по)?проще",
    "(?:по)?легче",
    "(?:по)?труднее",
    // Оценка уровня, а не просьба: «3 уровень слишком сложный», «2 уровень он знает». Само слово
    // «сложные» сюда не входит: «сложные номера из 3 уровня» — просьба дать третий уровень.
    "слишком",
    "зна(?:ет|ют|л|ла|ли)",
    "уме(?:ет|ют|л|ла|ли)",
    "тян(?:ет|ут)",
    "справ\\S*",
    "(?:по)?выше",
    "(?:по)?ниже",
    "старше",
    "младше",
    "после",
    "до",
    "от",
    "начиная",
    "включительно",
    "вплоть",
    "минимум",
    "максимум",
    "прош[её]л",
    "прошл[аи]",
    "пройд\\S*",
    "законч\\S*",
    "реши[лв]\\S*",
    "реш[её]н\\S*",
    "освоил\\S*",
    "усвоил\\S*",
    "закрыл\\S*",
    "закрыт\\S*",
    "сделал\\S*",
    "разобрал\\S*",
    "был[аио]?",
    "уже",
    "остал\\S*",
    "хватит",
    "доп",
    "дополнительн\\S*",
    "резерв\\S*",
    "запас\\S*",
    "основн\\S*",
    "разогрев\\S*",
    "если",
    "когда",
    "сначала",
    "сперва",
    "вначале",
    "потом",
    "затем",
    "дальше",
    "далее",
    "переход\\S*",
    "перейти",
    "перейд\\S*"
  ].join("|")})(?![\\p{L}])`,
  "iu"
);
// «с 2 уровня», «со 2 уровня» — граница («начиная с»), а не «дай второй уровень».
const FROM_LEVEL_BEFORE = /(?<![\p{L}])со?\s+$/iu;
// «не больше 5 номеров», «не меньше трёх» — про количество, отрицанием уровня не считается.
const COUNT_NEGATION = /(?<![\p{L}])не\s+(?:больше|меньше|более|менее)(?![\p{L}])/giu;
// Условие относится ко всей просьбе, даже через запятую: «если справится, 3 уровень».
const CONDITION_WORD = /(?<![\p{L}])если(?![\p{L}])/iu;
const NEGATION_WORD = /(?<![\p{L}])(?:не|ни|нет|без|кроме)(?![\p{L}])/iu;
// Учитель говорит о сложности, не называя уровень цифрой: «второй уровень», «посложнее», «только базовые».
const DIFFICULTY_WORDS =
  /уров[её]?н|level|сложн|(?<![\p{L}])прост(?:ы|о[йг]|ую|ая|ое|еньк)|проще|л[её]гк|легче|базов|трудн/iu;

/** Три слова по соседству с упоминанием уровня: отрицание, которое разбор не узнал («пока не трогаем»). */
function nearbyWords(text: string, fromEnd: boolean) {
  const words = text.trim().split(/\s+/).filter(Boolean);

  return (fromEnd ? words.slice(-3) : words.slice(0, 3)).join(" ");
}

// Граница части фразы: отрицание из соседней части к уровню не относится
// («не давай красные, дай 3 уровень» — третий уровень просят, а не исключают).
const CLAUSE_BREAK = /[,.;!?\n]/u;

function clauseBefore(text: string, index: number) {
  const before = text.slice(0, index);

  for (let position = before.length - 1; position >= 0; position -= 1) {
    if (CLAUSE_BREAK.test(before[position])) {
      return before.slice(position + 1);
    }
  }

  return before;
}

function clauseAfter(text: string, index: number) {
  const after = text.slice(index);
  const end = after.search(CLAUSE_BREAK);

  return end === -1 ? after : after.slice(0, end);
}

function expandLevelList(list: string): number[] {
  const levels: number[] = [];
  const tokens = list.match(/[1-9]|-|–|—/g) ?? [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];

    if (/[1-9]/.test(token)) {
      levels.push(Number(token));
      continue;
    }

    // Тире между цифрами — диапазон: «1–3» значит 1, 2 и 3.
    const from = levels[levels.length - 1];
    const to = Number(tokens[index + 1]);

    if (from && to && to > from) {
      for (let level = from + 1; level < to; level += 1) {
        levels.push(level);
      }
    }
  }

  return levels;
}

/**
 * Уровни из комментария учителя к подбору. Разбор намеренно узкий — только явные
 * упоминания слова «уровень» с цифрой: «посложнее» и подобное остаётся модели.
 */
export function parseLevelRequest(note: string | null | undefined): LevelRequest {
  const include = new Set<number>();
  const exclude = new Set<number>();
  const text = note ?? "";
  let unclear = false;
  // Слова «уровень», к которым цифра уже отнесена слева («2 уровня»): цифра справа от
  // такого слова — количество («из 2 уровня 3 номера»), второй раз его не разбираем.
  const claimedLevelWords = new Set<number>();

  const collect = (levels: number[], start: number, end: number) => {
    if (levels.length === 0) {
      return;
    }

    const before = clauseBefore(text, start);
    const after = clauseAfter(text, end);
    const negated = NEGATION_BEFORE.test(before) || NEGATION_AFTER.test(after);

    if (
      UNCLEAR_LEVEL_CONTEXT.test(`${before} ${after}`) ||
      FROM_LEVEL_BEFORE.test(before) ||
      (!negated &&
        NEGATION_WORD.test(
          `${nearbyWords(before.replace(COUNT_NEGATION, " "), true)} ${nearbyWords(after.replace(COUNT_NEGATION, " "), false)}`
        ))
    ) {
      unclear = true;
    }

    for (const level of levels) {
      (negated ? exclude : include).add(level);
    }
  };

  for (const match of text.matchAll(LEVELS_BEFORE)) {
    const end = match.index + match[0].length;

    claimedLevelWords.add(end - match[2].length);
    collect(expandLevelList(match[1]), match.index, end);
  }

  for (const match of text.matchAll(LEVELS_AFTER)) {
    if (claimedLevelWords.has(match.index)) {
      continue;
    }

    const end = match.index + match[0].length;
    // «уровень 2, 5 номеров», «уровень 2 — 5 штук»: последняя цифра списка — количество, а не
    // уровень. Убираем её вместе с разделителем до раскрытия диапазона, иначе «2 — 5» дало бы 2–4.
    const list = COUNTED_NOUN_AFTER.test(text.slice(end))
      ? match[1].replace(/\s*(?:,|и|или|-|–|—|\/)?\s*[1-9]$/u, "")
      : match[1];

    collect(expandLevelList(list), match.index, end);
  }

  // Один и тот же уровень и попросили, и исключили — фраза неоднозначная, верим исключению.
  for (const level of exclude) {
    include.delete(level);
  }

  if ((include.size > 0 || exclude.size > 0) && CONDITION_WORD.test(text)) {
    unclear = true;
  }

  // Об уровне сказано словами без цифры — разбирать нечего, но модель должна это прочитать.
  if (include.size === 0 && exclude.size === 0 && DIFFICULTY_WORDS.test(text)) {
    unclear = true;
  }

  const sorted = (levels: Set<number>) => Array.from(levels).sort((a, b) => a - b);

  return { include: sorted(include), exclude: sorted(exclude), unclear };
}

/**
 * Оставляет кандидатов запрошенных уровней. levels — какие уровни в итоге нужны
 * (null — фильтр не применялся). Если номеров нужных уровней у ученика не осталось,
 * кандидаты возвращаются как были, а unavailable = true: набор всё равно собирается,
 * и модель должна прямо сказать об этом учителю.
 * unparsed — учитель говорит об уровне, но фразу код не толкует (LevelRequest.unclear):
 * кандидаты не отсекаются, вызывающий даёт модели номера всех уровней и флаг
 * levelRequestUnparsed — просьбу разбирает она.
 */
export function applyLevelRequest<T extends { number: string }>(
  candidates: T[],
  request: LevelRequest
): { candidates: T[]; levels: number[] | null; unavailable: boolean; unparsed: boolean } {
  if (request.unclear) {
    return { candidates, levels: null, unavailable: false, unparsed: true };
  }

  if (request.include.length === 0 && request.exclude.length === 0) {
    return { candidates, levels: null, unavailable: false, unparsed: false };
  }

  const present = Array.from(
    new Set(candidates.map((candidate) => numberLevel(candidate.number)).filter((level): level is number => level !== null))
  ).sort((a, b) => a - b);
  const levels =
    request.include.length > 0 ? request.include : present.filter((level) => !request.exclude.includes(level));
  const wanted = new Set(levels);
  const filtered = candidates.filter((candidate) => {
    const level = numberLevel(candidate.number);

    return level !== null && wanted.has(level);
  });

  return filtered.length > 0
    ? { candidates: filtered, levels, unavailable: false, unparsed: false }
    : { candidates, levels, unavailable: true, unparsed: false };
}

/** Словарь сайта для системных промптов подбора (урок и ДЗ): термины, которыми пишут учителя. */
export const SITE_GLOSSARY_NOTE = `Словарь сайта (так пишут учителя в teacherNote и заметках — понимай эти слова буквально):
- «номер» — задача банка с шестизначным кодом ТТУННН: ТТ — код темы, У — уровень сложности внутри темы, ННН — порядковый номер внутри уровня. Пример: 283005 — тема 28, уровень 3, пятый номер этого уровня.
- «тема N», «N-я тема», «из N темы» — тема, коды номеров которой начинаются с этих двух цифр: «тема 5» — номера 05xxxx, «тема 12» — номера 12xxxx.
- «уровень N», «N уровень», «из N-го уровня» — номера, у которых третья цифра кода равна N. Уровень 1 — базовые задачи, уровень 2 — средние, уровень 3 — сложные.
- «зелёный / жёлтый / красный» номер — статус ученика по номеру: GREEN — решил, YELLOW — решил с ошибками, RED — не решил.
- «основная часть» — items; «доп», «дополнительная часть», «резерв» — extraItems; «ДЗ» — домашнее задание; «пробел», «хвост» — номер, который уже выдавался или разбирался, но не решён.
- Если у номера нет условия (condition пустое), пиши об этом учителю так: «у номера нет условия в банке».`;

/** Правило про уровни для системных промптов плана (урок и ДЗ). */
export const LEVEL_RULES_NOTE = `Уровни (ВАЖНО):
- Внутри темы номера идут по уровням 1 → 2 → 3, и «подряд» значит подряд внутри уровня. Обычно ученик проходит уровни по порядку.
- Если учитель в teacherNote занятия просит конкретный уровень или сложность («из 3 уровня», «посложнее», «только базовые») — это прямое указание к набору: бери номера именно этого уровня, начиная с первого нерешённого в нём. Это не считается пропуском номеров, и правило «подряд с начала темы» здесь не действует.
- Если передано requestedLevels — в кандидатах уже оставлены только номера этих уровней: набирай из них.
- Если передано levelRequestUnparsed: true — учитель говорит об уровне или сложности, но не простым «дай уровень N». Кандидаты по уровню НЕ отсекались, среди них номера разных уровней (поле level): разбери фразу сам. «Сложнее 2 уровня», «выше 2» — уровень 3; «не ниже 2» — уровни 2 и 3; «до 2 уровня» — уровни 1 и 2; «1 уровень уже прошёл», «закончили 1 уровень» — следующий уровень; «в доп 3 уровень» — уровень 3 только в extraItems, основная часть по общим правилам; «3 уровень пока не трогаем» — без уровня 3; «посложнее» — на уровень выше того, на котором ученик сейчас; «попроще», «только базовые» — уровень 1 или на уровень ниже текущего. В каждом уровне начинай с первого нерешённого номера.
- Если передано requestedLevelsUnavailable: true — номеров запрошенного уровня у ученика не осталось: собери набор из того, что есть, и первой фразой summary прямо скажи об этом.
- В summary называй уровни и номера только по факту набора: не пиши, что в наборе есть задачи уровня 3, если в items и extraItems их нет.`;

/**
 * «Дома проще, чем в классе» (правило владельца 27.11.2026): на уроке рядом учитель, дома
 * ученик один, поэтому ДЗ не должно быть сложнее классной работы по той же теме.
 * classMaxLevel — самый высокий уровень номеров темы, которые разбирались с учеником на
 * уроках. Из кандидатов ДЗ остаются:
 * - пробелы (isGap) — их возвращают в работу при любом уровне;
 * - номера уровней НИЖЕ классного, если такие есть («на уроке посложнее — дома попроще»);
 * - иначе номера не выше классного уровня (класс шёл по первому уровню — дома он же);
 * - если и таких нет, кандидаты не трогаем, а exhausted = true: простые номера кончились.
 * Номера без уровня (другой формат кода) правило не затрагивает.
 */
export function applyHomeworkClassLevel<T extends { number: string }>(
  candidates: T[],
  classMaxLevel: number | null,
  isGap: (candidate: T) => boolean
): { candidates: T[]; allowedMaxLevel: number | null; exhausted: boolean } {
  if (classMaxLevel === null) {
    return { candidates, allowedMaxLevel: null, exhausted: false };
  }

  const keep = (maxLevel: number) =>
    candidates.filter((candidate) => {
      const level = numberLevel(candidate.number);

      return level === null || level <= maxLevel || isGap(candidate);
    });
  const hasFresh = (maxLevel: number) =>
    candidates.some((candidate) => {
      const level = numberLevel(candidate.number);

      return level !== null && level <= maxLevel && !isGap(candidate);
    });

  if (classMaxLevel > 1 && hasFresh(classMaxLevel - 1)) {
    return { candidates: keep(classMaxLevel - 1), allowedMaxLevel: classMaxLevel - 1, exhausted: false };
  }

  if (hasFresh(classMaxLevel)) {
    return { candidates: keep(classMaxLevel), allowedMaxLevel: classMaxLevel, exhausted: false };
  }

  return { candidates, allowedMaxLevel: classMaxLevel, exhausted: true };
}

export type HomeworkClassLevel = {
  topicId: string;
  classMaxLevel: number;
  allowedMaxLevel: number | null;
  exhausted: boolean;
};

/**
 * «Дома проще, чем в классе» для ДЗ из нескольких тем: правило применяется к кандидатам
 * каждой темы отдельно — по её собственному классному уровню. Порядок кандидатов сохраняется.
 * levels — только темы, которые разбирались на уроках (у остальных правило молчит).
 */
export function applyHomeworkClassLevels<T extends { number: string; topicId: string }>(
  candidates: T[],
  classMaxLevelByTopic: Readonly<Record<string, number>>,
  isGap: (candidate: T) => boolean
): { candidates: T[]; levels: HomeworkClassLevel[] } {
  const byTopic = new Map<string, T[]>();

  for (const candidate of candidates) {
    const list = byTopic.get(candidate.topicId) ?? [];
    list.push(candidate);
    byTopic.set(candidate.topicId, list);
  }

  const kept = new Set<T>();
  const levels: HomeworkClassLevel[] = [];

  for (const [topicId, topicCandidates] of byTopic) {
    const classMaxLevel = classMaxLevelByTopic[topicId] ?? null;
    const result = applyHomeworkClassLevel(topicCandidates, classMaxLevel, isGap);

    for (const candidate of result.candidates) {
      kept.add(candidate);
    }

    if (classMaxLevel !== null) {
      levels.push({ topicId, classMaxLevel, allowedMaxLevel: result.allowedMaxLevel, exhausted: result.exhausted });
    }
  }

  return { candidates: candidates.filter((candidate) => kept.has(candidate)), levels };
}

/** Правило для системного промпта подбора ДЗ. */
export const HOMEWORK_EASIER_THAN_CLASS_NOTE = `Дома проще, чем в классе (ВАЖНО):
- На уроке рядом учитель, дома ученик один. Поэтому ДЗ по теме должно быть ПРОЩЕ классной работы по ней, а не сложнее: сложное разбирают на уроке, простое закрепляют дома.
- classMaxLevel в homework — самый высокий уровень номеров этой темы, которые разбирались с учеником на уроках. Номера выше этого уровня в ДЗ не давай.
- allowedMaxLevel — уровень, до которого уже оставлены кандидаты ДЗ: если на уроке решали уровень 3, домой идут нерешённые номера уровней 1–2, начиная с первого нерешённого. Ограничение по уровню не касается пробелов (assignedBefore, attemptedInLesson, красные): если такой номер уместен по разделу «Методика», его уровень не помеха.
- classMaxLevel передан, а allowedMaxLevel нет (вместе с levelRequestUnparsed) — кандидаты по уровню не отсекались: учитель сам говорит об уровне в teacherNote. Выполни его просьбу; правило «дома проще» применяй только там, где она об уровне молчит.
- classLevelExhausted: true — простых номеров не осталось, кандидаты не проще классной работы: дай меньше задач, выбери самые доступные и первой фразой summary скажи учителю, что ДЗ получилось не проще урока.
- Если classMaxLevel не передан — на уроках эту тему ещё не разбирали: действуй по обычным правилам.
- Если в ДЗ несколько тем, те же поля приходят по каждой теме списком classLevels (topic, classMaxLevel, allowedMaxLevel, classLevelExhausted): применяй правило к кандидатам каждой темы отдельно; темы без записи в списке на уроках не разбирали.
- Прямое указание учителя в teacherNote про уровень (requestedLevels или levelRequestUnparsed) важнее этого правила.`;

/** Правило для системного промпта подбора на урок. */
export const LESSON_HARDER_THAN_HOME_NOTE = `Урок сложнее дома (ВАЖНО):
- На уроке рядом учитель — здесь уместны задачи сложнее тех, что ученик решит один. ДЗ по теме подбирается проще классной работы: домой уходят простые номера, которые не разобрали на уроке.
- Поэтому не трать урок на номера, с которыми ученик уверенно справится сам (судя по карте тем, errorProfile, скорости и истории): возьми на урок номера посложнее — следующего уровня той же темы, с первого нерешённого в нём, — а простые оставь для дома. В comment к такому номеру скажи, что он взят с опережением.
- Если данных об ученике нет, он ошибается на базовых номерах или тема для него новая — начинай с простого, как обычно: опережать уровень рано.
- Прямое указание учителя в teacherNote про уровень важнее этого правила.`;
