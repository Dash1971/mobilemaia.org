// SPDX-License-Identifier: AGPL-3.0-only
import 'dart:js_interop';

import 'package:flutter/material.dart';

import '../l10n/app_localizations.dart';
import 'bridge.dart';
import 'isolate.dart';
import 'strings.dart';

Future<void> initializeBrowserStorage() async {
  await BrowserMaiaChannel('storage').invokeMethod<void>('initialize');
  Isolate.flush = () async {
    await BrowserMaiaChannel('storage').invokeMethod<void>('flush');
  };
}

class BrowserStorageError extends StatelessWidget {
  const BrowserStorageError({
    required this.language,
    required this.error,
    super.key,
  });
  final String? language;
  final Object error;
  @override
  Widget build(BuildContext context) => MaterialApp(
    locale: language == null ? null : Locale(language!),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    theme: ThemeData.dark(useMaterial3: true),
    home: Builder(
      builder: (context) {
        final strings = BrowserStrings.of(context);
        return Scaffold(
          body: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                child: AlertDialog(
                  title: const Text('Mobile Maia'),
                  content: Text(
                    error.toString().contains('browser-storage-another-window')
                        ? strings.storageAnotherWindow
                        : strings.storageUnavailable,
                  ),
                  actions: [
                    TextButton(
                      onPressed: () =>
                          BrowserMaiaChannel('storage')
                              .invokeMethod<void>('reopen'),
                      child: Text(AppLocalizations.of(context)!.retry),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    ),
  );
}
