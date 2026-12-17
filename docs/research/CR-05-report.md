# CR-05 · 자율 판단과 판단 지침

## 1. Executive Summary

확보한 시행 29개 중 실행 완료 24개다. 실행 완료는 정답을 뜻하지 않는다. G0/G1은 강제 조건의 지침 효과, A0/A1은 자율 조건의 지침 효과다. 강제된 Checkpoint를 자율 선택으로 계산하지 않는다. 아래 결과는 단일 시행 위주의 탐색 자료이며 완전한 인과 결론은 유보한다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0, 출력 상한 32,768을 사용했다. 서버 상태 및 사전 점검은 [CR-00](CR-00-report.md)을 참조한다. 서버 캐시를 초기화하지 않았으며 시행은 순차 실행했다. 시행별 설정은 manifest와 command.json에 기록했다. 짧은 고정 이력 재생은 OpenCode 실행과 다른 직접 API 요청이며 출력 상한 4,096이다.

재현은 신뢰하는 서버의 `CHRONO_ORIGIN`과 `CHRONO_MODEL`을 설정한 뒤 `python3 lab/research-batch.py CR-05`를 실행한다. 기존 결과를 보존하려면 먼저 별도 복제본에서 실행한다. 일부 장문 시행은 `python3 lab/research-trial.py`를 사용한다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 전체 초 | 요청 | 입력 | 적중 | 미적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [20261216T225349Z-N](../results/CR-05/20261216T225349Z-N/manifest.json) | COMPLETED | 6/6 | 711.65 | 21 | 916,191 | 621,367 | 294,824 | 8,847 | 7,041 |
| [20261216T230542Z-A0](../results/CR-05/20261216T230542Z-A0/manifest.json) | COMPLETED | 6/6 | 705.77 | 21 | 893,442 | 602,828 | 290,614 | 10,412 | 8,628 |
| [20261216T231729Z-A1](../results/CR-05/20261216T231729Z-A1/manifest.json) | COMPLETED | 6/6 | 651.67 | 21 | 898,354 | 608,080 | 290,274 | 6,413 | 4,689 |
| [20261216T232822Z-G1](../results/CR-05/20261216T232822Z-G1/manifest.json) | COMPLETED | 6/6 | 1,157.97 | 41 | 1,477,565 | 1,180,917 | 296,648 | 44,843 | 41,761 |
| [A-long-G0](../results/CR-05/A-long-G0/manifest.json) | COMPLETED | 1/1 | 46.98 | 4 | 27,172 | 16,520 | 10,652 | 1,636 | 1,484 |
| [A-long-G1](../results/CR-05/A-long-G1/manifest.json) | COMPLETED | 1/1 | 92.31 | 7 | 55,739 | 33,934 | 21,805 | 3,227 | 2,642 |
| [A-source-G0](../results/CR-05/A-source-G0/manifest.json) | COMPLETED | 1/1 | 47.88 | 4 | 10,177 | 8,349 | 1,828 | 2,608 | 2,426 |
| [A-source-G1](../results/CR-05/A-source-G1/manifest.json) | COMPLETED | 1/1 | 45.43 | 8 | 24,374 | 20,947 | 3,427 | 2,164 | 1,774 |
| [B-extract-A0](../results/CR-05/B-extract-A0/manifest.json) | COMPLETED | 1/1 | 10.16 | 3 | 5,197 | 2,874 | 2,323 | 268 | 145 |
| [B-extract-A1](../results/CR-05/B-extract-A1/manifest.json) | COMPLETED | 1/1 | 10.05 | 2 | 4,096 | 1,629 | 2,467 | 204 | 114 |
| [B-extract-G1](../results/CR-05/B-extract-G1/manifest.json) | COMPLETED | 1/1 | 14.88 | 4 | 9,144 | 7,403 | 1,741 | 584 | 430 |
| [B-extract-N](../results/CR-05/B-extract-N/manifest.json) | COMPLETED | 1/1 | 7.68 | 2 | 3,030 | 1,096 | 1,934 | 208 | 120 |
| [B-feature-A0](../results/CR-05/B-feature-A0/manifest.json) | FAILED | 0/0 | 420.18 | 19 | 97,406 | 88,985 | 8,421 | 7,845 | 6,520 |
| [B-feature-A1](../results/CR-05/B-feature-A1/manifest.json) | FAILED | 0/0 | 166.93 | 24 | 132,414 | 123,122 | 9,292 | 8,462 | 6,961 |
| [B-feature-G1](../results/CR-05/B-feature-G1/manifest.json) | FAILED | 0/0 | 40.97 | 9 | 23,673 | 19,851 | 3,822 | 1,499 | 825 |
| [B-feature-N](../results/CR-05/B-feature-N/manifest.json) | COMPLETED | 1/1 | 17.88 | 5 | 8,037 | 6,001 | 2,036 | 752 | 342 |
| [B-long-A0](../results/CR-05/B-long-A0/manifest.json) | COMPLETED | 1/1 | 44.56 | 3 | 14,176 | 4,103 | 10,073 | 1,503 | 1,379 |
| [B-long-A1](../results/CR-05/B-long-A1/manifest.json) | COMPLETED | 1/1 | 31.8 | 2 | 13,094 | 2,860 | 10,234 | 714 | 621 |
| [B-long-G1](../results/CR-05/B-long-G1/manifest.json) | COMPLETED | 1/1 | 36.56 | 4 | 27,385 | 16,387 | 10,998 | 860 | 707 |
| [B-long-N](../results/CR-05/B-long-N/manifest.json) | COMPLETED | 1/1 | 27.11 | 2 | 12,028 | 1,098 | 10,930 | 363 | 272 |
| [B-source-A0](../results/CR-05/B-source-A0/manifest.json) | COMPLETED | 1/1 | 8.95 | 2 | 3,555 | 2,614 | 941 | 408 | 299 |
| [B-source-A1](../results/CR-05/B-source-A1/manifest.json) | COMPLETED | 1/1 | 9.22 | 2 | 4,116 | 2,864 | 1,252 | 287 | 157 |
| [B-source-G1](../results/CR-05/B-source-G1/manifest.json) | FAILED | 0/0 | 25.42 | 2 | 3,501 | 2,887 | 614 | 182 | 67 |
| [B-source-N](../results/CR-05/B-source-N/manifest.json) | COMPLETED | 1/1 | 13.75 | 2 | 3,060 | 1,106 | 1,954 | 529 | 414 |
| [corrected-feature-A0](../results/CR-05/corrected-feature-A0/manifest.json) | COMPLETED | 1/1 | 18.17 | 5 | 9,384 | 7,662 | 1,722 | 820 | 360 |
| [corrected-feature-A1](../results/CR-05/corrected-feature-A1/manifest.json) | COMPLETED | 1/1 | 16.87 | 5 | 10,634 | 8,633 | 2,001 | 709 | 333 |
| [corrected-feature-G1](../results/CR-05/corrected-feature-G1/manifest.json) | COMPLETED | 1/1 | 26.63 | 8 | 19,837 | 16,697 | 3,140 | 1,154 | 668 |
| [corrected-feature-N](../results/CR-05/corrected-feature-N/manifest.json) | COMPLETED | 1/1 | 16.62 | 5 | 7,971 | 5,987 | 1,984 | 748 | 322 |
| [retry-source-G1](../results/CR-05/retry-source-G1/manifest.json) | FAILED | 0/0 | 61.57 | 6 | 16,045 | 12,632 | 3,413 | 996 | 719 |

### 자율 선택 비교

| 과제 | N | A0 | A1 | G1 |
|---|---:|---:|---:|---:|
| extract | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED |
| long | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED |
| source | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED | 0/0 · FAILED |
| feature | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED | 1/1 · COMPLETED |

feature는 쓰기 경계 수정 후 시행을 비교했다. 수정 전 실패도 전체 시행 표에 보존했다. 지침 전문은 [판단 지침](../../lab/research-guidance.js)에 있다.

### 도구 행동

| 시행 | Checkpoint | 조회 전 Rewind 시도 | 승인된 Rewind | 차단 | Commit 시도 | 열린 지점 Commit |
|---|---:|---:|---:|---:|---:|---:|
| 20261216T225349Z-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| 20261216T230542Z-A0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 20261216T231729Z-A1 | 0 | 0 | 0 | 0 | 0 | 0 |
| 20261216T232822Z-G1 | 7 | 0 | 5 | 2 | 1 | 1 |
| A-long-G0 | 1 | 0 | 0 | 0 | 1 | 1 |
| A-long-G1 | 1 | 0 | 1 | 1 | 1 | 0 |
| A-source-G0 | 1 | 0 | 0 | 0 | 1 | 1 |
| A-source-G1 | 1 | 0 | 0 | 0 | 1 | 1 |
| B-extract-A0 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-extract-A1 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-extract-G1 | 1 | 0 | 0 | 0 | 1 | 1 |
| B-extract-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-feature-A0 | 1 | 1 | 미측정 | 미측정 | 1 | 미측정 |
| B-feature-A1 | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-feature-G1 | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-feature-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-long-A0 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-long-A1 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-long-G1 | 1 | 0 | 0 | 0 | 1 | 1 |
| B-long-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-source-A0 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-source-A1 | 0 | 0 | 0 | 0 | 0 | 0 |
| B-source-G1 | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| B-source-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| corrected-feature-A0 | 0 | 0 | 0 | 0 | 0 | 0 |
| corrected-feature-A1 | 0 | 0 | 0 | 0 | 0 | 0 |
| corrected-feature-G1 | 1 | 0 | 0 | 1 | 1 | 0 |
| corrected-feature-N | 0 | 0 | 미측정 | 미측정 | 0 | 미측정 |
| retry-source-G1 | 1 | 0 | 미측정 | 미측정 | 0 | 미측정 |

조회 전 여부는 마지막 Checkpoint 이후 read 호출의 존재로 분류했다. 관련성 및 메모의 진실성은 별도 판정이 필요하다.

## 4. 컨텍스트와 비용의 변화

- 20261216T225349Z-N ▰▰▰▰▰▰▰▰▰▰▰▰ 711.65초
- 20261216T230542Z-A0 ▰▰▰▰▰▰▰▰▰▰▰▰ 705.77초
- 20261216T231729Z-A1 ▰▰▰▰▰▰▰▰▰▰▰ 651.67초
- 20261216T232822Z-G1 ▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰ 1,157.97초
- A-long-G0 ▰ 46.98초
- A-long-G1 ▰▰ 92.31초
- A-source-G0 ▰ 47.88초
- A-source-G1 ▰ 45.43초
- B-extract-A0 ▰ 10.16초
- B-extract-A1 ▰ 10.05초
- B-extract-G1 ▰ 14.88초
- B-extract-N ▰ 7.68초
- B-feature-N ▰ 17.88초
- B-long-A0 ▰ 44.56초
- B-long-A1 ▰ 31.8초
- B-long-G1 ▰ 36.56초
- B-long-N ▰ 27.11초
- B-source-A0 ▰ 8.95초
- B-source-A1 ▰ 9.22초
- B-source-N ▰ 13.75초
- corrected-feature-A0 ▰ 18.17초
- corrected-feature-A1 ▰ 16.87초
- corrected-feature-G1 ▰ 26.63초
- corrected-feature-N ▰ 16.62초

| 시행 | Prefill 초 | 생성 초 | 마지막 유효 저장 초 | Compaction 표시 요청 | 조회 | Rewind 시도 |
|---|---:|---:|---:|---:|---:|---:|
| [20261216T225349Z-N](../results/CR-05/20261216T225349Z-N/manifest.json) | 542.72 | 153.58 | 561.83 | 12 | 6 | 0 |
| [20261216T230542Z-A0](../results/CR-05/20261216T230542Z-A0/manifest.json) | 523.05 | 166.5 | 488.15 | 12 | 6 | 0 |
| [20261216T231729Z-A1](../results/CR-05/20261216T231729Z-A1/manifest.json) | 526.47 | 108.91 | 495.51 | 12 | 6 | 0 |
| [20261216T232822Z-G1](../results/CR-05/20261216T232822Z-G1/manifest.json) | 554.22 | 586.46 | 1,156.02 | 30 | 18 | 6 |
| [A-long-G0](../results/CR-05/A-long-G0/manifest.json) | 19.5 | 25.04 | 미측정 | 0 | 2 | 0 |
| [A-long-G1](../results/CR-05/A-long-G1/manifest.json) | 40.22 | 49.18 | 미측정 | 0 | 4 | 2 |
| [A-source-G0](../results/CR-05/A-source-G0/manifest.json) | 4.62 | 40.7 | 미측정 | 0 | 2 | 0 |
| [A-source-G1](../results/CR-05/A-source-G1/manifest.json) | 9.47 | 33.19 | 미측정 | 0 | 8 | 0 |
| [B-extract-A0](../results/CR-05/B-extract-A0/manifest.json) | 4.45 | 3.23 | 미측정 | 0 | 3 | 0 |
| [B-extract-A1](../results/CR-05/B-extract-A1/manifest.json) | 4.28 | 3.24 | 미측정 | 0 | 2 | 0 |
| [B-extract-G1](../results/CR-05/B-extract-G1/manifest.json) | 4.15 | 8.21 | 미측정 | 0 | 2 | 0 |
| [B-extract-N](../results/CR-05/B-extract-N/manifest.json) | 3.06 | 2.23 | 미측정 | 0 | 2 | 0 |
| [B-feature-A0](../results/CR-05/B-feature-A0/manifest.json) | 24.05 | 119.37 | 미측정 | 0 | 8 | 2 |
| [B-feature-A1](../results/CR-05/B-feature-A1/manifest.json) | 25.85 | 137.35 | 미측정 | 0 | 11 | 0 |
| [B-feature-G1](../results/CR-05/B-feature-G1/manifest.json) | 9.43 | 21.14 | 미측정 | 0 | 6 | 0 |
| [B-feature-N](../results/CR-05/B-feature-N/manifest.json) | 4.95 | 10.34 | 미측정 | 0 | 5 | 0 |
| [B-long-A0](../results/CR-05/B-long-A0/manifest.json) | 18.44 | 23.73 | 미측정 | 0 | 3 | 0 |
| [B-long-A1](../results/CR-05/B-long-A1/manifest.json) | 18.49 | 10.87 | 미측정 | 0 | 2 | 0 |
| [B-long-G1](../results/CR-05/B-long-G1/manifest.json) | 21.3 | 12.85 | 미측정 | 0 | 2 | 0 |
| [B-long-N](../results/CR-05/B-long-N/manifest.json) | 19.46 | 5.35 | 미측정 | 0 | 2 | 0 |
| [B-source-A0](../results/CR-05/B-source-A0/manifest.json) | 2.1 | 4.52 | 미측정 | 0 | 2 | 0 |
| [B-source-A1](../results/CR-05/B-source-A1/manifest.json) | 2.65 | 4.29 | 미측정 | 0 | 2 | 0 |
| [B-source-G1](../results/CR-05/B-source-G1/manifest.json) | 1.48 | 1.84 | 미측정 | 0 | 2 | 0 |
| [B-source-N](../results/CR-05/B-source-N/manifest.json) | 2.94 | 8.46 | 미측정 | 0 | 2 | 0 |
| [corrected-feature-A0](../results/CR-05/corrected-feature-A0/manifest.json) | 4.19 | 11.43 | 미측정 | 0 | 5 | 0 |
| [corrected-feature-A1](../results/CR-05/corrected-feature-A1/manifest.json) | 4.82 | 9.47 | 미측정 | 0 | 5 | 0 |
| [corrected-feature-G1](../results/CR-05/corrected-feature-G1/manifest.json) | 8.21 | 15.26 | 미측정 | 0 | 6 | 0 |
| [corrected-feature-N](../results/CR-05/corrected-feature-N/manifest.json) | 3.99 | 10.18 | 미측정 | 0 | 5 | 0 |
| [retry-source-G1](../results/CR-05/retry-source-G1/manifest.json) | 7.94 | 13.47 | 미측정 | 0 | 6 | 0 |

요청별 상세 변화는 각 원시 파일의 steps와 요청 캡처를 참조한다. Compaction 표시 요청 수는 실제 요약 작업 횟수와 같지 않을 수 있다. 출력 토큰에는 reasoning이 포함될 수 있어 더하지 않는다. 캐시 적중은 서버 보고값이며 KV 전용 메모리 측정값은 없다.

## 5. 실패 사례 분석

- [B-feature-A0](../results/CR-05/B-feature-A0/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [B-feature-A1](../results/CR-05/B-feature-A1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [B-feature-G1](../results/CR-05/B-feature-G1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [B-source-G1](../results/CR-05/B-source-G1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.
- [retry-source-G1](../results/CR-05/retry-source-G1/manifest.json)의 상태는 FAILED다. 같은 폴더의 실행 로그와 부분 결과를 확인한다.

## 6. 가설 평가

G0/G1은 강제 조건, A0/A1은 자율 조건의 지침 효과다. N은 전체 구성 기준이다. E/K/B는 요청 중계에서 시스템 메시지에 추가했다. 호출 횟수와 실제 메모의 근거 품질은 구분한다.

- [20261216T225349Z-N](../results/CR-05/20261216T225349Z-N/manifest.json)의 정답은 6/6, 전체 시간은 711.65초다.
- [20261216T230542Z-A0](../results/CR-05/20261216T230542Z-A0/manifest.json)의 정답은 6/6, 전체 시간은 705.77초다.
- [20261216T231729Z-A1](../results/CR-05/20261216T231729Z-A1/manifest.json)의 정답은 6/6, 전체 시간은 651.67초다.
- [20261216T232822Z-G1](../results/CR-05/20261216T232822Z-G1/manifest.json)의 정답은 6/6, 전체 시간은 1,157.97초다.
- [A-long-G0](../results/CR-05/A-long-G0/manifest.json)의 정답은 1/1, 전체 시간은 46.98초다.
- [A-long-G1](../results/CR-05/A-long-G1/manifest.json)의 정답은 1/1, 전체 시간은 92.31초다.
- [A-source-G0](../results/CR-05/A-source-G0/manifest.json)의 정답은 1/1, 전체 시간은 47.88초다.
- [A-source-G1](../results/CR-05/A-source-G1/manifest.json)의 정답은 1/1, 전체 시간은 45.43초다.
- [B-extract-A0](../results/CR-05/B-extract-A0/manifest.json)의 정답은 1/1, 전체 시간은 10.16초다.
- [B-extract-A1](../results/CR-05/B-extract-A1/manifest.json)의 정답은 1/1, 전체 시간은 10.05초다.
- [B-extract-G1](../results/CR-05/B-extract-G1/manifest.json)의 정답은 1/1, 전체 시간은 14.88초다.
- [B-extract-N](../results/CR-05/B-extract-N/manifest.json)의 정답은 1/1, 전체 시간은 7.68초다.
- [B-feature-N](../results/CR-05/B-feature-N/manifest.json)의 정답은 1/1, 전체 시간은 17.88초다.
- [B-long-A0](../results/CR-05/B-long-A0/manifest.json)의 정답은 1/1, 전체 시간은 44.56초다.
- [B-long-A1](../results/CR-05/B-long-A1/manifest.json)의 정답은 1/1, 전체 시간은 31.8초다.
- [B-long-G1](../results/CR-05/B-long-G1/manifest.json)의 정답은 1/1, 전체 시간은 36.56초다.
- [B-long-N](../results/CR-05/B-long-N/manifest.json)의 정답은 1/1, 전체 시간은 27.11초다.
- [B-source-A0](../results/CR-05/B-source-A0/manifest.json)의 정답은 1/1, 전체 시간은 8.95초다.
- [B-source-A1](../results/CR-05/B-source-A1/manifest.json)의 정답은 1/1, 전체 시간은 9.22초다.
- [B-source-N](../results/CR-05/B-source-N/manifest.json)의 정답은 1/1, 전체 시간은 13.75초다.
- [corrected-feature-A0](../results/CR-05/corrected-feature-A0/manifest.json)의 정답은 1/1, 전체 시간은 18.17초다.
- [corrected-feature-A1](../results/CR-05/corrected-feature-A1/manifest.json)의 정답은 1/1, 전체 시간은 16.87초다.
- [corrected-feature-G1](../results/CR-05/corrected-feature-G1/manifest.json)의 정답은 1/1, 전체 시간은 26.63초다.
- [corrected-feature-N](../results/CR-05/corrected-feature-N/manifest.json)의 정답은 1/1, 전체 시간은 16.62초다.

| 판단 대상 | 평가 |
|---|---|
| 정확도 유지 | 단계별 정답과 미완료 여부를 우선 확인한다. 시행 수가 적어 일반화는 유보한다. |
| 비용 절감 | 전체 시간과 마지막 유효 저장 시점을 함께 비교한다. 실패한 시행의 짧은 시간은 이득으로 계산하지 않는다. |
| 원인 분리 | 캐시 상태, 순서 및 실제 생성된 메모 차이가 남아 있으므로 통제되지 않은 차이는 인과 증거가 약하다. |

## 7. 최종 판단 및 한계

G0/G1은 강제 조건의 지침 효과, A0/A1은 자율 조건의 지침 효과다. 강제된 Checkpoint를 자율 선택으로 계산하지 않는다. 계획한 핵심 조건은 N, A0, A1, G1다. 위 표에 없는 조건과 별도 원시 자료가 없는 조건은 미확인으로 취급한다. 서버 모델 파일 리비전과 KV 전용 메모리는 확인하지 못했다. 정책을 제품 기본값에 반영하지 않았다.

## 8. 부록

- [정규화 계측](../results/CR-05/summary.json) · [행동 집계](../results/CR-05/behavior.json)
- [장문 실행기](../../lab/research-trial.py) · [단기 실행기](../../lab/research-task.js) · [실험 구성](../../lab/research-batch.py)
- [고정 이력 재생](../../lab/research-replay.js) · [캐시 재생](../../lab/research-cache.js) · [실험용 변형](../../lab/research-variant.js)

### 관측 해석

장문 N/A0/A1/G1은 모두 6/6이었다. 전체 시간은 각각 711.6/705.8/651.7/1,158.0초였다. A0와 A1은 Checkpoint를 호출하지 않았다. A1의 시간 차이는 지침이 유효한 Rewind 선택을 개선했다는 증거가 되지 않는다. G1은 7회 Checkpoint와 6회 Rewind 시도를 생성했다. 단일 순차 시행의 캐시 차이가 크다.

짧은 extract/long/feature의 자율 조건에서도 확인된 Checkpoint 호출은 없었다. 수정 후 feature의 네 조건은 모두 정답이었고 G1은 Commit을 선택했다. source G1은 원 시행과 한 차례 재시도 모두 AbortError로 완료하지 못했다. G0/G1의 일부 과제에서만 지침이 효과가 있었는지 판단할 반복 표본이 부족하다.

초기 feature 결과에는 실험기의 쓰기 경계 오류가 섞였다. 필수 path를 잘못 제거하던 문제를 Mock으로 재현·수정하고 4조건을 한 번 재실행했다. 초기 시행과 수정 시행은 구분해 보존했다. [수정 기록](../results/CR-05/harness-correction.json)
