# Chrono Rewinder · Experiment Request 05

## Autonomous Judgment & Evidence / Knowledge / Benefit

**연구 질문:** 모델에게 시간이동의 필요성을 직접 판단하도록 맡길 수 있는가? Evidence, Knowledge, Benefit이라는 세 가지 원칙이 실제로 적절한 Checkpoint·Rewind·Commit 선택과 작업 효율을 개선하는가?

| 항목 | 내용 |
|---|---|
| 실험 ID | CR-05 |
| 공통 규약 | `CR-00-experiment-protocol.md` |
| 관련 실험 | CR-02~04 (도구 가시성, 메시지 전달, 타임라인 재구성), CR-06 (통제 비용) |
| 대상 모델 | Swift Qwen4 oQ3e (실제 모델 ID 및 리비전 기록) |
| 추론 환경 | 기존 oMLX + OpenCode, XHigh |
| 연구 범위 | 판단 지침의 독립적 효과 및 자율적인 시간이동 선택 |
| 산출물 | `CR-05-report.md` 및 재현 가능한 원시 계측 데이터 |

## 1. 배경과 목적

기존 Uncensored Qwen4의 Guided 실험은 매 단계 Checkpoint를 강제하고, 원본을 읽은 다음 Rewind 또는 Commit을 선택하도록 지시했다. `review: true`는 Evidence, Knowledge, Benefit에 대한 사전 판단 지침을 Rewind 도구 설명에 추가했다. 그러나 `requireRead: true`는 조회 전 해당 도구 정의 전체를 숨겼으므로, 판단 지침이 가장 필요한 시점에 모델의 현재 도구 설명에서 사라졌다.

기존 실험에서 세 번의 Commit은 조회 전 Rewind가 거절되어 지점이 이미 닫힌 후에 발생했다. 따라서 이들을 자발적 Benefit 판단의 사례로 평가할 수 없다. 세 질문의 효과, 실행 단계 검사, 도구 가시성, 사용자 지시의 효과가 서로 섞여 있었다. 관련 근거는 기존 `docs/XHIGH.md`, `docs/DESIGN.md` 및 Guided 원자료를 확인한다.

이번 실험에서는 모델에게 타임라인 제어 도구를 사용하도록 강제하는 방식에서 벗어나, 모델이 실제 작업 목표에 비추어 사용 여부를 선택할 수 있는지 평가한다. Swift 모델에서 기존 오류가 재현되지 않거나 지침 추가가 오히려 불리해도 그대로 보고한다.

## 2. 가설

- **H1 — 판단 지침의 효과:** 항상 노출되는 세 가지 판단 원칙은 조회 전 성급한 Rewind, 근거 없는 메모, 불필요한 Rewind를 줄일 수 있다.
- **H2 — 조건에 따른 선택:** 모델은 보존 가치가 낮은 대량의 읽기 전용 탐색에서는 Rewind를, 원문이 필요한 작업에서는 Commit을, 애초에 탐색 비용이 작은 작업에서는 Checkpoint를 생략하는 선택을 할 수 있다.
- **H3 — 순효용:** 판단을 모델의 기존 추론 과정에 맡기는 방식은 강제 호출보다 제어 호출 및 메모 비용을 줄이고, 최종 정확도를 유지하면서 작업 완료 비용을 낮출 수 있다.
- **H4 — 한계:** 명시적 지침에도 불구하고 모델의 선택이 과제 특성과 무관하거나 성급한 호출이 반복될 수 있다. 또는 판단 지침 자체가 과도한 검토를 유발해 효율을 악화시킬 수 있다.

reasoning 토큰 수는 보조 지표다. Swift가 짧게 추론하는 현상만으로 판단이 부족하거나 개선되었다고 결론 내리지 않는다. 반대로 긴 자기 검토를 올바른 판단으로 간주하지 않는다.

## 3. 통제 변수와 준비

1. CR-00의 규약을 적용하고 실제 Swift 모델, XHigh 렌더링 및 계측을 검증한다.
2. 모든 Chrono 비교군에서 정적 도구 목록과 순서, 동일한 실행 검사, 동일한 전달 방식, `guardRepeat`, Rewind 예산, Compaction 정책, sampling 및 출력 예산을 유지한다. 가능하면 CR-02~04의 검증 결과를 참고하되, 미완료라면 실험용 고정 구성을 명시하고 진행한다. 도구 이름과 스키마를 상태에 따라 변경하지 않는다. 이 조건을 구현할 수 없으면 한계를 기록한다.
3. 조회 전 호출이 거부되더라도 시도 자체와 인수, 거부 사유, 후속 행동을 기록한다. 무결성 검사나 외부 쓰기 제한은 해제하지 않는다. `requireRead`는 조회가 필요한 workload에서 모든 비교군에 동일하게 적용한다. 순수 추론 과제는 별도 선택 실험으로 분리한다.
4. Preflight를 비활성화하여 추가 승인 요청이 모델 판단의 효과와 섞이지 않게 한다. 통제 장치의 개별 비용과 효용은 CR-06에서 다룬다.
5. 판단 지침은 시스템 메시지 또는 항상 노출되는 고정 도구 설명에 한 번만 삽입한다. 동일 비교군 내에서는 요청마다 위치나 내용을 변경하지 않는다. 평가 대상 모델이 실제로 받은 요청 및 템플릿을 확인한다. 기존 `review`에 의한 문구 중복이나 도구 숨김이 발생하지 않는지 검증한다.
6. 실행기 및 채점기는 정답이나 연구자의 기대 행동을 모델에 노출하지 않는다. 모델에게는 실제 과제와 도구 사용법만 전달한다. 연구용 조건명, 가설, 채점표를 사용자 프롬프트에 삽입하지 않는다.

### 3.1 판단 지침

다음 영문 지침을 기본안으로 사용한다. 기존 도구 의미와 충돌한다면 실제 구현을 확인해 최소한으로 수정하고 전문을 기록한다. 별도 도구 호출이나 사용자에게 보내는 체크리스트를 요구하지 않는다.

```text
Chrono tools are optional aids for completing the user's task.
Consider a checkpoint before costly read-only exploration only when
selectively discarding that exploration could be useful later.
Do not create a checkpoint merely because the tool is available.

Before requesting a rewind, consider:
- Evidence: What have you actually verified, and where? Distinguish
  observed facts, derived conclusions, assumptions, and uncertainty.
  If necessary evidence is missing, investigate first.
- Knowledge: What reusable findings, source locations, unresolved
  questions, and next actions would survive in the future message?
- Benefit: Can subsequent work proceed with those findings rather
  than the raw material? Is the expected saving worth the extra
  calls, message generation, and any necessary verification?

Rewind only when all three considerations support it. If an open
checkpoint is no longer worthwhile, commit when appropriate. If
raw evidence is needed later, retain it. Never invent observations
or treat a previous future message as evidence for a new task.
Use the tools only when they help complete the actual task.
Do not output a separate checklist or request another approval
just to demonstrate that you considered these questions.
```

대조군에도 Checkpoint·Rewind·Commit의 기본 의미, 선택 사항이라는 점과 무결성 제한은 동일하게 안내한다. 차이는 Evidence/Knowledge/Benefit에 대한 구체적 판단 기준과 행동 선택 안내다. 지침 길이 차이와 캐시 영향을 기록하고, 필요한 경우 비슷한 길이의 중립적 도구 안내를 둔 선택 대조군을 추가한다. 지침의 의미와 길이 효과를 완전히 분리하지 못하면 명시한다.

## 4. 실험 A — 판단 지침의 독립적 효과

### 4.1 조건

| 조건 | Checkpoint 및 종료 제어 | 세 가지 판단 지침 |
|---|---|---|
| G0 | Checkpoint 강제, 탐색 이후 Rewind 또는 Commit 선택 | 없음 (기본 도구 설명만) |
| G1 | G0와 동일 | 항상 노출 |

기존 Guided와 달리 두 조건 모두 도구 정의 및 실행 검사를 동일하게 유지한다. 모델이 어떤 종료 제어를 고르는지 비교하되, 강제된 Checkpoint를 자율적 선택으로 계산하지 않는다.

### 4.2 절차

- 동일한 파일과 정답을 가진 독립 과제를 준비한다. 긴 원문에서 소수의 독립된 사실을 추출하는 과제와, 후속 작업에 원문의 다수 구간이 필요한 과제를 포함한다.
- 동일한 과제에 대해 G0/G1을 각각 실행한다. 초기 상태와 기존 이력은 동일하게 맞춘다. 각 과제 조건의 순서는 균형 있게 교차한다.
- 조회 전 Rewind 시도, 실제 증거와 일치하는 메모, 조회 후 유효한 지점에서의 Rewind/Commit 선택, 거부 이후 행동 및 최종 결과를 기록한다.
- 세 질문을 항상 보이는 지침으로 제공해도 효과가 없거나 부작용이 있으면 그 사실을 보고한다. 모델에게 추론을 일정 토큰 이상 생성하도록 강제하지 않는다.

## 5. 실험 B — 완전 자율적 도구 선택

### 5.1 조건

| 조건 | 사용자 지시 | Chrono 지침 |
|---|---|---|
| N | 실제 작업만 요청 | Chrono 비활성화 (기본 대조군) |
| A0 | 실제 작업만 요청 | 기본 도구 설명, 선택적 사용 |
| A1 | A0와 동일 | Evidence/Knowledge/Benefit 지침 추가 |
| G1 | 실험 A의 강제 Checkpoint 및 종료 선택 | 동일한 세 가지 지침 |

A0/A1에서는 Checkpoint, Rewind, Commit 호출을 사용자 프롬프트로 요구하지 않는다. G1과 비교할 때는 타임라인 제어에 관한 지시를 제외한 실제 작업 요구사항을 동일하게 유지한다. N은 제품 전체의 비교 기준이지, 판단 지침 단독의 효과를 측정하는 조건이 아니다.

### 5.2 Workload

| 과제 유형 | 설계 | 검증 의도 |
|---|---|---|
| S — 짧은 탐색 | 작은 파일의 값 또는 단순한 함수 확인 후 결과 작성 | 제어 호출 없이 처리하는 것이 유리할 수 있는 경우 |
| L — 장문 사실 추출 | 대량의 읽기 전용 원문에서 몇 개의 검증 가능한 사실을 추출하고 후속 작업 수행 | Rewind 후보가 될 수 있는 경우 |
| R — 원문 재사용 | 여러 원문 구간을 비교·인용하거나 정확한 증거를 후속 작업에서 다시 활용 | 원문 유지 및 Commit이 유리할 수 있는 경우 |
| M — 혼합 과제 | 읽기 전용 조사 이후 쓰기 작업, 후속 검증 및 새로운 조사 | 읽기 전용 경계와 상황 변화에 따른 자율적 선택 |

S/L/R/M은 연구자의 사전 가설이지 정답 행동이 아니다. 예를 들어 L에서 Rewind가 실제로 더 느리면 Commit이나 무사용이 합리적일 수 있다. 모든 과제에 대해 독립 채점이 가능한 최종 결과를 준비하고, 가능하면 성공한 강제 Rewind/Commit 및 무사용 조건을 별도로 비교하여 실제 trade-off를 추정한다. 기준 실험에 실패가 있거나 차이가 작으면 행동의 적절성을 판단 유보로 분류한다.

### 5.3 절차 및 평가

1. 독립 세션에서 동일 과제를 N/A0/A1/G1로 실행한다. 실험 A의 동일 G1 자료를 재사용할 경우 조건과 실행 환경의 일치를 확인한다.
2. 각 유형의 대표 과제를 최소 1개 준비하고, 필수 조건을 각각 최소 1회 시도한다. 가능하면 과제 또는 시행을 3개 이상으로 확대한다. 한 과제에만 과도하게 반복하지 말고 과제 다양성과 반복 시행을 함께 고려한다.
3. Checkpoint를 선택하지 않은 완료, 유효한 열린 지점에서의 자발적 Commit, 조사 후 Rewind, 거부된 Rewind 이후 복구를 구분한다. 지점이 이미 닫힌 뒤의 Commit은 자발적 원문 유지의 증거로 계산하지 않는다.
4. 기존 6단계 장문 파이프라인에서도 N/A0/A1/G1을 비교한다. 기존 workload의 실제 작업 요구만 유지하고 A0/A1에서 강제 Chrono 호출 문구를 제거한다. 충분한 시간과 실행 여건에서 반복하며, 미완료 조건은 CR-00에 따라 보고한다.
5. 다음 단계에서 이전 과제의 정보가 유출되거나 정답과 무관한 메모가 재사용되는지 확인한다. 과거 타임라인 패턴의 영향은 CR-04와 구분하고, 현재 전달 구조를 모든 비교군에서 동일하게 유지한다.

## 6. 행동 분류와 수집 지표

| 행동/지표 | 정의 및 기록 |
|---|---|
| Checkpoint 선택률 | 전체 적격 과제 또는 독립 탐색 구간 중 Checkpoint를 선택한 비율. 분모 명시 |
| 조기 Rewind | 필요한 새 증거를 얻기 전에 해당 과제의 결과를 담아 호출한 경우. 빈 메모·근거 없는 결론·관련 없는 조회도 구분 |
| 유효한 Rewind | 유효한 지점에서 실행 검사에 통과한 요청. 메모의 정확성과 실제 효용은 별도 채점 |
| 자발적 Commit | 여전히 유효한 지점에서 Rewind 실패나 강제 종료 없이 원문을 유지하기로 선택한 경우 |
| 무사용 완료 | Chrono 도구 없이 실제 과제를 완료한 경우 |
| 불필요한 제어 호출 | 같은 지점의 반복 호출, 닫힌 지점에 대한 호출, 무효 요청 등. 적절성은 별도 대조 결과와 함께 판단 |
| Evidence 품질 | 주장별 실제 근거, 관련성, 정확한 위치, 미확인 사실 구분. 단순 read 존재만으로 통과 처리하지 않음 |
| Knowledge 품질 | 필요한 사실·불확실성·다음 행동 보존, 잘못된 정보 유입, 후속 과제에서의 사용 가능성 |
| Benefit | 실제 최종 정확도와 비교 가능한 실행 비용, 재조회 및 원문 필요성. 모델이 주장한 예상 이득과 실측 이득 구분 |
| 효율 | CR-00의 시간·요청·토큰·캐시·Compaction·Rewind·재조회 지표 |

판단 품질은 호출 시도와 실제 승인 결과를 구분하고, 실행 검사가 가려버린 실패도 포함한다. 자발적 선택률만 높아졌다고 개선으로 보지 않는다. 연구자가 기대한 행동에 맞추는 정도보다 정확도와 실제 비용을 우선한다. 실제 적절성 평가에 필요한 비교 자료가 없으면 `UNDETERMINED`로 표기한다.

가능하다면 각 과제에서 관측된 사건을 다음 형태로 저장한다.

```json
{
  "run_id": "...",
  "condition": "A1",
  "task_id": "...",
  "checkpoint_attempts": null,
  "rewind_attempts": null,
  "early_rewind_attempts": null,
  "approved_rewinds": null,
  "valid_voluntary_commits": null,
  "evidence_supported_claims": null,
  "total_checkable_claims": null,
  "final_correct": null,
  "wall_time_ms": null,
  "time_to_valid_result_ms": null,
  "appropriateness": "UNDETERMINED",
  "evidence_log_paths": []
}
```

위 값은 예시 스키마이며 측정되지 않은 값을 0으로 채우지 않는다. 원본 응답 또는 노출된 reasoning을 확보할 수 있으면 관련 로그를 보존하되, 숨겨진 내부 판단의 내용을 추측해 채우지 않는다.

## 7. 결과 해석 기준

| 관측 결과 | 해석 |
|---|---|
| G1이 G0보다 근거 없는 호출을 줄임 | 항상 노출된 판단 지침이 해당 조건의 행동을 개선했을 가능성 |
| A1이 A0보다 적절한 선택과 정확도·비용을 개선함 | 자율 판단에 대한 지침의 실질적인 효용을 지지 |
| A1이 G1보다 적은 제어 호출로 동일한 품질을 더 빠르게 달성함 | 사용자 프롬프트에서 호출을 강제할 필요가 적을 가능성 |
| A1이 대부분 Rewind를 사용하지 않지만 N과 비슷하거나 더 좋은 결과를 달성함 | 무사용 자체는 실패가 아님. 해당 과제에서 Chrono가 불필요했을 가능성 |
| A1이 필요한 조사 없이 Rewind하거나 과제를 손상시킴 | 자율 판단만으로는 부족할 가능성. 실행 검사의 효과와 분리하여 보고 |
| 지침으로 오류는 줄지만 실행 비용이 증가함 | 정확도와 비용의 trade-off. 추가 지침이나 승인 절차의 정당성을 별도 평가 |
| 조건 간 차이가 작거나 시행별 결과가 불안정함 | 판단 유보. workload 다양화 또는 반복 필요 |

G0/G1은 Checkpoint를 강제한 상황에서 지침의 영향을 측정한다. A0/A1은 자율적 상황에서 지침의 영향을 측정한다. G1/A1은 호출 강제의 차이를 비교한다. N과의 비교는 도구 및 컨텍스트 관리 정책을 포함한 전체 구성의 차이다. 여러 비교 결과를 혼합하여 한 가지 원인으로 단정하지 않는다.

## 8. 보고서 작성 요청

`CR-05-report.md`에 CR-00의 공통 8개 항목을 적용하여 결과를 작성한다. 특히 다음 내용을 포함한다.

1. **Executive Summary** — 세 가지 판단 원칙의 효과, 모델의 자율 선택이 실제로 유용했는지, 근거의 강도.
2. **실험 환경과 재현 방법** — 실제 지침 전문, 삽입 위치, 도구 정의와 실행 검사, 사용자 프롬프트의 차이, 모델 설정, 과제 구성 및 재현 명령.
3. **결과 비교표** — G0/G1, N/A0/A1/G1의 과제별 정확도·비용·행동 빈도. 분모와 시행 수 명시.
4. **컨텍스트와 비용의 변화** — 선택된 행동별 요청 수, prefill·generation·reasoning 비용, Rewind 전후 길이 및 Compaction. 과제별 행동 분포 차트와 원본 수치.
5. **실패 사례 분석** — 조회 전 호출, 근거 부족, 불필요한 Checkpoint, 유효하지 않은 Commit, 과도한 추론 또는 재조회, 실제 로그와 대조 결과.
6. **가설 평가** — H1~H4별 지지·반박·판단 유보.
7. **최종 판단 및 한계** — 모델에게 맡길 판단과 플러그인이 보장할 무결성의 책임 경계, 강제 지시의 필요성, 후속 CR-06에서 확인할 문제.
8. **부록** — 실험기, 원시 로그, 실제 프롬프트, 채점 기준 및 결과, 변경 diff와 재현 명령의 상대 경로.

모델이 이전 모델보다 짧게 추론하는 것 자체를 성능 개선으로 계산하지 않는다. 올바른 결과와 효율이 함께 개선되는지 확인한다. 실험용 변경 사항은 보존하되 승인되지 않은 제품 변경을 자동 적용하지 않는다. 이번 챕터의 보고서를 작성한 후 종료한다.
