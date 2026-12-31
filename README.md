# French Bread

An adults-only, offline-ready Parisian French (`fr-FR`) conversation PWA for a short trip to Paris.

## What is inside
- **19 beginner lessons in 3 parts:** start from zero French. Each phrase is taught (listen, repeat) before it is tested (recognise, say).
- **6 Paris scenes** (60 **Your Turn** lines + 24 **Parisian replies**): Boulangerie & Café, Bistro & Dining, Metro & Directions, Shops, Markets & Museums, Hotel & Practicals, and Small Talk & Rescue.
- **Your Turn (Speaking Practice):** See English + context + etiquette note, say it aloud, check the French and plain-English phonetic cue, play normal/slow audio, optionally record a local memory-only echo, preview the likely reply, and self-grade on a gentle spaced-repetition schedule (`1, 2, 4, 7` days, `5` new lines/day with a *"Learn 5 more lines"* cramming button).
- **Catch the Reply:** Audio-first Parisian follow-up questions with hidden scene badge in mixed rounds until answered, `Show French` toggle, comeback tips, and anti-confusable distractors.
- **Pocket Phrasebook:** All 84 lines and replies with accent-insensitive live search, `You say` / `They say` filter, scene pills, and 1-tap pinning.
- **Pronunciation Crib:** 4 quick tabs covering silent endings, nasal vowels, key vowel combos, and liaisons & elisions.
- **Audio, Progress & Backup (`check.html`):** Clip QA list, offline Metro MP3 download, local mic echo check, `FRB1.` backup/restore, and confirmed reset dialog.
- **Day & Night Boulangerie & Cobalt theme:** Follows your device preference until toggled, with zero external CDN requests.

## Running locally & testing
```bash
npm run serve                              # http://localhost:8124
npm test                                   # JS unit tests
python3 -m unittest tests.tools_test -v    # Build & audio sync tests
python3 tests/e2e_smoke.py                 # Playwright E2E at / and /french-bread/
python3 tools/build.py                     # Validate hygiene and rebuild sw.js
```

## Generating native French audio in Claude (ElevenLabs MCP)
See [CLAUDE_AUDIO_HANDOFF.md](CLAUDE_AUDIO_HANDOFF.md) for copy-paste instructions. Once MP3s are placed in `audio/`:
```bash
python3 tools/audio_sync.py --sync
python3 tools/audio_sync.py --status
```

Until real MP3s are added, the app automatically falls back to your browser's `fr-FR` Web Speech voice.

## Optional native-speaker spot-check list
- `s1_baguette` (*Une baguette de tradition, s’il vous plaît.*): verify natural stress/pace for bakery shorthand.
- `s2_vegetarien` (*Je suis végétarien. C’est sans viande ?*): consider adding feminine note (*végétarienne*) if needed.
- `s3_navigo` (*Où puis-je acheter un pass Navigo ?*): formal phrasing is correct; locals also say *Où est-ce que je peux…*.
- `s6_comprends_pas` (*Désolé, je ne comprends pas.*): *Désolé* vs *Désolée* for feminine speakers.
- Liaison marks in `#/crib` (`un‿euro`, `C’est‿à`): confirm smooth linking with the chosen ElevenLabs voices once generated.