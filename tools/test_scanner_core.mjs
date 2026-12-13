// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {windowImage,resizeArea,blur,rectify,decode,validateImage,validateCorners,rotatedIndex,placement} from '../site/play/native/scanner-core.mjs';
import {dimensions,checkDimensions,MAX_PIXELS} from '../site/play/native/scanner-image.mjs';
const golden=JSON.parse(await readFile(new URL('../browser-app/test/scanner-native-goldens.json',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(await readFile(new URL('scanner_oracle.kt',import.meta.url))),golden.generatorSha256);
function image(width,height){return {width,height,rgb:Uint32Array.from({length:width*height},(_,i)=>{const x=i%width,y=Math.floor(i/width);return ((x*17+y*3)%256)<<16|((x*7+y*19)%256)<<8|(x*11+y*13)%256;})};}
const small=image(71,53),large=image(503,337),corners=[{x:5.3,y:4.7},{x:66.2,y:2.9},{x:69.1,y:46.7},{x:1.2,y:51}],bigCorners=[{x:2.1,y:3.7},{x:498.2,y:1.9},{x:492.8,y:332.9},{x:1.3,y:335}];
const cases={
 'window-small':()=>windowImage(small,31.4,21.7,90.2),
 'window-large':()=>windowImage(large,214.7,141.3,591.5),
 resize:()=>resizeArea(small,.37),blur:()=>blur(small,1.23),
 'rectify-small':()=>rectify(small,corners),'rectify-large':()=>rectify(large,bigCorners),
};
for(const expected of golden.cases){
 if(cases[expected.name]){const actual=cases[expected.name]();assert.equal(actual.width,expected.width);assert.equal(actual.height,expected.height);assert.equal(hash(new Uint8Array(actual.rgb.buffer)),expected.sha256,expected.name+' native pixel parity');}
 else{
  const [,turn,bottom]=expected.name.split('-'),squares=Float32Array.from({length:4*13*64},(_,i)=>Math.fround(((i*17+23)%113-56)/9));
  const rotation=Float32Array.from({length:16},(_,i)=>i%4===(Number(turn)-Math.floor(i/4)+4)%4?6:-6),white=new Float32Array(4).fill(bottom==='true'?3:-3);
  const actual=decode(squares,rotation,white,corners);for(const key of ['placement','turns','whiteAtBottom'])assert.equal(actual[key],expected[key],expected.name);
  for(let i=0;i<64;i++)assert.ok(Math.abs(actual.confidence[i]-expected.confidence[i])<1e-7);
 }
}
assert.throws(()=>validateImage({width:10,height:10,rgb:new Uint32Array(100)}),/no_board/);
assert.throws(()=>validateImage({width:1601,height:1,rgb:new Uint32Array(1601)}),/scan_read_failed/);
assert.throws(()=>validateCorners(corners.slice().reverse(),small),/no_board/);
assert.throws(()=>validateCorners(Array(4).fill({x:NaN,y:0}),small),/no_board/);
assert.throws(()=>decode(new Float32Array(3328).fill(NaN),new Float32Array(16),new Float32Array(4),corners),/scan_read_failed/);
assert.equal(placement(new Uint8Array(64)),'8/8/8/8/8/8/8/8');
for(let t=0;t<4;t++)assert.equal(new Set(Array.from({length:64},(_,i)=>rotatedIndex(Math.floor(i/8),i%8,t,8))).size,64);
const png=new Uint8Array(24),view=new DataView(png.buffer);view.setUint32(0,0x89504e47);view.setUint32(4,0x0d0a1a0a);view.setUint32(16,4032);view.setUint32(20,3024);assert.deepEqual(dimensions(png),[4032,3024]);
checkDimensions(4032,3024);assert.throws(()=>checkDimensions(MAX_PIXELS,2),/scan_too_large/);assert.throws(()=>dimensions(new Uint8Array([1,2,3])),/scan_read_failed/);
console.log('PASS: 6 pixel-identical Kotlin preprocessing stages, 8 native decode/orientation/confidence cases, malformed/uniform/corner/image-size guards.');
