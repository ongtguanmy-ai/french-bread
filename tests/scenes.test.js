import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCALE, SCENES, LINES, REPLIES, CRIB_GROUPS,
  getAllAudioClips, getSceneById, getLineById, getReplyById,
} from '../js/scenes.js';

test('curriculum counts match spec (6 scenes, 60 lines, 24 replies, 4 crib groups)', () => {
  assert.equal(LOCALE, 'fr-FR');
  assert.equal(SCENES.length, 6);
  assert.equal(LINES.length, 60);
  assert.equal(REPLIES.length, 24);
  assert.equal(CRIB_GROUPS.length, 4);
  for (const s of SCENES) {
    assert.equal(LINES.filter((l) => l.sceneId === s.id).length, 10);
    assert.equal(REPLIES.filter((r) => r.sceneId === s.id).length, 4);
    assert.equal(getSceneById(s.id)?.id, s.id);
  }
  const cribExamples = CRIB_GROUPS.flatMap((g) => g.examples);
  assert.ok(cribExamples.length >= 18 && cribExamples.length <= 24);
});

test('all IDs are unique safe snake_case and all French text is NFC-normalized', () => {
  const safeId = /^[a-z0-9_]+$/;
  const clips = getAllAudioClips();
  assert.ok(clips.length >= 90 && clips.length <= 120, `got ${clips.length} clips`);
  const ids = new Set();
  for (const c of clips) {
    assert.match(c.id, safeId);
    assert.equal(ids.has(c.id), false, `duplicate clip id: ${c.id}`);
    ids.add(c.id);
    assert.equal(c.text, c.text.normalize('NFC'));
    assert.ok(c.voice === 'traveler' || c.voice === 'local');
  }
  for (const l of LINES) {
    assert.equal(l.fr, l.fr.normalize('NFC'));
    assert.equal(l.ttsText, l.ttsText.normalize('NFC'));
    assert.ok(l.phonetic.trim().length > 2);
    assert.equal(getLineById(l.id)?.id, l.id);
    assert.ok(getReplyById(l.replyId), `broken replyId ${l.replyId} on ${l.id}`);
  }
});

test('s1 pairs Avec ceci and Ca sera tout symmetrically in tooAlike', () => {
  const avec = REPLIES.find((r) => r.sceneId === 's1' && /Avec ceci/i.test(r.fr));
  const tout = REPLIES.find((r) => r.sceneId === 's1' && /Ça sera tout/i.test(r.fr));
  assert.ok(avec && tout);
  assert.ok(avec.tooAlike.includes(tout.id));
  assert.ok(tout.tooAlike.includes(avec.id));
  for (const r of REPLIES) {
    for (const otherId of r.tooAlike) {
      const other = getReplyById(otherId);
      assert.ok(other && other.id !== r.id);
      assert.ok(other.tooAlike.includes(r.id), `${r.id} <-> ${otherId} not symmetric`);
    }
  }
});

test('openers follow polite vous and Bonjour rule', () => {
  const hasDiacritic = /[àâæçéèêëîïôœùûüÿ]/i;
  assert.ok(LINES.some((l) => hasDiacritic.test(l.fr)));
  for (const s of ['s1', 's2', 's3', 's4', 's5']) {
    const first = LINES.find((l) => l.sceneId === s);
    assert.match(first.fr, /^Bonjour/i, `${s} first line should open with Bonjour`);
  }
  for (const item of [...LINES, ...REPLIES]) {
    assert.doesNotMatch(item.fr, /\b(tu|t'|ton|ta|tes|toi)\b/i, `unexpected informal tu in: ${item.fr}`);
  }
});
