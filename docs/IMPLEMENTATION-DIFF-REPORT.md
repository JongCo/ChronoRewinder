# 구현 차이 보고서 — 실사용 정책 개정

- 비교 기준: `git log`로 확인한 바로 이전 커밋 **c46238c**("Production defaults (Rfinal)") → 현재 커밋 **58c2399**("Real-usage policy revision").
- 근거: `git diff c46238c 58c2399` 전체, 커밋 트리의 소스 코드 검사, 커밋 상태에서 재실행한 단위·통합 테스트. 추측이 아닌 확인된 사실만 기재하고, 불확실 항목은 F 절에 분리했다.
- 이번 문서 작성 작업 자체에서는 소스·설정·테스트·기존 문서를 수정하지 않았다. 변경된 파일은 이 보고서 한 건이다.

## A. 변경 요약

### 무엇을 변경했나

실사용 정책(10개 항목)을 플러그인 동작에 반영한 커밋이다. 핵심은 네 가지 방향이다.

1. Rewind 상한(budget/perTurn)의 기본값을 **무제한**으로 바꾸고, 상한 도달을 `cancel`(파괴적)이 아닌 `refuse`(비파괴적)로 처리했다.
2. 반복 차단을 도구 호출 나열 순서에 영향받는 해시 비교에서 **순서 무관 Evidence Fingerprint**(직전 성공 구간과만 비교)로 대체했다.
3. 거절을 **자격 미달(eligibility)**과 **무결성 위반(integrity)** 두 부류로 분리했다. 자격 미달은 해당 호출만 거절하고 Checkpoint를 열어 재시도를 허용하며, "안전 차단 2회 → 턴 전체 잠금" 장치는 제거했다.
4. system 지침 텍스트를 실사용 정책 3·4절 영어 원문 + Evidence/Knowledge/Benefit 한 문장으로 교체하고, 진단 로그에 거절 부류·반복 차단·절단별 지문 필드를 추가했다.

### 변경 목적

장기 세션에서 정상적인 다중 Rewind 사용이 인위적 상한·턴 잠금·정규화된 메시지 비교에 의해 막히지 않도록 하고, "사실은 같은 근거를 다시 확보한 rewind"만 정확히 차단하기 위해서였다. 거절이 복구 불가능한 상태 destruction으로 번지지 않게 하는 것도 목적이다.

### 전체 변경 파일 목록 (git diff --name-only 확인 결과 정확히 6개)

| 파일 | 구분 | 성격 |
|---|---|---|
| `src/timeline.js` | ± | 정책 엔진: fingerprint, refuse/cancel 분리, categoryOf, inspect 수정 |
| `index.js` | ± | 플러그인: 지침 텍스트, limit() 기본값, 진단 필드 |
| `test/timeline.test.js` | + | 회귀 시나리오 8개 추가, 기존 테스트 3건 정비 |
| `README.md` | ± | 옵션 표·거절 분류·지침 인용 갱신 (58c2399에서 변경, 이번 작업에서는 미수정) |
| `docs/DESIGN.md` | ± | 정책 항목 6·requireRead·진단 문단 갱신 (동일) |
| `docs/PRODUCTION-REPORT.md` | + | 실사용 정책 개정 절 추가 (동일) |

변경되지 않음(확인): `lab/research-*.js`, `lab/mock.js`, `lab/host.js`, `docs/research/`, `docs/results/`, `src/metrics.js`, `src/diagnostics.js` — diff 파일 목록에 없음.

## B. 기능별 변경 내역

**1. Rewind 횟수 제한 기본값 (budget / perTurn)**

- Before (-): 기본 `budget: 6`, `perTurn: 3` (`index.js` setup의 `limit(budget, 6)` / `limit(perTurn, 3)`). 상한 도달 시 `command()`에서 `cancel` — 열린 Checkpoint가 함께 삭제되고 `streaks`가 올라감.
- After (+): 기본 무제한. `index.js`의 `limit(value)`(61행)가 `undefined`/`null`/`'unlimited'`를 `null`로 변환, 양수 정수는 종전처럼 실행 시점 검사, 0은 계속 허용(전체 차단). `src/timeline.js`의 `command()`(47행)에서 상한 게이트가 `options.budget != null && ...` 조건부로만 동작하고 `refuse`로 거절 — Checkpoint는 열린 채 유지.
- 변경 이유: 성공한 Rewind가 여러 번 나온 것 자체를 비정상으로 보지 않는 정책. 상한은 호환 옵션으로 유지.
- 파일·함수: `index.js` `limit()`, setup `options` 구성(81행); `src/timeline.js` `command()`.

**2. 턴 전체 잠금(strike) 제거**

- Before (-): `initial()`에 `strikes: 0` 필드, `cancel()`이 `state.strikes++`, `command()` 첫 검사가 `state.strikes >= 2`이면 `cancel('turn safety limit reached')`, prompt hook에서 `s.strikes = 0` 리셋.
- After (+): 위 네 곳 모두 제거. `streak`(턴당 성공 횟수, perTurn 용)는 유지되며 prompt hook 리셋도 그대로.
- 변경 이유: 거절이 턴 단위 잠금으로 확대되지 않게 하는 것이 정책 요구.
- 파일·함수: `src/timeline.js` `initial()`(3행), `cancel()`(33행), `command()`; `index.js` prompt hook.

**3. 자격·무결성 거절 분리**

- Before (-): 모든 거절이 `cancel()` 하나(활성 삭제 + blocked·strikes 증가). 부류 구분 없음.
- After (+): `refuse()`(42행) 신설 — `blocked++`만 하고 `active`/`pending`을 건드리지 않음. `integrity` Set과 `categoryOf()`(27행) 신설 — 거절 문구에서 부류를 판정(`'state unavailable'`은 Special-case, 나머지 Set members는 integrity, 그 외 `Chrono refused:`는 eligibility). 무결성 사유 문구('unsafe or lost boundary', 'preflight setting changed', 'preflight not approved', 'invalid preflight', 'concurrent controls', 'evidence changed since preflight')는 종전대로 `cancel`.
- 변경 이유: 자격 미달 거절은 재시도 가능해야 하고(지시 충족 후 동일 Checkpoint로 재호출), 무결성 위반은 원본 보존 + fail-open이 필요.
- 파일·함수: `src/timeline.js` `refuse()`, `cancel()`, `categoryOf()`, `integrity`; `index.js` 제어 행 진단(152–153행).

**4. Evidence Fingerprint 반복 가드**

- Before (-): `inspect()`가 `[tool name, raw input, result object]` 나열을 호출 순서 그대로 `digest(JSON.stringify(evidence))` — 순서 변경·인수 키 순서에 민감. `settle()` 비교 조건이 `prev.evidence === range.evidence && normalize(purpose) === normalize(prev.purpose)` — 목적 문장까지 같아야 차단, 문구만 바꾸면 통과.
- After (+): `stable()`(키 정렬 재귀) + `fingerprint(name, input, result)` 신설. 호출별 지문을 만든 뒤 `[...evidence].sort().join('\n')`의 digest — 순서 무관. `settle()`은 근거 지문만 비교(purpose 비교 제거), 차단 시 `state.lastRepeat = { previous, evidence }` 기록 후 `cancel('repeated evidence since the previous rewind')`.
- 변경 이유: 동일 조회 재획득(다른 순서 포함)은 새 근거가 아니고, 문장만 다시 쓴 미래 메시지는 새 근거가 아니어야 하며, 결과가 실제로 다르면 통과해야 함.
- 파일·함수: `src/timeline.js` `stable()`, `fingerprint()`, `inspect()`, `settle()`.

**5. 'repeated knowledge' 메시지 비교 제거**

- Before (-): `command()`에 `state.cuts.some((c) => normalize(c.message) === normalize(value))` 검사 → `cancel('repeated knowledge')`. 정규화된(공백·대소문자) 메시지 문자열 대소 비교.
- After (+): 완전 제거. 문자열 기반 메시지 중복 검사 없음 — 반복 판단은 근거 지문으로 일원화(`settle()`).
- 변경 이유: 문장 정규화 비교는 문구를 바꾸면 우회되고 다른 사실에 우연히 같은 문장을 쓰면 오탐. 근거 해시로 대체.
- 파일·함수: `src/timeline.js` `command()`. 잔존: `normalize()` 상수(5행)는 정의만 남아 미사용 — 확인된 dead code.

**6. 읽기 전용 근거 범위와 정산 회복 가능성**

- 확인된 사실: `reads = new Set(['read', 'grep', 'glob'])`와 Checkpoint 영수증 문구('Use read, grep or glob')는 **base 커밋에도 이미 존재**(diff에서 컨텍스트 행으로 표시 — 미변경). 이번 커밋에서 grep/glob 인정이 새로 추가된 것은 아님. (단, `docs/PRODUCTION-REPORT.md` 개정 절 4번은 이 항목을 "read만 인정 → 모두 인정"으로 서술했는데, diff로는 base에 이미 인정됨이 확인된다. 이번 작업에서는 해당 문서를 수정하지 말라는 지시로 미수정.)
- Before (-): 정산 시 조회 미충족 → `cancel('missing lookup result')`로 Checkpoint 삭제. 거절된 조기 rewind 호출이 원본에 남으면 다음 투영에서 `inspect()`가 non-read 호출을 barrier로 보고 `cancel('unsafe or lost boundary')` — 지점이 이중 파괴되어 복구 불가.
- After (+): 정산 시 조회 미충족 → `delete state.pending; state.blocked++`만(inline, `active` 유지 — 지점 열림, 재시도 가능). `inspect()`에 skip 규칙 신설: 단일 `chrono_*` 제어 스텝 whose 결과 text가 marker로 시작하지 않으면 barrier도 근거도 아님 → 거절 호출이 지점을 파괴하지 않음.
- 변경 이유: 조기 거절의 회복 가능성(회귀 6)과 "거부한 호출 자체는 경계·근거로 취급하지 않음" 정책.
- 파일·함수: `src/timeline.js` `settle()`(211행), `inspect()`(161행).

**7. system 지침 텍스트**

- Before (-): 연구용 judgmentGuidance의 제품 형태 — Evidence/Knowledge/Benefit 3개 bullet, "Rewind only when all three considerations support it", "Do not output a separate checklist" 등 고정 틀.
- After (+): `index.js` `guidance` 상수(12행)를 실사용 정책 4절(판단 지침)과 3절(과거 메시지 작성 기준) 영어 원문 그대로 + "Weigh evidence, knowledge and benefit when deciding; no quantitative calculation or separate checklist is required." 한 문장으로 교체. 삽입 방식(system 프롬프트 끝 단일 텍스트 파트, 캐시 prefix 불변)과 `reviewQuestions`(review:true일 때 도구 설명에 덧붙임)는 미변경.
- 변경 이유: 고정 항목 템플릿·강제 가설 열거·정량 계산 요구를 없애고 정책 원문을 그대로 반영.
- 파일·함수: `index.js` `guidance` 상수.

**8. 정적 도구 정의**

- Before/After: **동작 변경 없음**(확인). `tools` 상수·setup 등록·요청 사이 불변식은 base에서 이미 성립. 이번 커밋의 변경은 테스트 정비뿐 — 기존 정적 정의 테스트의 턴 잠금 단언을 'no confirmed read-only checkpoint' 단언으로 교체하고, 회귀 8이 모든 제어 상태(거절 포함)에서 정의·순서 불변을 명시 검증.
- 파일·함수: `test/timeline.test.js` 기존 테스트 1건 수정, 회귀 8 신규.

**9. 진단 로그 필드**

- Before (-): 투영 행에 `strikes`; `remaining`은 항상 숫자(`budget - cuts`); 절단별 지문 없음.
- After (+): `category`(eligibility/integrity/null), `repeatRefusal`을 제어 행에 추가(152–153행). 투영 행에 `lastRepeat`, `lastEvidence`, `cuts[].evidence` 추가(194–195, 202행), `remaining`은 상한 미지정 시 `null`(193행). `strikes` 필드 제거.
- 변경 이유: 거절 부류·반복 차단을 사후 분석 가능하게. 추가 모델 요청·모델 입력 변경 없음(확인).
- 파일·함수: `index.js` setup의 tool execute 로거, project 훅의 report 구성.

**10. prompt hook의 strikes 리셋 제거**

- Before (-): 새 prompt에서 `s.strikes = 0`.
- After (+): 제거. `s.streak = 0`과 stale checkpoint 무효화는 미변경.
- 파일·함수: `index.js` prompt hook.

## C. 추가 및 제거된 기능

### 추가 (+)

- `src/timeline.js`: `categoryOf()` export, `refuse()`, `integrity` Set, `stable()`, `fingerprint()`, inspect skip 규칙, settle의 `lastRepeat` 기록.
- 상태 필드: `state.lastRepeat` (`{ previous, evidence }` | null — checkpoint 시작 시 리셋, 반복 차단 시 기록, 성공 시 null). `lastEvidence`는 별도 저장 없이 `cuts.at(-1).evidence`로 파생.
- 거절 사유 문구: `'repeated evidence since the previous rewind'`.
- 진단 필드: `category`, `repeatRefusal`, `lastRepeat`, `lastEvidence`, `cuts[].evidence`, `remaining: null` 가능성.
- 테스트: 회귀 시나리오 8개.

### 제거 (-)

- `state.strikes` 필드, `cancel()`의 strikes 증가, `'turn safety limit reached'` 게이트, prompt hook의 strikes 리셋, 투영 행 `strikes` 필드.
- `'repeated knowledge'` 검사(정규화 메시지 비교).
- settle 반복 가드의 purpose 정규화 비교(`'same investigation'` 조건부 제거 → `'repeated evidence...'`로 대체).
- 정산 조회 미충족의 `cancel('missing lookup result')` 경로(inline pending 삭제 + blocked++로 대체).

### 대체 (±)

- `limit(value, fallback)` → `limit(value)`(기본 null, `'unlimited'` 허용).
- evidence digest: 순서 의존 객체 나열 digest → 정렬된 지문 digest.
- Checkpoint 영수증의 'Remaining rewinds': 항상 출력 → 유한 상한이 하나 이상일 때만 출력.
- system guidance 텍스트 전체 교체.

### 변경된 기본 설정

- `budget`: 6 → 무제한. `perTurn`: 3 → 무제한.나머지 기본값(delivery note, guardRepeat true, requireRead true, systemGuidance true, preflight/review/diagnostics off)은 미변경(확인).

### 변경된 안전성 검사

- 상한·자격 거절이 destructive(cancel)에서 non-destructive(refuse)로 전환 — Checkpoint 보존.
- 정산 조회 미충족이 지점 삭제에서 지점 유지로 전환.
- inspect barrier 판정에서 거절된 단일 `chrono_*` 스텝 예외 처리 — 재시도 경로 복구.
- 무결성 위반 처리(원본 보존, fail-open, 승인 없는 거절)는 base와 동일한 `cancel` 경로 유지 — 이번 커밋에서 무결성 semantics가 새로 바뀐 것은 아니고, 부류 표식이 추가된 것만 확인.

## D. 동작 비교

### 전체 실행 흐름: 조기 거절 이후

Before (c46238c):

1. `chrono_checkpoint` → receipt에 'Remaining rewinds: N' 항상 표시.
2. 조회 없이 `chrono_rewind` → `command()`의 `cancel('no successful lookup...')` — **Checkpoint 삭제**, strikes++.
3. 거절 응답이 원본에 단일 `chrono_rewind` 스텝으로 남음.
4. 다음 투영에서 `inspect()`가 non-read 호출을 barrier로 간주 → `settle()`의 `cancel('unsafe or lost boundary')` — 지점은 이미 사라진 상태 재차단. 모델은 새 checkpoint부터 다시 시작해야 복구.

After (58c2399):

1. receipt는 상한 지정 시에만 'Remaining rewinds' 표시(기본 무제한이면 생략).
2. 조회 없이 `chrono_rewind` → `refuse(...)` — Checkpoint **열린 채** 유지, blocked++만.
3. 거절 스텝은 `inspect()`의 skip 규칙으로 barrier·근거 모두 아님.
4. 조회를 마치면 동일 Checkpoint에서 재호출 → 정상 통과(회귀 6).

### Evidence Fingerprint

- Before: 구간 근거 = 호출 순서대로 `[name, input, result]` 객체 배열의 JSON digest. 호출 순서를 바꾸거나 인수 키 순서가 달라지면 다른 지문 → 동일 조회 재획득이 새 근거로 취급될 수 있음.
- After: 호출별 `fingerprint(name, stable(input), result.type, result.value)` 지문을 정렬 후 join·digest. 순서 무관. 비교 대상은 `cuts.at(-1)`(직전 성공 구간) 하나.
- 확인된 한계: `stable()`은 객체 키 순서만 정규화하고 값은 그대로이며, `result.value`는 정규화 없이 해시됨(공백·대소문자 차이는 다른 지문). `normalize()` 상수는 미사용 상태.

### refuse()와 cancel()

- Before: `cancel` 하나 — `delete active/pending` + `blocked++` + `strikes++`. 모든 거절(상한, 조회 없음, 동일 근거, 상태 실패 등)이 지점을 파괴.
- After: `refuse` — `blocked++`만. `cancel` — `delete active/pending` + `blocked++`(strikes 제거). 배정: eligibility(조회 없음, 지점 없음, 상한 도달, 반복 근거)는 `refuse`; integrity(상태 실패, 세션 불일치, 호출·결과 불일치, 읽기 경계, 승인 범위 상실)는 `cancel`; 정산 조회 미충족은 inline pending 삭제(active 유지).
- 공통: 거절 문구는 양쪽 모두 `'Chrono refused: … Timeline kept. Continue normally.'` — 원본 기록 보존, 정상 진행 지시(fail-open)는 base부터 동일.

### Rewind 반복 방지

- Before: 두 겹 — (a) 호출 시점 `'repeated knowledge'`(모든 절단의 정규화 메시지와 비교, cancel), (b) 정산 시 `'same investigation'`(근거 지문 + 목적 문장 모두 일치 시 cancel).
- After: 한 겹 — 정산 시 근거 지문만 직전 절단과 비교. 일치 시 `lastRepeat` 기록 + cancel(지점 닫음). 문장 재구성·순서 변경·purpose 차이는 차단 무관(지문 기준으로만).
- `guardRepeat`(Rewind 직후 첫 read 단계의 동일 결과 재삽입 억제)는 base부터 별개 장치로 **미변경** — 반복 가드와 혼동 금지.

### requireRead

- 기본값 true는 base부터 동일. 인정 도구(read·grep·glob)도 base부터 동일(위 B-6 확인 사항).
- 변경: 미충족 시 정산 처리가 cancel(지점 삭제) → pending만 제거(지점 유지). 조기 거절 후 재시도 경로가 inspect skip 규칙으로 복구.
- 실패·빈 결과: `observedRead` 판정 조건(`type === 'text'`이고 trim 후 비어 있지 않음)은 base와 미변경. 빈/공백 결과는 미인정(회귀 5로 신규 명시 검증). 도구가 실패를 text 타입으로 반환하는 환경에서는 코드가 이를 근거로 셀 수 있다는 점은 정적으로만 확인 — 실제 환경 분류는 미검증(F 절).

### 정적 도구 정의

- 동작 변경 없음. 정의는 setup에서 1회 등록, 요청 사이 불변. 이번 커밋은 회귀 8(모든 제어 상태 불변) 추가와 기존 테스트 단언 교체로 검증만 강화.

### 미래 메시지 작성 지침

- Before: 3개 판단 항목 bullet + "모든 고려가 지지할 때만 rewind"식 고정 문구. 체크리스트 출력 금지 문구 포함.
- After: 정책 3·4절 영어 원문(조사/rewind/commit 시점, Checkpoint 존재만으로 rewind 금지, 조사 정당화용 추가 조사 금지, 메시지에는 확보 결과만 — 확인된 발견·근거·끝난 추론 결론·배제한 가설과 이유·사실/가정 구분·미확인 질문과 다음 행동, 짧은 문장을 위한 정보 생략 금지, 긴 추론·원본 기록 재현 금지, 자연스럽고 간결한 형식) + 저울질 한 문장. 주입 위치·방식(system 끝 단일 파트) 불변.
- 모델 출력에 강제되는 형식(고정 템플릿·가설 열거·토큰 수)은 양쪽 모두 없음 — 정책상 금지된 것도 미도입(확인).

### 무제한 Rewind 정책

- Before: 세션 6회·턴 3회 하드 상한, 도달 시 cancel(지점 파괴) + strikes 누적 → 2회 시 턴 잠금.
- After: 기본 무제한. 상한 지정 시 `refuse`로 해당 호출만 거절(지점 유지). 성공 rewind 횟수는 `streak`/`cuts.length`로 계속 집계되지만 잠금으로 확대되지 않음. 회귀 1이 기본 설정에서 12회 연속 성공을 검증.

## E. 테스트 변경

### 기존 vs 신규

- 단위 테스트: 30개(base, 커밋 메시지 기록) → 38개(현재, 재실행 확인).
- 수정된 기존 테스트 3건: (1) `'same knowledge or repeated identical evidence…'` → `'identical evidence with reworded notes is refused and keeps the original history'`로 개칭 + `lastRepeat.previous` 단언 추가, (2) 정적 정의 테스트의 `'turn safety limit reached'` 단언 → `'no confirmed read-only checkpoint'` 단언 + 다음 checkpoint 성공 확인으로 교체, (3) guidance 테스트의 정규식이 새 텍스트(`checkpoint before substantial read-only exploration`, `Weigh evidence, knowledge and benefit`)로 갱신.
- 신규 회귀 8개(`test/timeline.test.js` 말미):

| # | 시나리오 | 검증 내용 |
|---|---|---|
| 1 | 무제한 12회 성공 | 기본 설정에서 연속 12 rewind 통과, 차단 0, 'Remaining rewinds' 부재 |
| 2 | 동일 근거 + 재구성 메시지 | 지문 일치 → 거절, `lastRepeat.previous=1`, 원본 보존 |
| 3 | 순서 바꾼 동일 호출 | read→grep 후 grep→read = 동일 근거 → 거절 |
| 4 | 실제로 다른 결과 | 결과 1건 차이 → 새 근거 → 통과, `lastRepeat=null` |
| 5 | grep/glob 근거 | 각각 통과; 공백 결과는 미인정(blocked=1, cut=0) |
| 6 | 조기 거절 회복 | 거절 후 지점 유지(`state.active` 존재), 조회 후 재시도 성공 |
| 7 | 무결성/자격 분류 | barrier 위반 시 원본 보존 + fail-open; `categoryOf`가 integrity 7종·eligibility 5종·receipt null 판정 |
| 8 | 정적 정의 불변 | 거절·checkpoint·commit·rewind 빈 인수 전 상태에서 도구 정의·순서·요청 메시지 수 불변 |

- 통합 테스트: `lab/mock.js`·`lab/host.js` 미변경. 커밋 트리에서 재실행 — 8개 통과 행, 실패 0(rewind/restart, compaction, two rewinds+commit, receipt, 중복 안내, migration/grading, preflight 거절, preflight 승인).

### 실제 모델 테스트

- 대상: Swift-Qwen4-35B-A3B-oQ3e-mtp (oMLX 로컬 서버). 하너스: `/tmp/opencode/chrono-live-test.mjs`(일회성 스크립트, 리포 미포함).
- 확인된 관찰(이전 세션 실행, 커밋과 동일 코드): `chrono_checkpoint` → read로 alpha/beta 조회 → `chrono_rewind` 성공(cut=1, 지문 `4dc9fb56…`) → 동일 근거 재rewind는 eligibility 거절(`repeated evidence`, 지점 유지·recoverable) → 새 checkpoint+조회 → 두 번째 rewind 성공(cut=2, 다른 지문 `071f322e…`) → 세 번째 중복 거절 → 후속 grep/glob 조회 반영 → 진단에서 `remaining: null`(무제한), `lastRepeat: null`(성공 후), 절단별 지문, category 분할 확인. 프로세스 exit 0, 거절 이후 모델 정상 진행, 원본 기록 보존.
- 한계: 단일 세션·단일 조건 1회 관측. 통계적 주장 없음.

### 테스트 결과 (커밋 58c2399 트리에서 재실행 확인)

- `npm test`: tests 38 / pass 38 / fail 0.
- `npm run test:integration`: 통과 행 8, 실패 0, exit 0.

## F. 남은 문제

### 이번 변경으로 해결되지 않은 문제

- Evidence Fingerprint는 **직전 성공 구간과만** 비교한다. 두 단계 전 구간과의 중복 근거는 차단되지 않는다(정책상 허용된 범위).
- 지문은 도구 이름·정규화된(키 순서) 인수·결과 해시에 기반한다. 결과가 같은 텍스트라도 공백·대소문자가 다르면 다른 지문으로 취급된다(`result.value` 미정규화 — 확인된 코드 사실). 도구가 동일한 텍스트로 다른 내부 상태를 반환하는 변형은 구분 불가.
- 무제한 기본값은 반복 조사 자체를 구조적으로 막지 않는다. 차단되는 것은 직전 구간과 동일 근거의 재rewind뿐.
- `guardRepeat`은 Rewind 직후 첫 read 단계만 추적(미변경). 요약의 recent-context로 직렬화된 재조회는 추적하지 않음.
- 거절된 제어 호출의 skip 판정은 `chrono_` 접두어와 marker 텍스트 시작에 의존(확인된 코드). 제어 도구 이름이나 영수증 형식이 바뀌면 skip 규칙이 깨질 수 있음.
- `categoryOf()`는 거절 문구 문자열을 파싱해 부류를 판정('state unavailable' special-case 포함). 거절 문구 변경 시 분류가 조용히 틀어질 수 있는 결합(coupling)이다.
- `normalize()` 상수가 미사용 상태로 잔존(dead code — 확인).
- Base 커밋부터 알려진 한계는 그대로: macOS 미검증, 동일 세션 다중 서버 동시 쓰기 미지원, Compaction 복원은 OpenCode 2.5.1 텍스트 형식 의존, 진단은 로컬 JSONL뿐.

### 새롭게 발생할 수 있는 위험

- 상한 미지정 기본값에서 `remaining`이 항상 null → 장기 세션의 무제한 rewind 남용을 사전에 막는 장치가 없음. 운영상 감지는 diagnostics 사후 분석에만 의존.
- 자격 거절이 지점을 유지하므로, 조회 없이 반복되는 premature rewind가 blocked 카운터만 올리고 무한 반복될 수 있다(턴 잠금이 사라진 결과 — 정책상 의도된 동작이지만 비용 관점에서 관찰 필요).
- 정산 조회 미충족 시 pending만 제거하는 인라인 경로는 `refuse()`를 거치지 않는 별도 코드 경로다. 향후 거절 처리 변경 시 이 경로가 누락될 위험이 있다.
- 실모델 검증이 1회 관측이므로, 다양한 모델·과제에서의 거절 패턴 일반화는 미확인.

---

*작성: 2026-12-18. 근거 커밋: c46238c → 58c2399. 이 문서는 diff와 소스 검사로 확인된 사실 기준이며, 위 F 절의 '미검증' 표기 항목은 확인되지 않았다.*
