# CR-00 사전 점검

## 1. Executive Summary

**READY WITH LIMITATIONS.** Swift 모델이 로드되어 있고 짧은 Baseline 및 Directed 실행에서 모두 정답을 얻었다. 실제 요청과 서버 토큰 재계측이 일치했다. 장문 요청은 서버 오류와 긴 추론으로 중단될 수 있어 시행별 실패를 기록한다.

## 2. 실험 환경과 재현 방법

| 항목 | 확인값 |
|---|---|
| 모델 | Swift-Qwen4-35B-A3B-oQ3e-mtp |
| 서버 | oMLX 0.8.6rc2, 로드 모델 1개 |
| 런타임 | Node 26.15.0, OpenCode는 격리 CLI 사용 |
| 추론 | 중계 요청 XHigh, temperature 0, 출력 상한 32,768 |
| 토큰화 | XHigh 합성 입력 25토큰, 렌더링된 시스템 문구 확인 |
| 모델 파일 리비전·양자화 설정 | 서버 상태 API에서 확인 불가, ID에 oQ3e 및 mtp 표기 |
| 메모리 | 서버 전체 모델 메모리만 제공, KV 전용 점유량 미측정 |

실제 값은 [서버 점검](../results/CR-00/preflight/server.json), [코드 해시](../results/CR-00/preflight/code-sha256.txt), [Git 상태](../results/CR-00/preflight/git-status.txt)에 있다. 모델의 파일 해시와 서버 하드웨어는 로컬 클라이언트에서 확인할 수 없었다. 요청의 최상위 effort는 중계기가 지정한다. OpenCode가 전송한 clientEffort는 비어 있었다.

재현은 신뢰하는 서버 origin 및 모델을 지정해 `node lab/live.js --xhigh --receipt --guard baseline directed`를 실행한다. 설정은 기존 사용자 제공자 설정에서 읽으며 키를 결과에 기록하지 않는다. 테스트는 임시 HOME과 작업 디렉터리를 사용한다.

## 3. 결과 비교표

| 조건 | 정답 | 시간 | 요청 | 입력 토큰 | Rewind |
|---|---:|---:|---:|---|---:|
| Baseline | 성공 | 15.41초 | 4 | 1118, 1194, 2175, 3305 | 해당 없음 |
| Directed | 성공 | 22.48초 | 6 | 1443, 1652, 2585, 3767, 1858, 1912 | 1 |

두 조건의 총 10개 요청에서 재계측 입력과 서버 입력이 일치했다. 28개 단위 테스트가 통과했다.

## 4. 컨텍스트와 비용의 변화

Directed의 Rewind 요청 입력 3,767에서 다음 요청 1,858토큰으로 감소했다. 캐시 적중과 시간은 [Directed 원시 기록](../results/CR-00/smoke/xhigh-directed-receipt-guard.json)에 있다. 이 결과는 짧은 기능 점검이다.

## 5. 실패 사례 분석

두 smoke 과제의 최종 핵심값은 정답이었다. 단위 테스트에는 오류 상태 쓰기 실패 및 불완전한 경계가 포함된다. 과거 장문 실행에서 HTTP 404와 출력 한도 도달 사례가 있었으므로 각 시행의 종료 상태와 부분 결과를 보존한다.

## 6. 가설 평가

요청 토큰 계측과 짧은 Rewind 투영의 동작을 확인했다. 작업 효율 가설은 본 실험에서 평가한다.

## 7. 최종 판단 및 한계

실제 모델 ID와 서버 상태는 확인했다. 리비전, 하드웨어, KV 전용 메모리와 서버 캐시 정책의 세부 설정은 확인하지 못했다. 원시 요청 보존은 별도 캡처를 활성화한 시행에 한한다.

## 8. 부록

- [Baseline 원시 기록](../results/CR-00/smoke/xhigh-baseline.json)
- [단위 테스트](../results/CR-00/preflight/unit-tests.log)
- [실험기](../../lab/live.js), [격리 실행기](../../lab/host.js), [채점기](../../lab/workload.js)

추가 모델 메타데이터 조회에서 서버의 `max_model_len`은 96,000으로 확인했다. [메타데이터](../results/CR-00/preflight/models-metadata.json)
