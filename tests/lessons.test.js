import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, STARTERS, LINES, getPhraseById, getAllAudioClips } from '../js/scenes.js';
import {
  createEmptyState, readState, encodeBackup, decodeBackup, gradeLine, planTodayQueue,
  nextLesson, completeLesson, planLesson, pickMeaningChoices, BACKUP_PREFIX,
} from '../js/session.js';

const DAY = 20800;

test('eight lessons of 5 or 6 phrases, each phrase real, voiced, and taught once', () => {
  assert.equal(LESSONS.length, 8);
  const clips = new Map(getAllAudioClips().map((c) => [c.id, c]));
  const ids = LESSONS.flatMap((l) => l.phrases);
  assert.equal(new Set(ids).size, ids.length);
  for (const l of LESSONS) assert.ok(l.phrases.length === 5 || l.phrases.length === 6, l.id);
  for (const id of ids) {
    const p = getPhraseById(id);
    assert.ok(p?.fr && p.en && p.phonetic, id);
    assert.equal(clips.get(id)?.text, p.ttsText, `${id} must play its own words`);
  }
  for (const s of STARTERS) assert.ok(ids.includes(s.id), `${s.id} is never taught`);
});

test('a lesson teaches every phrase before testing it, and tests all of them', () => {
  for (const l of LESSONS) {
    const steps = planLesson(l.id);
    for (const id of l.phrases) {
      assert.deepEqual(
        steps.filter((s) => s.id === id).map((s) => s.kind),
        ['listen', 'repeat', 'recognise', 'say'],
      );
    }
  }
});

test('meaning choices are three different meanings with one right answer', () => {
  for (const l of LESSONS) {
    for (const id of l.phrases) {
      for (let seed = 1; seed <= 10; seed += 1) {
        const choices = pickMeaningChoices(id, l.id, seed);
        assert.equal(new Set(choices.map((c) => c.en)).size, 3);
        assert.deepEqual(choices.filter((c) => c.correct).map((c) => c.id), [id]);
      }
    }
  }
});

test('daily practice only revises met lines until every lesson is done', () => {
  let state = createEmptyState();
  assert.deepEqual(planTodayQueue(state, DAY), []);
  assert.deepEqual(planTodayQueue(state, DAY, 5), []);
  state = gradeLine(state, LINES[3].id, true, DAY);
  assert.deepEqual(planTodayQueue(state, DAY + 1), [LINES[3].id]);

  for (const l of LESSONS) {
    assert.equal(nextLesson(state), l);
    state = completeLesson(state, l.id, DAY);
  }
  assert.equal(nextLesson(state), null);
  assert.equal(planTodayQueue(state, DAY + 1).length, 6);
});

test('lesson progress survives save and backup, and older backups still restore', () => {
  const state = completeLesson(createEmptyState(), 'l1', DAY);
  assert.deepEqual(readState(JSON.stringify(state)).lessons, { l1: DAY });
  assert.deepEqual(decodeBackup(encodeBackup(state)).state.lessons, { l1: DAY });
  assert.deepEqual(readState({ lessons: { l1: 'x', l99: DAY } }).lessons, {});
  assert.equal(completeLesson(state, 'l99', DAY), state);

  const old = { v: 1, lines: { s1_baguette: { box: 1, due: DAY, first: DAY } }, replies: {}, pins: [] };
  const restored = decodeBackup(BACKUP_PREFIX + Buffer.from(JSON.stringify(old)).toString('base64url'));
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.state.lessons, {});
  assert.equal(restored.state.lines.s1_baguette.box, 1);
});
