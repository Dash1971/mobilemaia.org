// Keep the compatibility repair out of Android and Flutter Wasm inference.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {usesWebKitCompatibility} from '../site/play/native/runtime-route.mjs';
const root=new URL('../site/play/native/',import.meta.url);
const hash=text=>createHash('sha256').update(text).digest('hex');
const platform=await readFile(new URL('platform.mjs',root),'utf8');
const suffix='\n// Reuse the verified Stockfish download in the isolated WebKit adapter.\nexport { stockfishBytes };\n';
assert.ok(platform.endsWith(suffix));
assert.equal(hash(platform.slice(0,-suffix.length).replace(/\/\/ BEGIN browser atomic file storage[\s\S]*?\/\/ END browser atomic file storage\n/, '').replace('const files={batch,reload:reloadFiles,close:closeFiles,get:', 'const files={get:')),'341490d494144a98e88d9571dcc9df823bc2e64a10ce6ee28a9fbafaf633355f');
assert.equal(hash(await readFile(new URL('maia-worker.mjs',root))),'7278e1c4c7971e1cae5224781e0721608f9d3d0f10428130485047dbd7935079');
assert.equal(hash(await readFile(new URL('ort-5m-256m.mjs',root))),'01dbec91baae8526e56ae78123b9481178b9d7db73836c90c391eb931967cd9f');
const safari='Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_16 like Mac OS X) AppleWebKit/605.1.15 Version/16.6 Mobile Safari/604.1';
const android='Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const chromium='Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36';
for(const ua of [safari,android,chromium,'Firefox/143'])assert.equal(usesWebKitCompatibility('dart2wasm/SkWasm',ua),false);
for(const ua of [android,chromium,'Firefox/143'])assert.equal(usesWebKitCompatibility('dart2js/CanvasKit',ua),false);
assert.equal(usesWebKitCompatibility('dart2js/CanvasKit',safari),true);
assert.equal(usesWebKitCompatibility(undefined,safari),false);
assert.equal(usesWebKitCompatibility('dart2js/CanvasKit',safari.replace('Version/16.6','CriOS/140.0')),true);
const calls=[],imports=[];let scannerReady=true,scannerFailure=false,baseFailure=false;
const foreignLatest=vm.runInNewContext("({version:'2.8.0',websiteRevision:'a'.repeat(40),bundle:'b'.repeat(16)})");
const host={compiler:'dart2wasm/SkWasm',invoke:async(...args)=>{calls.push(['standard',...args]);if(args[1]==='systemDiagnostics')return {flavor:'standard',pwa:{latestBuild:foreignLatest}};if(baseFailure&&args[1]==='prepareOffline')throw new Error('base-save-failed');return args[1]==='pwaStatus'?{offlineReady:true,phase:'Ready for offline play and analysis.',latestBuild:foreignLatest}:'standard';}};
const navigator={userAgent:safari};
const runningBuild={version:'2.8.0',websiteRevision:'a'.repeat(40),bundle:'b'.repeat(16)};
const context=vm.createContext({URL,Set,Object,JSON,document:{querySelector:()=>({content:JSON.stringify(runningBuild)})},navigator,mobileMaiaNative:host});
const pwa=new vm.SyntheticModule(['pwa'],function(){this.setExport('pwa',{checkForUpdates:async()=>({updateChecked:true,latestBuild:foreignLatest})});},{context});await pwa.link(()=>{});await pwa.evaluate();
const route=new vm.SourceTextModule(await readFile(new URL('runtime-route.mjs',root),'utf8'),{context});await route.link(()=>{});await route.evaluate();
const standard=new vm.SyntheticModule(['stockfishBytes'],function(){this.setExport('stockfishBytes',()=>{});},{context});await standard.link(()=>{});await standard.evaluate();
const compat=new vm.SyntheticModule(['createCompatibility'],function(){this.setExport('createCompatibility',()=>({invoke:async(...args)=>{calls.push(['compat',...args]);if(args[0]==='systemDiagnostics')return {flavor:'compat',pwa:{latestBuild:foreignLatest}};return args[0]==='pwaStatus'?{offlineReady:true,phase:'Ready for offline play and analysis.',latestBuild:foreignLatest}:'compat';}}));},{context});await compat.link(()=>{});await compat.evaluate();
const scanner=new vm.SyntheticModule(['createScanner'],function(){this.setExport('createScanner',()=>({async prepareOffline(){calls.push(['scanner-offline']);if(scannerFailure)throw new Error('scanner-save-failed');},diagnostics(){return {phase:'idle',events:[]};},async cached(){return scannerReady;},async invoke(method){calls.push(['scanner',method]);return 'scanner';}}));},{context});await scanner.link(()=>{});await scanner.evaluate();
const entry=new vm.SourceTextModule(await readFile(new URL('platform-entry.mjs',root),'utf8'),{context,
 initializeImportMeta:meta=>{meta.url='https://mobilemaia.org/play/native/platform-entry.mjs?v=hash';},
 importModuleDynamically:async url=>{imports.push(url);if(url.includes('runtime-route'))return route;if(url.includes('platform-compat'))return compat;if(url.includes('scanner-host'))return scanner;if(url.includes('platform.mjs'))return standard;throw new Error(url);}});
await entry.link(url=>{assert.equal(url,'../pwa.mjs?v=__PWA_SOURCE__');return pwa;});await entry.evaluate();
assert.equal(await host.invoke('maia_chess/engine','prepare'),'standard');
host.compiler='dart2js/CanvasKit';navigator.userAgent=android;
for(const method of ['prepare','predict','release','prepareOffline'])assert.equal(await host.invoke('maia_chess/engine',method),'standard');
assert.equal(calls.filter(call=>call[0]==='scanner-offline').length,1);
assert.equal(await host.invoke('maia_chess/engine','scanBoard',{}),'scanner');
assert.ok(!imports.some(url=>url.includes('platform-compat')),'Android must not even load the compatibility adapter');
navigator.userAgent=safari;
assert.equal(await host.invoke('maia_chess/engine','prepare'),'compat');
assert.equal(await host.invoke('maia_chess/engine','predict',{}),'compat');
assert.equal(await host.invoke('maia_chess/engine','openPgnFile'),'standard');
assert.equal(await host.invoke('maia_chess/sound_effect','release'),'standard');
assert.equal(imports.filter(url=>url.includes('platform-compat')).length,1);
assert.ok(imports.every(url=>url.endsWith('?v=hash')));
console.log('PASS: Android/Chromium/Flutter Wasm retain standard dispatch; WebKit+JS alone loads compatibility; prior standard adapter body, worker and CPU loader hashes unchanged.');

// Scanner files are additive: existing offline play remains ready even before
// they are saved, and a scanner-only failure has a separate, retryable warning.
for(const [compiler,ua] of [['dart2wasm/SkWasm',android],['dart2js/CanvasKit',safari]]){
 host.compiler=compiler;navigator.userAgent=ua;scannerReady=false;scannerFailure=true;
 const result=await host.invoke('maia_chess/engine','prepareOffline');assert.equal(result,ua===safari?'compat':'standard');
 // The compatibility stub must also report actual ready play/analysis.
 const status=await host.invoke('maia_chess/engine','pwaStatus');assert.equal(status.offlineReady,true);assert.equal(status.scannerOfflineReady,false);assert.match(status.scannerOfflineError,/scanner-save-failed/);
 scannerFailure=false;await host.invoke('maia_chess/engine','prepareOffline');scannerReady=true;
 const ready=await host.invoke('maia_chess/engine','pwaStatus');assert.equal(ready.offlineReady,true);assert.equal(ready.scannerOfflineReady,true);assert.equal(ready.scannerOfflineError,null);
}
host.compiler='dart2wasm/SkWasm';baseFailure=true;const before=calls.filter(c=>c[0]==='scanner-offline').length;
await assert.rejects(host.invoke('maia_chess/engine','prepareOffline'),/base-save-failed/);assert.equal(calls.filter(c=>c[0]==='scanner-offline').length,before);
console.log('PASS: independent offline play/scanner readiness, scanner-only warnings and retry clearing on both routes; base save failures remain failures.');

host.compiler='dart2wasm/SkWasm';let diagnostic=await host.invoke('maia_chess/engine','systemDiagnostics');assert.equal(diagnostic.flavor,'standard');assert.equal(diagnostic.scanner.phase,'idle');host.compiler='dart2js/CanvasKit';navigator.userAgent=safari;diagnostic=await host.invoke('maia_chess/engine','systemDiagnostics');assert.equal(diagnostic.flavor,'compat');assert.equal(diagnostic.scanner.phase,'idle');console.log('PASS: scanner timing/lifecycle snapshots augment both diagnostic routes without changing engine dispatch.');
for(const [compiler,ua] of [['dart2wasm/SkWasm',android],['dart2js/CanvasKit',safari]]){
 host.compiler=compiler;navigator.userAgent=ua;
 const before=calls.length,info=await host.invoke('maia_chess/engine','pwaBuildInfo');assert.equal(info.version,'2.8.0');assert.equal(info.websiteRevision,runningBuild.websiteRevision);
 const update=await host.invoke('maia_chess/engine','pwaCheckForUpdates');assert.equal(update.updateChecked,true);assert.equal(update.runningBuild,info);assert.equal(calls.length,before,'Version/update checks must not call an engine');
 assert.equal((await host.invoke('maia_chess/engine','systemDiagnostics')).runningBuild,info);
 assert.equal((await host.invoke('maia_chess/engine','pwaStatus')).runningBuild,info);
}
console.log('PASS: immutable running-build identity and update checks are shared on both routes without invoking inference.');

const localPrototype=vm.runInContext('Object.getPrototypeOf({})',context);
for(const [compiler,ua] of [['dart2wasm/SkWasm',android],['dart2js/CanvasKit',safari]]){
 host.compiler=compiler;navigator.userAgent=ua;
 for(const method of ['pwaCheckForUpdates','pwaStatus','systemDiagnostics']){const value=await host.invoke('maia_chess/engine',method);const latest=(method==='systemDiagnostics'?value.pwa:value).latestBuild;assert.notEqual(latest,foreignLatest);assert.equal(Object.getPrototypeOf(latest),localPrototype,method+' must return iframe-local metadata');assert.equal(latest.websiteRevision,foreignLatest.websiteRevision);}
}
console.log('PASS: parent-window publication metadata is localized before Flutter interop on every status/diagnostics route.');
