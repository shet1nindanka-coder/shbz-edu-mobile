/**
 * Canonical type catalogue of the app (docs/spec/00-unified-contract.md §1).
 * Feature folders import from `@/api/types` (or `@/api`) and never re-declare these shapes.
 *
 * Files by owner: primitives (§1.1) · entities (§1.2) · shared (§1.3) · shell (§1.4.1, owner 01) ·
 * student-study (§1.4.2, 02) · student-homework-lesson (§1.4.3, 03) · teacher-students (§1.4.4, 04) ·
 * developer-accounts (§1.4.5, 04 S9) · planner (§1.4.6, 05) · calls, stats (§1.4.7, 06; 92 R1; stats replaced by
 * 96 R32) · content (§1.4.8, 07) · developer (§1.4.9, 07) · server-monitor (94 R24) · board (the lesson
 * whiteboard, 94 R6; re-exports the types of `@/domain/whiteboard*`) · lesson-calls (the lesson video call, 96 R6;
 * re-exports the types of `@/domain/lesson-call`) · legal, consent (100 §7.3; legal re-exports the types of `@/lib/legal`) · limits (§2.14, 09 §1.7).
 */
export * from "./primitives";
export * from "./entities";
export * from "./shared";
export * from "./shell";
export * from "./student-study";
export * from "./student-homework-lesson";
export * from "./teacher-students";
export * from "./developer-accounts";
export * from "./planner";
export * from "./calls";
export * from "./stats";
export * from "./content";
export * from "./developer";
export * from "./server-monitor";
export * from "./board";
export * from "./lesson-calls";
export * from "./legal";
export * from "./consent";
export * from "./limits";
