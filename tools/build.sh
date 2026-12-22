#!/bin/bash
# 全モデルを4並列で作り直す: bash tools/build.sh
set -e
cd "$(dirname "$0")/.."
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
pids=()
for g in "h3c p3c" "x2d p2s" "h2 a2l" "a1 a1mini"; do
  "$B" -b --factory-startup --python-exit-code 1 -P tools/build_models.py -- $g > /dev/null & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
python - <<'P'
import json,glob,os
d={}
for f in sorted(glob.glob('docs/models/*.size.json')): d.update(json.load(open(f))); os.remove(f)
assert len(d)==4*len(json.load(open('docs/printers.json',encoding='utf-8')))
# mm=寸法, glb/usdz=バイト数（進捗表示に使う）
d={k:dict(mm=v,**{e:os.path.getsize(f'docs/models/{k}.{e}') for e in ('glb','usdz')}) for k,v in d.items()}
json.dump(d,open('docs/models/sizes.json','w'),indent=1)
print(len(d),'models')
P
