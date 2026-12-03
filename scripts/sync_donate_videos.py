#!/usr/bin/env python3
"""Add new public uploads from the official club channel to the donation strip."""

import json
import re
from datetime import date, datetime
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree


CHANNEL_ID = "UClIoDAYl9-jVnBpC4nFtHGw"
FEED_URL = "https://www.youtube.com/feeds/videos.xml?channel_id=" + CHANNEL_ID
REVIVAL_MONTH = date(2026, 6, 1)
SNAPSHOT = Path(__file__).resolve().parent.parent / "data" / "donate_videos.json"
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
MAX_FEED_BYTES = 512_000


def new_uploads(feed_bytes: bytes, known_ids: set[str]) -> list[dict[str, str]]:
    if len(feed_bytes) > MAX_FEED_BYTES:
        raise ValueError("YouTube feed exceeds the size limit")
    feed = ElementTree.fromstring(feed_bytes)
    # The feed header omits the UC prefix; video entries use the full ID.
    if feed.findtext("yt:channelId", namespaces=NS) not in {CHANNEL_ID, CHANNEL_ID.removeprefix("UC")}:
        raise ValueError("Unexpected YouTube channel")

    seen = set(known_ids)
    additions = []
    for entry in feed.findall("a:entry", NS):
        video_id = entry.findtext("yt:videoId", default="", namespaces=NS)
        title = entry.findtext("a:title", default="", namespaces=NS).strip()
        if entry.findtext("yt:channelId", namespaces=NS) != CHANNEL_ID:
            raise ValueError("Unexpected video channel")
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id) or not title:
            raise ValueError("Invalid YouTube video ID or title")
        published = datetime.fromisoformat(entry.findtext("a:published", default="", namespaces=NS))
        if video_id not in seen and published.date() >= REVIVAL_MONTH:
            additions.append((published, {"youtube": video_id, "title": title}))
            seen.add(video_id)
    return [video for _, video in sorted(additions, key=lambda item: item[0], reverse=True)]


def main() -> None:
    existing = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    with urlopen(FEED_URL, timeout=15) as response:
        additions = new_uploads(response.read(MAX_FEED_BYTES + 1), {video["youtube"] for video in existing})
    if not additions:
        print("No new public uploads.")
        return

    output = SNAPSHOT.with_suffix(".tmp")
    output.write_text(json.dumps(additions + existing, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    output.replace(SNAPSHOT)
    print(f"Added {len(additions)} public uploads.")


if __name__ == "__main__":
    main()
