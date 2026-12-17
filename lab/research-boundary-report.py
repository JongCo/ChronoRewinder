"""Extract CR-08 boundary observations from actual provider requests."""
import json
from pathlib import Path

root=Path("docs/results/CR-08")
report=Path("docs/research/CR-08-report.md")
results={}
for name in ("boundary-C1","boundary-C3","boundary-C4","forced-C1","forced-C3","forced-C4"):
    folder=root/name
    if not (folder/"manifest.json").exists(): continue
    data=json.loads((folder/"manifest.json").read_text())
    steps={s["index"]:s for s in data.get("steps",[])}
    rows=[]
    for line in (folder/"requests.jsonl").read_text().splitlines():
        item=json.loads(line); p=item["payload"]; i=item["index"]
        messages=p.get("messages",[])
        text=json.dumps(messages,ensure_ascii=False)
        calls=[c["function"]["name"] for m in messages for c in m.get("tool_calls",[])]
        usage=(steps.get(i) or {}).get("usage") or {}
        rows.append({"request":i,"summary":not bool(p.get("tools")),
            "input":usage.get("prompt_tokens"),
            "noteHeaders":text.count("[Chrono Rewinder | historical agent knowledge"),
            "recentContext": "<recent-context>" in text,
            "archiveMarkerPresent":"Archived entry 1000 closed." in text,
            "visibleControlCalls": [x for x in calls if x.startswith("chrono_")]})
    results[name]=rows
out=root/"boundary-observations.json"
out.write_text(json.dumps(results,ensure_ascii=False,indent=2))
lines=["## Compaction 경계 요청 관측","",
       "각 요청의 메모 표식과 원문 표식은 문자열 검사다. 원문 표식은 정상 재조회로도 나타날 수 있으며 의미적 누출을 증명하지 않는다.","",
       "| 조건 | 요약 요청 | 최대 메모 표식 | 원문 표식이 있는 요청 |",
       "|---|---:|---:|---:|"]
for name,rows in results.items():
    lines.append(f"| {name} | {sum(r['summary'] for r in rows)} | {max((r['noteHeaders'] for r in rows),default=0)} | {sum(r['archiveMarkerPresent'] for r in rows)} |")
lines += ["", "요청별 순서와 입력 길이는 [boundary-observations.json](../results/CR-08/boundary-observations.json)에 있다."]
base=report.read_text().split("\n## Compaction 경계 요청 관측")[0].rstrip()
report.write_text(base+"\n\n"+"\n".join(lines)+"\n")
