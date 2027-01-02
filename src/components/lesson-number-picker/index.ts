// The one number picker (94 R18): the topic select + the grid of number cards. Pure modules import
// `@/components/lesson-number-picker/logic` directly, so they do not pull React Native in.
export { LessonNumberPicker, type LessonNumberPickerProps } from './lesson-number-picker';
export { NumberNotFound, type NumberNotFoundProps } from './number-not-found';
export { NO_TOPIC_FILTER, filterTopicNumbers, searchedDigits, topicLevels, topicOfDigits, type TopicFilter } from './topic-filter';
export { TopicTools, type TopicToolsProps } from './topic-tools';
export { useTopicFilter } from './use-topic-filter';
export { TopicConditionsNotice, type TopicConditionsNoticeProps } from './topic-conditions-notice';
export {
  countSelectedInTopic,
  countSelectedTopics,
  hasNoneFree,
  isNumberLocked,
  numberFootnote,
  pickerRows,
  pickerStatement,
  stillPicked,
  togglePickedId,
  topicOptionLabel,
  topicStatementsOf,
  type NumberFootnoteTexts,
  type PickerNumber,
  type PickerPart,
  type PickerRow,
  type PickerTopic,
  type PickerView,
  type TopicOptionTexts,
  type TopicStatements,
} from './logic';
