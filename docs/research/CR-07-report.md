# CR-07 · 지식 밀도와 추론 비용

## 1. Executive Summary

확보한 시행 12개 중 실행 완료 11개다. 실행 완료는 정답을 뜻하지 않는다. 입력에서 제거한 reasoning과 새로 생성한 reasoning은 별개다. 고정 메모 재생은 메모 작성 비용을 포함하지 않는다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-07`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261217T001459Z-C0](../results/CR-07/20261217T001459Z-C0/manifest.json) | COMPLETED | 6/6 | 600.77 | 21 | 880,393 | 592,626 | 287,767 | 3,844 | 2,259 |
| [20261217T002501Z-C1](../results/CR-07/20261217T002501Z-C1/manifest.json) | COMPLETED | 6/6 | 422.62 | 34 | 682,558 | 510,013 | 172,545 | 6,366 | 4,464 |
| [20261217T003205Z-C2](../results/CR-07/20261217T003205Z-C2/manifest.json) | COMPLETED | 3/6 | 244.99 | 28 | 215,046 | 126,087 | 88,959 | 4,890 | 3,232 |
| [20261217T003611Z-C3](../results/CR-07/20261217T003611Z-C3/manifest.json) | COMPLETED | 6/6 | 1,092.15 | 37 | 910,887 | 639,483 | 271,404 | 41,967 | 39,305 |
| [diagnostic-C0](../results/CR-07/diagnostic-C0/manifest.json) | COMPLETED | 0/1 | 7.38 | 2 | 2,436 | 1,107 | 1,329 | 284 | 160 |
| [diagnostic-C1](../results/CR-07/diagnostic-C1/manifest.json) | COMPLETED | 0/1 | 21.38 | 6 | 11,161 | 8,580 | 2,581 | 1,092 | 529 |
| [diagnostic-C2](../results/CR-07/diagnostic-C2/manifest.json) | COMPLETED | 0/1 | 19.41 | 5 | 8,828 | 6,518 | 2,310 | 825 | 455 |
| [diagnostic-C3](../results/CR-07/diagnostic-C3/manifest.json) | COMPLETED | 0/1 | 18.42 | 7 | 13,333 | 10,787 | 2,546 | 850 | 323 |
| [source-C0](../results/CR-07/source-C0/manifest.json) | COMPLETED | 1/1 | 11.99 | 2 | 3,054 | 1,104 | 1,950 | 514 | 401 |
| [source-C1](../results/CR-07/source-C1/manifest.json) | FAILED | 0/0 | 368.86 | 2 | 3,024 | 1,415 | 1,609 | 187 | 80 |
| [source-C2](../results/CR-07/source-C2/manifest.json) | COMPLETED | 1/1 | 31.03 | 5 | 10,112 | 6,564 | 3,548 | 1,451 | 1,038 |
| [source-C3](../results/CR-07/source-C3/manifest.json) | COMPLETED | 1/1 | 32.47 | 5 | 10,230 | 6,777 | 3,453 | 1,541 | 1,132 |


### 고정 이력 재생

| 과제 seed | 조건 | 정답 | 요청 | 초 |
|---:|---|---|---:|---:|
| 24 | [A0-full](../results/CR-07/factorial/results.json) | True | 4 | 31.13 |
| 24 | [A1-conclusion](../results/CR-07/factorial/results.json) | True | 3 | 23.2 |
| 24 | [A2-evidence](../results/CR-07/factorial/results.json) | True | 1 | 13.3 |
| 24 | [A3-structured](../results/CR-07/factorial/results.json) | True | 2 | 54.39 |
| 24 | [A4-extended](../results/CR-07/factorial/results.json) | True | 1 | 4.38 |
| 24 | [B00](../results/CR-07/factorial/results.json) | True | 4 | 15.99 |
| 24 | [B01](../results/CR-07/factorial/results.json) | True | 1 | 3.2 |
| 24 | [B10](../results/CR-07/factorial/results.json) | False | 1 | 42.28 |
| 24 | [B11](../results/CR-07/factorial/results.json) | True | 1 | 9.71 |

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| 20261217T001459Z-C0 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| 20261217T002501Z-C1 | 6 | 2 | 6 | 0 | 0 | 0 |
| 20261217T003205Z-C2 | 6 | 3 | 6 | 0 | 0 | 0 |
| 20261217T003611Z-C3 | 6 | 1 | 6 | 0 | 0 | 0 |
| diagnostic-C0 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| diagnostic-C1 | 1 | 0 | 1 | 1 | 0 | 0 |
| diagnostic-C2 | 1 | 0 | 1 | 0 | 0 | 0 |
| diagnostic-C3 | 2 | 0 | 1 | 1 | 0 | 0 |
| source-C0 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| source-C1 | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| source-C2 | 1 | 0 | 1 | 0 | 0 | 0 |
| source-C3 | 1 | 0 | 1 | 0 | 0 | 0 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261217T001459Z-C0 ▰▰▰▰▰▰▰▰▰▰▰ 600.77초
- 20261217T002501Z-C1 ▰▰▰▰▰▰▰▰ 422.62초
- 20261217T003205Z-C2 ▰▰▰▰ 244.99초
- 20261217T003611Z-C3 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 1,092.15초
- diagnostic-C0 ▰ 7.38초
- diagnostic-C1 ▰ 21.38초
- diagnostic-C2 ▰ 19.41초
- diagnostic-C3 ▰ 18.42초
- source-C0 ▰ 11.99초
- source-C2 ▰ 31.03초
- source-C3 ▰ 32.47초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261217T001459Z-C0](../results/CR-07/20261217T001459Z-C0/manifest.json) | 521.32 | 64.19 | 472.51 | 12 | 6 | 0 |
| [20261217T002501Z-C1](../results/CR-07/20261217T002501Z-C1/manifest.json) | 314.49 | 92.18 | 420.22 | 0 | 10 | 6 |
| [20261217T003205Z-C2](../results/CR-07/20261217T003205Z-C2/manifest.json) | 162.95 | 66.73 | 211.06 | 0 | 4 | 6 |
| [20261217T003611Z-C3](../results/CR-07/20261217T003611Z-C3/manifest.json) | 499.18 | 574.62 | 1,089.42 | 9 | 11 | 6 |
| [diagnostic-C0](../results/CR-07/diagnostic-C0/manifest.json) | 2.1 | 2.94 | 미측정 | 0 | 2 | 0 |
| [diagnostic-C1](../results/CR-07/diagnostic-C1/manifest.json) | 5.63 | 13.22 | 미측정 | 0 | 4 | 2 |
| [diagnostic-C2](../results/CR-07/diagnostic-C2/manifest.json) | 4.8 | 12.04 | 미측정 | 0 | 4 | 1 |
| [diagnostic-C3](../results/CR-07/diagnostic-C3/manifest.json) | 5.44 | 10.31 | 미측정 | 0 | 4 | 2 |
| [source-C0](../results/CR-07/source-C0/manifest.json) | 3.2 | 6.39 | 미측정 | 0 | 2 | 0 |
| [source-C1](../results/CR-07/source-C1/manifest.json) | 2.46 | 2.02 | 미측정 | 0 | 2 | 0 |
| [source-C2](../results/CR-07/source-C2/manifest.json) | 7.19 | 21.23 | 미측정 | 0 | 4 | 1 |
| [source-C3](../results/CR-07/source-C3/manifest.json) | 6.92 | 23.09 | 미측정 | 0 | 4 | 1 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

- [source-C1](../results/CR-07/source-C1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.

## 6. 가설 평가

A의 메모는 실제 M에서 문장만 추출한 재생이며 문장 선택이 의도한 지식 단위를 완전히 보장하지 않는다. B의 reasoning 필드가 없다면 2×2는 실행 불가다. C에서 메모 작성 비용과 전체 성공 여부를 함께 비교한다.

- [고정 메모](../results/CR-07/factorial/source.json) · seed 24, 핵심값 일치 True. 불일치 메모의 재생은 정확한 지식 전달 효과를 검증하지 못한다.
- 입력에서 제거한 reasoning과 새로 생성한 reasoning은 별개다. 고정 메모 재생은 메모 작성 비용을 포함하지 않는다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

입력에서 제거한 reasoning과 새로 생성한 reasoning은 별개다. 고정 메모 재생은 메모 작성 비용을 포함하지 않는다. 계획한 핵심 조건은 C0, C1, C2, C3다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-07/summary.json) · [행동 집계](../results/CR-07/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

## 관측 결과 해석

### 고정 메모 비교

검증된 seed 24 조사에서 추출한 문장을 사용했다. 아래 지식 보존율은 정규식 기반 7개 항목의 일치율이다. 자유 서술의 정확성이나 출처의 의미적 지지 여부를 완전히 평가하지 못하므로 정밀도는 미측정이다. 메모 토큰 수에는 토크나이저의 메시지 템플릿 비용이 포함된다.

| 조건 | 전체 입력 토큰 | 메모 토큰 | 보존율 | 1천 메모 토큰당 항목 | 후속 정답 |
|---|---:|---:|---:|---:|---|
| A0 전체 조회 | 2,431 | 781 | 6/7 | 7.68 | 정답 |
| A1 결론 | 1,661 | 36 | 1/7 | 27.78 | 정답 |
| A2 근거 | 1,753 | 128 | 4/7 | 31.25 | 정답 |
| A3 구조화 | 1,765 | 140 | 4/7 | 28.57 | 정답 |
| A4 확장 | 1,808 | 183 | 7/7 | 38.25 | 정답 |

재조회가 허용된 단일 과제에서는 모두 정답이었다. 짧은 메모만으로 모든 근거가 보존됐다는 뜻은 아니다. A3가 A2보다 더 높은 보존율을 보이지 않은 것은 문장 추출 규칙의 결과다. 원래 조사 이력과 메모의 전달 구조도 달라 길이만의 효과로 해석할 수 없다.

B00/B01/B10/B11의 입력은 각각 1,803/1,911/2,488/2,596토큰이었다. reasoning 필드 유무에 따른 차이는 각각 108토큰이었다. 서버가 렌더링 문자열을 반환하지 않아 필드가 템플릿의 어느 위치에 반영됐는지는 직접 확인하지 못했다. 네 조건 중 B10은 정답을 반환하지 못했다. 한 번씩의 실행으로 중간 추론 제거의 인과 효과를 판단하기 어렵다.

### 장문 비교

| 조건 | 정답 | 시간 | 입력 누적 | 출력 누적 | 생성 reasoning | 승인 |
|---|---:|---:|---:|---:|---:|---:|
| C0 기본 | 6/6 | 600.8초 | 880,393 | 3,844 | 2,259 | 0 |
| C1 기본 메모 | 6/6 | 422.6초 | 682,558 | 6,366 | 4,464 | 6 |
| C2 간결 지침 | 3/6 | 245.0초 | 215,046 | 4,890 | 3,232 | 6 |
| C3 구조 지침 | 6/6 | 1,092.2초 | 910,887 | 41,967 | 39,305 | 6 |

C2는 4~6단계가 오답이라 시간 절감을 동등한 성공의 이득으로 볼 수 없다. C3는 reasoning 생성 비용이 크게 증가했다. 순차 단일 시행이며 캐시와 생성된 메시지가 달라 지침 길이가 원인이라고 단정할 수 없다. 짧은 진단 과제 네 조건은 모두 threshold 필드가 틀렸다. source-C1은 타임아웃으로 중단되었고 source-C2/C3는 정답이었다. 상세 요청과 응답은 각 시행 폴더에 있다.
