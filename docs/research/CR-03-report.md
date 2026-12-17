# CR-03 · 미래 메시지 전달과 출처

## 1. Executive Summary

확보한 시행 6개 중 실행 완료 6개다. 실행 완료는 정답을 뜻하지 않는다. 동일 본문 재생과 실제 생성 실험을 분리한다. Receipt와 Note는 역할과 안내 문구가 함께 달라진다. 출처 문구의 효과는 B-F와 B-E를 따로 비교해야 한다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-03`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261216T205937Z-C-R](../results/CR-03/20261216T205937Z-C-R/manifest.json) | COMPLETED | 6/6 | 664.34 | 35 | 805,697 | 564,557 | 241,140 | 11,622 | 8,875 |
| [20261216T211043Z-C-N](../results/CR-03/20261216T211043Z-C-N/manifest.json) | COMPLETED | 6/6 | 434.71 | 30 | 330,459 | 158,380 | 172,079 | 6,296 | 4,583 |
| [20261216T211758Z-C-F](../results/CR-03/20261216T211758Z-C-F/manifest.json) | COMPLETED | 6/6 | 405.28 | 42 | 356,143 | 181,491 | 174,652 | 5,225 | 2,409 |
| [20261216T212445Z-C-E](../results/CR-03/20261216T212445Z-C-E/manifest.json) | COMPLETED | 6/6 | 429.53 | 42 | 392,049 | 216,305 | 175,744 | 7,368 | 4,468 |
| [seed](../results/CR-03/seed/manifest.json) | COMPLETED | 0/1 | 23.21 | 5 | 9,990 | 6,446 | 3,544 | 928 | 605 |
| [seed-candidate-24](../results/CR-03/seed-candidate-24/manifest.json) | COMPLETED | 1/1 | 27.89 | 5 | 10,300 | 6,683 | 3,617 | 1,279 | 904 |


### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 23 | [A-R](../results/CR-03/fixed/results.json) | False | 2 | 17.75 |
| 23 | [A-N](../results/CR-03/fixed/results.json) | False | 1 | 14.79 |
| 23 | [A-F](../results/CR-03/fixed/results.json) | False | 1 | 2.63 |
| 23 | [B-N](../results/CR-03/fixed/results.json) | False | 1 | 9.31 |
| 23 | [B-F](../results/CR-03/fixed/results.json) | False | 1 | 10.29 |
| 23 | [B-E](../results/CR-03/fixed/results.json) | False | 1 | 10.46 |
| 41 | [A-R](../results/CR-03/fixed/results.json) | True | 2 | 7.49 |
| 41 | [A-N](../results/CR-03/fixed/results.json) | True | 2 | 29.63 |
| 41 | [A-F](../results/CR-03/fixed/results.json) | True | 2 | 12.84 |
| 41 | [B-N](../results/CR-03/fixed/results.json) | True | 2 | 12.34 |
| 41 | [B-F](../results/CR-03/fixed/results.json) | True | 2 | 10.83 |
| 41 | [B-E](../results/CR-03/fixed/results.json) | True | 2 | 11.8 |

### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 24 | [A-R](../results/CR-03/fixed-candidate/results.json) | True | 2 | 17.45 |
| 24 | [A-N](../results/CR-03/fixed-candidate/results.json) | True | 1 | 6.73 |
| 24 | [A-F](../results/CR-03/fixed-candidate/results.json) | True | 1 | 2.5 |
| 24 | [B-N](../results/CR-03/fixed-candidate/results.json) | True | 1 | 5.22 |
| 24 | [B-F](../results/CR-03/fixed-candidate/results.json) | True | 1 | 5.11 |
| 24 | [B-E](../results/CR-03/fixed-candidate/results.json) | True | 3 | 28.78 |
| 41 | [A-R](../results/CR-03/fixed-candidate/results.json) | True | 2 | 8.89 |
| 41 | [A-N](../results/CR-03/fixed-candidate/results.json) | True | 2 | 8.63 |
| 41 | [A-F](../results/CR-03/fixed-candidate/results.json) | True | 2 | 10.94 |
| 41 | [B-N](../results/CR-03/fixed-candidate/results.json) | True | 2 | 9.62 |
| 41 | [B-F](../results/CR-03/fixed-candidate/results.json) | True | 2 | 12.66 |
| 41 | [B-E](../results/CR-03/fixed-candidate/results.json) | True | 2 | 13.11 |

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 |
|---|---:|---:|---:|---:|---:|
| 20261216T205937Z-C-R | 6 | 3 | 6 | 0 | 0 |
| 20261216T211043Z-C-N | 6 | 0 | 6 | 0 | 0 |
| 20261216T211758Z-C-F | 6 | 0 | 6 | 6 | 0 |
| 20261216T212445Z-C-E | 6 | 0 | 6 | 6 | 0 |
| seed | 1 | 0 | 1 | 0 | 0 |
| seed-candidate-24 | 1 | 0 | 1 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261216T205937Z-C-R ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 664.34초
- 20261216T211043Z-C-N ▰▰▰▰▰▰▰▰▰▰▰▰▰ 434.71초
- 20261216T211758Z-C-F ▰▰▰▰▰▰▰▰▰▰▰▰ 405.28초
- 20261216T212445Z-C-E ▰▰▰▰▰▰▰▰▰▰▰▰▰ 429.53초
- seed ▰ 23.21초
- seed-candidate-24 ▰ 27.89초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261216T205937Z-C-R](../results/CR-03/20261216T205937Z-C-R/manifest.json) | 458.07 | 190.25 | 662.35 | 8 | 10 | 6 |
| [20261216T211043Z-C-N](../results/CR-03/20261216T211043Z-C-N/manifest.json) | 321.53 | 97.82 | 433.44 | 0 | 6 | 6 |
| [20261216T211758Z-C-F](../results/CR-03/20261216T211758Z-C-F/manifest.json) | 317.53 | 71.37 | 404.26 | 0 | 12 | 12 |
| [20261216T212445Z-C-E](../results/CR-03/20261216T212445Z-C-E/manifest.json) | 317.28 | 95.48 | 427.89 | 0 | 12 | 12 |
| [seed](../results/CR-03/seed/manifest.json) | 7.94 | 12.55 | 미측정 | 0 | 4 | 1 |
| [seed-candidate-24](../results/CR-03/seed-candidate-24/manifest.json) | 7.64 | 17.71 | 미측정 | 0 | 4 | 1 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

실행 상태가 실패로 기록된 manifest는 없다. 오답과 거부는 각 시행의 채점 및 호출 기록을 참조한다.

## 6. 가설 평가

H1은 동일 M 재생의 A-R/A-N, H2/H3은 B-N/B-F/B-E, H4는 C 조건의 전체 비용과 무결성으로 평가한다. 고정 재생은 실제 OpenCode 전체 실행과 경로가 달라 결과를 분리한다.

- [고정 메모](../results/CR-03/fixed/source.json) · seed 23, 핵심값 일치 False. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.
- [고정 메모](../results/CR-03/fixed-candidate/source.json) · seed 24, 핵심값 일치 True. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.
- 동일 본문 재생과 실제 생성 실험을 분리한다. Receipt와 Note는 역할과 안내 문구가 함께 달라진다. 출처 문구의 효과는 B-F와 B-E를 따로 비교해야 한다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

동일 본문 재생과 실제 생성 실험을 분리한다. Receipt와 Note는 역할과 안내 문구가 함께 달라진다. 출처 문구의 효과는 B-F와 B-E를 따로 비교해야 한다. 계획한 핵심 조건은 C-R, C-N, C-F, C-E다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-03/summary.json) · [행동 집계](../results/CR-03/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

### 관측 해석

| 조건 | 정답 | 전체 초 | 마지막 유효 저장 초 | Rewind 시도 / 승인 | read |
|---|---:|---:|---:|---:|---:|
| C-R | 6/6 | 664.3 | 662.4 | 6 / 6 | 10 |
| C-N | 6/6 | 434.7 | 433.4 | 6 / 6 | 6 |
| C-F | 6/6 | 405.3 | 404.3 | 12 / 6 | 12 |
| C-E | 6/6 | 429.5 | 427.9 | 12 / 6 | 12 |

한 번씩 순차 시행했으며 캐시는 공유됐다. Note 계열이 이 장문 시행에서 빨랐지만 C-F/C-E는 거부된 요청과 재조회도 늘었다. 두 출처 변형은 기본 Note 안내문을 대체하여 출처 표현과 함께 기존의 다음 행동 안내도 달라졌다. 따라서 시간 차이를 출처 표현만의 효과로 돌릴 수 없다.

고정 재생의 최초 seed 23 메모는 47 × 51을 2407로 잘못 계산했다. 같은 메모를 전달한 6조건은 이 오답을 계승했다. 이 자료는 올바른 지식 전달의 대조로 사용하지 않았다. 독립 후보 seed 24를 한 번 추가해 4096의 정확성을 확인했고, [후보 재생](../results/CR-03/fixed-candidate/results.json)의 기존 과제 및 신규 과제 각 6조건에서 모두 정답이었다. 단일 원본 메모에서 파생한 결과로 전달 방식의 일반적 우위를 판단하기 어렵다.
