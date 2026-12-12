// SPDX-License-Identifier: AGPL-3.0-only
@TestOn('browser')
library;

import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter_test/flutter_test.dart';
import 'package:maia_chess/main.dart' as app;
import 'package:maia_chess/browser/io.dart' as io;

@JS('eval')
external JSAny? evaluate(JSString code);
Future<void> js(String code) async {
  final result = evaluate(code.toJS);
  if (result != null && result.isA<JSPromise<JSAny?>>())
    await (result as JSPromise<JSAny?>).toDart;
}

const setup = r'''
(async()=>{
  globalThis.testDb?.close();
  const name='mobile-maia-upgrade-tests';
  await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=ok;r.onerror=()=>no(r.error);});
  const db=globalThis.testDb=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  let records=new Map(),tail=Promise.resolve();
  async function transaction(entries) {
    await new Promise((ok,no)=>{const t=db.transaction('files','readwrite'),s=t.objectStore('files');
      for(const [key,value] of entries)value===null?s.delete(key):s.put(value,key);
      t.oncomplete=ok;t.onabort=()=>no(new Error('quota test abort'));t.onerror=()=>no(t.error);
      if(globalThis.failNextBatch){globalThis.failNextBatch=false;t.abort();}
    });
  }
  async function batch(changes) {
    const entries=Object.entries(changes);
    const dirs=new Map();
    for(const [key,value] of entries)if(value!==null){let p=key.slice(0,key.lastIndexOf('/'));while(p&&!records.has(p)){dirs.set(p,JSON.stringify({kind:'directory',text:'',modified:0}));p=p.slice(0,p.lastIndexOf('/'));}}
    const all=[...dirs,...entries];
    const result=tail.then(()=>transaction(all)).then(()=>{for(const [k,v] of all)v===null?records.delete(k):records.set(k,v);});
    tail=result.catch(()=>{});return result;
  }
  globalThis.reloadTestStorage=async()=>{await tail;records=new Map();await new Promise((ok,no)=>{const t=db.transaction('files','readonly'),r=t.objectStore('files').openCursor();r.onsuccess=()=>{const c=r.result;if(c){records.set(c.key,c.value);c.continue();}};t.oncomplete=ok;t.onerror=()=>no(t.error);});};
  globalThis.mobileMaiaNative={files:{get:k=>records.get(k)??null,keys:()=>[...records.keys()],
    put(k,v){records.set(k,v);tail=tail.then(()=>transaction([[k,v]]));},remove(k){records.delete(k);tail=tail.then(()=>transaction([[k,null]]));},batch},
    invoke:async()=>{await tail;return null;},modelName:'5M',preferencePrefix:'mobileMaiaQa.upgrade.'};
})()
''';
const pgn =
    '[Event "Browser legacy"]\n[White "Player"]\n[Black "Maia-3 5M (1500)"]\n[Result "1-0"]\n\n1. e4 {こんにちは} (1. d4 d5) e5 2. Nf3 Nc6 1-0';
Map<String, Object?> data([String source = pgn]) => {
  'schema': 1,
  'type': 'game',
  'recentState': 'completed',
  'pgn': source,
  'elo': 1500,
  'playerIsWhite': true,
};
String envelope(String id, [Map<String, Object?>? value]) => jsonEncode({
  'version': 1,
  'id': id,
  'updatedAt': '2026-10-28T00:00:00.000Z',
  'data': value ?? data(),
});
io.File game(String id) => io.File('/mobile-maia/sessions/games/$id.json');
app.SessionRepository repository() =>
    app.SessionRepository(io.Directory('/mobile-maia/sessions'));

void main() {
  setUp(() => js(setup));
  tearDown(
    () => js(
      '(async()=>{testDb.close();await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase("mobile-maia-upgrade-tests");r.onsuccess=ok;r.onerror=()=>no(r.error);});})()',
    ),
  );

  test('2.5 files list without rewriting, then open with comments and variations intact after reload', () async {
    final raw = envelope('legacy-one');
    await game('legacy-one').writeAsString(raw);
    await game('broken').writeAsString('{broken');
    final store = repository();
    expect((await store.recent()).map((g) => g.id), ['legacy-one']);
    expect(game('legacy-one').readAsStringSync(), raw);
    expect(game('broken').readAsStringSync(), '{broken');
    final opened = (await store.open('legacy-one'))!;
    final tree = app.readSessionTree(opened, opened['pgn'] as String?);
    expect(tree.export(), contains('こんにちは'));
    expect(tree.export(), matches(RegExp(r'\(\s*1\. d4 d5\s*\)')));
    expect(game('legacy-one').readAsStringSync(), isNotEmpty);
    await js('reloadTestStorage()');
    final restored = (await repository().load())!;
    expect(
      app.readSessionTree(restored, restored['pgn'] as String?).export(),
      tree.export(),
    );
    expect(
      await repository().readPgnForExport('legacy-one'),
      contains('こんにちは'),
    );
  });

  test(
    'legacy previous checkpoints and archived backups remain recoverable',
    () async {
      await io.File('/mobile-maia/sessions/active.json')
          .writeAsString('{interrupted');
      await io.File('/mobile-maia/sessions/active.json.previous')
          .writeAsString(envelope('active-old', data('1. d4 *')));
      await io.File('${game('backup-only').path}.previous')
          .writeAsString(envelope('backup-only'));
      final active = (await repository().load())!;
      expect(
        app.readSessionTree(active, active['pgn'] as String?).export(),
        contains('1. d4'),
      );
      expect(
        (await repository().recent()).map((g) => g.id),
        contains('backup-only'),
      );
      await repository().delete('backup-only');
      await js('reloadTestStorage()');
      expect(
        (await repository().recent()).map((g) => g.id),
        isNot(contains('backup-only')),
      );
    },
  );

  test(
    'future formats are retained and cannot be overwritten through save',
    () async {
      final file = io.File('/mobile-maia/sessions/active.json');
      final raw = jsonEncode({'version': 99, 'id': 'future', 'data': data()});
      await file.writeAsString(raw);
      await expectLater(
        repository().save(data()),
        throwsA(isA<app.UnsupportedSessionFormatException>()),
      );
      expect(file.readAsStringSync(), raw);
      await js('reloadTestStorage()');
      expect(file.readAsStringSync(), raw);
    },
  );

  test(
    'Recent pagination, filters and selection order use canonical history',
    () async {
      for (var i = 0; i < 45; i++) {
        final id = 'game-${i.toString().padLeft(2, '0')}';
        await game(
          id,
        ).writeAsString(envelope(id, {...data(), 'playerIsWhite': i.isEven}));
      }
      final store = repository();
      final all = await store.recentIds();
      final seen = <String>[];
      app.RecentCursor? after;
      do {
        final page = await store.recentPage(after: after, max: 7);
        seen.addAll(page.games.map((g) => g.id));
        after = page.next;
      } while (after != null);
      expect(seen, all);
      expect(seen.toSet().length, 45);
      final white = await store.recentIds(
        filter: const app.RecentFilter(white: true),
      );
      expect(white.length, 23);
      expect(await store.sortRecentIds(all.reversed), all);
    },
  );

  test(
    'collection import is deduplicated, atomic, durable and keeps annotations',
    () async {
      final collection = await app.PgnCollection.parse(
        '$pgn\n\n[Event "Second"]\n\n1. d4 d5 *',
      );
      expect(collection.games.length, 2);
      final store = repository();
      final result = await store.importCollection(collection);
      expect(result.imported, 2);
      await js('reloadTestStorage()');
      final restarted = repository();
      expect((await restarted.importCollection(collection)).duplicates, 2);
      final ids = await restarted.recentIds();
      expect(ids.length, 2);
      final annotated = await restarted.open(
        ids.firstWhere((id) => id.endsWith('00000002')),
      );
      expect(annotated!['importedPgn'], true);
      final tree = app.NativeTree.fromPgn('1. e4 {edited note} e5 *');
      await restarted.saveImportedAnnotations(
        ids.firstWhere((id) => id.endsWith('00000002')),
        tree,
      );
      await js('reloadTestStorage()');
      expect(
        await repository().readPgnForExport(
          ids.firstWhere((id) => id.endsWith('00000002')),
        ),
        contains('edited note'),
      );
      expect((await repository().importCollection(collection)).duplicates, 2);
    },
  );

  test(
    '5M exports reimport as Maia games with their original player side',
    () async {
      final collection = await app.PgnCollection.parse(
        '[Event "Mobile Maia Game"]\n[Site "Mobile Maia"]\n[White "Player"]\n[Black "Maia-3 5M (1500)"]\n[Result "1-0"]\n\n1. e4 e5 1-0',
      );
      final store = repository();
      expect((await store.importCollection(collection)).imported, 1);
      final game = (await store.recent()).single;
      expect(game.data['importedPgn'], isNot(true));
      expect(game.data['playerIsWhite'], true);
      expect(game.data['elo'], 1500);
      expect(game.outcome, app.RecentGameOutcome.win);
    },
  );

  test('an aborted import preserves every old game and commits none of the new games', () async {
    await game('old-one').writeAsString(envelope('old-one'));
    final collection = await app.PgnCollection.parse(
      '1. c4 e5 *\n\n[Event "Other"]\n\n1. Nf3 d5 *',
    );
    await js('globalThis.failNextBatch=true');
    await expectLater(
      repository().importCollection(collection),
      throwsA(anything),
    );
    await js('reloadTestStorage()');
    expect(await repository().recentIds(), ['old-one']);
    expect((await repository().importCollection(collection)).imported, 2);
    expect((await repository().recentIds()).length, 3);
  });

  test(
    'UTF-8 files, byte reads, append and temporary exports remain compatible',
    () async {
      final folder = await io.Directory.systemTemp.createTemp('export-');
      final file = io.File('${folder.path}/game.pgn');
      await file.writeAsString('日本語');
      await file.writeAsString(' e4', mode: io.FileMode.append);
      final handle = await file.open();
      expect(utf8.decode(await handle.read(9)), '日本語');
      await handle.close();
      await js('reloadTestStorage()');
      expect(file.readAsStringSync(), '日本語 e4');
      await folder.delete(recursive: true);
      expect(file.existsSync(), false);
    },
  );
}
