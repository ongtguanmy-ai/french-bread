#!/usr/bin/env python3
"""Playwright E2E smoke test suite for French Bread at both / and /french-bread/."""

from __future__ import annotations

import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
import sys
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("font/woff2", ".woff2")


class SubpathHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        clean = urlsplit(path).path
        if clean == "/french-bread":
            clean = "/"
        elif clean.startswith("/french-bread/"):
            clean = clean[len("/french-bread"):]
        return super().translate_path(clean)

    def log_message(self, format: str, *args) -> None:
        pass


def start_server() -> tuple[ThreadingHTTPServer, int]:
    handler = functools.partial(SubpathHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def assert_no_overflow(page, label: str) -> None:
    metrics = page.evaluate(
        """() => {
          const toggle = document.querySelector('.theme-toggle');
          const tr = toggle ? toggle.getBoundingClientRect().right : 0;
          return {
            sw: document.documentElement.scrollWidth,
            cw: document.documentElement.clientWidth,
            iw: window.innerWidth,
            tr
          };
        }"""
    )
    assert metrics["sw"] <= metrics["cw"] + 1, f"Horizontal overflow on {label}: {metrics}"
    assert metrics["tr"] <= metrics["iw"] - 4, f"Header theme toggle clipped on {label}: {metrics}"


def assert_fits_one_screen(page, label: str) -> None:
    """Practice steps and the scene list must need no vertical scrolling on a phone."""
    extra = page.evaluate("() => document.documentElement.scrollHeight - window.innerHeight")
    assert extra <= 0, f"{label} needs {extra}px of vertical scrolling"


ALL_LESSONS_DONE = """() => {
  const s = JSON.parse(localStorage.getItem('frb1-state') || '{"v":1,"lines":{},"replies":{},"pins":[]}');
  s.lessons = Object.fromEntries(Array.from({ length: 19 }, (_, i) => ['l' + (i + 1), 1]));
  localStorage.setItem('frb1-state', JSON.stringify(s));
}"""


def run_lesson(page, label: str) -> list[str]:
    """Walk one lesson as a beginner: miss one meaning and one phrase, then finish."""
    steps = page.evaluate("""async () => {
      const { planLesson } = await import(new URL('js/session.js', location.href).href);
      return planLesson(location.hash.split('/')[2]);
    }""")
    kinds: list[str] = []
    missed: set[str] = set()
    while len(kinds) < len(steps):
        n = len(kinds)
        step = steps[n]
        kind = step["kind"]
        kinds.append(kind)
        assert page.get_attribute("[data-step]", "data-step") == kind
        assert_fits_one_screen(page, f"{label}/{n}-{kind}")
        miss = kind in ("recognise", "say") and kind not in missed
        if miss:
            missed.add(kind)
            steps.insert(min(n + 3, len(steps)), step)
        if kind == "recognise":
            right = f'[data-lesson-choice="{step["id"]}"]'
            page.locator(f"[data-lesson-choice]:not({right})" if miss else right).first.click()
            assert_fits_one_screen(page, f"{label}/{n}-{kind}-answered")
            page.click('[data-lesson="next"]')
        elif kind == "say":
            assert page.locator('.french-main').count() == 0, "answer shown before the learner tried"
            page.click('[data-lesson="reveal"]')
            assert_fits_one_screen(page, f"{label}/{n}-{kind}-revealed")
            page.click('[data-lesson="shaky"]' if miss else '[data-lesson="got-it"]')
        else:
            assert page.locator('.french-main[lang="fr"]').count() == 1
            page.click('[data-lesson="next"]')
    assert page.locator(".done-card").count() == 1, f"{label} never finished: {kinds}"
    assert_fits_one_screen(page, f"{label}/done")
    return kinds


def run_prefix_suite(browser, base_url: str, prefix_label: str) -> int:
    checks = 0
    for vp_name, vp in (("mobile", {"width": 390, "height": 844}), ("desktop", {"width": 1280, "height": 800})):
        context = browser.new_context(viewport=vp, color_scheme="light")
        page = context.new_page()
        console_errors: list[str] = []
        page_errors: list[str] = []
        bad_responses: list[str] = []

        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("response", lambda r: bad_responses.append(f"{r.status} {r.url}") if r.status >= 400 and "favicon" not in r.url else None)

        # 1. Home load + fonts + overflow
        page.goto(f"{base_url}index.html#/", wait_until="networkidle")
        page.wait_for_selector("h1#main-title")
        page.evaluate("() => document.fonts.ready")
        loaded_fonts = page.evaluate(
            "() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)"
        )
        assert any("Playfair Display" in f for f in loaded_fonts), f"Playfair not loaded: {loaded_fonts}"
        assert any("Plus Jakarta Sans" in f for f in loaded_fonts), f"Plus Jakarta not loaded: {loaded_fonts}"
        assert_no_overflow(page, f"{prefix_label}/{vp_name}/home-day")
        checks += 1

        # 2. Theme toggle: light -> dark (persists reload) -> light (reverts system default)
        page.click(".theme-toggle")
        assert page.get_attribute("html", "data-theme") == "dark"
        assert page.get_attribute('meta[name="color-scheme"]', "content") == "dark"
        assert page.evaluate("() => localStorage.getItem('frb1-theme')") == "dark"
        assert_no_overflow(page, f"{prefix_label}/{vp_name}/home-night")
        page.reload(wait_until="networkidle")
        assert page.get_attribute("html", "data-theme") == "dark"
        page.click(".theme-toggle")
        assert page.get_attribute("html", "data-theme") == "light"
        assert page.evaluate("() => localStorage.getItem('frb1-theme')") is None
        assert page.get_attribute('meta[name="color-scheme"]', "content") == "light dark"
        checks += 1

        if vp_name == "mobile":
            # 3a. Beginner path: Home offers lesson 1, it teaches first, then Home offers lesson 2
            page.set_viewport_size({"width": 390, "height": 664})
            page.goto(f"{base_url}index.html#/", wait_until="networkidle")
            assert_fits_one_screen(page, f"{prefix_label}/home-new")
            assert page.text_content(".home-actions .btn-primary") == "Start lesson 1"
            page.click(".home-actions .btn-primary")
            page.wait_for_selector("[data-step]")
            kinds = run_lesson(page, f"{prefix_label}/lesson-1")
            assert kinds[0] == "listen" and len(kinds) == 26, f"misses must come back: {kinds}"
            page.goto(f"{base_url}index.html#/", wait_until="networkidle")
            assert page.text_content(".home-actions .btn-primary") == "Start lesson 2"
            assert page.locator(".lesson-stop.is-done").count() == 1
            for part in ("Out & about", "Going further"):
                page.click(f'[data-lesson-part="{part}"]')
                assert_fits_one_screen(page, f"{prefix_label}/home-{part}")
            page.goto(f"{base_url}index.html#/lesson/l9", wait_until="networkidle")
            assert "say" not in run_lesson(page, f"{prefix_label}/lesson-l9"), "replies are understood, not spoken"
            page.goto(f"{base_url}index.html#/speak/today", wait_until="networkidle")
            assert "Nothing to revise" in (page.text_content("h1#main-title") or "")
            page.set_viewport_size(vp)
            checks += 1

            # 3b. After every lesson: new lines are shown first. Today 5 lines -> finish -> Learn 5 more lines -> opens 5 more
            page.evaluate(ALL_LESSONS_DONE)
            page.reload(wait_until="networkidle")
            for i in range(5):
                assert "New phrase" in (page.text_content(".practice-body") or "")
                page.wait_for_selector('.french-main[lang="fr"]')
                assert page.locator(".reply-strip").count() == 1
                assert_no_overflow(page, f"{prefix_label}/speak-reveal-{i}")
                page.click('[data-speak="got-it"]')
            page.wait_for_selector('[data-speak="more"]')
            assert "Learn 5 more lines" in page.text_content('[data-speak="more"]')
            page.click('[data-speak="more"]')
            page.wait_for_selector('[data-speak="got-it"]')
            assert "1 of 5" in (page.text_content(".progress-line") or "")
            checks += 1

            # 4. Scene free-play: s1 lets learner navigate all 10 lines freely
            page.goto(f"{base_url}index.html#/scene/s1/speak", wait_until="networkidle")
            assert "1 of 10" in (page.text_content(".progress-line") or "")
            page.set_viewport_size({"width": 390, "height": 664})  # phone browser with toolbars showing
            for i in range(10):
                assert_fits_one_screen(page, f"{prefix_label}/scene-prompt-{i}")
                page.click('[data-speak="reveal"]')
                assert_fits_one_screen(page, f"{prefix_label}/scene-reveal-{i}")
                page.click('[data-speak="got-it"]')
            assert "complete" in (page.text_content("h1#main-title") or "").lower()
            checks += 1

            # 5. Catch the Reply Mix: scene badge hidden until answered, dead Hide French removed post-answer
            page.goto(f"{base_url}index.html#/replies/mix", wait_until="networkidle")
            page.wait_for_selector("[data-reply-choice]")
            assert page.locator("[data-scene-badge]").count() == 0, "Mix leaked scene badge before answer!"
            assert page.locator('[data-reply="toggle-fr"]').count() == 1
            page.click('[data-reply="toggle-fr"]')
            page.wait_for_selector('.french-main[lang="fr"]')
            page.locator("[data-reply-choice]").first.click()
            page.wait_for_selector("[data-scene-badge]")
            assert page.locator('[data-reply="toggle-fr"]').count() == 0, "toggle-fr must disappear after answering"
            assert page.locator('.french-main[lang="fr"]').count() == 1
            assert page.locator('[data-reply="next"]').count() == 1
            assert_no_overflow(page, f"{prefix_label}/replies-answered")
            assert_fits_one_screen(page, f"{prefix_label}/replies-answered")
            page.goto(f"{base_url}index.html#/", wait_until="networkidle")
            assert_fits_one_screen(page, f"{prefix_label}/home-all-done")
            page.goto(f"{base_url}index.html#/explore", wait_until="networkidle")
            assert_fits_one_screen(page, f"{prefix_label}/explore")
            page.click('[data-scene-toggle="s4"]')
            assert page.locator(".scene-actions:visible").count() == 1, "one scene opens at a time"
            assert_fits_one_screen(page, f"{prefix_label}/explore-s4-open")
            page.set_viewport_size(vp)
            checks += 1

            # 6. Pocket Phrasebook: 84 -> 60/24 speaker filter, accent-insensitive search, pin persistence
            page.goto(f"{base_url}index.html#/pocket", wait_until="networkidle")
            assert page.locator("[data-pocket-item]").count() == 84
            page.click('[data-speaker="traveler"]')
            assert page.locator("[data-pocket-item]").count() == 60
            page.click('[data-speaker="local"]')
            assert page.locator("[data-pocket-item]").count() == 24
            page.click('[data-speaker="all"]')
            page.fill("#pocket-search", "cafe")
            assert page.locator('[data-pocket-item="s1_bonjour_cafe"]').count() == 1
            page.click('[data-pocket-pin="s1_bonjour_cafe"]')
            page.reload(wait_until="networkidle")
            page.click('[data-scene-filter="pinned"]')
            assert page.locator('[data-pocket-item="s1_bonjour_cafe"]').count() == 1
            assert_no_overflow(page, f"{prefix_label}/pocket")
            checks += 1

            # 7. Pronunciation Crib: 4 tabs via click and ArrowRight
            page.goto(f"{base_url}index.html#/crib", wait_until="networkidle")
            assert page.locator('[role="tab"]').count() == 4
            assert page.get_attribute("#tab-silent", "aria-selected") == "true"
            page.focus("#tab-silent")
            page.keyboard.press("ArrowRight")
            assert page.get_attribute("#tab-nasal", "aria-selected") == "true"
            page.click("#tab-vowels")
            assert page.get_attribute("#tab-vowels", "aria-selected") == "true"
            page.click("#tab-liaisons")
            assert page.get_attribute("#tab-liaisons", "aria-selected") == "true"
            assert_no_overflow(page, f"{prefix_label}/crib")
            checks += 1

            # 8. check.html: invalid backup safe, valid backup round-trip, native dialog Cancel & Reset
            page.goto(f"{base_url}check.html", wait_until="networkidle")
            assert_no_overflow(page, f"{prefix_label}/check")
            assert not page.locator("#mic-play-btn").is_visible(), "#mic-play-btn should be hidden before recording"
            valid_code = page.input_value("#backup-export")
            assert valid_code.startswith("FRB1.")
            page.fill("#backup-import", "FRB1.invalid!!!")
            page.click("#restore-backup-btn")
            assert "kept safe" in (page.text_content("#backup-feedback") or "")
            assert page.input_value("#backup-export") == valid_code

            page.click("#open-reset-btn")
            cancel_focused = page.evaluate("() => document.activeElement?.value")
            assert cancel_focused == "cancel", f"expected Cancel autofocus, got {cancel_focused}"
            page.keyboard.press("Escape")
            assert page.input_value("#backup-export") == valid_code

            page.click("#open-reset-btn")
            page.click('#reset-dialog button[value="reset"]')
            page.wait_for_function(
                "() => (document.querySelector('#backup-feedback')?.textContent || '').includes('has been reset')"
            )
            assert page.evaluate("() => JSON.parse(localStorage.getItem('frb1-state')).pins.length") == 0

            page.fill("#backup-import", valid_code)
            page.click("#restore-backup-btn")
            assert "restored" in (page.text_content("#backup-feedback") or "")
            assert page.evaluate("() => JSON.parse(localStorage.getItem('frb1-state')).pins.includes('s1_bonjour_cafe')")
            checks += 1

            # 9. Service Worker cache isolation + live 206 Range slicing
            sw_ctx = browser.new_context(viewport=vp, color_scheme="light")
            sw_page = sw_ctx.new_page()
            sw_page.goto(f"{base_url}manifest.webmanifest", wait_until="networkidle")
            sw_result = sw_page.evaluate(
                """async () => {
                  if (!('serviceWorker' in navigator) || !('caches' in window)) return { skipped: true };
                  await caches.open('spanish-latte-keep-me');
                  await caches.open('my-greek-god-keep-me');
                  await caches.open('french-bread-shell-stale');
                  await navigator.serviceWorker.register('./sw.js');
                  const reg = await navigator.serviceWorker.ready;
                  for (let i = 0; i < 30; i++) {
                    const keys = await caches.keys();
                    if (!keys.includes('french-bread-shell-stale') && keys.some(k => k.startsWith('french-bread-shell-'))) {
                      break;
                    }
                    await new Promise(r => setTimeout(r, 100));
                  }
                  const keys = await caches.keys();
                  const audioCacheName = keys.find(k => k.startsWith('french-bread-audio-')) || await new Promise((resolve) => {
                    const ch = new MessageChannel();
                    ch.port1.onmessage = (ev) => resolve(ev.data?.audioCache);
                    (navigator.serviceWorker.controller || reg.active).postMessage({ type: 'GET_CACHE_NAMES' }, [ch.port2]);
                  });
                  const cache = await caches.open(audioCacheName);
                  const sampleUrl = new URL('./audio/range_test.mp3', location.href).href;
                  await cache.put(new Request(sampleUrl), new Response(new Uint8Array([10, 20, 30, 40, 50, 60]), {
                    status: 200,
                    headers: { 'Content-Type': 'audio/mpeg' }
                  }));
                  // Reload so this page is controlled by sw.js, then request a byte range
                  return { keys, sampleUrl };
                }"""
            )
            if not sw_result.get("skipped"):
                keys = sw_result["keys"]
                assert "spanish-latte-keep-me" in keys, f"spanish-latte cache wiped: {keys}"
                assert "my-greek-god-keep-me" in keys, f"my-greek-god cache wiped: {keys}"
                assert "french-bread-shell-stale" not in keys, f"stale cache remained: {keys}"
                assert any(k.startswith("french-bread-shell-") for k in keys), f"missing active shell cache: {keys}"
                sw_page.goto(f"{base_url}index.html#/", wait_until="networkidle")
                range_res = sw_page.evaluate(
                    """async (url) => {
                      const r = await fetch(url, { headers: { Range: 'bytes=0-3' } });
                      const buf = new Uint8Array(await r.arrayBuffer());
                      return { status: r.status, contentRange: r.headers.get('content-range'), len: buf.length, bytes: [...buf] };
                    }""",
                    sw_result["sampleUrl"],
                )
                assert range_res["status"] == 206, f"expected 206 Range slice, got {range_res}"
                assert range_res["contentRange"] == "bytes 0-3/6", f"bad Content-Range: {range_res}"
                assert range_res["bytes"] == [10, 20, 30, 40]
            sw_ctx.close()
            checks += 1

            # 10. Cramming override after finishing Scene Speak (10 lines) first
            cram_ctx = browser.new_context(viewport=vp, color_scheme="light")
            cram_page = cram_ctx.new_page()
            cram_page.goto(f"{base_url}index.html#/scene/s1/speak", wait_until="networkidle")
            for _ in range(10):
                cram_page.click('[data-speak="reveal"]')
                cram_page.click('[data-speak="got-it"]')
            cram_page.evaluate(ALL_LESSONS_DONE)
            cram_page.goto(f"{base_url}index.html#/speak/today", wait_until="networkidle")
            cram_page.wait_for_selector('[data-speak="more"]')
            cram_page.click('[data-speak="more"]')
            cram_page.wait_for_selector('[data-speak="got-it"]')
            assert "1 of 5" in (cram_page.text_content(".progress-line") or "")
            cram_ctx.close()
            checks += 1

        assert not console_errors, f"Console errors on {prefix_label}/{vp_name}: {console_errors}"
        assert not page_errors, f"Page errors on {prefix_label}/{vp_name}: {page_errors}"
        assert not bad_responses, f"Bad HTTP responses on {prefix_label}/{vp_name}: {bad_responses}"
        context.close()
    return checks


def main() -> int:
    server, port = start_server()
    try:
        total = 0
        with sync_playwright() as p:
            browser = p.chromium.launch()
            total += run_prefix_suite(browser, f"http://127.0.0.1:{port}/", "root")
            total += run_prefix_suite(browser, f"http://127.0.0.1:{port}/french-bread/", "subpath")
            browser.close()
        print(f"E2E PASS: {total}/{total} check groups passed across / and /french-bread/ (mobile & desktop)")
        return 0
    finally:
        server.shutdown()


if __name__ == "__main__":
    sys.exit(main())
