import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, pageTitleForRoute } from '../js/app.js';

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
  ];
  const titles = routes.map(pageTitleForRoute);
  assert.equal(new Set(titles).size, titles.length);
  for (const t of titles) {
    assert.ok(t.endsWith('| French Bread'), `expected "| French Bread" suffix in ${t}`);
  }
});
