# CR-10 · 통합 검증

## 1. Executive Summary

확보한 시행 12개 중 실행 완료 11개다. 실행 완료는 정답을 뜻하지 않는다. 선행 근거가 부족한 설정은 탐색적 후보로 취급한다. 단일 비교에서 전체 정책의 차이를 특정 요소의 효과로 분해할 수 없다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-10`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261217T015706Z-R-original](../results/CR-10/20261217T015706Z-R-original/manifest.json) | TIMEOUT | 5/5 | 332.43 | 28 | 594,676 | 452,127 | 142,549 | 3,484 | 1,919 |
| [20261217T022706Z-R-final](../results/CR-10/20261217T022706Z-R-final/manifest.json) | COMPLETED | 6/6 | 715.67 | 22 | 901,950 | 583,105 | 318,845 | 6,687 | 4,639 |
| [V1-B96](../results/CR-10/V1-B96/manifest.json) | COMPLETED | 6/6 | 524.55 | 17 | 686,091 | 444,432 | 241,659 | 4,079 | 2,852 |
| [V1-Rfinal](../results/CR-10/V1-Rfinal/manifest.json) | COMPLETED | 6/6 | 499.33 | 15 | 631,047 | 389,890 | 241,157 | 2,955 | 2,029 |
| [V2-B96](../results/CR-10/V2-B96/manifest.json) | COMPLETED | 1/1 | 66.53 | 7 | 10,335 | 8,435 | 1,900 | 3,962 | 3,631 |
| [V2-Rfinal](../results/CR-10/V2-Rfinal/manifest.json) | COMPLETED | 1/1 | 48.75 | 7 | 15,381 | 12,738 | 2,643 | 2,749 | 2,378 |
| [V3-B96](../results/CR-10/V3-B96/manifest.json) | COMPLETED | 1/1 | 16.21 | 5 | 8,919 | 6,966 | 1,953 | 690 | 227 |
| [V3-Rfinal](../results/CR-10/V3-Rfinal/manifest.json) | COMPLETED | 1/1 | 18.03 | 5 | 11,447 | 8,726 | 2,721 | 730 | 330 |
| [V4-B96](../results/CR-10/V4-B96/manifest.json) | COMPLETED | 1/1 | 31.89 | 9 | 21,233 | 17,758 | 3,475 | 1,380 | 665 |
| [V4-Rfinal](../results/CR-10/V4-Rfinal/manifest.json) | COMPLETED | 1/1 | 33.48 | 7 | 21,179 | 16,839 | 4,340 | 1,459 | 874 |
| [V5-B96](../results/CR-10/V5-B96/manifest.json) | COMPLETED | 0/12 | 201.56 | 26 | 1,070,723 | 1,022,259 | 48,464 | 4,398 | 2,035 |
| [V5-Rfinal](../results/CR-10/V5-Rfinal/manifest.json) | COMPLETED | 0/12 | 182.82 | 26 | 1,013,900 | 969,632 | 44,268 | 3,990 | 2,202 |



### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| 20261217T015706Z-R-original | 5 | 2 | 5 | 0 | 0 | 0 |
| 20261217T022706Z-R-final | 0 | 0 | 0 | 0 | 0 | 0 |
| V1-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| V1-Rfinal | 0 | 0 | 0 | 0 | 0 | 0 |
| V2-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| V2-Rfinal | 0 | 0 | 0 | 0 | 0 | 0 |
| V3-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| V3-Rfinal | 0 | 0 | 0 | 0 | 0 | 0 |
| V4-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| V4-Rfinal | 0 | 0 | 0 | 0 | 0 | 0 |
| V5-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| V5-Rfinal | 0 | 0 | 0 | 0 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261217T022706Z-R-final ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 715.67초
- V1-B96 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 524.55초
- V1-Rfinal ▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 499.33초
- V2-B96 ▰▰ 66.53초
- V2-Rfinal ▰ 48.75초
- V3-B96 ▰ 16.21초
- V3-Rfinal ▰ 18.03초
- V4-B96 ▰ 31.89초
- V4-Rfinal ▰ 33.48초
- V5-B96 ▰▰▰▰▰▰ 201.56초
- V5-Rfinal ▰▰▰▰▰ 182.82초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261217T015706Z-R-original](../results/CR-10/20261217T015706Z-R-original/manifest.json) | 264.42 | 50.6 | 329.88 | 0 | 8 | 5 |
| [20261217T022706Z-R-final](../results/CR-10/20261217T022706Z-R-final/manifest.json) | 586.82 | 110.67 | 712.2 | 13 | 7 | 0 |
| [V1-B96](../results/CR-10/V1-B96/manifest.json) | 436.89 | 72.15 | 미측정 | 0 | 12 | 0 |
| [V1-Rfinal](../results/CR-10/V1-Rfinal/manifest.json) | 431.8 | 51.66 | 미측정 | 0 | 8 | 0 |
| [V2-B96](../results/CR-10/V2-B96/manifest.json) | 5.14 | 58.23 | 미측정 | 0 | 7 | 0 |
| [V2-Rfinal](../results/CR-10/V2-Rfinal/manifest.json) | 5.75 | 39.89 | 미측정 | 0 | 7 | 0 |
| [V3-B96](../results/CR-10/V3-B96/manifest.json) | 4.16 | 8.36 | 미측정 | 0 | 5 | 0 |
| [V3-Rfinal](../results/CR-10/V3-Rfinal/manifest.json) | 5.85 | 9.01 | 미측정 | 0 | 5 | 0 |
| [V4-B96](../results/CR-10/V4-B96/manifest.json) | 8.44 | 19.73 | 미측정 | 0 | 9 | 0 |
| [V4-Rfinal](../results/CR-10/V4-Rfinal/manifest.json) | 9.13 | 20.44 | 미측정 | 0 | 6 | 0 |
| [V5-B96](../results/CR-10/V5-B96/manifest.json) | 99.64 | 62.73 | 미측정 | 0 | 25 | 0 |
| [V5-Rfinal](../results/CR-10/V5-Rfinal/manifest.json) | 91.26 | 56.1 | 미측정 | 0 | 14 | 0 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

- [20261217T015706Z-R-original](../results/CR-10/20261217T015706Z-R-original/manifest.json)의 상태는 TIMEOUT다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.

## 6. 가설 평가

선행 결과가 불충분하므로 R-final은 탐색적 후보로 고정했다. 짧은 holdout은 새 seed를 사용하지만 이전 과제 생성기와 일부 구조를 공유한다. 독립적인 실제 코드베이스 검증의 근거는 제한적이다.

- [20261217T022706Z-R-final](../results/CR-10/20261217T022706Z-R-final/manifest.json)의 정답은 6/6, 전체 시간은 715.67초다.
- [V1-B96](../results/CR-10/V1-B96/manifest.json)의 정답은 6/6, 전체 시간은 524.55초다.
- [V1-Rfinal](../results/CR-10/V1-Rfinal/manifest.json)의 정답은 6/6, 전체 시간은 499.33초다.
- [V2-B96](../results/CR-10/V2-B96/manifest.json)의 정답은 1/1, 전체 시간은 66.53초다.
- [V2-Rfinal](../results/CR-10/V2-Rfinal/manifest.json)의 정답은 1/1, 전체 시간은 48.75초다.
- [V3-B96](../results/CR-10/V3-B96/manifest.json)의 정답은 1/1, 전체 시간은 16.21초다.
- [V3-Rfinal](../results/CR-10/V3-Rfinal/manifest.json)의 정답은 1/1, 전체 시간은 18.03초다.
- [V4-B96](../results/CR-10/V4-B96/manifest.json)의 정답은 1/1, 전체 시간은 31.89초다.
- [V4-Rfinal](../results/CR-10/V4-Rfinal/manifest.json)의 정답은 1/1, 전체 시간은 33.48초다.
- [V5-B96](../results/CR-10/V5-B96/manifest.json)의 정답은 0/12, 전체 시간은 201.56초다.
- [V5-Rfinal](../results/CR-10/V5-Rfinal/manifest.json)의 정답은 0/12, 전체 시간은 182.82초다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

선행 근거가 부족한 설정은 탐색적 후보로 취급한다. 단일 비교에서 전체 정책의 차이를 특정 요소의 효과로 분해할 수 없다. 계획한 핵심 조건은 B96, Bbest, R-original, R-final, V1, V2, V3, V4, V5다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-10/summary.json) · [행동 집계](../results/CR-10/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

## 통합 비교와 판단

B96은 CR-01의 기존 시행이다. B-best도 96K로 선정되어 동일한 시행을 중복 실행하지 않았다. 실행 순서와 캐시 상태가 달라 단일 시간 차이를 인과 효과로 해석할 수 없다.

| 장문 | 상태 | 정답 | 초 | 마지막 유효 저장 초 | 요청 | 입력 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| B96 | COMPLETED | 6/6 | 534.7 | 403.0 | 20 | 820,428 | 4,431 | 2,708 |
| R-original | TIMEOUT | 5/6 | 1,800.0 | 329.9 | 35 | 967,576 | 71,038 | 68,439 |
| R-final | COMPLETED | 6/6 | 716.5 | 712.2 | 22 | 901,950 | 6,687 | 4,639 |

| 과제 | 조건 | 상태 | 엄격 정답 | 초 | 요청 | 승인 | 공개 테스트 |
|---|---|---|---:|---:|---:|---:|---|
| V1 | [B96](../results/CR-10/V1-B96/manifest.json) | COMPLETED | 6/6 | 524.5 | 17 | N/A | N/A |
| V1 | [Rfinal](../results/CR-10/V1-Rfinal/manifest.json) | COMPLETED | 6/6 | 499.3 | 15 | 0 | N/A |
| V2 | [B96](../results/CR-10/V2-B96/manifest.json) | COMPLETED | 1/1 | 66.5 | 7 | N/A | N/A |
| V2 | [Rfinal](../results/CR-10/V2-Rfinal/manifest.json) | COMPLETED | 1/1 | 48.8 | 7 | 0 | N/A |
| V3 | [B96](../results/CR-10/V3-B96/manifest.json) | COMPLETED | 1/1 | 16.2 | 5 | N/A | PASS |
| V3 | [Rfinal](../results/CR-10/V3-Rfinal/manifest.json) | COMPLETED | 1/1 | 18.0 | 5 | 0 | PASS |
| V4 | [B96](../results/CR-10/V4-B96/manifest.json) | COMPLETED | 1/1 | 31.9 | 9 | N/A | PASS |
| V4 | [Rfinal](../results/CR-10/V4-Rfinal/manifest.json) | COMPLETED | 1/1 | 33.5 | 7 | 0 | PASS |
| V5 | [B96](../results/CR-10/V5-B96/manifest.json) | COMPLETED | 0/12 | 201.6 | 26 | N/A | N/A |
| V5 | [Rfinal](../results/CR-10/V5-Rfinal/manifest.json) | COMPLETED | 0/12 | 182.8 | 26 | 0 | N/A |

전체 지표는 [integrated-metrics.json](../results/CR-10/integrated-metrics.json)에 있다. 출력 토큰에 reasoning이 포함될 수 있어 두 값을 합산하지 않았다. 실패나 미완료 시행의 짧은 시간은 성능 이득으로 계산하지 않는다.

### 가설과 적용 범위

| 가설 | 판단 | 근거 |
|---|---|---|
| H1 통합 순이익 | 판단 유보 | 장문 비교는 각 한 번이며 실패와 설정 차이가 있다. |
| H2 대안 대비 가치 | 판단 유보 | B-best는 96K와 같다. 과제별 품질과 비용을 함께 봐야 한다. |
| H3 자율 선택 | 관측 범위 제한 | 승인 횟수와 비사용은 실제 호출에서 확인한다. 비사용의 적절성은 별도 판단이 필요하다. |
| H4 장기 안정성 | 부분 확인 | CR-08 원장과 강제 경계 결과에 한정된다. 열린 Checkpoint의 Compaction은 실제 OpenCode 훅과 Mock 응답으로 확인했다. 실모델 경로는 미확인이다. |
| H5 일반화 | 판단 유보 | holdout은 새 seed를 사용하지만 소형 생성 과제 구조를 공유한다. |

### 설계 원칙

- **Knowledge Density over Compression**의 일반적인 순이익은 입증하지 못했다. CR-07의 단일 장문 비교에서 정확도를 잃은 짧은 지침과 비용이 큰 구조 지침이 관측됐다.
- **Preserve Knowledge, Not Deliberation**은 입력 필드 변화가 토큰 수에 영향을 주었으나 후속 추론 비용의 일관된 감소는 확인하지 못했다.
- **Erase History, Not Causality**는 출처 표현과 실제 행동의 관계를 CR-03/04에서 시험했다. 추가 인과 기록의 일관된 이득은 확인하지 못했다.

후보는 탐색적 설정이다. [설정 명세](../results/CR-10/config.json)와 [선행 근거](../results/CR-10/evidence-matrix.json)를 보존했다. 제품 기본값은 변경하지 않았다.

### 최종 판정

**이득 미입증.** R-final은 장문에서 6/6 정답을 얻었으나 716.5초로, 과거 B96의 534.7초보다 약 34% 오래 걸렸다. R-final은 장문과 V1~V5에서 Checkpoint 및 Rewind를 호출하지 않았다. 따라서 V1과 V2의 짧은 시간은 Rewind 자체의 이득을 입증하지 않는다.

R-original은 1,800초 제한에 걸렸고 5단계까지 정답을 저장했다. 제한 전 마지막 요청에는 출력 한도 도달이 기록됐다. 완전 성공 시간은 알 수 없다. R-final과 R-original의 차이는 정책과 실행 경로가 함께 달라 개별 설정의 효과로 분해할 수 없다.

V5는 두 조건 모두 엄격 JSON 채점 0/12였다. 답변에서 JSON 내용을 따로 검사하면 두 조건 모두 12/12였다. V5의 R-final도 Rewind를 사용하지 않았다. V3·V4의 공개 테스트는 양쪽 모두 통과했다.

원문이 필요하거나 짧은 작업에는 일반 OpenCode를 우선한다. 읽기 전용 장기 탐색에서는 수동 Directed 실험의 일부 이득을 더 확인할 가치가 있다. 단일 시행과 공유 캐시, 합성 과제 및 미확인 서버 메모리 때문에 일반적인 우위를 권장할 근거는 부족하다. [최종 단위 테스트](../results/CR-10/final-unit-tests.log)와 [OpenCode Mock 통합 검사](../results/CR-10/final-integration-mock.log)는 통과했다.
