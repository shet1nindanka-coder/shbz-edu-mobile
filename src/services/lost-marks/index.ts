// Marks of a teacher that the server has not taken, in memory. See `lost-marks-store.ts`.
export { clearLostMarks, dropLostMark, keepLostMark, marksSession, settleLostMarks, type LostMark, type LostMarkScope } from './lost-marks-store';
export { lastPressOf } from './last-presses';
export { useLastPress, useLastPresses } from './use-last-press';
export { useLostMarks } from './use-lost-marks';
