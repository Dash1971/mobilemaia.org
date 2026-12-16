// SPDX-License-Identifier: AGPL-3.0-only
import 'dart:async';

import 'package:flutter/material.dart';

import 'bridge.dart';
import 'strings.dart';

// Browser-only capabilities belong in Settings alongside the original app UI.
class BrowserAppSettings extends StatefulWidget {
  const BrowserAppSettings({super.key});
  @override
  State<BrowserAppSettings> createState() => _BrowserAppSettingsState();
}

class _BrowserAppSettingsState extends State<BrowserAppSettings> {
  Timer? _timer;
  Map<dynamic, dynamic> _status = {};
  bool _saving = false;
  bool _refreshing = false;
  bool _checkingUpdates = false;
  String? _error;
  String? _updateError;
  @override
  void initState() {
    super.initState();
    unawaited(_refresh());
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => _refresh());
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    _refreshing = true;
    try {
      final status = await BrowserMaiaChannel().invokeMethod<Map>('pwaStatus');
      if (mounted) setState(() => _status = status ?? {});
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      _refreshing = false;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _install() async {
    bool? installed;
    try {
      installed = await BrowserMaiaChannel().invokeMethod<bool>('pwaInstall');
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
      return;
    }
    if (installed != true && mounted) {
      final strings = BrowserStrings.of(context);
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(strings.installTitle),
          content: Text(strings.installHelp),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text(strings.ok),
            ),
          ],
        ),
      );
    }
    await _refresh();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await BrowserMaiaChannel().invokeMethod<void>('prepareOffline');
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _saving = false);
      await _refresh();
    }
  }

  Future<void> _checkUpdates() async {
    setState(() {
      _checkingUpdates = true;
      _updateError = null;
    });
    try {
      final status = await BrowserMaiaChannel().invokeMethod<Map>(
        'pwaCheckForUpdates',
      );
      if (mounted) setState(() => _status = {..._status, ...?status});
    } catch (error) {
      if (mounted) setState(() => _updateError = '$error');
    } finally {
      if (mounted) setState(() => _checkingUpdates = false);
    }
  }

  Widget _updates(BrowserStrings strings) {
    final running = _status['runningBuild'] as Map?;
    final latest = _status['latestBuild'] as Map?;
    final checking = _checkingUpdates || _status['checkingUpdates'] == true;
    final downloading = _status['preparing'] == true;
    final ready = _status['updating'] == true;
    final rawError = _updateError ?? _status['updateError'] as String?;
    final failed = rawError?.isNotEmpty == true;
    final available =
        latest != null &&
        running != null &&
        latest['websiteRevision'] != running['websiteRevision'];
    String version(Map? info) {
      final revision = info?['websiteRevision'] as String?;
      if (revision == null || revision.length < 8)
        return strings.versionUnavailable;
      return '${info?['version']} · ${strings.webBuild} ${revision.substring(0, 8)}';
    }

    final message = checking
        ? strings.checkingUpdates
        : ready
        ? strings.updateReady
        : failed
        ? strings.updateCheckFailed
        : downloading
        ? strings.updateDownloading
        : available
        ? strings.updateAvailable
        : _status['updateChecked'] == true
        ? strings.upToDate
        : strings.updateCheckPrompt;
    return Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ListTile(
            leading: const Icon(Icons.system_update),
            title: Text(
              strings.versionAndUpdates,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
          const Divider(height: 1),
          ListTile(
            title: Text(strings.runningVersion),
            subtitle: SelectableText(version(running)),
          ),
          if (latest != null && available)
            ListTile(
              title: Text(strings.latestVersion),
              subtitle: Text(version(latest)),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: Text(message),
          ),
          if (checking || downloading)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
              child: LinearProgressIndicator(
                value: downloading && !checking
                    ? (_status['updateProgress'] as num?)
                          ?.clamp(0, 1)
                          .toDouble()
                    : null,
              ),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: OutlinedButton.icon(
              onPressed: checking ? null : _checkUpdates,
              icon: const Icon(Icons.refresh),
              label: Text(strings.checkUpdates),
            ),
          ),
          if (failed)
            ExpansionTile(
              title: Text(strings.technicalDetails),
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: SelectableText(rawError!),
                ),
              ],
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final strings = BrowserStrings.of(context);
    final offline = _status['offlineReady'] == true;
    final scannerOffline = _status['scannerOfflineReady'] == true;
    final scannerError = _status['scannerOfflineError'] as String?;
    final savingScanner = _status['scannerSaving'] == true;
    final progress = (_status['downloadProgress'] as num?)?.toDouble();
    final statusError = _status['error'] as String?;
    final error =
        _error ?? (statusError?.isNotEmpty == true ? statusError : null);
    final text = _saving && !savingScanner
        ? strings.phase(_status['phase'] as String?)
        : offline
        ? strings.offlineReady
        : _status['shellReady'] == true
        ? strings.shellReady
        : strings.savePrompt;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _updates(strings),
        Card(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ListTile(
                leading: const Icon(Icons.install_mobile),
                title: Text(
                  strings.installAndOffline,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                title: Text(
                  _status['installed'] == true
                      ? strings.installed
                      : strings.installTitle,
                ),
                subtitle: Text(strings.standaloneHelp),
                trailing: _status['installed'] == true
                    ? const Icon(Icons.check)
                    : null,
                onTap: _status['installed'] == true ? null : _install,
              ),
              ListTile(title: Text(strings.offlinePlay), subtitle: Text(text)),
              ListTile(
                title: Text(strings.offlineScanner),
                subtitle: Text(
                  savingScanner
                      ? strings.savingScanner
                      : scannerOffline
                      ? strings.scannerReady
                      : scannerError?.isNotEmpty == true
                      ? strings.scannerOfflineError
                      : strings.scannerNotSaved,
                ),
              ),
              if (_saving)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: LinearProgressIndicator(value: progress),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                child: OutlinedButton.icon(
                  onPressed: _saving ? null : _save,
                  icon: Icon(
                    offline
                        ? Icons.refresh
                        : Icons.download_for_offline_outlined,
                  ),
                  label: Text(
                    offline ? strings.checkOfflineFiles : strings.saveOffline,
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: Text(strings.downloadHelp),
              ),
              if (error != null || scannerError?.isNotEmpty == true) ...[
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                    child: Text(strings.offlineError),
                  ),
                // Runtime errors are diagnostic details, not untranslated UI copy.
                ExpansionTile(
                  title: Text(strings.technicalDetails),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                      child: SelectableText(
                        [
                          if (error != null) error,
                          if (scannerError?.isNotEmpty == true) scannerError!,
                        ].join('\n'),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
