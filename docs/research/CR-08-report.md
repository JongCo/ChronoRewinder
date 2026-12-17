# CR-08 · 장기 세션과 정정

## 1. Executive Summary

확보한 시행 14개 중 실행 완료 11개다. 실행 완료는 정답을 뜻하지 않는다. 턴별 최신 원장과 대조하여 정정 이후의 정확도를 확인한다. 실제 Compaction 여부는 요청 로그에서 확인해야 한다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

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
| [forced-C1](../results/CR-08/forced-C1/manifest.json) | COMPLETED | 1/3 | 114.71 | 11 | 53,679 | 26,263 | 27,416 | 3,636 | 2,239 |
| [forced-C3](../results/CR-08/forced-C3/manifest.json) | COMPLETED | 0/2 | 154.77 | 9 | 92,180 | 37,379 | 54,801 | 3,154 | 1,953 |
| [forced-C4](../results/CR-08/forced-C4/manifest.json) | COMPLETED | 0/4 | 471.37 | 28 | 255,098 | 102,538 | 152,560 | 11,603 | 7,743 |
| [note](../results/CR-08/note/manifest.json) | FAILED | 0/0 | 60.63 | 3 | 16,870 | 2,997 | 13,873 | 519 | 385 |
| [receipt](../results/CR-08/receipt/manifest.json) | COMPLETED | 0/12 | 143.75 | 27 | 398,531 | 367,540 | 30,991 | 4,442 | 2,769 |
| [recovered-baseline](../results/CR-08/recovered-baseline/manifest.json) | COMPLETED | 0/12 | 885.11 | 30 | 518,451 | 396,251 | 122,200 | 40,484 | 38,268 |
| [recovered-note](../results/CR-08/recovered-note/manifest.json) | COMPLETED | 0/12 | 259.31 | 35 | 653,996 | 577,339 | 76,657 | 5,312 | 2,751 |
| [recovered-stable-baseline](../results/CR-08/recovered-stable-baseline/manifest.json) | COMPLETED | 12/12 | 70.35 | 13 | 172,443 | 157,619 | 14,824 | 1,024 | 728 |
| [stable-baseline](../results/CR-08/stable-baseline/manifest.json) | FAILED | 0/0 | 62.07 | 2 | 14,599 | 1,100 | 13,499 | 546 | 464 |
| [stable-receipt](../results/CR-08/stable-receipt/manifest.json) | COMPLETED | 11/12 | 113.16 | 24 | 107,505 | 88,472 | 19,033 | 3,589 | 1,570 |



### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| boundary-C1 | 1 | 0 | 1 | 1 | 0 | 0 |
| boundary-C3 | 1 | 0 | 1 | 1 | 0 | 0 |
| boundary-C4 | 3 | 0 | 3 | 2 | 0 | 0 |
| forced-C1 | 1 | 0 | 1 | 1 | 0 | 0 |
| forced-C3 | 1 | 0 | 1 | 1 | 0 | 0 |
| forced-C4 | 2 | 0 | 2 | 2 | 0 | 0 |
| note | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| receipt | 3 | 0 | 3 | 0 | 0 | 0 |
| recovered-baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| recovered-note | 3 | 0 | 3 | 3 | 0 | 0 |
| recovered-stable-baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| stable-baseline | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| stable-receipt | 3 | 0 | 3 | 1 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- boundary-C1 ▰▰ 104.03초
- boundary-C3 ▰▰▰▰ 156.52초
- boundary-C4 ▰▰▰▰▰ 234.71초
- forced-C1 ▰▰▰ 114.71초
- forced-C3 ▰▰▰ 154.77초
- forced-C4 ▰▰▰▰▰▰▰▰▰▰▰ 471.37초
- receipt ▰▰▰ 143.75초
- recovered-baseline ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 885.11초
- recovered-note ▰▰▰▰▰▰ 259.31초
- recovered-stable-baseline ▰▰ 70.35초
- stable-receipt ▰▰▰ 113.16초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [baseline](../results/CR-08/baseline/manifest.json) | 45.96 | 6.85 | 미측정 | 0 | 3 | 0 |
| [boundary-C1](../results/CR-08/boundary-C1/manifest.json) | 69.35 | 27.38 | 미측정 | 0 | 4 | 2 |
| [boundary-C3](../results/CR-08/boundary-C3/manifest.json) | 91.18 | 60.09 | 미측정 | 0 | 5 | 2 |
| [boundary-C4](../results/CR-08/boundary-C4/manifest.json) | 122.86 | 101.34 | 미측정 | 0 | 11 | 5 |
| [forced-C1](../results/CR-08/forced-C1/manifest.json) | 54.2 | 53.07 | 미측정 | 0 | 4 | 2 |
| [forced-C3](../results/CR-08/forced-C3/manifest.json) | 98.81 | 50.67 | 미측정 | 0 | 3 | 2 |
| [forced-C4](../results/CR-08/forced-C4/manifest.json) | 284.56 | 174.76 | 미측정 | 0 | 14 | 4 |
| [note](../results/CR-08/note/manifest.json) | 24.69 | 7.59 | 미측정 | 0 | 2 | 0 |
| [receipt](../results/CR-08/receipt/manifest.json) | 63.87 | 52.11 | 미측정 | 0 | 9 | 3 |
| [recovered-baseline](../results/CR-08/recovered-baseline/manifest.json) | 234.37 | 620.53 | 미측정 | 0 | 16 | 0 |
| [recovered-note](../results/CR-08/recovered-note/manifest.json) | 157.81 | 72.43 | 미측정 | 0 | 14 | 6 |
| [recovered-stable-baseline](../results/CR-08/recovered-stable-baseline/manifest.json) | 29.55 | 13.82 | 미측정 | 0 | 1 | 0 |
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
- [forced-C1](../results/CR-08/forced-C1/manifest.json)의 정답은 1/3, 전체 시간은 114.71초다.
- [forced-C3](../results/CR-08/forced-C3/manifest.json)의 정답은 0/2, 전체 시간은 154.77초다.
- [forced-C4](../results/CR-08/forced-C4/manifest.json)의 정답은 0/4, 전체 시간은 471.37초다.
- [receipt](../results/CR-08/receipt/manifest.json)의 정답은 0/12, 전체 시간은 143.75초다.
- [recovered-baseline](../results/CR-08/recovered-baseline/manifest.json)의 정답은 0/12, 전체 시간은 885.11초다.
- [recovered-note](../results/CR-08/recovered-note/manifest.json)의 정답은 0/12, 전체 시간은 259.31초다.
- [recovered-stable-baseline](../results/CR-08/recovered-stable-baseline/manifest.json)의 정답은 12/12, 전체 시간은 70.35초다.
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

## 장기 원장과 실제 요청 분석

각 조건은 독립 세션이다. 입력 내 문자열 일치는 지식 사용의 증명이 아니다. 오래된 값 사용은 답변의 delay가 이전 정정값과 일치하는 경우만 집계한다.

| 조건 | 완료 턴 | 엄격 정답 | JSON 내용 정답² | 이전 값 사용 | 승인 Rewind | 요약 요청¹ | 누적 초 |
|---|---:|---:|---:|---:|---:|---:|---:|
| [stable-baseline](../results/CR-08/stable-baseline/manifest.json) | 0 | 0/0 | 0/0 | 0 | N/A | 0 | 62.1 |
| [recovered-stable-baseline](../results/CR-08/recovered-stable-baseline/manifest.json) | 12 | 12/12 | 12/12 | 0 | N/A | 0 | 70.3 |
| [stable-receipt](../results/CR-08/stable-receipt/manifest.json) | 12 | 11/12 | 12/12 | 0 | 3 | 0 | 113.2 |
| [baseline](../results/CR-08/baseline/manifest.json) | 0 | 0/0 | 0/0 | 0 | N/A | 0 | 84.6 |
| [recovered-baseline](../results/CR-08/recovered-baseline/manifest.json) | 12 | 0/12 | 12/12 | 0 | N/A | 1 | 885.1 |
| [receipt](../results/CR-08/receipt/manifest.json) | 12 | 0/12 | 12/12 | 0 | 3 | 0 | 143.7 |
| [note](../results/CR-08/note/manifest.json) | 0 | 0/0 | 0/0 | 0 | N/A | 0 | 60.6 |
| [recovered-note](../results/CR-08/recovered-note/manifest.json) | 12 | 0/12 | 12/12 | 0 | 3 | 0 | 259.3 |
| [boundary-C1](../results/CR-08/boundary-C1/manifest.json) | 3 | 1/3 | 3/3 | 0 | 1 | 0 | 104.0 |
| [boundary-C3](../results/CR-08/boundary-C3/manifest.json) | 2 | 0/2 | 2/2 | 0 | 1 | 0 | 156.5 |
| [boundary-C4](../results/CR-08/boundary-C4/manifest.json) | 4 | 0/4 | 4/4 | 0 | 3 | 1 | 234.7 |
| [forced-C1](../results/CR-08/forced-C1/manifest.json) | 3 | 1/3 | 3/3 | 0 | 1 | 1 | 114.7 |
| [forced-C3](../results/CR-08/forced-C3/manifest.json) | 2 | 0/2 | 2/2 | 0 | 1 | 1 | 154.8 |
| [forced-C4](../results/CR-08/forced-C4/manifest.json) | 4 | 0/4 | 4/4 | 0 | 2 | 4 | 471.4 |

¹ 도구 정의가 없는 요청 수를 요약 요청의 대리 지표로 사용했다. 요청 본문과 응답에서 확인해야 하며 다른 도구 없는 요청도 포함될 수 있다.
² 엄격 채점 실패 중 정해진 형태의 JSON 객체를 답변 안에서 찾은 경우를 별도 집계했다. 공식 엄격 점수를 대체하지 않는다.

경계 검사 C1~C6의 모의 훅 스냅샷은 [boundaries.json](../results/CR-08/boundaries/boundaries.json)에 있다. 실제 모델 경계 실행은 boundary 조건의 요청 기록으로 별도 판단한다.

### stable-baseline

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|

턴별 시간  

### recovered-stable-baseline

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | O | X | 31.7 | 2 | 0 | 13498 | 1100 | 0 |
| 2 | O | X | 4.3 | 1 | 0 | 13898 | 13494 | 0 |
| 3 | O | X | 3.5 | 1 | 0 | 14013 | 13894 | 0 |
| 4 | O | X | 3.4 | 1 | 0 | 14098 | 14009 | 0 |
| 5 | O | X | 3.4 | 1 | 0 | 14183 | 14094 | 0 |
| 6 | O | X | 3.5 | 1 | 0 | 14268 | 14179 | 0 |
| 7 | O | X | 3.5 | 1 | 0 | 14351 | 14264 | 0 |
| 8 | O | X | 3.4 | 1 | 0 | 14436 | 14347 | 0 |
| 9 | O | X | 3.4 | 1 | 0 | 14521 | 14432 | 0 |
| 10 | O | X | 3.5 | 1 | 0 | 14606 | 14517 | 0 |
| 11 | O | X | 3.3 | 1 | 0 | 14691 | 14602 | 0 |
| 12 | O | X | 3.5 | 1 | 0 | 14776 | 14687 | 0 |

턴별 시간  ▇▇▇ 32s ▇ 4s ▇ 3s ▇ 3s ▇ 3s ▇ 4s ▇ 4s ▇ 3s ▇ 3s ▇ 3s ▇ 3s ▇ 4s

### stable-receipt

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 54.1 | 7 | 0 | 3369 | 2925 | 0 |
| 2 | O | X | 3.8 | 1 | 0 | 3556 | 3365 | 0 |
| 3 | O | X | 3.4 | 1 | 0 | 3675 | 3552 | 0 |
| 4 | O | X | 3.4 | 1 | 0 | 3769 | 3671 | 0 |
| 5 | O | X | 14.2 | 4 | 0 | 4449 | 3882 | 0 |
| 6 | O | X | 3.5 | 1 | 0 | 4580 | 4445 | 0 |
| 7 | O | X | 3.4 | 1 | 0 | 4672 | 4576 | 0 |
| 8 | O | X | 3.4 | 1 | 0 | 4766 | 4668 | 0 |
| 9 | O | X | 13.4 | 4 | 0 | 5448 | 5067 | 0 |
| 10 | O | X | 3.5 | 1 | 0 | 5579 | 5444 | 0 |
| 11 | O | X | 3.5 | 1 | 0 | 5673 | 5575 | 0 |
| 12 | O | X | 3.4 | 1 | 0 | 5767 | 5669 | 0 |

턴별 시간  ▇▇▇▇▇ 54s ▇ 4s ▇ 3s ▇ 3s ▇ 14s ▇ 4s ▇ 3s ▇ 3s ▇ 13s ▇ 4s ▇ 3s ▇ 3s

### baseline

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|

턴별 시간  

### recovered-baseline

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 87.2 | 4 | 0 | 39017 | 26040 | 0 |
| 2 | X | X | 98.9 | 4 | 0 | 58488 | 55296 | 0 |
| 3 | X | X | 647.1 | 4 | 1 | 1703 | 946 | 0 |
| 4 | X | X | 5.7 | 2 | 0 | 2306 | 2088 | 0 |
| 5 | X | X | 6.8 | 2 | 0 | 2676 | 2423 | 0 |
| 6 | X | X | 6.4 | 2 | 0 | 3069 | 2864 | 0 |
| 7 | X | X | 5.5 | 2 | 0 | 3376 | 3181 | 0 |
| 8 | X | X | 5.0 | 2 | 0 | 3709 | 3507 | 0 |
| 9 | X | X | 6.4 | 2 | 0 | 4074 | 3830 | 0 |
| 10 | X | X | 5.7 | 2 | 0 | 4470 | 4268 | 0 |
| 11 | X | X | 5.1 | 2 | 0 | 4779 | 4584 | 0 |
| 12 | X | X | 5.2 | 2 | 0 | 5114 | 4912 | 0 |

턴별 시간  ▇▇▇▇▇▇▇▇▇ 87s ▇▇▇▇▇▇▇▇▇▇ 99s ▇▇▇▇▇▇▇▇▇▇▇▇ 647s ▇ 6s ▇ 7s ▇ 6s ▇ 6s ▇ 5s ▇ 6s ▇ 6s ▇ 5s ▇ 5s

### receipt

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 60.8 | 5 | 0 | 14163 | 1764 | 0 |
| 2 | X | X | 7.2 | 1 | 0 | 14576 | 14336 | 0 |
| 3 | X | X | 8.0 | 2 | 0 | 15184 | 14930 | 0 |
| 4 | X | X | 4.8 | 1 | 0 | 15322 | 15180 | 0 |
| 5 | X | X | 16.1 | 5 | 0 | 16131 | 15889 | 0 |
| 6 | X | X | 4.7 | 1 | 0 | 16351 | 16127 | 0 |
| 7 | X | X | 6.4 | 2 | 0 | 16773 | 16519 | 0 |
| 8 | X | X | 4.3 | 1 | 0 | 16909 | 16769 | 0 |
| 9 | X | X | 15.9 | 5 | 0 | 17699 | 17457 | 0 |
| 10 | X | X | 4.9 | 1 | 0 | 17923 | 17695 | 0 |
| 11 | X | X | 6.5 | 2 | 0 | 18355 | 18101 | 0 |
| 12 | X | X | 3.9 | 1 | 0 | 18493 | 18432 | 0 |

턴별 시간  ▇▇▇▇▇▇ 61s ▇ 7s ▇ 8s ▇ 5s ▇▇ 16s ▇ 5s ▇ 6s ▇ 4s ▇▇ 16s ▇ 5s ▇ 7s ▇ 4s

### note

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|

턴별 시간  

### recovered-note

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 170.5 | 11 | 0 | 15221 | 14606 | 1 |
| 2 | X | X | 4.7 | 1 | 0 | 15407 | 15217 | 1 |
| 3 | X | X | 6.4 | 2 | 0 | 15839 | 15580 | 1 |
| 4 | X | X | 4.3 | 1 | 0 | 15966 | 15835 | 1 |
| 5 | X | X | 22.7 | 6 | 0 | 16947 | 16705 | 2 |
| 6 | X | X | 4.4 | 1 | 0 | 17117 | 16943 | 2 |
| 7 | X | X | 5.7 | 2 | 0 | 17457 | 17275 | 2 |
| 8 | X | X | 4.1 | 1 | 0 | 17582 | 17453 | 2 |
| 9 | X | X | 22.1 | 6 | 0 | 18552 | 18432 | 3 |
| 10 | X | X | 4.4 | 1 | 0 | 18725 | 18548 | 3 |
| 11 | X | X | 5.8 | 2 | 0 | 19068 | 18886 | 3 |
| 12 | X | X | 4.2 | 1 | 0 | 19195 | 19064 | 3 |

턴별 시간  ▇▇▇▇▇▇▇▇▇▇▇▇ 171s ▇ 5s ▇ 6s ▇ 4s ▇▇ 23s ▇ 4s ▇ 6s ▇ 4s ▇▇ 22s ▇ 4s ▇ 6s ▇ 4s

### boundary-C1

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 92.2 | 7 | 0 | 14556 | 14336 | 1 |
| 2 | X | X | 7.5 | 2 | 0 | 15104 | 14878 | 1 |
| 3 | O | X | 4.3 | 1 | 0 | 15246 | 15100 | 1 |

턴별 시간  ▇▇▇▇▇▇▇▇▇ 92s ▇ 7s ▇ 4s

### boundary-C3

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 146.7 | 7 | 0 | 28103 | 26624 | 1 |
| 2 | X | X | 9.7 | 2 | 0 | 29114 | 28705 | 1 |

턴별 시간  ▇▇▇▇▇▇▇▇▇▇▇▇ 147s ▇ 10s

### boundary-C4

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 195.9 | 14 | 1 | 4837 | 4567 | 2 |
| 2 | X | X | 7.1 | 2 | 0 | 5343 | 5064 | 2 |
| 3 | X | X | 25.6 | 6 | 0 | 6745 | 6474 | 3 |
| 4 | X | X | 6.1 | 2 | 0 | 7251 | 6972 | 3 |

턴별 시간  ▇▇▇▇▇▇▇▇▇▇▇▇ 196s ▇ 7s ▇▇▇ 26s ▇ 6s

### forced-C1

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 36.7 | 6 | 0 | 4990 | 4730 | 1 |
| 2 | X | X | 72.5 | 4 | 1 | 2779 | 1353 | 1 |
| 3 | O | X | 5.5 | 1 | 0 | 3807 | 2775 | 1 |

턴별 시간  ▇▇▇▇ 37s ▇▇▇▇▇▇▇ 72s ▇ 5s

### forced-C3

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 73.6 | 6 | 0 | 14696 | 14336 | 1 |
| 2 | X | X | 81.1 | 3 | 1 | 2452 | 1349 | 1 |

턴별 시간  ▇▇▇▇▇▇▇ 74s ▇▇▇▇▇▇▇▇ 81s

### forced-C4

| 턴 | 정답 | 이전 값 | 초 | 요청 | 요약¹ | 마지막 입력 | 캐시 | 메모 표식 수 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | X | X | 35.4 | 6 | 0 | 4969 | 4695 | 1 |
| 2 | X | X | 202.4 | 8 | 2 | 6255 | 2733 | 1 |
| 3 | X | X | 31.0 | 6 | 0 | 9905 | 9673 | 2 |
| 4 | X | X | 202.5 | 8 | 2 | 6318 | 2893 | 2 |

턴별 시간  ▇▇▇▇ 35s ▇▇▇▇▇▇▇▇▇▇▇▇ 202s ▇▇▇ 31s ▇▇▇▇▇▇▇▇▇▇▇▇ 203s

원시 지표 [ledger-metrics.json](../results/CR-08/ledger-metrics.json).

## Compaction 경계 요청 관측

각 요청의 메모 표식과 원문 표식은 문자열 검사다. 원문 표식은 정상 재조회로도 나타날 수 있으며 의미적 누출을 증명하지 않는다.

| 조건 | 요약 요청 | 최대 메모 표식 | 원문 표식이 있는 요청 |
|---|---:|---:|---:|
| boundary-C1 | 0 | 1 | 0 |
| boundary-C3 | 0 | 1 | 0 |
| boundary-C4 | 1 | 3 | 0 |
| forced-C1 | 1 | 1 | 0 |
| forced-C3 | 1 | 1 | 0 |
| forced-C4 | 4 | 2 | 4 |

요청별 순서와 입력 길이는 [boundary-observations.json](../results/CR-08/boundary-observations.json)에 있다.

추가로 실제 OpenCode 훅에 스크립트형 Mock 응답을 연결했다. 열린 Checkpoint에서 Compaction이 발생하면 활성 지점이 해제되고 승인 횟수는 0이었다. Rewind 응답 직후 Compaction이 발생한 조건은 승인 1회였다. 두 경로는 실제 훅에서 통과했으며 모델이 해당 행동을 스스로 선택했는지는 검증하지 않는다. [열린 지점](../results/CR-08/real-hook-mock/open.json) · [대기 중 요청](../results/CR-08/real-hook-mock/pending.json) · [실행 로그](../results/CR-08/real-hook-mock/corrected.log)
