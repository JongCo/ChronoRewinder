"""Create Korean research reports from recorded artifacts. Missing values stay null."""
import argparse
import json
import math
from pathlib import Path
import statistics

p = argparse.ArgumentParser()
p.add_argument("chapter")
a = p.parse_args()
ch = a.chapter
root = Path("docs/results") / ch
report = Path("docs/research") / (ch + "-report.md")
topics = {
 "CR-01": ("컨텍스트 축소와 Rewind", "작은 한도의 Compaction과 지식 전달 효과를 비교한다. 정확도가 6/6인 시행끼리만 전체 시간의 우열을 비교할 수 있다.",
           ["B96","B64","B48","R96"]),
 "CR-02": ("도구 가시성과 KV 캐시", "고정 입력은 prefix 변화의 기계적 효과를, 장문 조건은 도구 선택과 전체 비용의 합성 효과를 측정한다. 도구 고정이 실행 검사를 완화하지는 않는다.",
           ["B-DYNAMIC","B-STATIC"]),
 "CR-03": ("미래 메시지 전달과 출처", "동일 본문 재생과 실제 생성 실험을 분리한다. Receipt와 Note는 역할과 안내 문구가 함께 달라진다. 출처 문구의 효과는 B-F와 B-E를 따로 비교해야 한다.",
           ["C-R","C-N","C-F","C-E"]),
 "CR-04": ("과거 행동 이력의 영향", "고정 이력에서 과거 조회의 인과 기록을 추가했을 때의 차이와 실제 장문 작업을 구분한다. 서로 다른 과제 및 위치에 따른 교란은 별도 대조가 필요하다.",
           ["E-R","E-N","E-C"]),
 "CR-05": ("자율 판단과 판단 지침", "G0/G1은 강제 조건의 지침 효과, A0/A1은 자율 조건의 지침 효과다. 강제된 Checkpoint를 자율 선택으로 계산하지 않는다.",
           ["N","A0","A1","G1"]),
 "CR-06": ("통제 장치의 비용과 안전성", "조회 유무는 증거의 관련성이나 사실성을 보장하지 않는다. Preflight의 추가 호출과 중복 결과 억제의 효과는 전체 시간 및 정답과 함께 판단해야 한다.",
           ["A0","A1","B1","B2","D"]),
 "CR-07": ("지식 밀도와 추론 비용", "입력에서 제거한 reasoning과 새로 생성한 reasoning은 별개다. 고정 메모 재생은 메모 작성 비용을 포함하지 않는다.",
           ["C0","C1","C2","C3"]),
 "CR-08": ("장기 세션과 정정", "턴별 최신 원장과 대조하여 정정 이후의 정확도를 확인한다. 실제 Compaction 여부는 요청 로그에서 확인해야 한다.",
           ["baseline","receipt","note"]),
 "CR-09": ("작업 유형별 실용성", "코드 분석, 수정, 기능 구현, 원문 의존 과제의 결과를 구분한다. 제한된 합성 코드와 도구 환경은 실제 대규모 저장소를 대표하지 않는다.",
           ["analysis","fix","feature","source"]),
 "CR-10": ("통합 검증", "선행 근거가 부족한 설정은 탐색적 후보로 취급한다. 단일 비교에서 전체 정책의 차이를 특정 요소의 효과로 분해할 수 없다.",
           ["B96","Bbest","R-original","R-final","V1","V2","V3","V4","V5"]),
}
title, interpretation, required = topics[ch]
def read(f):
    try: return json.loads(f.read_text())
    except (OSError, ValueError): return {}
def fmt(x):
    return "미측정" if x is None else f"{x:,.2f}".rstrip("0").rstrip(".")
def total(rows, fn):
    vals = [fn(x) for x in rows]
    return sum(vals) if vals and all(isinstance(x,(int,float)) for x in vals) else None
def pathlink(f):
    return "../results/" + str(f.relative_to(Path("docs/results")))
def usage(s):
    return s.get("usage") or s
def metric(s, name):
    u=usage(s)
    return {
        "input": u.get("input",u.get("prompt_tokens")),
        "cached": u.get("cached", (u.get("prompt_tokens_details") or {}).get("cached_tokens")),
        "output": u.get("output",u.get("completion_tokens")),
        "reasoning": u.get("reasoning", (u.get("completion_tokens_details") or {}).get("reasoning_tokens")),
        "prefill": (s.get("timing") or u).get("prompt_eval_duration"),
        "generation": (s.get("timing") or u).get("generation_duration"),
    }[name]
runs=[]
details=[]
for f in sorted(root.rglob("manifest.json")):
    m=read(f)
    files=list(f.parent.glob("*-xhigh-pipeline-*.json"))
    data=read(files[0]) if files else m
    steps=data.get("steps",[])
    scores=data.get("scores")
    turns=data.get("turns")
    grade = (f'{sum(bool(x.get("correct")) for x in scores)}/{len(scores)}' if scores is not None
      else f'{sum(bool(x.get("grade",{}).get("correct")) for x in turns)}/{len(turns)}' if turns is not None else "미측정")
    secs = (data["elapsed"]/1000 if "elapsed" in data else
            (m["endUnix"]-m["startUnix"]) if "endUnix" in m and "startUnix" in m else
            (m["end"]-m["start"])/1000 if "end" in m and "start" in m else None)
    saves=[s for x in (scores or []) for s in x.get("saves",[]) if s.get("correct")]
    calls=[a for s in steps for a in s.get("actions",s.get("calls",[]))]
    vals={k:total(steps,lambda s,k=k:metric(s,k)) for k in ["input","cached","output","reasoning","prefill","generation"]}
    inp,cache=vals["input"],vals["cached"]
    early = 0
    seen_read = False
    for step in steps:
        actions=step.get("actions",step.get("calls",[]))
        names=[c.get("name") for c in actions]
        if "chrono_checkpoint" in names: seen_read=False
        if "chrono_rewind" in names and not seen_read: early+=1
        if "read" in names: seen_read=True
    rows=data.get("rows") or []
    contexts=[r for r in rows if r.get("kind")=="context"]
    voluntary=sum(1 for i,step in enumerate(steps) if i<len(contexts) and contexts[i].get("active")
                  for c in step.get("actions",step.get("calls",[])) if c.get("name")=="chrono_commit")
    detail={"name":m.get("id") or m.get("spec",{}).get("name") or f.parent.name,
            "early_rewind_attempts":early,
            "approved_rewinds":max((r.get("rewinds",0) for r in rows),default=None),
            "blocked":max((r.get("blocked",0) for r in rows),default=None),
            "commits":sum(c.get("name")=="chrono_commit" for c in calls),
            "valid_open_commit":voluntary if contexts else None,
            "checkpoints":sum(c.get("name")=="chrono_checkpoint" for c in calls),
            "turn_grades":[bool(t.get("grade",{}).get("correct")) for t in (turns or [])],
            "error":m.get("error")}
    details.append(detail)
    process=read(f.parent/"process.json")
    runs.append(dict(name=m.get("id") or m.get("spec",{}).get("name") or f.parent.name,
        status=m.get("status",process.get("status","COMPLETED" if data.get("complete") else "PARTIAL")),
        grade=grade, seconds=secs, requests=len(steps), **vals,
        misses=inp-cache if inp is not None and cache is not None else None,
        lastSaveMs=max((s["timeMs"] for s in saves),default=None),
        compactions=sum(bool(s.get("compacted")) for s in steps),
        summaries=sum(bool(s.get("summaryRequest")) for s in steps),
        reads=sum((c.get("name")=="read") for c in calls),
        rewinds=sum((c.get("name")=="chrono_rewind") for c in calls),
        link=pathlink(f), source=str(files[0] if files else f)))
root.mkdir(parents=True,exist_ok=True)
(root/"summary.json").write_text(json.dumps(runs,ensure_ascii=False,indent=2))
(root/"behavior.json").write_text(json.dumps(details,ensure_ascii=False,indent=2))
def link(r): return f'[{r["name"]}]({r["link"]})'
table=["| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |",
       "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
for r in runs:
    table.append("| "+" | ".join([link(r),r["status"],r["grade"],fmt(r["seconds"]),str(r["requests"])]
                 +[fmt(r[k]) for k in ["input","cached","misses","output","reasoning"]])+" |")
cost=["| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |",
      "|---|---:|---:|---:|---:|---:|---:|"]
for r in runs:
    cost.append("| "+" | ".join([link(r),fmt(r["prefill"]),fmt(r["generation"]),
        fmt(r["lastSaveMs"]/1000 if r["lastSaveMs"] is not None else None),
        str(r["compactions"]),str(r["reads"]),str(r["rewinds"])])+" |")
extra=[]
if ch=="CR-05":
    lookup={r["name"]:r for r in runs}
    extra += ["### 자율 선택 비교","","| 과제 | N | A0 | A1 | G1 |","|---|---:|---:|---:|---:|"]
    for kind in ("extract","long","source","feature"):
        cells=[]
        for condition in ("N","A0","A1","G1"):
            name="corrected-feature-"+condition if kind=="feature" else "B-"+kind+"-"+condition
            row=lookup.get(name)
            cells.append((row["grade"]+" · "+row["status"]) if row else "미실행")
        extra.append("| "+ " | ".join([kind,*cells])+" |")
    extra += ["","feature는 쓰기 경계 수정 후 시행을 비교했다. 수정 전 실패도 전체 시행 표에 보존했다. 지침 전문은 [판단 지침](../../lab/research-guidance.js)에 있다."]
for f in sorted(root.rglob("integrity.json")):
    data=read(f)
    if isinstance(data,list):
        extra.append(f'- [상태 기계 검사]({pathlink(f)}) {sum(bool(x.get("pass")) for x in data)}/{len(data)} 통과')
for f in sorted(root.rglob("control-results.json")):
    data=read(f)
    extra += ["","### 결정적 통제 정책 재생","","| 조건 | 승인 Rewind |","|---|---:|"]
    for name, value in data.items():
        extra.append(f'| [{name}]({pathlink(f)}) | {value.get("cuts")} |')
cache=[]
for f in sorted((root/"cache").glob("*-*.json")) if (root/"cache").exists() else []:
    d=read(f)
    if "condition" not in d: continue
    u=(d.get("measured") or {}).get("response",{}).get("usage",{})
    cached=(u.get("prompt_tokens_details") or {}).get("cached_tokens")
    pref=u.get("prompt_eval_duration")
    cache.append(f'| [{d["target"]} {d["condition"]}]({pathlink(f)}) | {d.get("status")} | {fmt(d.get("prefixTokens"))} | {fmt(u.get("prompt_tokens"))} | {fmt(cached)} | {fmt(pref)} |')
if cache:
    extra += ["","### 고정 입력 캐시 재생","",
      "| 목표·조건 | 상태 | 준비/측정 토큰 공통 prefix | 입력 | 적중 | Prefill 초 |","|---|---|---:|---:|---:|---:|",*cache,
      "", "prefix는 준비 요청과 측정 요청의 토큰 ID를 직접 비교한 길이다. 고유 표식으로 시행을 구분했으나 서버 캐시 자체는 초기화하지 않았다."]
for f in sorted(root.rglob("results.json")):
    data=read(f)
    if isinstance(data,list) and data and "grade" in data[0]:
        extra += ["","### 고정 이력 재생", "", "| 과제 seed | 조건 | 정답 | 요청 | 초 |",
                  "|---:|---|---|---:|---:|"]
        for row in data:
            extra.append(f'| {row.get("seed","미기록")} | [{row.get("name",row.get("condition","재생"))}]({pathlink(f)}) | {row["grade"]["correct"]} | {len(row["steps"])} | {fmt(row["elapsedMs"]/1000)} |')
for f in sorted(root.rglob("blocked*.json")):
    d=read(f);extra.append(f'- [보류]({pathlink(f)}) {d.get("reason","원인 미기록")}')
for f in sorted(root.glob("*-not-run.json")):
    d=read(f);extra.append(f'- [미실행]({pathlink(f)}) {d.get("reason","원인 미기록")}')
behavior=[]
if details:
    behavior=["### 도구 행동", "", "| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |",
              "|---|---:|---:|---:|---:|---:|---:|"]
    for d in details:
        behavior.append("| "+" | ".join([d["name"],str(d["checkpoints"]),str(d["early_rewind_attempts"]),
                         str(d["approved_rewinds"]) if d["approved_rewinds"] is not None else "미측정",
                         str(d["blocked"]) if d["blocked"] is not None else "미측정",str(d["commits"]),
                         str(d["valid_open_commit"]) if d["valid_open_commit"] is not None else "미측정"])+" |")
    behavior += ["","조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다."]

def chapter_analysis():
    if ch=="CR-01":
        lines=[]
        valid=[r for r in runs if r["status"]=="COMPLETED" and r["grade"]=="6/6" and r["seconds"] is not None]
        if valid:
            best=min(valid,key=lambda r:r["seconds"])
            lines.append("6/6 완료 시행 중 관측된 최단 시간은 "+best["name"]+"의 "+fmt(best["seconds"])+"초다. 단일 순차 시행이므로 캐시와 순서의 영향을 분리할 수 없다.")
        lines.append("완료되지 않았거나 오답인 시행은 최단 시간 선정에서 제외했다. 실제 Compaction 횟수는 표시 요청 수만으로 확정할 수 없다.")
        return "\n".join("- "+x for x in lines)
    return {
      "CR-02": "H1은 고정 입력의 prefix와 서버 적중값을 함께 확인해야 한다. H2와 H4는 장문 B 조건의 정확도·시간·거부 시도를 통해 평가한다. H3은 정적 Mock 회귀 결과로 제한적으로 평가한다. 캐시 재생은 실제 서버 정책의 영향을 받는다.",
      "CR-03": "H1은 동일 M 재생의 A-R/A-N, H2/H3은 B-N/B-F/B-E, H4는 C 조건의 전체 비용과 무결성으로 평가한다. 고정 재생은 실제 OpenCode 전체 실행과 경로가 달라 결과를 분리한다.",
      "CR-04": "A-R/A-C는 인과 기록 노출의 비교다. A-N과 A-F는 구조와 길이도 달라진다. 순서 변경에서는 단계 번호와 과제 정체성이 완전히 분리되지 않을 수 있다. C 조건은 실제 거부 기록이 있을 때만 해석한다.",
      "CR-05": "G0/G1은 강제 조건, A0/A1은 자율 조건의 지침 효과다. N은 전체 구성 기준이다. E/K/B는 요청 중계에서 시스템 메시지에 추가했다. 호출 횟수와 실제 메모의 근거 품질은 구분한다.",
      "CR-06": "조회 검사와 Preflight는 서로 다른 비용을 만든다. 결정적 fixture의 승인 결과는 모델의 자연 발생률을 나타내지 않는다. B1/B2의 프롬프트 및 메시지 전달 차이를 함께 확인해야 한다. 반복 정책은 별도 control-fixture에 기록했다.",
      "CR-07": "A의 메모는 실제 M에서 문장만 추출한 재생이며 문장 선택이 의도한 지식 단위를 완전히 보장하지 않는다. B의 reasoning 필드가 없다면 2×2는 실행 불가다. C에서 메모 작성 비용과 전체 성공 여부를 함께 비교한다.",
      "CR-08": "원장 정정은 5·9턴에 적용한다. 강제 Rewind 조건은 자율 사용의 증거가 아니다. 요청에서 Compaction이 확인되지 않았다면 Compaction 내구성은 판단 유보다.",
      "CR-09": "분석·수정·기능·원문 의존 과제는 독립 채점했다. 수정 코드는 제한된 산술식 문법만 허용해 안전하게 검증했다. 실제 대규모 저장소와 테스트 실행을 포함한 개발 작업으로 일반화할 수 없다.",
      "CR-10": "선행 결과가 불충분하므로 R-final은 탐색적 후보로 고정했다. 짧은 holdout은 새 seed를 사용하지만 이전 과제 생성기와 일부 구조를 공유한다. 독립적인 실제 코드베이스 검증의 근거는 제한적이다."
    }.get(ch,"")
def evidence():
    lines=[]
    if ch=="CR-02":
        for n in (4000,32000,60000):
            keep=read(root/"cache"/f"{n}-KEEP.json")
            hide=read(root/"cache"/f"{n}-HIDE.json")
            if keep and hide:
                ku=(keep.get("measured") or {}).get("response",{}).get("usage",{})
                hu=(hide.get("measured") or {}).get("response",{}).get("usage",{})
                lines.append(f'- H1 · {n:,} 입력군의 토큰 prefix는 KEEP {fmt(keep.get("prefixTokens"))}, HIDE {fmt(hide.get("prefixTokens"))}다. Prefill은 각각 {fmt(ku.get("prompt_eval_duration"))}초와 {fmt(hu.get("prompt_eval_duration"))}초다.')
        lines.append("- H2/H4 · 장문 정확도와 거부 시도는 위 시행 표를 함께 봐야 한다. 단일 순차 시행으로 전체 효율의 일반적 개선은 판단 유보다.")
        lines.append("- H3 · 정적 정책의 Mock 검사는 CR-00 사전 점검 로그에 있다. 이 검사는 모델의 판단 품질을 측정하지 않는다.")
    elif ch in ("CR-03","CR-04","CR-07"):
        for f in sorted(root.rglob("source.json")):
            d=read(f)
            if not d.get("M") or not d.get("capture"): continue
            try:
                spec=read(Path(d["capture"]).parent/"spec.json")
                seed=spec["seed"]
                rate, multiplier=11+seed*17%71, 20+seed*13%67
                valid=all(str(v) in d["M"] for v in ["JOB-"+str(7000+seed),rate,multiplier,rate*multiplier])
                lines.append(f'- [고정 메모]({pathlink(f)}) · seed {seed}, 핵심값 일치 {valid}. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.')
            except (KeyError,TypeError):
                lines.append(f'- [고정 메모]({pathlink(f)}) · 독립값 확인 불가.')
        lines.append("- " + interpretation)
    elif ch=="CR-01":
        pass
    else:
        for r in runs:
            if r["status"]!="COMPLETED" or r["seconds"] is None:
                continue
            if r["grade"]!="미측정":
                lines.append(f'- {link(r)}의 정답은 {r["grade"]}, 전체 시간은 {fmt(r["seconds"])}초다.')
    return "\n".join(lines) or "조건별 수치와 로그를 함께 확인해야 하며 미실행 조건의 가설은 판단 유보다."
complete=[r for r in runs if r["status"]=="COMPLETED"]
known=[r for r in complete if r["seconds"] is not None]
bars=[]
if known:
    maximum=max(r["seconds"] for r in known) or 1
    for r in known:
        bars.append(f'- {r["name"]} {"▰"*max(1,round(20*r["seconds"]/maximum))} {fmt(r["seconds"])}초')
failed=[r for r in runs if r["status"]!="COMPLETED"]
text=f"""# {ch} · {title}

## 1. Executive Summary

확보한 시행 {len(runs)}개 중 실행 완료 {len(complete)}개다. 실행 완료는 정답을 뜻하지 않는다. {interpretation} 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py {ch}`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

{chr(10).join(table)}

{chr(10).join(extra)}

{chr(10).join(behavior)}

## 4. 컨텍스트와 비용의 변화

{chr(10).join(bars) or "완료된 wall time 미측정."}

{chr(10).join(cost)}

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

{chr(10).join("- "+link(r)+"의 상태는 "+r["status"]+"다. 같은 폴더의 실행 로그와 부분 결과를 확인한다." for r in failed) or "실행 상태가 실패로 기록된 manifest는 없다. 오답과 거부는 각 시행의 채점 및 호출 기록을 참조한다."}

## 6. 가설 평가

{chapter_analysis()}

{evidence()}

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

{interpretation} 계획한 핵심 조건은 {", ".join(required)}다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측]({pathlink(root/"summary.json")}) · [행동 집계]({pathlink(root/"behavior.json")})
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)
"""
report.parent.mkdir(parents=True,exist_ok=True)
report.write_text(text)
print(ch,len(runs),report)
