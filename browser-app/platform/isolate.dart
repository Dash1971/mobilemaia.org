// SPDX-License-Identifier: AGPL-3.0-only
// Browser scheduling boundary. Keep the app's parsers/classifiers and messages;
// yield before work and suppress work/results after cancellation. This is not a
// background thread: synchronous Dart work cannot be interrupted mid-call.
import 'dart:async';

class SendPort {
  SendPort._(this._send);
  final void Function(dynamic) _send;
  void send(dynamic message) => _send(message);
}

class ReceivePort extends Stream<dynamic> {
  final _controller = StreamController<dynamic>();
  late final SendPort sendPort = SendPort._((message) {
    if (!_controller.isClosed) _controller.add(message);
  });
  void close() {
    unawaited(_controller.close());
  }

  @override
  StreamSubscription<dynamic> listen(
    void Function(dynamic)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) => _controller.stream.listen(
    onData,
    onError: onError,
    onDone: onDone,
    cancelOnError: cancelOnError,
  );
}

class Isolate {
  static const immediate = 0;
  static Future<void> Function()? flush;
  bool _killed = false;
  static Future<T> run<T>(FutureOr<T> Function() action) async {
    final result = await Future<T>(action);
    await flush?.call();
    return result;
  }

  static Future<Isolate> spawn<T>(
    void Function(T) entry,
    T message, {
    SendPort? onError,
    SendPort? onExit,
  }) async {
    final owner = Isolate();
    unawaited(
      Future<void>(() async {
        if (!owner._killed) {
          try {
            entry(message);
            await flush?.call();
          } catch (error, stack) {
            if (!owner._killed) onError?.send(['$error', '$stack']);
          }
        }
        onExit?.send(null);
      }),
    );
    return owner;
  }

  void kill({int priority = immediate}) {
    _killed = true;
  }
}
