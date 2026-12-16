// SPDX-License-Identifier: AGPL-3.0-only
@TestOn('browser')
library;

import 'dart:js_interop';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:maia_chess/main.dart' as app;
import 'package:maia_chess/l10n/app_localizations.dart';
import 'package:maia_chess/browser/settings.dart';

@JS('eval')
external JSAny? evaluate(JSString code);
void js(String code) => evaluate(code.toJS);
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 17 42';
const placement = '8/1k6/4n2p/4P2P/N2P4/3R3P/3N4/2KR4';
void main() {
  setUp(
    () => js(r'''
    globalThis.scanCalls=[];
    globalThis.offlineStatus={offlineReady:true,scannerOfflineReady:false,shellReady:true};
    globalThis.scannerTestFailure=true;globalThis.baseTestFailure=false;globalThis.deferPicker=false;globalThis.finishPick=null;
    globalThis.mobileMaiaNative={modelName:'5M',preferencePrefix:'mobileMaiaQa.scanner-widget.',
      scannerPreview:()=> 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
      invoke:async(channel,method,args)=>{scanCalls.push(method);
        if(method==='pwaStatus')return offlineStatus;
        if(method==='prepareOffline'){if(baseTestFailure)throw new Error('play-download-test');offlineStatus={...offlineStatus,scannerOfflineReady:!scannerTestFailure,scannerOfflineError:scannerTestFailure?'scanner-download-test':null};return null;}
        if(method==='pickBoardScanImage'){if(globalThis.deferPicker)return new Promise(ok=>globalThis.finishPick=ok);return '/mobile-maia/scan/test';}
        if(method==='cancelBoardScanPick')globalThis.finishPick?.(null);
        if(method==='scanBoard'){mobileMaiaNative.scanStage?.('reading_pieces');return new Promise((ok,no)=>{globalThis.finishScan=ok;globalThis.failScan=no;});}
        if(method==='cancelBoardScan')globalThis.failScan?.(new Error('scan_canceled'));
        return null;},files:{get:()=>null,keys:()=>[],put:()=>{},remove:()=>{},batch:async()=>null}};
  '''),
  );
  Widget editor(Future<void> Function(app.BoardEditorResult) onAnalyze) =>
      MaterialApp(
        locale: const Locale('en'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        home: app.BoardEditorPage(initialFen: start, onAnalyze: onAnalyze),
      );
  Future<void> begin(WidgetTester tester) async {
    await tester.tap(find.byKey(const ValueKey('editor-camera')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Choose a photo'));
    await tester.pump();
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 20)),
    );
    await tester.pump(const Duration(milliseconds: 350));
  }

  testWidgets(
    'native scan dialog updates editor pieces/orientation and preserves position metadata for analysis',
    (tester) async {
      app.BoardEditorResult? opened;
      await tester.pumpWidget(
        editor((result) async {
          opened = result;
        }),
      );
      await tester.pumpAndSettle();
      await begin(tester);
      expect(find.byType(app.BoardScanDialog), findsOneWidget);
      js('finishScan({placement:"$placement",whiteAtBottom:false})');
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump();
      await tester.pumpAndSettle();
      expect(find.byType(app.BoardScanDialog), findsNothing);
      await tester.tap(find.byKey(const ValueKey('editor-analyze')));
      await tester.pumpAndSettle();
      expect(opened?.fen, '$placement b - - 17 42');
      expect(opened?.flipped, true);
      expect(
        evaluate('scanCalls.filter(x=>x==="discardBoardScanImage").length'.toJS)
            ?.dartify(),
        1,
      );
    },
  );
  testWidgets(
    'Back cancels the browser job and late failures do not cover the editor',
    (tester) async {
      await tester.pumpWidget(editor((_) async {}));
      await tester.pumpAndSettle();
      await begin(tester);
      expect(find.byType(app.BoardScanDialog), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump();
      await tester.pumpAndSettle();
      expect(find.byType(app.BoardScanDialog), findsNothing);
      expect(
        evaluate('scanCalls.includes("cancelBoardScan")'.toJS)?.dartify(),
        true,
      );
      expect(
        evaluate('scanCalls.includes("discardBoardScanImage")'.toJS)?.dartify(),
        true,
      );
      expect(find.byKey(const ValueKey('editor-camera')), findsOneWidget);
    },
  );
  testWidgets(
    'no-board failure keeps the native photo/error dialog until Close',
    (tester) async {
      await tester.pumpWidget(editor((_) async {}));
      await tester.pumpAndSettle();
      await begin(tester);
      js('failScan(new Error("scan_no_board"))');
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      expect(find.byType(app.BoardScanDialog), findsOneWidget);
      expect(find.byKey(const ValueKey('scan-error-close')), findsOneWidget);
      expect(
        evaluate('scanCalls.includes("discardBoardScanImage")'.toJS)?.dartify(),
        false,
      );
      await tester.tap(find.byKey(const ValueKey('scan-error-close')));
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump();
      await tester.pumpAndSettle();
      expect(find.byType(app.BoardScanDialog), findsNothing);
      expect(
        evaluate('scanCalls.includes("discardBoardScanImage")'.toJS)?.dartify(),
        true,
      );
    },
  );
  testWidgets(
    'scanner-only save failure keeps offline play ready and retry clears the warning',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          home: const Scaffold(
            body: SingleChildScrollView(child: BrowserAppSettings()),
          ),
        ),
      );
      Future<void> refresh() async {
        // Flush both JS round trips: save completion, then status refresh.
        for (var i = 0; i < 3; i++) {
          await tester.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 10)),
          );
          await tester.pump();
        }
        await tester.pumpAndSettle();
      }

      Future<void> save() async {
        final button = find.text('Check offline files');
        await tester.ensureVisible(button);
        await tester.tap(button);
        await refresh();
      }

      await refresh();
      expect(find.text('Ready for offline play and analysis.'), findsOneWidget);
      expect(
        find.textContaining('Scanner files have not been saved.'),
        findsOneWidget,
      );
      await save();
      expect(find.text('Ready for offline play and analysis.'), findsOneWidget);
      expect(find.textContaining('Scanner download failed.'), findsOneWidget);
      expect(find.textContaining('Offline setup failed.'), findsNothing);
      js('scannerTestFailure=false');
      await save();
      expect(find.text('Ready for offline board recognition.'), findsOneWidget);
      expect(find.textContaining('Scanner download failed.'), findsNothing);
      js('baseTestFailure=true');
      await save();
      expect(find.textContaining('Offline setup failed.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
  testWidgets(
    'Back from an editor with a pending picker releases the shared scanner for retry',
    (tester) async {
      js('deferPicker=true');
      final navigator = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: navigator,
          locale: const Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          home: const Scaffold(body: Text('Home test')),
        ),
      );
      void open() => navigator.currentState!.push<void>(
        MaterialPageRoute(
          builder: (_) =>
              app.BoardEditorPage(initialFen: start, onAnalyze: (_) async {}),
        ),
      );
      open();
      await tester.pumpAndSettle();
      await begin(tester);
      expect(find.byType(app.BoardScanDialog), findsNothing);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pumpAndSettle();
      expect(
        evaluate('scanCalls.includes("cancelBoardScanPick")'.toJS)?.dartify(),
        true,
      );
      js('deferPicker=false');
      open();
      await tester.pumpAndSettle();
      await begin(tester);
      expect(find.byType(app.BoardScanDialog), findsOneWidget);
      js('finishScan({placement:"$placement",whiteAtBottom:true})');
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pumpAndSettle();
      expect(find.byType(app.BoardScanDialog), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
