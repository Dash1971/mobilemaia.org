// SPDX-License-Identifier: AGPL-3.0-only
// Real models and generated fixtures; compare untouched CPU and isolated runtime.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {scan} from '../site/play/native/scanner-core.mjs';
const args=new Map();for(let i=2;i<process.argv.length;i+=2)args.set(process.argv[i],process.argv[i+1]);
const scratch=resolve(args.get('--scratch')),mode=args.get('--mode');assert.ok(JSON.parse(await readFile(join(scratch,'owner.json'))).owner);
const sha=data=>createHash('sha256').update(data).digest('hex');
if(mode==='compare'){
 const original=JSON.parse(await readFile(join(scratch,'scanner-original.json'))),custom=JSON.parse(await readFile(join(scratch,'scanner-custom.json')));
 assert.equal(custom.memoryShared,false);assert.equal(custom.memoryMaximumMiB,256);
 for(let i=0;i<original.results.length;i++){
  const a=original.results[i],b=custom.results[i];for(const key of ['placement','turns','whiteAtBottom'])assert.equal(a.reading[key],b.reading[key]);
  for(let j=0;j<64;j++)assert.ok(Math.abs(a.reading.confidence[j]-b.reading.confidence[j])<.002);
  for(let j=0;j<4;j++)for(const key of ['x','y'])assert.ok(Math.abs(a.reading.corners[j][key]-b.reading.corners[j][key])<.01);
 }
 const report={result:'PASS',cases:custom.results.length,comparison:'pinned native fixture results == upstream CPU Wasm == isolated unshared scanner runtime',customRuntimeSha256:custom.runtimeSha256,memoryShared:false,memoryMaximumMiB:256,physicalIOSAcceptance:false,results:custom.results};
 await writeFile(join(scratch,'scanner-inference-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));process.exit(0);
}
const pin=JSON.parse(await readFile(join(scratch,'models.json')));
const ort=await import('../site/lab/inference/vendor/ort.wasm.min.mjs');
const weights={};for(const name of Object.keys(pin)){const bytes=await readFile(join(scratch,name));assert.equal(sha(bytes),pin[name].sha256);weights[name]=bytes;}
let wasm,loader,memory=[];
if(mode==='original'){
 const config=JSON.parse(await readFile(new URL('../site/lab/inference/config.json',import.meta.url))),asset=config.runtime.assets.wasm;
 const response=await fetch(asset.url);assert.equal(response.status,200);wasm=new Uint8Array(await response.arrayBuffer());assert.equal(sha(wasm),asset.sha256);
 loader=new URL('../site/lab/inference/'+asset.loader,import.meta.url).href;
}else{
 const packagePath=resolve(args.get('--runtime')),manifest=JSON.parse(await readFile(join(packagePath,'manifest.json')));
 assert.equal(manifest.profile,'scanner-simd-unshared');assert.equal(manifest.sharedMemory,false);assert.equal(manifest.memoryMaximumMiB,256);
 wasm=await readFile(join(packagePath,'ort-wasm-simd.wasm'));
 for(const [name,pin] of Object.entries(manifest.files)){const bytes=await readFile(join(packagePath,name));assert.equal(bytes.length,pin.bytes);assert.equal(sha(bytes),pin.sha256);}
 loader=pathToFileURL(join(packagePath,'ort-wasm-simd.mjs')).href;
 // Inspect the binary memory type as well as the loader's allocation options.
 let p=8;const leb=()=>{let v=0,s=0,b;do{b=wasm[p++];v+=(b&127)*2**s;s+=7;}while(b&128);return v;};
 const string=()=>{const n=leb();p+=n;};const limits=()=>{const flags=leb(),initial=leb(),maximum=flags&1?leb():null;return {flags,initial,maximum,shared:!!(flags&2)};};
 while(p<wasm.length){const section=wasm[p++],size=leb(),end=p+size;
  if(section===2){const count=leb();for(let i=0;i<count;i++){string();string();const kind=wasm[p++];if(kind===0)leb();else if(kind===1){p++;limits();}else if(kind===2)memory.push(limits());else if(kind===3)p+=2;else if(kind===4){p++;leb();}else throw new Error('Unknown import kind');}}
  else if(section===5){const count=leb();for(let i=0;i<count;i++)memory.push(limits());}p=end;
 }
 assert.equal(memory.length,1);assert.equal(memory[0].shared,false);assert.equal(memory[0].maximum,4096);
 const Memory=WebAssembly.Memory;WebAssembly.Memory=new Proxy(Memory,{construct(target,[descriptor]){assert.equal(!!descriptor.shared,false);assert.ok(descriptor.maximum<=4096);return new target(descriptor);}});
}
Object.defineProperty(globalThis,'SharedArrayBuffer',{value:undefined,configurable:true});globalThis.require=createRequire(import.meta.url);
ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=wasm;ort.env.wasm.wasmPaths={mjs:loader};
const options={executionProviders:['wasm'],graphOptimizationLevel:'all',executionMode:'sequential',enableMemPattern:false};
const finder=await ort.InferenceSession.create(weights['boardfinder-v1-int8.onnx'],options),reader=await ort.InferenceSession.create(weights['boardnet-v7-int8.onnx'],options);
const cases=JSON.parse(await readFile(join(scratch,'scanner-images.json'))),results=[];
try{for(const fixture of cases){
 const bytes=await readFile(join(scratch,fixture.name.replace('.png','.rgb'))),rgb=new Uint32Array(fixture.width*fixture.height);for(let i=0;i<rgb.length;i++)rgb[i]=bytes.readUInt32LE(i*4);
 const stages=[],started=performance.now(),reading=await scan({width:fixture.width,height:fixture.height,rgb},{finder,reader,tensor:(v,d)=>new ort.Tensor('float32',v,d),stage:s=>stages.push(s)});
 for(const key of ['placement','turns','whiteAtBottom'])assert.equal(reading[key],fixture[key],fixture.name+' '+key);
 assert.deepEqual(stages,['finding_board','preparing_board','reading_pieces']);results.push({name:fixture.name,ms:performance.now()-started,reading});
 }
 await assert.rejects(scan({width:256,height:256,rgb:new Uint32Array(256*256).fill(0xffffff)},{finder,reader,tensor:(v,d)=>new ort.Tensor('float32',v,d)}),/no_board/);
}finally{await reader.release();await finder.release();}
const report={result:'PASS',mode,runtimeSha256:sha(wasm),memory,memoryShared:mode==='original',memoryMaximumMiB:mode==='original'?4096:256,results};
await writeFile(join(scratch,'scanner-'+mode+'.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({result:'PASS',mode,images:results.map(({name,ms,reading})=>({name,ms,placement:reading.placement,turns:reading.turns}))}));process.exit(0);
