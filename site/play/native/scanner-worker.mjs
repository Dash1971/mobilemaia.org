// SPDX-License-Identifier: AGPL-3.0-only
const version=new URL(import.meta.url).search;
// Register onmessage synchronously. A top-level await here can let the first
// posted scan arrive while imports are pending and silently drop that request.
const imports=Promise.all([import(new URL('scanner-core.mjs'+version,import.meta.url)),import(new URL('scanner-assets.mjs'+version,import.meta.url))]);
let started=false;
self.onmessage=async({data})=>{
  if(started)return;started=true;let finder,reader;
  const stage=value=>self.postMessage({type:'stage',value});
  try{
    const [{scan,validateImage},{loadAsset}]=await imports;
    const {config,image,cacheName,keep}=data;
    if(config.runtime.sharedMemory!==false||config.runtime.memoryMaximumMiB!==256)throw new Error('scan_read_failed: runtime profile');
    validateImage(image);
    stage('loading_scanner');
    const ort=await import('../../lab/inference/vendor/ort.wasm.min.mjs');
    if(ort.env.versions.web!==config.runtime.version)throw new Error('scan_read_failed: runtime version');
    ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.initTimeout=30000;
    ort.env.wasm.wasmBinary=await loadAsset(config.runtime.wasm,{cacheName,keep});
    ort.env.wasm.wasmPaths={mjs:new URL(config.runtime.wasm.loader,self.location.href).href};
    const options={executionProviders:['wasm'],graphOptimizationLevel:'all',executionMode:'sequential',enableMemPattern:false};
    finder=await ort.InferenceSession.create(await loadAsset(config.models.finder,{cacheName,keep}),options);
    reader=await ort.InferenceSession.create(await loadAsset(config.models.reader,{cacheName,keep}),options);
    const result=await scan(image,{finder,reader,tensor:(values,dims)=>new ort.Tensor('float32',values,dims),stage});
    self.postMessage({type:'result',result});
  }catch(error){self.postMessage({type:'error',code:error.message==='no_board'?'scan_no_board':'scan_read_failed',detail:String(error?.message||error).slice(0,1000)});}
  finally{await reader?.release().catch(()=>{});await finder?.release().catch(()=>{});}
};
