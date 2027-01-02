// Marks of a teacher that the server has not taken, in memory. See `lost-marks-store.ts`.
export { clearLostMarks, dropLostMark, keepLostMark, marksSession, settleLostMarks, type LostMark, type LostMarkScope } from './lost-marks-store';
export { useLastPress } from './use-last-press';
export { useLostMarks } from './use-lost-marks';
