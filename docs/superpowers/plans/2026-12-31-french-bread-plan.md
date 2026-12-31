# French Bread Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build French Bread, a vibrant, offline-first, adults-only Parisian French (`fr-FR`) conversation PWA in `ongtguanmy-ai/french-bread` with a deterministic Claude ElevenLabs MCP audio handoff.

**Architecture:** Zero-build static ES-module PWA (`index.html`, `check.html`, `style.css`, modular `js/*.js`) with Boulangerie & Cobalt Day/Night tokens, self-hosted OFL fonts, bespoke Parisian inline SVGs, two isolated `french-bread-*` service worker caches, and Python build/audio-sync CLIs.

**Tech Stack:** Vanilla HTML5/CSS3/ES2022 modules, Node 22 built-in `node --test`, Python 3.12 (`unittest`, Playwright Chromium), Fontsource OFL WOFF2 fonts (`Playfair Display` + `Plus Jakarta Sans`).

**Spec:** `docs/superpowers/specs/2026-12-31-french-bread-design.md`

## Global Constraints

- Target language `fr-FR` (polite *vous* and *Bonjour* / *Bonsoir* rule on counter/service openers); UI copy British English (`en-GB`).
- Mobile-first `390×844` and desktop `1280×800`, zero horizontal overflow, zero external runtime CDN requests.
- Subpath-safe relative asset paths only (zero leading `/` in HTML, CSS, JS, manifests, or `sw.js`) so `/` and `/french-bread/` behave identically.
- Origin isolation: two SW caches (`french-bread-shell-<shellHash>`, `french-bread-audio-<audioHash>`) pruning only stale `french-bread-*` caches on `activate`; `localStorage` keys `frb1-state`, `frb1-prefs`, `frb1-theme`; backup prefix `FRB1.`.
- Palette — Boulangerie & Cobalt Day (`#FFFDF7`, `#FFFFFF`, `#E2D8C3`, `#131B3A`, `#525C7A`, `#1446D6`, `#F59E0B`, `#E11D48`, `#059669`) and Night (`#0E1633`, `#16214A`, `#2B3E7A`, `#F8FAFF`, `#B6C3E8`, `#5C87FF`, `#FBBF24`, `#FB7185`, `#34D399`). Scene accents: `s1` `#1446D6`, `s2` `#E11D48`, `s3` `#059669`, `s4` `#D97706`, `s5` `#6D28D9`, `s6` `#EA580C`.
- Modern Web Guidance: `<meta name="color-scheme" content="light dark">` + CSS `:root:has(> head > meta[name="color-scheme"]...)` two-state system-reverting dark mode toggle (`storage` cross-tab sync, synchronous pre-paint FOUC script, never retroactively clearing stored value on `matchMedia` change); native `<dialog>` (`showModal()`, Cancel `autofocus`, reset `dialog.returnValue = ''`, `overscroll-behavior: contain` on `dialog:modal` and `overflow: hidden; overscroll-behavior: contain` on `dialog::backdrop`) for Reset Progress; WCAG AA (`>= 4.5:1`), `>= 44×44px` tap targets, semantic landmarks and heading levels, dynamic `document.title`, explicit `<label for>`, centralized `aria-live="polite"` announcer, `lang="fr"` on all French text, `prefers-reduced-motion`.
- Zero committed API keys/secrets; `tools/build.py` enforces secret scan, relative-only asset paths, and manifest integrity.
- Environment note: VM has Node `v22.23.5`, Python `3.12.16`, Playwright Chromium (`ok`), `npm` (`@fontsource/playfair-display` `6.0.2`, `@fontsource/plus-jakarta-sans` `6.0.2`), and **no `ffmpeg`** (so `audio_sync.py --sync` fallback without `ffmpeg` is directly exercisable here).

## Review Focus

1. Malformed/hostile `FRB1.` backup strings or throwing `localStorage` in private browsing must never crash or wipe saved state → pinned in Task 2 (`tests/session.test.js`).
2. Rapid double-taps on audio Play/Slow or a broken `speechSynthesis` that never fires `onend` must cancel stale clips cleanly and resolve within `8000ms` without freezing controls → pinned in Task 3 (`tests/audio.test.js`).
3. Accent-insensitive, punctuation-free, or regex-metacharacter Pocket searches (`cafe`, `laddition`, `ou`, `?`, `(`) must match accented French safely without throwing → pinned in Task 2 (`tests/session.test.js`).
4. Editing `ttsText` in `js/scenes.js` after an MP3 exists must mark `stale: true` (preserving old `text` rather than silently overwriting), and running `--sync` without `ffmpeg` or `audio/voices.json` must still emit valid `audio/manifest.json` (`slowUrl: null`) → pinned in Task 8 (`tests/tools_test.py`).
5. Hosting under `/french-bread/` subpath must incur zero 404s or absolute fetches, and SW `activate` must preserve `spanish-latte-*` and `my-greek-god-*` caches while deleting stale `french-bread-*` caches → pinned in Task 8 (`tests/tools_test.py`) + Task 9 (`tests/e2e_smoke.py`).

## File Map

| File | Responsibility |
|---|---|
| `package.json`, `.gitignore`, `.nojekyll`, `README.md` | ESM metadata, scripts, ignores, GitHub Pages Jekyll bypass, usage + Claude MCP handoff notes |
| `js/scenes.js` | Single source of truth: 6 Paris scenes, 60 lines, 24 replies, 4 crib groups (~20 examples), clip extractor |
| `js/session.js` | Pure state, Leitner SRS (`[1, 2, 4, 7]`, `NEW_PER_DAY = 5`), Reply planner/distractors, Pocket search/pins, `FRB1.` backup codec |
| `js/audio.js` | Single `AudioContext`, manifest loader, pitch-preserved slow mode, `fr-FR` Web Speech fallback, synth SFX, offline MP3 cache helper |
| `js/record.js` | Local memory-only `MediaRecorder` echo-repeat helper (`<= 8s`, auto-stop on `visibilitychange`) |
| `js/art.js` | Bespoke vibrant Parisian inline SVGs (`logo_french_bread`, `scene_s1`–`scene_s6`, `crib_badge`, `empty_pins`) |
| `js/theme.js` | Synchronous pre-paint Day/Night switcher (`frb1-theme`, `<meta name="color-scheme">`, cross-tab `storage` sync) |
| `js/app.js` | Hash router & 5 lean views (Home, Speak, Catch the Reply, Pocket, Crib) |
| `js/check.js` | Audio QA filter/list, offline Metro download, mic self-test, SFX toggle, `FRB1.` backup/restore, `<dialog>` reset |
| `index.html`, `check.html`, `style.css`, `manifest.webmanifest` | Accessible shells, Boulangerie & Cobalt Day/Night CSS tokens, subpath-safe PWA manifest |
| `fonts/*.woff2`, `fonts/LICENSE-*.txt` | Self-hosted OFL `Playfair Display` (600, 700) & `Plus Jakarta Sans` (400, 600, 700) `latin` + `latin-ext` |
| `icons/icon-{180,192,512,maskable-512}.png` | Cobalt & croissant-gold emblem PNG icons rendered via `tools/icons.py` |
| `audio/manifest.json`, `audio/clips_todo.json`, `CLAUDE_AUDIO_HANDOFF.md` | Initial empty manifest + exported Claude ElevenLabs MCP handoff |
| `tools/build.py`, `tools/audio_sync.py`, `tools/icons.py` | Two-cache SW generator & validator, Claude MCP `--export`/`--sync`/`--status`, icon renderer |
| `tests/*.test.js`, `tests/tools_test.py`, `tests/e2e_smoke.py` | Node unit tests, Python tool unit tests, Playwright E2E across `/` and `/french-bread/` |

---

### Task 1: Project Scaffolding & Curriculum Single Source of Truth (`js/scenes.js`)

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.nojekyll`
- Create: `audio/manifest.json`
- Create: `js/scenes.js`
- Test: `tests/scenes.test.js`

**Interfaces:**
- Produces (`js/scenes.js`):
  - `LOCALE`: `'fr-FR'`
  - `SCENES`: Array of 6 `{ id: 's1'..'s6', titleEn, titleFr, subtitle, color, artId, openerNote }`
  - `LINES`: Array of 60 `{ id, sceneId, en, fr, ttsText, phonetic, context, etiquette: string | null, replyId, voice: 'traveler' }` (10 per scene)
  - `REPLIES`: Array of 24 `{ id, sceneId, fr, ttsText, phonetic, en, comebackFr, comebackEn, tooAlike: string[], voice: 'local' }` (4 per scene)
  - `CRIB_GROUPS`: Array of 4 `{ id: 'silent' | 'nasal' | 'vowels' | 'liaisons', title, summary, examples: [{ id, clipId, fr, displayHtml, phonetic, gloss, ttsText, voice: 'traveler' | 'local' }] }` (~20 examples total, reusing existing scene `clipId`s where `ttsText` matches)
  - `getAllAudioClips(): Array<{ id: string, text: string, voice: 'traveler' | 'local', sceneId: string, kind: 'line' | 'reply' | 'crib' }>`
  - `getSceneById(id: string): object | null`
  - `getLineById(id: string): object | null`
  - `getReplyById(id: string): object | null`

- [ ] **Step 1: Write scaffolding files (`package.json`, `.gitignore`, `.nojekyll`, `audio/manifest.json`)**
  - `package.json`: `{"type": "module", "private": true, "scripts": {"test": "node --test tests/*.test.js", "build": "python3 tools/build.py", "serve": "python3 -m http.server 8124"}}`
  - `.gitignore`: ignore `node_modules/`, `__pycache__/`, `*.pyc`, `.DS_Store`, `.env`, `.env.*`
  - `.nojekyll`: empty file
  - `audio/manifest.json`: exact empty schema from Spec §7.4 (`version: 1`, `locale: "fr-FR"`, `modelId: "eleven_multilingual_v2"`, `outputFormat: "mp3_44100_64"`, `voices: {}`, `generatedAt: null`, `totalCharacterCost: 0`, `clips: {}`).

- [ ] **Step 2: Write failing `tests/scenes.test.js`**
  ```js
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
    assert.ok(clips.length >= 90 && clips.length <= 110, `got ${clips.length} clips`);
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
  ```

- [ ] **Step 3: Run test to verify it fails**
  Run: `node --test tests/scenes.test.js`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `../js/scenes.js`).

- [ ] **Step 4: Implement `js/scenes.js`**
  Author natural, idiomatic Parisian Metropolitan French (`fr-FR`) using polite *vous* and *Bonjour* / *Bonsoir* openers matching all 6 scenes and 24 replies from Spec §5.1, plus the 4 Pronunciation Crib tabs from Spec §5.2 (`silent`, `nasal`, `vowels`, `liaisons`). Ensure `displayHtml` in `CRIB_GROUPS` contains only trusted static span markup (`<span class="crib-silent">`, `<span class="crib-nasal">`, `<span class="crib-vowel">`, `<span class="crib-link">`). Deduplicate `getAllAudioClips()` by `clipId` (so crib examples reusing scene clips do not duplicate recordings) while keeping total unique clips in `95..108`.

- [ ] **Step 5: Run test to verify it passes**
  Run: `node --test tests/scenes.test.js`
  Expected: PASS (4/4).

- [ ] **Step 6: Commit**
  ```bash
  git add package.json .gitignore .nojekyll audio/manifest.json js/scenes.js tests/scenes.test.js
  git commit -m "feat: scaffold project and add Parisian French curriculum data"
  ```

---

### Task 2: Pure State, SRS, Reply Planner, Pocket Search & `FRB1.` Backup (`js/session.js`)

**Files:**
- Create: `js/session.js`
- Test: `tests/session.test.js`

**Interfaces:**
- Consumes: `SCENES`, `LINES`, `REPLIES`, `getLineById`, `getReplyById` from `./scenes.js`.
- Produces (`js/session.js`):
  - Constants: `STATE_KEY = 'frb1-state'`, `PREFS_KEY = 'frb1-prefs'`, `BACKUP_PREFIX = 'FRB1.'`, `NEW_PER_DAY = 5`, `GAPS = [1, 2, 4, 7]`
  - `today(now?: Date): number` (local-timezone day index matching integer day math)
  - `createEmptyState(): { v: 1, lines: {}, replies: {}, pins: [] }`
  - `readState(raw: unknown): State` (validates entries, clamps `box` `0..4`, drops unknown IDs, deduplicates `pins` across line + reply IDs)
  - `loadState(storage?: Storage): State`, `saveState(state: State, storage?: Storage): boolean`
  - `loadPrefs(storage?: Storage): { sfx: boolean }`, `savePrefs(prefs: { sfx: boolean }, storage?: Storage): boolean`
  - `planTodayQueue(state: State, day: number, extraNew?: number): string[]` (due lines first, then up to `NEW_PER_DAY + extraNew - startedToday` unseen lines)
  - `planSceneSpeakQueue(sceneId: string): string[]` (all 10 line IDs in scene, unconstrained by `NEW_PER_DAY`)
  - `gradeLine(state: State, lineId: string, good: boolean, day: number): State` (immutable; `good` advances box up to `4` and sets `due = day + GAPS[box - 1]`; `!good` resets `box = 0, due = day`)
  - `planReplyRound(state: State, opts?: { sceneId?: string, count?: number }): string[]` (4 for scene, default 8 for mix; unseen first, then lowest accuracy / `box`, then oldest `lastSeen`)
  - `pickReplyChoices(replyId: string, seed?: number): Array<{ id: string, en: string, correct: boolean }>` (3 total choices; excludes `replyId` and `tooAlike`; prefers same scene first then deterministically fills cross-scene)
  - `gradeReply(state: State, replyId: string, isCorrect: boolean, day: number): State`
  - `togglePin(state: State, itemId: string): State` (accepts line ID or reply ID)
  - `normalizeForSearch(str: string): string` (NFD strip combining marks, lowercase, fold `œ->oe`, `æ->ae`, strip apostrophes/punctuation except spaces, collapse spaces)
  - `filterPocketItems(state: State, opts?: { sceneId?: string, speaker?: 'all' | 'traveler' | 'local', pinnedOnly?: boolean, query?: string }): Array<{ id: string, kind: 'line' | 'reply', sceneId: string, voice: 'traveler' | 'local', fr: string, en: string, phonetic: string, ttsText: string, pinned: boolean }>`
  - `sceneStats(state: State, sceneId: string): { totalLines: number, practised: number, sticking: number, totalReplies: number, caught: number }` (`practised`: `box >= 1`, `sticking`: `box >= 2`, `caught`: `correct >= 2`)
  - `overallStats(state: State): { totalLines, practised, sticking, totalReplies, caught, pinnedCount }`
  - `encodeBackup(state: State): string` (`FRB1.` + UTF-8 base64url JSON)
  - `decodeBackup(code: string): { ok: true, state: State } | { ok: false, error: string }` (strict schema reject; never throws)

- [ ] **Step 1: Write failing `tests/session.test.js`**
  Include tests for:
  - `planTodayQueue`: returns due lines before new, enforces `NEW_PER_DAY = 5` counting lines with `first === day`, and `extraNew = 5` unlocks 5 more lines.
  - `planSceneSpeakQueue`: returns all 10 lines for `s1` even after 5 new lines were started today, and `gradeLine` updates `frb1-state.lines` cleanly.
  - `gradeLine`: advances boxes `[1, 2, 4, 7]` days and caps at box 4; `good = false` resets to `box: 0, due: day`.
  - `planReplyRound` & `pickReplyChoices`: 4 for scene, 8 for mix, weak/unseen ordered first, always 3 unique choices with exactly 1 correct, never includes `tooAlike` pair (`Avec ceci ?` and `Ça sera tout ?`).
  - `sceneStats`: `practised` counts `box >= 1`, `sticking` counts `box >= 2`, `caught` counts `correct >= 2`.
  - **Review Focus #3** (`normalizeForSearch` & `filterPocketItems`): `'cafe'` matches `'café crème'`, `'laddition'` matches `"l'addition"`, `'ou'` matches `'où'`, regex metacharacters (`'?'`, `'('`, `'[.*'` ) return cleanly without throwing; `speaker` toggle separates `60` `'traveler'` and `24` `'local'` (`84` total); `togglePin` accepts both line and reply IDs.
  - **Review Focus #1** (`encodeBackup` / `decodeBackup` & throwing `localStorage`): round-trip preserves lines, replies, pins; malformed prefix, truncated base64, invalid JSON, wrong `v`, non-object payloads, and out-of-range fields return `{ ok: false, error }` without throwing; throwing `localStorage` proxy falls back cleanly to empty state and `saveState` returns `false`.
  - Property/fuzz loop: 200 simulated learners × 20 days never produce invalid boxes, duplicate queue items, or broken backup round-trips.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/session.test.js`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `../js/session.js`).

- [ ] **Step 3: Implement `js/session.js`**
  Pure ES module with zero DOM imports (use `btoa`/`atob` over `TextEncoder`/`TextDecoder` bytes for browser + Node UTF-8 base64url safety). Use a tiny deterministic Mulberry32 PRNG seeded by `seed` for `pickReplyChoices`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/session.test.js`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add js/session.js tests/session.test.js
  git commit -m "feat: add pure SRS, reply planner, pocket search, and FRB1 backup engine"
  ```

---

### Task 3: Audio Runtime (`js/audio.js`) & Local Mic Echo (`js/record.js`)

**Files:**
- Create: `js/audio.js`
- Create: `js/record.js`
- Test: `tests/audio.test.js`

**Interfaces:**
- Consumes: `audio/manifest.json` (relative `./audio/manifest.json`).
- Produces (`js/audio.js`):
  - `initAudio(fetchImpl?): Promise<AudioStatus>` (gracefully handles 404/empty/invalid manifest; rejects non-relative/unsafe URLs)
  - `unlockAudio(): void` (single `AudioContext` + silent WAV iOS unlock; safe in Node)
  - `playClip(clipId: string, opts?: { text?: string, slow?: boolean, onStart?: Function, onEnd?: Function, onFallback?: Function }): Promise<{ source: 'mp3' | 'speech' | 'none', stop: Function }>`
    - Cancels prior active playback via monotonic token.
    - Prefers `manifest.clips[clipId]`; if `slow`: uses `slowUrl` if present and loads, else `preservesPitch = true; playbackRate = 0.75`.
    - Web Speech fallback cascade: `['fr-FR', 'fr-CA', 'fr-BE', 'fr-CH', 'fr']`, rate `0.95` normal / `0.72` slow, `voiceschanged` wait `<= 400ms`, safety timeout `8000ms` (configurable via optional `opts.timeoutMs` for tests).
  - `stopAudio(): void`
  - `playSfx(kind: 'tick' | 'pop' | 'chime' | 'soft' | 'complete', enabled?: boolean): void`
  - `getClipSource(clipId: string): 'mp3' | 'speech'`
  - `getManifestClips(): Record<string, object>`
  - `getAudioStatus(): { manifestLoaded: boolean, mp3Count: number, staleCount: number, speechAvailable: boolean, selectedVoiceName: string | null, selectedVoiceLang: string | null }`
  - `getOfflineAudioStatus(): Promise<{ available: boolean, cached: number, total: number, cacheName: string | null }>`
  - `cacheAllNormalAudio(onProgress?: (done: number, total: number) => void): Promise<{ cached: number, total: number, failed: number }>` (reads active `french-bread-audio-*` cache name via `sw.js`/Cache Storage lookup or creates current cache key from manifest `swCacheName` meta / fallback `'french-bread-audio-runtime'`; **better:** read `meta` or `caches.keys()` matching `french-bread-audio-`, falling back to `POST`/message or fetching `sw.js`? No — clean deterministic contract: `tools/build.py` writes `audioCacheName` into `js/sw-meta.js` or `index.html`/`check.html` `<meta name="fb-audio-cache">`, OR `js/audio.js` queries active SW via `MessageChannel` / falls back to latest `french-bread-audio-*`! Wait: simplest zero-drift contract is `tools/build.py` writes `"audioCacheName": "french-bread-audio-<hash>"` inside `sw.js` and `js/audio.js` opens the active cache returned by `navigator.serviceWorker.controller` via `MessageChannel` `'GET_CACHE_NAMES'`, falling back to the single `french-bread-audio-*` cache if found!)
- Produces (`js/record.js`):
  - `isMicSupported(): boolean`
  - `startRecording(onStateChange?: (s: 'recording' | 'stopped' | 'error', msg?: string) => void): Promise<{ stop: Function } | null>` (max 8s auto-stop, `visibilitychange` auto-stop, memory-only `Blob`/`ArrayBuffer`, zero upload/storage)
  - `playLastEcho(): Promise<boolean>`
  - `hasLastEcho(): boolean`
  - `clearEcho(): void`
  - `stopAll(): void`

- [ ] **Step 1: Write failing `tests/audio.test.js`**
  Use mocked `fetch`, `Audio`, `speechSynthesis`, and `SpeechSynthesisUtterance` on `globalThis` (restored in `afterEach`):
  - Empty `audio/manifest.json` (`clips: {}`) and 404 fetch both resolve gracefully without throwing; `getClipSource('s1_l1') === 'speech'`.
  - Unsafe manifest URLs (`'/audio/x.mp3'`, `'https://evil/x.mp3'`, `'../x.mp3'`) are ignored and fall back to `'speech'`.
  - Voice cascade picks `fr-FR` over `fr-CA` over `fr-BE` over `fr-CH` over `fr`.
  - **Review Focus #2 (rapid cancellation):** calling `playClip('a')` then immediately `playClip('b')` cancels `'a'` (calls `synth.cancel()` / pauses prior audio) and invokes `'a'`'s cleanup cleanly without calling `'b'`'s `onFallback` incorrectly.
  - **Review Focus #2 (hung speech timeout):** a mock `speechSynthesis.speak()` that never fires `onend` resolves cleanly within `opts.timeoutMs = 50` (default `8000`) and invokes `onEnd` exactly once.
  - Slow MP3 mode selects `slowUrl` when provided, and sets `playbackRate = 0.75` + `preservesPitch = true` when `slowUrl` is `null` or fails to load.
  - `isMicSupported()` returns `false` safely in Node without throwing.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/audio.test.js`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `js/audio.js` and `js/record.js`**
  Handle `visibilitychange` recovery cleanly; ensure `record.js` revokes previous object URLs on `clearEcho()` / new recording so memory stays bounded.

- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/audio.test.js`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add js/audio.js js/record.js tests/audio.test.js
  git commit -m "feat: add Web Audio runtime, fr-FR speech fallback, and local mic echo"
  ```

---

### Task 4: Parisian Inline SVGs (`js/art.js`), Self-Hosted OFL Fonts, PWA Icons & `manifest.webmanifest`

**Files:**
- Create: `js/art.js`
- Create: `tools/icons.py`
- Create: `manifest.webmanifest`
- Create: `fonts/playfair-display-latin-600-normal.woff2`, `fonts/playfair-display-latin-700-normal.woff2`, `fonts/playfair-display-latin-ext-600-normal.woff2`, `fonts/playfair-display-latin-ext-700-normal.woff2`, `fonts/plus-jakarta-sans-latin-400-normal.woff2`, `fonts/plus-jakarta-sans-latin-600-normal.woff2`, `fonts/plus-jakarta-sans-latin-700-normal.woff2`, `fonts/plus-jakarta-sans-latin-ext-400-normal.woff2`, `fonts/plus-jakarta-sans-latin-ext-600-normal.woff2`, `fonts/plus-jakarta-sans-latin-ext-700-normal.woff2`, `fonts/LICENSE-playfair-display.txt`, `fonts/LICENSE-plus-jakarta-sans.txt`
- Create: `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable-512.png`
- Create: `tests/assets.test.js`

**Interfaces:**
- Consumes: `SCENES` from `./scenes.js` (to guarantee 100% `artId` coverage).
- Produces (`js/art.js`):
  - `listKnownArtIds(): string[]` (sorted: `logo_french_bread`, `scene_s1`..`scene_s6`, `crib_badge`, `empty_pins`, `queue_card`)
  - `renderArt(artId: string, opts?: { size?: number, label?: string, className?: string }): string` (decorative `aria-hidden="true"` by default; `role="img"` + `<title>` when `opts.label` is passed; crisp vibrant Boulangerie & Cobalt inline SVGs — croissant/baguette emblem, café cup, bistro table, metro M arch, boutique bag/frame, hotel key, speech bubble).

- [ ] **Step 1: Fetch OFL WOFF2 font files & licenses into `fonts/` from a `/tmp` scratch dir (do NOT create `node_modules/` in repo)**
  Download `@fontsource/playfair-display@6.0.2` and `@fontsource/plus-jakarta-sans@6.0.2` tarballs into `/tmp/fb-fonts`, copy only the required `latin` + `latin-ext` WOFF2 weights and `LICENSE` files into `fonts/`, then delete `/tmp/fb-fonts`.

- [ ] **Step 2: Write failing `tests/assets.test.js`**
  Assert:
  - Every `scene.artId` plus `logo_french_bread`, `crib_badge`, `empty_pins`, `queue_card` is in `listKnownArtIds()` and `renderArt(id)` returns `<svg ...>...</svg>`.
  - `renderArt(id, { label: 'Croissant' })` emits `role="img"` and `<title>Croissant</title>`; default emits `aria-hidden="true"`.
  - All 4 PNG icons exist and have exact PNG IHDR dimensions (`180×180`, `192×192`, `512×512`, `512×512`).
  - All required WOFF2 files and both `LICENSE-*.txt` files exist and are non-empty.
  - `manifest.webmanifest` uses relative `./` `start_url`/`scope` and relative icon `src` (no leading `/`), and sets `theme_color` `#1446D6`, `background_color` `#FFFDF7`, `lang` `'en-GB'`.
  - `audio/manifest.json` has strictly relative URLs (zero leading `/`).
  - Repo-wide secret regex check (`sk_`, `sk-`, `AIza`, `ELEVENLABS_API_KEY=...`).

- [ ] **Step 3: Run test to verify it fails**
  Run: `node --test tests/assets.test.js`
  Expected: FAIL (missing `js/art.js`, icons, `manifest.webmanifest`).

- [ ] **Step 4: Implement `js/art.js`, `manifest.webmanifest`, and `tools/icons.py`, then run `python3 tools/icons.py`**
  Render crisp cobalt-blue (`#1446D6`) rounded-square/full-bleed maskable icons featuring a vibrant croissant-gold (`#F59E0B`) & cerise (`#E11D48`) ribbon French bread emblem via Playwright Chromium screenshot.

- [ ] **Step 5: Run test to verify it passes**
  Run: `node --test tests/assets.test.js`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add js/art.js tools/icons.py manifest.webmanifest fonts/ icons/ tests/assets.test.js
  git commit -m "feat: add Parisian SVG art, self-hosted OFL fonts, icons, and PWA manifest"
  ```

---

### Task 5: Boulangerie & Cobalt Stylesheet (`style.css`), Theme Switcher (`js/theme.js`), & HTML Shells

**Files:**
- Create: `js/theme.js`
- Create: `style.css`
- Create: `index.html`
- Create: `check.html`
- Modify: `tests/assets.test.js` (add HTML/CSS relative-path hygiene assertions)

**Interfaces:**
- Produces (`js/theme.js`, classic `<script>` in `<head>` + toggle hook on `DOMContentLoaded`):
  - Two-state system-reverting dark mode toggle per Modern Web Guidance:
    - Keeps `<meta name="color-scheme" content="light dark">` synced with `localStorage['frb1-theme']` (`'light' | 'dark'`, removed when reverting to system default).
    - Also sets `document.documentElement.dataset.theme` (`'light' | 'dark'`) and `<meta name="theme-color">` (`#FFFDF7` day / `#0E1633` night) for crisp mobile chrome.
    - Handles `window.addEventListener('storage', ...)` for cross-tab sync.
    - Never removes stored override inside `matchMedia('change')`.
    - Mounts compact accessible toggle button into `[data-theme-mount]` with sun/moon SVG icons (`>= 44×44px`).
- Produces (`index.html`):
  - `<html lang="en-GB">`, `<meta name="color-scheme" content="light dark">`, tiny inline FOUC-prevention `<script>` immediately after `<meta>`, `<script src="js/theme.js" defer></script>` (wait — classic inline FOUC guard runs synchronously, then `js/theme.js` binds toggle/storage/matchMedia!).
  - Skip link `<a href="#main-title" class="skip-link visually-hidden">Skip to main content</a>`, `<header>` with brand logo + nav (`Pocket`, `Crib`, `Audio & Backup` -> `check.html`, theme toggle mount), `<main id="app">`, centralized `<div id="live-region" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>`, `<script type="module" src="js/app.js"></script>`.
- Produces (`check.html`):
  - Semantic layout for Audio status, Offline Paris audio download (`<progress>` + button), filterable clip QA list, Mic echo self-test, SFX toggle, Scene progress table (`<caption>`, `scope="col"`/`"row"`), `FRB1.` export/import with `<label for>`, and native `<dialog id="reset-dialog" aria-labelledby="reset-dialog-title">` (`Cancel` with `autofocus`, `Reset progress` destructive confirm, `<form method="dialog">`). Zero `role="dialog"`/`aria-modal` attributes!

- [ ] **Step 1: Expand `tests/assets.test.js` with HTML/CSS relative-path, color-scheme, and native `<dialog>` checks**
  Assert zero leading `/` in `href`/`src` inside `index.html` and `check.html` and in `url(...)` inside `style.css`; assert `<meta name="color-scheme" content="light dark">` exists in both HTML files; assert `check.html` has `<dialog id="reset-dialog"` without `role="dialog"` or `aria-modal`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/assets.test.js`
  Expected: FAIL (missing `index.html`, `check.html`, `style.css`).

- [ ] **Step 3: Implement `js/theme.js`, `style.css`, `index.html`, and `check.html`**
  Implement exact Spec §6.1 Boulangerie & Cobalt Day/Night tokens using CSS custom properties keyed off `:root:has(> head > meta[name="color-scheme"][content="dark"])` and `@media (prefers-color-scheme: dark)` (plus `[data-theme="dark"]` kept in sync), `@font-face` rules pointing to relative `fonts/*.woff2`, vibrant `Cobalt → Gold → Cerise` awning stripe, enamel street-plaque badges, `dialog:modal { overscroll-behavior: contain; }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }`, `.visually-hidden` utility, `min-height: 44px; min-width: 44px` tap targets, high-contrast `:focus-visible` outlines, and `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/assets.test.js`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add js/theme.js style.css index.html check.html tests/assets.test.js
  git commit -m "feat: add Boulangerie & Cobalt design system, theme switcher, and HTML shells"
  ```

---

### Task 6: Main App Hash Router & 5 Views (`js/app.js`)

**Files:**
- Create: `js/app.js`
- Create: `tests/app_routes.test.js`

**Interfaces:**
- Consumes: `SCENES`, `LINES`, `REPLIES`, `CRIB_GROUPS`, `getSceneById`, `getLineById`, `getReplyById` (`./scenes.js`); `loadState`, `saveState`, `loadPrefs`, `today`, `planTodayQueue`, `planSceneSpeakQueue`, `gradeLine`, `planReplyRound`, `pickReplyChoices`, `gradeReply`, `togglePin`, `filterPocketItems`, `sceneStats`, `overallStats` (`./session.js`); `initAudio`, `unlockAudio`, `playClip`, `stopAudio`, `playSfx`, `getAudioStatus` (`./audio.js`); `isMicSupported`, `startRecording`, `playLastEcho`, `hasLastEcho`, `clearEcho`, `stopAll` (`./record.js`); `renderArt` (`./art.js`).
- Produces (`js/app.js`):
  - `parseRoute(hash: string): { view: 'home' | 'speak-today' | 'speak-scene' | 'replies-mix' | 'replies-scene' | 'pocket' | 'crib', sceneId?: string }` (safe fallback to `{ view: 'home' }` for unknown hashes).
  - `pageTitleForRoute(route): string` (front-loaded unique title per view, e.g., `'Boulangerie & Café · Speak | French Bread'`).
  - Only auto-boots the DOM when `typeof document !== 'undefined'` (so Node can import `parseRoute`/`pageTitleForRoute` cleanly).
  - Views:
    1. **Home (`#/`)**: Today's 5-Minute Queue hero card (`#/speak/today`), quick `Catch Replies Mix` (`#/replies/mix`), shortcuts to `Pocket` and `Crib`, subtle offline audio pill when `getAudioStatus().mp3Count > 0` linking to `check.html`, 6 vibrant scene cards showing `X/10 sticking` and `Y/4 caught` with direct `Speak`, `Replies`, `Pocket` links.
    2. **Speak (`#/speak/today`, `#/scene/<id>/speak`)**: English prompt + context + etiquette note → `Check French` reveal → French (`lang="fr"`) + phonetic cue + `Listen` (`1.0×`), `Slow` (`0.75×`), `Echo` (when mic supported) + paired `"What they might reply"` strip (`local` voice) → `Still shaky` (re-queues in active session, resets box 0) / `Got it` (advances box). On Today completion, shows **"Learn 5 more lines"** button (`extraNew += 5`). Single-scene Speak plays all 10 lines freely and persists SRS grades.
    3. **Catch the Reply (`#/replies/mix`, `#/scene/<id>/replies`)**: Audio-first `local` reply (`Replay`, `Slower`), French transcript hidden behind 1-tap `Show French` toggle, 3 choices via `pickReplyChoices`. In `#/replies/mix`, **hide the scene badge until after answering** (`data-scene-badge` only rendered post-answer). After selection: feedback + scene badge + French + phonetic + comeback tip + `Next`. Completion of mix shows **"Play 8 more"**.
    4. **Pocket Phrasebook (`#/pocket`, `#/scene/<id>/pocket`)**: All 84 items, `<label for="pocket-search">` accent-insensitive live search, speaker filter (`All` / `You say` / `They say`), scene filter pills (`All`, `Pinned`, `s1`–`s6`), normal/slow audio buttons, and 1-tap Pin toggle (`aria-pressed`).
    5. **Pronunciation Crib (`#/crib`)**: Accessible `role="tablist"` with ArrowLeft/ArrowRight/Home/End keyboard handling and 4 tabs (`Silent Endings`, `Nasal Vowels`, `Key Vowel Combos`, `Liaisons & Elisions`), `displayHtml` rule examples + normal/slow audio chips.
  - Registers `./sw.js` softly when `'serviceWorker' in navigator` (never fails loudly on HTTP test servers if unsupported).
  - Always escapes dynamic text in HTML templates and uses `lang="fr"` on French text spans.

- [ ] **Step 1: Write failing `tests/app_routes.test.js`**
  Test `parseRoute()` for `''`, `'#/'`, `'#/speak/today'`, `'#/scene/s1/speak'`, `'#/replies/mix'`, `'#/scene/s3/replies'`, `'#/pocket'`, `'#/scene/s4/pocket'`, `'#/crib'`, and invalid `'#/scene/s99/speak'` / `'#/nope'` (fallback to `home`), plus `pageTitleForRoute()` uniqueness.

- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/app_routes.test.js`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `js/app.js`**
  Follow every route, accessibility, and interactive requirement above cleanly with zero unused abstractions.

- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/app_routes.test.js`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add js/app.js tests/app_routes.test.js
  git commit -m "feat: add main hash router and 5 Paris conversation views"
  ```

---

### Task 7: Audio QA, Offline Metro Download & `FRB1.` Backup Console (`js/check.js`)

**Files:**
- Create: `js/check.js`

**Interfaces:**
- Consumes: `SCENES`, `getAllAudioClips` (`./scenes.js`); `loadState`, `saveState`, `loadPrefs`, `savePrefs`, `createEmptyState`, `sceneStats`, `overallStats`, `encodeBackup`, `decodeBackup` (`./session.js`); `initAudio`, `unlockAudio`, `playClip`, `getClipSource`, `getAudioStatus`, `getOfflineAudioStatus`, `cacheAllNormalAudio` (`./audio.js`); `isMicSupported`, `startRecording`, `playLastEcho`, `hasLastEcho`, `clearEcho` (`./record.js`).
- Behavior wired to `check.html`:
  - Displays audio status (`mp3Count / totalClips`, stale count badge if `> 0`, active Web Speech voice name & lang).
  - **"Save all audio for offline Paris use"** button + `<progress>`: disabled gracefully while `mp3Count === 0` with clear explanation (*"No MP3 clips synced yet. Browser French voice fallback is active."*). When clips exist, calls `cacheAllNormalAudio((done, total) => ...)`.
  - Filterable clip QA list (`All` / `Missing MP3` / `Real MP3` / `Stale`) with normal & slow play buttons.
  - Local microphone echo self-test (graceful notice if unsupported).
  - Sound effects toggle (`frb1-prefs.sfx`).
  - Per-scene progress table (`practised` `box >= 1`, `sticking` `box >= 2`, `caught` `correct >= 2`).
  - `FRB1.` backup export/copy (`navigator.clipboard.writeText` with fallback textarea selection) and validated restore (shows inline `aria-live` error on bad code and **preserves existing state untouched**).
  - Native `<dialog id="reset-dialog">` flow: `showModal()`, `close` listener reads `dialog.returnValue`, resets `dialog.returnValue = ''`, clears state + reloads view only when `returnValue === 'reset'`.

- [ ] **Step 1: Implement `js/check.js`**
- [ ] **Step 2: Smoke-check syntax and asset tests**
  Run: `node --check js/check.js && node --test tests/*.test.js`
  Expected: Zero syntax errors, all unit tests PASS. (Full DOM/interactive verification runs in Task 9 Playwright E2E.)
- [ ] **Step 3: Commit**
  ```bash
  git add js/check.js
  git commit -m "feat: add Audio QA, offline Metro download, and FRB1 backup console"
  ```

---

### Task 8: Claude ElevenLabs MCP Sync Tool (`tools/audio_sync.py`), Two-Cache SW Builder (`tools/build.py`), Handoff Docs & Tests

**Files:**
- Create: `tools/audio_sync.py`
- Create: `tools/build.py`
- Create: `README.md`
- Create: `tests/tools_test.py`
- Generated (committed): `audio/clips_todo.json`, `CLAUDE_AUDIO_HANDOFF.md`, `sw.js`

**Interfaces:**
- `tools/audio_sync.py`:
  - `extract_clips(root: Path) -> list[dict]` (invokes Node against `js/scenes.js` `getAllAudioClips()`)
  - `source_hash(locale: str, voice: str, text: str) -> str` (SHA-256 of `f"{locale}|{voice}|{text}"`)
  - `--export`: writes `audio/clips_todo.json` (ordered clip list with `id`, `text`, `voice`, `sceneId`, `kind`, `audioUrl`, `slowUrl`, `sourceHash`, `charCount`) and `CLAUDE_AUDIO_HANDOFF.md` (clear copy-paste prompt + optional `audio/voices.json` sidecar schema + ElevenLabs settings `eleven_multilingual_v2`, `mp3_44100_64`).
  - `--sync [--accept-existing] [--require-ffmpeg] [--skip-build]`:
    - Reads existing `audio/manifest.json` and optional `audio/voices.json` (`{ modelId?, voices?: { traveler?, local? }, clips?: { [id]: { requestId?, characterCost? } } }`).
    - Scans `audio/*.mp3` excluding `*_slow.mp3`.
    - Computes `sourceHash` & `mp3Sha256`. **Stale detection:** if clip already existed in manifest with a different `sourceHash` AND `mp3Sha256` is unchanged AND `--accept-existing` is not set, preserves old `text`, sets `"stale": True`, and prints a loud warning!
    - When `ffmpeg` exists, generates `audio/<id>_slow.mp3` locally (`atempo=0.75`) and sets `slowUrl = f"audio/{cid}_slow.mp3"`. When `ffmpeg` is missing, warns and emits `slowUrl = None` (exit `0`, or non-zero if `--require-ffmpeg`).
    - Writes relative-path `audio/manifest.json`; unless `--skip-build`, calls `build.build_sw(root)`.
  - `--status`: prints present / missing / stale counts per scene and voice + remaining characters.
- `tools/build.py`:
  - `build_sw(root: Path) -> dict`: scans shell assets (`index.html`, `check.html`, `style.css`, `manifest.webmanifest`, `js/*.js`, `fonts/*`, `icons/*.png`, `audio/manifest.json`), validates relative-only paths, secret patterns, and manifest schema; computes `shellHash` (over shell files) and `audioHash` (over `audio/manifest.json` + normal MP3 list); writes `sw.js` with:
    - `SHELL_CACHE = 'french-bread-shell-<shellHash>'`
    - `AUDIO_CACHE = 'french-bread-audio-<audioHash>'`
    - `install`: precaches shell only (never MP3s!)
    - `activate`: deletes only keys starting with `'french-bread-'` not in `[SHELL_CACHE, AUDIO_CACHE]`
    - `fetch`: cache-first for audio MP3s into `AUDIO_CACHE` (storing normal/slow as played); shell assets from `SHELL_CACHE` (with relative `./index.html` navigation fallback); handles `MessageChannel` `{ type: 'GET_CACHE_NAMES' }` returning `{ shellCache, audioCache }`.

- [ ] **Step 1: Write failing `tests/tools_test.py`**
  Use `tempfile.TemporaryDirectory` copies/fixtures covering:
  - `audio_sync.export_handoff`: produces `audio/clips_todo.json` (matching `getAllAudioClips()` count, NFC text, `sourceHash`) and `CLAUDE_AUDIO_HANDOFF.md` mentioning `traveler`, `local`, `eleven_multilingual_v2`, `mp3_44100_64`, and `audio/voices.json`.
  - **Review Focus #4 (missing `ffmpeg` & absent `audio/voices.json`)**: `sync_audio` with fake MP3 bytes and `shutil.which` mocked to `None` exits `0`, sets `slowUrl: None`, `requestId: None`, `characterCost: len(text)`; with `require_ffmpeg=True` returns non-zero.
  - **Review Focus #4 (mocked `ffmpeg` + `audio/voices.json` sidecar)**: merges `voices`, `requestId`, `characterCost`, calls ffmpeg with `atempo=0.75`, sets `slowUrl`.
  - **Review Focus #4 (stale MP3 detection)**: modifying `ttsText` after initial sync while leaving MP3 bytes unchanged sets `stale: True` and preserves old `text`; passing `accept_existing=True` clears `stale` and updates `sourceHash` & `text`.
  - **Review Focus #5 (`build.py` two-cache & hygiene)**: generated `sw.js` contains `french-bread-shell-`, `french-bread-audio-`, filters `activate` cleanup by `startsWith('french-bread-')`, contains zero leading `/` asset paths; secret scanner catches fake `sk_` token; absolute-path validator catches `href="/style.css"`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `python3 -m unittest tests.tools_test -v`
  Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement `tools/audio_sync.py`, `tools/build.py`, and `README.md`**
  In `README.md`, briefly document local preview, test commands, the Claude ElevenLabs MCP workflow, and a short list of French phrases flagged for optional native-speaker spot-check (e.g., polite café shorthand and liaison cues).

- [ ] **Step 4: Run `--export`, `build.py`, and all tool tests**
  Run: `python3 tools/audio_sync.py --export && python3 tools/build.py && python3 tools/audio_sync.py --status && python3 -m unittest tests.tools_test -v`
  Expected: All PASS, `audio/clips_todo.json`, `CLAUDE_AUDIO_HANDOFF.md`, and `sw.js` generated cleanly with zero stale/missing-path errors.

- [ ] **Step 5: Commit**
  ```bash
  git add tools/audio_sync.py tools/build.py README.md audio/clips_todo.json CLAUDE_AUDIO_HANDOFF.md sw.js tests/tools_test.py
  git commit -m "feat: add two-cache SW builder and Claude ElevenLabs MCP audio sync tool"
  ```

---

### Task 9: Playwright E2E Verification (`tests/e2e_smoke.py`) & Full Suite Run

**Files:**
- Create: `tests/e2e_smoke.py`

**Interfaces:**
- Serves the repo via Python `ThreadingHTTPServer` in-process on an ephemeral port supporting both `/` and `/french-bread/` subpath mounting (never hitting external network).
- Checks on both `/` and `/french-bread/`:
  - Viewports `390×844` (mobile) and `1280×800` (desktop), Day and Night modes.
  - Zero `console.error`, zero `pageerror`, zero failed (`>= 400`) network responses, zero horizontal overflow (`scrollWidth <= clientWidth`).
  - Self-hosted fonts (`Playfair Display` and `Plus Jakarta Sans`) reported as `loaded` in `document.fonts`.
  - Theme toggle flips `<meta name="color-scheme">` and `data-theme`, persists across reload, and reverts to system default when toggled back.
  - **Speak flow:** `#/speak/today` reveals French + phonetic + paired reply strip, grades `Got it`, advances; `#/scene/s1/speak` lets learner navigate all 10 lines freely. Finishing Today queue shows **"Learn 5 more lines"**, clicking it opens 5 more lines.
  - **Catch the Reply flow:** `#/replies/mix` hides `[data-scene-badge]` before answering, toggles `Show French`, picks an answer, then reveals `[data-scene-badge]`, comeback tip, and updates mastery.
  - **Pocket flow:** `#/pocket` shows 84 items, speaker filter switches between 60 (`You say`) / 24 (`They say`), searching `cafe` matches `café`, pinning an item persists across reload and appears under `Pinned`.
  - **Crib flow:** `#/crib` switches across all 4 tabs via click and `ArrowRight` keyboard navigation.
  - **`check.html` flow:** invalid `FRB1.` code shows error and keeps existing saved state; valid export/import round-trips state; native `<dialog id="reset-dialog">` opens with `Cancel` focused, cancels cleanly with `Esc` leaving state intact, then confirms reset clearing state.
  - **SW cache isolation (Review Focus #5):** seeds `spanish-latte-keep-me`, `my-greek-god-keep-me`, and `french-bread-shell-stale` in `caches`, registers/activates `sw.js`, asserts `spanish-latte-keep-me` and `my-greek-god-keep-me` survive while `french-bread-shell-stale` is deleted and active `french-bread-shell-*` exists.

- [ ] **Step 1: Write `tests/e2e_smoke.py`**
- [ ] **Step 2: Run full verification suite**
  Run:
  ```bash
  npm test
  python3 -m unittest tests.tools_test -v
  python3 tests/e2e_smoke.py
  python3 tools/build.py
  ```
  Expected: Every JS unit test, Python tool test, Playwright E2E check, and build hygiene check PASSES with 0 failures.
- [ ] **Step 3: Fix any defects surfaced by Playwright (if any) and re-run the failing check + full suite**
- [ ] **Step 4: Commit**
  ```bash
  git add tests/e2e_smoke.py
  git commit -m "test: add Playwright E2E smoke suite covering subpath, themes, flows, and SW isolation"
  ```
  (Include any UI/CSS/JS fixes in the appropriate commit if needed, and ensure `git status` is clean.)
