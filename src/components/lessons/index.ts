// Lesson pieces shared by the planner boards and the «Занятия» tab of the student card: the printable
// handout (`useHandout()` + `<HandoutToast />` over a page, `<HandoutNotice />` in its flow), the "plan requested at" anchors of a regeneration and the marks in the gender
// of the student (`useResultNames()`); a mark that either page has sent (`lesson-marks`).
export { handoutFileId, handoutFileName, handoutMimeType, type HandoutFileInfo, type HandoutVariant } from './handout-file';
export { HandoutNotice } from './handout-notice';
export { HandoutToast, type HandoutToastProps } from './handout-toast';
export { lessonMark, putMarkOnBoard, putMarkOnCards, sameLessonMark, type LessonMark } from './lesson-marks';
export { lastPlanRequest, notePlanRequested, planRequestedAtOf } from './plan-anchors';
export { useResultNames, type LessonResultNames } from './use-result-names';
export { useHandout, type Handout, type HandoutFailure, type HandoutRequest } from './use-handout';
