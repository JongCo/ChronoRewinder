"""Summarize CR-08 actual captured requests and independently graded turns."""
import json
from pathlib import Path

root = Path("docs/results/CR-08")
report = Path("docs/research/CR-08-report.md")
names = ["stable-baseline", "recovered-stable-baseline", "stable-receipt", "baseline",
         "recovered-baseline", "receipt", "note", "recovered-note",
         "boundary-C1", "boundary-C3", "boundary-C4", "forced-C1", "forced-C3", "forced-C4"]

def read(path, default=None):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return default

def jsonl(path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]

def fmt(n):
    return "N/A" if n is None else f"{n:,.1f}"

all_runs = {}
lines = ["## 장기 원장과 실제 요청 분석", "",
         "각 조건은 독립 세션이다. 입력 내 문자열 일치는 지식 사용의 증명이 아니다. "
         "오래된 값 사용은 답변의 delay가 이전 정정값과 일치하는 경우만 집계한다.", "",
         "| 조건 | 완료 턴 | 엄격 정답 | JSON 내용 정답² | 이전 값 사용 | 승인 Rewind | 요약 요청¹ | 누적 초 |",
         "|---|---:|---:|---:|---:|---:|---:|---:|"]
details = []
for name in names:
    folder = root / name
    data = read(folder / "manifest.json", {})
    if not data:
        lines.append(f"| {name} | N/A | N/A | N/A | N/A | N/A | N/A | N/A |")
        continue
    requests = {r["index"]: r["payload"] for r in jsonl(folder / "requests.jsonl")}
    steps = {s["index"]: s for s in data.get("steps", [])}
    turns = data.get("turns", [])
    rows = data.get("rows", [])
    rewinds = max((r.get("rewinds", 0) for r in rows), default=0) if rows else None
    elapsed = (data["end"] - data["start"]) / 1000 if "end" in data else None
    expected = read(folder / "grading.json", {}).get("turns", [])
    stale = 0
    semantic = 0
    turn_rows = []
    for i, turn in enumerate(turns):
        a, b = turn.get("startRequest"), turn.get("endRequest")
        if a is None or b is None:
            continue
        indexes = list(range(a, b))
        selected = [(j, requests[j], steps.get(j, {})) for j in indexes if j in requests]
        summaries = sum(not payload.get("tools") for _, payload, _ in selected)
        regular = [(j, p, s) for j, p, s in selected if p.get("tools")]
        last = regular[-1][2] if regular else {}
        usage = last.get("usage") or {}
        answer = (turn.get("grade") or {}).get("answer") or {}
        if isinstance(answer, str):
            import re
            match = re.search(r'\{\s*"id"\s*:\s*"[^"]+"\s*,\s*"delay"\s*:\s*\d+\s*\}', answer)
            if match:
                try: answer = json.loads(match.group())
                except ValueError: pass
        content_correct = isinstance(answer, dict) and i < len(expected) and all(
            answer.get(k) == v for k, v in expected[i].items())
        semantic += int(content_correct)
        old = False
        if isinstance(answer, dict) and i < len(expected):
            old = answer.get("delay") != expected[i].get("delay") and any(
                answer.get("delay") == e.get("delay") for e in expected[:i])
        stale += int(old)
        serialized = json.dumps(regular[-1][1].get("messages", []), ensure_ascii=False) if regular else ""
        turn_rows.append({"turn": i + 1, "correct": turn.get("grade", {}).get("correct"),
            "contentCorrect": content_correct,
            "oldValue": old, "seconds": turn["elapsedMs"] / 1000, "requests": len(selected),
            "summaryRequests": summaries, "lastInputTokens": usage.get("prompt_tokens"),
            "lastCachedTokens": (usage.get("prompt_tokens_details") or {}).get("cached_tokens"),
            "noteHeaderOccurrences": serialized.count("[Chrono Rewinder | historical agent knowledge")})
    summaries = sum(not p.get("tools") for p in requests.values())
    correct = sum(bool(t.get("grade", {}).get("correct")) for t in turns)
    all_runs[name] = {"status": data.get("status"), "correct": correct, "contentCorrect": semantic, "turns": turn_rows,
        "staleAnswers": stale, "approvedRewinds": rewinds, "summaryRequests": summaries,
        "elapsedSeconds": elapsed}
    lines.append(f"| [{name}](../results/CR-08/{name}/manifest.json) | {len(turns)} | {correct}/{len(turns)} | {semantic}/{len(turns)} | "
                 f"{stale} | {rewinds if rewinds is not None else 'N/A'} | {summaries} | {fmt(elapsed)} |")
    details += ["", f"### {name}", "",
                "| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |",
                "|---:|---|---|---:|---:|---:|---:|---:|---:|"]
    for r in turn_rows:
        details.append(f"| {r['turn']} | {'O' if r['correct'] else 'X'} | {'O' if r['oldValue'] else 'X'} | "
            f"{fmt(r['seconds'])} | {r['requests']} | {r['summaryRequests']} | "
            f"{r['lastInputTokens'] if r['lastInputTokens'] is not None else 'N/A'} | "
            f"{r['lastCachedTokens'] if r['lastCachedTokens'] is not None else 'N/A'} | {r['noteHeaderOccurrences']} |")
    details += ["", "턴별 시간  " + " ".join("▇" * min(12, max(1, round(r["seconds"] / 10)))
                 + f" {r['seconds']:.0f}s" for r in turn_rows)]
lines += ["", "¹ 도구 정의가 없는 요청 수를 요약 요청의 대리 지표로 사용했다. "
          "요청 본문과 응답에서 확인해야 하며 다른 도구 없는 요청도 포함될 수 있다.",
          "² 엄격 채점 실패 중 정해진 형태의 JSON 객체를 답변 안에서 찾은 경우를 별도 집계했다. 공식 엄격 점수를 대체하지 않는다.",
          "", "경계 검사 C1~C6의 모의 훅 스냅샷은 "
          "[boundaries.json](../results/CR-08/boundaries/boundaries.json)에 있다. "
          "실제 모델 경계 실행은 boundary 조건의 요청 기록으로 별도 판단한다.",
          *details, "", "원시 지표 [ledger-metrics.json](../results/CR-08/ledger-metrics.json)."]
(root / "ledger-metrics.json").write_text(json.dumps(all_runs, ensure_ascii=False, indent=2))
if report.exists():
    base = report.read_text().split("\n## 장기 원장과 실제 요청 분석")[0].rstrip()
    report.write_text(base + "\n\n" + "\n".join(lines) + "\n")
