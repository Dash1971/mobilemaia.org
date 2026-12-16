// SPDX-License-Identifier: AGPL-3.0-only
// Real browser/worker/model/offline integration. The canonical widget flow is
// exercised separately by scanner_flow_test.dart. Never use a user profile.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {resolve,join,extname} from 'node:path';
const args=new Map();for(let i=2;i<process.argv.length;i+=2)args.set(process.argv[i],process.argv[i+1]);
const scratch=resolve(args.get('--scratch')),root=join(scratch,'deploy');
assert.ok(JSON.parse(await readFile(join(scratch,'owner.json'))).owner);
const fixtures=JSON.parse(await readFile(join(scratch,'scanner-images.json'))),profile=await mkdtemp(join(scratch,'scanner-chrome-'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;if(path.endsWith('/'))path+='index.html';const file=resolve(root,'.'+path);assert.ok(file.startsWith(root+'/'));res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end('Not found');}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
const chrome=spawn(args.get('--chrome')||process.env.CHROME_EXECUTABLE||'google-chrome',['--headless','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});let log='';chrome.stderr.on('data',c=>log+=c);
const sockets=[];let sequence=0;
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
async function connect(url){const ws=new WebSocket(url);sockets.push(ws);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no;});const pending=new Map();ws.onmessage=e=>{const d=JSON.parse(e.data);const item=pending.get(d.id);if(item){pending.delete(d.id);clearTimeout(item.timer);d.error?item.no(new Error(JSON.stringify(d.error))):item.ok(d.result);}};return (method,params={})=>new Promise((ok,no)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);no(new Error('CDP deadline: '+method));},120000);pending.set(id,{ok,no,timer});ws.send(JSON.stringify({id,method,params}));});}
try{
 let port;for(let n=0;n<100;n++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await pause(100);}}assert.ok(port,log.slice(-1000));
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent(origin+'/play/app/?qa=scanner-browser&offlineqa=1'),{method:'PUT'})).json(),call=await connect(target.webSocketDebuggerUrl);
 async function evaluate(expression){const r=await call('Runtime.evaluate',{expression:'(async()=>('+expression+'))()',awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function ready(){for(let n=0;n<200;n++){try{if(await evaluate('!!globalThis.mobileMaiaNative?.compiler'))return;}catch{}await pause(100);}throw new Error('Flutter did not start');}
 await ready();
 await call('Page.enable');
 await call('Page.setInterceptFileChooserDialog',{enabled:true});
 async function pick(name){await evaluate(`(()=>{globalThis.picked=mobileMaiaNative.invoke('maia_chess/engine','pickBoardScanImage',{camera:false});picked.then(v=>globalThis.pickDebug={value:v},e=>globalThis.pickDebug={error:String(e)});return true;})()`);const doc=await call('DOM.getDocument');const {nodeId}=await call('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'input[type=file]'});assert.ok(nodeId,JSON.stringify(await evaluate('({pickDebug:globalThis.pickDebug,preview:typeof mobileMaiaNative.scannerPreview,inputs:document.querySelectorAll("input").length,ready:document.readyState})')));await call('DOM.setFileInputFiles',{nodeId,files:[join(scratch,name)]});return await evaluate('picked');}
 async function scan(fixture){const path=await pick(fixture.name);assert.match(path,/^\/mobile-maia\/scan\//);const preview=await evaluate(`mobileMaiaNative.scannerPreview(${JSON.stringify(path)})`);assert.match(preview,/^blob:/);const started=Date.now(),result=await evaluate(`mobileMaiaNative.invoke('maia_chess/engine','scanBoard',{path:${JSON.stringify(path)}})`);assert.equal(result.placement,fixture.placement);assert.equal(result.whiteAtBottom,fixture.whiteAtBottom);await evaluate(`mobileMaiaNative.invoke('maia_chess/engine','discardBoardScanImage',{path:${JSON.stringify(path)}})`);assert.equal(await evaluate(`mobileMaiaNative.scannerPreview(${JSON.stringify(path)})`),'');return {name:fixture.name,ms:Date.now()-started,placement:result.placement,whiteAtBottom:result.whiteAtBottom};}
 // Camera focus can return before its file. Keep the input and original
 // promise alive beyond the old one-second fallback, then accept the photo.
 await call('Emulation.setFocusEmulationEnabled',{enabled:true});
 await evaluate("(()=>{globalThis.cameraDone=false;globalThis.cameraPick=mobileMaiaNative.invoke('maia_chess/engine','pickBoardScanImage',{camera:true}).then(v=>{cameraDone=true;return v;});return true;})()");
 let pickerDoc=await call('DOM.getDocument'),pickerNode=await call('DOM.querySelector',{nodeId:pickerDoc.root.nodeId,selector:'input[type=file]'});assert.ok(pickerNode.nodeId);
 await evaluate("(()=>{window.dispatchEvent(new Event('focus'));return true;})()");await pause(1600);
 assert.equal(await evaluate('cameraDone'),false);assert.equal(await evaluate("!!document.querySelector('input[type=file]')"),true);
 await call('DOM.setFileInputFiles',{nodeId:pickerNode.nodeId,files:[join(scratch,fixtures[0].name)]});
 const delayedPath=await evaluate('cameraPick');assert.ok(delayedPath);await evaluate(`mobileMaiaNative.invoke('maia_chess/engine','discardBoardScanImage',{path:${JSON.stringify(delayedPath)}})`);
 // Simulate a browser that never emits cancel. Foreground return must not
 // invent it; explicit editor disposal/Back settles and permits another pick.
 await evaluate("(()=>{globalThis.dismissedDone=false;globalThis.dismissedPick=mobileMaiaNative.invoke('maia_chess/engine','pickBoardScanImage',{camera:false}).then(v=>{dismissedDone=true;return v;});return true;})()");
 pickerDoc=await call('DOM.getDocument');pickerNode=await call('DOM.querySelector',{nodeId:pickerDoc.root.nodeId,selector:'input[type=file]'});assert.ok(pickerNode.nodeId);
 await evaluate("(()=>{const input=document.querySelector('input[type=file]');for(const type of ['change','cancel'])input.addEventListener(type,e=>e.stopImmediatePropagation(),true);return true;})()");
 await call('DOM.setFileInputFiles',{nodeId:pickerNode.nodeId,files:[]});
 await evaluate("(()=>{window.dispatchEvent(new Event('focus'));return true;})()");await pause(1200);assert.equal(await evaluate('dismissedDone'),false);
 await evaluate("mobileMaiaNative.invoke('maia_chess/engine','cancelBoardScanPick')");
 assert.equal(await evaluate('dismissedPick'),null);assert.equal(await evaluate("document.querySelector('input[type=file]')===null"),true);
 const online=[];for(const fixture of fixtures)online.push(await scan(fixture));
 await evaluate("caches.delete('mobile-maia-scanner-qa-scanner-browser')");
 await evaluate("mobileMaiaNative.invoke('maia_chess/engine','prepareOffline')");assert.equal((await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaStatus')")).offlineReady,true);
 // Simulate an upgraded profile with working offline play but no scanner cache.
 await evaluate("caches.delete('mobile-maia-scanner-qa-scanner-browser')");
 let status=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaStatus')");assert.equal(status.offlineReady,true);assert.equal(status.scannerOfflineReady,false);
 await call('Network.enable');
 const finder=await evaluate("fetch('../scanner.json').then(r=>r.json()).then(c=>c.models.finder.url)");
 await call('Network.setBlockedURLs',{urls:[finder]});
 await evaluate("mobileMaiaNative.invoke('maia_chess/engine','prepareOffline')");
 status=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaStatus')");assert.equal(status.offlineReady,true);assert.equal(status.scannerOfflineReady,false);assert.ok(status.scannerOfflineError);
 await call('Network.setBlockedURLs',{urls:[]});
 await evaluate("mobileMaiaNative.invoke('maia_chess/engine','prepareOffline')");
 status=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaStatus')");assert.equal(status.offlineReady,true);assert.equal(status.scannerOfflineReady,true);assert.equal(status.scannerOfflineError,null);
 const runningBuild=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaBuildInfo')");assert.match(runningBuild.websiteRevision,/^[0-9a-f]{40}$/);assert.match(runningBuild.version,/^\d+\.\d+\.\d+$/);
 const updateCheck=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaCheckForUpdates')");assert.equal(updateCheck.updateChecked,true);assert.equal(updateCheck.updateError,'');assert.equal(updateCheck.latestBuild.websiteRevision,runningBuild.websiteRevision);assert.equal(updateCheck.runningBuild.bundle,runningBuild.bundle);
 // With the network blocked, cold-navigate each renderer through the real SW.
 await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 const offline=[];for(const renderer of ['', '&renderer=js']){
  await call('Page.navigate',{url:origin+'/play/app/?qa=scanner-browser&offlineqa=1'+renderer});await pause(250);await ready();
  const compiler=await evaluate('mobileMaiaNative.compiler');assert.equal(compiler,renderer?'dart2js/CanvasKit':'dart2wasm/SkWasm');
  const unavailable=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaCheckForUpdates')");assert.equal(unavailable.updateChecked,false);assert.ok(unavailable.updateError,'A cached publication pointer must not produce an offline up-to-date claim');assert.equal(unavailable.runningBuild.websiteRevision,runningBuild.websiteRevision);
  offline.push({compiler,...await scan(fixtures[1])});
 }
 const scannerDiagnostic=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','systemDiagnostics').then(d=>d.scanner)");assert.equal(scannerDiagnostic.phase,'complete');assert.ok(scannerDiagnostic.events.length<=24);assert.ok(scannerDiagnostic.events.some(e=>e.event==='reading_pieces'));assert.equal(scannerDiagnostic.source,'library');
 const files=await evaluate('mobileMaiaNative.files.keys()');assert.ok(files.every(p=>!p.includes('/scan/')),'Photo leaked into IndexedDB file mirror');
 await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 const retriedUpdate=await evaluate("mobileMaiaNative.invoke('maia_chess/engine','pwaCheckForUpdates')");assert.equal(retriedUpdate.updateChecked,true);assert.equal(retriedUpdate.updateError,'');
 // Inspect the real public wrapper at both sizes, using this disposable profile.
 await call('Page.navigate',{url:origin+'/play/?qa=scanner-browser&offlineqa=1'});
 for(let n=0;n<200;n++){try{if(await evaluate("!!document.querySelector('iframe')?.contentWindow?.mobileMaiaNative?.compiler"))break;}catch{}await pause(100);}
 for(const [name,width,height,mobile] of [['desktop',1280,900,false],['phone',390,844,true]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await pause(1000);
  const screenshot=await call('Page.captureScreenshot',{format:'png'});await writeFile(join(scratch,'scanner-'+name+'.png'),Buffer.from(screenshot.data,'base64'));
 }
 await call('Input.dispatchMouseEvent',{type:'mousePressed',x:40,y:804,button:'left',clickCount:1});
 await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:40,y:804,button:'left',clickCount:1});await pause(1200);
 const settingsShot=await call('Page.captureScreenshot',{format:'png'});await writeFile(join(scratch,'scanner-settings.png'),Buffer.from(settingsShot.data,'base64'));
 // The public wrapper shares pwa with its iframe. A standalone app-route test
 // cannot expose foreign-window objects that dartify cannot convert to Maps.
 for(const renderer of ['', '&renderer=js']){
  if(renderer){
   await call('Page.navigate',{url:origin+'/play/?qa=scanner-browser&offlineqa=1'+renderer});
   for(let n=0;n<200;n++){try{if(await evaluate("!!document.querySelector('iframe')?.contentWindow?.mobileMaiaNative?.compiler"))break;}catch{}await pause(100);}
   await pause(1600);await call('Input.dispatchMouseEvent',{type:'mousePressed',x:40,y:804,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:40,y:804,button:'left',clickCount:1});await pause(800);
  }
  await evaluate("document.querySelector('iframe').contentWindow.mobileMaiaNative.invoke('maia_chess/engine','pwaCheckForUpdates')");await pause(1800);
  assert.equal(await evaluate("(()=>{const w=document.querySelector('iframe').contentWindow;w.navigator.clipboard.writeText=async text=>{w.copiedScreenError=text};return true})()"),true);
  // The canonical screen-error fallback puts Copy diagnostics at this point;
  // on the healthy card it is inert. Capture an error rather than accepting a
  // successful JS status call while the Flutter screen itself has failed.
  await call('Input.dispatchMouseEvent',{type:'mousePressed',x:190,y:320,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:190,y:320,button:'left',clickCount:1});await pause(500);
  assert.equal(await evaluate("document.querySelector('iframe').contentWindow.copiedScreenError"),undefined,'Framed update check broke the Flutter Settings screen');
  const shot=await call('Page.captureScreenshot',{format:'png'});await writeFile(join(scratch,renderer?'updates-framed-js.png':'updates-framed-wasm.png'),Buffer.from(shot.data,'base64'));
 }
 const result={result:'PASS',browser:'headless Chrome',online,offline,offlineNetworkBlocked:true,runningBuild,updateChecks:{onlineCurrent:true,offlineCheckFailsBothRenderers:true,onlineRetry:true},delayedCameraSelectionSurvivesFocus:true,missingPickerEventRecoveryAndRetry:true,scannerStageDiagnostics:scannerDiagnostic,scannerOnlyFailurePreservesOfflinePlay:true,scannerRetryClearsWarning:true,ephemeralPhotoDiscarded:true,photosInIndexedDB:false,userProfileTouched:false,physicalIOSAcceptance:false,physicalAndroidCameraAcceptance:false};
 await writeFile(join(scratch,'scanner-browser-verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{
 for(const ws of sockets)ws.close();chrome.kill('SIGTERM');await new Promise(ok=>{if(chrome.exitCode!==null)ok();else{chrome.once('exit',ok);setTimeout(()=>{chrome.kill('SIGKILL');ok();},3000).unref();}});await new Promise(ok=>server.close(ok));
 // Chrome subprocesses can finish profile writes just after the main process
 // exits on Linux. Retry only this disposable profile; a lasting failure still
 // fails CI instead of hiding incomplete cleanup or an earlier assertion.
 await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
