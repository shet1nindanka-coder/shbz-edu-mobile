# «Стекло над листом» — the design system of the app

The owner-approved redesign (handoff of November 2026). It **replaces** `docs/spec/08-design-system.md`
and the navigation layout of `docs/spec/00-unified-contract.md` §3.1 for everything visual: colours,
scales, components, the dock, screen layouts. The specs still rule on behaviour, data, texts taken from
the site, limits and error codes.

The feel: light and simple, like Telegram. A light-grey page, white borderless cards with a soft shadow,
one accent, liquid glass only on navigation and controls.

## 1. Rules that come from the owner's remarks — do not undo them

1. **One screen — one task.** Details open on a tap: a pushed screen or a bottom sheet.
2. **A list row** is a title, one caption and at most one element on the right. The whole row is pressed.
   There are no «Открыть» buttons in rows.
3. **A coloured label only where attention is needed** («просрочено», «не решено»). A neutral fact
   («37 из 50») is plain grey text.
4. **No upper-case over-titles** and no duplicated captions. **No heading above a card** — §1b.
5. **Many numbers never grow the screen.** A homework of 50 numbers is: «Осталось 13 из 50», the bar by
   status, ONE row of tiles with the numbers that still need work (those that need help first, then the
   unmarked) and ONE card of the selected number. Every number is in the sheet «Все номера», grouped by
   status. **Up to six numbers are all in the row**, in the order of the homework, solved or not. Up to twelve are written
   whole («204» in place of 010204 is another real number); of more that share a prefix the tiles show the last three digits.
   **Four are one row of four equal tiles wherever they stand** and have the room (`TileGrid`, round 10: in a draft the same set was three and one).
6. **«Add…» forms and secondary actions are folded** behind a button. A screen starts with its list.
7. **A tablet screen is never half empty.** Panels run the full height down to the dock; where it fits —
   a list on the left, the content of the selected item on the right. **The teacher's overview is one feed on a tablet too**
   (owner 23.12.2026): two blocks of different length never stand side by side there — the longer one outweighs the other (§7).
8. **One system of sizes** (§3). Nothing outside the scales.
9. **Search is a round button** next to the bell, not a field on every screen. It opens a window of its own with suggestions
   (owner 23.12.2026); the small framed field with a mint ring does not come back (§5).
10. **As little text as possible** (the owner: «слишком много текста, причём везде»). The interface shows,
    it does not explain. See §1a.
11. **The dock is switched by a tap or by a slide**: a finger pressed on the dock drags the lens across the
    items, the item under it lights up, and lifting the finger opens that section.

### 1a. The text diet

What a screen may say, in the order of preference: nothing (a shape, a colour, a position) → an icon → a
number → one or two words. Each visible string must pass «would the screen be unusable without it?».

- **No sentences on a screen.** No instructions («нажмите на ученика…»), no «what will happen» notes, no
  descriptions under titles, no explanations under fields, no «обновлять экран не нужно». What truly needs
  explaining goes into a `<Hint>` (hidden unless the hints are on: a new pupil has them on until he puts them away — owner 02.01.2027,
  docs/spec/102-owner-list.md 1.4 —, everybody else turns them on), at most one per screen, at most
  one line. A consequence that cannot be undone is said once, in the confirm dialog.
- **Legal texts are outside the diet** (owner 27.12.2026, docs/spec/100-sync-contract.md §5, §8): the window in which a pupil allows the AI, the message to a
  parent, the rules a teacher accepts and the four documents are shown whole and word for word, never as a `<Hint>`, never cut to a number of lines or set smaller
  for the look. On a low phone they scroll, the buttons stay.
- **A row is its title.** A caption is allowed only when it carries the ONE fact the list is opened for
  (the deadline of a homework, the time of a lesson, the state that needs attention) — a few words, never
  two facts joined by «·». Everything else of the item is on the screen the row opens. Logins, e-mails,
  counters «N номеров · M активных», «добавлен 18 ноября» are not row captions. Exceptions: two people of
  the list whose names look the same (`namesakeIds`, `@/domain/student-list`) have the **login** as their caption, or
  they cannot be told apart; a row whose title gave way to the student's name keeps in the caption what the title was
  («Логарифмы · до пятницы» of a homework draft); a homework of a student may have ONE state before its deadline, in bold, when it
  waits for him: «фото не сдано · до вторника» — taken and not handed in, on the server or on this phone alone; «не все фото сданы», when the teacher has the homework already (round 10) —, «новый результат · до
  вторника» — a check has ended and he has not looked (round 9; it was «проверено», which went after one look) —, «перерешать · до субботы» — it has ended and left a red number, without a
  count, and not for one that came red from other work and has not been handed in here, nor for a red that is older than the homework (102 · 2.9) —, «новое · до пятницы», «изменено · до пятницы» — the teacher has changed it (`homeworkRowState`). Two more look at the deadline: «можно сдать · просрочено 2 дня» — an overdue one
  that has no other word is taken all the same, red alone it was given up for lost; some numbers of it counted, «можно досдать» (round 9) —, and «сдано, ждёт проверки», muted and **in place of** the deadline: everything
  that is left waits for the teacher, and nothing of it is the student's to do (the site's word since 27.12.2026, one on every page, list, calendar and bell: 100 R1; round 8 had «у учителя»,
  which stays a count of numbers, «1 у учителя»). While more photos may still go by the deadline — the AI is off for him — it stands beside it, «сдано, ждёт проверки · до пятницы»; never beside a red one:
  a photo that came after the deadline is «сдано, ждёт проверки», with «после срока», muted, where there is room for it (round 9). **One sheet of a large homework is not «сдано»** (owner 02.01.2027, 102 · 9.13; a
  sheet holds ten numbers, `isPartSent`): «1 фото у учителя · до пятницы», the words muted, the deadline in its own colour, red when it has passed — the rest is still his, here and in the month. A **done** homework has its day on the right,
  its deadline or, without one, the day it was given, «до 30 дек.» while that is ahead (a bare day read as the day it was done on), and the list goes by it, the newest first (`byNewestDone`, `doneDayText`, pupil and teacher alike); what has nothing left but a mistake in
  its statement says «ошибка в условии», muted, and stands with those that wait; an open lesson nobody has
  signed up for says so after its time; a lesson of the **coming week** that is ahead and has students but no numbers — «вт, 5 января, 16:00 · номеров пока
  нет», and where only some of them have none «… · у 1 нет номеров» (`useMissingNumbers`; round 9 said it of tomorrow alone, and the silence about Tuesday read as «всё готово», round 10; of a later day it is no news); a lesson with a mark on the right («Идёт», the spinner, «Завершено») says there with
  whom it is («сегодня, 15:50 · 3 ученика»), and its failed picks are a red chip under the caption, in the words of its page: «ИИ не подобрал номера · 2 ученика», of an only student without the count. **The developer** sees
  everybody's lessons: his rows end with who leads them, «ведёт Анна Петрова и ещё 1», «без ведущего» — with the verb, or the name reads as
  one more student. A row of «Согласия родителей» has the whole state as its caption, up to three lines, rarely four: it is what the page is opened for. A row of «Звонки» always says when the
  parents were last talked to, «15 дней назад», «родителям не звонили», and of a due one the unanswered try after it: «50 дней назад · не дозвонились 3 дня назад» (round 10: silence
  and «never» looked the same; the calm row still has no word and no chip of its own state). The whole table of rows:
  docs/spec/98-sync-contract.md §3.5.
- **The name of a lesson has no dot hanging at the end of its line.** One that does not fit is two lines, the same in every list, card and
  header: «Открытое занятие» / «Логарифмические уравнения» (`nameLines`); in the rows of the teacher's overview on a phone the
  kind is the title and the topic its caption, always. «ДЗ ·» takes the first word of its topic along
  (`keepLead`), and a sentence that wraps has a semicolon in place of the dot («добавлены № 308, 310; убран № 211»).
- **The first homework of a topic has no number** (owner 02.01.2027, 102 · 1.10): «ДЗ · Логарифмы», then «ДЗ 2 · Логарифмы», one name on every page, in the bell and of its PDF. Not «while it is
  the only one»: the second one would rename it («вы мне имена переставили», round 9).
- **The fact on the right is a number or a glyph**, not a phrase: «1/3», «5», a status dot / chip only for
  attention. Never «решено 11», «выдано 0 из 3».
- **Numbers speak with a label of one or two words.** A statistic is a figure and its name; no note line
  under it, no «из 21 выданных ДЗ», no percentages repeated in words. A figure says what it counts and for how long: the
  week card is titled «За 7 дней».
- **Zeros are not written** (owner 23.12.2026): a list of counts drops them (`joinCounts`: «верно 4, не решено 2»), a box or a
  caption about nothing is not drawn, «0 учеников» is «пока никто не записался» or nothing. A zero stays in a fraction («0/3» is
  the size of the homework) and on a gauge (a tile of the developer panel).
- **«Засчитано» is green and yellow together, «решено» is green alone** — in every figure, title and line of the app: «Все номера
  засчитаны» over a homework with one yellow tile, «Все номера решены» when all are green.
- **A mark is said once.** Where the line under the statement says it — «верно, но не с первого раза», «перерешай» — the chip or the dot beside
  the number is left out, on the card in the homework and on the page of the number alike; the word stays in the accessible name. A dot is never
  drawn without its word. While a new photo is with the check or the teacher an old «не решено» is not written at all: it came up as the answer to that photo (round 10); the tile keeps its sign. And a
  homework of a pupil **does not show a «не решено» that is older than it**, neither the tile nor the bar, until somebody has judged the number since (`shownMarks`, owner 02.01.2027, 102 · 2.9): a fresh homework began
  with half a red bar for what was written in autumn. Green and yellow stay, they are counted. The staff see every mark.
- **Status is colour and shape**, not words: a tile, a bar segment, a dot. The words stay in
  `accessibilityLabel`s and in the «Все номера» sheet's group titles.
- **Buttons are one or two words** («Составить», «Выдать», «Сохранить», «Удалить»); a universal action is
  an icon button (plus, trash, download, copy, filter) with an `accessibilityLabel`.
- **A field has one name** — a label OR a placeholder, not both, and no helper line. Limits and formats
  are said when they are broken (the error), counters appear when 80 % of the limit is used.
- **A label does not repeat the obvious**: no «Запланировано» at a coming lesson, no «Черновик» among the drafts, no «Выполнено»
  under «Выполненные».
- **Captions of sections** — §1b: never above a card, inside it only in four cases.
- **An empty state is one short line** (and its action button, if there is an action). It is **never a hint**: «здесь
  пусто, потому что…» stays on the screen with the hints off (docs/spec/96-sync-contract.md R22). A second line under
  it is a `<Hint>`. **It has one voice in the whole app** (test people, round 8: of two empty pages of one pupil one was in the middle and one at the left,
  as if of two apps): at the left edge, where every title and row stands, one line and one button at its own width that fills the place («Записаться»,
  «Скопировать контакт учителя»). A place that has never had anything says what will be here («Здесь будут ваши занятия», «Здесь будет ДЗ от учителя»), one that is empty
  only now says so («Твоих занятий впереди нет»). The main button of the page in the header right above («Составить», «Добавить», «Новое ДЗ») is not
  repeated in the card. What a filter has left empty looks the same, with «Сбросить». In the middle stands only what is the whole page: a closed whiteboard, a
  call that is not on — the one with a glyph.
- **A day long past is a date**: up to 30 days «занимался 5 дней назад», then «занимался 25 марта», with the year beyond 300 days (`relativeDay`, round 9: «278 дней назад» says nothing
  to anybody).
- **Dates are short**: «24 нояб., 16:00» (`shortDateTime`), no seconds, never «МСК». A lesson says its day in words:
  «сегодня, 17:00», «завтра, 17:00», «пт, 18 декабря, 18:30» (`formatLessonWhen`); a past moment of a feed is «16:37»,
  «вчера, 15:30», «14 дек., 11:20» (`formatPastMoment`); one that stands alone — when a photo was sent, a mark set, a row of the bell
  written — says today too, «сегодня, 16:30» (`pastMomentInWords`), and only the developer's journal has seconds. **A year is written only when the date is more than 300 days away**
  (`yearMatters`), not whenever the calendar year differs.
- **A consequence is not a hint** (owner 23.12.2026): «Видят учителя и ИИ, ученик — нет» under the note about a student, «Весь набор
  заменится новым» stay with the hints off.
- **No dot hangs at the end of a line** (test people, round 3). Titles and facts break at their dot by themselves: the title of a
  header and of a sheet through `titleLines` («Открытое занятие» / «Производная»; what fits one line keeps its dot, «ДЗ 2 · Тема»
  takes the topic along), facts through `<FactLine>` — every fact has its mark before it, and the mark of the first one in a line is
  cut off. Pass a title and a caption as they are; a screen breaks neither itself.
- **Nothing is lost for a screen reader**: what was cut from the eye stays in the `accessibilityLabel` of
  the row / control.

### 1b. A card explains itself

Owner, 23.12.2026 («Плашка объясняет себя сама»; the contract with the table of every screen is
docs/spec/98-sync-contract.md §3). **There is no heading above a card, a list of cards or a form**: no name of the list, no day, no
count. What is not clear is fixed in the content — the day stands in the row, a list of the staff names the student instead of
«Математика», the button and the search field say what they are for («Кому ДЗ — имя или логин ученика»), a number says
«дополнительный».

A caption stands **inside** the card, as its first line, in four cases only: bare figures or bars («Мой прогресс», the score tables,
«Сейчас» of the developer panel); one list of unlike things («Мои занятия» / «Можно записаться»); many alike tiles or fields; a form
its first field does not explain (on a phone it is a sheet, and the sheet's title is that caption). It has two looks:

- **a title** — `sectionTitle` (17 / 20), without a count: the first caption of a card, and every equal part of one list. One exception: at the right of the
  pupil's «Мой прогресс» stands the sum of its column, «засчитано 10», of all topics (owner 02.01.2027, 102 · 7.16); with nothing counted the bare word;
- **a part** — `SectionCaption` (13 / 600, muted): only under a title, a person's name or a number in the same card.

Above a card may stand a control (segments, search, a button, a fold), a notice, and one muted **line of information** that says
something new — the period of the statistics, «Просрочено: 2 · Пора позвонить: 3». The subtitle of a header follows the same rule: the
time of a lesson, «Черновик · ученик его не видит», never the name of the section. A section without a visible caption keeps its
name as the `accessibilityLabel` of the card. Cards are `space.block` apart everywhere.

Product rules the design must keep:

- A student cannot change the colour of a number's status: the check or the teacher sets it.
- Green, yellow and red are used for number statuses only.
- AI-check diagnostics and parent-call comments are visible to the teacher and the developer only.
- Numbers are strings with leading zeros (`051004`); never turn them into numeric values.

## 2. Colours

All tokens live in `src/theme/colors.ts` (values of the mockups' `a.css`). Read them from
`useTheme().colors`; never write a colour in a component.

| Token | Light | Dark | Use |
|---|---|---|---|
| `pageBg` | `#f4f6f6` | `#0b0c0e` | the page |
| `cardBg` | `#ffffff` | `#131417` | cards, sheets |
| `cardBorder` | transparent | `rgba(255,255,255,.07)` | card edge (dark only) |
| `textStrong` | `#0a0a0a` | `#f2f3f4` | text |
| `label` | `#2c2e33` | `#d5d8dc` | secondary text |
| `textMuted` | `#5f646b` | `#a3a8b0` | captions |
| `line` / `line2` | `#ececee` / `#dcdee1` | `#24272c` / `#363a41` | row hairline / control outline |
| `softBg` / `soft2` | `#f4f5f6` / `#eceef0` | `#191b1f` / `#24272c` | panel in a card / neutral fill |
| `rowSelected` | `#f4f5f6` | `#2a2e34` | the row whose content the panel beside the list shows, the chosen row of a menu |
| `segBg` / `segActiveBg` | `#eceef0` / `#ffffff` | `#24272c` / `#41464f` | track of a switch between views / its chosen half |
| `accentSolid` | `#0d7a57` | `#5fe6ac` | accent as text (links) |
| `onAccent` | `#06281c` | `#06281c` | text on the mint gradient |
| green `Soft` / `Text` / `Solid` | `#e6f6ed` / `#0f6b41` / `#1b9e63` | `#143024` / `#5fe6ac` / `#36e0a4` | «решено» |
| yellow | `#fdf1dc` / `#7d5200` / `#e8b04a` | `#33290f` / `#f3c56f` / `#e8b04a` | «с ошибками» |
| red | `#fbe9ea` / `#a8262f` / `#c2313c` | `#3a1a1e` / `#ff8f97` / `#ff6b75` | «не решено» |
| streak | `#fff1e0` / `#8a4a00`, flame `#f2922e` | `#33230f` / `#ffb561` | «огонёк» |
| `glass` / `glassLine` | `rgba(255,255,255,.62)` / `.9` | `rgba(30,33,38,.6)` / `rgba(255,255,255,.14)` | dock, round header buttons |
| `glassClear` / `glassPressed` | `rgba(255,255,255,.14)` / `rgba(236,236,240,.85)` | `rgba(255,255,255,.12)` / `rgba(70,70,70,.62)` | lenses (dock, switch, segment), pressed glass |
| `glassSurface` / `glassEdge` | `rgba(250,250,252,.86)` / `rgba(0,0,0,.08)` | `rgba(28,28,31,.86)` / `rgba(255,255,255,.08)` | sheets, dialogs, menus / the 0.5 pt edge line |

**What is chosen stands out by light** (ten test people, round 6). The chosen half of a segment is lighter than its track in both themes: in
the dark one it had been darker and read as a hole. A chosen row is lighter than the card in the dark theme and a soft grey on the white
card of the light one: it could not be told from the others in the dark. Nothing else marks it: no strip at the
edge, no colour. The chosen day and the chosen number stay the ink tile.

**One accent:** the mint gradient `#5ac8ea → #36e0a4` (`gradients.accent`) — only for the main action
and for progress (primary button, progress fill, switch "on", the avatar of the signed-in user, the icon
tile of a screen's main card).

**Green, yellow and red belong to number statuses.** The only sanctioned exceptions (docs/spec/94-sync-contract.md
R25, 96 WP-10; no other colours are added):

- the student's **urgent deadline** caption (a deadline ≤ 1 day away, `homeworkDaysLeft(…).urgent`) is drawn in
  `theme.status.YELLOW.text` — the owner's «цвет предупреждения»;
- **the lesson board while a lesson runs** (owner 22.12.2026, 95-sync-lessons §2.4.2): the one signal line of a class
  row — «12 мин без сдач» yellow (`theme.status.YELLOW.text`), then red from the alert threshold on, a hand-in that has
  waited too long red — and the mint dot «в классе» (`accentSolid`) at the avatar;
- **statistics and the server monitor** (95-sync-developer §3.6): a trend «up» is green text (no chip), «down» red
  text, «same» muted (the site's `TrendLine`); the reason under a student who needs attention (overdue, not solved —
  red, the rest muted), «Застряли: N» red, «Не засчитано» a yellow chip; monitor states (availability DEGRADED / DOWN, a
  failing Telegram or video server) red / yellow. Only where attention is needed. The level of a topic (●●○) is **not**
  a status: its dots are `textStrong`;
- **the day of a homework that is all with the teacher** (owner 27.12.2026, 100 R5): its diamond in the student's month is `calSentMark` (`#1fae7b` / `#36e0a4`) — red is what
  is his to do, grey what is done;
- **a typed text that is not saved** (98 R11): «Условие не сохранено» of a row of the topic editor, its caption and its dot,
  yellow;
- **the video call** (95-sync-lesson-call §3.9): the dark field, the ring of the speaker, the white «off» button, the
  leave button and the connection dot — below.

**The video call is dark in both themes**: it is a picture, not paper. Its subtree is a `ThemeProvider mode="dark"` — the
field is `pageBg`, a tile `softBg`, the one who speaks has a 2-pt ring `accentSolid`. A switched-off microphone or camera
is a **white** button with a dark crossed glyph, «Выйти» has the colours of the `danger` button, and the dot of the
floating window is mint while connected and `theme.status.YELLOW.solid` while the connection is coming back (the dot of
the whiteboard is the precedent). There is no blinking «live» mark.

**The whiteboard is sheets of paper on a desk** (owner 01.01.2027: «строгость экзамена»; docs/spec/101-sync-contract.md §3): one portrait A4 sheet, white paper with a faint
5-mm grid, square corners, a hairline ring and the card's shadow in the light one. The desk is the app's own grey, `soft2` in the light theme and the
page's near-black in the dark one, so that the islands can be told from it; over the paper, under the clock, lies a strip of it. The endless white field does not come back. **In the dark theme one flat shade of 12 % lies over the sheet and everything on it** (`SheetShade`, owner 02.01.2027,
102 · 6.3: in the evening it was the one white screen of a dark app), under the laser, the frames and the cursors: the colours are data and do not change, and the PDF, the picture of «Сдать» and the screens of the others
are as they were. Its ink — pen,
highlighter, text, the name of a sheet's owner and the presence colours of cursors and avatars — is board data, not a theme token: the
palettes `WHITEBOARD_PEN_COLORS`, `WHITEBOARD_HIGHLIGHTER_COLORS` and `PRESENCE_COLORS` live in
`src/domain/whiteboard*.ts` (ported 1:1; an op's colour must be one of them). What the app itself draws on the sheet —
the selection, the frame of «Сдать» — has the site's colours in `src/screens/board/board-palette.ts`. The islands over
the sheet follow the theme.

**Liquid glass** (`<Glass>`, `src/ui/glass/`; owner's decision of 08.12.2026, after Glisse —
glisse.kelvinzhang.ca, Apple's Liquid Glass for the web). One material with the props of Glisse / SwiftUI:
`variant` (none — the glass of controls; `regular` frosted; `clear` see-through; `surface` — the heavier
glass of sheets, dialogs and menus), `interactive` (lit under the finger, grown by 15 pt, stretched along
a drag, sprung back), `tint`, `lit` (lit from outside, e.g. a carried lens).

- **iOS 26+** — the system draws it (`expo-glass-effect` `GlassView`): it really bends what is behind it.
- **Elsewhere** — a frost (`expo-blur`; Android blurs only over the screens' `BlurTargetView`, i.e. the
  dock — glass inside a screen cannot blur its own container and keeps a near-opaque fill) under the glass's
  own light, drawn by a Skia shader ported from Glisse (`optics.ts`, tests `tests/glass-optics.test.ts`):
  a rim lit from the upper left and its echo from the lower right, the 0.5 pt edge line, a glow inside the
  lit sides, a faint split of colour at the bevel, the light under a finger. React Native gives a shader no
  access to the views behind the glass, so this glass lights and frosts but does not bend them. The web
  build draws the same light with CSS.
- «Reduce transparency» (iOS) — a near-opaque fill, no light.
- **The lens carried over icons and labels** (`<GlassLens>`; owner's request of 23.12.2026: «во время
  перетаскивания тексты и картинки под стеклом должны расплываться, как в Телеграме») — on every platform the
  icons and labels under it are bent, magnified and blurred, more towards the rim and more the faster it moves.
  The system's glass cannot do it (a glass inside the dock's glass does not refract it), so while the lens is
  carried a Skia shader (`GLASS_LENS_SKSL`) redraws the row from a picture of it; at rest the views themselves
  are on screen. The content must be of ONE ink (icons + labels): the lens gives the `ink` of the selected item to
  what lies under it. Body: `lensFill`. The web build only blurs (CSS).

**Where:** the dock and its lens (white drop at rest; carried by a finger it turns into clear glass that blurs
and bends the icons and labels under it),
the round header buttons (interactive), every bottom sheet (so dialogs and menus too — `surface`), the
switch knob while held, the segmented thumb while it travels, the islands of the lesson whiteboard
(`regular`, interactive: tools, pages, zoom, people — §7), the controls of a video call (`regular`: the bar of buttons,
the round «свернуть», the rail, the message line, the collapsed window — §7). **Never** cards, rows, fields, the main
action, a video, or anything drawn on the whiteboard sheet: the paper stays paper. Two glasses are never nested, and
glass never appears by an animated opacity (iOS does not draw it under a nearly transparent parent): it moves in or
switches.

**Shadows** (`theme.shadows`): `card` (cards), `glass`, `popover` (sheets, the search panel),
`accentGlow` (primary button), `segment`, `lens`.

## 3. Scales — nothing outside them

| What | Values |
|---|---|
| Heights (`sizes.control`) | **52** the main action of a screen, the profile avatar · **44** buttons, inputs, number tiles, marks, round header buttons · **36** compact buttons in rows, segments, list avatars (the touch target is still 44) · **28** status labels, counters, the switch |
| Radii (`radii`) | **8** `sm` labels, a segment · **12** `md` everything that is pressed · **16** `lg` a panel inside a card · **24** `xl` cards and sheets · **round** `full` dock, avatars, progress bars |
| Type (`typography`) | **34 / 24** screen title tablet / phone, 24 on a tablet too when it does not fit one line (`pageTitleLong`) · **20 / 17** card title · **15** body, buttons · **13** captions · **12** labels · **11** dock labels |
| Spacing (`space`) | 2 `xxxs` · 4 `xxs` · 8 `xs`/`sm` · 12 `md` · 16 `lg` · 24 `xl` · 32 `xxl` |
| Screen gutter | phone 16, tablet 24 (`space.gutter`) |
| Icons | Lucide, stroke 2, sizes 16 · 20 · 24 (`sizes.icon`) |

The theme exists for two **layout classes**: `phone` and `tablet` (window width ≥ 768). The scales are
shared; a few tokens differ and components pick them up from the theme without branching:
`typography.pageTitle` 24 / 34, `typography.sectionTitle` 17 / 20, `space.gutter` 16 / 24, `space.card`
16 / 24, `space.block` 12 / 16. `theme.tablet` is true on a tablet.

Two widths of a tablet are told apart, and no page has a number of its own for it: from **1000 pt** on (`WIDE_TABLET_MIN_WIDTH`,
`useWideTablet()`) — an iPad on its side, not one held upright and not a half of the screen — there is room for more than two panels:
controls beside a title, columns of 2 : 3 in a form, rows in pairs, four marks in a row, a sheet of two columns.

Font: **Onest** (`@expo-google-fonts/onest`), one `fontFamily` per weight (400 / 500 / 600 / 700 / 800,
900 for the logo).

## 4. Components (`src/ui`)

| Need | Component |
|---|---|
| A screen | `<Screen header={…}>` — grey page with the glow, scrolls, pads the dock. The header scrolls with the content; the strip under the clock is the page itself once more (its colour and its glow) with a soft lower edge (`StatusStrip`): scrolled content dissolves there, at rest it cannot be seen. Blocks are spaced by `space.block` automatically. |
| Header of a section root | `<ShellAppBar title aside />` (`@/screens/shell`) — the title and the three round buttons; under them where its longest word has no room beside them |
| A long title on a tablet | what does not fit **one** line of its column at 34 is 24 / 28, the title of a phone, broken at its dot: «Открытое занятие» / «Логарифмические уравнения» beside three buttons was three lines of 34 and a quarter of the window. `ScreenHeader` does it by the width it has; the buttons stay where they hang |
| Header of a pushed screen | `<DetailAppBar title titleNode backTitle right aside asideMinWindow />` — «‹ back» link above the title (`titleNode` — titles that switch pages, «ЕГЭ · ОГЭ»). A wide `aside` (the four tabs of a student's card) names the least window of a tablet that has room for it beside the title (`asideMinWindow`, at the default text size); in a narrower one it stands in a row under the title, as on a phone |
| A card | `<Card>` — on the page it is THE card (white, radius 24, shadow); inside a card it becomes a soft panel (radius 16), on a sheet a panel of the card's colour (the soft fill is the glass's own and has no edge there). Two floors only: page → card → panel. `dashed` = an invitation / empty slot. |
| A card of rows | `<ListCard accessibilityLabel>` with `<ListRow title subtitle meta right left chevron subtitleTone onPress />`; `titleRight` — a label in the line of the name, where the caption needs the whole width («с нейросетью» in «Согласия родителей») |
| A title inside a card (§1b) | `<Text variant="sectionTitle">` (17 / 20); in a card of rows `<ListCardTitle>`, for the first line and for every equal part of the list. `SectionCard` = a card with its title inside |
| A part inside a card | `<SectionCaption>` (13 / 600, muted): under a title, a name or a number, **never above a card** |
| A lesson in a list of the staff | `<LessonRow lesson now />` (`@/components/lesson-row`): who or what, when, and one element on the right — the same row in «Занятия» and in the summary of a student |
| The time of a schedule row | `<ScheduleRowTime inList? day? withDue? time until />` (`@/components/schedule-row-time`): the day — at its first row in the part alone (`dayOnce`) —, the hour, the end («до 18:25», owner 02.01.2027: «60 мин» left everybody to count; 102 · 3.3, 6.1). The column is 88 wide in every row of a list, with a day or without, 64 in the panel of the picked day, which has no day, and 72 there when homeworks stand among the rows («до 23:59» in the line of the hour). On a phone with a large OS font the seats go from the right of the row into its caption, in words; else they are `<SeatsFigure />`, the people and «3/10» |
| The main card's leading mark | `<IconTile icon />` (44, mint) |
| Buttons | `<Button variant size>`: `primary` — the main action, ONE per screen (`size="lg"` = 52); `outline` — an ordinary action; `dark` — an action with consequences («Завершить занятие»); `danger` — the confirm button of a dialog that deletes, sign out (a dialog that deletes nothing — «Отказаться», «Отменить запись», «Завершить» — confirms with `dark`, `tone="neutral"`): **no screen or sheet has a red delete button of its own**, delete lives under «⋯» (§7); `tonal` — neutral. A transition is a `<TextButton>`. `size="sm"` (36) inside rows. **A free choice has two equal buttons** (owner 27.12.2026, «Разрешаю…» / «Без нейросети…»): one under the other, both `outline`, one size, no icon, no accent, their words whole (`labelLines={null}`) — the one question of the app without a main button. |
| Icon buttons | `<IconButton>`: default = the 44 outlined mark for content (close, arrows, the «⋯» of a card or a panel); `variant="glass"` — **every** icon button in a header's row of round buttons (and the round ones over a call or a photo), nowhere else; `active` — a switch that is on: on glass a fill of ink (as an «on» tool of the whiteboard), otherwise an outline of ink; `loading` — the action behind it runs: a spinner in the glyph's place, no press; `filled` — a filled glyph: the star of a favourite, yellow in every list of students (an empty one is a grey outline) |
| Rare actions | from two on: `<MoreButton name variant busy onPress />` + `<ActionSheet actions>` (`@/components/action-sheet`) — §7, the «⋯» rule; a sheet of details ends with the same rows (`<SheetActionRow>`). One rare action is a button. A disabled row says why in one line: `disabledLabel` in place of the label when the reason names the action, `reason` under the label when it does not. `subtitle` — a small muted line under the title when the title does not say what the menu is about |
| A long list | `<ListToolbar>` (search · «что показано» with the number of rows; two rows under 375 pt, and where a third button has no room beside them: a phone, an iPad under 1000 pt) over `<ListCard>` portions, or over a FlashList that is the whole page (`LIST_PAGE`, `useListPageStyle`): the rows always run **under** the dock, never end in a straight cut above it |
| A fold | `<DisclosureRow label expanded onToggle busy />` (`@/components/disclosure-row`): «Прошедшие занятия (14)», «История проверок» |
| Status label | `<Chip tone="red|yellow|green|muted|streak|accent">` (28 high) / `<StatusBadge>`; only where attention is needed |
| Number tile | `<NumberTile label status current busy skipped waiting onPress />` (44). The selected one is ink and keeps its mark, so its neighbours do not move. One tile shows one thing, the first that applies: `busy` (a check runs: a ring, no colour), the status, `skipped` («не успел»: a dash, the number muted), `solvedBefore` (a muted check: solved before this lesson, the tile has no colour), `waiting` (a hand-in for the teacher: an outline). A set stands in a `<TileGrid columns>` — three in a row, two in a narrow panel, four from `FOUR_TILES_WIDTH` on |
| Facts of a line | `<FactLine facts={[…]} />`: a caption of several facts that may wrap (§1a). The subtitle of a header, the caption of a `ListRow` with `subtitleLines` ≥ 2 and the `subtitle` of a sheet are drawn by it already |
| Bar by status | `<StatusBar counts={{ green, yellow, red, none }} />` |
| Numbers of a set | `<NumbersOverview>` + `<AllNumbersSheet>` (`@/components/numbers`), pure logic in `@/domain/number-focus`. «Все номера» is there from seven numbers on, whatever the row holds; four numbers of a phone are four equal cells; the sheet opens where it was left by a press on a number (round 9) |
| Progress | `<ProgressBar value />` (8 high, mint) |
| People | `<Avatar name tone="neutral" />` (36, lists) · `<Avatar name />` (44 / 52, mint: the signed-in user or the person the screen is about) |
| Switch between views | `<Segmented options value onChange fill />` (44 track, 36 segments); names that do not fit a phone get a `shortLabel` («Добавить · Изменить · Заменить»), the whole one is spoken — never «Добавить к наб…» |
| Fields | `<TextField>` (44; `size="lg"` 52 on the login form), `<TextArea>`, `<Select>`, `<DateTimeField>`, `<Switch label trailing />`. Fields of a form stand under one another: one left edge (12), one text size (15), one colour of the labels (`Text variant="label"` as it is — a group's own label too). A date shrinks rather than lose its year |
| Photos to be read | `<PhotoGrid size="reading" photos onOpen />` where a teacher marks a number: whole pictures from the file itself. One is 420 high on a tablet and 240 on a phone, a page wide (a shot on its side gets a wide frame of the same height); several — two in a row on a tablet, up to three on a phone. `columns` — that many whole pages on the full width (the photos' own column of a wide sheet); `compact` — the frame of a phone on a tablet, where the marks stand right under the photos. The small cropped squares stay where a photo only proves that something is attached |
| A number to pick | `<NumberSelectCard>`: at the right end of its first row «уровень 2», when the code of the number has a level, then the status |
| Details of a row | `<BottomSheet visible title subtitle titleAction footer size place onClose>` — radius 24, a 520 card on a tablet: in the middle, or where the hand is — `place="bottom"` for what a button at the bottom calls («Сделать фото» of a homework and of the whiteboard; the button of a lesson is higher, and there it is in the middle), `place="topRight"` under the round buttons of a header (the bell). A sheet slides over the edge it is nearer to and never fades: a see-through parent takes the blur from the glass. `size="wide"` — up to 960 and two columns (`<SheetSplit head aside tail>`: the words 2 parts, the photos 3), only in a window of 1000 and more that lies on its side; everywhere else it is the usual sheet. A turn moves the same sheet and mounts nothing anew. `titleAction` — a control in the row of the title, 16 away from ✕, under the title when it has no room beside it. `back` — «‹ Назад» over the title, for a sheet that shows something further in (round 9). **A hairline lies under the title while something is scrolled away there** (round 8: the tops of cut letters looked like a breakage), as in a tablet panel, and it casts a short shadow on what goes under it (`edgeShade`): pale as the line of a card it was not seen. Laid over the edge, so nothing moves, and gone at the top; no haze, the glass has no colour of its own to dissolve into. Over a `footer` the same shadow falls upwards while something goes on below (round 9), and the body ends 12 above the line by itself: a sheet adds no bottom padding of its own (one with `scroll={false}` keeps the distance of its list). Everything in it starts under its title: rows take `inset={0}`, and only the fill of a pressed or a chosen one goes past that line. The soft fill is the colour of the glass, so what needs an edge there has the card's (`useOnSheet()`) |
| Tablet panels | `<Screen scroll={!theme.tablet} maxWidth="full">` + `<Panels><Panel weight header footer tabletOnly /></Panels>`; `<ListRow selected />` marks the row shown in the next panel. A hairline divides the content from the fixed `header` / `footer` only while some of it is hidden there: a panel that fits stays clean, one that does not says that it scrolls. **Without a footer the lower edge dissolves**, 56 pt, while there is more below (test people, round 6: six topics looked like five, the cut fell on a hairline — and half that height lay on the air under the fifth); no arrow, no words. `footerAt="content"` — the button of a form stands right under its last field, and is pinned to the edge only when the form is higher than the panel: never use it where the content changes its height under the finger. `scroll={false}` — the body scrolls itself (`<FilePane>`). A calendar with the picked day fills its panel: `contentStyle={{ paddingBottom: 0 }}`, `floor="soft"` |
| A file in a panel | `<FilePane file onOpenFull />` in a `<Panel scroll={false}>`: a picture on the whole width, a PDF in the reader of the platform, else the page that hands it to another app. No name and no caption: the title of the panel has said it |
| A statement read from a distance | `<MathContent size="large">` — 20 on a line of 36, text and formulas: the number of a lesson on a student's tablet, which lies on the desk beside his notebook. Everywhere else 15 / 28 |
| Empty / loading / error | `<EmptyState title action>` — the words and the look are §1a: a card with a title (17 / 20), dashed inside another card; `variant="plain"` — a muted line in a panel, a list or a sheet, with the `inset` of its rows where the container has no padding; an `icon` makes it the state of a whole page, in the middle —, `<LoadingState variant="list">`, `<LoadFailure>`, `<Notice tone>`: `error`, `warning`, `success`, and `neutral` — nothing is broken, only to be known («Набор прежний»): the soft fill, on a sheet the card's colour with a hairline, no colour of a status; a notice of a failed refresh over shown data only when `refreshFailureOf(query)` says so — no connection and a `503` are silent. An action the person has pressed says WHAT was not done (`failedActionText`: «Не удалось удалить занятие.»), never «нет связи»: that is the strip's, and it is not true any more when the connection is back |
| No internet | the strip over the app (`OfflineBannerHost`): one line, «Нет интернета с 17:45», after a start without a connection «Нет интернета · данные на 17:45». It lies over the status bar and takes no room: nothing on a page moves when the connection blinks. Over a video call it is dark, as the call is (`useDarkOfflineStrip`). What says the same under it is not said while it is there: «Связь прервалась» of a call, «Нет связи» of the whiteboard. A page that has nothing to show yet is a grey card with the same words and «Откроется само, когда связь вернётся» (`LoadFailure` by itself): nothing is broken, so nothing is red |
| Something has not been saved | what the person has made is never dropped in silence: a shot waits on the phone for his next press (`unsentPhotos`), a begun form is there again (`useKeptForm`), a mark that was lost is named with «Повторить» (`<LostMarksToast>`, a floating card over the dock, one at a time). Only a typed note goes by itself |
| A floating card | `<UndoToast>`: over the dock, one at a time, with a hairline and the shadow of a sheet — white on white it read as one more row. What was **not** done is in the soft red of a `Notice` (`tone="error"`), what was done and can be taken back stays white. Beside the window of a call when that stands high enough, never across the list (`toastPlace`). On a phone from edge to edge, over a pinned button; on a tablet in the lower left corner, half of the window at most: over the end of the list whose row was pressed, never over «Открыть» of the other panel. One that stays until it is answered (`stays`) gives the page its height to be scrolled on. In the foot of a tablet's panel the same card lies in the flow (`<UndoCard>`) |

Status names are the site's words (owner 09.12.2026, docs/spec/94-sync-contract.md R3), `m.common.statuses`:
«решено / с ошибками / не решено / не отмечено» next to a number, «Решено / С ошибками / Не решено / Не
отмечено» as the group titles of «Все номера»; the long site names stay as accessibility labels. Helpers: `statusLabel`,
`statusGroupTitle`, `statusBreakdown` (`@/components/numbers`). The one caption of a homework row is
`deadlineCaption()` (`@/domain/deadline-caption`): «сегодня до 23:59», «завтра до 23:59», «до пятницы»,
«просрочено 2 дня» (`attention: true` → red). On the page of the homework itself it says the hour as well: «до понедельника, 20:00» (`withTime`).

## 5. Navigation

**Header of a screen:** the title on the left (with the link «‹ Back» above it on a pushed screen), on the
right three round glass buttons 44 — number search, notifications, the avatar. A page's own icon buttons beside them («⋯», a
book, a download) are of the same glass: a header has one kind of icon button. The avatar opens the
profile. Search opens a panel at the top of the dimmed screen (docs/spec/99-sync-contract.md §7.1): one large line to type in, 52
high, without a frame, a ring or a submit arrow, and under it, while one types, up to six numbers — the typed digits strong, the rest
muted — and after them up to four that **end** with the digits (the tiles of a large topic show «207» of 010207). Under a number stands its
topic **with its level** — at the right edge the level was taken for one's own —, and at the right of a student's row his mark, as on a tile.
«Найти» of the keyboard opens the number that is typed, with its leading zeros or without them, or the only one there is; else nothing: over
the rows it says «№ 210 нет. Похожие:», and those are opened by a tap alone. The panel closes after the jump. **The page of a number has the
search in its header on a phone too**, for a student and for the staff: numbers are looked up one after another. There the field has the
digits of the last search, selected, and the next number takes the place of that page — «Назад» leads to where the first was looked for. Any other
pushed screen on a phone shows only the link, the title and its own controls; a tablet keeps the three
buttons. The buttons (the «⋯» of a page, a tablet's controls beside the title) stand at **one place on every screen**: a title
of two lines or a subtitle grows down, the buttons do not follow it. The main button of a section under its title fills the row.

**The window became wider or narrower** (an iPad is turned, or shares its screen; thirteen test people, round 6). What a page is
looks different on the two sides of 768 pt; what the person is doing does not. One rule for every page:

1. **What was opened by hand stays open.** The panel is the thing itself — a homework, a theory file, the numbers of a student, the
   record of a call: in a narrow window it is the page or the sheet of that very thing, on the same number and at the same place. The
   panel is only a preview of a page — «Ученики», «Темы», «Занятия», «Черновики»: the narrow window shows the list with that row
   filled (`selected`) and in sight; nothing is pushed by itself.
2. **What the page had opened by itself** — the first row of a list — pops nothing up: the narrow window shows the list.
3. **Back in the wide window** the panel shows what was opened last in either of the two: they have one memory, not one each. With two,
   a tablet that was split showed another student with four live marks under him.
4. **Sheets, dialogs, menus, viewers and the crop stand beside `<Screen>`**, in one fragment with it and at the same place in every
   return of the page — never inside a `Screen` whose `scroll` changes or that has two returns by `theme.tablet`: on the other side of
   768 pt it is another tree, and everything in it is mounted anew. What was typed, picked and scrolled lives in the page.
   `tests/windows-beside-screen.test.ts` holds it, with a short list of the places that may stand inside.
5. **✕ closes for good**: the next change of the window does not open it again. Closed is also what he has left by «‹ назад» of a narrow window
   and a card he has folded himself; the panel of a wide window still shows it, and a press there, or something more typed in it, makes it
   his again. The only homework there is has no list on a tablet, so it counts as opened by hand.

A zoomed photo and a sheet of theory follow the same thought: what was seen in the middle is seen after the turn, as large as
it was (`turnedView`, `usePicturePlace`). On the whiteboard the first line of the sheet stays, full width stays full width and the whole sheet whole, and the newest thing that was in sight — also what has been written or framed since the last turn — is brought back
(101 R5). A field that is written in keeps its caret.

**Motion** (owner 01.01.2027, 101 §10.3). What opens with a motion closes with one, and what is leaving takes no press. A press is `0.97` in 60 ms (the dock, glass and rows have their own answer).
What comes by itself is shown once: the stamp of a mark only after the own press, the counter of the
bell only when it grows, a piece of news lit when the bell is opened. Folds and forms in place open and close at once. «Reduce motion» turns movement off; colour and fading stay.

**Dock** (`DockHost` / `Dock`, `src/navigation/dock.tsx`): a glass capsule at the bottom, on a phone and
on a tablet. It is one overlay above the whole role tree and settings, not a navigator's tab bar; the lit
item comes from the current path (`dockActiveIndex`). The items are not equal: each
is its label plus an equal share of what is left (≥ 44), so «расписание» stands inside the rim of the lens and not across it, and the
lens takes the width of the item it lies under (`dock-slots.ts`). Under the lit item lies the «lens» — a white drop
with a mint rim; on a change it travels on a spring (~0.5 s), squeezes a little and a glint runs across
it. With reduced motion it jumps. The dock hides while the keyboard is up and on the screens shown
without it (sign-in, the search panel, the notifications sheet, the file viewer, the whiteboard and its PDF, the
video call).

| Role | Phone | Tablet |
|---|---|---|
| Student | обзор · занятие · дз · расписание · теория | the same + инфа |
| Teacher | обзор · темы · ученики · занятия · расписание | the same |
| Developer | темы · аккаунты · занятия · расписание · дев-панель | the same |

The dock follows the site's sections (docs/spec/92-sync-contract.md §4, 94 §4.6; there are no groups and no
«ещё» for staff). The student's second item is «занятие» (the interface word, never «урок», owner
09.12.2026). The lesson whiteboard (`/board/[lessonId]`), its PDF (`/board/[lessonId]/pdf`) and the video call
(`/call/[lessonId]`) are full-screen routes without the dock. Pages of one section switch through the header title, as on the site: «Занятия ·
Черновики ДЗ», «Ученики · Звонки» (developer: «Аккаунты · Звонки») and «Дев-панель · Журнал · Статистика» (`SectionTitleSwitch`), and so do
the two exams «ЕГЭ · ОГЭ» of one screen (`HeadingSwitch`). Three titles are 20 on a phone and stand in one row, two stay 24;
there is no segmented control for pages under a title. A student opens «Баллы» from the profile on a phone.

Every primary section is a tab route of the role's tab navigator (`tabsForRole`), so it keeps its own
stack whichever device shows it in the dock.

**The window of a running call** floats above every screen, the dock and the whiteboard, under the lock cover only. It
is drawn once, by `CallHost` in the root layout; it stands above the dock by `useDockFrame()` and never hides content
for good: every `Screen` gets its height + 8 of extra room at the bottom, folded or open (`setFloatingInset`), except the board, a tablet page of panels (`scroll={false}`: half of the screen would stay empty,
§1.7) — there the window is dragged to the other side or folded into its capsule. A pinned footer is not covered: the window
stands above it, and above the footer of a tablet's panel — only of the one it would lie on (`usePinnedFooters`, `floorAt`): at the other
side it goes down to the dock. For the same reason a
full-screen page is a **card** of the root stack, never an iOS modal (`fullScreenModal` is a window of its own, above the
call), and a card is never pushed over the two sheet routes — the bell and the number search close first.

## 6. Icons (the owner's choice, Lucide)

Semantic names of `src/ui/icon.tsx`; the glyph data is generated by `scripts/build-lucide-icons.mjs`
from `lucide-static` (a dev dependency) into `src/ui/internal/generated/lucide-icons.ts`.

| Section / action | Lucide | | Section / action | Lucide |
|---|---|---|---|---|
| Обзор | `house` | | Уведомления | `bell` |
| Занятие | `presentation` | | Поиск | `search` |
| ДЗ | `notebook-pen` | | Серия дней | `flame` |
| Расписание | `calendar-days` | | ИИ-проверка | `sparkles` |
| Теория | `book-open` | | Фото | `camera` |
| Общая инфа | `info` | | Загрузить / скачать | `upload` / `download` |
| Настройки | `settings` | | Добавить / удалить | `plus` / `trash-2` |
| Темы | `folder-open` | | Меню «ещё» | `ellipsis` |
| Ученики | `users` | | Скопировать | `copy` |
| | | | Видно только учителю | `lock` |
| Занятия | `calendar-check` | | Перейти | `arrow-right` |
| Звонки | `phone` | | Выйти | `log-out` |
| Аккаунты | `key-round` | | Решено | `check` |
| Статистика | `chart-column` | | С ошибками | `check-line`: counted, with a line under it. `rotate-ccw` is «Сбросить» alone — at a yellow number it was read «решай заново» (102 · 2.11) |
| Дев-панель | `terminal` | | Не решено / не отмечено | `x` / `circle-dashed` |
| Доска (open the board) | `pen` | | Тренд вверх / вниз / ровно | `arrow-up` / `arrow-down` / `arrow-right` |
| Видеозвонок | `video` | | Сдать (решение, доска) | `send` |

Whiteboard tools (app names of `src/ui/icon.tsx`, 94 R16): `select` (`mouse-pointer-2`), `hand`, `pen`,
`highlighter`, `eraser`, `laser`, `shapes` with `square` / `circle` / `diamond` / `triangle` /
`line` (`slash`) / `arrowUpRight`, `camera`, `send` («Сдать»); `undo` / `redo` (`undo-2` / `redo-2`), `lock` / `unlock`
(`lock-open`), `gridBoard` (`grid-3x3`), `maximize`, `eye` / `eyeOff` (follow the leader). There is no text tool (owner
18.12.2026), so there is no `type`.

Video call (96 R24): `video` / `videoOff` (`video-off`), `mic` / `micOff` (`mic-off`), `flipCamera` (`switch-camera`),
`phoneOff` (`phone-off`), `pin`, `monitor` (a shown screen), `minimize`, `userX` (`user-x`, remove from the call).

## 7. Screen recipes

- **Launch** (`LaunchArt`, `LaunchCurtain`; owner 23.12.2026: «экран загрузки … вообще никак не оформлен») — the
  design's own name drawn literally: a sheet of squared paper in the page's light, a parabola that draws itself
  from its vertex, and in its bowl a tile of glass with «Ш» in the mint gradient; the wordmark under it. No
  spinner and no text: the progress indicator is the point that rolls along the graph and pushes the strokes of
  «Ш» as it passes under them. The native splash is the same tile at the same place on the same background
  (`scripts/build-icons.mjs` and `launch-mark.json` share the numbers), so one becomes the other without a jump.
  The curtain hangs OVER the app for at least 1.1 s, until fonts, the session and the first screen are there, and
  fades into it. With reduced motion the picture stands still and only fades.
- **Section root:** `<Screen header={<ShellAppBar title={m.shell.tabs.x} aside={segments or the main button} />}>`,
  then cards, without headings above them (§1b). A list is a `ListCard` of `ListRow`s; an «Add…» action is a button in the
  header `aside` that opens a sheet with the form.
- **Detail:** `<Screen header={<DetailAppBar title backTitle={parent section} />}>`. Tabs of a detail are a
  `Segmented` in the header `aside`.
- **A row that needs actions:** the row opens a sheet (or a pushed screen) with the details and the
  actions; it does not carry buttons.
- **«⋯» — the place of everything rare** (owner 22.12.2026; the place, at the right edge, 23.12): on a screen or a card
  stand the main action and at most one frequent one, the rest is under `<MoreButton>` — the last button of the
  `DetailAppBar` `right` (there round glass, `variant="glass"`), or the right edge of a card's row of actions (the outlined
  square), never on a line of its own. **A list row has no
  «⋯»**: its actions are in the «⋯» of the screen or the sheet it opens. In the sheet: delete is last, under a hairline
  (`ActionSheet` draws it before the first `danger` row). The error of an action is said on the
  screen, not in the sheet. While the chosen action runs the button is a spinner (`busy`). A student's sign-up has no second menu — the
  lesson sheet is its «⋯» (96 R21). Not under «⋯»: the student's report, the panel's «Действия», the drawing islands of the whiteboard.
  The rest of the rule is of 24.12.2026 (the table of every list: docs/spec/99-sync-contract.md §6):
  - **«⋯» with one action is not made** («нажать на троеточие, потом на пункт — лишнее действие»): that action is a button — an icon
    with a spoken name, or a worded `outline` one. A menu starts from two. A sheet a row opens with one thing to do in it is a sheet
    of facts with one button, not a menu of one row.
  - **The place sets what a menu holds, not the state of a thing**: in one list all rows answer a tap, and «⋯» of the page, card or
    panel has the same rows whatever the status. What cannot be done now stays, grey, with its **reason** — a vanished
    action reads as a breakage; the same holds for a second button of a card («Изменить с ИИ» at somebody else's homework). Only what the role
    or the kind of the thing excludes for good is left out («Отказаться» of an individual lesson; «Отменить запись» of a lesson the teacher has set — three pupils pressed the dead button, owner
    02.01.2027, 102 · 1.12).
  - **A reason is one line**, up to about 35 characters, not dimmed. It stands in place of the label when it names the action («Удалить
    может только Анна Петрова», «PDF доски появится после занятия»), under the label when it does not («Пока в наборе нет номеров»).
  - **A lesson has one menu everywhere** («бар в расписании и бар в занятиях — разные вещи, так не должно быть»): the panel of «Занятия», the
    sheet of the schedule and the lesson board show the same rows in the same order — «Задания (PDF)», answers, PDF of the board, «Перенести», «Отказаться вести», delete
    (`src/screens/planner/shared/lesson-menu.ts`). A new action goes there, not into one screen. «Перенести» (owner 02.01.2027, 102 · 3.1) opens its sheet over the page it was pressed on; once the lesson has begun it is grey,
    «Перенести можно до начала». In a list the answer is a card over the dock, «Занятие перенесено: Кирилл Зайцев, …»: the row may have left the day that is on the screen.
- **The lit item of the dock pressed again brings its page to the top** (test people, round 4), every panel of a tablet too; a calendar goes back to
  today as well. No hint says it.
- **What is over is folded:** past lessons, finished homeworks and drafts issued to everybody stand behind one `DisclosureRow` with the
  number («Прошедшие занятия (14)», «Выданные (3)»), closed at first; the rest comes in portions of 30 by «Показать ещё» (owner 23.12.2026). A draft
  that has waited for two weeks says when it was made, «собран 15 декабря», in the list and on its page; of a fresh one it is only spoken. In
  «Занятия» **a lesson of today that is over is past at once** (owner 02.01.2027, 102 · 4.5): behind the same row, the first thing in it — but for one whose whiteboard is still open, for an hour after its end: there the homework is
  given and the marks are corrected, so it stays at the end of today with «Завершено». Without a single current lesson the section opens by itself: on a tablet always, or the second panel would be empty, on a phone when it
  holds lessons of today. In the staff's «Расписание»
  the lessons of today that are over are folded in the panel of the day, while something is on or still ahead (from two on: one alone stays in its
  place). A student has the same row under his «Расписание»: his own past lessons, the last one first.
- **Long lists — one rule** (round 9, a school that is a year old: a hundred numbers in a topic, forty done homeworks, 23 topics). **What is now comes first.** What is over, or of another kind, stands behind a
  `DisclosureRow` with its number — «Прошедшие занятия (177)», «Уже заданы (7)», «Уже засчитаны (5)». The **rest of the same list** is «Показать ещё»: on a page that is a list, portions of 30 (a button under the
  rows); in a block that shows its first rows, «Показать ещё 13» with the number, which unfolds them in place (`ShowMoreRow`) — the same row in «Мои прошедшие занятия», ten at a time: two looks of one word in one column were asked about. From six topics, or a list of people, on there is a search; a menu of a field has one from nine
  options on (`Select.search`). A list without an end is a FlashList. Where numbers are picked (`LessonNumberPicker`, «Выдать») the topic has a row of tools under it (`TopicTools`): the level, when there is more than
  one, and «№» — from two digits on the numbers that hold them, in another topic too; of a topic without levels the field has the whole row, «Номер задачи» with a magnifier. What is picked is **named** over the buttons, «132 ✕  133 ✕» (`PickedNumbers`), all of it
  in sight: the chips wrap, and from the third line on they scroll under two (in a window lower than 700 pt from the second, under one: the foot left a single card in sight, round 10), with the edge of the next to be seen; and what is known of a number for this student stands over its statement,
  not under it. **A topic with nothing left to give says so**, «Свободных номеров в теме нет», over «Уже заданы (6)», open at first: two closed folds alone read as an empty topic. A sheet opens on the topic the student
  works on, and when nothing of it is free on the next one of the book that has something (`openingTopicId`, round 10).
- **Tablet:** two panels side by side — the list card on the left (the selected row has the fill `rowSelected`), the
  detail card on the right, both stretched to the dock (`flex: 1`). Use `theme.tablet`. The overview of the teacher is not built so — next.
  The panel that previews a page has its way in at the top, right under the name («Перейти к занятию», one word for the page of a lesson in the whole app, 102 · 1.11; «Открыть»), and under it the thing
  itself — the class of a lesson, the numbers of a draft: at the foot of the panel the button stood half a screen away from the row, over
  an empty card. **A press on the row that is selected already opens its page.**
- **An iPad on its side** (from 1000 pt, §3) is wide and low: a list of short rows goes there **in pairs inside one card**, line by line,
  with one hairline under both — the rest of the day, «Требует внимания» and «Ученики» of the overview, the students a lesson is made for —,
  or the chip stood a metre away from its name. It is one card still: two blocks of different length never stand side by side (§1.7). What would take a row
  of its own over the content — a field with its button, the links beside a search — shares one there.
- **A form on a tablet** («Новое занятие», «Новое ДЗ») is two panels, who and when on the left, the tasks on the right. The two kinds of a
  lesson have the same panels: the switch between them changes only what is different. The button stands right under the last field
  (`footerAt="content"`) — not where a grid of numbers changes its height with every topic: there it is pinned to the edge.
- **«Обзор» of the teacher** (`teacher.home`; owner 23 – 24.12.2026, docs/spec/99-sync-contract.md §7.2): **one feed** of three full-width
  cards on a phone and on a tablet, the page scrolls. The nearest lesson with its one button, «Перейти к занятию» (the student's word for the
  same page; the page itself has the other «Доска»); before it begins — «сегодня, 16:40 · Даша Белова» (round 10), while it is on — «Идёт до 17:20 · 3 ученика», and a second lesson that is on beside it is a
  row «Идёт  Открытое занятие · …». Under a hairline of the same card what comes after it: one lesson is a line «Дальше: Даша Белова · 17:40–18:25», several of today are «Дальше сегодня» with up to four
  rows «17:40–18:25  Даша Белова» (till when, or the breaks have to be counted in the head) and «Ещё сегодня: 1», which opens the schedule;
  his open lesson of today nobody has signed up for is among them, «пока никто не записался», and one that begins before the lesson of the card is called «Ещё сегодня: …», not «Дальше» (round 10). Then «Требует внимания»: «На проверку» in its title stays pressed while he goes from one student
  to the next, and a press on a row with that chip opens the homework that waits, unfolded, or the top of the page, where the way to the lesson stands, when all that waits is of a lesson. Then «Ученики» — on a tablet two columns **inside** the card —
  eight at first, «Показать ещё 1» unfolds them in place, «Список учеников» leads to the section. On an iPad on its side «Требует внимания» goes in
  pairs as well. «Занятие сегодня в 17:40» under a
  student is only the teacher's own lesson.

  CORRECTION (test people, round 4): a lone lesson of today beyond the four is the fifth row; «Ещё сегодня: N» begins with two, and opens
  today in the schedule, not the day that was picked there last.

  CORRECTION (test people, round 8), **a teacher who has nobody yet**: the students come first — «Здесь будут ваши ученики» with the main button of the page,
  «Найти или добавить ученика» — and under them «Ближайших занятий нет» with «Составить занятие», `outline` (`InviteCard`: the glyph and the line of the lesson's
  card, one button). «Всё проверено» is not said to who has had nothing to check yet: it read as praise for no work (`attentionShown`).
- **«Занятие» of a student before it begins**: one card, pressed as a whole — «Следующее занятие» / «Сегодня, 16:40» (two lines on a phone, always), and the line
  «В 16:35 здесь сами откроются задачи и видеозвонок» («задачи»: beside a call «номера» are of telephones). Nothing of it is rewritten while it is read: the
  topics with their theory stand there from the first frame. The whiteboard is not promised in the line: it opens earlier, and once it is open — its button is over
  the card then — the line begins with «Доска уже открыта.». Last in the card, under a hairline, his own lesson after this one, «Потом: …», or, of one that goes at the same hour, «В это же время: …»: after a sign-up for
  an earlier one the first was gone from the tab, and he thought it cancelled. **The lesson that is over** has a card of its own on this page while its whiteboard
  is open, an hour after the end: its name, «Прошло, 19:00–19:45», and «Доска · до 20:45», `outline` — in the header that button stood nameless over the lesson of
  tomorrow. A request nobody has answered says so when the time is out («Занятие закончилось» / «Учитель не ответил на просьбу») and spins no more.
  CORRECTION (test people, round 10): the line about the entry stands plainly for a newcomer and in the last half an hour, else it is a hint; the topics are all named or none; of a lesson finished before its time the card says
  «Учитель завершил занятие раньше».
- **Two of his lessons at one hour: he chooses** (owner 02.01.2027, 102 · 4.14; the server opened the one that began first and marked him present there). In place of the lesson stands one card, «Какое занятие открыть?», a
  row for each — its name, «Идёт до 17:40 · Анна Петрова» —, without «Доска» and «Видеозвонок» in the header, and he is present nowhere until he presses one. **Over an open lesson every other open one of his is a row**, first
  under the header, on a tablet over both panels: «Идёт до 17:40 · …», «Начнётся в 16:40 · …», in its last twenty minutes «Можно досдать до 18:00 · …»; a press opens it in the place of this one, which is a row then. A page that
  stands in front of him never turns into the question, and the next lesson does not take it while the camera, the crop or «Решение № …» is in his hands. While the answer is on its way the page loads; without one the former lesson
  stands again with «Не удалось открыть занятие». «Перейти к занятию» — in the window of a lesson, on the card of «Обзор» and «Расписание» — opens that very lesson.
- **«Обзор» of a student**: above everything stand the lessons he has asked to be let into, while the teacher has not answered; then the next lesson. Such a request has
  one look on «Обзор» and over a lesson of his own on «Занятие», before it and while it is on (`ScheduleRequests`, round 8): the state in green, the name of the lesson, no
  time — «16:05–17:35» right over «16:40» of his own was read as one lesson. Who has a mark and no homework yet has the empty place of «дз» here, with «Записаться на
  занятие» while nothing is ahead.
- **«Расписание»** (student, teacher, developer — the site's redesign of 02.12.2026, references
  Calendly/Cal.com, Preply/italki, ClassPass/Mindbody): for a student «Следующее занятие» with a countdown and
  «Ближайший дедлайн» on top; then ONE card of two parts — the month (days with events filled, the chosen
  day dark, today ringed, every week whole — «The month» below) and under it the chosen day's lessons and
  deadlines inline (no day sheet: on a phone it covered the grid); then **one card** of what is ahead in order of time
  (owner 23.12.2026: no headings of days, no counts) — **the day, the hour and the end on the left** («Сегодня», «16:50», «до 18:20»; the day once, at its first row in the part, while every row goes on being
  spoken with it, 102 · 6.1, 3.3),
  then the title on the whole width and one caption; on the right only the figure of the seats, «3/10» — of a student's own lesson none (round 9): he is on its list. Own and others' lessons
  are two titled parts of that card, «Мои занятия» and «Можно записаться» (a teacher: «Можно вести»), only when both are there; the
  developer has one list. **Among a pupil's own lessons stand the homeworks he still has to do**, by their hour, «до 23:59» (owner 02.01.2027, 102 · 4.11) — due yet, not done, not «сдано, ждёт проверки» —: where the part has a title it is then «Мои занятия и
  ДЗ», without a lesson «Сроки ДЗ»; while «Можно записаться» stands above the month of a phone they have a card of their own under it. **The list leaves nothing out** for the picked day, for no role and on no device (owner 02.01.2027,
  102 · 1.9): a press on a day changes its panel and nothing else on the page. One muted row, «Вт, 29 дек. — под календарём», had stood for its lessons, and they were taken for cancelled.
  A green word in the list is only of his own lessons and of the request he waits on. The name of a lesson leaves out its time («Математика»), and for the staff it is the student's name. The
  state is a word on a line of its own over the caption, never a badge that takes the width of the title («Идёт сейчас», under it «Ведёт Анна
  Петрова»; «Мест нет»; «Вы ведёте» in the panel of a day that has others' lessons too, and at the only lesson of a day — of several own ones the line under the date says it —, of one that is on «Идёт сейчас · вы ведёте»,
  102 · 4.4; «Ты в списке» wherever no title says so); of the numbers of his own lesson ahead
  a teacher reads here what «Занятия» say of them: «номеров пока нет», «ИИ подбирает…», in red «ИИ не подобрал номера» (`useOwnNumbers`, round 10); a past lesson is
  muted, and «Прошло» is only spoken. The rows of the three roles look the same. A lesson row opens a sheet: a student's with the one thing
  he can do (sign up, ask to join, cancel — grey with its reason once an open lesson has begun; a lesson the teacher has set has no such button), the staff's own lesson with «Перейти к занятию» and the
  one lesson menu, somebody else's with its facts and one button, «Вести занятие» / «Вести тоже». **A lesson is made here in one place alone** (owner 02.01.2027, 102 · 4.3; on 24.12.2026 he had taken it out of this page
  altogether): under a day, today or later, that has no lesson at all stands «Составить», `outline`, and «Новое занятие» opens with that day and no hour. Everything else of it is in «Занятия».
  There is no «Календарь | Занятия» switch.
  **The month** (owner 02.01.2027, 102 · 4.9, 9.7, 1.13, 4.10). *Every week is whole*: a day of a neighbour month has no fill and no weight, its marks keep their ink — a pupil's day that is over has muted ones, so «another month» and
  «over» never look alike. A tap picks it and turns no month: the finger hits what it aimed at. ‹ and › of the day, «Ближайшее — …» and links turn the month only to a day that is not drawn. *Beside the dot stands how many lessons
  there are*, from two on: at the solid one how many are his own; the staff at the ring — of a day without an own one — all of them; a pupil's ring has no figure. One is the bare dot. *What the marks mean* is one line under the last week, a hint: «● твоё
  занятие ○ открытое ◆ срок ДЗ», «● вы ведёте ○ другие», each word only where the schedule has such a thing; the developer has one kind of mark and no line. *A pupil's phone begins the month of today with this week* and has four
  weeks at least: the cards on top had put it under the dock. ‹ brings the beginning of the month first («Показать начало месяца»), then turns; a picked day that lies there unfolds it, «Сегодня», a second press on the dock and
  the section opened anew fold it. A tablet and the staff have the whole month.
  A tablet puts the month on the left and the lists on the right, in two equal panels for every role. **A day that is pressed is seen
  whole there too** (`useDayPanelReveal({ inPanel })`, round 6): on an iPad on its side the month leaves the day two rows and a half, so the
  left panel moves by the smallest distance that shows its end, at most until its head stands at the top. In sight already — nothing moves.
  CORRECTION (test people, round 4), for every role unless it says otherwise:
  **today is always read «идёт → впереди → закончилось»**, in the panel of the day and in «Занятия» (`todayOrder`; there what is over goes behind the fold, but for the lesson whose whiteboard is still open, 102 · 4.5); two and more
  finished ones are folded, and the fold stands last. A **student's past is pale**: a day that is over has no fill, its figure and its marks are muted —
  as bright as the days ahead, lessons he had not signed up for looked missed; the red diamond of a homework still to be done stays
  red. The diamond of a **done** homework is grey, never yellow (§2: yellow is a number's status). The panel of a day stands under the month **while that day
  is drawn there** (102 · 4.9; under «Декабрь 2027» hung the 28th of 2026). An **empty day** leads on, not back to today: «Ближайшее — 1 января →», or «← Ближайшее — сегодня»
  when nothing is later (`jumpDay`); beside «Составить» of the staff it is quiet words without an arrow. A **homework** is one row in the list and in its day: «до 23:59» where a lesson has its hour, its name, its state where there is one to
  say, «0/3».
  CORRECTION (test people, round 6), a **student's** page: **today begins with his own lessons**, on and ahead, and only then come those of
  others (`studentDay`); the staff keep the rule above. What is over of his own stands under the homeworks of the day, in sight and muted; only that of others is folded, «Другие прошедшие
  занятия (2)» (round 10: four people looked for their lesson of an hour ago). A lesson finished before its time has no end in its window: «Сегодня в 16:05», «Твоё занятие · закончилось раньше». While «Можно записаться» is not at the top, an outlined button over the month
  leads to it, «Можно записаться · 9» with a calendar, a chevron down and the number of rows that stand there; a tablet has it under the next lesson, and only when the list begins past
  the edge of its panel (`signUpInSight`). The day of a homework is red in the month while something in it is the student's to do: not when all of it is with the teacher — then its diamond is `calSentMark`, also in a
  day that is over (100 R5); with nothing left in it but a mistake in a statement it is the calm grey one. A finished lesson has the glyph of
  a file where the seats of a coming one stand, while the PDF of its board is kept. **The window of a lesson has one line per state** that says where it takes place
  (round 8): his own — «Вход — во вкладке «Занятие», с 16:35», one he can sign up for — «Пройдёт в приложении, во вкладке «Занятие»», one that is on and he can ask to be let
  into — «Пустят — откроется во вкладке «Занятие»»; beside another lesson of his at that hour the warning names that one and says that he will choose, «Какое открыть, выберешь во вкладке «Занятие»», over that very tab «… здесь», while one of
  the two is a request «Если пустят, выберешь, какое открыть» (102 · 4.14); the line of the entry stays, with the lesson's own five minutes. A homework the teacher has named shows its topics small and
  grey under the name. One who has never had a homework has no card about it here. On a phone **the month stands still while day after day is
  pressed** (`useDayRoom`): the page keeps the room of the highest month and day it has shown, and moves again only when the name of the day is out of sight; the arrows of the
  month stay under the finger as well (round 10: the third press opened a lesson). «Сегодня» and leaving the page end that.
  CORRECTION (test people, round 9), every role: **a pressed day moves a phone's page only as far as its head and its first row need** (`DAY_HEAD_SHOWN`), never until the whole of it is seen: a day of five lessons pushed the month away, and a
  quick second press fell on a lesson. In the panel of a tablet the day is still shown whole (round 6). The head of the day has ‹ and › at its right edge: the day before and after; the panel stays under the finger, whatever becomes of the month over it (`hold`, 102 · 4.10). The app knows the lessons of 45 days and 150
  that have begun: a day before that, and the end of the past lessons, say so — «Занятия здесь видны с 13 ноября» (`scheduleReach`, `m.common.schedule.reach`), one sentence for every role — in place of «В этот день ничего нет».
  **A day of a student that is over** (`studentDay`) has his own lessons first, then his homeworks, and those of others behind one row at its end, «Другие занятия (7)» (`DayFold`) — one alone is a row —; in the month such a day has a mark only for his own
  lesson, no ring for others. Today and the days ahead keep them in sight: there he can sign up. A past lesson of his is called with its topic. **A teacher's** months before that day have his own lessons of «Занятия», drawn as every lesson of a day, the hour on the
  left, and under them «Показаны только ваши занятия». In «Можно вести» the lessons nobody leads come first, «Нужен ведущий»; a teacher without lessons of his own has one list, and it is titled «Можно вести» as soon as its order is not that of time.
- **A topic of the bank on a tablet** (staff: the right half of «Темы», and the page of the topic): a tile **chooses** its number, and the statement with
  the answer stands beside the tiles — on the page of the topic in the wide half, in «Темы» under them (`NumberReading`). The first number is
  chosen by itself, or the one whose page he has come from; a press on the lit tile, or on the name of the number, opens its page. A phone has no room for it: there a tile opens the page.
- **«Сводка» of a student** (teacher and developer; test people, round 7): what a parent asks on the phone comes first. Over it, first on the page and on this tab alone, one line about the
  AI and the parent's answer (owner 27.12.2026, 100 §6.1): muted, without a card, when he has answered; a card with the line and one `outline` button, «Отправить ссылку» or «Напомнить», until then. «Выключить нейросеть» and
  «Отменить ответ родителя» are two rows of the «⋯» of the header, always there, grey with their reason. After the AI's summary — «Дисциплина»
  (homeworks, attendance, the call), «Последние темы» with the last lessons (red there and on «Занятия» is «посещаемость не отмечена» alone, never the date beside it), «Ошибки и слабые места» with the unsolved numbers by name, «Уровень и темп», the
  note about him. On a tablet «Дисциплина» and «Ошибки и слабые места» are the tops of the two columns. A homework, a lesson and a call in it open; one nothing was sent for
  has no red of its own («не начато · решено 0 из 2»). Of somebody nobody has worked with yet — since when
  he is at the school and his first lesson.
- **The numbers of a topic from «Мой прогресс»** (a sheet over the overview): under the title «Засчитано 5 из 8», what the fraction of the row means; the unmarked
  numbers that nobody has given are the last group, «Сейчас не заданы» — in «Не отмечено» they looked like a debt —, and those left in the list are then «Заданы · 2»: they are
  just what he was given. For the staff, and while the homeworks have not been read, the group is «Не отмечено». «Назад» from a number finds the
  sheet again, «обзор» in the dock the bare overview (`useSectionOpened`).
- **The homeworks of a pupil: what is overdue comes first** (owner 02.01.2027, 102 · 1.8; they stood last, and a red line had to lead down to them). «дз»: the overdue ones that are his to do, the freshest on top, then the nearest deadline ahead, then
  without a deadline, last what waits for the teacher. «Обзор» has four of them, at most two overdue while something else of his is ahead, so the nearest deadline is always there; after them at most two with a photo nobody has
  handed in, then — while one of the overdue is not among them — «Просрочено: 3» in red, a row of its own that opens «дз» at its top and lights them for a moment, and «Все ДЗ» (round 10).
- **The bell** opens with what has come today, read or not, then the unread of the days before, then the rest (`bellOrder`, round 10); while it is open nothing changes its place.
- **«Теория» on a tablet**: one press on a topic, and its file is there — the right panel is the file (`FilePane`) under the topic's name and
  two outlined buttons, the full screen and download or share. Only the selected one is downloaded.
- **The page of a number** of a student (`student.number`): the last of its rows leads to the theory of its topic. **A number without a statement says so in its very place** (owner 02.01.2027, 102 · 1.7), here, in a homework and on a lesson: «Условия
  пока нет, спроси учителя» while it is his to solve and somebody hears him, else «Условия пока нет»; where the topic has its tasks PDF the row «Условие — в PDF заданий темы» stands there. A tablet has two panels — the
  statement, what was said of it and the note on the left (3), the ways from it on the right (2); without any the left one alone.
- **«ЕГЭ · ОГЭ»**: the titles have no line under them, on both pages they stand where every title does. What the frame means stands **over** the table
  («Профильный уровень · Порог: 5 первичных → 27 тестовых, в рамке»), which has as many columns as its own width takes; the arrows of a column stand one
  under another.
- **A homework draft** (`planner.draftNew`, `planner.draftBoard`; owner 23.12.2026: «из частей занятия») is built like a lesson: the
  form of «Новое занятие» (who — when — tasks by the AI or by hand on the number grid), then a page with the state in the
  subtitle («Черновик · ученик его не видит»), **one** main button («Выдать ДЗ»), the deadline as an `outline` button that opens a sheet («Срок:
  24 дек., 20:00», red when it has passed), the rest under «⋯». The set is number tiles and one card of the picked number; under them
  «Добавить номер» and «Изменить с ИИ». After the issue a notice offers «Отменить» for 20 s. A number that already counts as done is
  disabled in every picker of a homework, with its reason, and folded after the ones that can be picked («Уже засчитаны (5)»). An
  unissued draft is a row at the student: «Черновик, ученик его не видит». **The same homework for several** (owner 02.01.2027, 102 · 2.1): one tap in the chooser is one student, and under his name stands «Ещё ученику», `outline`,
  which opens «Кому ДЗ», a sheet of ticks with a search. From two on they are check rows, as after a lesson; the deadline, the minutes and the wish are one for all, the AI picks a set for each. Picked by hand, a number says on its card
  whom it does not fit — «Вера не получит: уже засчитан», «Уже в ДЗ: Кирилл» —, and he loses only that number; counted for all, it is locked. In the list such a draft is called by its students, «Вера, Кирилл, Саша и ещё 2». «Такое же ещё
  ученику» in the «⋯» of a draft of one is for later: a new form with its wish and its deadline. «Минут в день» opens with 30, or with what he has set last (10.6). The date sheet of every homework form begins with «Как в
  прошлый раз: ср, 30 дек., 20:00», and a form without a deadline has the button «Поставить срок», which opens it. **The main button of a form is never grey without a word**: it names the
  step that is missing and leads to it — «Выбрать ученика» (after a lesson «Отметьте учеников галочкой»), «Поставить срок» («Поставить время» of a lesson), «Выбрать номера», which brings the topic into sight and says over itself how it is
  done, «Отметьте номера галочкой», in a grey notice: red was a telling-off for the very press it had asked for —, in a new lesson, in «Новое ДЗ», in «Выдать», in every «Добавить номер» and in «Рассылка» alike (rounds 8 and 10); where not one number of the topic can be given it is «Выбрать другую тему». A field says in its name what it is for when that is not plain: «Скорость решения, для подбора ИИ».
- **Status next to a number** is `NumberStatusMark` (`@/components/numbers`): a coloured dot for a solved
  number, the word only for «не решено», nothing for an unmarked one. On the student's card of ONE number the dot has its word beside
  it («решено», «с ошибками»): nothing else on the card says it. In the teacher's review of a homework the status is the lit mark, in
  words; a word of the AI beside a number is always said by its name («ИИ: Ошибка»), or it is read as the teacher's own.
- **A homework of a student** (`student.homework`; test people, 26.12.2026). One button, pinned under the page: «Сдать фото» → «Сдать на
  проверку · 2 фото» → «Проверяется…» with «Можно уйти: результат придёт в уведомления» — on a tablet in the footer of the panel. It is
  true: the check is followed from any page (`HomeworkCheckFollower`), and the bell rings with the result. A homework that is done calls
  to nothing: no pinned button; nor does one whose every open number waits for the teacher — «Сдать другое фото» is `outline` there, and no deadline stands by it: «сдано, ждёт проверки». **Before the first check the button asks** (the
  recipe after this one). **Without the AI** (owner 26.12.2026, 100 §5.6) a photo is handed in the moment it is up — so it waits on the phone for «Сдать на проверку» (round 9): before the hand-in the card of the photos begins with «Решение проверит учитель» and says why there is no quick check when it is this pupil's
  answer; once a photo is with him the line is not there, «Сдано, ждёт проверки» and «Сдано сегодня, 16:42» say it (owner 02.01.2027, 102 · 10.8). The button is `outline` «Добавить фото», and the main one, mint, while only a part of a large homework is
  sent; the words of the AI are not said, and «Учитель проверил ДЗ» comes to the bell. One who has never handed in
  anything reads on the card of the number what to do, «Реши в тетради и сфотографируй»; later it is a hint, and with a photo on the page it is not said at all. **Who sets the marks**, «Отметки ставит автопроверка…», is said to him alone as well, here
  and on the page of a number, while something is still to be handed in there; after his first hand-in it does not come back (102 · 9.12). His question is a row,
  «Спросить учителя», until it is pressed — here and on the page of the number: an empty box under an equation was taken for the place of the answer. **It goes to the teacher when it is finished**: he has left the field or the page, or the app, or has not
  touched a key for a minute — at every short pause the teacher had a piece of it. Until then it lies on the phone, and «Учитель увидит, когда допишешь» stands under it (102 · 5.7). A number that waits for the
  teacher has the outlined tile it has on a lesson, and the small one stands before «1 у учителя» (`WaitingGlyph`). After «Готово» of a photo the page goes to the photos, where the new one is. The photos are
  «Фото ко всему ДЗ»: their card stands under the card of one number and was taken for its own. What a check has taken has no ✕ and
  is folded under «Сданные фото · 6». The end of a check is one line over the numbers — it comes together with the new marks, not before them
  (`isSettling`), names every number that is still not solved («Верно: 204 · Ещё сдать: 207, 211»; of a long homework only the one that was open,
  «На фото не нашли: 207»; «Перерешать» — also what the teacher has marked «не решено» after the check), says the same as the bell
  (`checkSummary`) and stands until its ✕ — in a homework that is done only on the visit it was done, or when he has come for it from the bell: at the next one the page began with «Верно: 120», the
  last of three numbers, and «Все номера решены» is the result (round 8) — and the verdict of a
  number stands on its card (`OutcomeLine`: the glyph and the colour of its tile), kept on the device when the next check speaks of others:
  «Автопроверка: на фото не нашли» of the last photos («Ещё не сдан» of a number that is simply left, when the others were sent), and under it what was said before, by its name — «Прошлая проверка:
  перерешай». A row of the bell that has named its numbers goes on naming them after the next check (`check-record`). «Не нашли» is
  said only of a number the photos could have held: never of a solved one, never of one the teacher has added since. The page of
  the number says all this in the same words. **«Проверит учитель» is over when he has marked the number after the check** — also when his mark
  is «не решено» and the device had never seen another one (Илья, round 6): the red word then means «do it again». A number whose statement is
  broken is not in «Перерешать», here and in the bell: «Ошибка в условии: 220» — nor in «Ещё сдать», when the photos had nothing about it (round 9).
- **The pupil allows the AI** (`AiConsentSheet`, owner 27.12.2026 and 01.01.2027; 100 §5, 101 §7) — one sheet. **He is asked at once when he comes in**, over any page of his (`AiConsentEntry`): there
  it has no ✕ and no handle and closes only by an answer; when the answer could not be recorded both appear — it must not lock him
  out. Not over a whiteboard, a call or a file: when he has left them. Who has not answered there is asked at the press that would first give the AI a solution: over the homework, inside the window of
  a lesson's photos, over the whiteboard with its frame. Title, three
  paragraphs of the law, the link to the full text (opened over it, closed back to it), and pinned under them two equal buttons. At a hand-in it closes by ✕, a tap beside it, a drag, back: he has not
  answered, nothing is sent, he is asked at the next
  press. The first 400 ms take no press. After an answer what he began goes on by itself. A running call goes on under it.
- **The rules a teacher accepts** (`auth.terms`, once) — instead of the whole app, in the look of the sign-in: the mark, «Прежде чем начать», one card with four points, a check row that is off, «Продолжить», «Выйти». No dock. **Documents** (`legal.index`,
  `legal.document`) — a list of four with their versions, the operator, and a text of at most 720 under a header that stands («‹ Назад» and «Разделы» always in sight, round 9); from the sign-in, the rules and «Документы» of the profile. The phrase on recommendations is Russian in English too.
- **«Согласия родителей»** (`teacher.consents`; owner 27.12.2026, 100 §6.4) — a list like «Звонки»: first those it is time to write to; a row opens the panel with the message, whole, and its button — of a parent who has answered behind a fold. Inside a state the longest wait and the newest answer come first; «Без нейросети» is a filter. The way in is one row under the search of «Ученики»,
  «Согласия родителей», under it «Ответили 5 из 9, всего учеников 15» (a bare «5/9» at the edge was of nobody knew what, round 10), gone when all have. **The window of a new pupil** has two messages that never merge: the login and the password for him, the link for the parent; the parent's button is pinned.
- **A password the app proposes** is «beho6245» — two syllables and four digits, no capital, no dash, no name —, for a pupil and a teacher, for a new account and for «Сменить пароль» (owner 02.01.2027, 102 · 8.1). It is drawn once and does
  not change while the name is typed; «Другой пароль» draws another.
- **A mark is taken off by a second press on it** — in every place where a teacher marks, one line beside the buttons says so for 8 s, «Отметка снята
  · Вернуть» (`ClearedMark`, `@/components/cleared-mark`): over them where they stand on the bottom edge of a sheet or a panel, under them on a
  page, so the buttons do not leave the finger. **The marks are words everywhere**, also in the rows of a homework: a turned-back arrow was read as
  «cancel».
- **A photo can carry the buttons of its page** (round 9): the viewer that a page opens over itself takes a `footer` — the marks of the number whose solution it is —, under the picture on the card's colour, gone while it is zoomed
  without giving up its room. Its height is taken from the picture, never laid over it.
- **One number is judged in one window** (test people, 26.12.2026), of a homework and of a lesson alike — «Решение и ответ»: the student's
  question, one card of the statement **with its answer**, the photos large enough to be read (`PhotoGrid size="reading"`), then what the AI made
  of them; under it the foot (`MarkFooter`, `@/components/mark-footer`), from top to bottom: an error, one muted line while «с ошибками» is lit
  («Засчитан: решён не с первого раза или с недочётами. Чтобы переделать — «не решено»»: a consequence, not a hint), the marks, and one neutral
  button, «Дальше: № 305» to the next number that waits, or «Готово». **No room is kept for a line that is not said**: the foot stands on the
  bottom edge and grows upwards, so the marks and the button do not move. A lesson's window names the student: «№ 010206 · Полина Морозова».
  On a wide screen the window has its full height from the start (`BottomSheet`: a `footer` with a `scrollKey`): it stands in the middle, and as
  high as its content it moved «Дальше» with every number. **On an iPad on its side it is wide** (round 6): the statement with its answer and the
  words of the AI on the left, the photos on the right, whole pages two in a row, and in the foot the marks and «Дальше» in one line; what is
  said over them goes across both. In 520 the notebook was cut at the marks and two thirds of the screen were dark. While a video call runs
  the microphone stands beside the title of a lesson's number: the sheet covers the window of the call.
- **«Проверка ДЗ»** of a teacher: the numbers that wait for a mark or have none are rows with their three marks, the others are tiles under
  them. The line of a number ends with a chevron: a bare «302» over three buttons did not look like something to press. The student's
  question is on the card of the homework, not only inside the number, and stays when the number is marked: **nothing that stands over
  the marks goes out with a mark**, or the next number comes under the finger. The figures by the dots add up to the homework: with yellow
  ones among the solved «3/5» has no dot, and the green ones are a figure of their own. «Скрыть диагностику на время занятия» is a row
  of the «⋯», not an eye in the header.
- **What cannot be pressed answers a press** when the reason is not on the screen: a pale number of «Изменить с ИИ» says under the tiles that the
  student has worked on it, the grey «Изменить с ИИ» of somebody else's homework says who may.
- **The sheet of a student on the lesson** has one height from its first frame, the greatest a sheet may have (`useSteadyBody`), for every
  student and number: the ✕, the tiles and the marks stand where the finger knows them. **Attendance is picked from a sheet of four words** («был»,
  «опоздал», «не был», «по уважительной»), not gone round press by press: on the way to «не был» a green «был» was saved. The four marks speak in the
  gender of the student («решила», «не успела») and are never switched off while one is being saved: the last press waits and goes, here, in a homework and in «Занятия» of the card (101 §10.1).
  A photo opened from a sheet opens **over** it (`FileViewerModal`), never as a page: a page takes the focus and closes the sheet.
- **«ДЗ» and «Выдать» of a student's card**: the tab is named by what it holds; the one homework that waits for the teacher has the chip of the
  overview («на проверку · 1 номер») in the row of its figures, and a lesson that waits is the first row. «Выдать» begins with the numbers that can be
  issued, those already counted and several drafts are folded; under a number stands where the student has it already, a remark that locks nothing: «На занятии сегодня,
  ещё без отметки», «На занятии завтра, 19:00», «Уже в ДЗ до 29 дек.» — the same line in every sheet «Добавить номер»; its answer — «ДЗ выдано: 3 номера, до пн, 28 декабря, 20:00» — stands over the button.
- **The class on the lesson board** (`planner.lessonBoard`; owner 22.12.2026, after Formative and Socrative;
  95-sync-lessons §2.4). The day and the time are in the subtitle of the header («завтра, 16:00–17:00»), so before the lesson
  there is no line above the class but one, the days before: «Доска и видеозвонок с 15:30 · номера у учеников с 15:55» (three teachers, round 8: the buttons were not there, and
  nobody could say whether they would come nor when a student sees his numbers). Muted, facts and no hint; on the day itself the grey buttons say the first half, and it goes. While it runs — one phrase and its bar: «осталось 67 из 90 мин» + `ProgressBar`, one figure on
  the right. Then a row per student of **four lines** — a deliberate exception to §1 rule 2, both extra lines are the
  owner's: the avatar (a mint dot = in class, muted initials = not here yet) with the name; the student's **own** topic
  («Логарифмы и ещё 1» — the topic is cut, «и ещё N» never); the scale — one equal segment 8 high per number in its status
  colour, an outlined one waits for the teacher, a wider gap before the extra part; and **one signal, only when the
  teacher is needed** («12 мин без сдач», «2 сдачи ждут отметки», «номеров пока нет»). On the right one figure, «✓ 3/7».
  Nothing to do — no fourth line: «на проверке» and «всё отмечено» are spoken, not drawn. **Before the lesson** there is neither scale nor figure: «Логарифмы · 7 номеров» under a name, and «номеров пока нет» in ink under who has
  none — on every lesson that is not over, not on today's alone as in the lists. The figure counts what counts as done, green and yellow, **while the lesson runs and after it alike** (owner 02.01.2027, 102 · 3.2: «7/9» of the marked ones read as solved,
  and became «4/9» a minute later), and has a check before it — only over a figure above zero: «✓ 0/2» read as done; over the class «засчитано 12 из 27», which gives its place to «ждут отметки: 2» while anything waits. What is left to mark is said by the signal and the outlined segments. No legend. The extra numbers of a student stand under one small word, «дополнительные»: apart by a gap
  alone they were taken for a mistake of the app. The order is **one for the whole lesson, by name** (round 5 of the test people; it was «к кому
  подойти»: the rows changed places since the teacher had last looked, and he opened somebody else); who needs him is said by the signal of a
  row. Who is let in while the class is under the eye stands last until the sheet of a student is opened or the page is left, and his request keeps
  its row with «На занятии» as long: nothing comes up under the finger. On a tablet the requests are the top of the class panel, not a card over both,
  and the student's panel does not turn to the newcomer by itself. «На фото приписка для проверяющего» is one red notice with one wording on a lesson, in the
  window of a number and on the card of a homework (it replaces the grey frame of 04 §S4). One action of
  the moment, never two: «Задания (PDF)» before the lesson → «Завершить занятие» → «Выдать ДЗ по итогам»; on a phone under the
  class, on a tablet in the header row. The homework made from this lesson is a row over that button — «ДЗ выдано: Полина, Артём, до ср»,
  «Черновик ДЗ, ученики его не видят» — and the button is then «Выдать ещё ДЗ». A lesson of one student has no class: his numbers stand on the page.
- **«Доска» · «Видеозвонок»** in the header of a lesson (`useLessonHeaderActions`, the same row for the student's
  «Занятие» and the lesson board; 96 R2, R3): «Доска» takes its own width and keeps the accent where it has one, the call
  button takes the rest and is always `outline` with the icon `video` — «Видеозвонок с 17:25» (disabled) before it opens, as is «Доска с
  17:10»; while it is open «Видеозвонок · Артём» — the first name of the only one inside, for a student «Видеозвонок · Анна +1», the teacher and how many besides: a figure did not tell him that she
  waits (a tablet keeps the room for it from the start) —, else people and their number, muted (never a figure in a circle: that is of unread things), a mint dot + «В звонке» for the one who is in it, nothing
  when there is no call today. Its words come with the answer who is inside, not before it: they jumped. With a large OS font they stand one under the other; one alone fills the row. On a tablet
  the lesson board keeps them in the header from 1000 pt on, and from 1180 the action of the moment beside them (under it — under the class,
  as on a phone); a narrower one gives them a row under the header, or a long title is left a word of width.
- **A homework of a student opens at its top.** Bringing it to its statement at once was tried on a small phone in round 5 and taken back: the way back and
  the name of the homework were gone. Only the row about a result in the bell opens it on the number. While a check runs its photos stand in two groups —
  «Ещё не сдано» first, then «Сдано в 17:52» and right under it the fold «Сдано раньше (2)».
- **What has come of a homework stands in one place, at the top of its page** (round 10), one voice at a time: the last check, or «Учитель проверил решение · Перерешать: 211» once he has looked — that one without a ✕, until
  the next hand-in, and also for one who comes from the bell for a check he has looked past (`checkComesFirst`). Photos handed in since are answered by neither: no strip, «Прошлая проверка: …» on the card. Of old marks there are two sentences, whoever checks: «Отметки — с прошлых работ» while nothing lies there,
  «Отметки прежние» over photos that wait. An old red is not shown (§1a), so they stand only where a green or a yellow one is from before, or a red somebody has judged elsewhere since the homework was given. Every ✕ of a photo asks, one on the phone alone too.
- **«Занятие» of a student** while it runs: on a phone the numbers are a grid of up to two rows (`TileGrid`, three or four in a row by the
  window alone, so a mark moves nothing), more of them one row that scrolls sideways, and one card of the
  picked number; the lock of the extra part is a tile and answers a press («2 номера откроются, когда решишь ещё 4 из 5», the last one or two by name: `lockHolds`); a tablet shows the card on the left and «План занятия» on the right, the numbers under the name of
  their topic, said once.
- **Video call** (`lessonCall.main` `/call/[lessonId]`; owner 21 – 22.12.2026, after VK Звонки; 95-sync-lesson-call §3.9). Not a
  card on the lesson page: a page of its own, and a floating window everywhere else. Colours — §2; every video is shown
  **whole**, never cropped.
  - *The check before the call:* one frame as large as the rest allows, whatever the camera sends — the picture stands in it whole, so
    neither the frame nor its buttons move; at its top «Вас пока не видно и не слышно» (a student: «Тебя …»), over its bottom one glass capsule
    (microphone · flip · camera, 52 each, under each its name and what it is now: «микрофон / включён»). **A pupil finds both off** until he has switched them on himself (owner 02.01.2027, 102 · 3.8: three were frightened by
    their own face), so the phone asks for the camera only at his press; afterwards, and for the staff always, it is as he left it — he, not the device. Under it one line «В звонке: …» — a pupil reads the other pupils
    as on the whiteboard, «Артём К.», his teachers by the whole name — and the
    main button (52), which says what one comes in with («Войти в звонок», «Войти без микрофона») and never moves when a problem appears. A problem of the camera is a card over the picture with one button; after a refused entry the
    main button itself becomes the way out («Повторить», «Перенести звонок сюда»).
  - *The stage:* one large tile, or a grid (a leader in a group starts with the grid); the own tile in the corner one to
    one, first in the strip in a group, last in the grid, always in sight. The others of a tablet stand in a column at the right while it lies
    on its side, in a row over the bar when it is held upright. For a pupil the teacher is the first of them; for 700 ms after another
    speaker has become large a press on a small tile is for who stood there before (`pressedTile`). Top left «свернуть»; top centre one message at a
    time; on the right a rail — rotate, pin, «+», «−»; at the bottom one capsule of round 52 buttons: microphone · flip ·
    camera · «⋯» · leave. The phone stays upright: a lying picture is turned with «Повернуть».
  - *The window:* a dark card, radius 24, 200 wide on a phone, 280 on a tablet up to half of the screen; its height depends on the width
    and the device, never on who is shown: 4:3, and a square on a teacher's tablet, who reads notebooks in it. On a tablet the small tiles always
    have their row, so nothing lies on the picture; «Открепить» is in its header, and «Повернуть» stands in what the picture leaves empty — one that
    fills the window has none for a pupil. Until it is moved it stands at the bottom right, on a teacher's tablet over the pages at the
    bottom left, under the class; one that lies on its side has no room under the names, and the window keeps to the inner edge of the class,
    over the ends of the scales (`firstPlace`). What is remembered is of the one who is signed in, not of the device. Dragged by its header, it goes to the nearer side on release and holds on to the nearer edge, top or
    bottom; a tap on the picture opens the page. It shows somebody **with a picture**: who speaks with the camera off is heard, his name says it.
    Buttons 44; for 400 ms after it has changed its form they take no press. It has a place, and «свёрнуто», of its own over the pages and over
    the whiteboard, and both are remembered; at first it is folded on a phone's whiteboard, on a low phone and over the page of a leader's tablet.
    Collapsed — one capsule 44 high: dot, name (a room of its own, so another speaker moves nothing), microphone, the camera if it was on,
    «развернуть».
  - *What a press has done* is said over the picture for 3 s, in the place of the message: «Вас не видно и не слышно» right after joining without the devices, «Микрофон включён»,
    «Повёрнуто только на этом экране» (round 8: the marks of the buttons left people guessing, and a turned picture was thought to be turned for everybody). A shared screen of the teacher that
    comes while another picture is pinned is offered there, «Анна показывает экран · Открыть». One to one a pupil whose microphone has not been on since he came in reads «Тебя не слышно · Включить» there, pressed as a whole, until he presses
    it or somebody else comes in; not in the window, where the white crossed microphone stands right under the picture.
  - *After the red handset* the same chip as after a closed app hangs over the page for a few seconds: «Тебя больше не видно и не слышно» over «Вернуться в звонок», on a phone at the top,
    over the header — at the bottom it lay on «Сдать фото» —, over the whiteboard between its islands. On «Занятие» of that lesson the first line alone: its button «Видеозвонок» stands right under it (round 10).
  - *Over the whiteboard* the window and its strip go under the bar of «Сдать», of a selection and under the line that goes by itself, stand above the notes over the tools, and come back
    afterwards; a statement or a picture is put beside the window, not under it (round 10, 101 R11).
  - «Назад» of a live call **minimises** it and never hangs up. The other participants are demo until the server exists:
    the check says so in one line (`m.lessonCall`), and that line goes away with the real connection.
- **Statistics** (`stats.main`, third version of the site's page, 95-sync-developer §3.6). The period is ONE `outline`
  button with a calendar icon in the header `aside` → a sheet with five rows (this week · last week · this month — the
  default · last month · «Свои даты» with two date fields); under the header one muted line «1–21 дек. · сравнение с 1–21 нояб.»; on
  an iPad held upright (under 1000 pt) the button stands in that line, so the three page titles keep one row. Three
  blocks, each one card with its title inside (on a phone too, 98 R10), whose marks stand on the right of the title (`info` —
  «Как считаем» in a sheet, `download` — the Excel file, `search`): **«Часы занятий»** — the total on the full width, group and individual hours in two halves, each
  a figure, the number of lessons and a trend row; then the teachers, a thin bar relative to the longest row and the total
  on the right; «Не засчитано» with a yellow chip only when there is something in it; **«Прогресс учеников»** — three
  `StatBox`es, the topics (eight rows, «Показать ещё»), «Требуют внимания · N»; **«Работа учителей»**; and one plain card
  «ИИ и банк». Rows open sheets. «Прогресс учеников» in full is a pushed screen, `stats.students`: a search, the students of
  one topic, or «Требуют внимания»; a row is a name, one caption and the level dots ●●○, in the list of a topic «решает», «трудно» or both; the dots are drawn from the first one on (three empty circles read as
  something that has not loaded) and never in «Требуют внимания», which is opened for the reason; it opens the student's way through
  the topics. There a topic he is stuck on says «трудно» in red, its bar is of all the numbers of the topic, and the marks and the level stand in
  words: a strip, dots and a full red bar needed a key. A tablet puts the hours and the teachers' work on the left, the progress and the rest on the right.
- **Lesson whiteboard** (`board.main`; the sheets — owner 01.01.2027, docs/spec/101-sync-contract.md §3–§6): one A4 sheet on a desk, glass
  islands over it (`<Glass variant="regular" interactive>`): top-left back / undo /
  redo (a tablet adds the title and the connection state **after** them: with the title before them they moved with every word of the other island, 101 §18), top-right the sheets and «⋯» (a tablet adds the people, «Мой лист», the eye,
  and from 900 pt on new sheet / lock / clear), bottom-left zoom (tablet), bottom-centre the tool island with the
  props island (colours, widths, shape kinds) above it, wrapping into rows on a phone. Nothing on the sheet is
  glass. The phone stays upright; a tablet turns both ways. **Tool width on a phone (94 R26, accepted by
  the owner 22.12.2026):** the tool island keeps the 44-pt height; its buttons shrink to **36 pt width** only when
  the row would not fit the window (nine 44-pt tools do not fit 375 pt); under 350 pt so do back, undo and redo, or the two islands of the top lie on each other (101 R12). This deviates from the 44 × 44 touch
  rule, as the site does (32 px); the alternative, a sideways-scrolling island, would hide tools. **A tool that is pressed says what it is**,
  small over the row for 3 s (seven people, round 8: nine glyphs had names that were only spoken): «Маркер», and where the name does not tell, what it does — «Указка: след исчезнет
  сам», «Выбрать: нажать или обвести». As the board opens a pill at the top says once «Все видят, что ты пишешь» — to a student, and to a leader who is there before the lesson,
  «Кто войдёт, увидит всё»: a consequence, no hint; without the internet it is not true and waits until there is one.
  - **The sheet.** It opens at full width from its first line; the percent button and its row in «⋯» are «Лист целиком / Во всю ширину» (grey with a reason where both are one view, on a tall phone). A
    pen put down beside the sheet moves it, a line led over the edge ends there, and nothing that is put, selected or scaled leaves it. «Отменить» is of the open
    sheet alone. Zoomed or not, the view never leaves the paper. The word is «лист», never «страница».
    What lies over the sheet for a while takes nothing of it away: past the notes at the bottom it can be scrolled, from under what stands at the top in the middle it can be pulled down, and the thing a bar is about comes out from under it
    by itself. Nothing turns or moves the sheet under a hand that writes.
  - **One to one** the sheets are `‹ 2 / 5 ›`; on the last one «+» stands in the place of «›» on a phone and an upright tablet. **With several pupils the sheets have names**: the first is shared, then
    one for each pupil; the name stands small in the corner of the paper and in the button that opens the list — number, name, the rounds of who is there now; under the list, never scrolled away,
    «Новый лист» and a leader's
    «Все ко мне» and «Все по своим листам». A phone has no arrows there. A name gives way, its « · 2» never.
  - **Notes** stand over the tools, by the finger, never over the first line of the sheet: «Здесь можно только смотреть» on another pupil's sheet, «Мой лист →», «Учитель на листе «Полина З.» →» or «К
    учителю»; two rows at most. On another's sheet the tools are grey, the hand moves it, and a tap opens a condition large — as it does with the hand and with a pen on every sheet (a finger; a stylus writes): at full width its text is 5–7 pt
    on a phone.
  - **A student follows the teacher until he has chosen a sheet or done something on one** (written, rubbed out, moved, framed, chosen a photo): then a teacher who turns sheets does not take him
    along, and the note says where he is. Who has only scrolled goes along to the next sheet. «Все ко мне» brings everybody, after the stroke that is being written. That he follows is the lit eye with
    the round of the teacher in it, taken out of the row of people (a tablet).
  - There is **no text tool** (owner 18.12.2026): the only text on the sheet is a condition card, black on white, set as on the site (14 / 28, 101 R7), put there by a leader
    («Условие на доску»: one list of the lesson's numbers, each once and with its statement, those of the pupil whose sheet is open first; a press puts it on the first free place from the top, and the
    pen stays in the hand). A picture never lands on what is drawn, and in the place of
    one that has not loaded stands a grey box with «Фото не загрузилось».
  - A student's last tool is **«Сдать»** (`send`), shown while the lesson takes solutions: he frames
    a part of the sheet with a dashed green line («Обведи решение рамкой», said while nothing is framed), and a glass island at the top **names the number before anything is sent** — «Сдать как № 010206?» —
    or says why it cannot be handed in («№ 010206 уже принят»), with «Выбрать номер»; «Сдать обведённое?» when it is not known. In the sheet of numbers
    each has its statement; the frame stays when the hand-in failed, and a turn of the sheets hides it and does not clear it; «Сдано» is said only once his last lines are at the server. Handed in, the pen is in the hand again. While the
    board is open the end of a check is said there, «№ 010213: Принято» (two that end together, together); «Мои номера» in his «⋯» has every number with its statement. The answer of the board
    («Сдано: № 010207…») and every line that goes by itself are at the top, where the question was, on a tablet too: at the bottom the window of a call lay on them (round 10). A selection rectangle
    outlines what it will take while it is drawn.
  - When the board closes its PDF is kept for seven days — the same sheets, upright, with the grid, their number and the name («PDF доски»: in the lesson sheet, under the board's «⋯», in the
    notification) — and opens on a screen of its
    own, `board.pdf`.

## 8. What is deliberately not built

- «Позвать учителя» of the student's lesson mockup: the app has no such request.
- «Разобрать ещё раз», «решено 37 из 60» per theory topic, the ruble spend of the dev panel: there is no
  data for them (mockup placeholders, handoff §11).
- The «Движение стекла» switch of the settings mockup (the owner's answer): the lens animation follows the
  system's reduced-motion setting.
- The page where a parent answers (`/s/…`): a parent has no app, he gets a web link. The links of the site's footer under every page: they stand at the sign-in, at the rules
  and in «Документы» (100 §15).
- Teacher mockups, no data in the requests the app makes: the group segments and «был сегодня» of the
  students list, «осталось» as a fourth figure, the «Диагностика ИИ» / «За 30 дней по теме» / «Для
  ИИ-подбора» cards of the student card (per-number diagnostics are in the number's sheet), the overview
  rows «ДЗ просрочено» / «ИИ не уверена» / per-student «Пора позвонить» (calls are one row with counts),
  the per-number status bars and «Подобрать ДЗ» of the topics panel, «План · N номеров» of the lessons
  panel (sets are per student: the panel shows counters), «решает … / просит помощи» on the board (the
  real states are shown: checking, not opened yet, no submissions for N min…), the «Условия» panel and a
  whole-draft «Подобрать заново» of a homework draft, the period switch and the «За 30 дней» footer of
  groups.
- Developer mockups, no data: the class in a student's caption, the teacher filter of calls.
- Video call: showing one's own screen, a list of devices, a microphone level, a landscape phone layout (96 R48) — the
  phone has no such thing in Expo Go or the owner's rule forbids it.
- Kept from the site, not from the mockups: the four lesson results (решил / с ошибками / не решил / не
  успел) instead of three; the texts of buttons and captions.

## 9. Known deviations of behaviour that came with the layout

The redesign changes the look and the layout only; these are the places where the layout itself moved a
function:

- A number tile of a topic opens the number screen for the teacher too (it used to be reachable from the
  search only): the «show answer» toggles of the old per-number cards are gone.
- The accounts list opens on «Все» (mockup) instead of «Учителя».
- Row buttons are gone everywhere: a student's login copy / password reset / delete are in the student
  card's «⋯» menu (phone) or the summary panel (tablet); a lesson's menu (§7) is in the «⋯» of the
  board, of the lesson panel (tablet) and in the sheet of a schedule row; a call's history is in the row's sheet, also for a student
  nobody has called yet.
- The line about consent stands over every tab of a student on the site, on «Сводка» alone in the app (100 R13); the chip «с нейросетью» is green there and grey here: green is «решено» (100 R19).
- The search window of the site stands in the middle of a wide screen; the app's stays at the top, the keyboard is below it (99 R2).
- The floating undo toast of the lesson board and of a homework draft is an inline notice right under the bin that was
  pressed: on the page, in the student's sheet and in a panel alike. Once that sheet is closed it is a floating card for 8 s: at the foot of
  the page nobody saw it on a small phone (round 5).
- Whiteboard tool buttons on a phone may be 36 pt wide (44 high) when the tool row would not fit (94 R26,
  §7), and so may back, undo and redo under 350 pt (101 R12); the arrows of the sheets are 36 wide as on the site. Everything else on the board keeps 44 pt.
- The desk of the whiteboard is the app's grey, not the site's blue-grey (101 R2), and a tap on a condition card opens it large. The window about the AI does not stand over a full-screen page (101 R19).
- A tap on «Видеозвонок» opens a page; the site unfolds the call on the lesson page. Leaving the page keeps the call in
  a window over every screen (96 R1).
- Lists of students, lessons, drafts and calls are plain `ListCard`s inside the screen's scroll (portions by «Показать
  ещё»; the past ones are folded), not virtualised lists. The accounts, the journal and the tabs of a student's card are.
- What the app has by the owner's list of 02.01.2027 and the site has not yet, text by text: docs/spec/102-owner-list.md §4.
- Tablet screens built of panels refetch on focus and through realtime; pull-to-refresh is a phone gesture
  (a `Panel` takes `refreshing` / `onRefresh` where a list panel needs it).
