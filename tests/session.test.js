import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, REPLIES, LESSONS } from '../js/scenes.js';
import {
  STATE_KEY, PREFS_KEY, BACKUP_PREFIX, NEW_PER_DAY, GAPS,
  today, createEmptyState, readState, loadState, saveState,
  loadPrefs, savePrefs, planTodayQueue, planSceneSpeakQueue,
  gradeLine, planReplyRound, pickReplyChoices, gradeReply,
  togglePin, normalizeForSearch, filterPocketItems,
  sceneStats, overallStats, encodeBackup, decodeBackup, completeLesson,
} from '../js/session.js';

test('constants match spec', () => {
  assert.equal(STATE_KEY, 'frb1-state');
  assert.equal(PREFS_KEY, 'frb1-prefs');
  assert.equal(BACKUP_PREFIX, 'FRB1.');
  assert.equal(NEW_PER_DAY, 5);
  assert.deepEqual(GAPS, [1, 2, 4, 7]);
});

const allLessonsDone = (day) => LESSONS.reduce((s, l) => completeLesson(s, l.id, day), createEmptyState());

test('planTodayQueue orders due lines before new and supports +5 cram bonus', () => {
  const day = 20800;
  let state = allLessonsDone(day);
  assert.equal(planTodayQueue(state, day).length, 5);

  // Start 5 new lines today -> 0 fresh left, 0 due (all scheduled in future)
  const firstFive = planTodayQueue(state, day);
  for (const id of firstFive) {
    state = gradeLine(state, id, true, day);
  }
  assert.equal(planTodayQueue(state, day).length, 0);

  // Cramming override unlocks 5 more new lines
  const bonus = planTodayQueue(state, day, 5);
  assert.equal(bonus.length, 5);
  assert.ok(bonus.every((id) => !firstFive.includes(id)));

  // Next day: firstFive are all due (gap = 1), followed by 5 fresh lines
  const nextDayQueue = planTodayQueue(state, day + 1);
  assert.equal(nextDayQueue.length, 10);
  assert.deepEqual(nextDayQueue.slice(0, 5), firstFive);
});

test('planSceneSpeakQueue unlocks all 10 lines freely while saving SRS progress', () => {
  const day = 20800;
  let state = createEmptyState();
  for (const id of planTodayQueue(state, day)) {
    state = gradeLine(state, id, true, day);
  }
  const s1Queue = planSceneSpeakQueue('s1');
  assert.equal(s1Queue.length, 10);
  assert.ok(s1Queue.every((id) => id.startsWith('s1_')));
  state = gradeLine(state, s1Queue[9], true, day);
  assert.equal(state.lines[s1Queue[9]].box, 1);
  assert.equal(state.lines[s1Queue[9]].due, day + 1);
});

test('gradeLine advances through [1, 2, 4, 7], caps at box 4, and resets on miss', () => {
  const day = 20800;
  let state = createEmptyState();
  const id = LINES[0].id;

  state = gradeLine(state, id, true, day);
  assert.deepEqual(state.lines[id], { box: 1, due: day + 1, first: day });

  state = gradeLine(state, id, true, day + 1);
  assert.deepEqual(state.lines[id], { box: 2, due: day + 3, first: day });

  state = gradeLine(state, id, true, day + 3);
  assert.deepEqual(state.lines[id], { box: 3, due: day + 7, first: day });

  state = gradeLine(state, id, true, day + 7);
  assert.deepEqual(state.lines[id], { box: 4, due: day + 14, first: day });

  // Capped at box 4
  state = gradeLine(state, id, true, day + 14);
  assert.equal(state.lines[id].box, 4);
  assert.equal(state.lines[id].due, day + 21);

  // Miss resets box to 0 and keeps due today
  state = gradeLine(state, id, false, day + 15);
  assert.deepEqual(state.lines[id], { box: 0, due: day + 15, first: day });
});

test('planReplyRound and pickReplyChoices honor counts, weak-first order, and tooAlike exclusions', () => {
  const day = 20800;
  let state = createEmptyState();

  assert.equal(planReplyRound(state, { sceneId: 's1' }).length, 4);
  assert.equal(planReplyRound(state).length, 8);

  // Grade two replies strongly and one weakly; weak/unseen should precede strong
  state = gradeReply(state, 'r1_sur_place', true, day);
  state = gradeReply(state, 'r1_sur_place', true, day);
  state = gradeReply(state, 'r1_avec_ceci', false, day);
  const s1Round = planReplyRound(state, { sceneId: 's1' });
  assert.equal(s1Round.at(-1), 'r1_sur_place');
  assert.ok(s1Round.indexOf('r1_avec_ceci') < s1Round.indexOf('r1_sur_place'));

  // Distractor constraints across every reply and multiple seeds
  for (const r of REPLIES) {
    for (let seed = 1; seed <= 5; seed += 1) {
      const choices = pickReplyChoices(r.id, seed);
      assert.equal(choices.length, 3);
      assert.equal(choices.filter((c) => c.correct).length, 1);
      const ids = new Set(choices.map((c) => c.id));
      assert.equal(ids.size, 3);
      for (const banned of r.tooAlike) {
        assert.equal(ids.has(banned), false, `${r.id} leaked tooAlike ${banned}`);
      }
    }
  }
});

test('sceneStats tracks practised (box >= 1), sticking (box >= 2), and caught (correct >= 2)', () => {
  const day = 20800;
  let state = createEmptyState();
  state = gradeLine(state, 's1_bonjour_cafe', true, day); // box 1 -> practised only
  state = gradeLine(state, 's1_baguette', true, day);
  state = gradeLine(state, 's1_baguette', true, day); // box 2 -> practised & sticking
  state = gradeReply(state, 'r1_sur_place', true, day); // correct 1
  state = gradeReply(state, 'r1_avec_ceci', true, day);
  state = gradeReply(state, 'r1_avec_ceci', true, day); // correct 2 -> caught
  state = togglePin(state, 's1_baguette');
  state = togglePin(state, 'r1_sur_place');

  assert.deepEqual(sceneStats(state, 's1'), {
    totalLines: 10,
    practised: 2,
    sticking: 1,
    totalReplies: 4,
    caught: 1,
  });
  assert.equal(overallStats(state).pinnedCount, 2);
});

test('Pocket search is accent-insensitive, punctuation-free, regex-safe, and supports speaker & pin filters', () => {
  let state = createEmptyState();
  assert.equal(filterPocketItems(state).length, 84);
  assert.equal(filterPocketItems(state, { speaker: 'traveler' }).length, 60);
  assert.equal(filterPocketItems(state, { speaker: 'local' }).length, 24);

  assert.equal(normalizeForSearch('Café crème'), 'cafe creme');
  assert.equal(normalizeForSearch("L'addition, s'il vous plaît."), 'laddition sil vous plait');

  const cafe = filterPocketItems(state, { query: 'cafe' });
  assert.ok(cafe.some((i) => i.id === 's1_bonjour_cafe'));

  const addition = filterPocketItems(state, { query: 'laddition' });
  assert.ok(addition.some((i) => i.id === 's2_laddition'));

  const ou = filterPocketItems(state, { query: 'ou' });
  assert.ok(ou.some((i) => i.fr.includes('Où')));

  // Regex metacharacters must never throw
  for (const q of ['?', '(', '[.*', '\\', '+', '$']) {
    const res = filterPocketItems(state, { query: q });
    assert.ok(Array.isArray(res));
  }

  // Pins work for both line IDs and reply IDs
  state = togglePin(state, 's1_bonjour_cafe');
  state = togglePin(state, 'r2_reserve');
  assert.equal(filterPocketItems(state, { pinnedOnly: true }).length, 2);
  state = togglePin(state, 'r2_reserve');
  assert.equal(filterPocketItems(state, { pinnedOnly: true }).length, 1);
});

test('FRB1 backup codec rejects malformed/hostile inputs cleanly and localStorage failures do not throw', () => {
  const day = today(new Date(2026, 11, 31));
  let state = createEmptyState();
  state = gradeLine(state, 's1_bonjour_cafe', true, day);
  state = gradeReply(state, 'r1_sur_place', true, day);
  state = togglePin(state, 'r1_sur_place');

  const encoded = encodeBackup(state);
  assert.ok(encoded.startsWith('FRB1.'));
  const decoded = decodeBackup(encoded);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.state, state);

  const badInputs = [
    '',
    'MGG1.abc',
    'FRB1.!!!not-base64!!!',
    `FRB1.${btoa('not-json')}`,
    `FRB1.${btoa(JSON.stringify({ v: 99, lines: {}, replies: {}, pins: [] }))}`,
    `FRB1.${btoa(JSON.stringify({ v: 1, lines: 'nope', replies: {}, pins: [] }))}`,
    `FRB1.${btoa(JSON.stringify({ v: 1, lines: { s1_bonjour_cafe: { box: 99, due: 1, first: 1 } }, replies: {}, pins: [] }))}`,
    `FRB1.${btoa(JSON.stringify({ v: 1, lines: {}, replies: { r1_sur_place: { box: 1, seen: 1, correct: 5, lastSeen: 1 } }, pins: [] }))}`,
    `FRB1.${btoa(JSON.stringify({ v: 1, lines: {}, replies: {}, pins: [123] }))}`,
    null,
    undefined,
  ];
  for (const bad of badInputs) {
    const res = decodeBackup(bad);
    assert.equal(res.ok, false, `should reject ${String(bad)}`);
    assert.ok(typeof res.error === 'string' && res.error.length > 0);
  }

  // Throwing private-mode localStorage proxy
  const brokenStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  assert.deepEqual(loadState(brokenStorage), createEmptyState());
  assert.equal(saveState(state, brokenStorage), false);
  assert.deepEqual(loadPrefs(brokenStorage), { sfx: true });
  assert.equal(savePrefs({ sfx: false }, brokenStorage), false);
  assert.deepEqual(readState('{broken json'), createEmptyState());
});

test('fuzz: 200 simulated learners over 20 days stay valid and round-trip cleanly', () => {
  let seed = 1337;
  const rand = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let learner = 0; learner < 200; learner += 1) {
    let state = createEmptyState();
    for (let d = 0; d < 20; d += 1) {
      const day = 20800 + d;
      const q = planTodayQueue(state, day, rand() > 0.8 ? 5 : 0);
      assert.equal(new Set(q).size, q.length);
      for (const id of q) {
        state = gradeLine(state, id, rand() > 0.25, day);
        const entry = state.lines[id];
        assert.ok(entry.box >= 0 && entry.box <= 4);
      }
      const rRound = planReplyRound(state, { count: 4 });
      for (const rid of rRound) {
        state = gradeReply(state, rid, rand() > 0.3, day);
      }
      if (rand() > 0.7) {
        state = togglePin(state, LINES[Math.floor(rand() * LINES.length)].id);
      }
    }
    const decoded = decodeBackup(encodeBackup(state));
    assert.equal(decoded.ok, true);
    assert.deepEqual(decoded.state, state);
  }
});
