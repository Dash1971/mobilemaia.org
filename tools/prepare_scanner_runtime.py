#!/usr/bin/env python3
"""Install the isolated scanner runtime; no Maia runtime/model changes."""
import hashlib,json,pathlib,shutil,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1]
def prepare(scratch):
    assert json.loads((scratch/'owner.json').read_text())['owner']
    pin=json.loads((ROOT/'browser-app/runtime/scanner-cpu.json').read_text())
    assert pin['profile']=='scanner-simd-unshared' and pin['sharedMemory'] is False and pin['memoryMaximumMiB']==256
    assert pin['sourceCommit']==json.loads((ROOT/'site/lab/inference/config.json').read_text())['runtime']['sourceCommit']
    assert pin['operatorsConfigSha256']==hashlib.sha256((ROOT/'browser-app/runtime/scanner-ops.config').read_bytes()).hexdigest()
    assert pin['unsharedLoaderCleanup']['processorSha256']==hashlib.sha256((ROOT/'tools/finalize_scanner_runtime.py').read_bytes()).hexdigest()
    package=scratch/'scanner-runtime';package.mkdir(exist_ok=True)
    for name,asset in pin['files'].items():
        if pathlib.Path(name).name!=name:raise ValueError('Invalid scanner runtime filename')
        path=package/name
        if not path.exists():
            if shutil.disk_usage(scratch).free<10*1024**3+asset['bytes']:raise ValueError('Preserve the 10 GiB reserve')
            with urllib.request.urlopen(pin['downloadBase']+'/'+name,timeout=60) as response:data=response.read(asset['bytes']+1)
            if len(data)!=asset['bytes'] or hashlib.sha256(data).hexdigest()!=asset['sha256']:raise ValueError('Scanner runtime integrity mismatch: '+name)
            path.write_bytes(data)
        data=path.read_bytes()
        if len(data)!=asset['bytes'] or hashlib.sha256(data).hexdigest()!=asset['sha256']:raise ValueError('Scanner runtime integrity mismatch: '+name)
    return package,pin

def install(package,pin,deploy):
    relative='play/runtime/scanner-'+pin['files']['ort-wasm-simd.wasm']['sha256'][:16]
    target=deploy/relative;target.mkdir(parents=True)
    for name in pin['files']:shutil.copyfile(package/name,target/name)
    config=json.loads((ROOT/'browser-app/runtime/scanner-models.json').read_text())
    config['runtime']={key:pin[key] for key in ['version','sourceCommit','profile','sharedMemory','memoryMaximumMiB']}
    config['runtime']['wasm']={**pin['files']['ort-wasm-simd.wasm'],'url':'/'+relative+'/ort-wasm-simd.wasm','loader':'/'+relative+'/ort-wasm-simd.mjs'}
    (deploy/'play/scanner.json').write_text(json.dumps(config,indent=2)+'\n')
    return config
