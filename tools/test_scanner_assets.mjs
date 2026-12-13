// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {loadAsset} from '../site/play/native/scanner-assets.mjs';
import {dimensions,jpegOrientation,checkDimensions} from '../site/play/native/scanner-image.mjs';
globalThis.crypto??=webcrypto;
const bytes=new Uint8Array([1,2,3]),hash=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
const asset={url:'https://example.test/model',bytes:3,sha256:hash};
const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
let cached,calls=0,deleted=0,quota=false;
globalThis.caches={open:async()=>({match:async()=>cached?.clone(),delete:async()=>{cached=undefined;deleted++;},put:async(_,r)=>{if(quota)throw new Error('quota');cached=r;}})};
globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,asset.url);assert.equal(options.credentials,'omit');return new Response(bytes);};
try{
 assert.deepEqual(await loadAsset(asset,{cacheName:'test'}),bytes);assert.equal(calls,1);
 globalThis.fetch=async()=>{throw new Error('offline');};assert.deepEqual(await loadAsset(asset,{cacheName:'test'}),bytes);
 cached=new Response(new Uint8Array([4,5,6]));await assert.rejects(loadAsset(asset,{cacheName:'test'}),/offline/);assert.equal(deleted,1);
 globalThis.fetch=async()=>new Response(new Uint8Array([1,2]));await assert.rejects(loadAsset(asset,{cacheName:'test'}),/integrity/);
 globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3,4]));await assert.rejects(loadAsset(asset,{cacheName:'test'}),/size/);
 globalThis.fetch=async()=>new Response(bytes);quota=true;await assert.rejects(loadAsset(asset,{cacheName:'test'}),/quota/);quota=false;
 globalThis.fetch=(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))));
 await assert.rejects(loadAsset(asset,{cacheName:'test',timeoutMs:5}),/aborted/);
 const controller=new AbortController();controller.abort();await assert.rejects(loadAsset(asset,{cacheName:'test',signal:controller.signal}),/canceled/);
}finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
const png=new Uint8Array(24),v=new DataView(png.buffer);v.setUint32(0,0x89504e47);v.setUint32(4,0x0d0a1a0a);v.setUint32(16,1200);v.setUint32(20,1600);assert.deepEqual(dimensions(png),[1200,1600]);
// A synthetic APP1 TIFF entry followed by a baseline SOF; both byte orders and
// all orientation values must survive without reading outside the APP1 block.
for(const little of [false,true])for(let orientation=1;orientation<=8;orientation++){
 const b=new Uint8Array(47),d=new DataView(b.buffer);b.set([255,216,255,225]);d.setUint16(4,34);d.setUint32(6,0x45786966);d.setUint16(12,little?0x4949:0x4d4d);d.setUint16(14,42,little);d.setUint32(16,8,little);d.setUint16(20,1,little);d.setUint16(22,0x112,little);d.setUint16(24,3,little);d.setUint32(26,1,little);d.setUint16(30,orientation,little);b.set([255,192,0,7,8,6,64,4,176],38);
 assert.deepEqual(dimensions(b),[1200,1600]);assert.equal(jpegOrientation(b),orientation);
}
for(const value of [new Uint8Array(),new Uint8Array([255,216,255]),new Uint8Array([1,2,3,4])]){assert.throws(()=>dimensions(value));assert.equal(jpegOrientation(value),1);}
for(const [w,h] of [[0,1],[1,0],[40000,2],[6000,5000],[NaN,2]])assert.throws(()=>checkDimensions(w,h),/too_large/);
checkDimensions(6000,4000);
console.log('PASS: verified online/offline assets, corrupt cache eviction, short/oversized downloads, quota, deadline/abort, bounded headers and both-endian EXIF orientations 1–8.');
