# Claude ElevenLabs MCP Audio Handoff

Use this file with the **ElevenLabs MCP connector in Claude** to generate the native Metropolitan French (`fr-FR`) recordings for **French Bread**.

## Summary
- **Total unique clips:** 112 (81 `traveler` lines, 31 `local` Parisian replies/contrasts)
- **Total characters:** 3003
- **Model:** `eleven_multilingual_v2`
- **Output format:** `mp3_44100_64`
- **Source list:** `audio/clips_todo.json`

## Voice Roles
Pick **two contrasting native French (`fr-FR`) voices** from ElevenLabs:
1. **`traveler`**: calm, clear, natural adult learner/speaker voice (used for "Your Turn" and Pocket "You say").
2. **`local`**: brisk, warm, natural Parisian host/server voice (used for "Catch the Reply" and Pocket "They say").

## Step-by-Step Instructions for Claude
1. Read `audio/clips_todo.json`.
2. Generate only the normal-speed MP3s (`audio/<id>.mp3`) using `eleven_multilingual_v2` and `mp3_44100_64`. **Do not generate `_slow.mp3` via ElevenLabs** because `tools/audio_sync.py --sync` creates slow clips locally with `ffmpeg` at zero credit cost.
3. Save each file strictly to its `audioUrl` path (e.g. `audio/s1_bonjour_cafe.mp3`).
4. Optionally save metadata to `audio/voices.json` using this schema:
```json
{
  "modelId": "eleven_multilingual_v2",
  "voices": {
    "traveler": { "voiceId": "<ELEVENLABS_VOICE_ID>", "name": "<VOICE_NAME>" },
    "local": { "voiceId": "<ELEVENLABS_VOICE_ID>", "name": "<VOICE_NAME>" }
  },
  "clips": {
    "s1_bonjour_cafe": { "requestId": "<REQUEST_ID>", "characterCost": 53 }
  }
}
```
5. After placing the MP3s in `audio/`, run locally:
```bash
python3 tools/audio_sync.py --sync
python3 tools/audio_sync.py --status
npm test
```

## Notes
- If `ffmpeg` is installed, `--sync` creates `audio/<id>_slow.mp3` (`atempo=0.75`). If `ffmpeg` is absent, `--sync` still succeeds with `slowUrl: null` and the browser applies pitch-preserved `0.75x` playback automatically.
- If a French line in `js/scenes.js` is edited after recording, `--sync` flags that clip `stale: true` rather than overwriting its original `text` silently. Re-record that clip or pass `--accept-existing`.
