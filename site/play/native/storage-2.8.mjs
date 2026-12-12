// SPDX-License-Identifier: AGPL-3.0-only
// The existing IndexedDB file store stays authoritative. Prevent two new PWA
// windows from independently editing a stale in-memory mirror of the same games.
export function browserStorage(host, standardInvoke, environment=globalThis) {
  const qa=new URLSearchParams(environment.location.search).get('qa')?.match(/^[a-z0-9-]{1,60}$/)?.[0];
  const name=qa ? 'mobile-maia-app-qa-'+qa : 'mobile-maia-app-v1';
  let initialization,releaseLock;
  return async(method)=>{
    if(method==='initialize') return initialization??=(async()=>{
      if(!environment.navigator.locks) throw new Error('browser-storage-unavailable: Web Locks required');
      await new Promise((resolve,reject)=>{
        void environment.navigator.locks.request(name,{mode:'exclusive',ifAvailable:true},async lock=>{
          if(!lock){reject(new Error('browser-storage-another-window'));return;}
          await new Promise(release=>{releaseLock=release;resolve();});
        }).catch(reject);
      });
      await host.files.reload();
      return null;
    })().catch(error=>{releaseLock?.();releaseLock=null;initialization=null;throw error;});
    if(method==='close') {
      try {await standardInvoke('storage','flush');await host.files.close();}
      finally {releaseLock?.();releaseLock=null;}
      return null;
    }
    if(method==='reopen'){environment.location.reload();return null;}
    return standardInvoke('storage',method);
  };
}
