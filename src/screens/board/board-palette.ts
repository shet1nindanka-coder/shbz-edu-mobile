// Colours of the whiteboard SHEET (board data, not theme tokens): the sheet is white paper in both themes
// (101-sync-contract R3; in the dark one under `BOARD_SHADE`), so what is drawn on it keeps the site's `.wb-*` values
// (`app/globals.css`) next to the pen palettes of `src/domain/whiteboard.ts`. The islands above the sheet use the theme.
import { darkColors, lightColors } from '@/theme';

/** The desk the sheet lies on: the app's own greys, not the site's blue ones — on those the dark islands had the colour of the desk (101 R2). */
export const BOARD_DESK = { light: lightColors.soft2, dark: darkColors.pageBg } as const;
export const BOARD_SHEET = '#ffffff';
/**
 * [MOBILE] (102 · 6.3) What lies over the sheet and everything on it in the dark theme: in the evening it was the one white screen of the app. One shade
 * over all, not a grey paper: on that the yellow and the green ink would be lost, and the cards and the photos would shine as white patches. Less is hardly
 * seen, with more the paper looks dirty.
 */
export const BOARD_SHADE = 'rgba(0, 0, 0, 0.12)';
/** The ring round the sheet in the light theme. */
export const BOARD_SHEET_EDGE = 'rgba(15, 23, 42, 0.1)';
/** The name in the corner of a sheet (`.wb-sheet-name`). */
export const BOARD_SHEET_NAME = '#868e96';
/** `.wb-grid` lines. */
export const BOARD_GRID_LINE = '#e3e8ef';
/** `.wb-card`: the condition card's edge. */
export const BOARD_CARD_EDGE = '#dde3ea';
/** [MOBILE] The place of a picture that has not come (yet): on the white sheet, so the light theme's tones in both themes. */
export const BOARD_PICTURE_PLACE = lightColors.softBg;
export const BOARD_PICTURE_WORDS = lightColors.textMuted;
/** `.wb-selection`, `.wb-handle`, `.wb-marquee`. */
export const BOARD_SELECT = '#1e66f5';
export const BOARD_SELECT_FILL = 'rgba(30, 102, 245, 0.08)';
/** `.wb-marquee-hit`: what the selection rectangle takes (its outline is `BOARD_SELECT`). */
export const BOARD_HIT_FILL = 'rgba(30, 102, 245, 0.06)';
/** `.wb-submit-area`: the frame of «Сдать». */
export const BOARD_SUBMIT = '#2f9e44';
export const BOARD_SUBMIT_FILL = 'rgba(47, 158, 68, 0.06)';
/** The white of cursor outlines, cursor labels and the handle's fill. */
export const BOARD_ON_COLOR = '#ffffff';
/** The site's cursor arrow (`.wb-cursor > svg`), 18 × 18. */
export const BOARD_CURSOR_PATH = 'M2 1.5l13 6.2-5.6 1.6L7 15z';
/** Width of a laser trail on screen (`.wb-laser`), and its opacity. */
export const BOARD_LASER_WIDTH = 6;
export const BOARD_LASER_OPACITY = 0.85;
/** Opacity of a cursor idle for 5 s. */
export const BOARD_CURSOR_IDLE_OPACITY = 0.25;
