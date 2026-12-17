# 프로덕션 준비 보고서 (2026-12-17)

CR-00~CR-10 연구 결과를 검증해 프로덕션 기본값으로 반영한 작업 보고서다. 보고서 결론은 구현과 관측 결과에 대조해 검증했고, 입증되지 않은 이득은 이득이라고 쓰지 않는다. 원문 연구 보고서(`docs/research/`), 원시 결과(`docs/results/`), 실험 코드(`lab/research-*`)는 그대로 보존했다.

## 변경 사항

1. **기본값을 Rfinal(CR-10)로 전환**: `docs/results/CR-10/config.json`의 최종 조건을 제품 기본값으로 채택했다.
2. **정적 도구 정의(CR-02)**: 제어 도구 정의는 setup에서 한 번 등록하고 요청 사이에도 순서·내용이 그대로다. 상한과 자격 요건은 도구 호출 실행 시점에 `command()`가 검사하고 거절 사유를 돌려준다. 두 번의 안전 차단이 쌓이면 Commit을 제외한 호출이 거절되고 새 prompt에서 회복한다. 상태 저장 실패는 실행 시점 거절("Chrono refused: state unavailable. Continue normally.")로 강등되며 크래시나 미기록 Rewind가 없다.
3. **systemGuidance(기본 켜짐)**: 연구용 judgmentGuidance의 제품 형태를 system 프롬프트 끝에 하나의 텍스트 파트로 덧붙인다. 끝에 추가하므로 캐시된 prefix는 변하지 않는다. 판단 기준(Evidence·Knowledge·Benefit), Commit 시점, 체크리스트 출력 강요 없는 지침을 담는다.
4. **확장 진단(opt-in)**: 투영 행에 절단(번호·시작/끝 메시지 ID·지식), 제거된 메시지의 역할·파트(도구 호출 인수, 도구 결과 값 포함), 중복 안내 개수, 전후 메시지 수를 추가했다. 제어 호출 행(action·거절 여부·영수증)과 `*.events.jsonl` 부수 파일(서버 이벤트 12종, 토큰·캐시·비용·reasoning 전문은 서버 보고값 그대로)을 남긴다.
5. **테스트·fixture 갱신**: 단위 테스트의 동적 제거 검증을 실행 시점/정적 검증으로 다시 쓰고(requireRead 기본값 검사 포함), systemGuidance와 guardRepeat 기본값 검증을 추가했다. mock 통합의 migration·preflight 시나리오는 정적 정의 존재를 모든 요청에서 검사한다.

## 유지한 항목

- 세 가지 설계 원칙: Knowledge Density over Compression, Preserve Knowledge Not Deliberation, Erase History Not Causality.
- 무결성 보장: 원본 세션 불변, 읽기 전용 Rewind, 외부 상태(파일·Git·프로세스) 미변경, 도구 호출·결과 대응, 세션 격리, 투영 멱등성, 승인 범위 삭제 제한, 실패 시 원본 보존.
- `delivery: "note"` 기본, `receipt`는 비교용 선택지로 유지. 미래 메시지는 실제로 완료된 조사만 반영하며 하지 않은 행동을 지어내지 않는다.
- `review`(도구 설명 질문 덧붙임)와 `preflight`(두 단계 Rewind) 메커니즘은 옵션으로 유지하되 기본 꺼짐.
- 자율 사용률 끌어올리기는 목표가 아님(CR-05/09/10에서 자율 조건은 checkpoint/rewind를 호출한 적 없음). CR-08은 관측된 문제가 없어 수정 불필요.
- 이득 미입증 입장 유지: 문서에 OpenCode 96K 기본 권장 그대로 두고 플러그인은 opt-in 도구로 소개한다. CR-00~CR-10 재실행과 장문 벤치마크는 하지 않았다(검증 범위 결정).

## 기본값

| 옵션 | 기본값 | 근거 |
|---|---|---|
| budget / perTurn | 무제한 | 실사용 정책 개정. 성공한 Rewind가 여러 번 나온 것 자체를 비정상으로 보지 않는다. 양수 정수는 호환 옵션으로 유지 |
| delivery | note | Rfinal |
| guardRepeat | true | 진행 없는 동일 근거 반복 차단, 새 증거가 있는 재조회는 다음 단계 허용 |
| requireRead | true | 조회 전 추론형 Rewind 거절 (xhigh 관측 기반). read·grep·glob 모두 인정 |
| systemGuidance | true | 판단 지침 자동 주입, prefix 끝 삽입으로 캐시 안정 |
| preflight / review | false | 추가 요청 비용; 필요 시 opt-in |
| diagnostics | 미사용 | opt-in, 로컬 전용 |

모든 값은 옵션 재지정으로 언제든 이전 값으로 되돌리거나 비교할 수 있다.

## 고친 문제

1. 요청별 도구 정의 제거가 캐시 prefix를 흔드는 문제 → 정적 정의 + 실행 시점 집행으로 교체 (CR-02).
2. 상태 저장 실패 시 execute가 오류로 터뜨리던 문제 → 거절 문구로 강등하고 컨텍스트 훅은 원문 유지.
3. 진단 `removed` 매핑이 도구 호출 파트의 이름·인수를 빠뜨리던 문제(`{type, text:null}`) → 호출 이름과 인수를 기록하도록 수정.
4. 제어 호출 행(`kind` 없음)이 투영 통계 소비자를 오염시키던 문제 → `lab/host.js`가 `kind ∈ {context, compaction}` 행만 읽도록 필터.
5. 테스트 fixture가 구 기본값(guardRepeat/requireRead off)과 동적 제거 동작을 가정하던 문제 → 프로덕션 기본값과 정적 동작 검증으로 갱신.

## 테스트 결과

- 단위 테스트: `npm test` — 30/30 통과 (baseline 28 → 30: 동적 제거 검증을 실행 시점/정적 검증으로 1개 재작성하고 requireRead 기본값 검증을 흡수, systemGuidance와 guardRepeat 기본값 검사 2개 추가, 상태 저장 실패 테스트의 정적 정의 검증으로 1개 갱신).
- 통합 테스트: `npm run test:integration` — 실제 OpenCode CLI + 로컬 mock provider, 7개 시나리오 전체 통과 (rewind/restart, compaction, 다중 rewind+commit, receipt+native recent text, 중복 안내(기본값), migration(정적 정의), preflight 거절/승인).
- 정적 정의 불변식: migration 시나리오에서 모든 요청의 도구 목록에 `chrono_rewind` 존재 확인, preflight 시나리오에서 `chrono_send`·`chrono_rewind` 스키마 전 요청 존재 확인.
- CR-00~CR-10 벤치마크 재실행은 범위상 하지 않았다.

## 진단 활성화 방법

플러그인 옵션에 절대 경로를 지정한다. 상위 폴더가 미리 존재해야 하며, 파일은 0o600으로 로컬에만 쓴다.

```json
{ "plugins": [{ "package": "…/ChronoRewinder4Qwen4", "options": { "diagnostics": "/path/to/chrono.jsonl" } }] }
```

주 파일에 투영 행과 제어 호출 행이 함께 남고, 같은 이름의 `*.events.jsonl`에 서버 이벤트가 남는다. 기록은 모델 입력·도구 정의·세션 상태를 바꾸지 않으며, 인증 헤더를 기록하지 않고 외부로 전송하지 않는다. 이벤트 스트림(`ctx.event.subscribe`)을 쓸 수 없으면 경고 후 비활성이다.

## 분석 방법

JSONL 행은 세션 ID·메시지 ID·도구 ID로 조인한다.

- **시간과 인과 사슬**: Rewind 이전 reasoning(부수 파일 `session.reasoning.ended`의 assistantMessageID) → 보존된 지식(투영 행 `cuts`의 start/endMessageID·knowledge) → Rewind 이후 reasoning(이후 메시지의 `session.reasoning.ended`)을 메시지 ID로 연결한다. `removed` 행에 제거된 원문의 도구 인수·결과 값이 남아 무엇이 사라졌는지 대조한다.
- **집계 비교**: 투영 행의 전후 `bytes`/`estimatedTokens`, `messageCount`, `projectionMs`, `duplicates` 개수로 절감·중단 처리량을 본다. 부수 파일의 step별 토큰·캐시 읽기/쓰기·비용은 서버 보고값 그대로다.
- **거절 분석**: 제어 호출 행의 `refused`·영수증 문구로 거절 사유(조회 없음, 상한, 안전 차단, 사전 검사 미승인 등)를 집계한다.
- 자동 채점이나 LLM 기반 평가는 없다. jq 등으로 행을 골라 수동 분석한다.

## 남은 한계

- **이득 미입증**: 시간 단축·KV 절감·정답률 향상이 입증되지 않았다. 기본 설정(96K 창, 백그라운드 요약 off)을 권장하는 기존 결론을 유지한다.
- KV 전용 메모리는 미측정(CR-00). 캐시 적중은 서버 보고 값으로만 관측한다.
- `guardRepeat`는 직전 단계의 read 결과만 추적하며 요약 recent-context로 직렬화된 재조회는 추적하지 않는다. 도구 반환 텍스트 밖의 변경은 판별하지 못한다.
- 정적 정의는 스키마로 모델 임의 출력을 완전히 제한하지 않는다. 숨은 도구 호출, 일반 응답에 미리 메모를 쓰기, 오래 추론은 가능하다.
- Compaction 복원은 OpenCode 2.5.1 텍스트 형식에 의존한다. 백그라운드 선요약, 세션 fork·revert, 다른 메시지 편집 플러그인 동시 사용에는 같은 보장이 없다.
- macOS 실행 미검증, 동일 세션의 다중 서버 동시 쓰기 미지원.
- 진단은 GUI·대시보드 없이 로컬 JSONL뿐이며, 장기 실행 시 부수 파일 크기가 커질 수 있다.

## 실사용 정책 개정 (2026-12-17, 2차)

사용자 실사용 정책(10개 항목)을 반영한 개정이다. 연구 코드(`lab/research-*`), 연구 보고서(`docs/research/`), 원시 결과(`docs/results/`, CR-00~CR-10)는 보존했다.

### 변경 사항 (변경 전 → 변경 후)

1. **무제한 기본값**: `budget: 6, perTurn: 3` → 기본 무제한(`null`/`'unlimited'` 허용). 성공한 Rewind가 여러 번은 비정상이 아니며, 상한은 명시적으로 지정한 경우에만 실행 시점 검사로 유지. Checkpoint 영수증의 "Remaining rewinds"는 상한을 지정했을 때만 표시.
2. **Evidence Fingerprint 반복 가드**: 공백·대소문자 정규화 비교 + 직전 목적 해시 일치 → 구간 단위 순서 무관 지문(도구 이름 + 정규화된 인수 + 결과 해시를 정렬 후 digest)을 직전 성공 구간과만 비교. 동일 재획득은 새 근거가 아니고, 결과가 실제로 다르면 새 근거, 문장만 다시 쓴 미래 메시지는 새 근거가 아님. 차단 시 `lastRepeat`에 직전 절단 번호와 근거 지문을 남기고 지점을 닫음. `guardRepeat`(재삽입 억제)는 별개 장치로 유지.
3. **지침 텍스트 교체**: 판단 기준(Evidence·Knowledge·Benefit 표) + 고정 문구 틀 → 실사용 정책 4절(판단 지침)과 3절(과거 메시지 작성 기준)을 영어 원문 그대로 + Evidence/Knowledge/Benefit 한 문장. 고정 항목 템플릿, 강제 가설 열거, 사전 메모 검토 추론, 고정 토큰 수, 정량적 이득 계산 금지.
4. **읽기 전용 범위 확장**: `requireRead`에서 read만 인정 → read·grep·glob 모두 인정. 실패 호출, 빈 결과, 제어 도구, 단순 상태 질의, 부수 효과 도구는 근거로 인정하지 않음.
5. **자격·무결성 거절 분리**: "두 번의 안전 차단 → 턴 전체 잠금" → 폐지. 자격 미달(근거 없음, 활성 지점 없음, 동일 근거 재 Rewind, 선택 상한 도달)은 해당 호출만 거절하고 Checkpoint를 열어 재시도 가능. 무결성 위반(상태 실패, 세션 불일치, 호출·결과 불일치, 읽기 전용 경계, 승인 범위 상실)은 승인 없이 거절하고 원본 보존, fail-open. 거절 부류를 `category: eligibility/integrity`로 기록.
6. **진단 확장**: 절단별 Evidence Fingerprint(`cuts[].evidence`), 직전 반복 차단(`lastRepeat`/`lastEvidence`), 제어 행의 `category`·`repeatRefusal`, 상한 미지정 시 `remaining: null` 추가. 추가 모델 요청이나 모델 입력 변경은 없음.
7. **정적 정의 유지**: 도구 정의·순서는 모든 상태에서 불변(회귀 8번으로 검증).
8. **회귀 시나리오 8개 추가**: 무제한 12회 성공, 동일 근거+재구성 메시지 거절, 순서 바꾼 동일 호출=동일 근거, 실제 다른 결과=새 근거, grep/glob 근거 인정·실패/빈 결과 불인정, 조기 거절 회복 가능성, 무결성 fail-open·자격 회복, 정적 정의 불변.

### 테스트 결과

- 단위 테스트: `npm test` — 38/38 통과(기존 30 + 회귀 시나리오 8).
- 통합 테스트: `npm run test:integration` — 7개 시나리오 전체 통과(rewind/restart, compaction, 다중 rewind+commit, receipt, 중복 안내, migration 정적 정의, preflight).
- 실모델 확인(Swift-Qwen4-35B-A3B-oQ3e-mtp, oMLX): 단일 CLI 세션에서 checkpoint → read 조사 → rewind 성공(cut=1) → 동일 근거 재rewind는 자격 거절(`repeated evidence`, 지점 유지) → 새 checkpoint와 read 후 두 번째 rewind 성공(cut=2, 다른 지문) → 후속 조회(grep 포함) → 진단에 `remaining: null`, `lastRepeat` 초기화, 절단별 지문 기록 확인. 거절 후 모델은 정상 진행했고 원본 기록은 보존됐다.

### 설치·설정 방법

플러그인 옵션에 budget/perTurn을 넣지 않으면 무제한이다. 호환을 위해 양수 정수, `null`, `'unlimited'`를 모두 받는다.

```json
{ "plugins": [{ "package": "…/ChronoRewinder4Qwen4", "options": { "delivery": "note" } }] }
```

진단은 `"diagnostics": "/절대/경로/chrono.jsonl"`로 opt-in한다.

### 남은 한계

- Evidence Fingerprint는 직전 성공 구간과만 비교한다. 두 번 전 구간과의 중복은 차단하지 않는다.
- 지문은 도구 이름·인수·결과 해시에 기반한다. 도구가 동일한 텍스트로 다른 내부 상태를 반환하는 변형은 구분하지 못한다.
- guardRepeat은 Rewind 직후 첫 read 단계만 추적한다. 요약 recent-context로 직렬화된 재조회는 추적하지 않는다.
- 무제한 기본값은 반복 조사를 구조적으로 막지 않는다. 반복 근거 재rewind만 정산 시 차단한다.
- 실모델 확인은 단일 세션·단일 조건 1회 관측이다. 통계적 주장 없음.