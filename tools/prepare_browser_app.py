#!/usr/bin/env python3
"""Prepare the actual pinned Flutter app with narrow browser platform adapters."""
import argparse, hashlib, json, pathlib, shutil, subprocess, tarfile, io
from prepare_browser_localizations import prepare_localizations
from prepare_browser_sessions import prepare_sessions
ROOT=pathlib.Path(__file__).resolve().parents[1]
SOURCE='696ade1f61c58e228ad8d079f9174b59d740bf81'
PATHS=['lib','third_party/chessground','assets','pubspec.yaml','pubspec.lock','LICENSE','THIRD_PARTY_NOTICES.md','l10n.yaml','analysis_options.yaml']
def prepare(source,output,flutter):
    if output.exists():
        raise ValueError('Use a new task-owned output directory.')
    output.mkdir(parents=True)
    archive=subprocess.check_output(['git','-C',str(source),'archive',SOURCE,'--',*PATHS])
    tarfile.open(fileobj=io.BytesIO(archive)).extractall(output,filter='data')
    originals={p.relative_to(output).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in (output/'lib').rglob('*.dart')}
    for file in (ROOT/'browser-app/platform').glob('*.dart'):
        target=output/'lib/browser'/file.name;target.parent.mkdir(exist_ok=True);shutil.copyfile(file,target)
    browser_localization = prepare_localizations(output)
    def patch(name,old,new,count=1):
        path=output/name; text=path.read_text()
        if text.count(old)!=count: raise ValueError(f'{name}: expected {count} occurrences of {old!r}, got {text.count(old)}')
        path.write_text(text.replace(old,new))
    patch('lib/main.dart', "import 'dart:io';", "import 'browser/io.dart';\nimport 'browser/bridge.dart';\nimport 'browser/settings.dart';\nimport 'browser/strings.dart';\nimport 'browser/storage.dart';")
    patch('lib/main.dart', "import 'dart:isolate';", "import 'browser/isolate.dart';")
    patch('lib/main.dart', "import 'package:multistockfish/multistockfish.dart';", "import 'browser/stockfish.dart';")
    patch('lib/main.dart', "import 'package:sound_effect/sound_effect.dart';", "import 'browser/sound_effect.dart';")
    patch('lib/main.dart', "import 'package:image_picker/image_picker.dart';", '')
    patch('lib/main.dart', '        LicenseRegistry,', '        LicenseRegistry,\n        TargetPlatform,')
    patch('lib/main.dart', '  WidgetsFlutterBinding.ensureInitialized();', '  WidgetsFlutterBinding.ensureInitialized();\n  reportBrowserCompiler();\n  SharedPreferences.setPrefix(browserPreferencePrefix);')
    patch('lib/main.dart', "const maiaEngineChannel = MethodChannel('maia_chess/engine');", 'final MethodChannel maiaEngineChannel = BrowserMaiaChannel();')
    patch('lib/main.dart', '  runApp(MaiaChessApp(preferences: preferences));', """  try {
    await initializeBrowserStorage();
  } catch (error, stack) {
    unawaited(AppDiagnostics.record('browser-storage-start', error, stack));
    runApp(BrowserStorageError(language: preferences?.getString(appLanguagePreferenceKey), error: error));
    return;
  }
  runApp(MaiaChessApp(preferences: preferences));""")
    patch('lib/src/app_appearance.dart', '  return ThemeData(\n', '  return ThemeData(\n    platform: TargetPlatform.android,\n')
    patch('lib/src/app_appearance.dart', '  static Future<AppDynamicColors?> _readSystemColors() async {', '  static Future<AppDynamicColors?> _readSystemColors() async {\n    if (Platform.isBrowser) return null;')
    patch('lib/src/app_appearance.dart', '            controller.dynamicColors == null\n                ? strings.appearanceSystemColorsUnavailable', '            Platform.isBrowser\n                ? BrowserStrings.of(context).systemColorsUnavailable(strings.appearanceSystemDefault)\n                : controller.dynamicColors == null\n                ? strings.appearanceSystemColorsUnavailable')
    # Human timing now defaults to true upstream; the saved preference paths stay canonical.
    patch('lib/src/play.dart', '    children: [\n      if (AppLanguageSettings.maybeOf(context) case final language?)', '    children: [\n      const BrowserAppSettings(),\n      if (AppLanguageSettings.maybeOf(context) case final language?)')
    patch('lib/src/game_controller_commands.dart', '    if (_storageBlocked || _startingGame || _disposed) {\n      return;\n    }', "    if (_storageBlocked || _startingGame || _disposed) {\n      return;\n    }\n    if (Platform.isBrowser) unawaited(maiaEngineChannel.invokeMethod<void>('prepare').catchError((Object error, StackTrace stack) => AppDiagnostics.record('browser-maia-prepare', error, stack)));")
    patch('lib/src/game_controller_commands.dart', "'Maia-3 79M ($elo)'", "'Maia-3 $browserModelName ($elo)'", 2)
    patch('lib/src/diagnostics.dart', "    if (!Platform.isAndroid) return ['platform=${Platform.operatingSystem}'];", """    if (Platform.isBrowser) {
      final lines = ['platform=browser', 'model=$browserModelName', 'backend=onnx-web-wasm', 'storage=IndexedDB'];
      try { lines.add('browserRuntime=${jsonEncode(await maiaEngineChannel.invokeMethod<Object?>('systemDiagnostics'))}'); }
      catch (error) { lines.add('browserRuntime=unavailable ($error)'); }
      return lines;
    }
    if (!Platform.isAndroid) return ['platform=${Platform.operatingSystem}'];""")
    patch('lib/src/diagnostics.dart', '    } catch (_) {}\n    final preferences = await SharedPreferences.getInstance();', """    } catch (_) {}
    if (Platform.isBrowser) {
      final running = await maiaEngineChannel.invokeMethod<Map>('pwaBuildInfo');
      version = running?['version'] as String? ?? version;
      build = running?['websiteRevision'] as String? ?? build;
    }
    final preferences = await SharedPreferences.getInstance();""")
    patch('lib/main.dart', "import 'package:sqflite/sqflite.dart' as sql;", '')
    prepare_sessions(output)
    # PGN round trips must recognize the web model as well as native exports.
    patch('lib/src/session_repository.dart', r"r'^Maia-3 79M \(([0-9]{3,4})\)$'", r"r'^Maia-3 (?:5M|79M) \(([0-9]{3,4})\)$'", 2)
    patch('lib/src/offline_rules.dart', 'int repetitionKey(dc.Position position)', 'Object repetitionKey(dc.Position position)')
    # Preserve the canonical parser protocol without native Isolate.exit.
    patch('lib/src/pgn_files.dart', 'Isolate.exit(port, ', 'port.send(', 2)
    patch('lib/src/pgn_files.dart', "XFile(file.path, mimeType: 'application/x-chess-pgn')", "XFile.fromData(await file.readAsBytes(), mimeType: 'application/x-chess-pgn', name: file.uri.pathSegments.last)")
    # Reuse the pinned scanner UI/editor handoff; replace only camera/native IO.
    patch('lib/src/board_scan.dart', 'Image.file(\n              image,', 'Image.network(\n              browserScannerPreview(image.path),')
    scan=output/'lib/src/board_scan.dart';text=scan.read_text()
    start=text.index('  const BoardScanner({this.imagePicker});');end=text.index('  Future<BoardScanReading> recognize(',start)
    text=text[:start]+(ROOT/'browser-app/platform/board_scan.part').read_text()+text[end:]
    scan.write_text(text)
    patch('lib/src/board_scan.dart', '            observing = false;\n            ticker.cancel();', "            observing = false;\n            ticker.cancel();\n            unawaited(maiaEngineChannel.invokeMethod<void>('cancelBoardScan', {'path': image.path}));", 2)
    # Back must release a pending browser chooser even if an older browser never
    # emits cancel. Keep every editor widget/domain operation unchanged.
    editor_dispose_native='  void dispose() {\n    _disposed.complete();'
    editor_dispose_web="  void dispose() {\n    if (_scanning) unawaited(maiaEngineChannel.invokeMethod<void>('cancelBoardScanPick'));\n    _disposed.complete();"
    patch('lib/src/board_editor.dart',editor_dispose_native,editor_dispose_web)
    # The image token is ephemeral, never a game-file/IndexedDB path.
    scan.write_text(scan.read_text()[:scan.read_text().index('    // Also covers a picked/recovered file')]+"    await maiaEngineChannel.invokeMethod<void>('discardBoardScanImage', {'path': image.path});\n  }\n}\n")
    patch('lib/main.dart', '                recoverScannerOnStartup: true,', '                recoverScannerOnStartup: false,')
    # Eboard support remains outside browser scope; keep the underlying app logic.
    patch('lib/src/play.dart', "      _settingsSection(\n        title: 'Chessnut',", "      if (!Platform.isBrowser) _settingsSection(\n        title: 'Chessnut',")
    patch('lib/src/play.dart', "      IconButton(\n        key: const ValueKey('home-board-button'),", "      if (!Platform.isBrowser) IconButton(\n        key: const ValueKey('home-board-button'),")
    for path in (output/'lib/src').glob('*.dart'):
        path.write_text(path.read_text().replace("'onnx-android'", "'onnx-web-wasm'"))
    patch('pubspec.yaml', '    - assets/board_scanner/\n', '    - assets/board_scanner/LICENSE.txt\n    - assets/board_scanner/MODEL-LICENSE.md\n')
    for model in (output/'assets/board_scanner').glob('*.onnx'): model.unlink()
    patch('pubspec.yaml','    - assets/models/maia3-79m.onnx\n','')
    (output/'assets/models/maia3-79m.onnx').unlink(missing_ok=True)
    fonts=flutter/'bin/cache/artifacts/material_fonts'
    fontyaml='    - family: Roboto\n      fonts:\n'
    for suffix,weight in [('Thin',100),('Light',300),('Regular',400),('Medium',500),('Bold',700),('Black',900)]:
        name=f'Roboto-{suffix}.ttf';shutil.copyfile(fonts/name,output/'assets/fonts'/name)
        fontyaml+=f'        - asset: assets/fonts/{name}\n          weight: {weight}\n'
    patch('pubspec.yaml','    - family: LichessIcons',fontyaml+'    - family: LichessIcons')
    for licence in fonts.glob('*LICENSE*'):
        if 'Roboto' in licence.name: shutil.copyfile(licence,output/'assets/fonts'/licence.name)
    (output/'lib/browser_entry.dart').write_text("import 'main.dart' as app;\nFuture<void> main() => app.main();\n")
    web=output/'web';web.mkdir()
    (web/'index.html').write_text('''<!DOCTYPE html><html lang="en"><head><base href="$FLUTTER_BASE_HREF"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0,viewport-fit=cover"><meta name="theme-color" content="#101610"><title>Mobile Maia</title><link rel="manifest" href="/play/manifest.webmanifest"><link rel="apple-touch-icon" href="/play/icons/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Mobile Maia"><style>html,body{margin:0;width:100%;height:100%;background:#101610;color:#dce4d9;font-family:Roboto,Arial,sans-serif}</style></head><body><script type="module" src="../native/platform.mjs"></script></body></html>''')
    changed={name for name,digest in originals.items() if hashlib.sha256((output/name).read_bytes()).hexdigest()!=digest}
    editor_text=(output/'lib/src/board_editor.dart').read_text()
    assert editor_text.count(editor_dispose_web)==1
    editor_ui_hash=hashlib.sha256(editor_text.replace(editor_dispose_web,editor_dispose_native).encode()).hexdigest()
    if editor_ui_hash!=originals['lib/src/board_editor.dart']:raise ValueError('Canonical editor changed beyond the browser picker-dispose boundary.')
    ui_files=['lib/src/analysis_board.dart','lib/src/board_preferences.dart','lib/src/board_styles.dart','lib/src/review.dart','lib/src/settings_widgets.dart','lib/src/maia.dart','lib/src/maia_play_settings.dart']
    ui_files += [name for name in originals if name.startswith('lib/l10n/')]
    for name in ui_files:
        if name in changed: raise ValueError(f'Canonical UI/logic was modified: {name}')

    (output/'browser-source.json').write_text(json.dumps({'source':SOURCE,'sourceRepository':'Dash1971/maia-chess-android','browserDefaults':{'humanTiming':True,'preserveSavedPreferences':True},'browserLocalization':browser_localization,'browserStorage':{'engine':'IndexedDB','preserveLegacyFiles':True,'exclusiveProfileLock':True},'deferredFeatures':['electronic-boards'],'browserScanner':{'models':'boardfinder-v1-int8 + boardnet-v7-int8','storage':'ephemeral photo tokens; verified offline model cache','maximumDecodedPixels':24000000,'maximumSide':1288,'editorUiSha256':editor_ui_hash,'editorUiBoundary':'cancel a pending browser pick on editor disposal; reversing that single hook restores the pinned native file hash'},'modifiedPlatformBoundaries':sorted(changed),'unchangedDartFiles':len(originals)-len(changed),'unchangedUiAndLogic':{name:originals[name] for name in ui_files}},indent=2)+'\n')
    print((output/'browser-source.json').read_text())
if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--source',required=True,type=pathlib.Path);args.add_argument('--output',required=True,type=pathlib.Path);args.add_argument('--flutter',required=True,type=pathlib.Path);a=args.parse_args();prepare(a.source.resolve(),a.output.resolve(),a.flutter.resolve())
