#!/usr/bin/env python3
"""Build the scanner-only, non-shared ORT CPU runtime in owned Linux scratch."""
import argparse, hashlib, json, os, pathlib, shutil, subprocess, sys, time, venv
from finalize_scanner_runtime import finalize

ROOT=pathlib.Path(__file__).resolve().parents[1]
SOURCE='6af1a932e2286d5c58166085d24c68783033edee'
EMSDK='4.0.23'
GIB=1024**3

def run(command, cwd=None, env=None):
    child=subprocess.Popen(command,cwd=cwd,env=env)
    try:
        while child.poll() is None:
            if shutil.disk_usage(cwd or ROOT).free < 10*GIB:
                child.terminate();child.wait();raise RuntimeError('Stopping before the 10 GiB disk reserve is consumed.')
            time.sleep(2)
        if child.returncode: raise subprocess.CalledProcessError(child.returncode,command)
    except BaseException:
        if child.poll() is None: child.terminate();child.wait()
        raise

def build(scratch, resume=False):
    if scratch.exists() and not resume: raise ValueError('Use a new task-owned scratch directory.')
    scratch.parent.mkdir(parents=True,exist_ok=True)
    free=shutil.disk_usage(scratch.parent).free
    if free < 18*GIB: raise ValueError('Need expected 8 GiB growth plus 10 GiB reserve.')
    if resume:
        if json.loads((scratch/'owner.json').read_text())['owner']!='Mobile Maia browser scanner runtime build': raise ValueError('Not this task’s runtime scratch')
    scratch.mkdir(exist_ok=True);(scratch/'owner.json').write_text(json.dumps({'owner':'Mobile Maia browser scanner runtime build','source':SOURCE,'expectedGrowthGiB':8,'reserveGiB':10,'retention':'through artifact verification; runner ephemeral'},indent=2)+'\n')
    env=os.environ.copy();env['GIT_LFS_SKIP_SMUDGE']='1'
    (scratch/'tmp').mkdir(exist_ok=True);env['TMPDIR']=str(scratch/'tmp')
    venv.EnvBuilder(with_pip=True).create(scratch/'venv')
    python=str(scratch/'venv/bin/python')
    run([python,'-m','pip','install','--no-cache-dir','flatbuffers==25.9.23','numpy==2.4.2','packaging==25.0','cmake==3.31.6','ninja==1.11.1.3'],cwd=scratch,env=env)
    env['PATH']=str(scratch/'venv/bin')+os.pathsep+env['PATH']
    source=scratch/'source';source.mkdir(exist_ok=True)
    commands = [] if resume else [['init'],['remote','add','origin','https://github.com/microsoft/onnxruntime.git'],
                 ['-c','http.version=HTTP/1.1','fetch','--depth','1','origin',SOURCE],['checkout','--detach','FETCH_HEAD']]
    for args in commands:
        run(['git',*args],cwd=source,env=env)
    assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=source,text=True).strip()==SOURCE
    cmake=source/'cmake/onnxruntime_webassembly.cmake'
    text=cmake.read_text();old='set(MAXIMUM_MEMORY "4294967296")'
    if text.count(old)!=1 and not (resume and text.count('set(MAXIMUM_MEMORY \"268435456\")')==1): raise ValueError('Review the upstream Wasm memory configuration.')
    cmake.write_text(text.replace(old,'set(MAXIMUM_MEMORY "268435456")'))
    config=ROOT/'browser-app/runtime/scanner-ops.config'
    command=[python,str(source/'tools/ci_build/build.py'),'--config','Release',
      '--build_dir',str(scratch/'build'),'--build_wasm','--enable_wasm_simd',
      '--skip_tests','--disable_wasm_exception_catching','--enable_wasm_api_exception_catching',
      '--disable_rtti','--disable_ml_ops',
      '--include_ops_by_config',str(config),'--emsdk_version',EMSDK,'--parallel','4',
      '--cmake_generator','Ninja','--cmake_extra_defines','CMAKE_CXX_FLAGS_RELEASE=-Os -DNDEBUG -Wno-error=pass-failed',
      'CMAKE_C_FLAGS_RELEASE=-Os -DNDEBUG',
      'NODE_EXECUTABLE='+str(source/'cmake/external/emsdk/node/22.16.0_64bit/bin/node')]
    # --enable_wasm_threads is deliberately absent: no shared memory/atomics.
    run(command,cwd=source,env=env)
    output=scratch/'package';output.mkdir()
    for name in ['ort-wasm-simd.mjs','ort-wasm-simd.wasm']:
        source_file=scratch/'build/Release'/name
        if not source_file.is_file(): raise ValueError('Missing '+str(source_file))
        shutil.copyfile(source_file,output/name)
    for name in ['LICENSE','ThirdPartyNotices.txt']:
        shutil.copyfile(ROOT/'site/lab/inference/vendor'/name,output/name)
    shutil.copyfile(config,output/'scanner-ops.config')
    files={p.name:{'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in output.iterdir() if p.is_file()}
    manifest={'runtime':'onnxruntime-web','version':'1.31.1','sourceCommit':SOURCE,
      'emsdkVersion':EMSDK,'profile':'scanner-simd-unshared','threads':False,'sharedMemory':False,
      'memoryMaximumMiB':256,'operatorsConfigSha256':hashlib.sha256(config.read_bytes()).hexdigest(),
      'recipeSha256':hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
      'websiteCommit':os.environ.get('MOBILE_MAIA_WEBSITE_SOURCE') or subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
      'command':command[2:],'files':files}
    (output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    manifest=finalize(output)
    print(json.dumps(manifest,indent=2))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--scratch',required=True,type=pathlib.Path);parser.add_argument('--resume',action='store_true');args=parser.parse_args()
    build(args.scratch.resolve(),args.resume)
