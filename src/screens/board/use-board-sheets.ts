// The sheets of the whiteboard for everything that is drawn round them (docs/spec/101-sync-contract.md §4.3): the islands, the list of sheets and the notes
// read this and never the engine or the store of following. «Новый лист» and the two calls of a leader are requests, not ops: never queued, never repeated by
// themselves (101 R17).
import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';

import { failedActionText, isNetworkError, useApi } from '@/api';
import { canDrawOnWhiteboard, whiteboardPagesFor, type WhiteboardCall, type WhiteboardRole, type WhiteboardState } from '@/domain/whiteboard';
import { isForeignSheet, ownSheets, sheetNames } from '@/domain/whiteboard-owners';
import { format, useI18n, type Dictionary } from '@/i18n';

import type { BoardEngine } from './board-engine';
import type { BoardFollow, BoardFollowState } from './board-follow';
import { PAGE_TAP_GUARD_MS, onlinePeople, sheetOfPerson, type BoardMemberAt, type BoardPerson } from './board-logic';

/** The sheet that is open, as it is spoken: «Лист 4 из 6: Полина М.»; one to one — its number. */
export function sheetLabel({ names, page, pageCount }: Pick<BoardSheets, 'names' | 'page' | 'pageCount'>, t: Pick<Dictionary['whiteboard'], 'actions' | 'sheets'>): string {
  const at = { n: page + 1, total: Math.max(1, pageCount) };
  return names ? format(t.sheets.pageLabel, { ...at, name: names[page] ?? '' }) : format(t.actions.pageLabel, at);
}

/** Everything the islands, the list and the notes need to know of the sheets. */
export type BoardSheets = {
  /** null — one to one: numbers do. */
  names: readonly string[] | null;
  page: number;
  pageCount: number;
  /** Another pupil's sheet is open. */
  foreign: boolean;
  /** «Мой лист»: where it leads (the last of his he was on, else the first); null — he has none, or staff. */
  mine: number | null;
  onMine: boolean;
  /** A pupil who does not follow, and a leader is on the board: on which sheet he is, and whether it is this one. */
  teacher: { page: number; here: boolean } | null;
  follows: boolean;
  /** The limit for this viewer, for its words; `canAdd` is false at it, while locked, closed, or while one is on its way. */
  limit: number;
  canAdd: boolean;
  adding: boolean;
  /** Everybody but the viewer, once each, with the sheet he is on; null — he has not said. */
  people: readonly (BoardPerson & { page: number | null })[];
  go(page: number): void;
  goMine(): void;
  /** Follow again, at once at his place. Also the press on the lit eye, which ends it. */
  toggleTeacher(): void;
  /** «Новый лист». `island` — «+» of the top row: right after a turn it does nothing, it has come to stand where «›» was. A row of a list is pressed on purpose. */
  add(from: 'island' | 'list'): void;
  /** Leaders. */
  call(to: WhiteboardCall): void;
};

export function useBoardSheets(input: {
  lessonId: string;
  engine: BoardEngine;
  follow: BoardFollow;
  led: BoardFollowState;
  state: WhiteboardState;
  closed: boolean;
  role: WhiteboardRole;
  userId: string;
  members: readonly BoardMemberAt[];
  onToast: (text: string) => void;
  /** Another sheet has come by his own hand: turned to, or just added. */
  onTurned: (page: number) => void;
}): BoardSheets {
  const { lessonId, engine, follow, led, state, closed, role, userId, members, onToast, onTurned } = input;
  const api = useApi();
  const { dict, m } = useI18n();
  const { page, following, ownSheet } = led;
  const student = role === 'student';

  const adding = useMutation({
    mutationFn: () => api.board.addPage(lessonId, { clientId: engine.clientId }),
    onSuccess: (added) => {
      engine.addSheet(added);
      follow.go(added.page, () => onTurned(added.page));
    },
    onError: (error) => {
      onToast(failedActionText(error, m.board.notDone.addPage));
      // Only the answer may have been lost: then the sheet is there.
      if (isNetworkError(error)) engine.requestSnapshot();
    },
    onSettled: () => {
      onItsWay.current = false;
    },
  });
  /** Two presses in one frame are one sheet: it cannot be deleted. */
  const onItsWay = useRef(false);

  const calling = useMutation({
    mutationFn: (call: { to: WhiteboardCall; page: number }) => api.board.callStudents(lessonId, { clientId: engine.clientId, ...call }),
    onError: (error) => onToast(failedActionText(error, m.board.notDone.call)),
  });

  const limit = whiteboardPagesFor(role, state.owners);
  const canAdd = !closed && canDrawOnWhiteboard(role, state) && !adding.isPending && state.pageCount < limit;
  const mine = student ? (ownSheet ?? ownSheets(state.owners, userId)[0] ?? null) : null;
  const isLed = members.some((member) => member.role === 'leader' && member.userId !== userId);
  const people = onlinePeople(members, userId)
    .filter((person) => !person.self)
    .map((person) => ({ ...person, page: sheetOfPerson(members, person.userId) }));

  const go = (next: number) => {
    follow.go(next, () => onTurned(next));
  };

  return {
    names: sheetNames(state.owners, state.pageCount, dict.whiteboard.sheets.common),
    page,
    pageCount: state.pageCount,
    foreign: isForeignSheet(role, userId, state, page),
    mine,
    onMine: state.owners[page]?.id === userId,
    teacher: student && following === null && isLed ? { page: state.teacherPage, here: state.teacherPage === page } : null,
    follows: following === 'leaders',
    limit,
    canAdd,
    adding: adding.isPending,
    people,
    go,
    // Led to one of his own, he chooses that one.
    goMine: () => {
      if (mine !== null) go(state.owners[page]?.id === userId ? page : mine);
    },
    toggleTeacher: () => follow.toggleTeacher(),
    add: (from) => {
      // Right after a turn the press on «+» is the second touch of «›». Not so in the list: a teacher who turned a moment ago made «Новый лист» do nothing.
      if (!canAdd || onItsWay.current || (from === 'island' && follow.sinceTurn < PAGE_TAP_GUARD_MS)) return;
      onItsWay.current = true;
      adding.mutate();
    },
    call: (to) => {
      // He calls from this device: this is where the teacher is now, even if the other one has turned last.
      if (to === 'teacher' && !closed && state.teacherPage !== page) engine.sendState({ teacherPage: page });
      calling.mutate({ to, page });
    },
  };
}
