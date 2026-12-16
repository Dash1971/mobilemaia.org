// SPDX-License-Identifier: AGPL-3.0-only
import {pwa} from '../pwa.mjs?v=__PWA_SOURCE__';
const version=new URL(import.meta.url).search;
const {usesWebKitCompatibility}=await import(new URL('runtime-route.mjs'+version,import.meta.url));
// Load the small picker adapter before Flutter handles a tap. Do not put a
// network/module load between Safari's user gesture and input.click(). Models
// and the inference worker remain lazy until a scan/offline-save is requested.
const {createScanner}=await import(new URL('scanner-host.mjs'+version,import.meta.url));
const {stockfishBytes}=await import(new URL('platform.mjs'+version,import.meta.url));
const host=globalThis.mobileMaiaNative,standardInvoke=host.invoke;
// Read once from the document that actually loaded this Flutter bundle. Never
// label a running app with a network-fetched (possibly newer) source manifest.
const runningBuild=Object.freeze(JSON.parse(document.querySelector('meta[name="mobile-maia-running-build"]')?.content || 'null'));
// The wrapper owns pwa, so its nested objects can belong to a different window.
// dartify recognizes plain objects in this iframe's realm. Copy publication
// metadata here before passing it into Flutter (including diagnostic snapshots).
function localUpdateStatus(status){
  const latest=status.latestBuild;
  return {...status,latestBuild:latest?{version:latest.version,websiteRevision:latest.websiteRevision,bundle:latest.bundle}:null};
}
const methods=new Set(['prepare','predict','release','samplingMetadata','systemDiagnostics','pwaStatus','prepareOffline']);
let compatibility;
let storage;
let scanner, savingScanner=false, scannerOfflineError=null;
const getScanner=()=>scanner??=createScanner(host);
async function invokeBase(channel,method,args){
  if(channel==='storage' && ['initialize','close','reopen'].includes(method)) {
    storage??=import(new URL('storage-2.8.mjs'+version,import.meta.url)).then(module=>module.browserStorage(host,standardInvoke));
    return (await storage)(method);
  }
  if(channel==='maia_chess/engine' && methods.has(method)
      && usesWebKitCompatibility(host.compiler,navigator.userAgent)){
    const adapter=await(compatibility??=import(new URL('platform-compat.mjs'+version,import.meta.url))
      .then(module=>module.createCompatibility({stockfishBytes})).catch(error=>{compatibility=null;throw error;}));
    return adapter.invoke(method,args);
  }
  return standardInvoke(channel,method,args);
}
host.invoke=async(channel,method,args)=>{
  if(channel==='maia_chess/engine') {
    if(method==='pwaBuildInfo')return runningBuild;
    if(method==='pwaCheckForUpdates')return {...localUpdateStatus(await pwa.checkForUpdates()),runningBuild};
    if(['pickBoardScanImage','scanBoard','discardBoardScanImage','cancelBoardScan','cancelBoardScanPick'].includes(method))return getScanner().invoke(method,args);
    if(method==='systemDiagnostics'){
      const diagnostic=await invokeBase(channel,method,args);
      return {...diagnostic,pwa:diagnostic.pwa?localUpdateStatus(diagnostic.pwa):diagnostic.pwa,runningBuild,scanner:getScanner().diagnostics()};
    }
    if(method==='prepareOffline') {
      const result=await invokeBase(channel,method,args);
      scannerOfflineError=null;
      try{savingScanner=true;await getScanner().prepareOffline();}
      catch(error){scannerOfflineError=String(error?.message||error).slice(0,2000);}
      finally{savingScanner=false;}
      return result;
    }
    if(method==='pwaStatus') {
      const status=await invokeBase(channel,method,args),scannerReady=await(await getScanner()).cached();
      return {...localUpdateStatus(status),runningBuild,scannerOfflineReady:scannerReady,scannerOfflineError:scannerReady?null:scannerOfflineError,scannerSaving:savingScanner,
        phase:savingScanner?'Saving board scanner…':status.phase};
    }
  }
  return invokeBase(channel,method,args);
};
