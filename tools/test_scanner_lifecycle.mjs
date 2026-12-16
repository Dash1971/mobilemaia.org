// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const pending=[],workers=[],revoked=[],stages=[],calls=[],inputs=[];
const sessionData=new Map(),performanceClock={timeOrigin:1,now:()=>Date.now(),getEntriesByType:()=>[{type:'navigate'}]};
const timers=new Map(),windowEvents=new Map(),documentEvents=new Map();let hide,pickMode='select',next=0,visible='visible',focused=true;
function add(events,type,handler){if(!events.has(type))events.set(type,new Set());events.get(type).add(handler);}
function remove(events,type,handler){events.get(type)?.delete(handler);}
function emit(events,type){for(const handler of [...(events.get(type)||[])])handler();}
function fire(delay){for(const [id,task] of [...timers])if(task.delay===delay){timers.delete(id);task.callback();}}
function pickerClean(input){assert.ok(input.removed);for(const event of ['focus','pointerdown','keydown'])assert.equal(windowEvents.get(event)?.size||0,0);assert.equal(documentEvents.get('visibilitychange')?.size||0,0);assert.equal(timers.size,0);}

class FakeWorker{
 constructor(url){this.url=url;workers.push(this);}
 postMessage(data,transfers){this.data=data;this.transfers=transfers;}
 terminate(){this.terminated=true;}
}
const png=new Uint8Array(24),view=new DataView(png.buffer);view.setUint32(0,0x89504e47);view.setUint32(4,0x0d0a1a0a);view.setUint32(16,2);view.setUint32(20,2);
const blob={size:24,async arrayBuffer(){return png.buffer;}};
const URLClass=class extends URL {static createObjectURL(){return 'blob:test-'+(++next);}static revokeObjectURL(url){revoked.push(url);}};
const config={models:{finder:{url:'finder'},reader:{url:'reader'}},runtime:{wasm:{url:'runtime'}}};let cacheComplete=false;
const host={async invoke(...args){calls.push(args);},scanStage:value=>stages.push(value)};
const context=vm.createContext({performance:performanceClock,sessionStorage:{getItem:key=>sessionData.get(key)||null,setItem:(key,value)=>sessionData.set(key,value),removeItem:key=>sessionData.delete(key)},URL:URLClass,URLSearchParams,AbortController,Uint32Array,Uint8Array,DataView,Map,Worker:FakeWorker,
 location:{search:'?qa=lifecycle&offlineqa=1'},crypto:{randomUUID:()=>String(++next)},fetch:async()=>({ok:true,json:async()=>config}),
 caches:{async open(name){assert.equal(name,'mobile-maia-scanner-qa-lifecycle');return {async match(){return cacheComplete?{}:undefined;}};}},
 addEventListener:(event,handler)=>{add(windowEvents,event,handler);if(event==='pagehide')hide=handler;},removeEventListener:(event,handler)=>remove(windowEvents,event,handler),setTimeout:(callback,delay)=>{const id=++next;timers.set(id,{callback,delay});return id;},clearTimeout:id=>timers.delete(id),
 document:{get visibilityState(){return visible;},hasFocus:()=>focused,addEventListener:(type,handler)=>add(documentEvents,type,handler),removeEventListener:(type,handler)=>remove(documentEvents,type,handler),body:{append(input){inputs.push(input);}},createElement(){return {style:{},files:pickMode==='select'?[blob]:[],click(){if(pickMode==='silent')return;queueMicrotask(()=>pickMode==='cancel'?this.oncancel():this.onchange());},remove(){this.removed=true;}};}}
});
const assets=new vm.SyntheticModule(['loadAsset','scannerAssets'],function(){this.setExport('loadAsset',async(asset)=>{pending.push(asset.url);});this.setExport('scannerAssets',c=>[c.models.finder,c.models.reader,c.runtime.wasm]);},{context});await assets.link(()=>{});await assets.evaluate();
const images=new vm.SyntheticModule(['pixels','preparePhoto','dimensions','checkDimensions','MAX_BYTES'],function(){this.setExport('pixels',async(_,signal)=>{if(signal.aborted)throw new Error('scan_canceled');return {width:2,height:2,rgb:new Uint32Array(4)};});this.setExport('preparePhoto',async blob=>({blob,url:URLClass.createObjectURL(blob),image:{width:2,height:2,rgb:new Uint32Array(4)}}));this.setExport('dimensions',()=>[2,2]);this.setExport('checkDimensions',()=>{});this.setExport('MAX_BYTES',16*1024*1024);},{context});await images.link(()=>{});await images.evaluate();
const module=new vm.SourceTextModule(await readFile(new URL('../site/play/native/scanner-host.mjs',import.meta.url),'utf8'),{context,initializeImportMeta(meta){meta.url='https://example.test/play/native/scanner-host.mjs?v=pinned';},importModuleDynamically:async url=>url.includes('scanner-assets')?assets:images});await module.link(()=>{});await module.evaluate();
const scanner=module.namespace.createScanner(host),tick=()=>new Promise(ok=>setImmediate(ok));
assert.equal(workers.length,0);assert.equal(pending.length,0,'No scanner models/runtime download on a visit');
pickMode='cancel';assert.equal(await scanner.invoke('pickBoardScanImage',{camera:true}),null);assert.equal(inputs.at(-1).capture,'environment');assert.ok(inputs.at(-1).removed);
pickMode='select';const path=await scanner.invoke('pickBoardScanImage',{camera:false});assert.equal(inputs.at(-1).capture,undefined);assert.ok(host.scannerPreview(path).startsWith('blob:'));
const first=scanner.invoke('scanBoard',{path});await tick();const worker=workers.at(-1);assert.ok(worker.url.href.endsWith('?v=pinned'));assert.equal(calls[0][1],'release');assert.equal(scanner.diagnostics().source,'library');assert.equal(worker.data.cacheName,'mobile-maia-scanner-qa-lifecycle');
worker.onmessage({data:{type:'stage',value:'finding_board'}});assert.ok(stages.includes('finding_board'));
worker.onmessage({data:{type:'result',result:{placement:'8/8/8/8/8/8/8/8',whiteAtBottom:true}}});assert.equal((await first).whiteAtBottom,true);assert.ok(worker.terminated);assert.equal(timers.size,0);
await scanner.invoke('discardBoardScanImage',{path});assert.equal(host.scannerPreview(path),'');assert.equal(revoked.length,1);
const secondPath=await scanner.invoke('pickBoardScanImage',{}),second=scanner.invoke('scanBoard',{path:secondPath});await tick();const old=workers.at(-1);
await scanner.invoke('cancelBoardScan');await assert.rejects(second,/scan_canceled/);assert.ok(old.terminated);
const third=scanner.invoke('scanBoard',{path:secondPath});await tick();old.onmessage({data:{type:'result',result:{placement:'stale'}}});const current=workers.at(-1);await scanner.invoke('cancelBoardScan',{path:'old-photo'});assert.ok(!current.terminated,'Stale route cancellation must not cancel another photo');current.onmessage({data:{type:'error',code:'scan_no_board'}});await assert.rejects(third,/scan_no_board/);
const fourth=scanner.invoke('scanBoard',{path:secondPath});await tick();fire(90000);await assert.rejects(fourth);assert.ok(workers.at(-1).terminated);
assert.equal(await scanner.cached(),false);await scanner.prepareOffline();assert.deepEqual(pending,['finder','reader','runtime']);cacheComplete=true;assert.equal(await scanner.cached(),true);
hide();assert.equal(host.scannerPreview(secondPath),'');assert.equal(revoked.length,2);
console.log('PASS: lazy startup, camera/library/cancel, ephemeral previews, worker transfer/termination, real stages, retry/stale-result isolation, deadline, offline assets and page cleanup.');


// A foreground return is not proof that the camera was canceled. The camera
// may still be preparing its file long after the old one-second fallback.
pickMode='silent';let settled=false;
const delayedCamera=scanner.invoke('pickBoardScanImage',{camera:true}).then(value=>{settled=true;return value;});
await tick();const cameraInput=inputs.at(-1);emit(windowEvents,'focus');fire(1000);await tick();assert.equal(settled,false);assert.ok(!cameraInput.removed);
emit(windowEvents,'pointerdown');emit(windowEvents,'keydown');fire(1000);await tick();assert.equal(settled,false,'Page interaction must not invent camera cancellation');
cameraInput.files=[blob];cameraInput.onchange();const cameraPath=await delayedCamera;assert.ok(cameraPath);pickerClean(cameraInput);await scanner.invoke('discardBoardScanImage',{path:cameraPath});
// Missing native cancel is recoverable with explicit editor Back/disposal.
const missing=scanner.invoke('pickBoardScanImage',{camera:false});await tick();const missedInput=inputs.at(-1);emit(windowEvents,'focus');fire(1000);await tick();assert.ok(!missedInput.removed);
await scanner.invoke('cancelBoardScanPick');assert.equal(await missing,null);pickerClean(missedInput);
pickMode='select';const retry=await scanner.invoke('pickBoardScanImage',{});assert.ok(retry);pickerClean(inputs.at(-1));await scanner.invoke('discardBoardScanImage',{path:retry});
// Focus can precede change. A late valid selection wins and stale callbacks
// cannot create a timer or cancel a later attempt.
pickMode='silent';const delayed=scanner.invoke('pickBoardScanImage',{});await tick();const delayedInput=inputs.at(-1),lateCancel=delayedInput.oncancel,lateFocus=[...windowEvents.get('focus')][0];emit(windowEvents,'focus');fire(1000);delayedInput.files=[blob];delayedInput.onchange();const selected=await delayed;lateCancel();lateFocus();assert.equal(timers.size,0);assert.ok(host.scannerPreview(selected));pickerClean(delayedInput);await scanner.invoke('discardBoardScanImage',{path:selected});
const populated=scanner.invoke('pickBoardScanImage',{});await tick();const populatedInput=inputs.at(-1);emit(windowEvents,'focus');populatedInput.files=[blob];fire(1000);const populatedPath=await populated;assert.ok(populatedPath);pickerClean(populatedInput);await scanner.invoke('discardBoardScanImage',{path:populatedPath});
// Camera return can use visibility instead of window focus, without losing a
// photo that has not arrived. Only native cancel closes the empty input.
const background=scanner.invoke('pickBoardScanImage',{camera:true});await tick();visible='hidden';emit(documentEvents,'visibilitychange');fire(1000);assert.ok(!inputs.at(-1).removed);visible='visible';emit(documentEvents,'visibilitychange');fire(1000);assert.ok(!inputs.at(-1).removed);inputs.at(-1).oncancel();assert.equal(await background,null);pickerClean(inputs.at(-1));
// Page exit settles the pending promise and retains only a tiny metadata marker
// so a replacement page can report interrupted camera handoff, never the photo.
const closing=scanner.invoke('pickBoardScanImage',{camera:true});await tick();hide();assert.equal(await closing,null);pickerClean(inputs.at(-1));assert.equal(sessionData.size,1);
const marker=[...sessionData.values()][0];assert.deepEqual(Object.keys(JSON.parse(marker)).sort(),['pageStart','source','startedAt']);assert.ok(!marker.includes('blob:'));
performanceClock.timeOrigin=2;const nextPage=module.namespace.createScanner(host);assert.equal(nextPage.diagnostics().previousInterruptedPick.source,'camera');assert.equal(sessionData.size,0);
assert.equal(nextPage.diagnostics().phase,'idle');assert.equal(workers.filter(w=>!w.terminated).length,0);
console.log('PASS: late camera delivery survives foreground/timer/page interactions; native cancel and explicit Back recover; stale callbacks, positive selection recovery, pagehide cleanup and metadata-only reload diagnostics.');
