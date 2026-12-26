#!/usr/bin/env python3
"""Archive one round of reviews and average the four raw overall scores.

From round 10 on Opus reviews first. Below 9.5 the version stops there: only that score
is recorded, with no average, and nobody else is asked.

  python3 docs/design-review/tools/score.py ROUND

Copies each reviewer's review.md to 2026-12/results/rROUND-MODEL.md, appends the
scores to scores.json and prints them with every reviewer's issue list.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path('/tmp/bmhc-review')
RESULTS = Path(__file__).resolve().parents[1] / '2026-12/results'


def main():
    number = sys.argv[1]
    record = json.loads((ROOT / 'private' / f'r{number}.json').read_text())
    row = {'round': number, 'set': record['set'], 'briefSha256': record['briefSha256'], 'reviews': {}}
    for reviewer in ('claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-6.3-astra', 'gpt-6.2-sol'):
        archived = RESULTS / f'r{number}-{reviewer}.md'
        if 'folders' in record and not (reviewer in record['folders'] and (Path(record['folders'][reviewer]) / 'review.md').exists()):
            continue
        if 'folders' in record:
            archived.write_text((Path(record['folders'][reviewer]) / 'review.md').read_text())
        data = json.loads(re.findall(r'```json\s*(\{.*?\})\s*```', archived.read_text(), re.S)[-1])
        row['reviews'][reviewer] = data
        print(f"{reviewer:20} {data['overall']}")
        for issue in data['issues']:
            print('   -', issue)
    scores = [float(r['overall']) for r in row['reviews'].values()]
    if len(scores) == 4:
        row['average'] = round(sum(scores) / 4, 4)
    else:
        row['average'] = None
        row['stopped'] = 'Opus 5.6 below 9.5, other reviewers not asked' if scores and scores[0] < 9.5 else 'waiting for the other reviewers'
    row['commit'] = record.get('commit')
    store = RESULTS / 'scores.json'
    rows = [r for r in (json.loads(store.read_text()) if store.exists() else []) if r['round'] != number]
    store.write_text(json.dumps(rows + [row], ensure_ascii=False, indent=1) + '\n')
    print('average', row['average'], row.get('stopped', ''))


if __name__ == '__main__':
    main()
