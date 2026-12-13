#!/usr/bin/env python3
"""Fetch pinned generated scanner images into an existing task-owned scratch."""
import hashlib,json,pathlib,urllib.request
from scanner_fixture_pixels import decode
ROOT=pathlib.Path(__file__).resolve().parents[1]
def prepare(scratch):
    assert json.loads((scratch/'owner.json').read_text())['owner']
    models=json.loads((ROOT/'browser-app/runtime/scanner-models.json').read_text())
    pins={}
    for asset in models['models'].values():
        name=asset['url'].rsplit('/',1)[1];path=scratch/name
        if not path.exists():
            with urllib.request.urlopen(asset['url'],timeout=30) as response:data=response.read(asset['bytes']+1)
            assert len(data)==asset['bytes'] and hashlib.sha256(data).hexdigest()==asset['sha256']
            path.write_bytes(data)
        data=path.read_bytes();assert len(data)==asset['bytes'] and hashlib.sha256(data).hexdigest()==asset['sha256']
        pins[name]=asset
    (scratch/'models.json').write_text(json.dumps(pins,indent=2)+'\n')
    cases=json.loads((ROOT/'browser-app/test/scanner-images.json').read_text())
    for case in cases:
        path=scratch/case['name']
        if not path.exists():
            with urllib.request.urlopen(case['url'],timeout=30) as r:path.write_bytes(r.read(case['bytes']+1))
        data=path.read_bytes();assert len(data)==case['bytes'] and hashlib.sha256(data).hexdigest()==case['sha256']
        width,height,pixels=decode(data);path.with_suffix('.rgb').write_bytes(pixels);case.update(width=width,height=height)
    (scratch/'scanner-images.json').write_text(json.dumps(cases,indent=2)+'\n')
if __name__=='__main__':
    import sys
    prepare(pathlib.Path(sys.argv[1]).resolve())
