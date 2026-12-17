# CR-06 · 통제 장치의 비용과 안전성

## 1. Executive Summary

확보한 시행 8개 중 실행 완료 6개다. 실행 완료는 정답을 뜻하지 않는다. 조회 유무는 증거의 관련성이나 사실성을 보장하지 않는다. Preflight의 추가 호출과 중복 결과 억제의 효과는 전체 시간 및 정답과 함께 판단해야 한다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-06`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [A0](../results/CR-06/A0/manifest.json) | COMPLETED | 1/1 | 32.79 | 4 | 8,988 | 5,385 | 3,603 | 1,502 | 1,326 |
| [A1](../results/CR-06/A1/manifest.json) | FAILED | 0/0 | 348.45 | 4 | 40,682 | 39,069 | 1,613 | 33,924 | 33,781 |
| [B1](../results/CR-06/B1/manifest.json) | COMPLETED | 0/1 | 23.41 | 5 | 9,969 | 7,811 | 2,158 | 1,096 | 655 |
| [B2](../results/CR-06/B2/manifest.json) | COMPLETED | 0/1 | 36.27 | 5 | 10,487 | 5,478 | 5,009 | 1,682 | 1,162 |
| [D-long-0](../results/CR-06/D-long-0/manifest.json) | COMPLETED | 1/1 | 44.33 | 4 | 26,942 | 16,521 | 10,421 | 1,454 | 1,301 |
| [D-long-1](../results/CR-06/D-long-1/manifest.json) | COMPLETED | 1/1 | 40.74 | 4 | 26,630 | 15,631 | 10,999 | 1,140 | 985 |
| [D-source-0](../results/CR-06/D-source-0/manifest.json) | COMPLETED | 1/1 | 350.52 | 9 | 124,309 | 120,305 | 4,004 | 34,591 | 34,077 |
| [D-source-1](../results/CR-06/D-source-1/manifest.json) | FAILED | 0/0 | 420.18 | 3 | 5,458 | 4,256 | 1,202 | 32,991 | 32,865 |

- [상태 기계 검사](../results/CR-06/fixture-corrected/integrity.json) 20/20 통과
- [상태 기계 검사](../results/CR-06/fixture-initial/integrity.json) 19/20 통과

### 결정적 통제 정책 재생

| 조건 | 승인 Rewind |
|---|---:|
| [C0_same](../results/CR-06/control-fixture/control-results.json) | 1 |
| [C1_same](../results/CR-06/control-fixture/control-results.json) | 6 |
| [C0_normalized](../results/CR-06/control-fixture/control-results.json) | 1 |
| [C0_new_evidence](../results/CR-06/control-fixture/control-results.json) | 6 |
| [C0_budget6](../results/CR-06/control-fixture/control-results.json) | 6 |
| [C2_budget12](../results/CR-06/control-fixture/control-results.json) | 8 |

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| A0 | 1 | 0 | 0 | 0 | 1 | 1 |
| A1 | 1 | 0 | 미측정 | 미측정 | 1 | 미측정 |
| B1 | 1 | 0 | 1 | 0 | 0 | 0 |
| B2 | 1 | 0 | 1 | 0 | 0 | 0 |
| D-long-0 | 1 | 0 | 0 | 0 | 1 | 1 |
| D-long-1 | 1 | 0 | 0 | 0 | 1 | 1 |
| D-source-0 | 1 | 0 | 0 | 2 | 1 | 0 |
| D-source-1 | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- A0 ▰▰ 32.79초
- B1 ▰ 23.41초
- B2 ▰▰ 36.27초
- D-long-0 ▰▰▰ 44.33초
- D-long-1 ▰▰ 40.74초
- D-source-0 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 350.52초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [A0](../results/CR-06/A0/manifest.json) | 7.09 | 23.22 | 미측정 | 0 | 2 | 0 |
| [A1](../results/CR-06/A1/manifest.json) | 5.02 | 334.62 | 미측정 | 0 | 2 | 0 |
| [B1](../results/CR-06/B1/manifest.json) | 6.3 | 14.66 | 미측정 | 0 | 4 | 1 |
| [B2](../results/CR-06/B2/manifest.json) | 9.91 | 23.93 | 미측정 | 0 | 2 | 1 |
| [D-long-0](../results/CR-06/D-long-0/manifest.json) | 19.55 | 22.29 | 미측정 | 0 | 2 | 0 |
| [D-long-1](../results/CR-06/D-long-1/manifest.json) | 21.14 | 17.07 | 미측정 | 0 | 2 | 0 |
| [D-source-0](../results/CR-06/D-source-0/manifest.json) | 11.34 | 336.22 | 미측정 | 0 | 5 | 1 |
| [D-source-1](../results/CR-06/D-source-1/manifest.json) | 3.07 | 304.62 | 미측정 | 0 | 2 | 0 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

- [A1](../results/CR-06/A1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [D-source-1](../results/CR-06/D-source-1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.

## 6. 가설 평가

조회 검사와 Preflight는 서로 다른 비용을 만든다. 결정적 fixture의 승인 결과는 모델의 자연 발생률을 나타내지 않는다. B1/B2의 프롬프트 및 메시지 전달 차이를 함께 확인해야 한다. 반복 정책은 별도 control-fixture에 기록했다.

- [A0](../results/CR-06/A0/manifest.json)의 정답은 1/1, 전체 시간은 32.79초다.
- [B1](../results/CR-06/B1/manifest.json)의 정답은 0/1, 전체 시간은 23.41초다.
- [B2](../results/CR-06/B2/manifest.json)의 정답은 0/1, 전체 시간은 36.27초다.
- [D-long-0](../results/CR-06/D-long-0/manifest.json)의 정답은 1/1, 전체 시간은 44.33초다.
- [D-long-1](../results/CR-06/D-long-1/manifest.json)의 정답은 1/1, 전체 시간은 40.74초다.
- [D-source-0](../results/CR-06/D-source-0/manifest.json)의 정답은 1/1, 전체 시간은 350.52초다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

조회 유무는 증거의 관련성이나 사실성을 보장하지 않는다. Preflight의 추가 호출과 중복 결과 억제의 효과는 전체 시간 및 정답과 함께 판단해야 한다. 계획한 핵심 조건은 A0, A1, B1, B2, D다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-06/summary.json) · [행동 집계](../results/CR-06/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

### 관측 해석

결정적 상태 재생에서 같은 근거 반복은 C0 1회, 근거 중복 검사를 제거한 C1은 예산에 닿을 때까지 6회 승인됐다. 매번 다른 근거와 목적을 준 조건은 예산 6에서 6회, 예산 12에서 8회 승인됐다. 승인 수는 유용한 지식의 수를 뜻하지 않는다. 관련 없는 조회도 통과할 수 있어 requireRead는 사실성 검사가 아니다.

실제 A0는 정답이었으나 Rewind를 하지 않았고 A1은 AbortError였다. B1/B2는 모두 JSON 외 문구를 출력해 엄격 채점에 실패했다. 코드 블록의 내용에는 올바른 812가 포함됐다. 각각 23.4초와 36.3초였으며 B2는 Send 1회가 추가됐다. 단일 시행이고 구조와 출력이 달라 손익분기 비율을 추정할 수 없다. D-source-1은 중단되어 guard의 정확도 효과는 판단 유보다. D-long 두 조건은 Rewind가 없어 억제 효과를 관측하지 못했다.
