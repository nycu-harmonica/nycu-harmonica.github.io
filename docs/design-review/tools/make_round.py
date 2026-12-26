#!/usr/bin/env python3
"""Assemble one blind review round.

  python3 docs/design-review/tools/make_round.py ROUND SET_NAME [all]

Opus reviews first and gets the only folder. Run again with "all" once that score is
9.5 or higher: the other three then get folders with the same evidence.

Every reviewer gets a private folder with a random name holding full/, boards/,
motion/ and an unchanged copy of the brief, so the path reveals neither the round nor
whether this is the old or the new site, and nobody can see another review.
Which folder belongs to whom stays in /tmp/bmhc-review/private/rROUND.json.
"""
import hashlib
import json
import os
import secrets
import shutil
import sys
from pathlib import Path

ROOT = Path('/tmp/bmhc-review')
BRIEF = Path(__file__).resolve().parents[1] / '2026-12/brief-large.md'


REVIEWERS = ('claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-6.3-astra', 'gpt-6.2-sol')


def main():
    number, name = sys.argv[1], sys.argv[2]
    store = ROOT / 'private' / f'r{number}.json'
    old = json.loads(store.read_text()) if store.exists() else {}
    folders = old.get('folders', {})
    for reviewer in REVIEWERS if 'all' in sys.argv[3:] else REVIEWERS[:1]:
        if reviewer in folders:
            continue
        out = ROOT / 'rounds' / secrets.token_hex(4)
        shutil.copytree(ROOT / 'sets' / name, out / 'full', ignore=shutil.ignore_patterns('*.json'), copy_function=os.link)
        shutil.copytree(ROOT / 'boards' / name, out / 'boards', copy_function=os.link)
        shutil.copytree(ROOT / 'strips' / name, out / 'motion', copy_function=os.link)
        shutil.copy2(BRIEF, out / 'brief.md')
        folders[reviewer] = str(out)
    (ROOT / 'private').mkdir(exist_ok=True)
    out = Path(folders[REVIEWERS[0]])
    record = {**old, 'round': number, 'set': name, 'folders': folders, 'briefSha256': hashlib.sha256(BRIEF.read_bytes()).hexdigest(),
              'boards': len(list((out / 'boards').iterdir())), 'shots': len(list((out / 'full').iterdir()))}
    store.write_text(json.dumps(record, indent=2))
    print(json.dumps(record, indent=1))


if __name__ == '__main__':
    main()
