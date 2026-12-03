#!/usr/bin/env python3
"""Check the retired mobile Portal redirect and the projection output."""

from html.parser import HTMLParser
from pathlib import Path


PUBLIC = Path(__file__).resolve().parent.parent / "public"
HOME_URL = "https://harmonica.nycu.club/"


class PortalParser(HTMLParser):
    def __init__(self, relative_path: str) -> None:
        super().__init__()
        self.refresh = ""
        self.canonical = ""
        self.program_items = 0
        self.qr_sources: list[str] = []
        self.has_story_player = False
        self.feed((PUBLIC / relative_path).read_text(encoding="utf-8"))

    def handle_starttag(self, tag: str, attrs) -> None:
        values = dict(attrs)
        if tag == "meta" and values.get("http-equiv") == "refresh":
            self.refresh = values.get("content", "")
        if tag == "link" and values.get("rel") == "canonical":
            self.canonical = values.get("href", "")
        if values.get("data-program-item"):
            self.program_items += 1
        if tag == "img" and "portal-qr" in (values.get("src") or ""):
            self.qr_sources.append(values["src"])
        self.has_story_player |= "data-story-player" in values


def main() -> None:
    mobile = PortalParser("p/index.html")
    assert mobile.refresh == f"0; url={HOME_URL}", "Former mobile Portal must redirect to the homepage"
    assert mobile.canonical == HOME_URL, "Former mobile Portal must use the homepage canonical"
    assert not mobile.has_story_player, "Former mobile Portal must not render the story player"

    screen = PortalParser("p/screen/index.html")
    assert screen.program_items == 4, "Projection screen must render all four songs"
    assert screen.qr_sources, "Projection screen is missing its fixed QR Code"
    qr = PUBLIC / screen.qr_sources[0].split("?", 1)[0].lstrip("/")
    assert qr.is_file() and qr.stat().st_size > 500, "Projection QR asset is missing or empty"
    print("Portal redirect and projection output checks passed.")


if __name__ == "__main__":
    main()
