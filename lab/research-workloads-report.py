"""Add CR-09 artifact and workload comparisons without changing recorded results."""
import difflib
import json
from pathlib import Path

root=Path("docs/results/CR-09")
report=Path("docs/research/CR-09-report.md")
lines=["## 작업 유형별 실제 산출물 분석","",
       "한 조건당 한 번 실행했다. Bsmall은 CR-01에서 선정한 한도다. 짧은 과제에서 한도가 작동하지 않으면 B96과 차이가 거의 없다.",
       "", "| 과제 | 조건 | 정답 | 초 | 승인 | 조회 | 공개 테스트 |",
       "|---|---|---:|---:|---:|---:|---|"]
metrics={}
for kind in ("analysis","fix","feature","source"):
    for condition in ("B96","Bsmall","Rauto"):
        name=kind+"-"+condition
        folder=root/name
        file=folder/"manifest.json"
        if not file.exists():
            lines.append(f"| {kind} | {condition} | 미실행 | N/A | N/A | N/A | N/A |")
            continue
        d=json.loads(file.read_text())
        steps=d.get("steps",[])
        calls=[c["name"] for s in steps for c in s.get("calls",[])]
        turns=d.get("turns",[])
        rows=d.get("rows",[])
        cuts=max((r.get("rewinds",0) for r in rows),default=0) if rows else None
        seconds=(d["end"]-d["start"])/1000 if "end" in d else None
        artifact=json.loads((folder/"artifact.json").read_text()) if (folder/"artifact.json").exists() else None
        test=(artifact or {}).get("publicTests",{})
        test_result=("PASS" if test.get("exitCode")==0 else "FAIL" if "exitCode" in test else "N/A")
        correct=sum(t.get("grade",{}).get("correct",False) for t in turns)
        metrics[name]={"status":d.get("status"),"correct":correct,"turns":len(turns),"seconds":seconds,
            "approved":cuts,"reads":calls.count("read"),"testsCalled":calls.count("run_checks"),
            "publicTests":test_result,"requests":len(steps)}
        lines.append(f"| {kind} | [{condition}](../results/CR-09/{name}/manifest.json) | {correct}/{len(turns)} | "
                     f"{seconds:.1f} | {cuts if cuts is not None else 'N/A'} | {calls.count('read')} | {test_result} |")
        if artifact:
            fixture=json.loads((folder/"fixture.json").read_text())
            before=fixture["files"]["solution.js"]
            after=artifact.get("source",before)
            diff="".join(difflib.unified_diff(before.splitlines(keepends=True),after.splitlines(keepends=True),
                                             fromfile="a/solution.js",tofile="b/solution.js"))
            (folder/"solution.diff").write_text(diff)
(root/"workload-metrics.json").write_text(json.dumps(metrics,ensure_ascii=False,indent=2))
lines += ["", "공개 테스트는 고정된 Node 테스트다. 제한된 산술식과 import 문법을 통과한 산출물만 실행했다. "
          "추가 채점은 여러 계수와 입력값을 검사한다. 각 수정 diff는 해당 폴더의 solution.diff에 있다.",
          "", "분석 과제는 작은 서비스 모듈의 호출 관계와 오류 경로를 묻는다. 수정·기능·원문 의존 과제는 "
          "독립적인 소형 저장소에서 solution.js를 수정한다. 실제 대규모 저장소, 일반 셸 및 임의 테스트 실행을 대표하지 않는다.",
          "", "### 적용 범위", "",
          "| 상황 | 관측에 근거한 판단 |",
          "|---|---|",
          "| 짧은 분석·수정 | 승인된 Rewind가 없다면 시간 차이를 Rewind 효과로 해석할 수 없다. |",
          "| 읽기 전용 장기 탐색 | CR-07의 장문 결과는 조건에 따라 이득과 큰 비용을 모두 보였다. |",
          "| 원문 의존 수정 | 변경 후 원문 재조회는 정상 동작이다. 고정 과제 한 건으로 일반 정책을 결정할 수 없다. |",
          "", "[작업별 계측](../results/CR-09/workload-metrics.json) · "
          "[Mock 공개 테스트 도구 검증](../results/CR-09-code-mock.log)"]
base=report.read_text().split("\n## 작업 유형별 실제 산출물 분석")[0].rstrip()
report.write_text(base+"\n\n"+"\n".join(lines)+"\n")
