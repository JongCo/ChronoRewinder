# CR-02 · 도구 가시성과 KV 캐시

## 1. Executive Summary

확보한 시행 3개 중 실행 완료 3개다. 실행 완료는 정답을 뜻하지 않는다. 고정 입력은 prefix 변화의 기계적 효과를, 장문 조건은 도구 선택과 전체 비용의 합성 효과를 측정한다. 도구 고정이 실행 검사를 완화하지는 않는다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-02`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261216T203126Z-B-DYNAMIC](../results/CR-02/20261216T203126Z-B-DYNAMIC/manifest.json) | COMPLETED | 5/6 | 704.18 | 40 | 923,857 | 621,815 | 302,042 | 6,837 | 4,086 |
| [20261216T204311Z-B-STATIC](../results/CR-02/20261216T204311Z-B-STATIC/manifest.json) | COMPLETED | 6/6 | 809.71 | 40 | 1,779,611 | 1,433,789 | 345,822 | 8,408 | 5,298 |
| [seed](../results/CR-02/seed/manifest.json) | COMPLETED | 0/1 | 45.96 | 8 | 22,375 | 18,475 | 3,900 | 2,242 | 1,885 |


### 고정 입력 캐시 재생

| 목표·조건 | 상태 | 준비/측정 토큰 공통 prefix | 입력 | 적중 | Prefill 초 |
|---|---|---:|---:|---:|---:|
| [32000 HIDE](../results/CR-02/cache/32000-HIDE.json) | COMPLETED | 232 | 31,815 | 0 | 54.38 |
| [32000 KEEP](../results/CR-02/cache/32000-KEEP.json) | COMPLETED | 32,018 | 32,028 | 30,720 | 3.19 |
| [32000 RESTORE](../results/CR-02/cache/32000-RESTORE.json) | COMPLETED | 232 | 32,029 | 1,445 | 52.16 |
| [32000 SMALLKEEP](../results/CR-02/cache/32000-SMALLKEEP.json) | COMPLETED | 31,805 | 31,815 | 30,720 | 2.77 |
| [4000 HIDE](../results/CR-02/cache/4000-HIDE.json) | COMPLETED | 232 | 4,135 | 0 | 6.69 |
| [4000 KEEP](../results/CR-02/cache/4000-KEEP.json) | COMPLETED | 4,338 | 4,348 | 4,096 | 0.82 |
| [4000 RESTORE](../results/CR-02/cache/4000-RESTORE.json) | COMPLETED | 232 | 4,349 | 1,445 | 5.75 |
| [4000 SMALLKEEP](../results/CR-02/cache/4000-SMALLKEEP.json) | COMPLETED | 4,125 | 4,135 | 4,096 | 0.46 |
| [60000 HIDE](../results/CR-02/cache/60000-HIDE.json) | COMPLETED | 232 | 59,817 | 1,235 | 99.5 |
| [60000 KEEP](../results/CR-02/cache/60000-KEEP.json) | COMPLETED | 60,020 | 60,030 | 59,392 | 3.55 |
| [60000 RESTORE](../results/CR-02/cache/60000-RESTORE.json) | COMPLETED | 232 | 60,031 | 1,445 | 99.79 |
| [60000 SMALLKEEP](../results/CR-02/cache/60000-SMALLKEEP.json) | COMPLETED | 59,807 | 59,817 | 59,392 | 4.06 |

prefix는 준비 요청과 측정 요청의 토큰 ID를 직접 비교한 길이다. 고유 표식으로 시행을 구분했으나 서버 캐시 자체는 초기화하지 않았다.

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 |
|---|---:|---:|---:|---:|---:|
| 20261216T203126Z-B-DYNAMIC | 6 | 3 | 3 | 3 | 3 |
| 20261216T204311Z-B-STATIC | 7 | 1 | 0 | 1 | 9 |
| seed | 1 | 0 | 0 | 0 | 1 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261216T203126Z-B-DYNAMIC ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 704.18초
- 20261216T204311Z-B-STATIC ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 809.71초
- seed ▰ 45.96초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261216T203126Z-B-DYNAMIC](../results/CR-02/20261216T203126Z-B-DYNAMIC/manifest.json) | 571.84 | 110.75 | 418.32 | 2 | 12 | 6 |
| [20261216T204311Z-B-STATIC](../results/CR-02/20261216T204311Z-B-STATIC/manifest.json) | 644.78 | 147.11 | 807.86 | 26 | 8 | 1 |
| [seed](../results/CR-02/seed/manifest.json) | 9.55 | 33.62 | 미측정 | 0 | 6 | 0 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

실행 상태가 실패로 기록된 manifest는 없다. 오답과 거부는 각 시행의 채점 및 호출 기록을 참조한다.

## 6. 가설 평가

H1은 고정 입력의 prefix와 서버 적중값을 함께 확인해야 한다. H2와 H4는 장문 B 조건의 정확도·시간·거부 시도를 통해 평가한다. H3은 정적 Mock 회귀 결과로 제한적으로 평가한다. 캐시 재생은 실제 서버 정책의 영향을 받는다.

- H1 · 4,000 입력군의 토큰 prefix는 KEEP 4,338, HIDE 232다. Prefill은 각각 0.82초와 6.69초다.
- H1 · 32,000 입력군의 토큰 prefix는 KEEP 32,018, HIDE 232다. Prefill은 각각 3.19초와 54.38초다.
- H1 · 60,000 입력군의 토큰 prefix는 KEEP 60,020, HIDE 232다. Prefill은 각각 3.55초와 99.5초다.
- H2/H4 · 장문 정확도와 거부 시도는 위 시행 표를 함께 봐야 한다. 단일 순차 시행으로 전체 효율의 일반적 개선은 판단 유보다.
- H3 · 정적 정책의 Mock 검사는 CR-00 사전 점검 로그에 있다. 이 검사는 모델의 판단 품질을 측정하지 않는다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

고정 입력은 prefix 변화의 기계적 효과를, 장문 조건은 도구 선택과 전체 비용의 합성 효과를 측정한다. 도구 고정이 실행 검사를 완화하지는 않는다. 계획한 핵심 조건은 B-DYNAMIC, B-STATIC다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-02/summary.json) · [행동 집계](../results/CR-02/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

### 해석

고정 입력 H1은 지지된다. 32K에서 도구를 숨긴 경우 prefix가 232토큰으로 줄고 Prefill은 KEEP 3.19초, HIDE 54.38초였다. 60K에서도 3.55초와 99.50초였다. 캐시 적중이 prefix보다 큰 사례도 있어 서버의 캐시 집계와 토큰화 경로를 동일시할 수 없다.

장문 B-DYNAMIC은 5/6, 704.18초였고 B-STATIC은 6/6, 809.71초였다. Dynamic은 Rewind 6회 시도 중 3회 승인, Static은 1회 시도와 0회 승인이었다. Static은 전체 시간이 더 길었으며 성공률도 달라 H2의 전체 비용 절감은 입증되지 않았다. 각 조건 1회여서 행동 차이의 원인을 가시성 하나로 확정할 수 없다. 실행 검사 자체의 상태 전이 회귀는 [정적 Mock](../results/CR-00/preflight/static-mock-corrected.log)에서 통과했다.
