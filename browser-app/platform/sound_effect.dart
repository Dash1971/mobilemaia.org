// SPDX-License-Identifier: AGPL-3.0-only
import 'bridge.dart';

// Match the canonical sound_effect API using the existing browser audio host.
class SoundEffect {
  final _channel = BrowserMaiaChannel('maia_chess/sound_effect');
  Future<void> initialize({int maxStreams = 1}) =>
      _channel.invokeMethod<void>('init', {'maxStreams': maxStreams});
  Future<void> load(String soundId, String path) =>
      _channel.invokeMethod<void>('load', {'soundId': soundId, 'path': path});
  Future<void> play(String soundId, {double volume = 1}) => _channel
      .invokeMethod<void>('play', {'soundId': soundId, 'volume': volume});
  Future<void> release() => _channel.invokeMethod<void>('release');
}
