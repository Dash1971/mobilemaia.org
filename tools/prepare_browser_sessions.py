#!/usr/bin/env python3
"""Keep browser games in their existing IndexedDB file store, without SQL.

Only persistence/query methods are replaced. Upstream Recent UI, schemas, PGN
parsing/deduplication, tree conversion, active-game lifecycle and annotations
remain authoritative. Exact markers and a full source hash fail on source drift.
"""
import hashlib, pathlib, re
ROOT=pathlib.Path(__file__).resolve().parents[1]
SOURCE_SHA='40d6f3fe309fd9f193caea5f8be5e7cc00ddc8871d6ad7ca5face92b848eca3d'

def prepare_sessions(app):
    path=app/'lib/src/session_repository.dart'
    text=path.read_text()
    if hashlib.sha256(text.encode()).hexdigest()!=SOURCE_SHA:
        raise ValueError('Review browser persistence boundaries for changed SessionRepository source')
    ui=text[text.index('Widget _recentGameIcon('):]
    parts=re.split(r'^// @method (\w+)\n', (ROOT/'browser-app/platform/session_store.part').read_text(),flags=re.M)
    methods=dict(zip(parts[1::2],parts[2::2]))
    def replace(start,end,value=''):
        nonlocal text
        if text.count(start)!=1 or text.count(end)!=1: raise ValueError(f'Session boundary changed: {start}')
        before, rest=text.split(start,1); _, after=rest.split(end,1)
        text=before+value+'\n'+end+after
    text=text.replace('  sql.Database? _database;\n  Future<sql.Database>? _opening;\n','')
    replace("  static const _table = 'game';",'  /// True while the one-time move')
    text=text.replace('        if (!_liveGameOnly) await _db;\n','')
    replace('  // Keep the opened database,','  // -- Envelopes')
    replace('  static Future<List<({String name, Map<String, Object?>? row, bool tooLarge})>>','  static Future<List<Map<String, Object?>>> _importRowsOffMain(')
    text=text.replace('Future<Map<String, dynamic>?> _readActive() => _readFile(_active);', 'Future<Map<String, dynamic>?> _readActive() => _browserRead(_active);')
    replace('    final temporary = File(\'${_active.path}.tmp\');','  // -- Saved games',"    await _browserWrite(_active, encoded);\n  }\n")
    replace('  Future<Map<String, dynamic>?> _readRow(String id)', '  /// Also for the game nested', methods['readWrite'])
    replace('  static Future<void> _createRecentOrderIndex(', '  static String? _storedPgn(',methods['operations'])
    replace('  static Future<void> _createFingerprintIndexes(', '  static ({bool playerIsWhite')
    replace('  Future<PgnImportResult> importCollection(', '  /// The keys of saved rows',methods['import'])
    replace('  Future<RecentPage> recentPage({','  /// How many games a filtered page',methods['recentPage'])
    replace('  Future<List<String>> recentIds({','  Stream<List<RecentSession>> _recentPages(',methods['recentIds'])
    replace('  Future<List<String>> sortRecentIds(', "  /// A row that can't be read",methods['sortIds'])
    replace('  Future<RecentSession?> recentGame(', '  /// Export must never',methods['recentGame'])
    replace('  Future<Future<String?> Function(String id)> exportReader(', '  static String? _exportPgn(',methods['export'])
    if 'sql.' in text or '_db' in text: raise ValueError('Unadapted native SQL persistence path')
    if text[text.index('Widget _recentGameIcon('):]!=ui: raise ValueError('Canonical Recent games UI changed')
    path.write_text(text)
