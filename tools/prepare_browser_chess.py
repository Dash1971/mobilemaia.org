#!/usr/bin/env python3
"""Patch a disposable, hash-pinned dartchess copy; never modify the Pub cache."""
import hashlib, json, pathlib, re, shutil
from urllib.parse import urljoin, urlparse, unquote

ROOT = pathlib.Path(__file__).resolve().parents[1]
UPSTREAM_TREE = '4e22997af34f4b250a9cc59f54c3cc49ee34b9ab7e4fec1036a427a2d5b962ac'

def tree_hash(root):
    digest = hashlib.sha256()
    for path in sorted([*(root/'lib').rglob('*.dart'), root/'pubspec.yaml', root/'LICENSE']):
        digest.update(path.relative_to(root).as_posix().encode()); digest.update(path.read_bytes())
    return digest.hexdigest()

def prepare_chess(app):
    config_path = app/'.dart_tool/package_config.json'
    config = json.loads(config_path.read_text())
    package = next(p for p in config['packages'] if p['name'] == 'dartchess')
    original = pathlib.Path(unquote(urlparse(urljoin(config_path.as_uri(), package['rootUri'])).path))
    if tree_hash(original) != UPSTREAM_TREE:
        raise ValueError('dartchess source differs from reviewed 0.15.0; review the adapter before upgrading.')
    target = app/'third_party/dartchess-browser'
    if target.exists(): raise ValueError('Use a fresh prepared project.')
    shutil.copytree(original/'lib', target/'lib')
    for name in ['pubspec.yaml', 'LICENSE', 'README.md']:
        shutil.copyfile(original/name, target/name)
    native = target/'lib/src/square_set_native.dart'
    native.write_text((target/'lib/src/square_set.dart').read_text().replace(
        'extension type const SquareSet(int value) {',
        'extension type const SquareSet(int value) {\n  const SquareSet.fromHalves(int low, int high) : value = (high << 32) | low;'))
    (target/'lib/src/square_set.dart').write_text("export 'square_set_native.dart' if (dart.library.js) 'square_set_js.dart';\n")
    shutil.copyfile(ROOT/'browser-app/chess/square_set_js.dart', target/'lib/src/square_set_js.dart')
    # Split constant masks at generation time so neither compiler rounds a literal.
    # Only these two upstream files construct bitboards outside SquareSet itself.
    replacements = {}
    for name in ['board.dart', 'castles.dart']:
        path = target/'lib/src'/name
        def split(match):
            value = int(match[1], 16)
            return f'SquareSet.fromHalves(0x{value & 0xffffffff:08x}, 0x{value >> 32:08x})'
        text, count = re.subn(r'SquareSet\((0x[0-9a-fA-F]+)\)', split, path.read_text())
        expected = {'board.dart': 25, 'castles.dart': 7}[name]
        if count != expected: raise ValueError(f'{name}: expected {expected} masks, got {count}')
        path.write_text(text); replacements[name] = count
    # 0.15 adds stable 64-bit Zobrist/Polyglot masks. Preserve every bit in JS,
    # including repetition keys: never truncate these to 32-bit integers.
    zobrist = target/'lib/src/zobrist.dart'
    shutil.copyfile(zobrist,target/'lib/src/zobrist_native.dart')
    js = zobrist.read_text().replace("import 'zobrist_tables.dart';", "import 'zobrist_tables_js.dart';")
    js, functions = re.subn(r'\bint (zobristHash|_zobristFor\w+|_boardZobristHash)\(', r'BigInt \1(', js)
    if functions != 9: raise ValueError(f'Expected 9 Zobrist hash functions, got {functions}')
    js = js.replace('var hash = 0;', 'var hash = BigInt.zero;').replace('var mask = 0;', 'var mask = BigInt.zero;')
    js = js.replace('masks[0] : 0', 'masks[0] : BigInt.zero').replace('masks[1] : 0', 'masks[1] : BigInt.zero')
    (target/'lib/src/zobrist_js.dart').write_text(js)
    zobrist.write_text("export 'zobrist_native.dart' if (dart.library.js) 'zobrist_js.dart';\n")
    tables=(target/'lib/src/zobrist_tables.dart').read_text()
    tables, masks=re.subn(r'0x([0-9a-fA-F]+)', lambda m: "BigInt.parse('"+m[1]+"',radix:16)",tables)
    if masks != 933: raise ValueError(f'Expected 933 immutable Zobrist masks, got {masks}')
    tables=re.sub(r'\bconst\b','final',tables)
    tables=re.sub(r'\bint\b','BigInt',tables)
    (target/'lib/src/zobrist_tables_js.dart').write_text(tables)
    debug=target/'lib/src/debug.dart'
    text=debug.read_text()
    if text.count('humanReadableZobristHash(int hash)')!=1: raise ValueError('Zobrist formatter API changed')
    debug.write_text(text.replace('humanReadableZobristHash(int hash) =>', "humanReadableZobristHash(dynamic hash) => hash is BigInt ? hash.toRadixString(16).padLeft(16, '0') :"))
    package['rootUri'] = target.as_uri()+'/'
    config_path.write_text(json.dumps(config, indent=2)+'\n')
    source_path = app/'browser-source.json'
    source = json.loads(source_path.read_text())
    source['chessCompatibility'] = {'package':'dartchess 0.15.0', 'upstreamTreeSha256':UPSTREAM_TREE,
        'representation':'native int64 for DartWasm; unsigned 32-bit pair for dart2js',
        'adapterSha256': hashlib.sha256((ROOT/'browser-app/chess/square_set_js.dart').read_bytes()).hexdigest(),
        'splitConstantMasks':replacements,
        'zobristMasks':masks,'zobristJavaScript':'exact unsigned BigInt; native int64 unchanged',
        'zobristAdapterSha256':hashlib.sha256(js.encode()).hexdigest(),
        'unchangedRules':{name:hashlib.sha256((target/'lib/src'/name).read_bytes()).hexdigest()
            for name in ['attacks.dart','position.dart','setup.dart','pgn.dart','models.dart']}}
    source_path.write_text(json.dumps(source, indent=2)+'\n')
    return original, target
