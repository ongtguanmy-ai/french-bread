# French Bread — Design Specification

- **Date:** 2026-12-31
- **Repository:** `ongtguanmy-ai/french-bread`
- **Target language:** Metropolitan French (`fr-FR`)
- **UI language:** British English (`en-GB`)
- **Deployment target:** Static GitHub Pages subpath (`/french-bread/`) and local `/` HTTP server
- **Visual direction:** **Boulangerie & Cobalt** (with Day and Night views)
- **Architecture:** Zero-build static ES-module PWA (Approach A)

---

## 1. Intent & Why

**French Bread** is a simple, vibrant, adults-only French learning web app built to help an English-speaking adult initiate and handle everyday polite conversations with French-speaking locals during a short trip to Paris — and understand the rapid follow-up questions Parisians actually fire back.

Because the ElevenLabs API does not work reliably inside Antigravity, the app and its static data/audio manifest layer are built first with a deterministic handoff (`audio/clips_todo.json`, `CLAUDE_AUDIO_HANDOFF.md`, and `tools/audio_sync.py`) so the user can generate all native French MP3 clips in Claude via the ElevenLabs MCP connector. Until those MP3s are added, the app works immediately out of the box using the device's built-in `fr-FR` Web Speech voice fallback.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Conversation-first Paris prep** across 6 realistic Paris scenes using polite *vous* forms and the *Bonjour* etiquette rule throughout.
2. **Active oral recall ("Your Turn")** — see English and context, say the French aloud, reveal the French and plain-English phonetic cue, listen normal or slow, optionally record a local memory-only echo, preview the local's likely reply, and self-grade on a gentle spaced-repetition schedule.
3. **Street-speed ear training ("Catch the Reply")** — hear a Parisian's rapid follow-up question in the `local` voice first (text hidden behind a 1-tap toggle) and pick its meaning from 3 non-confusable choices.
4. **Instant Pocket Phrasebook** — zero-friction offline lookup for on-the-street use (even underground on the Paris Metro), covering both what you say and what locals say, with accent-insensitive search, scene filtering, tap-to-play audio, and personal pinned items.
5. **Compact 4-part Pronunciation Crib** — quick visual + audible guide to the 4 traps that trip adults up in spoken French (silent endings, nasal vowels, key vowel combos, liaisons & elisions).
6. **Vibrant, unmistakably French design** — the chosen **Boulangerie & Cobalt** palette with Day and Night themes, tri-colour Parisian awning accents, enamel street-plaque badges, bespoke inline SVGs, and self-hosted OFL typography.
7. **Clean, low-credit Claude ElevenLabs MCP handoff** — single source of truth for clip IDs, 2 contrasting voices (`traveler` and `local`), local free `ffmpeg` slow-clip generation, stale-recording detection, manifest sync, and a standalone Audio QA & backup page (`check.html`).

### Non-Goals
- No children's track or dual-door landing screen.
- No comprehensive A1/A2 grammar textbook or verb conjugation tables.
- No heavy vocabulary flashcards, matching boards, tile-builder puzzles, or gamification (no XP, streaks, coins, or leaderboards).
- No hosted backend server, user accounts, or cloud database.
- No server upload or persistent storage of microphone recordings.

### Anti-Goals
- A cluttered multi-mode UI that overwhelms someone preparing for a short trip.
- Muted, generic, or sterile styling, or cliché clip-art flags.
- Missing MP3s producing dead buttons, console errors, or hung audio states before Claude generates the recordings.
- Service worker cache collisions or `localStorage` leaks with sibling repos hosted on the same GitHub Pages origin (`/spanish-latte/` and `/My-Greek-God/`).
- Informal *tu* where Parisian strangers expect polite *vous*, or omitting *Bonjour* / *Bonsoir* on counter and service openers.

---

## 3. Constraints

- **Offline-first & mobile-ready:** Must work cleanly on a `390×844` phone viewport and desktop viewports (`1280×800`) with zero horizontal overflow and zero external CDN requests at runtime (all fonts self-hosted under `fonts/`, all illustrations inline SVG in `js/art.js`).
- **Subpath-safe relative URLs only:** Zero leading `/` asset paths in HTML, CSS, JS, `manifest.webmanifest`, `audio/manifest.json`, or `sw.js`, so `/` and `/french-bread/` behave identically.
- **Standalone spec / origin isolation:** `My-Greek-God` and `spanish-latte` serve as architectural precedent only; this specification is self-contained and standalone. The only cross-repo contract is safe coexistence on the shared GitHub Pages origin:
  - **Two-cache Service Worker strategy** strictly under the `french-bread-` prefix:
    - `french-bread-shell-<shellHash>`: precaches the lightweight app shell, CSS, JS modules, fonts, icons, and manifests on `install` (so UI updates never force re-downloading audio).
    - `french-bread-audio-<audioHash>`: runtime cache-first as clips play, plus a one-tap **"Save all audio for offline Paris use"** button on `check.html` (and a subtle status pill when real MP3s are available) that caches all normal `audio/*.mp3` files (~2.5 MB) ahead of the trip. `_slow.mp3` files cache lazily on play and fall back offline to pitch-preserved `playbackRate = 0.75` on the cached normal MP3.
    - On `activate`, delete any cache starting with `french-bread-` that does not match either active cache name (strictly preserving `spanish-latte-*` and `my-greek-god-*`).
  - `localStorage` keys strictly `frb1-state`, `frb1-prefs`, and `frb1-theme`.
  - Backup codec prefix strictly `FRB1.` (UTF-8-safe base64url-encoded JSON).
- **Security & hygiene:** Never commit API keys or secrets. `tools/build.py` validates secret patterns, relative-only asset paths, and manifest integrity, and generates `sw.js`.
- **Accessibility:** WCAG AA contrast (`>= 4.5:1`) in both Day and Night modes, minimum `44×44px` tap targets, `prefers-reduced-motion` support, skip link, visible keyboard focus rings, semantic headings, and `aria-live="polite"` feedback regions.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Zero-build static ES-module PWA** | Mirrors `My-Greek-God` and `spanish-latte`: `index.html`, `style.css`, vanilla ES modules in `js/`, self-hosted OFL fonts, bespoke inline Parisian SVGs, `check.html`, generated `sw.js`, and Python build/audio-sync scripts. | Direct DOM rendering instead of a component framework (completely comfortable for 4 focused views, less ideal only if this grew into a huge multi-user platform). Instant GitHub Pages hosting, zero build pipeline, 100% offline in the Paris Metro, and zero rebuild friction when Claude drops MP3s into `audio/`. | **Chosen by user** |
| **B. Vite + Preact/React static SPA** | Same offline PWA and static audio handoff, built with a component framework and bundler. | Nicer component ergonomics if the UI expanded heavily later, but introduces a bundler/GitHub Actions pipeline and requires rebuilding `dist/` after adding MP3s in Claude. | Rejected |
| **C. Hosted backend + web app** | Adds a server API for cloud progress sync or live TTS proxying. | Syncs across devices without backup codes, but requires hosting/ops, weakens offline Metro reliability, and is unnecessary since ElevenLabs clips are pre-generated statically in Claude. | Rejected |

---

## 5. Curriculum & Product Design

### 5.1 Six Paris Scenes
6 scenes × (**10 Your Turn lines** + **4 Parisian Replies**) = **60 speaking lines** and **24 rapid replies**. Every counter/service opener applies the polite *Bonjour* rule and uses *vous* where Parisians expect formal politeness.

1. **`s1` — Boulangerie & Café (*À la boulangerie*)**
   - Your Turn covers: greeting, ordering a *café crème*, croissant, baguette, *sur place ou à emporter*, milk/sugar adjustments, price check, paying, and warm goodbye.
   - Replies: *Sur place ou à emporter ?*, *Avec ceci ?*, *Ça sera tout ?*, *Par carte ou en espèces ?* (`tooAlike` pairs *Avec ceci ?* and *Ça sera tout ?* so they are never placed together as distractors.)
2. **`s2` — Bistro & Dining (*Au bistro*)**
   - Your Turn covers: table for two, seeing the menu, ordering, *une carafe d'eau*, dietary notes (*végétarien* / *sans noix*), complimenting the food, asking for the bill (*l'addition*), finding the toilets.
   - Replies: *Vous avez réservé ?*, *Vous avez choisi ?*, *Comme boisson ?*, *Vous prenez un dessert ou un café ?*
3. **`s3` — Metro & Getting Around (*Dans le métro*)**
   - Your Turn covers: buying tickets / Navigo pass, asking *Pour aller à…*, walking distance, left/right/straight, exiting a crowded train (*Excusez-moi, je descends*), giving a taxi/address.
   - Replies: *C'est la ligne quatre, direction…*, *C'est à cinq minutes à pied.*, *Prenez la première à droite.*, *Descendez au prochain arrêt.*
4. **`s4` — Shops, Markets & Museums (*Boutiques & musées*)**
   - Your Turn covers: browsing (*Je regarde juste*), asking prices, sizes/colours, trying on, museum ticket & audioguide, closing time, deciding to buy (*Je vais prendre ça*).
   - Replies: *Je peux vous aider ?*, *Quelle taille faites-vous ?*, *Vous payez sans contact ?*, *Nous fermons à dix-huit heures.*
5. **`s5` — Hotel & Practicals (*À l'hôtel*)**
   - Your Turn covers: reservation check-in, breakfast hours, Wi-Fi code, luggage storage, pharmacy / headache help, asking reception for a taxi.
   - Replies: *Votre passeport, s'il vous plaît.*, *Le petit-déjeuner est de sept heures à dix heures.*, *Votre chambre est au troisième étage.*, *Voici votre clé et le code Wi-Fi.*
6. **`s6` — Polite Small Talk & Rescue (*Petits mots & secours*)**
   - Your Turn covers: *Excusez-moi de vous déranger*, *Parlez-vous anglais ?*, asking to speak slower or repeat, *Je ne comprends pas*, short Paris trip chat, complimenting the neighbourhood, warm goodbyes.
   - Replies: *Bien sûr, pas de problème !*, *Vous venez d'où ?*, *C'est votre première fois à Paris ?*, *Bon séjour à Paris !*

### 5.2 Four-Part Pronunciation Crib (`#/crib`)
Compact 4-tab view with ~20 audible example chips highlighting silent letters, nasal vowels, tricky vowels, and linked sounds:
1. **Silent Endings** — CaReFuL consonants (`c`, `r`, `f`, `l`) vs. silent final `-s`, `-t`, `-d`, `-x`, `-ent`.
2. **Nasal Vowels** — `on`, `an` / `en`, `in` / `ain` / `un`.
3. **Key Vowel Combos** — `ou`, `au` / `eau`, `oi`, `ai` / `ei`, `eu` / `œu`, plus `u` vs. `ou`.
4. **Liaisons & Elisions** — `les‿amis`, `vous‿avez`, `un‿euro`, `l'addition`, `s'il vous plaît`.

Where a crib example matches an existing scene phrase, it reuses that clip ID rather than generating a duplicate recording, keeping total unique ElevenLabs clips around **100–105**.

### 5.3 Routes & Screen Behaviour
- **`#/` — Home Hub**
  - Header with brand mark, Day/Night theme toggle (`js/theme.js`), and link to `check.html` (*Audio & Backup*).
  - **Today's 5-Minute Queue** card (shows count of due + new speaking lines; launches `#/speak/today`).
  - Quick **Catch Replies Mix** button (launches `#/replies/mix`), plus shortcuts to **Pocket Phrasebook** (`#/pocket`) and **Pronunciation Crib** (`#/crib`).
  - Subtle offline-audio status pill when real MP3s exist in `audio/manifest.json` (links to `check.html` to save all normal MP3s for offline Paris use).
  - 6 vibrant Paris scene cards showing enamel badge, inline SVG scene icon, mastery counts (**sticking** = speaking lines at `box >= 2`, e.g. `4/10 sticking`; **caught** = replies with `correct >= 2`, e.g. `2/4 caught`), and direct links to `Speak`, `Replies`, and `Pocket` for that scene.
- **`#/speak/today` and `#/scene/<id>/speak` — Your Turn (Speaking Practice)**
  - Leitner spaced-repetition schedule (`GAPS = [1, 2, 4, 7]` days, `NEW_PER_DAY = 5`).
  - `#/speak/today` queues all due lines first, then up to `NEW_PER_DAY = 5` unseen lines (counting any already started today). On completion, shows a **"Learn 5 more lines"** button that adds a temporary `+5` bonus for the active session so someone cramming before a short trip is never blocked.
  - `#/scene/<id>/speak` lets the learner rehearse **all 10 lines** of that scene freely anytime (not gated by `NEW_PER_DAY`), while still recording `Got it` / `Still shaky` updates into `frb1-state.lines` so every practice counts.
  - Card shows English prompt, brief situational context, and optional etiquette note (e.g., *Always open with Bonjour!*).
  - Learner says it aloud, then taps **Check French** to reveal: French text (`lang="fr"`), plain-English pronunciation cue (stressed/key syllables easy to scan), `Listen` (`1.0×`), `Slow` (`0.75×`), `Echo` (local `MediaRecorder`, max 8s, memory-only, auto-stops on `visibilitychange`), and a paired **"What they might reply"** strip playable in the `local` voice.
  - Self-grade: **Still shaky** resets line to box `0` (due today and re-queued within the active session) / **Got it** advances the Leitner box and sets the next due day.
- **`#/replies/mix` and `#/scene/<id>/replies` — Catch the Reply (Ear Training)**
  - `#/scene/<id>/replies` runs all **4** replies for that scene (unseen / lowest-accuracy first).
  - `#/replies/mix` runs a focused **8-question** mixed round across all 6 scenes (unseen / lowest-accuracy first), with a **"Play 8 more"** button on completion.
  - `#/replies/mix` **hides the scene badge until after the user answers** so it never leaks the answer.
  - Audio-first playback of a Parisian reply in the `local` voice with `Replay` (`1.0×`) and `Slower` (`0.75×`). French transcript stays hidden behind a 1-tap `Show French` toggle.
  - 3 non-confusable English choices: replies support an optional `tooAlike: string[]` exclusion list (explicitly pairing `s1`'s *Avec ceci ?* and *Ça sera tout ?*). Distractor selection prefers non-confusable replies from the same scene first, then deterministically fills remaining slots (up to 2 distractors / 3 total choices) from other scenes.
  - On selection: immediate visual + accessible feedback, reveals scene badge, French text, phonetic cue, and a brief suggested comeback tip, and updates `frb1-state.replies[replyId]`.
- **`#/pocket` and `#/scene/<id>/pocket` — Pocket Phrasebook**
  - Contains all **84 items**: 60 `Your Turn` lines badged **You say** (`traveler` voice) + 24 Parisian replies badged **They say** (`local` voice).
  - Speaker filter toggle (`All` / `You say` / `They say`) alongside scene pills (`All`, `Pinned`, `s1`–`s6`).
  - Accent-insensitive live search across English and French (so `cafe` matches `café`, `addition` matches `l'addition`, `ou` matches `où`).
  - Each row offers tap-to-play normal/slow audio and a 1-tap Pin/Star toggle persisted in `frb1-state.pins` (accepts both line IDs and reply IDs).
- **`#/crib` — Pronunciation Crib**
  - 4 horizontal tabs on a single compact strip, showing concise rule explanation, visually marked example spans (silent letters muted/struck subtly, nasals tinted gold, liaisons bridged with `‿`), and tap-to-listen normal/slow chips.
- **`check.html` — Audio QA, Progress & Backup**
  - Audio status summary (MP3 clips loaded vs. total expected, stale clip warning count if any, active browser Web Speech fallback voice name & language).
  - **"Save all audio for offline Paris use"** button (caches all normal `audio/*.mp3` files into `french-bread-audio-<audioHash>` with live progress count, disabled gracefully while `clips: {}` is empty).
  - Filterable per-clip playback QA list (`All`, `Missing MP3`, `Real MP3`, `Stale`) with play/slow controls.
  - Local microphone echo self-test.
  - Per-scene mastery overview showing both **practised** (`box >= 1`) and **sticking** (`box >= 2`) speaking counts plus **caught** (`correct >= 2`) reply counts, so Day 1 progress is immediately visible.
  - `FRB1.` backup export/copy and import/restore (strict schema validation; never overwrites or wipes existing state if the pasted code is invalid or corrupted).
  - Two-step confirmed Reset Progress action.

---

## 6. Visual Design — Boulangerie & Cobalt (User's Pick)

### 6.1 Colour Tokens
| Role | Day (`data-theme="light"`) | Night (`data-theme="dark"`) |
|---|---|---|
| Page background | `#FFFDF7` (Linen Crème) | `#0E1633` (Midnight Seine) |
| Card surface | `#FFFFFF` | `#16214A` |
| Border | `#E2D8C3` | `#2B3E7A` |
| Primary ink | `#131B3A` (Midnight Navy) | `#F8FAFF` |
| Muted ink | `#525C7A` (Slate Indigo) | `#B6C3E8` |
| Primary accent (Cobalt) | `#1446D6` (text `#FFFFFF`) | `#5C87FF` (text `#081029`) |
| Gold accent (Croissant) | `#F59E0B` (soft `#FEF3C7` / ink `#78350F`) | `#FBBF24` (soft `#3A2E14` / ink `#FDE68A`) |
| Cerise accent (Bistro) | `#E11D48` (soft `#FFE4E6` / ink `#9F1239`) | `#FB7185` (soft `#3E1A2A` / ink `#FECDD3`) |
| Emerald success (Metro) | `#059669` (soft `#D1FAE5` / ink `#065F46`) | `#34D399` (soft `#12382C` / ink `#A7F3D0`) |

Per-scene badge accents (vibrant, high contrast): `s1` `#1446D6`, `s2` `#E11D48`, `s3` `#059669`, `s4` `#D97706`, `s5` `#6D28D9`, `s6` `#EA580C`.

### 6.2 Signature Parisian Touches & Typography
- Tri-colour vibrant awning stripe accent (`Cobalt → Gold → Cerise`) on headers/featured cards.
- Parisian enamel street-plaque styling on scene badges.
- Bespoke vibrant inline SVG illustrations in `js/art.js` covering the brand emblem (`logo_french_bread`) and all 6 scenes plus crib/empty-state marks (no emoji-only placeholders).
- Self-hosted OFL fonts in `fonts/` verified to include full French diacritics (`à â æ ç é è ê ë î ï ô œ ù û ü ÿ « » ’`):
  - **Playfair Display** for editorial headings and highlighted French phrases.
  - **Plus Jakarta Sans** for clean UI controls, English prompts, and phonetic cues.
- Pre-paint `js/theme.js` (loaded synchronously in `<head>`) follows `prefers-color-scheme` until the user toggles Day/Night, persisting choice in `frb1-theme` and updating `<meta name="theme-color">`.

---

## 7. State Schema, Audio Runtime & Claude ElevenLabs MCP Handoff

### 7.1 Local State & `FRB1.` Backup Schema (`js/session.js`)
Stored under `localStorage['frb1-state']` and serialized with UTF-8-safe base64url JSON prefixed by `FRB1.`:
```json
{
  "v": 1,
  "lines": {
    "s1_bonjour_cafe": { "box": 2, "due": 20820, "first": 20817 }
  },
  "replies": {
    "r1_sur_place": { "box": 2, "seen": 3, "correct": 2, "lastSeen": 20818 }
  },
  "pins": ["s1_bonjour_cafe", "r1_sur_place"]
}
```
- `lines[lineId]`: `box` integer `0..4`, `due` integer day index, `first` integer day index.
- `replies[replyId]`: `box` integer `0..4`, `seen` integer `>= 0`, `correct` integer `0..seen`, `lastSeen` integer day index (no multi-day lockout; `correct >= 2` counts as **caught**).
- `pins`: deduplicated array containing valid line IDs or reply IDs.
- `frb1-prefs`: `{ sfx: true }` (boolean sound-effects toggle).
- `frb1-theme`: `'light' | 'dark'` (only written when user manually toggles).
- Import validation rejects unknown versions, malformed JSON, or invalid entries cleanly without modifying existing saved state, and drops unknown IDs gracefully only after confirming valid structure (keeping all valid lines/replies/pins).

### 7.2 Single Source of Truth (`js/scenes.js`)
Every audio item has a unique safe ID (`^[a-z0-9_]+$`), NFC-normalised `ttsText`, `sceneId` (or `crib`), `kind` (`line | reply | crib`), and `voice` role:
- `traveler`: Learner's own spoken lines (`Your Turn` + Pocket `You say` rows).
- `local`: Parisian replies (`Catch the Reply`, reply preview strip, Pocket `They say` rows, and optional crib contrast examples).

### 7.3 Browser Audio Runtime (`js/audio.js`)
- Single shared `AudioContext`, iOS silent-WAV mute-switch unlock, `visibilitychange` recovery.
- Loads relative `./audio/manifest.json` gracefully (never throws on empty `clips: {}` or 404).
- Monotonic playback token cancels stale clips immediately when tapping fast.
- Prefers real MP3 from manifest; for slow mode (`0.75×`), uses `slowUrl` if present and cached/reachable, otherwise falls back to pitch-preserved `playbackRate = 0.75` on the normal MP3.
- On missing or failed MP3, falls back automatically to `speechSynthesis` (`fr-FR` → `fr-CA` → `fr-BE` → `fr-CH` → `fr`, rate `0.95` normal / `0.72` slow) with `voiceschanged` wait and an `8000ms` safety timeout so UI never deadlocks.
- Instant Web Audio synthesized micro-SFX (`tick`, `pop`, `chime`, `soft`, `complete`), toggleable in `frb1-prefs`.
- Exposes a helper for `check.html` to cache all normal `audio/*.mp3` files into the active `french-bread-audio-<audioHash>` Cache Storage bucket via `fetch` + `cache.put` (reporting progress and failing cleanly if offline).

### 7.4 Manifest Schema (`audio/manifest.json`)
Ships initially valid and ready for Claude to populate:
```json
{
  "version": 1,
  "locale": "fr-FR",
  "modelId": "eleven_multilingual_v2",
  "outputFormat": "mp3_44100_64",
  "voices": {},
  "generatedAt": null,
  "totalCharacterCost": 0,
  "clips": {}
}
```
When synced, each entry under `clips[clipId]` contains:
`{ sourceHash, mp3Sha256, text, voice, audioUrl: "audio/<id>.mp3", slowUrl: "audio/<id>_slow.mp3" | null, bytes, characterCost, requestId: string | null, stale?: boolean }`.
All URLs are strictly relative.

### 7.5 Claude MCP Handoff Tool (`tools/audio_sync.py`)
- **`python3 tools/audio_sync.py --export`**: Extracts all unique clips from `js/scenes.js` via Node and generates:
  - `audio/clips_todo.json` (ordered list with `id`, `text`, `voice`, `sceneId`, `kind`, `audioUrl`, `slowUrl`, `sourceHash`, `charCount`).
  - `CLAUDE_AUDIO_HANDOFF.md` (clear copy-paste instructions for Claude + ElevenLabs MCP: pick 2 contrasting native `fr-FR` voices for `traveler` and `local`, use `eleven_multilingual_v2` and `mp3_44100_64`, save files to `audio/<id>.mp3`, optionally write sidecar `audio/voices.json`, then run `--sync`).
- **`python3 tools/audio_sync.py --sync [--accept-existing] [--require-ffmpeg]`**:
  - Scans `audio/*.mp3` (excluding `*_slow.mp3`).
  - **Optional sidecar `audio/voices.json`**: If present (`{ modelId, voices: { traveler: { voiceId, name }, local: { voiceId, name } }, clips: { [id]: { requestId, characterCost } } }`), merges voice and per-clip metadata. When absent, gracefully sets `requestId: null`, computes `characterCost = len(ttsText)`, and preserves any existing `voices` block in `audio/manifest.json`.
  - **Stale MP3 detection**: Computes `sourceHash = SHA-256(locale|voice|ttsText)` and `mp3Sha256 = SHA-256(raw MP3 bytes)`. If a clip's `ttsText` is later edited in `js/scenes.js` (`sourceHash` changes) while `mp3Sha256` matches the previously synced recording, `--sync` keeps the old `text`, sets `stale: true`, and warns loudly in `--sync` and `--status` output until a new MP3 replaces it (or `--accept-existing` explicitly clears the flag and updates `sourceHash`).
  - **Slow MP3 generation & missing `ffmpeg`**: When `ffmpeg` is available, generates `audio/<id>_slow.mp3` locally (`atempo=0.75`) at zero ElevenLabs credit cost. If `ffmpeg` is missing, logs a clear warning and still emits valid `audio/manifest.json` with `slowUrl: null` (letting `js/audio.js` fall back to pitch-preserved `playbackRate = 0.75`), exiting `0` unless `--require-ffmpeg` is passed.
  - Invokes `tools/build.py` to refresh `sw.js` (updating `french-bread-shell-<shellHash>` and `french-bread-audio-<audioHash>`).
- **`python3 tools/audio_sync.py --status`**: Prints exact present, missing, and stale clip counts per scene/voice plus remaining character count.

---

## 8. File Layout & Verification Plan

### Planned File Layout
```
french-bread/
├── index.html                    # Main PWA shell
├── check.html                    # Audio QA, offline audio download, progress, FRB1. backup & reset
├── style.css                     # Boulangerie & Cobalt Day/Night tokens + responsive layout
├── manifest.webmanifest          # Relative "./" PWA manifest
├── sw.js                         # Generated by tools/build.py (french-bread-shell-* & french-bread-audio-*)
├── package.json                  # {"type":"module","private":true,"scripts":{...}}
├── .gitignore
├── .nojekyll
├── README.md
├── CLAUDE_AUDIO_HANDOFF.md       # Generated by tools/audio_sync.py --export
├── docs/superpowers/specs/       # This design doc
├── audio/
│   ├── manifest.json             # Valid empty manifest ready for Claude MP3s
│   └── clips_todo.json           # Generated clip list for ElevenLabs MCP
├── fonts/                        # Self-hosted Playfair Display & Plus Jakarta Sans (OFL woff2 + licenses)
├── icons/                        # icon-180.png, icon-192.png, icon-512.png, icon-maskable-512.png
├── js/
│   ├── scenes.js                 # Single source of truth: 6 scenes, 60 lines, 24 replies, ~20 crib chips
│   ├── session.js                # Pure state/Leitner/reply/pin/search/FRB1. backup engine (no DOM)
│   ├── audio.js                  # AudioContext + manifest + slow + Web Speech fr-FR fallback + SFX + cache helper
│   ├── record.js                 # Local-only MediaRecorder echo-repeat helper (max 8s)
│   ├── art.js                    # Bespoke vibrant Parisian inline SVGs
│   ├── theme.js                  # Synchronous pre-paint Day/Night switcher (frb1-theme)
│   ├── app.js                    # Hash router & lean screens (Home, Speak, Replies, Pocket, Crib)
│   └── check.js                  # Audio QA, offline audio download, mic self-test, FRB1. backup & reset UI
├── tools/
│   ├── build.py                  # Two-cache SW generator + secret/relative-path/manifest validator
│   ├── audio_sync.py             # --export / --sync / --status for Claude ElevenLabs MCP handoff
│   └── icons.py                  # Renders icons/*.png (Cobalt & croissant-gold emblem)
└── tests/
    ├── scenes.test.js            # NFC, IDs, diacritics, scene counts, reply links, tooAlike, zero duplicates
    ├── session.test.js           # Leitner, +5 cram bonus, scene free-play, replies, pins, distractors, FRB1. fuzzing
    ├── assets.test.js            # SVG art coverage, relative paths, icons, fonts, zero secrets
    ├── tools_test.py             # build.py & audio_sync.py mocked unit tests (incl. stale detection & no ffmpeg)
    └── e2e_smoke.py              # Playwright E2E at / and /french-bread/, Day/Night, mobile & desktop
```

### Verification Suite
- `node --test tests/*.test.js` — pure curriculum, SRS, reply/pin/search, backup codec, and asset/hygiene checks.
- `python3 -m unittest tests.tools_test` — `build.py` (two-cache SW generation, `french-bread-` isolation, secret & absolute-path rejection) and `audio_sync.py` (`--export`, `--sync` with mocked `ffmpeg`, missing `ffmpeg` fallback, optional `audio/voices.json`, stale MP3 detection, `--status`).
- `python3 tests/e2e_smoke.py` — Playwright checks at both `/` and `/french-bread/` subpath across `390×844` and `1280×800`, Day and Night themes, zero console/page errors, zero horizontal overflow, full Speaking loop (plus scene free-play & "Learn 5 more"), Catch Reply flow (hidden scene badge until answered), Pocket search (`All / You say / They say` + pinning), Crib tab switching, `check.html` backup/restore + reset, and SW cache isolation (verifies `spanish-latte-*` and `my-greek-god-*` survive while stale `french-bread-*` caches are removed).

---

## 9. Decisions & Calls

### Decided by the user
- **Scope:** Paris Conversation-First (Option 1) with **Speak + Catch the Parisian's Reply** (Option 1), adults-only, simple French for a short trip to Paris.
- **Architecture:** Approach A — zero-build static ES-module PWA matching `My-Greek-God` and `spanish-latte` as precedent.
- **Visual Direction:** Palette 1 — **Boulangerie & Cobalt** (with Day and Night modes).
- **Audio Workflow:** Claude + ElevenLabs MCP connector generates voice MP3s after the app and backend/manifest layer are built.

### Calls made in this design (for user review)
- **6 Paris scenes × (10 Your Turn lines + 4 Replies)** = 60 lines + 24 replies, plus ~20 Pronunciation Crib chips reusing existing clips where possible (~100–105 unique ElevenLabs clips across 2 voices: `traveler` and `local`).
- **Speaking queue, cramming override & mastery:** `NEW_PER_DAY = 5` on Today's Queue with a *"Learn 5 more lines"* button for pre-trip cramming; single-scene Speak unlocks all 10 lines freely while saving SRS progress; `box >= 2` counts as **"sticking"** (`check.html` also displays `practised` at `box >= 1`).
- **Audio-first Catch the Reply:** 4-card per-scene rounds or 8-card mixed rounds (*"Play 8 more"* on finish), scene badge hidden until answered in mixed mode, `Show French` toggle, comeback tip, `tooAlike` exclusions (`Avec ceci ?` vs. `Ça sera tout ?`), and `correct >= 2` counts as **"caught"**.
- **Pocket Phrasebook scope:** All 84 items (60 **You say** in `traveler` voice + 24 **They say** in `local` voice), speaker toggle, accent-insensitive live search, and 1-tap pinning saved in `frb1-state.pins`.
- **Two-cache Metro offline strategy:** `french-bread-shell-<shellHash>` precaches app shell/fonts/icons; `french-bread-audio-<audioHash>` caches audio at runtime plus a 1-tap *"Save all audio for offline Paris use"* button on `check.html` (normal MP3s; slow MP3s cache lazily with `playbackRate = 0.75` fallback).
- **Resilient Claude MCP sync (`tools/audio_sync.py`):** Optional `audio/voices.json` sidecar, automatic stale-MP3 detection (`sourceHash` + `mp3Sha256`) if French text changes later, and graceful fallback (`slowUrl: null`) if `ffmpeg` is missing.
- **Typography & UI copy:** Self-hosted OFL fonts **Playfair Display** + **Plus Jakarta Sans**, and British English (`en-GB`) UI copy.

### Left to the builder
- Exact French wording and phonetic spellings within the scene/etiquette constraints (flagging any phrasing for native-speaker spot-check in `README.md` / `PROGRESS.md`).
- Exact inline SVG illustration paths and iconography in `js/art.js` and `tools/icons.py`.
- Synthesized micro-SFX oscillator frequencies and envelopes in `js/audio.js`.
- Internal CSS layout rules, helper names, and test fixtures.
