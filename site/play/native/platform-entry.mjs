// SPDX-License-Identifier: AGPL-3.0-only
const version=new URL(import.meta.url).search;
const {usesWebKitCompatibility}=await import(new URL('runtime-route.mjs'+version,import.meta.url));
// Load the small picker adapter before Flutter handles a tap. Do not put a
// network/module load between Safari's user gesture and input.click(). Models
// and the inference worker remain lazy until a scan/offline-save is requested.
const {createScanner}=await import(new URL('scanner-host.mjs'+version,import.meta.url));
const {stockfishBytes}=await import(new URL('platform.mjs'+version,import.meta.url));
const host=globalThis.mobileMaiaNative,standardInvoke=host.invoke;
const methods=new Set(['prepare','predict','release','samplingMetadata','systemDiagnostics','pwaStatus','prepareOffline']);
let compatibility;
let storage;
let scanner, savingScanner=false;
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
    if(['pickBoardScanImage','scanBoard','discardBoardScanImage','cancelBoardScan'].includes(method))return getScanner().invoke(method,args);
    if(method==='prepareOffline') {
      const result=await invokeBase(channel,method,args);
      try{savingScanner=true;await(await getScanner()).prepareOffline();return result;}finally{savingScanner=false;}
    }
    if(method==='pwaStatus') {
      const status=await invokeBase(channel,method,args),scannerReady=await(await getScanner()).cached();
      return {...status,offlineReady:status.offlineReady&&scannerReady,scannerOfflineReady:scannerReady,
        phase:savingScanner?'Saving board scanner…':status.phase};
    }
  }
  return invokeBase(channel,method,args);
};
