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

test('cacheAllNormalAudio rejects HTTP 206 partial responses and avoids doomed runtime cache name', async (t) => {
  const origNav = globalThis.navigator;
  const origFetch = globalThis.fetch;
  t.after(() => {
    restoreGlobals();
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.fetch = origFetch;
  });

  const opened = [];
  const putCalls = [];
  const fakeCache = {
    async match() { return null; },
    async put(url, res) { putCalls.push({ url, status: res.status }); },
  };
  globalThis.caches = {
    async keys() { return []; },
    async open(name) { opened.push(name); return fakeCache; },
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { serviceWorker: undefined },
    configurable: true,
    writable: true,
  });

  await initAudio(async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      clips: { c1: { text: 'Bonjour', audioUrl: 'audio/c1.mp3', slowUrl: null } },
    }),
  }));

  // No active SW and no french-bread-audio-* cache -> must NOT open 'french-bread-audio-runtime'
  const noSwRes = await cacheAllNormalAudio();
  assert.equal(opened.includes('french-bread-audio-runtime'), false, 'must not open doomed runtime cache');
  assert.equal(noSwRes.cached, 0);
  assert.equal(noSwRes.failed, 1);
  assert.ok(typeof noSwRes.error === 'string' && noSwRes.error.length > 0);

  // Active SW via ready.active when controller is null + fetch returns 206 -> must NOT call cache.put
  const origMC = globalThis.MessageChannel;
  t.after(() => { globalThis.MessageChannel = origMC; });
  globalThis.MessageChannel = class FakeMC {
    constructor() {
      this.port1 = { onmessage: null };
      this.port2 = { __port1: this.port1 };
    }
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      serviceWorker: {
        controller: null,
        ready: Promise.resolve({
          active: {
            postMessage(_msg, ports) {
              setTimeout(() => ports[0].__port1.onmessage?.({ data: { audioCache: 'french-bread-audio-abc123' } }), 1);
            },
          },
        }),
      },
    },
    configurable: true,
    writable: true,
  });
  globalThis.fetch = async () => ({ ok: true, status: 206 });

  const partialRes = await cacheAllNormalAudio();
  assert.deepEqual(opened, ['french-bread-audio-abc123']);
  assert.equal(putCalls.length, 0, 'cache.put must not be called for HTTP 206');
  assert.equal(partialRes.failed, 1);
});

test('timeout handlers cancel underlying Audio and SpeechSynthesis playback', async (t) => {
  t.after(restoreGlobals);
  let pauseCount = 0;
  globalThis.Audio = class HangingAudio {
    constructor(src) {
      this.src = src;
      this.playbackRate = 1;
      this.preservesPitch = true;
    }
    pause() { pauseCount += 1; }
    play() { return new Promise(() => {}); }
  };
  await initAudio(async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      clips: { slow_hang: { text: 'Bonjour', audioUrl: 'audio/hang.mp3', slowUrl: null } },
    }),
  }));
  await playClip('slow_hang', { timeoutMs: 30 });
  assert.ok(pauseCount >= 1, 'hanging Audio timeout must call el.pause()');

  globalThis.Audio = origAudio;
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  const synth = makeFakeSynth([{ lang: 'fr-FR', name: 'Marie' }], () => {});
  globalThis.speechSynthesis = synth;
  await initAudio(async () => ({ ok: true, json: async () => ({ version: 1, clips: {} }) }));
  const beforeCancels = synth.cancelCount;
  await playClip('speech_hang', { text: 'Merci', timeoutMs: 30 });
  assert.ok(synth.cancelCount >= beforeCancels + 2, `expected timeout cancel, before=${beforeCancels} after=${synth.cancelCount}`);
});

test('failedUrls ignores NotAllowedError and clears on online event', async (t) => {
  const origWin = globalThis.window;
  t.after(() => {
    restoreGlobals();
    globalThis.window = origWin;
  });
  const listeners = new Map();
  globalThis.window = {
    addEventListener(name, fn) {
      listeners.set(name, [...(listeners.get(name) ?? []), fn]);
    },
  };

  let attempt = 0;
  globalThis.Audio = class FlakyAudio {
    constructor(src) { this.src = src; }
    pause() {}
    play() {
      attempt += 1;
      if (attempt === 1) return Promise.reject({ name: 'NotAllowedError' });
      if (attempt === 3) return Promise.reject(new Error('offline'));
      setTimeout(() => { this.onplay?.(); this.onended?.(); }, 1);
      return Promise.resolve();
    }
  };
  await initAudio(async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      clips: { clip_x: { text: 'Bonjour', audioUrl: 'audio/x.mp3', slowUrl: null } },
    }),
  }));

  // 1st attempt: NotAllowedError -> falls back to none/speech, must NOT blacklist
  await playClip('clip_x', { text: 'Bonjour', timeoutMs: 100 });
  // 2nd attempt: succeeds as mp3
  const r2 = await playClip('clip_x', { text: 'Bonjour', timeoutMs: 100 });
  assert.equal(r2.source, 'mp3', 'NotAllowedError must not permanently blacklist mp3');

  // 3rd attempt: network failure blacklists until 'online'
  await playClip('clip_x', { text: 'Bonjour', timeoutMs: 100 });
  for (const fn of listeners.get('online') ?? []) fn();
  const r4 = await playClip('clip_x', { text: 'Bonjour', timeoutMs: 100 });
  assert.equal(r4.source, 'mp3', 'online event must clear failedUrls');
});

test('record.js discards async onstop after clearEcho/stopAll and aborts late getUserMedia', async (t) => {
  const { startRecording, stopAll, hasLastEcho: hasEcho, clearEcho: wipeEcho } = await import('../js/record.js');
  const origNav = globalThis.navigator;
  const origMR = globalThis.MediaRecorder;
  const origURL = globalThis.URL;
  t.after(() => {
    stopAll();
    wipeEcho();
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true, writable: true });
    globalThis.MediaRecorder = origMR;
    globalThis.URL = origURL;
  });

  let trackStopped = 0;
  let resolveGUM = null;
  const fakeStream = { getTracks: () => [{ stop() { trackStopped += 1; } }] };
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      mediaDevices: {
        getUserMedia: () => new Promise((res) => { resolveGUM = res; }),
      },
    },
    configurable: true,
    writable: true,
  });
  let lastRecorder = null;
  globalThis.MediaRecorder = class DeferredMR {
    constructor() {
      this.state = 'inactive';
      this.mimeType = 'audio/webm';
      this.ondataavailable = null;
      this.onstop = null;
      lastRecorder = this;
    }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
  };
  globalThis.URL = { createObjectURL: () => 'blob:fake', revokeObjectURL: () => {} };

  // Case A: stopAll() + clearEcho() before async onstop fires
  const states = [];
  const pA = startRecording((s) => states.push(s));
  resolveGUM(fakeStream);
  await pA;
  lastRecorder.ondataavailable?.({ data: { size: 12 } });
  stopAll();
  wipeEcho();
  lastRecorder.onstop?.();
  assert.equal(hasEcho(), false, 'async onstop must not resurrect discarded echo');
  assert.equal(states.includes('stopped'), false, 'discarded onstop must not emit stopped state');

  // Case B: stopAll() before getUserMedia resolves
  const pB = startRecording(() => {});
  stopAll();
  resolveGUM(fakeStream);
  const resB = await pB;
  assert.equal(resB, null);
  assert.ok(trackStopped >= 2, 'late getUserMedia stream tracks must stop immediately');
});

