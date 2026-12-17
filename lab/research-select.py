"""Freeze the exploratory CR-10 candidate before any holdout is run."""
from pathlib import Path
import hashlib
import json
import statistics

def read(p):
    try: return json.loads(p.read_text())
    except (OSError,ValueError): return {}
def long_run(chapter,label):
    root=Path("docs/results")/chapter
    files=list(root.glob("*-"+label+"/*-xhigh-pipeline-*.json"))
    if not files: return None
    data=read(files[0])
    if not data.get("complete") or len(data.get("scores",[]))!=6: return None
    return {"correct":sum(bool(s.get("correct")) for s in data["scores"]),
            "seconds":data["elapsed"]/1000,"source":str(files[0])}
def short_run(name):
    p=Path("docs/results/CR-05")/name/"manifest.json"
    d=read(p)
    if d.get("status")!="COMPLETED" or not d.get("turns"): return None
    return {"correct":sum(bool(t["grade"]["correct"]) for t in d["turns"]),
            "seconds":(d["end"]-d["start"])/1000,"source":str(p)}

base=[]
for p in Path("docs/results/CR-01").glob("*/*-pipeline-baseline.json"):
    d=read(p)
    if d.get("complete") and d.get("correct"):
        base.append({"context":d.get("context",96000),"seconds":d["elapsed"]/1000,"source":str(p)})
best=min(base,key=lambda x:x["seconds"])["context"] if base else 96000
r,n=long_run("CR-03","C-R"),long_run("CR-03","C-N")
delivery="receipt"
if r and n and (n["correct"]>r["correct"] or
    n["correct"]==r["correct"]==6 and n["seconds"]<r["seconds"]*0.9):
    delivery="note"
pairs=[]
for kind in ("extract","long","source","feature"):
    prefix="corrected-feature-" if kind=="feature" else "B-"+kind+"-"
    a,b=short_run(prefix+"A0"),short_run(prefix+"A1")
    if a and b: pairs.append({"kind":kind,"A0":a,"A1":b})
guidance=False
if len(pairs)>=3:
    ca=sum(p["A0"]["correct"] for p in pairs)
    cb=sum(p["A1"]["correct"] for p in pairs)
    ta=sum(p["A0"]["seconds"] for p in pairs)
    tb=sum(p["A1"]["seconds"] for p in pairs)
    guidance=cb>=ca and tb<=ta*1.10
keep=Path("docs/results/CR-02/cache/32000-KEEP.json")
hide=Path("docs/results/CR-02/cache/32000-HIDE.json")
k,h=read(keep),read(hide)
static=bool(k and h and k.get("prefixTokens",0)>h.get("prefixTokens",0))
# Without the measured cache contrast, retain the original visibility policy.
config={
  "B96":96000,"Bbest":best,"baselineSelection":base,
  "Roriginal":{"context":96000,"delivery":"receipt","visibility":"dynamic","guardRepeat":True,
               "requireRead":False,"review":False,"preflight":False,"mode":"directed"},
  "Rfinal":{"context":96000,"serverContext":96000,"buffer":16000,"outputLimit":32768,
            "reasoningEffort":"xhigh","temperature":0,
            "visibility":"static" if static else "dynamic","delivery":delivery,
            "systemGuidance":guidance,"guardRepeat":True,"requireRead":True,
            "review":False,"preflight":False,"budget":6,"perTurn":3,"mode":"autonomous"},
  "policySources":{"guidance":"lab/research-guidance.js","toolDefinitions":"index.js",
     "visibilityVariant":"lab/research-variant.js","projection":"src/timeline.js"},
  "applicationScope":{"candidate":"읽기 전용의 비용이 큰 탐색에서만 자율 사용을 탐색한다.",
     "fallback":"짧거나 원문이 필요한 작업은 일반 OpenCode 또는 Commit으로 계속한다.",
     "knowledge":"검증 사실, 출처, 불확실성과 다음 작업을 보존한다."},
  "selection":{"status":"EXPLORATORY","deliveryEvidence":{"receipt":r,"note":n},
               "guidancePairs":pairs,"cacheEvidence":[str(keep),str(hide)],
               "rules":"Prefer Note only for more correct stages or >=10% faster when both 6/6. Add guidance if >=3 pairs, accuracy no worse and total time <=110%. Static requires measured prefix preservation. Other choices retain conservative controls.",
               "warning":"Single-run exploratory policy selection. No product defaults changed."},
  "codeHashes":{str(p):hashlib.sha256(p.read_bytes()).hexdigest()
                for p in [Path("index.js"),*sorted(Path("src").glob("*.js")),
                          *[Path("lab") / n for n in ("research-guidance.js","research-variant.js",
                            "research-task.js","research-tasks.js","host.js","live.js","research-batch.py")]]}
}
out=Path("docs/results/CR-10");out.mkdir(parents=True,exist_ok=True)
(out/"config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2))
decisions = [
  ("기존 유지","서버 모델과 XHigh 계측을 확인했다. 모델 파일 리비전과 KV 메모리는 미확인이다."),
  ("채택","정답을 완료한 기존 기준군 중 가장 빠른 컨텍스트를 B-best로 고정했다."),
  ("조건부 사용","고정 입력에서 도구 정의 변경에 따른 prefix 손실이 확인됐다. 실제 작업 총비용 이득은 불확실하다."),
  ("조건부 사용","정답과 시간의 사전 규칙으로 Note 또는 Receipt를 고정했다. 전달 역할과 문구가 함께 달라진다."),
  ("제외","인과 기록을 추가한 고정 이력에서 일관된 이득을 확인하지 못했다."),
  ("조건부 사용","짝지은 정확도와 비용의 사전 규칙으로 지침 사용 여부를 고정했다. 자율 사용 근거는 제한적이다."),
  ("조건부 사용","조회 검사와 중복 방어를 유지하는 탐색적 후보를 사용한다. 조회는 사실성 검사가 아니다."),
  ("제외","간결 지침의 오답과 구조 지침의 높은 생성 비용을 고려해 별도 메모 길이 지침은 추가하지 않는다."),
  ("판단 유보","장기 정정과 Compaction 경계의 실제 경로 및 훅 검사를 구분한다."),
  ("판단 유보","작업별 결과를 기록한다. 통합 후보를 사후에 조정하지 않고 새 과제로 확인한다."),
]
matrix=[]
for i in range(10):
    chapter=f"CR-{i:02}"
    report=Path("docs/research")/(chapter+"-report.md")
    summary=Path("docs/results")/chapter/"summary.json"
    rows=read(summary) if summary.exists() else []
    matrix.append({"chapter":chapter,"report":str(report) if report.exists() else None,
      "runs":len(rows) if isinstance(rows,list) else None,
      "summary":str(summary) if summary.exists() else None,
      "observations":[{k:r.get(k) for k in ("name","status","grade","seconds","requests","summaries")}
                      for r in rows] if isinstance(rows,list) else [],
      "decision":decisions[i][0] if report.exists() else "NOT RUN",
      "reason":decisions[i][1] if report.exists() else "보고서 없음"})
(out/"evidence-matrix.json").write_text(json.dumps(matrix,ensure_ascii=False,indent=2))
print(json.dumps(config["Rfinal"]))
