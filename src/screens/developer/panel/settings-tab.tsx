import { useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import type { DeveloperPanelData, ReasoningEffort } from '@/api/types';
import { REASONING_EFFORTS } from '@/api/types';
import { keepEnd } from '@/domain/keep-together';
import { LESSON_CALLS_MODES, type LessonCallsMode } from '@/domain/lesson-call';
import { format, useI18n } from '@/i18n';
import { Hint, useHintsEnabled } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Card, IconButton, ListRow, Panel, Panels, Select, Switch, Text, TextField, useAnnounce } from '@/ui';

import { CallTeachersSheet } from './call-teachers-sheet';
import {
  SETTINGS_GROUPS,
  canStep,
  isFieldShown,
  pickedCallTeachers,
  stepNumberInput,
  type CallTeachersFieldSpec,
  type CallsModeFieldSpec,
  type EffortFieldSpec,
  type NumberFieldSpec,
  type SettingFieldSpec,
  type SettingsGroup,
  type SwitchFieldSpec,
  type TextFieldSpec,
} from './settings-form';
import type { SettingsFormState } from './use-settings-form';

/** How the eight groups of the form (the site's order) share the two tablet panels. */
const TABLET_COLUMNS: readonly (readonly SettingsGroup['key'][])[] = [
  ['general', 'checks', 'files', 'login'],
  ['lessonPlan', 'classwork', 'homeworkPlan', 'calls'],
];

export type SettingsTabProps = {
  form: SettingsFormState;
  /** For «У выбранных учителей». */
  teachers: DeveloperPanelData['teachers'];
  /** The backend has a video server; without one no lesson gets a call, whatever the setting says. */
  callsConfigured: boolean;
};
type FieldContext = Pick<SettingsTabProps, 'form' | 'teachers'>;

/**
 * Settings tab (07 §1.9, §4.5, 97-sync-developer §2.3; layout: docs/design/glass-over-paper.md §7, §1a, mockup D-panel):
 * the site's one form as eight cards titled inside — a group with a master switch by the name of the switch. A setting is its name and its control — a number field with its
 * steppers on the right, or, for a text and the effort picker, a field under its label. The switch that
 * turns a whole group on sits in the group's title row. The site's sub-labels are explanations: they are
 * `<Hint>`s, and a range is said when it is broken — as the red line under the name. What the platform loses with the AI
 * switched off is a consequence, not an explanation: it is always there (98 O10), and so is what a number of the group «Файлы» deletes
 * (`isConsequence`). The save controls are in `settings-save.tsx`.
 */
export function SettingsTab({ form, teachers, callsConfigured }: SettingsTabProps) {
  const styles = useStyles();
  const theme = useTheme();

  if (theme.tablet) {
    return (
      <Panels testID="panel-settings">
        {TABLET_COLUMNS.map((keys) => (
          <Panel key={keys.join('|')} contentStyle={styles.column}>
            {SETTINGS_GROUPS.filter((group) => keys.includes(group.key)).map((group) => (
              <SettingsGroupBlock key={group.key} group={group} form={form} teachers={teachers} callsConfigured={callsConfigured} />
            ))}
          </Panel>
        ))}
      </Panels>
    );
  }

  return (
    <View style={styles.root} testID="panel-settings">
      {SETTINGS_GROUPS.map((group) => (
        <Card key={group.key}>
          <SettingsGroupBlock group={group} form={form} teachers={teachers} callsConfigured={callsConfigured} />
        </Card>
      ))}
    </View>
  );
}

function SettingsGroupBlock({ group, form, teachers, callsConfigured }: SettingsTabProps & { group: SettingsGroup }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.devPanel.settings;
  // The first field of four groups is the switch of the whole group: it goes into the title row.
  const first = group.fields[0];
  const master = first?.kind === 'bool' ? first : null;
  const callsMode = first?.kind === 'callsMode' ? first : null;
  const fields = (master ? group.fields.slice(1) : group.fields).filter((field) => isFieldShown(field, form.draft));
  return (
    <View testID={`settings-group-${group.key}`}>
      <View style={styles.groupHead}>
        <Text variant="sectionTitle" accessibilityRole="header" style={styles.groupTitle}>
          {keepEnd(t[group.title])}
        </Text>
        {master ? (
          <Switch
            value={form.draft[master.key]}
            onValueChange={(next) => form.set(master.key, next)}
            accessibilityLabel={t[master.label]}
            disabled={form.pending}
            style={styles.groupSwitch}
            testID={`setting-${master.key}`}
          />
        ) : null}
      </View>
      {master ? <SwitchNote field={master} value={form.draft[master.key]} /> : null}
      {callsMode ? (
        // The one field of the group has the name of the group: it is drawn without a label, and its hint stands here.
        <Hint>
          <Text variant="small" color="textMuted" style={styles.groupHint}>
            {t[callsMode.hint]}
          </Text>
        </Hint>
      ) : null}
      {group.key === 'calls' && !callsConfigured ? (
        <Text variant="small" color="textMuted" style={styles.groupHint} testID="settings-calls-not-configured">
          {t.callsNotConfigured}
        </Text>
      ) : null}
      {fields.map((field, index) => (
        <View key={field.key} style={[styles.field, styles.divider, index === fields.length - 1 ? styles.lastField : null]}>
          <SettingField field={field} form={form} teachers={teachers} />
        </View>
      ))}
    </View>
  );
}

/**
 * What a switch does («включён — работают проверки…») is an explanation, so a hint. What stops while it is off
 * («выключен — решения ждут ручной проверки…») is a consequence: it stays with the hints off (98 O10).
 */
function SwitchNote({ field, value }: { field: SwitchFieldSpec; value: boolean }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.devPanel.settings;
  const consequence = !value && field.offText ? t[field.offText] : undefined;
  const explanation = field.onText ? t[field.onText] : field.hint ? t[field.hint] : undefined;
  const text = consequence ?? explanation;
  if (!text) return null;
  const note = (
    <Text variant="small" color="textMuted" style={styles.groupHint} testID={`setting-${field.key}-note`}>
      {text}
    </Text>
  );
  return consequence ? note : <Hint>{note}</Hint>;
}

function SettingField({ field, form, teachers }: FieldContext & { field: SettingFieldSpec }) {
  switch (field.kind) {
    case 'bool':
      return <SwitchSetting field={field} form={form} />;
    case 'text':
      return <TextSetting field={field} form={form} />;
    case 'effort':
      return <EffortSetting field={field} form={form} />;
    case 'callsMode':
      return <CallsModeSetting field={field} form={form} />;
    case 'callTeachers':
      return <CallTeachersSetting field={field} form={form} teachers={teachers} />;
    default:
      return <NumberSetting field={field} form={form} />;
  }
}

/** A switch that is not the first field of its group (none on the site today): an ordinary row. */
function SwitchSetting({ field, form }: { field: SwitchFieldSpec; form: SettingsFormState }) {
  const { dict } = useI18n();
  const t = dict.planner.devPanel.settings;
  return (
    <Switch
      value={form.draft[field.key]}
      onValueChange={(next) => form.set(field.key, next)}
      label={t[field.label]}
      disabled={form.pending}
      trailing
      testID={`setting-${field.key}`}
    />
  );
}

function TextSetting({ field, form }: { field: TextFieldSpec; form: SettingsFormState }) {
  const { dict } = useI18n();
  const t = dict.planner.devPanel.settings;
  const model = field.key !== 'loginHelpContact';
  const hints = useHintsEnabled();
  return (
    <TextField
      label={t[field.label]}
      helper={hints ? t[field.hint] : undefined}
      value={form.draft[field.key]}
      onChangeText={(text) => form.set(field.key, text)}
      maxLength={field.maxLength}
      disabled={form.pending}
      autoCapitalize={model ? 'none' : 'sentences'}
      autoCorrect={false}
      spellCheck={!model}
      testID={`setting-${field.key}`}
    />
  );
}

/** One picker for the two efforts: of the selection and of the solution checks. */
function EffortSetting({ field, form }: { field: EffortFieldSpec; form: SettingsFormState }) {
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel;
  const hints = useHintsEnabled();
  return (
    <Select<ReasoningEffort>
      label={t.settings[field.label]}
      helper={hints ? t.settings[field.hint] : undefined}
      options={REASONING_EFFORTS.map((value) => ({ value, label: t.effort[value] }))}
      value={form.draft[field.key]}
      onChange={(value) => form.set(field.key, value)}
      placeholder={dict.topics.widgets.selectPlaceholder}
      closeLabel={m.common.actions.close}
      disabled={form.pending}
      testID={`setting-${field.key}`}
    />
  );
}

/** Which lessons have a video call: nobody's, those of the picked teachers, everybody's. Named by the title of its group. */
function CallsModeSetting({ field, form }: { field: CallsModeFieldSpec; form: SettingsFormState }) {
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel.settings;
  return (
    <Select<LessonCallsMode>
      accessibilityLabel={t[field.label]}
      sheetTitle={t[field.label]}
      options={LESSON_CALLS_MODES.map((value) => ({ value, label: t.callsModes[value] }))}
      value={form.draft[field.key]}
      onChange={(value) => form.set(field.key, value)}
      placeholder={dict.topics.widgets.selectPlaceholder}
      closeLabel={m.common.actions.close}
      disabled={form.pending}
      testID={`setting-${field.key}`}
    />
  );
}

/** «Учителя · 2»: how many are picked, nothing for none (98 §3.4); the row opens the list. The picked ones survive a look at another mode. */
function CallTeachersSetting({ field, form, teachers }: FieldContext & { field: CallTeachersFieldSpec }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.devPanel.settings;
  const [open, setOpen] = useState(false);
  if (teachers.length === 0) {
    return (
      <Text variant="small" color="textMuted" testID={`setting-${field.key}-empty`}>
        {t.callsNoTeachers}
      </Text>
    );
  }
  const count = pickedCallTeachers(form.draft[field.key], teachers).length;
  return (
    <>
      <ListRow
        inset={0}
        title={t[field.label]}
        meta={count > 0 ? String(count) : undefined}
        chevron
        divider={false}
        disabled={form.pending}
        onPress={() => setOpen(true)}
        accessibilityLabel={`${t[field.label]}, ${count}`}
        accessibilityHint={t[field.hint]}
        style={styles.pickerRow}
        testID={`setting-${field.key}`}
      />
      <CallTeachersSheet
        visible={open}
        teachers={teachers}
        value={form.draft[field.key]}
        onChange={(value) => form.set(field.key, value)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/**
 * A ± step changes the field's value while the focus stays on the button, so nothing reads the new value:
 * it is said on both platforms (the field has no live region, so TalkBack does not read it twice). The web
 * has no screen-reader announcement API here.
 */
function announceStep(message: string): void {
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
  else if (Platform.OS === 'android') AccessibilityInfo.announceForAccessibility(message);
}

function NumberSetting({ field, form }: { field: NumberFieldSpec; form: SettingsFormState }) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel.settings;
  const text = form.draft[field.key];
  const label = t[field.label];
  const range = { min: field.min, max: field.max };
  const rangeText = format(m.developer.settings.range, range);
  const hint = field.hint ? t[field.hint] : null;
  const caption = [hint, rangeText].filter(Boolean).join(' · ');
  const hints = useHintsEnabled();
  // What is deleted is said with the hints off too; how far the number goes is an explanation.
  const note = hints ? caption : field.isConsequence ? hint : null;
  const error = form.invalid.has(field.key) ? format(m.developer.settings.rangeError, range) : null;
  // The error appears without moving the focus: iOS has no live regions, so it is spoken (in full).
  useAnnounce(error);
  const step = (direction: 1 | -1) => {
    const next = stepNumberInput(text, field, direction);
    form.set(field.key, next);
    if (next !== text) announceStep(format(m.developer.settings.stepped, { label, value: next }));
  };

  return (
    <View style={styles.number}>
      <View style={styles.row}>
        <View style={styles.rowTexts}>
          <Text variant="bodyStrong">{keepEnd(label)}</Text>
          {error ? (
            // A limit is said when it is broken: «от 20 до 150» in red is the whole message.
            <Text
              variant="small"
              color="redText"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              accessibilityLabel={error}
              testID={`setting-${field.key}-error`}
            >
              {rangeText}
            </Text>
          ) : null}
        </View>
        <TextField
          accessibilityLabel={label}
          // The explanation and the range belong to the field: focusing it reads them (drawn or not), or the error.
          accessibilityHint={error ?? caption}
          value={text}
          onChangeText={(next) => form.set(field.key, next)}
          keyboardType={field.kind === 'int' ? 'number-pad' : 'decimal-pad'}
          inputMode={field.kind === 'int' ? 'numeric' : 'decimal'}
          maxLength={8}
          disabled={form.pending}
          selectTextOnFocus
          containerStyle={styles.numberField}
          inputStyle={styles.numberInput}
          right={
            <View style={styles.stepper}>
              <IconButton
                icon="minus"
                variant="ghost"
                accessibilityLabel={format(m.developer.settings.decrease, { label })}
                onPress={() => step(-1)}
                disabled={form.pending || !canStep(text, field, -1)}
                style={styles.step}
                testID={`setting-${field.key}-minus`}
              />
              <IconButton
                icon="plus"
                variant="ghost"
                accessibilityLabel={format(m.developer.settings.increase, { label })}
                onPress={() => step(1)}
                disabled={form.pending || !canStep(text, field, 1)}
                style={styles.step}
                testID={`setting-${field.key}-plus`}
              />
            </View>
          }
          testID={`setting-${field.key}`}
        />
      </View>
      {/* Under the row and not beside the field: half of an upright iPad left it a column of single words. */}
      {error || !note ? null : (
        <Text variant="small" color="textMuted" testID={`setting-${field.key}-hint`}>
          {note}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.block },
  // A tablet panel holds several groups: more air between them than between the rows of one.
  column: { gap: t.space.xl },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingBottom: t.space.sm },
  groupTitle: { flex: 1, minWidth: 0 },
  // The kit's bare switch aligns itself to the start of a column; here it is centred on the title.
  groupSwitch: { alignSelf: 'center' },
  groupHint: { paddingBottom: t.space.sm },
  field: { paddingVertical: t.space.md },
  // The card's own padding ends the group.
  lastField: { paddingBottom: 0 },
  divider: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
  // The field's own padding spaces it from its neighbours: the row is a control among controls, not a row of a list.
  pickerRow: { minHeight: t.sizes.minTouch, paddingVertical: 0 },
  number: { gap: t.space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  rowTexts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  // The value and its two 36 steppers; a value is at most six digits («100000», «0.65»).
  numberField: { width: t.sizes.control.sm * 2 + t.sizes.control.lg + t.space.xl },
  numberInput: { textAlign: 'center', fontVariant: ['tabular-nums'], paddingHorizontal: t.space.xxs },
  // Inside the field's frame: anything wider than the frame would be scrolled into view on focus (web).
  stepper: { flexDirection: 'row', alignItems: 'center', marginRight: t.space.xxxs },
  step: { width: t.sizes.control.sm, height: t.sizes.control.sm },
}));
