#!/usr/bin/env python3
"""Render Boulangerie & Cobalt PWA icons via Playwright Chromium."""

from __future__ import annotations

from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "icons"


def emblem_html(size: int, maskable: bool = False) -> str:
    pad = int(size * (0.14 if maskable else 0.0))
    radius = "0" if maskable else f"{int(size * 0.22)}px"
    inner = size - pad * 2
    return f"""<!DOCTYPE html>
<html>
<head>
<style>
  html, body {{
    margin: 0; padding: 0; width: {size}px; height: {size}px;
    background: {"#1446D6" if maskable else "transparent"};
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }}
  .frame {{
    width: {inner}px; height: {inner}px;
    border-radius: {radius};
    background: #1446D6;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }}
</style>
</head>
<body>
  <div class="frame">
    <svg viewBox="0 0 120 120" width="{inner}" height="{inner}" xmlns="http://www.w3.org/2000/svg">
      <rect width="120" height="120" fill="#1446D6"/>
      <path d="M18 88h84v9a7 7 0 0 1-7 7H25a7 7 0 0 1-7-7z" fill="#E11D48"/>
      <rect x="18" y="79" width="84" height="9" fill="#FFFDF7"/>
      <path d="M26 68c3-25 18-42 34-42s31 17 34 42c-11-8-22-11-34-11s-23 3-34 11z" fill="#F59E0B" stroke="#FFFDF7" stroke-width="5" stroke-linejoin="round"/>
      <path d="M44 36l7 19M60 31v21M76 36l-7 19" stroke="#78350F" stroke-width="4" stroke-linecap="round"/>
      <circle cx="26" cy="28" r="5.5" fill="#FDE68A"/>
      <circle cx="94" cy="30" r="4.5" fill="#FB7185"/>
    </svg>
  </div>
</body>
</html>"""


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    targets = [
        ("icon-180.png", 180, False),
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for filename, size, maskable in targets:
            page = browser.new_page(viewport={"width": size, "height": size}, device_scale_factor=1)
            page.set_content(emblem_html(size, maskable=maskable))
            out = ICONS_DIR / filename
            page.screenshot(path=str(out), omit_background=not maskable)
            page.close()
            print(f"Wrote {out.relative_to(ROOT)} ({size}x{size})")
        browser.close()


if __name__ == "__main__":
    main()
