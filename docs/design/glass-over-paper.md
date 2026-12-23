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
4. **No upper-case over-titles** and no duplicated captions.
5. **Many numbers never grow the screen.** A homework of 50 numbers is: «Осталось 13 из 50», the bar by
   status, ONE row of tiles with the numbers that still need work (those that need help first, then the
   unmarked) and ONE card of the selected number. Every number is in the sheet «Все номера», grouped by
   status; when all numbers share a prefix the tiles show the last three digits.
6. **«Add…» forms and secondary actions are folded** behind a button. A screen starts with its list.
7. **A tablet screen is never half empty.** Panels run the full height down to the dock; where it fits —
   a list on the left, the content of the selected item on the right.
8. **One system of sizes** (§3). Nothing outside the scales.
9. **Search is a round button** next to the bell, not a field on every screen.
10. **As little text as possible** (the owner: «слишком много текста, причём везде»). The interface shows,
    it does not explain. See §1a.
11. **The dock is switched by a tap or by a slide**: a finger pressed on the dock drags the lens across the
    items, the item under it lights up, and lifting the finger opens that section.

### 1a. The text diet

What a screen may say, in the order of preference: nothing (a shape, a colour, a position) → an icon → a
number → one or two words. Each visible string must pass «would the screen be unusable without it?».

- **No sentences on a screen.** No instructions («нажмите на ученика…»), no «what will happen» notes, no
  descriptions under titles, no explanations under fields, no «обновлять экран не нужно». What truly needs
  explaining goes into a `<Hint>` (hidden unless the user turns hints on), at most one per screen, at most
  one line. A consequence that cannot be undone is said once, in the confirm dialog.
- **A row is its title.** A caption is allowed only when it carries the ONE fact the list is opened for
  (the deadline of a homework, the time of a lesson, the state that needs attention) — a few words, never
  two facts joined by «·». Everything else of the item is on the screen the row opens. Logins, e-mails,
  counters «N номеров · M активных», «добавлен 18 ноября» are not row captions. One exception: two people of
  the list whose names look the same (`namesakeIds`, `@/domain/student-list`) have the **login** as their caption, or
  they cannot be told apart.
- **The fact on the right is a number or a glyph**, not a phrase: «1/3», «5», a status dot / chip only for
  attention. Never «решено 11», «выдано 0 из 3».
- **Numbers speak with a label of one or two words.** A statistic is a figure and its name; no note line
  under it, no «из 21 выданных ДЗ», no percentages repeated in words.
- **Status is colour and shape**, not words: a tile, a bar segment, a dot. The words stay in
  `accessibilityLabel`s and in the «Все номера» sheet's group titles.
- **Buttons are one or two words** («Составить», «Выдать», «Сохранить», «Удалить»); a universal action is
  an icon button (plus, trash, download, copy, filter) with an `accessibilityLabel`.
- **A field has one name** — a label OR a placeholder, not both, and no helper line. Limits and formats
  are said when they are broken (the error), counters appear when 80 % of the limit is used.
- **A section caption** only where a screen has two or more lists; never one that repeats the header.
- **An empty state is one short line** (and its action button, if there is an action). It is **never a hint**: «здесь
  пусто, потому что…» stays on the screen with the hints off (docs/spec/96-sync-contract.md R22). A second line under
  it is a `<Hint>`.
- **Dates are short**: «24 нояб., 16:00» (`formatMsk(…, 'dayMonthShort')`), no year inside the current year, no seconds, «МСК» only where a
  time is entered.
- **Nothing is lost for a screen reader**: what was cut from the eye stays in the `accessibilityLabel` of
  the row / control.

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
| `accentSolid` | `#0d7a57` | `#5fe6ac` | accent as text (links) |
| `onAccent` | `#06281c` | `#06281c` | text on the mint gradient |
| green `Soft` / `Text` / `Solid` | `#e6f6ed` / `#0f6b41` / `#1b9e63` | `#143024` / `#5fe6ac` / `#36e0a4` | «решено» |
| yellow | `#fdf1dc` / `#7d5200` / `#e8b04a` | `#33290f` / `#f3c56f` / `#e8b04a` | «с ошибками» |
| red | `#fbe9ea` / `#a8262f` / `#c2313c` | `#3a1a1e` / `#ff8f97` / `#ff6b75` | «не решено» |
| streak | `#fff1e0` / `#8a4a00`, flame `#f2922e` | `#33230f` / `#ffb561` | «огонёк» |
| `glass` / `glassLine` | `rgba(255,255,255,.62)` / `.9` | `rgba(30,33,38,.6)` / `rgba(255,255,255,.14)` | dock, round header buttons |
| `glassClear` / `glassPressed` | `rgba(255,255,255,.14)` / `rgba(236,236,240,.85)` | `rgba(255,255,255,.12)` / `rgba(70,70,70,.62)` | lenses (dock, switch, segment), pressed glass |
| `glassSurface` / `glassEdge` | `rgba(250,250,252,.86)` / `rgba(0,0,0,.08)` | `rgba(28,28,31,.86)` / `rgba(255,255,255,.08)` | sheets, dialogs, menus / the 0.5 pt edge line |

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
- **the video call** (95-sync-lesson-call §3.9): the dark field, the ring of the speaker, the white «off» button, the
  leave button and the connection dot — below.

**The video call is dark in both themes**: it is a picture, not paper. Its subtree is a `ThemeProvider mode="dark"` — the
field is `pageBg`, a tile `softBg`, the one who speaks has a 2-pt ring `accentSolid`. A switched-off microphone or camera
is a **white** button with a dark crossed glyph, «Выйти» has the colours of the `danger` button, and the dot of the
floating window is mint while connected and `theme.status.YELLOW.solid` while the connection is coming back (the dot of
the whiteboard is the precedent). There is no blinking «live» mark.

**The whiteboard sheet** is white with a faint 32-pt grid in both themes (the site's board); its ink — pen,
highlighter, text and the presence colours of cursors and avatars — is board data, not a theme token: the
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
| Type (`typography`) | **34 / 24** screen title tablet / phone · **20 / 17** card title · **15** body, buttons · **13** captions · **12** labels · **11** dock labels |
| Spacing (`space`) | 2 `xxxs` · 4 `xxs` · 8 `xs`/`sm` · 12 `md` · 16 `lg` · 24 `xl` · 32 `xxl` |
| Screen gutter | phone 16, tablet 24 (`space.gutter`) |
| Icons | Lucide, stroke 2, sizes 16 · 20 · 24 (`sizes.icon`) |

The theme exists for two **layout classes**: `phone` and `tablet` (window width ≥ 768). The scales are
shared; a few tokens differ and components pick them up from the theme without branching:
`typography.pageTitle` 24 / 34, `typography.sectionTitle` 17 / 20, `space.gutter` 16 / 24, `space.card`
16 / 24, `space.block` 12 / 16. `theme.tablet` is true on a tablet.

Font: **Onest** (`@expo-google-fonts/onest`), one `fontFamily` per weight (400 / 500 / 600 / 700 / 800,
900 for the logo).

## 4. Components (`src/ui`)

| Need | Component |
|---|---|
| A screen | `<Screen header={…}>` — grey page with the glow, scrolls, pads the dock. The header scrolls with the content; the strip under the clock is the page itself once more (its colour and its glow) with a soft lower edge (`StatusStrip`): scrolled content dissolves there, at rest it cannot be seen. Blocks are spaced by `space.block` automatically. |
| Header of a section root | `<ShellAppBar title aside />` (`@/screens/shell`) — the title and the three round buttons |
| Header of a pushed screen | `<DetailAppBar title backTitle right aside asideMinWindow />` — «‹ back» link above the title. A wide `aside` (the four tabs of a student's card) names the least window of a tablet that has room for it beside the title (`asideMinWindow`, at the default text size); in a narrower one it stands in a row under the title, as on a phone |
| A card | `<Card>` — on the page it is THE card (white, radius 24, shadow); inside a card it becomes a soft panel (radius 16), on a sheet a panel of the card's colour (the soft fill is the glass's own and has no edge there). Two floors only: page → card → panel. `dashed` = an invitation / empty slot. |
| A card of rows | `<ListCard>` with `<ListRow title subtitle meta right left chevron subtitleTone onPress />` |
| A caption above a card | `<SectionCaption>` (13 / 600, muted). `SectionCard` = caption + card. |
| A title inside a card | `<Text variant="sectionTitle">` (17 / 20) |
| The main card's leading mark | `<IconTile icon />` (44, mint) |
| Buttons | `<Button variant size>`: `primary` — the main action, ONE per screen (`size="lg"` = 52); `outline` — an ordinary action; `dark` — an action with consequences («Завершить занятие»); `danger` — the confirm button of a dialog, sign out: **no screen or sheet has a red delete button of its own**, delete lives under «⋯» (§7); `tonal` — neutral. A transition is a `<TextButton>`. `size="sm"` (36) inside rows. |
| Icon buttons | `<IconButton>`: default = the 44 outlined mark for content (close, arrows, the «⋯» of a card or a panel); `variant="glass"` — **every** icon button in a header's row of round buttons (and the round ones over a call or a photo), nowhere else; `active` — a switch that is on: on glass a fill of ink (the eye of «Проверка ДЗ», as an «on» tool of the whiteboard), otherwise an outline of ink; `loading` — the action behind it runs: a spinner in the glyph's place, no press; `filled` — a filled glyph: the star of a favourite, yellow in every list of students (an empty one is a grey outline) |
| Rare actions | `<MoreButton name variant busy onPress />` + `<ActionSheet actions>` (`@/components/action-sheet`) — §7, the «⋯» rule; a sheet of details ends with the same rows (`<SheetActionRow>`) |
| A long list | `<ListToolbar>` (search · «что показано» with the number of rows; two rows under 375 pt, and where a third button has no room beside them: a phone, an iPad under 1000 pt) over `<ListCard>` portions, or over a FlashList that is the whole page (`LIST_PAGE`, `useListPageStyle`): the rows always run **under** the dock, never end in a straight cut above it |
| A fold | `<DisclosureRow label expanded onToggle busy />` (`@/components/disclosure-row`): «Прошедшие занятия (14)», «История проверок» |
| Status label | `<Chip tone="red|yellow|green|muted|streak|accent">` (28 high) / `<StatusBadge>`; only where attention is needed |
| Number tile | `<NumberTile label status current onPress />` (44) |
| Bar by status | `<StatusBar counts={{ green, yellow, red, none }} />` |
| Numbers of a set | `<NumbersOverview>` + `<AllNumbersSheet>` (`@/components/numbers`), pure logic in `@/domain/number-focus` |
| Progress | `<ProgressBar value />` (8 high, mint) |
| People | `<Avatar name tone="neutral" />` (36, lists) · `<Avatar name />` (44 / 52, mint: the signed-in user or the person the screen is about) |
| Switch between views | `<Segmented options value onChange fill />` (44 track, 36 segments) |
| Fields | `<TextField>` (44; `size="lg"` 52 on the login form), `<TextArea>`, `<Select>`, `<DateTimeField>`, `<Switch label trailing />`. Fields of a form stand under one another: one left edge (12), one text size (15), one colour of the labels (`Text variant="label"` as it is — a group's own label too). A date shrinks rather than lose its year |
| Details of a row | `<BottomSheet visible title footer onClose>` — radius 24, a centred 520 card on a tablet. Over a `footer` the body ends 12 above the line by itself: a sheet adds no bottom padding of its own (one with `scroll={false}` keeps the distance of its list). Everything in it starts under its title: rows take `inset={0}`, and only the fill of a pressed or a chosen one goes past that line. The soft fill is the colour of the glass, so what needs an edge there has the card's (`useOnSheet()`) |
| Tablet panels | `<Screen scroll={!theme.tablet} maxWidth="full">` + `<Panels><Panel weight header footer tabletOnly /></Panels>`; `<ListRow selected />` marks the row shown in the next panel. A hairline divides the content from the fixed `header` / `footer` only while some of it is hidden there: a panel that fits stays clean, one that does not says that it scrolls. A calendar with the picked day fills its panel: `contentStyle={{ paddingBottom: 0 }}` |
| Empty / loading / error | `<EmptyState>`, `<LoadingState variant="list">`, `<LoadFailure>`, `<Notice>`; a notice of a failed refresh over shown data only when `refreshFailureOf(query)` says so — no connection and a `503` are silent |

Status names are the site's words (owner 09.12.2026, docs/spec/94-sync-contract.md R3), `m.common.statuses`:
«решено / с ошибками / не решено / не отмечено» next to a number, «Решено / С ошибками / Не решено / Не
отмечено» as the group titles of «Все номера»; the long site names stay as accessibility labels. Helpers: `statusLabel`,
`statusGroupTitle`, `statusBreakdown` (`@/components/numbers`). The one caption of a homework row is
`deadlineCaption()` (`@/domain/deadline-caption`): «сегодня до 23:59», «до завтра, 23:59», «до пятницы»,
«просрочено 2 дня» (`attention: true` → red).

## 5. Navigation

**Header of a screen:** the title on the left (with the link «‹ Back» above it on a pushed screen), on the
right three round glass buttons 44 — number search, notifications, the avatar. A page's own icon buttons beside them («⋯», the
eye, a book, a download) are of the same glass: a header has one kind of icon button. The avatar opens the
profile. Search opens a panel at the top of the screen; it closes after the jump to the found number. A
pushed screen on a phone shows only the link, the title and its own controls; a tablet keeps the three
buttons. The buttons (the «⋯» of a page, a tablet's controls beside the title) stand at **one place on every screen**: a title
of two lines or a subtitle grows down, the buttons do not follow it. The main button of a section under its title fills the row.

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
(`/call/[lessonId]`) are full-screen routes without the dock. Pages of one section switch through the header title, as on the site: «Ученики · Звонки»
(developer: «Аккаунты · Звонки») and «Дев-панель · Журнал · Статистика» (`SectionTitleSwitch`; the three titles are 20 on a
phone and stand in one row, two stay 24). A student
opens «Баллы» from the profile on a phone.

Every primary section is a tab route of the role's tab navigator (`tabsForRole`), so it keeps its own
stack whichever device shows it in the dock.

**The window of a running call** floats above every screen, the dock and the whiteboard, under the lock cover only. It
is drawn once, by `CallHost` in the root layout; it stands above the dock by `useDockFrame()` and never hides content
for good: while it is open and not collapsed every `Screen` gets its height + 8 of extra room at the bottom
(`setFloatingInset`), except the board, a tablet page of panels (`scroll={false}`: half of the screen would stay empty,
§1.7) and a pinned footer — there the window is dragged to the other side or folded into its capsule. For the same reason a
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
| Статистика | `chart-column` | | С ошибками | `rotate-ccw` |
| Дев-панель | `terminal` | | Не решено / не отмечено | `x` / `circle-dashed` |
| Доска (open the board) | `pen` | | Тренд вверх / вниз / ровно | `arrow-up` / `arrow-down` / `arrow-right` |
| Видеозвонок | `video` | | Сдать (решение, доска) | `send` |

Whiteboard tools (app names of `src/ui/icon.tsx`, 94 R16): `select` (`mouse-pointer-2`), `hand`, `pen`,
`highlighter`, `eraser`, `laser` (`wand`), `shapes` with `square` / `circle` / `diamond` / `triangle` /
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
  then cards. A list is a `ListCard` of `ListRow`s; an «Add…» action is a button in the header `aside`
  that opens a sheet with the form.
- **Detail:** `<Screen header={<DetailAppBar title backTitle={parent section} />}>`. Tabs of a detail are a
  `Segmented` in the header `aside`.
- **A row that needs actions:** the row opens a sheet (or a pushed screen) with the details and the
  actions; it does not carry buttons.
- **«⋯» — the place of everything rare** (owner 22.12.2026; the place, at the right edge, 23.12): on a screen or a card
  stand the main action and at most one frequent one, the rest is under `<MoreButton>` — the last button of the
  `DetailAppBar` `right` (there round glass, `variant="glass"`), or the right edge of a card's row of actions (the outlined
  square), never on a line of its own. **A list row has no
  «⋯»**: its actions are in the «⋯» of the screen or the sheet it opens. In the sheet: delete is last, under a hairline
  (`ActionSheet` draws it before the first `danger` row); an action that is not available now stays, disabled, with its
  **reason** («Удалить может только Анна Петрова», «Пока в наборе нет номеров») — a vanished action reads as a
  breakage; the reason is not dimmed. A safe action that is alone stays a button; the error of an action is said on the
  screen, not in the sheet. While the chosen action runs the button is a spinner (`busy`). Always there, never a button:
  delete, reset a password, step down from a lesson. A student's sign-up has no second menu — the lesson sheet is its
  «⋯» (96 R21). Not under «⋯»: the student's report, the panel's «Действия», the drawing islands of the whiteboard.
- **What is over is folded:** past lessons and finished homeworks stand behind one `DisclosureRow` with the number
  («Прошедшие занятия (14)»), closed at first; the rest comes in portions of 30 by «Показать ещё» (owner 23.12.2026). On
  a tablet without a single current lesson the section opens by itself, or the second panel would be empty.
- **Tablet:** two panels side by side — the list card on the left (the selected row has a soft fill), the
  detail card on the right, both stretched to the dock (`flex: 1`). Use `theme.tablet`.

- **«Расписание»** (student, teacher, developer — the site's redesign of 02.12.2026, references
  Calendly/Cal.com, Preply/italki, ClassPass/Mindbody): for a student «Следующее занятие» with a countdown and
  «Ближайший дедлайн» on top; then ONE card of two parts — the month (days with events filled, the chosen
  day dark, today ringed, no days of the neighbouring months) and under it the chosen day's lessons and
  deadlines inline (no day sheet: on a phone it covered the grid); then the lessons grouped by day
  («Сегодня», «Завтра», a date) — time and duration on the left, then the title on the whole width and one caption;
  on the right only the figure of the seats, «3/10». The state is a word at the head of the caption, never a badge that
  takes the width of the title («Идёт сейчас · Ведёт Анна Петрова», «Мест нет», «Вы ведёте»); a past lesson is muted, and
  «Прошло» is only spoken. The rows of the three roles look the same. A lesson row opens a sheet with its actions (sign up, ask to join, lead, «Вести тоже», give up).
  There is no «Календарь | Занятия» switch and no legend (the marks are named in the accessibility labels).
  A tablet puts the month on the left and the lists on the right, in two equal panels for every role.
- **Status next to a number** is `NumberStatusMark` (`@/components/numbers`): a coloured dot for a solved
  number, the word only for «не решено», nothing for an unmarked one.
- **The class on the lesson board** (`planner.lessonBoard`; owner 22.12.2026, after Formative and Socrative;
  95-sync-lessons §2.4). Above the class one phrase and its bar: «осталось 67 из 90 мин» + `ProgressBar`, one figure on
  the right. Then a row per student of **four lines** — a deliberate exception to §1 rule 2, both extra lines are the
  owner's: the avatar (a mint dot = in class, muted initials = not here yet) with the name; the student's **own** topic
  («Логарифмы и ещё 1» — the topic is cut, «и ещё N» never); the scale — one equal segment 8 high per number in its status
  colour, an outlined one waits for the teacher, a wider gap before the extra part; and **one signal, only when the
  teacher is needed** («12 мин без сдач», «2 сдачи ждут отметки», «номеров пока нет»). On the right one figure, «3/7».
  Nothing to do — no fourth line: «на проверке» and «всё отмечено» are spoken, not drawn. No legend. The order is «к кому
  подойти», and it stands still under a finger (while the student's sheet is open, 3 s after a press). One action of
  the moment, never two: «Раздатка» before the lesson → «Завершить занятие» → «Выдать ДЗ по итогам»; on a phone under the
  class, on a tablet in the header row.
- **«Доска» · «Видеозвонок»** in the header of a lesson (`useLessonHeaderActions`, the same row for the student's
  «Занятие» and the lesson board; 96 R2, R3): «Доска» takes its own width and keeps the accent where it has one, the call
  button takes the rest and is always `outline` with the icon `video` — «Видеозвонок с 17:25» (disabled) before it opens,
  «Видеозвонок» + the number of people inside while it is open, a mint dot + «В звонке» for the one who is in it, nothing
  when there is no call today. With a large OS font they stand one under the other; one alone fills the row. On a tablet
  the lesson board keeps them in the header from 1180 pt on, the action of the moment beside them; a narrower one gives
  them a row under the header, or a long title is left a word of width.
- **«Занятие» of a student** while it runs: on a phone the numbers are one row that scrolls sideways and one card of the
  picked number; a tablet shows the card on the left and «План занятия» on the right, the numbers under the name of
  their topic, said once.
- **Video call** (`lessonCall.main` `/call/[lessonId]`; owner 21 – 22.12.2026, after VK Звонки; 95-sync-lesson-call §3.9). Not a
  card on the lesson page: a page of its own, and a floating window everywhere else. Colours — §2; every video is shown
  **whole**, never cropped.
  - *The check before the call:* the own camera 3:4 as high as the rest allows, over it one glass capsule (microphone ·
    flip · camera, 52 each); under it one line «В звонке: …» and the main button «Войти в звонок» (52), which never moves
    when a problem appears. A problem of the camera is a card over the picture with one button; after a refused entry the
    main button itself becomes the way out («Повторить», «Перенести звонок сюда»).
  - *The stage:* one large tile, or a grid (a leader in a group starts with the grid); the own tile in the corner one to
    one, first in the strip in a group, last in the grid, always in sight. Top left «свернуть»; top centre one message at a
    time; on the right a rail — rotate, pin, «+», «−»; at the bottom one capsule of round 52 buttons: microphone · flip ·
    camera · «⋯» · leave. The phone stays upright: a lying picture is turned with «Повернуть».
  - *The window:* a dark card, radius 24, 200 wide on a phone, 280 on a tablet up to half of the screen; dragged by its
    header, it goes to the nearer side on release and keeps its height on the screen; a tap on the picture opens the page.
    Buttons 44. Collapsed — one capsule 44 high: dot, name, microphone, «развернуть»; it holds on to its side of the screen,
    so with the name of another speaker only its other end moves.
  - «Назад» of a live call **minimises** it and never hangs up. The other participants are demo until the server exists:
    the check says so in one line (`m.lessonCall`), and that line goes away with the real connection.
- **Statistics** (`stats.main`, third version of the site's page, 95-sync-developer §3.6). The period is ONE `outline`
  button with a calendar icon in the header `aside` → a sheet with five rows (this week · last week · this month — the
  default · last month · «Свои даты» with two date fields); under the header one muted line «1–21 дек. · сравнение с 1–21 нояб.»; on
  an iPad held upright (under 1000 pt) the button stands in that line, so the three page titles keep one row. Three
  blocks with a caption row each, whose marks stand on the right (`info` — «Как считаем» in a sheet, `download` — the
  Excel file, `search`): **«Часы занятий»** — the total on the full width, group and individual hours in two halves, each
  a figure, the number of lessons and a trend row; then the teachers, a thin bar relative to the longest row and the total
  on the right; «Не засчитано» with a yellow chip only when there is something in it; **«Прогресс учеников»** — three
  `StatBox`es, the topics (eight rows, «Показать ещё»), «Требуют внимания · N»; **«Работа учителей»**; and one plain card
  «ИИ и банк». Rows open sheets. «Прогресс учеников» in full is a pushed screen, `stats.students`: a search, the students of
  one topic, or «Требуют внимания»; a row is a name, one caption and the level dots ●●○; it opens the student's way through
  the topics. A tablet puts the hours and the teachers' work on the left, the progress and the rest on the right.
- **Lesson whiteboard** (`board.main`, 93-sync-whiteboard §3.8): a white sheet filling the window, glass
  islands over it (`<Glass variant="regular" interactive>`, `IconButton`s of the kit): top-left back / undo /
  redo (a tablet adds the title and the connection state), top-right pages and «⋯» (a tablet adds the people,
  the leader's page / lock / clear actions), bottom-left zoom (tablet), bottom-centre the tool island with the
  props island (colours, widths, shape kinds) above it, wrapping into rows on a phone. Nothing on the sheet is
  glass. The phone stays upright; a tablet turns both ways. **Tool width on a phone (94 R26, accepted by
  the owner 22.12.2026):** the tool island keeps the 44-pt height; its buttons shrink to **36 pt width** only when
  the row would not fit the window (nine 44-pt tools do not fit 375 pt). This deviates from the 44 × 44 touch
  rule, as the site does (32 px); the alternative, a sideways-scrolling island, would hide tools. There is **no text
  tool** (owner 18.12.2026): the only text on the sheet is a condition card, black on white, put there by a leader
  («Условие на доску»). A student's last tool is **«Сдать»** (`send`), shown while the lesson takes solutions: he frames
  a part of the sheet with a dashed green line, a glass island at the top asks «Сдать обведённое?» with the main button, and a
  sheet of numbers opens only when the number is not clear from the cards in the frame; the frame stays when the hand-in
  failed. A selection rectangle outlines what it will take while it is drawn. When the board closes its PDF is kept for
  seven days («PDF доски»: in the lesson sheet, under the board's «⋯», in the notification) and opens on a screen of its
  own, `board.pdf`.

## 8. What is deliberately not built

- «Позвать учителя» of the student's lesson mockup: the app has no such request.
- «Разобрать ещё раз», «решено 37 из 60» per theory topic, the ruble spend of the dev panel: there is no
  data for them (mockup placeholders, handoff §11).
- The «Движение стекла» switch of the settings mockup (the owner's answer): the lens animation follows the
  system's reduced-motion setting.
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
  card's «⋯» menu (phone) or the summary panel (tablet); a lesson's delete and handout are in the «⋯» of the
  board (phone) and of the lesson panel (tablet); a call's history is in the row's sheet.
- The floating undo toast of the lesson board is an inline notice in the student's sheet / panel.
- Whiteboard tool buttons on a phone may be 36 pt wide (44 high) when the tool row would not fit (94 R26,
  §7). Everything else on the board keeps 44 pt.
- A tap on «Видеозвонок» opens a page; the site unfolds the call on the lesson page. Leaving the page keeps the call in
  a window over every screen (96 R1).
- Lists of students, lessons, drafts and calls are plain `ListCard`s inside the screen's scroll (portions by «Показать
  ещё»; the past ones are folded), not virtualised lists. The accounts, the journal and the tabs of a student's card are.
- Tablet screens built of panels refetch on focus and through realtime; pull-to-refresh is a phone gesture
  (a `Panel` takes `refreshing` / `onRefresh` where a list panel needs it).
