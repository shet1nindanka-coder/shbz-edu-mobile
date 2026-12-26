// Marks of a teacher that the server has not taken, in memory. See `lost-marks-store.ts`.
export { clearLostMarks, dropLostMark, keepLostMark, settleLostMarks, type LostMark, type LostMarkScope } from './lost-marks-store';
export { useLostMarks } from './use-lost-marks';
