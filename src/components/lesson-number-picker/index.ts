// The one number picker (94 R18): the topic select + the grid of number cards. Pure modules import
// `@/components/lesson-number-picker/logic` directly, so they do not pull React Native in.
export { LessonNumberPicker, type LessonNumberPickerProps } from './lesson-number-picker';
export { TopicConditionsNotice, type TopicConditionsNoticeProps } from './topic-conditions-notice';
export {
  countSelectedInTopic,
  countSelectedTopics,
  isNumberLocked,
  numberFootnote,
  pickerRows,
  pickerStatement,
  togglePickedId,
  topicOptionLabel,
  topicStatementsOf,
  type NumberFootnoteTexts,
  type PickerNumber,
  type PickerRow,
  type PickerTopic,
  type TopicOptionTexts,
  type TopicStatements,
} from './logic';
