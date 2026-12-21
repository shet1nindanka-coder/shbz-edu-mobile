// Ported from the site (tests/file-access.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { UserRole } from "@/domain/enums";
import { canAccessStoredFile, isPlausibleFileId, summarizeStoredFileAccess } from "@/domain/file-access";

test("учитель видит файлы тем/банка и свои загрузки", () => {
  const teacher = { id: "teacher-1", role: UserRole.TEACHER };

  // Файл банка ответов — общий контент.
  assert.equal(
    canAccessStoredFile(teacher, {
      uploadedById: "teacher-2",
      counts: { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 3, checkPhotoEntries: 0 }
    }),
    true
  );

  // Своя загрузка, ещё никуда не привязанная.
  assert.equal(
    canAccessStoredFile(teacher, {
      uploadedById: "teacher-1",
      counts: { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 0, checkPhotoEntries: 0 }
    }),
    true
  );
});

test("учитель НЕ получает чужое фото решения через общий доступ (SEC-003)", () => {
  // Фото решения ученика: не тема и не своя загрузка — общий канал закрыт,
  // принадлежность ученика учителю проверяется отдельным запросом в роуте.
  assert.equal(
    canAccessStoredFile(
      { id: "teacher-2", role: UserRole.TEACHER },
      {
        uploadedById: "student-1",
        counts: { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 0, checkPhotoEntries: 1 }
      }
    ),
    false
  );
});

test("student can access files attached to topic theory or homework", () => {
  const student = { id: "student-1", role: UserRole.STUDENT };

  assert.equal(
    canAccessStoredFile(student, {
      uploadedById: "teacher-1",
      counts: {
        theoryForTopics: 1,
        homeworkForTopics: 0,
        answersForTopics: 0,
        answerForNumberEntries: 0,
        checkPhotoEntries: 0
      }
    }),
    true
  );

  assert.equal(
    canAccessStoredFile(student, {
      uploadedById: "teacher-1",
      counts: {
        theoryForTopics: 0,
        homeworkForTopics: 2,
        answersForTopics: 0,
        answerForNumberEntries: 0,
        checkPhotoEntries: 0
      }
    }),
    true
  );
});

test("student cannot access answer-only or unattached files", () => {
  const student = { id: "student-1", role: UserRole.STUDENT };

  assert.equal(
    canAccessStoredFile(student, {
      uploadedById: "teacher-1",
      counts: {
        theoryForTopics: 0,
        homeworkForTopics: 0,
        answersForTopics: 0,
        answerForNumberEntries: 1,
        checkPhotoEntries: 0
      }
    }),
    false
  );

  assert.equal(
    canAccessStoredFile(student, {
      uploadedById: "teacher-1",
      counts: {
        theoryForTopics: 0,
        homeworkForTopics: 0,
        answersForTopics: 0,
        answerForNumberEntries: 0,
        checkPhotoEntries: 1
      }
    }),
    false
  );
});

test("summarizeStoredFileAccess exposes grep-friendly reference counters", () => {
  const result = summarizeStoredFileAccess({
    uploadedById: "teacher-1",
    counts: {
      theoryForTopics: 2,
      homeworkForTopics: 1,
      answersForTopics: 5,
      answerForNumberEntries: 4,
      checkPhotoEntries: 3
    }
  });

  assert.deepEqual(result, {
    uploadedById: "teacher-1",
    theoryTopicCount: 2,
    homeworkTopicCount: 1,
    answersTopicCount: 5,
    answerEntryCount: 4,
    checkPhotoEntryCount: 3
  });
});

test("разработчик видит всё: фото решений, ответы, чужие загрузки", () => {
  const developer = { id: "developer-1", role: UserRole.DEVELOPER };

  for (const counts of [
    { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 0, checkPhotoEntries: 1 },
    { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 1, checkPhotoEntries: 0 },
    { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 0, answerForNumberEntries: 0, checkPhotoEntries: 0 }
  ]) {
    assert.equal(canAccessStoredFile(developer, { uploadedById: "student-1", counts }), true);
  }
});

test("файл ответов темы: учителю можно, ученику нельзя", () => {
  const answersFile = {
    uploadedById: "developer-1",
    counts: { theoryForTopics: 0, homeworkForTopics: 0, answersForTopics: 1, answerForNumberEntries: 0, checkPhotoEntries: 0 }
  };

  assert.equal(canAccessStoredFile({ id: "teacher-1", role: UserRole.TEACHER }, answersFile), true);
  assert.equal(canAccessStoredFile({ id: "student-1", role: UserRole.STUDENT }, answersFile), false);
});

test("id файла из адреса: управляющие символы и слишком длинные строки отсекаются до базы", () => {
  assert.equal(isPlausibleFileId("cmxfv08wh0007ihad18tcb9el"), true);
  assert.equal(isPlausibleFileId("seed-theory-file_1"), true);
  assert.equal(isPlausibleFileId("\u0000"), false);
  assert.equal(isPlausibleFileId("abc\u0000def"), false);
  assert.equal(isPlausibleFileId("abc\ndef"), false);
  assert.equal(isPlausibleFileId("\u007f"), false);
  assert.equal(isPlausibleFileId(""), false);
  assert.equal(isPlausibleFileId("a".repeat(128)), true);
  assert.equal(isPlausibleFileId("a".repeat(129)), false);
});
