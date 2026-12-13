// SPDX-License-Identifier: AGPL-3.0-only
import {sha256} from '../../lab/inference/core.mjs?v=20261027-5m';
export async function loadAsset(asset,{cacheName,keep=true,signal,timeoutMs=60000}={}){
  const controller=new AbortController(),abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  const timer=setTimeout(abort,timeoutMs);
  try{return await readAsset(asset,{cacheName,keep,signal:controller.signal});}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
async function readAsset(asset,{cacheName,keep,signal}){
  if(signal.aborted)throw new Error('scan_canceled');
  let cache;if(keep&&globalThis.caches)cache=await caches.open(cacheName);
  let response=cache&&await cache.match(asset.url);
  if(response){const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length===asset.bytes&&await sha256(bytes)===asset.sha256)return bytes;await cache.delete(asset.url);}
  response=await fetch(asset.url,{credentials:'omit',cache:'no-store',signal});
  if(!response.ok||response.type==='opaque')throw new Error('scan_read_failed: HTTP '+response.status);
  const reader=response.body.getReader(),bytes=new Uint8Array(asset.bytes);let at=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(at+value.length>bytes.length)throw new Error('scan_read_failed: size');bytes.set(value,at);at+=value.length;}}
  finally{await reader.cancel().catch(()=>{});}
  if(at!==asset.bytes||await sha256(bytes)!==asset.sha256)throw new Error('scan_read_failed: integrity');
  if(signal.aborted)throw new Error('scan_canceled');
  if(cache)await cache.put(asset.url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));
  return bytes;
}
export const scannerAssets=config=>[config.models.finder,config.models.reader,config.runtime.wasm];
