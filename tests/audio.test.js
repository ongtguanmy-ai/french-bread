import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initAudio, playClip, stopAudio, getClipSource, getAudioStatus,
  getManifestClips, getOfflineAudioStatus, cacheAllNormalAudio, playSfx,
} from '../js/audio.js';
import { isMicSupported, hasLastEcho, clearEcho } from '../js/record.js';

const origAudio = globalThis.Audio;
const origSynth = globalThis.speechSynthesis;
const origUtterance = globalThis.SpeechSynthesisUtterance;
const origCaches = globalThis.caches;

function restoreGlobals() {
  stopAudio();
  globalThis.Audio = origAudio;
  globalThis.speechSynthesis = origSynth;
  globalThis.SpeechSynthesisUtterance = origUtterance;
  globalThis.caches = origCaches;
}

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.lang = '';
    this.rate = 1;
    this.voice = null;
    this.onstart = null;
    this.onend = null;
    this.onerror = null;
  }
}

function makeFakeSynth(voices, speakImpl) {
  let cancelCount = 0;
  const spoken = [];
  return {
    get cancelCount() { return cancelCount; },
    spoken,
    getVoices: () => voices,
    addEventListener: () => {},
    removeEventListener: () => {},
    cancel() { cancelCount += 1; },
    speak(utt) {
      spoken.push(utt);
      speakImpl(utt);
    },
  };
}

test('empty manifest and 404 fetch resolve gracefully without throwing', async (t) => {
  t.after(restoreGlobals);
  await initAudio(async () => ({ ok: false, status: 404, json: async () => ({}) }));
  assert.equal(getAudioStatus().manifestLoaded, false);
  assert.equal(getAudioStatus().mp3Count, 0);
  assert.equal(getClipSource('s1_bonjour_cafe'), 'speech');

  await initAudio(async () => ({
    ok: true,
    json: async () => ({ version: 1, locale: 'fr-FR', clips: {} }),
  }));
  assert.equal(getAudioStatus().manifestLoaded, true);
  assert.equal(getAudioStatus().mp3Count, 0);
  assert.deepEqual(getManifestClips(), {});
});

test('unsafe manifest URLs are rejected and fall back to speech', async (t) => {
  t.after(restoreGlobals);
  await initAudio(async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      clips: {
        bad_abs: { text: 'Bonjour', audioUrl: '/audio/bad.mp3', slowUrl: null },
        bad_ext: { text: 'Bonjour', audioUrl: 'https://evil.example/x.mp3', slowUrl: null },
        bad_up: { text: 'Bonjour', audioUrl: '../x.mp3', slowUrl: null },
        good_rel: { text: 'Bonjour', audioUrl: 'audio/good.mp3', slowUrl: 'audio/good_slow.mp3', stale: true },
      },
    }),
  }));
  assert.equal(getClipSource('bad_abs'), 'speech');
  assert.equal(getClipSource('bad_ext'), 'speech');
  assert.equal(getClipSource('bad_up'), 'speech');
  assert.equal(getClipSource('good_rel'), 'mp3');
  assert.equal(getAudioStatus().mp3Count, 1);
  assert.equal(getAudioStatus().staleCount, 1);
});

test('voice cascade prefers fr-FR over fr-CA over fr-BE over fr-CH over fr', async (t) => {
  t.after(restoreGlobals);
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  const order = [
    ['fr', 'fr-CH', 'fr-BE', 'fr-CA', 'fr-FR'],
    ['fr', 'fr-CH', 'fr-BE', 'fr-CA'],
    ['fr', 'fr-CH', 'fr-BE'],
    ['fr', 'fr-CH'],
    ['fr'],
  ];
  for (const langs of order) {
    const voices = langs.map((lang) => ({ lang, name: `Voice-${lang}` }));
    globalThis.speechSynthesis = makeFakeSynth(voices, (utt) => {
      setTimeout(() => { utt.onstart?.(); utt.onend?.(); }, 1);
    });
    await initAudio(async () => ({ ok: true, json: async () => ({ version: 1, clips: {} }) }));
    assert.equal(getAudioStatus().selectedVoiceLang, langs.at(-1));
  }
});

test('rapid playClip calls cancel prior clip cleanly via monotonic token', async (t) => {
  t.after(restoreGlobals);
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  const synth = makeFakeSynth([{ lang: 'fr-FR', name: 'Marie' }], (utt) => {
    if (utt.text === 'Second') {
      setTimeout(() => { utt.onstart?.(); utt.onend?.(); }, 5);
    }
  });
  globalThis.speechSynthesis = synth;
  await initAudio(async () => ({ ok: true, json: async () => ({ version: 1, clips: {} }) }));

  let firstEnded = 0;
  let secondFallback = 0;
  const p1 = playClip('a', { text: 'First', onEnd: () => { firstEnded += 1; }, timeoutMs: 200 });
  const p2 = playClip('b', {
    text: 'Second',
    onFallback: () => { secondFallback += 1; },
    timeoutMs: 200,
  });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.ok(synth.cancelCount >= 1);
  assert.equal(r1.source, 'none');
  assert.equal(r2.source, 'speech');
  assert.equal(firstEnded, 0);
  assert.equal(secondFallback, 1);
});

test('hung speechSynthesis resolves cleanly on safety timeout with onEnd called once', async (t) => {
  t.after(restoreGlobals);
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  globalThis.speechSynthesis = makeFakeSynth([{ lang: 'fr-FR', name: 'Marie' }], () => {
    // Deliberately never fires onend or onerror
  });
  await initAudio(async () => ({ ok: true, json: async () => ({ version: 1, clips: {} }) }));

  let endCount = 0;
  const start = Date.now();
  const res = await playClip('hung', {
    text: 'Bonjour',
    slow: true,
    timeoutMs: 40,
    onEnd: () => { endCount += 1; },
  });
  assert.equal(res.source, 'speech');
  assert.equal(endCount, 1);
  assert.ok(Date.now() - start >= 30 && Date.now() - start < 500);
  assert.equal(globalThis.speechSynthesis.spoken[0].rate, 0.72);
});

test('slow MP3 prefers slowUrl and falls back to pitch-preserved 0.75x when slowUrl is missing', async (t) => {
  t.after(restoreGlobals);
  const instances = [];
  globalThis.Audio = class FakeAudio {
    constructor(src) {
      this.src = src;
      this.playbackRate = 1;
      this.preservesPitch = false;
      this.onended = null;
      this.onerror = null;
      this.onplay = null;
      instances.push(this);
    }
    pause() {}
    play() {
      setTimeout(() => { this.onplay?.(); this.onended?.(); }, 1);
      return Promise.resolve();
    }
  };
  await initAudio(async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      clips: {
        with_slow: { text: 'Bonjour', audioUrl: 'audio/a.mp3', slowUrl: 'audio/a_slow.mp3' },
        no_slow: { text: 'Merci', audioUrl: 'audio/b.mp3', slowUrl: null },
      },
    }),
  }));

  const r1 = await playClip('with_slow', { slow: true, timeoutMs: 200 });
  assert.equal(r1.source, 'mp3');
  assert.equal(instances[0].src, './audio/a_slow.mp3');
  assert.equal(instances[0].playbackRate, 1);

  const r2 = await playClip('no_slow', { slow: true, timeoutMs: 200 });
  assert.equal(r2.source, 'mp3');
  assert.equal(instances[1].src, './audio/b.mp3');
  assert.equal(instances[1].playbackRate, 0.75);
  assert.equal(instances[1].preservesPitch, true);
});

test('offline cache helper and record.js fail gracefully in Node', async (t) => {
  t.after(restoreGlobals);
  await initAudio(async () => ({
    ok: true,
    json: async () => ({ version: 1, clips: {} }),
  }));
  const status = await getOfflineAudioStatus();
  assert.equal(status.total, 0);
  assert.equal(status.available, false);
  const res = await cacheAllNormalAudio();
  assert.deepEqual(res, { cached: 0, total: 0, failed: 0 });
  assert.doesNotThrow(() => playSfx('chime', false));
  assert.equal(isMicSupported(), false);
  assert.equal(hasLastEcho(), false);
  assert.doesNotThrow(() => clearEcho());
});
