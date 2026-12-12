#!/usr/bin/env python3
"""Compile the read-only exported Kotlin core using existing shared Gradle jars."""
import hashlib,json,pathlib,subprocess,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[1]

def generate(scratch):
    assert json.loads((scratch/'owner.json').read_text())['owner']
    golden=json.loads((ROOT/'browser-app/test/scanner-native-goldens.json').read_text())
    models=json.loads((ROOT/'browser-app/runtime/scanner-models.json').read_text())
    assert golden['sourceCommit']==models['nativeSource']
    assert hashlib.sha256((scratch/'BoardScanCore.kt').read_bytes()).hexdigest()==golden['sourceSha256'], 'Review the pinned native source before regenerating goldens'
    cache=pathlib.Path('/Users/da/.gradle/caches/modules-2/files-2.1')
    def jar(group,name,version):return next((cache/group/name/version).glob('*/*.jar'))
    compiler=[jar('org.jetbrains.kotlin',name,'2.4.21') for name in ['kotlin-compiler-embeddable','kotlin-stdlib','kotlin-script-runtime','kotlin-reflect']]
    compiler+=[jar('org.jetbrains.kotlinx','kotlinx-coroutines-core-jvm','1.8.1'),jar('org.jetbrains','annotations','23.0.0')]
    runtime=next((cache/'com.microsoft.onnxruntime/onnxruntime-android/1.24.3').glob('*/*.aar'))
    api=scratch/'ort-api.jar';api.write_bytes(zipfile.ZipFile(runtime).read('classes.jar'))
    java='/Users/da/Library/Developer/SharedSDKs/temurin-17/Contents/Home/bin/java'
    cp=':'.join(str(p) for p in compiler)
    target=scratch/'scanner-oracle.jar'
    subprocess.run([java,'-cp',cp,'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler','-no-stdlib','-no-reflect','-classpath',cp+':'+str(api),str(scratch/'BoardScanCore.kt'),str(ROOT/'tools/scanner_oracle.kt'),'-d',str(target)],check=True)
    output=subprocess.check_output([java,'-cp',str(target)+':'+cp+':'+str(api),'com.dash1971.maia_chess.Scanner_oracleKt'],text=True)
    report={'sourceCommit':'696ade1f61c58e228ad8d079f9174b59d740bf81','sourceSha256':hashlib.sha256((scratch/'BoardScanCore.kt').read_bytes()).hexdigest(),'generatorSha256':hashlib.sha256((ROOT/'tools/scanner_oracle.kt').read_bytes()).hexdigest(),'cases':[json.loads(line) for line in output.splitlines()]}
    path=ROOT/'browser-app/test/scanner-native-goldens.json';path.write_text(json.dumps(report,indent=2)+'\n');print(path)
if __name__=='__main__':
    import sys
    generate(pathlib.Path(sys.argv[1]).resolve())
