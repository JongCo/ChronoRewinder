# CR-09 · 작업 유형별 실용성

## 1. Executive Summary

확보한 시행 12개 중 실행 완료 12개다. 실행 완료는 정답을 뜻하지 않는다. 코드 분석, 수정, 기능 구현, 원문 의존 과제의 결과를 구분한다. 제한된 합성 코드와 도구 환경은 실제 대규모 저장소를 대표하지 않는다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-09`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [analysis-B96](../results/CR-09/analysis-B96/manifest.json) | COMPLETED | 0/1 | 44.71 | 5 | 6,914 | 5,139 | 1,775 | 2,556 | 2,257 |
| [analysis-Bsmall](../results/CR-09/analysis-Bsmall/manifest.json) | COMPLETED | 1/1 | 25.97 | 6 | 8,652 | 6,848 | 1,804 | 1,340 | 1,046 |
| [analysis-Rauto](../results/CR-09/analysis-Rauto/manifest.json) | COMPLETED | 1/1 | 26.45 | 6 | 11,941 | 10,809 | 1,132 | 1,410 | 1,111 |
| [feature-B96](../results/CR-09/feature-B96/manifest.json) | COMPLETED | 1/1 | 16.04 | 5 | 8,847 | 6,655 | 2,192 | 655 | 221 |
| [feature-Bsmall](../results/CR-09/feature-Bsmall/manifest.json) | COMPLETED | 1/1 | 16.99 | 5 | 8,871 | 6,668 | 2,203 | 655 | 230 |
| [feature-Rauto](../results/CR-09/feature-Rauto/manifest.json) | COMPLETED | 1/1 | 19.38 | 6 | 14,028 | 11,140 | 2,888 | 789 | 350 |
| [fix-B96](../results/CR-09/fix-B96/manifest.json) | COMPLETED | 1/1 | 18.78 | 7 | 12,826 | 10,604 | 2,222 | 783 | 321 |
| [fix-Bsmall](../results/CR-09/fix-Bsmall/manifest.json) | COMPLETED | 1/1 | 17.72 | 6 | 10,696 | 8,610 | 2,086 | 703 | 301 |
| [fix-Rauto](../results/CR-09/fix-Rauto/manifest.json) | COMPLETED | 1/1 | 18.92 | 6 | 13,923 | 11,115 | 2,808 | 706 | 271 |
| [source-B96](../results/CR-09/source-B96/manifest.json) | COMPLETED | 1/1 | 35.13 | 9 | 21,811 | 19,217 | 2,594 | 1,636 | 920 |
| [source-Bsmall](../results/CR-09/source-Bsmall/manifest.json) | COMPLETED | 1/1 | 41.49 | 8 | 19,724 | 16,901 | 2,823 | 2,057 | 1,239 |
| [source-Rauto](../results/CR-09/source-Rauto/manifest.json) | COMPLETED | 1/1 | 44.89 | 15 | 51,304 | 46,381 | 4,923 | 1,990 | 987 |



### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| analysis-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| analysis-Bsmall | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| analysis-Rauto | 0 | 0 | 0 | 0 | 0 | 0 |
| feature-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| feature-Bsmall | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| feature-Rauto | 0 | 0 | 0 | 0 | 0 | 0 |
| fix-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| fix-Bsmall | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| fix-Rauto | 0 | 0 | 0 | 0 | 0 | 0 |
| source-B96 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| source-Bsmall | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| source-Rauto | 0 | 0 | 0 | 0 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- analysis-B96 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 44.71초
- analysis-Bsmall ▰▰▰▰▰▰▰▰▰▰▰▰ 25.97초
- analysis-Rauto ▰▰▰▰▰▰▰▰▰▰▰▰ 26.45초
- feature-B96 ▰▰▰▰▰▰▰ 16.04초
- feature-Bsmall ▰▰▰▰▰▰▰▰ 16.99초
- feature-Rauto ▰▰▰▰▰▰▰▰▰ 19.38초
- fix-B96 ▰▰▰▰▰▰▰▰ 18.78초
- fix-Bsmall ▰▰▰▰▰▰▰▰ 17.72초
- fix-Rauto ▰▰▰▰▰▰▰▰ 18.92초
- source-B96 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 35.13초
- source-Bsmall ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 41.49초
- source-Rauto ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 44.89초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [analysis-B96](../results/CR-09/analysis-B96/manifest.json) | 4.1 | 38.09 | 미측정 | 0 | 6 | 0 |
| [analysis-Bsmall](../results/CR-09/analysis-Bsmall/manifest.json) | 4.73 | 18.67 | 미측정 | 0 | 6 | 0 |
| [analysis-Rauto](../results/CR-09/analysis-Rauto/manifest.json) | 3.94 | 19.87 | 미측정 | 0 | 6 | 0 |
| [feature-B96](../results/CR-09/feature-B96/manifest.json) | 4.56 | 8.8 | 미측정 | 0 | 5 | 0 |
| [feature-Bsmall](../results/CR-09/feature-Bsmall/manifest.json) | 4.77 | 9.38 | 미측정 | 0 | 5 | 0 |
| [feature-Rauto](../results/CR-09/feature-Rauto/manifest.json) | 6.04 | 10.67 | 미측정 | 0 | 6 | 0 |
| [fix-B96](../results/CR-09/fix-B96/manifest.json) | 5.56 | 10.41 | 미측정 | 0 | 6 | 0 |
| [fix-Bsmall](../results/CR-09/fix-Bsmall/manifest.json) | 4.5 | 10.38 | 미측정 | 0 | 6 | 0 |
| [fix-Rauto](../results/CR-09/fix-Rauto/manifest.json) | 5.94 | 10.19 | 미측정 | 0 | 6 | 0 |
| [source-B96](../results/CR-09/source-B96/manifest.json) | 7.79 | 24.22 | 미측정 | 0 | 9 | 0 |
| [source-Bsmall](../results/CR-09/source-Bsmall/manifest.json) | 7.79 | 30.73 | 미측정 | 0 | 9 | 0 |
| [source-Rauto](../results/CR-09/source-Rauto/manifest.json) | 13.8 | 27.6 | 미측정 | 0 | 18 | 0 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

실행 상태가 실패로 기록된 manifest는 없다. 오답과 거부는 각 시행의 채점 및 호출 기록을 참조한다.

## 6. 가설 평가

분석·수정·기능·원문 의존 과제는 독립 채점했다. 수정 코드는 제한된 산술식 문법만 허용해 안전하게 검증했다. 실제 대규모 저장소와 테스트 실행을 포함한 개발 작업으로 일반화할 수 없다.

- [analysis-B96](../results/CR-09/analysis-B96/manifest.json)의 정답은 0/1, 전체 시간은 44.71초다.
- [analysis-Bsmall](../results/CR-09/analysis-Bsmall/manifest.json)의 정답은 1/1, 전체 시간은 25.97초다.
- [analysis-Rauto](../results/CR-09/analysis-Rauto/manifest.json)의 정답은 1/1, 전체 시간은 26.45초다.
- [feature-B96](../results/CR-09/feature-B96/manifest.json)의 정답은 1/1, 전체 시간은 16.04초다.
- [feature-Bsmall](../results/CR-09/feature-Bsmall/manifest.json)의 정답은 1/1, 전체 시간은 16.99초다.
- [feature-Rauto](../results/CR-09/feature-Rauto/manifest.json)의 정답은 1/1, 전체 시간은 19.38초다.
- [fix-B96](../results/CR-09/fix-B96/manifest.json)의 정답은 1/1, 전체 시간은 18.78초다.
- [fix-Bsmall](../results/CR-09/fix-Bsmall/manifest.json)의 정답은 1/1, 전체 시간은 17.72초다.
- [fix-Rauto](../results/CR-09/fix-Rauto/manifest.json)의 정답은 1/1, 전체 시간은 18.92초다.
- [source-B96](../results/CR-09/source-B96/manifest.json)의 정답은 1/1, 전체 시간은 35.13초다.
- [source-Bsmall](../results/CR-09/source-Bsmall/manifest.json)의 정답은 1/1, 전체 시간은 41.49초다.
- [source-Rauto](../results/CR-09/source-Rauto/manifest.json)의 정답은 1/1, 전체 시간은 44.89초다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

코드 분석, 수정, 기능 구현, 원문 의존 과제의 결과를 구분한다. 제한된 합성 코드와 도구 환경은 실제 대규모 저장소를 대표하지 않는다. 계획한 핵심 조건은 analysis, fix, feature, source다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-09/summary.json) · [행동 집계](../results/CR-09/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

## 작업 유형별 실제 산출물 분석

한 조건당 한 번 실행했다. Bsmall은 CR-01에서 선정한 한도다. 짧은 과제에서 한도가 작동하지 않으면 B96과 차이가 거의 없다.

| 과제 | 조건 | 정답 | 초 | 승인 | 조회 | 공개 테스트 |
|---|---|---:|---:|---:|---:|---|
| analysis | [B96](../results/CR-09/analysis-B96/manifest.json) | 0/1 | 44.7 | N/A | 6 | N/A |
| analysis | [Bsmall](../results/CR-09/analysis-Bsmall/manifest.json) | 1/1 | 26.0 | N/A | 6 | N/A |
| analysis | [Rauto](../results/CR-09/analysis-Rauto/manifest.json) | 1/1 | 26.4 | 0 | 6 | N/A |
| fix | [B96](../results/CR-09/fix-B96/manifest.json) | 1/1 | 18.8 | N/A | 6 | PASS |
| fix | [Bsmall](../results/CR-09/fix-Bsmall/manifest.json) | 1/1 | 17.7 | N/A | 6 | PASS |
| fix | [Rauto](../results/CR-09/fix-Rauto/manifest.json) | 1/1 | 18.9 | 0 | 6 | PASS |
| feature | [B96](../results/CR-09/feature-B96/manifest.json) | 1/1 | 16.0 | N/A | 5 | PASS |
| feature | [Bsmall](../results/CR-09/feature-Bsmall/manifest.json) | 1/1 | 17.0 | N/A | 5 | PASS |
| feature | [Rauto](../results/CR-09/feature-Rauto/manifest.json) | 1/1 | 19.4 | 0 | 6 | PASS |
| source | [B96](../results/CR-09/source-B96/manifest.json) | 1/1 | 35.1 | N/A | 9 | PASS |
| source | [Bsmall](../results/CR-09/source-Bsmall/manifest.json) | 1/1 | 41.5 | N/A | 9 | PASS |
| source | [Rauto](../results/CR-09/source-Rauto/manifest.json) | 1/1 | 44.9 | 0 | 18 | PASS |

공개 테스트는 고정된 Node 테스트다. 제한된 산술식과 import 문법을 통과한 산출물만 실행했다. 추가 채점은 여러 계수와 입력값을 검사한다. 각 수정 diff는 해당 폴더의 solution.diff에 있다.

분석 과제는 작은 서비스 모듈의 호출 관계와 오류 경로를 묻는다. 수정·기능·원문 의존 과제는 독립적인 소형 저장소에서 solution.js를 수정한다. 실제 대규모 저장소, 일반 셸 및 임의 테스트 실행을 대표하지 않는다.

### 적용 범위

| 상황 | 관측에 근거한 판단 |
|---|---|
| 짧은 분석·수정 | 승인된 Rewind가 없다면 시간 차이를 Rewind 효과로 해석할 수 없다. |
| 읽기 전용 장기 탐색 | CR-07의 장문 결과는 조건에 따라 이득과 큰 비용을 모두 보였다. |
| 원문 의존 수정 | 변경 후 원문 재조회는 정상 동작이다. 고정 과제 한 건으로 일반 정책을 결정할 수 없다. |

[작업별 계측](../results/CR-09/workload-metrics.json) · [Mock 공개 테스트 도구 검증](../results/CR-09-code-mock.log)
