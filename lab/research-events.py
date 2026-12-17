"""Extract auditable tool events from recorded streamed pipeline responses."""
import json
from pathlib import Path
import subprocess
import sys

root=Path(sys.argv[1]) if len(sys.argv)>1 else Path("docs/results")
expected=json.loads(subprocess.check_output(["node","--input-type=module","-e",
    "import {legacy} from './lab/workload.js'; console.log(JSON.stringify(Array.from({length:6},(_,i)=>{let {factor,offset}=legacy(i+1);return [factor,offset]})))"],text=True))
for f in sorted(root.rglob("requests.jsonl.responses")):
    out=[]
    for line in f.read_text().splitlines():
        try:
            record=json.loads(line);calls=[];finish=None
            for chunk in record["raw"].splitlines():
                if not chunk.startswith("data:") or "[DONE]" in chunk:continue
                event=json.loads(chunk[5:]); choice=(event.get("choices") or [{}])[0]
                finish=choice.get("finish_reason") or finish
                for c in (choice.get("delta") or {}).get("tool_calls",[]):
                    idx=c.get("index",0)
                    while len(calls)<=idx:calls.append({"name":"","arguments":""})
                    fn=c.get("function") or {}
                    calls[idx]["name"]+=fn.get("name") or ""
                    calls[idx]["arguments"]+=fn.get("arguments") or ""
            for c in calls:
                try:c["arguments"]=json.loads(c["arguments"])
                except ValueError:pass
                if c["name"]=="save_stage" and isinstance(c["arguments"],dict):
                    stage=record.get("stage")
                    if stage and 1<=stage<=6:
                        factor,offset=expected[stage-1]
                        source=c["arguments"].get("source","")
                        c["expected"]=[factor,offset]
                        c["correctSource"]=source.strip()=="export const stage"+str(stage)+" = x => x * "+str(factor)+" + "+str(offset)+";"
            out.append({"index":record.get("index"),"stage":record.get("stage"),"finish":finish,"calls":calls})
        except (ValueError,KeyError) as e:
            out.append({"error":str(e)})
    (f.parent/"events.json").write_text(json.dumps(out,ensure_ascii=False,indent=2))
