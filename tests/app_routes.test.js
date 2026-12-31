import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, LESSONS } from '../js/scenes.js';
import { createEmptyState, completeLesson, gradeLine, planTodayQueue } from '../js/session.js';
import { parseRoute, pageTitleForRoute, computeNextExtraNew } from '../js/app.js';

test('parseRoute resolves all valid routes and falls back safely to home', () => {
  assert.deepEqual(parseRoute(''), { view: 'home' });
  assert.deepEqual(parseRoute('#/'), { view: 'home' });
  assert.deepEqual(parseRoute('#/speak/today'), { view: 'speak-today' });
  assert.deepEqual(parseRoute('#/scene/s1/speak'), { view: 'speak-scene', sceneId: 's1' });
  assert.deepEqual(parseRoute('#/replies/mix'), { view: 'replies-mix' });
  assert.deepEqual(parseRoute('#/scene/s3/replies'), { view: 'replies-scene', sceneId: 's3' });
  assert.deepEqual(parseRoute('#/pocket'), { view: 'pocket' });
  assert.deepEqual(parseRoute('#/scene/s4/pocket'), { view: 'pocket', sceneId: 's4' });
  assert.deepEqual(parseRoute('#/crib'), { view: 'crib' });

  assert.deepEqual(parseRoute('#/explore'), { view: 'explore' });
  assert.deepEqual(parseRoute('#/lesson/l3'), { view: 'lesson', lessonId: 'l3' });
  assert.deepEqual(parseRoute('#/lesson/l99'), { view: 'home' });

  // Invalid routes fall back cleanly
  assert.deepEqual(parseRoute('#/scene/s99/speak'), { view: 'home' });
  assert.deepEqual(parseRoute('#/nope'), { view: 'home' });
});

test('pageTitleForRoute produces unique front-loaded titles', () => {
  const routes = [
    { view: 'home' },
    { view: 'speak-today' },
    { view: 'speak-scene', sceneId: 's1' },
    { view: 'replies-mix' },
    { view: 'replies-scene', sceneId: 's3' },
    { view: 'pocket' },
    { view: 'pocket', sceneId: 's4' },
    { view: 'crib' },
    { view: 'explore' },
    { view: 'lesson', lessonId: 'l1' },
    { view: 'lesson', lessonId: 'l2' },
  ];
  const titles = routes.map(pageTitleForRoute);
  assert.equal(new Set(titles).size, titles.length);
  for (const t of titles) {
    assert.ok(t.endsWith('| French Bread'), `expected "| French Bread" suffix in ${t}`);
  }
});

test('computeNextExtraNew unlocks 5 unseen lines even after 10 lines done in Scene Speak first', () => {
  const day = 20800;
  let state = LESSONS.reduce((s, l) => completeLesson(s, l.id, day), createEmptyState());
  const s1Ids = LINES.filter((l) => l.sceneId === 's1').map((l) => l.id);
  for (const id of s1Ids) {
    state = gradeLine(state, id, true, day);
  }
  assert.equal(planTodayQueue(state, day, 0).length, 0);
  const nextExtra = computeNextExtraNew(state, day, 0);
  const bonusQueue = planTodayQueue(state, day, nextExtra);
  assert.equal(bonusQueue.length, 5);
  assert.ok(bonusQueue.every((id) => !s1Ids.includes(id)));
});
