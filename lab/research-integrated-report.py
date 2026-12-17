"""Summarize CR-10 without pooling independent workloads or hiding failures."""
import difflib
import json
from pathlib import Path

root=Path("docs/results/CR-10")
report=Path("docs/research/CR-10-report.md")
config=json.loads((root/"config.json").read_text())
def read(p, default=None):
    try: return json.loads(p.read_text())
    except (OSError,ValueError): return default
def total(items, fn):
    values=[fn(x) for x in items]
    return sum(values) if values and all(isinstance(v,(int,float)) for v in values) else None
def fmt(v, decimals=1):
    return "N/A" if v is None else f"{v:,.{decimals}f}"
def extract_json(text, expected):
    if not isinstance(text,str): return False
    decoder=json.JSONDecoder()
    for i,c in enumerate(text):
        if c!="{": continue
        try:
            value,_=decoder.raw_decode(text[i:])
            if isinstance(value,dict) and all(value.get(k)==v for k,v in expected.items()): return True
        except ValueError: pass
    return False
def long_metrics(d, manifest=None):
    steps=d.get("steps",[])
    scores=d.get("scores",[])
    rows=d.get("rows",[])
    return {"status":(manifest or {}).get("status","COMPLETED" if d.get("complete") else "PARTIAL"),
      "correct":sum(bool(x.get("correct")) for x in scores),"total":6,
      "seconds":((manifest["endUnix"]-manifest["startUnix"]) if manifest and "endUnix" in manifest else
          d.get("elapsed",0)/1000 if "elapsed" in d else None),
      "lastValidSaveSeconds":max((s["timeMs"]/1000 for x in scores for s in x.get("saves",[]) if s.get("correct")),default=None),
      "requests":len(steps),"input":total(steps,lambda s:s.get("input")),
      "output":total(steps,lambda s:s.get("output")),"reasoning":total(steps,lambda s:s.get("reasoning")),
      "cached":total(steps,lambda s:s.get("cached")),
      "prefill":total(steps,lambda s:(s.get("timing") or {}).get("prompt_eval_duration")),
      "generation":total(steps,lambda s:(s.get("timing") or {}).get("generation_duration")),
      "summaries":sum(bool(s.get("summaryRequest")) for s in steps),
      "approved":max((r.get("rewinds",0) for r in rows),default=None),
      "reads":sum(c.get("name")=="read" for s in steps for c in s.get("actions",[]))}
metrics={"pipeline":{},"holdout":{}}
base=read(Path(next(x["source"] for x in config["baselineSelection"] if x["context"]==96000)),{})
metrics["pipeline"]["B96"]=long_metrics(base)
for label in ("R-original","R-final","B-best"):
    folders=sorted(p for p in root.glob("*-"+label) if (p/"manifest.json").exists())
    if not folders: continue
    folder=folders[-1];m=read(folder/"manifest.json",{})
    files=list(folder.glob("*-xhigh-pipeline-*.json"))
    d=read(files[0],{}) if files else read(next(folder.glob("*.partial"),folder/"missing"),{})
    if m.get("status")=="TIMEOUT":
        partial=read(next(folder.glob("*.partial"),folder/"missing"),{})
        if partial:
            d={**d, **partial}
    metrics["pipeline"][label]=long_metrics(d,m)
for label in ("V1","V2","V3","V4","V5"):
    metrics["holdout"][label]={}
    for condition in ("B96","Bsmall","Bbest","Rfinal"):
        folder=root/(label+"-"+condition)
        d=read(folder/"manifest.json")
        if d is None: continue
        turns=d.get("turns",[]);steps=d.get("steps",[]);rows=d.get("rows",[])
        grading=read(folder/"grading.json",{})
        expected=grading.get("turns") or ([grading["expected"]] if grading.get("expected") else [])
        artifact=read(folder/"artifact.json")
        if artifact and "source" in artifact:
            fixture=read(folder/"fixture.json",{}).get("files",{})
            before=fixture.get("solution.js","")
            diff="".join(difflib.unified_diff(before.splitlines(keepends=True),
                artifact["source"].splitlines(keepends=True),fromfile="a/solution.js",tofile="b/solution.js"))
            (folder/"solution.diff").write_text(diff)
        correct=sum(bool(t.get("grade",{}).get("correct")) for t in turns)
        content=sum(extract_json(t.get("answer"),expected[i]) for i,t in enumerate(turns) if i<len(expected))
        def use(s,k): return (s.get("usage") or {}).get(k)
        metrics["holdout"][label][condition]={"status":d.get("status"),"error":d.get("error"),
          "correct":correct,"total":len(turns),"contentCorrect":content,
          "seconds":(d["end"]-d["start"])/1000 if "end" in d else None,"requests":len(steps),
          "approved":max((r.get("rewinds",0) for r in rows),default=None),
          "input":total(steps,lambda s:use(s,"prompt_tokens")),
          "output":total(steps,lambda s:use(s,"completion_tokens")),
          "reasoning":total(steps,lambda s:((s.get("usage") or {}).get("completion_tokens_details") or {}).get("reasoning_tokens")),
          "cached":total(steps,lambda s:((s.get("usage") or {}).get("prompt_tokens_details") or {}).get("cached_tokens")),
          "prefill":total(steps,lambda s:use(s,"prompt_eval_duration")),
          "generation":total(steps,lambda s:use(s,"generation_duration")),
          "publicTests":(artifact or {}).get("publicTests",{}).get("exitCode")}
(root/"integrated-metrics.json").write_text(json.dumps(metrics,ensure_ascii=False,indent=2))
lines=["## 통합 비교와 판단","",
       "B96은 CR-01의 기존 시행이다. B-best도 96K로 선정되어 동일한 시행을 중복 실행하지 않았다. "
       "실행 순서와 캐시 상태가 달라 단일 시간 차이를 인과 효과로 해석할 수 없다.","",
       "| 장문 | 상태 | 정답 | 초 | 마지막 유효 저장 초 | 요청 | 입력 | 출력 | reasoning |",
       "|---|---|---:|---:|---:|---:|---:|---:|---:|"]
for name,m in metrics["pipeline"].items():
    lines.append(f"| {name} | {m['status']} | {m['correct']}/{m['total']} | {fmt(m['seconds'])} | "
                 f"{fmt(m['lastValidSaveSeconds'])} | {m['requests']} | {fmt(m['input'],0)} | "
                 f"{fmt(m['output'],0)} | {fmt(m['reasoning'],0)} |")
lines += ["", "| 과제 | 조건 | 상태 | 엄격 정답 | 초 | 요청 | 승인 | 공개 테스트 |",
          "|---|---|---|---:|---:|---:|---:|---|"]
for label,conditions in metrics["holdout"].items():
    for name,m in conditions.items():
        test="PASS" if m["publicTests"]==0 else "FAIL" if m["publicTests"] is not None else "N/A"
        lines.append(f"| {label} | [{name}](../results/CR-10/{label}-{name}/manifest.json) | {m['status']} | "
          f"{m['correct']}/{m['total']} | {fmt(m['seconds'])} | {m['requests']} | "
          f"{m['approved'] if m['approved'] is not None else 'N/A'} | {test} |")
lines += ["", "전체 지표는 [integrated-metrics.json](../results/CR-10/integrated-metrics.json)에 있다. "
          "출력 토큰에 reasoning이 포함될 수 있어 두 값을 합산하지 않았다. "
          "실패나 미완료 시행의 짧은 시간은 성능 이득으로 계산하지 않는다.",
          "", "### 가설과 적용 범위", "",
          "| 가설 | 판단 | 근거 |", "|---|---|---|",
          "| H1 통합 순이익 | 판단 유보 | 장문 비교는 각 한 번이며 실패와 설정 차이가 있다. |",
          "| H2 대안 대비 가치 | 판단 유보 | B-best는 96K와 같다. 과제별 품질과 비용을 함께 봐야 한다. |",
          "| H3 자율 선택 | 관측 범위 제한 | 승인 횟수와 비사용은 실제 호출에서 확인한다. 비사용의 적절성은 별도 판단이 필요하다. |",
          "| H4 장기 안정성 | 부분 확인 | CR-08의 강제 경계와 원장 결과에 한정된다. 열린 Checkpoint의 실제 Compaction은 미확인이다. |",
          "| H5 일반화 | 판단 유보 | holdout은 새 seed를 사용하지만 소형 생성 과제 구조를 공유한다. |",
          "", "### 설계 원칙", "",
          "- **Knowledge Density over Compression**의 일반적인 순이익은 입증하지 못했다. CR-07의 단일 장문 비교에서 정확도를 잃은 짧은 지침과 비용이 큰 구조 지침이 관측됐다.",
          "- **Preserve Knowledge, Not Deliberation**은 입력 필드 변화가 토큰 수에 영향을 주었으나 후속 추론 비용의 일관된 감소는 확인하지 못했다.",
          "- **Erase History, Not Causality**는 출처 표현과 실제 행동의 관계를 CR-03/04에서 시험했다. 추가 인과 기록의 일관된 이득은 확인하지 못했다.",
          "", "후보는 탐색적 설정이다. [설정 명세](../results/CR-10/config.json)와 "
          "[선행 근거](../results/CR-10/evidence-matrix.json)를 보존했다. 제품 기본값은 변경하지 않았다."]
base=report.read_text().split("\n## 통합 비교와 판단")[0].rstrip()
report.write_text(base+"\n\n"+"\n".join(lines)+"\n")
