// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  chipsOf,
  choiceChanges,
  isMultiOptionActive,
  isOptionActive,
  splitMultiValue,
  toggleMultiValue,
  type ToolbarGroup,
} from '../src/components/list-toolbar/logic';

const SECTIONS = ['', 'homework', 'lessons', 'accounts'] as const;

describe('list toolbar: several choices in one group (site lib/list-toolbar-values.ts)', () => {
  it('splits a comma list and drops empty pieces', () => {
    assert.deepEqual(splitMultiValue(''), []);
    assert.deepEqual(splitMultiValue('homework'), ['homework']);
    assert.deepEqual(splitMultiValue('homework,lessons'), ['homework', 'lessons']);
    assert.deepEqual(splitMultiValue(' homework , ,lessons,'), ['homework', 'lessons']);
  });

  it('toggles a value and keeps the options order, whatever the order of the presses', () => {
    assert.equal(toggleMultiValue('', 'lessons', SECTIONS), 'lessons');
    assert.equal(toggleMultiValue('lessons', 'homework', SECTIONS), 'homework,lessons');
    assert.equal(toggleMultiValue('homework,lessons', 'homework', SECTIONS), 'lessons');
    assert.equal(toggleMultiValue('lessons', 'lessons', SECTIONS), '');
    assert.equal(toggleMultiValue('accounts,homework', 'lessons', SECTIONS), 'homework,lessons,accounts');
  });

  it('«Все» (the empty value) resets the choice', () => {
    assert.equal(toggleMultiValue('homework,lessons', '', SECTIONS), '');
  });

  it('drops values that are not options of the group', () => {
    assert.equal(toggleMultiValue('ghost,homework', 'lessons', SECTIONS), 'homework,lessons');
  });

  it('«Все» is active while nothing is chosen; the others while they are chosen', () => {
    assert.equal(isMultiOptionActive('', ''), true);
    assert.equal(isMultiOptionActive('homework', ''), false);
    assert.equal(isMultiOptionActive('homework,lessons', 'lessons'), true);
    assert.equal(isMultiOptionActive('homework', 'lessons'), false);
  });
});

const sectionGroup = (value: string): ToolbarGroup => ({
  key: 'section',
  legend: 'Разделы',
  multiple: true,
  value,
  options: [
    { value: '', label: 'Все' },
    { value: 'homework', label: 'Домашние задания' },
    { value: 'lessons', label: 'Занятия' },
    { value: 'accounts', label: 'Аккаунты' },
  ],
});

describe('list toolbar: chips', () => {
  it('a plain group gives one chip for a value that is not the default', () => {
    const group: ToolbarGroup = {
      key: 'sort',
      legend: 'Порядок',
      value: 'name',
      defaultValue: 'recent',
      options: [
        { value: 'recent', label: 'Сначала новые' },
        { value: 'name', label: 'По имени' },
      ],
    };
    assert.deepEqual(chipsOf([group]), [{ key: 'sort', label: 'По имени' }]);
    assert.deepEqual(chipsOf([{ ...group, value: 'recent' }]), []);
    assert.deepEqual(chipsOf([{ ...group, chip: false }]), []);
  });

  it('a multiple group gives one chip per chosen value; removing one keeps the rest', () => {
    assert.deepEqual(chipsOf([sectionGroup('homework,accounts')]), [
      { key: 'section:homework', label: 'Домашние задания', remove: { key: 'section', value: 'accounts' } },
      { key: 'section:accounts', label: 'Аккаунты', remove: { key: 'section', value: 'homework' } },
    ]);
    assert.deepEqual(chipsOf([sectionGroup('lessons')]), [{ key: 'section:lessons', label: 'Занятия', remove: { key: 'section', value: '' } }]);
    assert.deepEqual(chipsOf([sectionGroup('')]), []);
  });
});

describe('list toolbar: choosing', () => {
  it('a plain group takes the option value', () => {
    const group: ToolbarGroup = { key: 'tab', legend: 'Вкладка', value: 'all', options: [{ value: 'all', label: 'Все' }, { value: 'mine', label: 'Мои' }] };
    assert.deepEqual(choiceChanges(group, 'mine'), [{ key: 'tab', value: 'mine' }]);
  });

  it('a multiple group toggles; «Все» resets', () => {
    assert.deepEqual(choiceChanges(sectionGroup('lessons'), 'homework'), [{ key: 'section', value: 'homework,lessons' }]);
    assert.deepEqual(choiceChanges(sectionGroup('homework,lessons'), ''), [{ key: 'section', value: '' }]);
  });

  it('`clears` resets the other keys first, never the group itself', () => {
    const group: ToolbarGroup = {
      key: 'tab',
      legend: 'Вкладка',
      value: 'all',
      clears: ['filter', 'tab', 'sort'],
      options: [{ value: 'all', label: 'Все' }, { value: 'favorites', label: 'Избранные' }],
    };
    assert.deepEqual(choiceChanges(group, 'favorites'), [
      { key: 'filter', value: '' },
      { key: 'sort', value: '' },
      { key: 'tab', value: 'favorites' },
    ]);
  });

  it('`noneActive` highlights no option; a multiple group highlights by its list', () => {
    const tab: ToolbarGroup = { key: 'tab', legend: 'Вкладка', value: 'all', options: [{ value: 'all', label: 'Все' }] };
    assert.equal(isOptionActive(tab, 'all'), true);
    assert.equal(isOptionActive({ ...tab, noneActive: true }, 'all'), false);
    assert.equal(isOptionActive(sectionGroup('homework,lessons'), 'lessons'), true);
    assert.equal(isOptionActive(sectionGroup('homework,lessons'), ''), false);
    assert.equal(isOptionActive(sectionGroup(''), ''), true);
  });
});
