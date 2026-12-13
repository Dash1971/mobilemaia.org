// Exercise the actual browser file store and profile lock in real IndexedDB.
// No user profile, data, engines or browser bundles are used by this test.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,statfs} from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {resolve,join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const args=new Map();for(let i=2;i<process.argv.length;i+=2)args.set(process.argv[i],process.argv[i+1]);
const scratch=resolve(args.get('--scratch'));
assert.ok(JSON.parse(await readFile(join(scratch,'owner.json'))).owner);
const disk=await statfs(scratch);assert.ok(disk.bavail*disk.bsize>11*1024**3);
const root=resolve(fileURLToPath(new URL('../site/',import.meta.url)));
const profile=await mkdtemp(join(scratch,'storage-chrome-'));
const server=createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/play/app/') {res.setHeader('Content-Type','text/html');res.end('<meta name="mobile-maia-bootstrap" content="/test-noop.js"><title>Isolated storage check</title>');return;}
    if(path==='/test-noop.js'){res.setHeader('Content-Type','text/javascript');res.end('');return;}
    const file=resolve(root,'.'+path);assert.ok(file.startsWith(root+'/'));
    res.setHeader('Content-Type',extname(file)==='.mjs'?'text/javascript':'application/octet-stream');res.end(await readFile(file));
  }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
const chrome=spawn(args.get('--chrome') || process.env.CHROME_EXECUTABLE || 'google-chrome',[
  '--headless','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let log='';chrome.stderr.on('data',chunk=>log+=chunk);
let sequence=0;const sockets=[];
async function connect(url) {
  const ws=new WebSocket(url);sockets.push(ws);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no;});
  const pending=new Map();ws.onmessage=event=>{const data=JSON.parse(event.data);if(data.id){const item=pending.get(data.id);if(item){pending.delete(data.id);data.error?item.reject(new Error(JSON.stringify(data.error))):item.resolve(data.result);}}};
  return async(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
}
try {
  let port;
  for(let n=0;n<100;n++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await new Promise(ok=>setTimeout(ok,100));}}
  assert.ok(port,'Chrome did not start: '+log.slice(-1200));
  async function page() {
    const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent(origin+'/play/app/?qa=storage28'),{method:'PUT'})).json();
    const call=await connect(target.webSocketDebuggerUrl);
    async function evaluate(expression) {
      const result=await call('Runtime.evaluate',{expression:'(async()=>{try{return await ('+expression+');}catch(e){throw new Error(e?.message||String(e));}})()',awaitPromise:true,returnByValue:true});
      if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    // Entry resolves only after the real file mirror has opened.
    for(let n=0;n<100;n++){if(await evaluate('location.origin')===origin)break;await new Promise(ok=>setTimeout(ok,50));}
    await evaluate("import('/play/native/platform-entry.mjs')");
    return {call,evaluate};
  }
  const first=await page();
  await first.evaluate("mobileMaiaNative.invoke('storage','initialize')");
  await first.evaluate(`mobileMaiaNative.files.batch({'/mobile-maia/sessions/games/legacy.json':JSON.stringify({kind:'file',text:'legacy untouched',modified:1})})`);
  const second=await page();
  await assert.rejects(second.evaluate("mobileMaiaNative.invoke('storage','initialize')"),/browser-storage-another-window/);
  // The second mirror is stale now. After it gains the lock it must refresh.
  await first.evaluate(`mobileMaiaNative.files.batch({'/mobile-maia/sessions/games/new.json':JSON.stringify({kind:'file',text:'new game',modified:2})})`);
  await first.evaluate("mobileMaiaNative.invoke('storage','close')");
  await second.evaluate("mobileMaiaNative.invoke('storage','initialize')");
  assert.match(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/new.json')"),/new game/);
  assert.match(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/legacy.json')"),/legacy untouched/);
  // Force the real transaction to abort. No row or in-memory mirror may change.
  await second.evaluate(`(()=>{const original=IDBObjectStore.prototype.put;let count=0;
    IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(++count===2){this.transaction.abort();IDBObjectStore.prototype.put=original;}return result;};})()`);
  await assert.rejects(second.evaluate(`mobileMaiaNative.files.batch({'/mobile-maia/sessions/games/legacy.json':'changed','/mobile-maia/sessions/games/failed.json':'partial'})`),/abort/i);
  assert.match(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/legacy.json')"),/legacy untouched/);
  assert.equal(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/failed.json')"),null);
  await second.evaluate('mobileMaiaNative.files.reload()');
  assert.match(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/legacy.json')"),/legacy untouched/);
  assert.equal(await second.evaluate("mobileMaiaNative.files.get('/mobile-maia/sessions/games/failed.json')"),null);
  await second.evaluate("mobileMaiaNative.invoke('storage','close')");
  await second.evaluate(`new Promise((ok,no)=>{const r=indexedDB.deleteDatabase('mobile-maia-app-qa-storage28');r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('database still open'));})`);
  const result={result:'PASS',browser:'headless Chrome',checks:['real IndexedDB atomic import/abort/reload','unchanged legacy file values','exclusive profile lock','fresh mirror after lock handoff','closed connections allow QA deletion'],normalProfileTouched:false};
  await writeFile(join(scratch,'browser-storage-verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{
  for(const ws of sockets)ws.close();chrome.kill('SIGTERM');
  await new Promise(ok=>{if(chrome.exitCode!==null)ok();else{chrome.once('exit',ok);setTimeout(()=>{chrome.kill('SIGKILL');ok();},3000).unref();}});
  // Match scanner-browser cleanup: Linux Chrome children may finish profile
  // writes just after the main process exits. Retry only this owned profile.
  server.close();await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
