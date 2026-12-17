"""Preserve research-only variant diffs and source hashes."""
from pathlib import Path
import difflib
import hashlib
import json
import subprocess

out=Path("docs/results/variants")
out.mkdir(parents=True,exist_ok=True)
for name in ["static","judgment","future","external","causal","compact","structured"]:
    subprocess.run(["node","lab/research-variant.js",name],check=True,stdout=subprocess.DEVNULL)
    root=Path(".lab/variants")/name
    diffs=[]
    hashes={}
    for source in [Path("index.js"),*sorted(Path("src").rglob("*.js"))]:
        dest=root/source
        before,after=source.read_text(),dest.read_text()
        hashes[str(source)]={"original":hashlib.sha256(before.encode()).hexdigest(),
                             "variant":hashlib.sha256(after.encode()).hexdigest()}
        diffs.extend(difflib.unified_diff(before.splitlines(keepends=True),after.splitlines(keepends=True),
                                          fromfile="a/"+str(source),tofile="b/"+str(source)))
    (out/(name+".patch")).write_text("".join(diffs))
    (out/(name+".sha256.json")).write_text(json.dumps(hashes,indent=2))
