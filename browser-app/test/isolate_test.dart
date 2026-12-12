// SPDX-License-Identifier: AGPL-3.0-only
import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:maia_chess/browser/isolate.dart';

void main() {
  tearDown(() => Isolate.flush = null);
  test('run yields, preserves values and waits for durable writes', () async {
    final writes = Completer<void>();
    Isolate.flush = () => writes.future;
    var ran = false, done = false;
    final work =
        Isolate.run(() {
          ran = true;
          return 42;
        }).then((v) {
          done = true;
          return v;
        });
    expect(ran, false);
    await Future<void>.delayed(Duration.zero);
    expect(ran, true);
    expect(done, false);
    writes.complete();
    expect(await work, 42);
  });
  test(
    'worker delivers result before exit and killed work never starts',
    () async {
      final port = ReceivePort();
      final events = <dynamic>[];
      final sub = port.listen(events.add);
      await Isolate.spawn(
        (SendPort send) => send.send('result'),
        port.sendPort,
        onExit: port.sendPort,
      );
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(events, ['result', null]);
      var ran = false;
      final worker = await Isolate.spawn((_) => ran = true, null);
      worker.kill();
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(ran, false);
      port.close();
      await sub.cancel();
    },
  );
  test('errors propagate and closed ports discard stale replies', () async {
    await expectLater(
      Isolate.run(() => throw StateError('failed')),
      throwsStateError,
    );
    final port = ReceivePort();
    final events = <dynamic>[];
    final sub = port.listen(events.add);
    final send = port.sendPort;
    port.close();
    send.send('late');
    await Future<void>.delayed(Duration.zero);
    expect(events, isEmpty);
    await sub.cancel();
  });
}
