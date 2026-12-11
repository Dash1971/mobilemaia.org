"""Import the Open Board Scanner report from a pinned scanner commit.

    python3 tools/board_scanner_study.py --update <full commit SHA>

The scanner repository lists the files to import, with sizes and SHA-256, in
web/website-files.json. --local reads the same commit from a local clone
instead of GitHub, for checking a commit before it is pushed.
"""
import argparse
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / 'research-source/board-scanner'
SITE = ROOT / 'site/research/board-scanner'
REPO = 'https://github.com/Dash1971/open-board-scanner'
TITLE = 'From a photo to a position'
DESCRIPTION = 'How Open Board Scanner reads a chess diagram from a photo or screenshot offline in 3.5 MB, and how it compares with three other models.'


def fetcher(commit, local):
    if local:
        return lambda path: subprocess.run(['git', '-C', local, 'show', f'{commit}:{path}'], check=True, capture_output=True).stdout

    def fetch(path):
        with urlopen(f'https://raw.githubusercontent.com/Dash1971/open-board-scanner/{commit}/{path}', timeout=30) as response:
            return response.read(1024 * 1024 + 1)
    return fetch


def update(commit, local=None):
    if not re.fullmatch(r'[a-f0-9]{40}', commit):
        raise ValueError('Use a full immutable scanner commit.')
    fetch = fetcher(commit, local)
    descriptor = json.loads(fetch('web/website-files.json'))
    if not 1 <= len(descriptor['files']) <= 40:
        raise ValueError('Unexpected report file count.')
    pending, total = [], 0
    for row in descriptor['files']:
        source, target = row['source'], row['target']
        if '..' in Path(source).parts or Path(source).is_absolute() or not source.startswith('web/'):
            raise ValueError('Unsafe report source path.')
        dest = (ROOT / target).resolve()
        if not (dest.is_relative_to(SNAPSHOT.resolve()) or dest.is_relative_to(SITE.resolve())):
            raise ValueError('The scanner import may only change its own page.')
        if dest.suffix not in ('.html', '.css', '.json', '.webp', '.png'):
            raise ValueError('Unexpected report asset type.')
        data = fetch(source)
        total += len(data)
        if len(data) > 1024 * 1024 or total > 3 * 1024 * 1024:
            raise ValueError('Report exceeds the import budget.')
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError(f'Pinned report bytes do not match its list: {source}')
        pending.append((dest, data))
    for dest, data in pending:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    SNAPSHOT.mkdir(parents=True, exist_ok=True)
    (SNAPSHOT / 'manifest.json').write_text(json.dumps({'repository': REPO, 'commit': commit, 'files': descriptor['files']}, indent=2) + '\n')


def manifest():
    path = SNAPSHOT / 'manifest.json'
    if not path.exists():
        return None
    value = json.loads(path.read_text())
    for row in value['files']:
        data = (ROOT / row['target']).read_bytes()
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError(f'Pinned scanner report file changed: {row["target"]}')
    return value


def index_card():
    if manifest() is None:
        return ''
    card = json.loads((SNAPSHOT / 'index-card.json').read_text())
    return f'''<section class="research-feature" aria-labelledby="board-scanner-title"><div><p class="eyebrow">NEW RESEARCH · IN THE APP FROM 2.7</p><h2 id="board-scanner-title">{html.escape(card['title'])}</h2><p>{html.escape(card['description'])}</p><a class="button" href="board-scanner/">Read the report</a></div><a href="board-scanner/" class="feature-figure" aria-label="Read the Open Board Scanner report"><img src="board-scanner/figures/hero.webp" alt="A photographed book page with the diagram outlined in blue, and the position the scanner read from it." width="1280" height="720"></a></section>'''


def render(page):
    value = manifest()
    if value is None:
        return {}
    commit = value['commit']
    body = (SNAPSHOT / 'article-body.html').read_text()
    body = body.replace('__SCANNER_REPO__', REPO).replace('__SCANNER_COMMIT__', commit).replace('__SCANNER_SHORT__', commit[:7])
    text = page(TITLE, DESCRIPTION, 'research/board-scanner/', '../../', body)
    text = text.replace('</head>', '<link rel="stylesheet" href="scanner.css"></head>')
    text = text.replace('content="https://mobilemaia.org/assets/icon.png"', 'content="https://mobilemaia.org/research/board-scanner/figures/hero.webp"')
    return {SITE / 'index.html': text}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--update', required=True, metavar='COMMIT')
    parser.add_argument('--local', metavar='CLONE', help='read the commit from a local clone instead of GitHub')
    args = parser.parse_args()
    update(args.update, args.local)
    subprocess.run([sys.executable, str(ROOT / 'tools/research.py')], check=True)
