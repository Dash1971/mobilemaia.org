// SPDX-License-Identifier: AGPL-3.0-only
const version=new URL(import.meta.url).search;
const [{loadAsset,scannerAssets},{pixels,preparePhoto,dimensions,checkDimensions,MAX_BYTES}]=await Promise.all([import(new URL('scanner-assets.mjs'+version,import.meta.url)),import(new URL('scanner-image.mjs'+version,import.meta.url))]);
export function createScanner(host){
  const query=new URLSearchParams(location.search),qa=query.get('qa')?.match(/^[a-z0-9-]{1,60}$/)?.[0];
  const cacheName=qa?'mobile-maia-scanner-qa-'+qa:'mobile-maia-scanner-v1',keep=!qa||query.get('offlineqa')==='1';
  const photos=new Map();let configPromise,active,picking=false,pickController;
  const error=code=>new Error(code);
  function config(){return configPromise??=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch('../scanner.json',{cache:'no-cache',signal:controller.signal});if(!r.ok)throw error('scan_read_failed');return await r.json();}finally{clearTimeout(timer);}})().catch(e=>{configPromise=null;throw e;});}
  async function prepareOffline(){if(!keep||!globalThis.caches)throw error('scan_read_failed');const c=await config();for(const asset of scannerAssets(c))await loadAsset(asset,{cacheName,keep:true});}
  async function cached(){try{if(!keep||!globalThis.caches)return false;const c=await config(),cache=await caches.open(cacheName);return(await Promise.all(scannerAssets(c).map(a=>cache.match(a.url)))).every(Boolean);}catch{return false;}}
  function cancel(path){const job=active;if(!job||(path&&job.path!==path))return;active=null;job.controller.abort();job.worker?.terminate();clearTimeout(job.timer);job.reject?.(error('scan_canceled'));}
  function discard(path){if(active?.path===path)cancel();const photo=photos.get(path);if(photo){URL.revokeObjectURL(photo.url);photos.delete(path);}}
  async function pick(camera){
    if(picking||active)return null;picking=true;
    const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';if(camera)input.capture='environment';input.style.display='none';document.body.append(input);
    try{
      const blob=await new Promise((resolve,reject)=>{input.onchange=()=>resolve(input.files?.[0]||null);input.oncancel=()=>resolve(null);try{input.click();}catch{reject(error('scan_picker_unavailable'));}});
      if(!blob)return null;if(blob.size<1||blob.size>MAX_BYTES)throw error('scan_too_large');
      const [w,h]=dimensions(new Uint8Array(await blob.arrayBuffer()));checkDimensions(w,h);
      pickController=new AbortController();
      await host.invoke('maia_chess/engine','release');
      const photo=await preparePhoto(blob,pickController.signal);
      const path='/mobile-maia/scan/'+crypto.randomUUID();photos.set(path,photo);return path;
    }finally{input.remove();picking=false;pickController=null;}
  }
  async function recognize(path){
    if(active)throw error('scan_read_failed');const photo=photos.get(path);if(!photo)throw error('scan_read_failed');
    const job={path,controller:new AbortController()};active=job;
    return new Promise((resolve,reject)=>{
      job.reject=reject;job.timer=setTimeout(()=>{cancel();reject(error('scan_read_failed'));},90000);
      (async()=>{
        host.scanStage?.('preparing_photo');
        // Free Maia's worker before decoding a photo/starting another Wasm heap.
        // The canonical analysis/game lifecycle prepares it again when needed.
        await host.invoke('maia_chess/engine','release');
        const image=photo.image||await pixels(photo,job.controller.signal),c=await config();if(active!==job)return;
        photo.image=null;
        const worker=job.worker=new Worker(new URL('scanner-worker.mjs'+version,import.meta.url),{type:'module'});
        worker.onmessage=({data})=>{
          if(active!==job)return;
          if(data.type==='stage')host.scanStage?.(data.value);
          else if(data.type==='result'){active=null;clearTimeout(job.timer);worker.terminate();resolve(data.result);}
          else if(data.type==='error'){active=null;clearTimeout(job.timer);worker.terminate();reject(error(data.code));}
        };
        worker.onerror=()=>{if(active===job){active=null;clearTimeout(job.timer);worker.terminate();reject(error('scan_read_failed'));}};
        worker.postMessage({image,config:c,cacheName,keep},[image.rgb.buffer]);
      })().catch(e=>{if(active===job){active=null;clearTimeout(job.timer);job.worker?.terminate();reject(e);}});
    });
  }
  host.scannerPreview=path=>photos.get(path)?.url||'';
  addEventListener('pagehide',()=>{pickController?.abort();cancel();for(const path of photos.keys())discard(path);});
  return {prepareOffline,cached,async invoke(method,args={}){switch(method){
    case 'pickBoardScanImage':return pick(args.camera===true);
    case 'scanBoard':return recognize(args.path);
    case 'discardBoardScanImage':discard(args.path);return null;
    case 'cancelBoardScan':cancel(args?.path);return null;
    default:throw error('scan_read_failed');
  }}};
}
