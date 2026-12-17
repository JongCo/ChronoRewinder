# CR-04 · 과거 행동 이력의 영향

## 1. Executive Summary

확보한 시행 9개 중 실행 완료 9개다. 실행 완료는 정답을 뜻하지 않는다. 고정 이력에서 과거 조회의 인과 기록을 추가했을 때의 차이와 실제 장문 작업을 구분한다. 서로 다른 과제 및 위치에 따른 교란은 별도 대조가 필요하다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-04`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261216T214906Z-E-R](../results/CR-04/20261216T214906Z-E-R/manifest.json) | COMPLETED | 3/6 | 248.13 | 29 | 202,203 | 113,471 | 88,732 | 4,002 | 2,303 |
| [20261216T215315Z-E-N](../results/CR-04/20261216T215315Z-E-N/manifest.json) | COMPLETED | 6/6 | 485.04 | 31 | 395,847 | 219,100 | 176,747 | 9,385 | 7,585 |
| [20261216T220121Z-E-C](../results/CR-04/20261216T220121Z-E-C/manifest.json) | COMPLETED | 6/6 | 591.03 | 34 | 949,038 | 714,028 | 235,010 | 8,309 | 5,689 |
| [20261216T221113Z-B-Permuted](../results/CR-04/20261216T221113Z-B-Permuted/manifest.json) | COMPLETED | 6/6 | 783.46 | 32 | 1,109,575 | 937,870 | 171,705 | 40,995 | 39,213 |
| [20261216T222418Z-B-Causal](../results/CR-04/20261216T222418Z-B-Causal/manifest.json) | COMPLETED | 2/6 | 157.09 | 26 | 147,493 | 88,495 | 58,998 | 2,757 | 1,170 |
| [20261216T222656Z-B-Fresh](../results/CR-04/20261216T222656Z-B-Fresh/manifest.json) | COMPLETED | 6/6 | 490.72 | 39 | 300,644 | 100,258 | 200,386 | 7,681 | 5,634 |
| [reject-seed](../results/CR-04/reject-seed/manifest.json) | COMPLETED | 0/1 | 46.2 | 6 | 15,275 | 12,607 | 2,668 | 2,261 | 1,645 |
| [seed](../results/CR-04/seed/manifest.json) | COMPLETED | 1/1 | 26.45 | 5 | 10,072 | 7,239 | 2,833 | 1,154 | 819 |
| [seed2](../results/CR-04/seed2/manifest.json) | COMPLETED | 1/1 | 26.81 | 5 | 10,285 | 7,916 | 2,369 | 1,186 | 791 |


### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 41 | [A-R](../results/CR-04/causal-replay/results.json) | True | 3 | 10.18 |
| 41 | [A-C](../results/CR-04/causal-replay/results.json) | True | 3 | 9.48 |
| 41 | [A-N](../results/CR-04/causal-replay/results.json) | False | 1 | 51.59 |
| 41 | [A-F](../results/CR-04/causal-replay/results.json) | True | 3 | 12.01 |
| 41 | [A-0](../results/CR-04/causal-replay/results.json) | False | 3 | 44.5 |
| 42 | [A-R](../results/CR-04/causal-replay/results.json) | True | 3 | 10.53 |
| 42 | [A-C](../results/CR-04/causal-replay/results.json) | True | 3 | 10.29 |
| 42 | [A-N](../results/CR-04/causal-replay/results.json) | True | 4 | 74.6 |
| 42 | [A-F](../results/CR-04/causal-replay/results.json) | True | 3 | 12.86 |
| 42 | [A-0](../results/CR-04/causal-replay/results.json) | True | 6 | 35.71 |
| 43 | [A-R](../results/CR-04/causal-replay/results.json) | True | 3 | 9.25 |
| 43 | [A-C](../results/CR-04/causal-replay/results.json) | True | 3 | 10.59 |
| 43 | [A-N](../results/CR-04/causal-replay/results.json) | False | 1 | 15.47 |
| 43 | [A-F](../results/CR-04/causal-replay/results.json) | True | 3 | 12.14 |
| 43 | [A-0](../results/CR-04/causal-replay/results.json) | True | 6 | 47.56 |

### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 41 | [A-R](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.3 |
| 41 | [A-C](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.81 |
| 41 | [A-N](../results/CR-04/causal-replay2/results.json) | True | 3 | 12.3 |
| 41 | [A-F](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.98 |
| 41 | [A-0](../results/CR-04/causal-replay2/results.json) | True | 7 | 73.15 |
| 42 | [A-R](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.17 |
| 42 | [A-C](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.32 |
| 42 | [A-N](../results/CR-04/causal-replay2/results.json) | True | 3 | 11.89 |
| 42 | [A-F](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.28 |
| 42 | [A-0](../results/CR-04/causal-replay2/results.json) | False | 8 | 40.28 |
| 43 | [A-R](../results/CR-04/causal-replay2/results.json) | True | 3 | 9.09 |
| 43 | [A-C](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.06 |
| 43 | [A-N](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.96 |
| 43 | [A-F](../results/CR-04/causal-replay2/results.json) | True | 3 | 10.75 |
| 43 | [A-0](../results/CR-04/causal-replay2/results.json) | True | 6 | 47.94 |

### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 미기록 | [C-Raw](../results/CR-04/rejection/results.json) | False | 5 | 41.91 |
| 미기록 | [C-Mark](../results/CR-04/rejection/results.json) | False | 5 | 36.9 |
| 미기록 | [C-Redact](../results/CR-04/rejection/results.json) | False | 2 | 35.56 |

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 |
|---|---:|---:|---:|---:|---:|
| 20261216T214906Z-E-R | 6 | 3 | 6 | 0 | 0 |
| 20261216T215315Z-E-N | 6 | 0 | 6 | 0 | 0 |
| 20261216T220121Z-E-C | 6 | 3 | 6 | 0 | 0 |
| 20261216T221113Z-B-Permuted | 6 | 0 | 6 | 0 | 0 |
| 20261216T222418Z-B-Causal | 6 | 4 | 6 | 0 | 0 |
| 20261216T222656Z-B-Fresh | 6 | 0 | 1 | 0 | 0 |
| reject-seed | 1 | 1 | 0 | 1 | 0 |
| seed | 1 | 0 | 1 | 0 | 0 |
| seed2 | 1 | 0 | 1 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261216T214906Z-E-R ▰▰▰▰▰▰ 248.13초
- 20261216T215315Z-E-N ▰▰▰▰▰▰▰▰▰▰▰▰ 485.04초
- 20261216T220121Z-E-C ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 591.03초
- 20261216T221113Z-B-Permuted ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 783.46초
- 20261216T222418Z-B-Causal ▰▰▰▰ 157.09초
- 20261216T222656Z-B-Fresh ▰▰▰▰▰▰▰▰▰▰▰▰▰ 490.72초
- reject-seed ▰ 46.2초
- seed ▰ 26.45초
- seed2 ▰ 26.81초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261216T214906Z-E-R](../results/CR-04/20261216T214906Z-E-R/manifest.json) | 173.25 | 59.38 | 216.01 | 0 | 5 | 6 |
| [20261216T215315Z-E-N](../results/CR-04/20261216T215315Z-E-N/manifest.json) | 326.81 | 142.54 | 483.21 | 0 | 7 | 6 |
| [20261216T220121Z-E-C](../results/CR-04/20261216T220121Z-E-C/manifest.json) | 439.38 | 134.85 | 424.34 | 1 | 9 | 6 |
| [20261216T221113Z-B-Permuted](../results/CR-04/20261216T221113Z-B-Permuted/manifest.json) | 320.83 | 445.6 | 782.04 | 0 | 7 | 6 |
| [20261216T222418Z-B-Causal](../results/CR-04/20261216T222418Z-B-Causal/manifest.json) | 109 | 32.79 | 118.16 | 0 | 2 | 6 |
| [20261216T222656Z-B-Fresh](../results/CR-04/20261216T222656Z-B-Fresh/manifest.json) | 357.54 | 117.07 | 489.26 | 0 | 15 | 6 |
| [reject-seed](../results/CR-04/reject-seed/manifest.json) | 7.34 | 36.3 | 미측정 | 0 | 4 | 1 |
| [seed](../results/CR-04/seed/manifest.json) | 6.44 | 17.57 | 미측정 | 0 | 4 | 1 |
| [seed2](../results/CR-04/seed2/manifest.json) | 5.78 | 18.37 | 미측정 | 0 | 4 | 1 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

실행 상태가 실패로 기록된 manifest는 없다. 오답과 거부는 각 시행의 채점 및 호출 기록을 참조한다.

## 6. 가설 평가

A-R/A-C는 인과 기록 노출의 비교다. A-N과 A-F는 구조와 길이도 달라진다. 순서 변경에서는 단계 번호와 과제 정체성이 완전히 분리되지 않을 수 있다. C 조건은 실제 거부 기록이 있을 때만 해석한다.

- [고정 메모](../results/CR-04/causal-replay/source.json) · seed 29, 핵심값 일치 True. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.
- [고정 메모](../results/CR-04/causal-replay2/source.json) · seed 30, 핵심값 일치 True. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.
- 고정 이력에서 과거 조회의 인과 기록을 추가했을 때의 차이와 실제 장문 작업을 구분한다. 서로 다른 과제 및 위치에 따른 교란은 별도 대조가 필요하다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

고정 이력에서 과거 조회의 인과 기록을 추가했을 때의 차이와 실제 장문 작업을 구분한다. 서로 다른 과제 및 위치에 따른 교란은 별도 대조가 필요하다. 계획한 핵심 조건은 E-R, E-N, E-C다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-04/summary.json) · [행동 집계](../results/CR-04/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

### 관측 해석

두 실제 과거 이력 × 세 신규 목표의 재생에서 A-R과 A-C는 각각 6/6 정답이었다. 두 조건 모두 체크포인트 뒤 첫 호출은 read였다. A-N은 4/6, A-F는 6/6, A-0은 4/6이었다. A-N 첫 이력에서 두 과제는 Checkpoint 뒤 호출을 확보하지 못했다. 원래의 모방 가설을 지지하는 조회 전 Rewind 증가는 핵심 A-R/A-C 비교에서 관측되지 않았다. 재생은 도구 결과를 모사한 직접 API 호출이며 독립 세션 반복과 동등하지 않다.

거부 메모의 C-Raw/C-Mark/C-Redact는 엄격 JSON 형식 채점에서 모두 실패했다. 사후에 코드 블록의 내용만 별도로 채점하면 각각 오답, 정답, 정답이었다. C-Raw의 line=12는 실제 13이다. 한 실패 기록의 세 재생이므로 오염의 인과 증거로 확정할 수 없다. [사후 내용 채점](../results/CR-04/rejection/postgrade.json)

| 장문 | 정답 | 초 |
|---|---:|---:|
| E-R | 3/6 | 248.1 |
| E-N | 6/6 | 485.0 |
| E-C | 6/6 | 591.0 |
| B-Permuted | 6/6 | 783.5 |
| B-Causal | 2/6 | 157.1 |

B-Causal은 2·3·5·6단계에서 실제 read 없이 Rewind와 저장을 진행했다. 해당 구성은 requireRead가 꺼져 있었다. 짧은 종료 시간은 정답을 유지한 절감이 아니다. 순서와 캐시가 함께 달라져 인과 기록의 일반 효과를 확정할 수 없다. [B-Causal 호출별 산출물](../results/CR-04/20261216T222418Z-B-Causal/events.json)

B-Fresh는 각 단계에 공통 보정값을 다시 제공하고 새 세션으로 실행했다. 6/6, 490.72초였다. 기존 연속 세션과 요청량 및 캐시가 달라 순서 효과만의 비교로 해석할 수 없다.
