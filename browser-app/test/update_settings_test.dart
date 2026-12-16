// SPDX-License-Identifier: AGPL-3.0-only
@TestOn('browser')
library;

import 'dart:js_interop';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:maia_chess/browser/settings.dart';
import 'package:maia_chess/l10n/app_localizations.dart';
import 'package:maia_chess/main.dart' as app;
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

@JS('eval')
external JSAny? evaluate(JSString code);
void js(String code) => evaluate(code.toJS);

void main() {
  setUp(
    () => js('''
    globalThis.updateCalls=0;globalThis.resolveUpdate=null;
    globalThis.updateStatus={offlineReady:true,shellReady:true,
      runningBuild:{version:'2.8.0',websiteRevision:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',bundle:'1111111111111111'}};
    globalThis.mobileMaiaNative={modelName:'5M',invoke:async(channel,method)=>{
      if(method==='pwaStatus')return updateStatus;
      if(method==='pwaBuildInfo')return updateStatus.runningBuild;
      if(method==='systemDiagnostics')return {runningBuild:updateStatus.runningBuild};
      if(method==='pwaCheckForUpdates'){updateCalls++;return new Promise(ok=>resolveUpdate=()=>ok(updateStatus));}
      throw new Error('Unexpected method: '+method);
    }};
  '''),
  );

  Widget settings(String language) => MaterialApp(
    locale: Locale(language),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    home: const Scaffold(
      body: SingleChildScrollView(child: BrowserAppSettings()),
    ),
  );
  Future<void> refresh(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 1));
    for (var i = 0; i < 3; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
  }

  testWidgets(
    'check button distinguishes download, ready and failure without changing running version',
    (tester) async {
      await tester.pumpWidget(settings('en'));
      await refresh(tester);
      expect(find.text('2.8.0 · Web build aaaaaaaa'), findsOneWidget);
      final button = find.widgetWithText(OutlinedButton, 'Check for updates');
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pump();
      expect(find.text('Checking for updates…'), findsOneWidget);
      expect(tester.widget<OutlinedButton>(button).onPressed, isNull);
      expect(evaluate('updateCalls'.toJS)?.dartify(), 1);
      js(
        "updateStatus={...updateStatus,updateChecked:true,preparing:true,updateProgress:.42,latestBuild:{version:'2.8.1',websiteRevision:'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',bundle:'2222222222222222'}};resolveUpdate()",
      );
      await refresh(tester);
      expect(find.textContaining('Downloading the update…'), findsOneWidget);
      expect(find.text('2.8.0 · Web build aaaaaaaa'), findsOneWidget);
      expect(find.text('2.8.1 · Web build bbbbbbbb'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (w) => w is LinearProgressIndicator && w.value == .42,
        ),
        findsOneWidget,
      );
      js('updateStatus={...updateStatus,preparing:false,updating:true}');
      await refresh(tester);
      expect(find.textContaining('An update is ready.'), findsOneWidget);
      expect(find.text('You’re running the latest version.'), findsNothing);
      js(
        "updateStatus={...updateStatus,updating:false,updateError:'Network offline'}",
      );
      await refresh(tester);
      expect(
        find.textContaining('Couldn’t check or download the update.'),
        findsOneWidget,
      );
      // Updates must not turn a working offline installation into an offline error.
      expect(find.text('Ready for offline play and analysis.'), findsOneWidget);
      expect(find.textContaining('Offline setup failed.'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'current version and Japanese update controls follow the selected locale',
    (tester) async {
      js(
        'updateStatus={...updateStatus,updateChecked:true,latestBuild:updateStatus.runningBuild}',
      );
      await tester.pumpWidget(settings('en'));
      await refresh(tester);
      expect(find.text('You’re running the latest version.'), findsOneWidget);
      expect(find.text('Latest available version'), findsNothing);
      await tester.pumpWidget(settings('ja'));
      await refresh(tester);
      expect(find.text('更新を確認'), findsOneWidget);
      expect(find.text('実行中のバージョン'), findsOneWidget);
      expect(find.text('2.8.0 · Webビルド aaaaaaaa'), findsOneWidget);
      expect(find.text('最新バージョンを使用しています。'), findsOneWidget);
      expect(find.text('Check for updates'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
  test('diagnostics identify the loaded web build even when package metadata differs', () async {
    SharedPreferences.setMockInitialValues({});
    PackageInfo.setMockInitialValues(
      appName: 'test',
      packageName: 'test',
      version: '0.0.0',
      buildNumber: '0',
      buildSignature: '',
    );
    final report = await app.AppDiagnostics.report();
    expect(report, contains('version=2.8.0 build=${'a' * 40}'));
    expect(report, contains('"runningBuild"'));
  });
}
