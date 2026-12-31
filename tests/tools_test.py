from __future__ import annotations

import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest import mock

import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import audio_sync  # type: ignore  # noqa: E402
import build  # type: ignore  # noqa: E402


class AudioSyncAndBuildTests(unittest.TestCase):
    def make_fixture_repo(self, tmp: str) -> Path:
        root = Path(tmp)
        (root / "js").mkdir()
        (root / "audio").mkdir()
        (root / "fonts").mkdir()
        (root / "icons").mkdir()

        shutil.copy(ROOT / "package.json", root / "package.json")
        shutil.copy(ROOT / "js" / "scenes.js", root / "js" / "scenes.js")
        shutil.copy(ROOT / "audio" / "manifest.json", root / "audio" / "manifest.json")
        (root / "index.html").write_text(
            '<!doctype html><html lang="en-GB"><head><link rel="stylesheet" href="style.css"></head><body></body></html>',
            encoding="utf-8",
        )
        (root / "check.html").write_text(
            '<!doctype html><html lang="en-GB"><head><link rel="stylesheet" href="style.css"></head><body></body></html>',
            encoding="utf-8",
        )
        (root / "style.css").write_text("body { color: #131B3A; }\n", encoding="utf-8")
        (root / "manifest.webmanifest").write_text(
            json.dumps({"start_url": "./", "scope": "./", "icons": []}),
            encoding="utf-8",
        )
        (root / "js" / "app.js").write_text("export const ok = true;\n", encoding="utf-8")
        (root / "fonts" / "dummy.woff2").write_bytes(b"wOF2test")
        (root / "icons" / "icon-192.png").write_bytes(b"\x89PNGtest")
        return root

    def test_export_handoff_writes_clips_todo_and_instructions(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_fixture_repo(tmp)
            clips = audio_sync.extract_clips(root)
            self.assertGreaterEqual(len(clips), 90)
            res = audio_sync.export_handoff(root)
            self.assertEqual(res["count"], len(clips))

            todo = json.loads((root / "audio" / "clips_todo.json").read_text(encoding="utf-8"))
            self.assertEqual(len(todo["clips"]), len(clips))
            first = todo["clips"][0]
            self.assertEqual(
                first["sourceHash"],
                audio_sync.source_hash("fr-FR", first["voice"], first["text"]),
            )
            self.assertFalse(first["audioUrl"].startswith("/"))

            handoff = (root / "CLAUDE_AUDIO_HANDOFF.md").read_text(encoding="utf-8")
            for term in ("traveler", "local", "eleven_multilingual_v2", "mp3_44100_64", "audio/voices.json"):
                self.assertIn(term, handoff)

    def test_sync_without_ffmpeg_or_sidecar_sets_slow_url_none_and_require_ffmpeg_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_fixture_repo(tmp)
            clips = audio_sync.extract_clips(root)
            target = clips[0]
            mp3_path = root / "audio" / f"{target['id']}.mp3"
            mp3_path.write_bytes(b"ID3fake-mp3-bytes-1")

            with mock.patch.object(audio_sync.shutil, "which", return_value=None):
                res = audio_sync.sync_audio(root, skip_build=True)
                self.assertEqual(res["synced"], 1)
                self.assertEqual(res["stale"], 0)

                manifest = json.loads((root / "audio" / "manifest.json").read_text(encoding="utf-8"))
                entry = manifest["clips"][target["id"]]
                self.assertIsNone(entry["slowUrl"])
                self.assertIsNone(entry["requestId"])
                self.assertEqual(entry["characterCost"], len(target["text"]))
                self.assertEqual(entry["audioUrl"], f"audio/{target['id']}.mp3")

                with self.assertRaises(RuntimeError):
                    audio_sync.sync_audio(root, require_ffmpeg=True, skip_build=True)

    def test_sync_with_mocked_ffmpeg_and_voices_sidecar(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_fixture_repo(tmp)
            clips = audio_sync.extract_clips(root)
            target = clips[0]
            (root / "audio" / f"{target['id']}.mp3").write_bytes(b"ID3fake-mp3-bytes-2")
            sidecar = {
                "modelId": "eleven_multilingual_v2",
                "voices": {
                    "traveler": {"voiceId": "v_trav", "name": "Camille"},
                    "local": {"voiceId": "v_loc", "name": "Lucas"},
                },
                "clips": {
                    target["id"]: {"requestId": "req_123", "characterCost": 42}
                },
            }
            (root / "audio" / "voices.json").write_text(json.dumps(sidecar), encoding="utf-8")

            real_run = audio_sync.subprocess.run
            ffmpeg_calls = []

            def fake_run(cmd, check, capture_output, text):
                if cmd[0] == "node":
                    return real_run(cmd, check=check, capture_output=capture_output, text=text)
                ffmpeg_calls.append(cmd)
                Path(cmd[-1]).write_bytes(b"ID3slow-mp3")
                return mock.Mock(returncode=0)

            with (
                mock.patch.object(audio_sync.shutil, "which", return_value="/usr/bin/ffmpeg"),
                mock.patch.object(audio_sync.subprocess, "run", side_effect=fake_run),
            ):
                res = audio_sync.sync_audio(root, skip_build=True)
                self.assertEqual(res["synced"], 1)
                self.assertEqual(len(ffmpeg_calls), 1)
                self.assertIn("atempo=0.75", " ".join(ffmpeg_calls[0]))

            manifest = json.loads((root / "audio" / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["voices"]["traveler"]["name"], "Camille")
            entry = manifest["clips"][target["id"]]
            self.assertEqual(entry["requestId"], "req_123")
            self.assertEqual(entry["characterCost"], 42)
            self.assertEqual(entry["slowUrl"], f"audio/{target['id']}_slow.mp3")

    def test_stale_mp3_detection_and_accept_existing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_fixture_repo(tmp)
            clips = audio_sync.extract_clips(root)
            target = clips[0]
            (root / "audio" / f"{target['id']}.mp3").write_bytes(b"ID3original-audio")

            with mock.patch.object(audio_sync.shutil, "which", return_value=None):
                audio_sync.sync_audio(root, skip_build=True)

            # Edit ttsText in js/scenes.js while leaving the MP3 bytes identical
            scenes_path = root / "js" / "scenes.js"
            orig_src = scenes_path.read_text(encoding="utf-8")
            old_line = f"ttsText: '{target['text']}'"
            new_line = f"ttsText: '{target['text']} Merci.'"
            self.assertIn(old_line, orig_src)
            scenes_path.write_text(orig_src.replace(old_line, new_line, 1), encoding="utf-8")

            with mock.patch.object(audio_sync.shutil, "which", return_value=None):
                res_stale = audio_sync.sync_audio(root, skip_build=True)
                self.assertEqual(res_stale["stale"], 1)
                manifest = json.loads((root / "audio" / "manifest.json").read_text(encoding="utf-8"))
                entry = manifest["clips"][target["id"]]
                self.assertTrue(entry["stale"])
                self.assertEqual(entry["text"], target["text"])

                res_accepted = audio_sync.sync_audio(root, accept_existing=True, skip_build=True)
                self.assertEqual(res_accepted["stale"], 0)
                manifest2 = json.loads((root / "audio" / "manifest.json").read_text(encoding="utf-8"))
                entry2 = manifest2["clips"][target["id"]]
                self.assertFalse(entry2.get("stale", False))
                self.assertEqual(entry2["text"], f"{target['text']} Merci.")

    def test_build_sw_two_caches_isolation_and_hygiene_validators(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_fixture_repo(tmp)
            (root / "audio" / "s1_bonjour_cafe.mp3").write_bytes(b"ID3clip")
            info = build.build_sw(root)
            self.assertTrue(info["shellCache"].startswith("french-bread-shell-"))
            self.assertTrue(info["audioCache"].startswith("french-bread-audio-"))
            sw = (root / "sw.js").read_text(encoding="utf-8")
            self.assertIn("french-bread-shell-", sw)
            self.assertIn("french-bread-audio-", sw)
            self.assertIn("const CACHE_PREFIX = 'french-bread-';", sw)
            self.assertIn("k.startsWith(CACHE_PREFIX)", sw)
            self.assertIn("GET_CACHE_NAMES", sw)
            self.assertNotIn("res && res.ok", sw)
            self.assertIn("res.status === 200", sw)
            self.assertIn("event.waitUntil(", sw)
            self.assertIn("Content-Range", sw)
            self.assertIn("status: 206", sw)
            self.assertNotIn("s1_bonjour_cafe.mp3", sw.split("SHELL_ASSETS")[1].split("];")[0])

            # Absolute path rejection
            (root / "index.html").write_text(
                '<!doctype html><link rel="stylesheet" href="/style.css">',
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                build.validate_repo(root)

            # Restore HTML and inject fake secret pattern
            (root / "index.html").write_text(
                '<!doctype html><link rel="stylesheet" href="style.css">',
                encoding="utf-8",
            )
            fake_key = "sk_" + "a1b2c3d4e5f6g7h8i9j0"
            (root / "js" / "app.js").write_text(f'const k = "{fake_key}";\n', encoding="utf-8")
            with self.assertRaises(ValueError):
                build.validate_repo(root)


if __name__ == "__main__":
    unittest.main()
