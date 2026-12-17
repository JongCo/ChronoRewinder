# CR-08 · 장기 세션과 정정

## 1. Executive Summary

확보한 시행 8개 중 실행 완료 5개다. 실행 완료는 정답을 뜻하지 않는다. 턴별 최신 원장과 대조하여 정정 이후의 정확도를 확인한다. 실제 Compaction 여부는 요청 로그에서 확인해야 한다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-08`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [baseline](../results/CR-08/baseline/manifest.json) | FAILED | 0/0 | 84.59 | 3 | 40,598 | 14,489 | 26,109 | 461 | 303 |
| [boundary-C1](../results/CR-08/boundary-C1/manifest.json) | COMPLETED | 1/3 | 104.03 | 10 | 118,712 | 79,676 | 39,036 | 1,900 | 1,241 |
| [boundary-C3](../results/CR-08/boundary-C3/manifest.json) | COMPLETED | 0/2 | 156.52 | 9 | 157,051 | 104,810 | 52,241 | 3,719 | 2,842 |
| [boundary-C4](../results/CR-08/boundary-C4/manifest.json) | COMPLETED | 0/4 | 234.71 | 24 | 172,981 | 110,074 | 62,907 | 7,447 | 5,320 |
| [note](../results/CR-08/note/manifest.json) | FAILED | 0/0 | 60.63 | 3 | 16,870 | 2,997 | 13,873 | 519 | 385 |
| [receipt](../results/CR-08/receipt/manifest.json) | COMPLETED | 0/12 | 143.75 | 27 | 398,531 | 367,540 | 30,991 | 4,442 | 2,769 |
| [stable-baseline](../results/CR-08/stable-baseline/manifest.json) | FAILED | 0/0 | 62.07 | 2 | 14,599 | 1,100 | 13,499 | 546 | 464 |
| [stable-receipt](../results/CR-08/stable-receipt/manifest.json) | COMPLETED | 11/12 | 113.16 | 24 | 107,505 | 88,472 | 19,033 | 3,589 | 1,570 |



### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| boundary-C1 | 1 | 0 | 1 | 1 | 0 | 0 |
| boundary-C3 | 1 | 0 | 1 | 1 | 0 | 0 |
| boundary-C4 | 3 | 0 | 3 | 2 | 0 | 0 |
| note | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| receipt | 3 | 0 | 3 | 0 | 0 | 0 |
| stable-baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| stable-receipt | 3 | 0 | 3 | 1 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- boundary-C1 ▰▰▰▰▰▰▰▰▰ 104.03초
- boundary-C3 ▰▰▰▰▰▰▰▰▰▰▰▰▰ 156.52초
- boundary-C4 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 234.71초
- receipt ▰▰▰▰▰▰▰▰▰▰▰▰ 143.75초
- stable-receipt ▰▰▰▰▰▰▰▰▰▰ 113.16초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [baseline](../results/CR-08/baseline/manifest.json) | 45.96 | 6.85 | 미측정 | 0 | 3 | 0 |
| [boundary-C1](../results/CR-08/boundary-C1/manifest.json) | 69.35 | 27.38 | 미측정 | 0 | 4 | 2 |
| [boundary-C3](../results/CR-08/boundary-C3/manifest.json) | 91.18 | 60.09 | 미측정 | 0 | 5 | 2 |
| [boundary-C4](../results/CR-08/boundary-C4/manifest.json) | 122.86 | 101.34 | 미측정 | 0 | 11 | 5 |
| [note](../results/CR-08/note/manifest.json) | 24.69 | 7.59 | 미측정 | 0 | 2 | 0 |
| [receipt](../results/CR-08/receipt/manifest.json) | 63.87 | 52.11 | 미측정 | 0 | 9 | 3 |
| [stable-baseline](../results/CR-08/stable-baseline/manifest.json) | 23.53 | 8.16 | 미측정 | 0 | 2 | 0 |
| [stable-receipt](../results/CR-08/stable-receipt/manifest.json) | 41.95 | 43.76 | 미측정 | 0 | 5 | 4 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

- [baseline](../results/CR-08/baseline/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [note](../results/CR-08/note/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [stable-baseline](../results/CR-08/stable-baseline/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.

## 6. 가설 평가

원장 정정은 5·9턴에 적용한다. 강제 Rewind 조건은 자율 사용의 증거가 아니다. 요청에서 Compaction이 확인되지 않았다면 Compaction 내구성은 판단 유보다.

- [boundary-C1](../results/CR-08/boundary-C1/manifest.json)의 정답은 1/3, 전체 시간은 104.03초다.
- [boundary-C3](../results/CR-08/boundary-C3/manifest.json)의 정답은 0/2, 전체 시간은 156.52초다.
- [boundary-C4](../results/CR-08/boundary-C4/manifest.json)의 정답은 0/4, 전체 시간은 234.71초다.
- [receipt](../results/CR-08/receipt/manifest.json)의 정답은 0/12, 전체 시간은 143.75초다.
- [stable-receipt](../results/CR-08/stable-receipt/manifest.json)의 정답은 11/12, 전체 시간은 113.16초다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

턴별 최신 원장과 대조하여 정정 이후의 정확도를 확인한다. 실제 Compaction 여부는 요청 로그에서 확인해야 한다. 계획한 핵심 조건은 baseline, receipt, note다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-08/summary.json) · [행동 집계](../results/CR-08/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)
